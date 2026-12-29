package id.rekaptol.app.plugins;

import android.app.Activity;
import android.nfc.NfcAdapter;
import android.nfc.Tag;
import android.nfc.tech.IsoDep;
import android.os.Bundle;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.util.Arrays;
import java.util.Locale;

/**
 * RekapTol Native Android Capacitor Plugin for reading Indonesian e-Money smart cards
 * over ISO 14443-4 (IsoDep) APDU commands.
 *
 * Supported issuers:
 *  - Mandiri e-Money (ISO-DEP)
 *  - BNI TapCash (Purse APDU)
 *  - BRI BRIZZI (DESFire ISO-7816 Wrapped)
 *  - BCA Flazz Gen 2 (ISO-DEP)
 *  - JakCard (ISO-DEP)
 */
@CapacitorPlugin(name = "EMoneyNfc")
public class EMoneyNfcPlugin extends Plugin {

    private NfcAdapter nfcAdapter;
    private volatile PluginCall pendingCall;

    @Override
    public void load() {
        nfcAdapter = NfcAdapter.getDefaultAdapter(getContext());
    }

    @PluginMethod
    public void isNfcAvailable(PluginCall call) {
        NfcAdapter adapter = getAdapter();
        JSObject result = new JSObject();
        result.put("available", adapter != null);
        result.put("enabled", adapter != null && adapter.isEnabled());
        result.put("platform", "android");
        result.put("supportsIsoDep", adapter != null);
        call.resolve(result);
    }

    @PluginMethod
    public void scanEMoneyCard(PluginCall call) {
        NfcAdapter adapter = getAdapter();
        if (adapter == null) {
            call.reject("Perangkat Android ini tidak memiliki chip NFC.");
            return;
        }
        if (!adapter.isEnabled()) {
            call.reject("NFC belum aktif. Aktifkan NFC di Pengaturan perangkat Anda.");
            return;
        }

        Activity currentActivity = getActivity();
        if (currentActivity == null) {
            call.reject("Activity tidak tersedia.");
            return;
        }

        pendingCall = call;

        int flags = NfcAdapter.FLAG_READER_NFC_A
            | NfcAdapter.FLAG_READER_NFC_B
            | NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK;

        Bundle extras = new Bundle();
        extras.putInt(NfcAdapter.EXTRA_READER_PRESENCE_CHECK_DELAY, 250);

        adapter.enableReaderMode(
            currentActivity,
            this::handleTagDiscovered,
            flags,
            extras
        );
    }

    @PluginMethod
    public void stopScan(PluginCall call) {
        disableReaderMode();
        pendingCall = null;
        call.resolve();
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        disableReaderMode();
    }

    private NfcAdapter getAdapter() {
        if (nfcAdapter == null && getContext() != null) {
            nfcAdapter = NfcAdapter.getDefaultAdapter(getContext());
        }
        return nfcAdapter;
    }

    private void disableReaderMode() {
        Activity currentActivity = getActivity();
        NfcAdapter adapter = getAdapter();
        if (currentActivity == null || adapter == null) {
            return;
        }
        try {
            adapter.disableReaderMode(currentActivity);
        } catch (Exception ignored) {
            // Reader mode already disabled
        }
    }

    private void handleTagDiscovered(Tag tag) {
        PluginCall call = pendingCall;
        if (call == null) {
            return;
        }
        pendingCall = null;
        disableReaderMode();

        String uidHex = bytesToHex(tag.getId());
        IsoDep isoDep = IsoDep.get(tag);
        if (isoDep == null) {
            call.reject("Kartu tidak mendukung ISO-DEP (ISO 14443-4). UID: " + uidHex);
            return;
        }

        try {
            isoDep.connect();
            isoDep.setTimeout(4000);

            JSObject parsed = tryReadMandiri(isoDep, uidHex);
            if (parsed == null) {
                parsed = tryReadTapCash(isoDep, uidHex);
            }
            if (parsed == null) {
                parsed = tryReadBrizzi(isoDep, uidHex);
            }
            if (parsed == null) {
                parsed = tryReadFlazzGen2(isoDep, uidHex);
            }
            if (parsed == null) {
                parsed = tryReadJakCard(isoDep, uidHex);
            }

            if (parsed != null) {
                call.resolve(parsed);
            } else {
                call.reject("Kartu terdeteksi (UID: " + uidHex + "), namun protokol bank belum dikenali.");
            }
        } catch (IOException ex) {
            call.reject("Koneksi kartu terputus. Tahan kartu di belakang HP selama 1-2 detik: " + ex.getMessage());
        } catch (Exception ex) {
            call.reject("Gagal membaca chip kartu: " + ex.getMessage());
        } finally {
            try {
                isoDep.close();
            } catch (Exception ignored) {
                // Ignore close error
            }
        }
    }

    /**
     * Mandiri e-Money:
     * 1) SELECT AID 0000000000000001
     * 2) GET CARD INFO 00 B3 00 00 3F (PAN in bytes 0..7 BCD)
     * 3) GET BALANCE 00 B5 00 00 0A (4-byte little-endian balance)
     */
    private JSObject tryReadMandiri(IsoDep isoDep, String uidHex) throws IOException {
        byte[] selectResp = isoDep.transceive(hexToBytes("00A40400080000000000000001"));
        if (!isSuccessSw(selectResp)) {
            return null;
        }

        byte[] infoResp = isoDep.transceive(hexToBytes("00B300003F"));
        byte[] balResp = isoDep.transceive(hexToBytes("00B500000A"));
        if (!isSuccessSw(balResp) || balResp.length < 6) {
            return null;
        }

        int balance = (balResp[0] & 0xFF)
            | ((balResp[1] & 0xFF) << 8)
            | ((balResp[2] & 0xFF) << 16)
            | ((balResp[3] & 0xFF) << 24);

        String panRaw = (isSuccessSw(infoResp) && infoResp.length >= 8)
            ? bytesToHex(Arrays.copyOfRange(infoResp, 0, 8))
            : padUid(uidHex);

        return buildResult(
            "Mandiri e-Money",
            formatPan(panRaw),
            Math.max(balance, 0),
            "Chip: ISO-DEP Mandiri",
            uidHex,
            bytesToHex(balResp)
        );
    }

    /**
     * BNI TapCash:
     * 1) SELECT AID A000424E49100001
     * 2) READ PURSE 90 32 03 00 00
     */
    private JSObject tryReadTapCash(IsoDep isoDep, String uidHex) throws IOException {
        byte[] selectResp = isoDep.transceive(hexToBytes("00A4040008A000424E49100001"));
        if (!isSuccessSw(selectResp)) {
            return null;
        }

        byte[] purseResp = isoDep.transceive(hexToBytes("9032030000"));
        if (!isSuccessSw(purseResp) || purseResp.length < 16) {
            return null;
        }

        int balance = ((purseResp[2] & 0xFF) << 16)
            | ((purseResp[3] & 0xFF) << 8)
            | (purseResp[4] & 0xFF);

        String panRaw = bytesToHex(Arrays.copyOfRange(purseResp, 8, 16));
        return buildResult(
            "BNI TapCash",
            formatPan(panRaw),
            Math.max(balance, 0),
            "Chip: ISO-DEP TapCash",
            uidHex,
            bytesToHex(purseResp)
        );
    }

    /**
     * BRI BRIZZI (DESFire ISO-7816 Wrapped):
     * 1) SELECT APP 90 5A 00 00 03 00 00 01 00
     * 2) GET VALUE 90 6C 00 00 01 00 00
     */
    private JSObject tryReadBrizzi(IsoDep isoDep, String uidHex) throws IOException {
        byte[] selectResp = isoDep.transceive(hexToBytes("905A00000300000100"));
        if (!isDesfireOk(selectResp)) {
            return null;
        }

        byte[] balResp = isoDep.transceive(hexToBytes("906C0000010000"));
        if (!isDesfireOk(balResp) || balResp.length < 6) {
            return null;
        }

        int balance = (balResp[0] & 0xFF)
            | ((balResp[1] & 0xFF) << 8)
            | ((balResp[2] & 0xFF) << 16)
            | ((balResp[3] & 0xFF) << 24);

        return buildResult(
            "BRI BRIZZI",
            formatPan(padUid(uidHex)),
            Math.max(balance, 0),
            "Chip: DESFire BRIZZI",
            uidHex,
            bytesToHex(balResp)
        );
    }

    /**
     * BCA Flazz Gen 2:
     * 1) SELECT AID A0000000180F0000018001
     * 2) GET BALANCE 90 5C 00 00 00
     */
    private JSObject tryReadFlazzGen2(IsoDep isoDep, String uidHex) throws IOException {
        byte[] selectResp = isoDep.transceive(hexToBytes("00A404000BA0000000180F0000018001"));
        if (!isSuccessSw(selectResp)) {
            return null;
        }

        byte[] balResp = isoDep.transceive(hexToBytes("905C000000"));
        if (!isSuccessSw(balResp) || balResp.length < 6) {
            return null;
        }

        int balance = ((balResp[1] & 0xFF) << 16)
            | ((balResp[2] & 0xFF) << 8)
            | (balResp[3] & 0xFF);

        return buildResult(
            "BCA Flazz",
            formatPan(padUid(uidHex)),
            Math.max(balance, 0),
            "Chip: ISO-DEP Flazz Gen 2",
            uidHex,
            bytesToHex(balResp)
        );
    }

    /**
     * Bank DKI JakCard:
     * 1) SELECT AID A0000000041010
     * 2) GET BALANCE 80 5C 00 02 04
     */
    private JSObject tryReadJakCard(IsoDep isoDep, String uidHex) throws IOException {
        byte[] selectResp = isoDep.transceive(hexToBytes("00A4040007A0000000041010"));
        if (!isSuccessSw(selectResp)) {
            return null;
        }

        byte[] balResp = isoDep.transceive(hexToBytes("805C000204"));
        if (!isSuccessSw(balResp) || balResp.length < 6) {
            return null;
        }

        int balance = ((balResp[0] & 0xFF) << 24)
            | ((balResp[1] & 0xFF) << 16)
            | ((balResp[2] & 0xFF) << 8)
            | (balResp[3] & 0xFF);

        return buildResult(
            "JakCard",
            formatPan(padUid(uidHex)),
            Math.max(balance, 0),
            "Chip: ISO-DEP JakCard",
            uidHex,
            bytesToHex(balResp)
        );
    }

    private JSObject buildResult(
        String issuer,
        String cardNumber,
        int balance,
        String chipInfo,
        String rawUid,
        String rawApduHex
    ) {
        JSObject obj = new JSObject();
        obj.put("issuer", issuer);
        obj.put("cardNumber", cardNumber);
        obj.put("balance", balance);
        obj.put("chipInfo", chipInfo);
        obj.put("rawUid", rawUid);
        obj.put("rawApduHex", rawApduHex);
        obj.put("transactions", new JSArray());
        return obj;
    }

    private String padUid(String uidHex) {
        StringBuilder sb = new StringBuilder(uidHex == null ? "" : uidHex);
        while (sb.length() < 16) {
            sb.append('0');
        }
        return sb.substring(0, 16);
    }

    private String formatPan(String raw) {
        if (raw == null) {
            return "0000 0000 0000 0000";
        }
        StringBuilder clean = new StringBuilder();
        for (int i = 0; i < raw.length() && clean.length() < 16; i++) {
            char c = Character.toUpperCase(raw.charAt(i));
            if ((c >= '0' && c <= '9') || (c >= 'A' && c <= 'F')) {
                clean.append(c);
            }
        }
        StringBuilder formatted = new StringBuilder();
        for (int i = 0; i < clean.length(); i++) {
            if (i > 0 && i % 4 == 0) {
                formatted.append(' ');
            }
            formatted.append(clean.charAt(i));
        }
        return formatted.toString();
    }

    private boolean isSuccessSw(byte[] resp) {
        if (resp == null || resp.length < 2) {
            return false;
        }
        return resp[resp.length - 2] == (byte) 0x90 && resp[resp.length - 1] == (byte) 0x00;
    }

    private boolean isDesfireOk(byte[] resp) {
        if (resp == null || resp.length < 2) {
            return false;
        }
        byte sw1 = resp[resp.length - 2];
        byte sw2 = resp[resp.length - 1];
        return (sw1 == (byte) 0x91 && sw2 == (byte) 0x00)
            || (sw1 == (byte) 0x90 && sw2 == (byte) 0x00);
    }

    private byte[] hexToBytes(String hex) {
        String clean = hex.replace(" ", "");
        int len = clean.length();
        byte[] data = new byte[len / 2];
        for (int i = 0; i < len; i += 2) {
            data[i / 2] = (byte) ((Character.digit(clean.charAt(i), 16) << 4)
                + Character.digit(clean.charAt(i + 1), 16));
        }
        return data;
    }

    private String bytesToHex(byte[] bytes) {
        if (bytes == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.US, "%02X", b));
        }
        return sb.toString();
    }
}
