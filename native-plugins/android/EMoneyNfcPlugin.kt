package id.rekaptol.app.plugins

import android.nfc.NfcAdapter
import android.nfc.Tag
import android.nfc.tech.IsoDep
import android.os.Bundle
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.IOException

/**
 * RekapTol Native Android Capacitor Plugin for reading Indonesian e-Money smart cards
 * over ISO 14443-4 (IsoDep) APDU commands.
 *
 * Placement after `npx cap add android`:
 *   android/app/src/main/java/id/rekaptol/app/plugins/EMoneyNfcPlugin.kt
 * Register in MainActivity.java / MainActivity.kt:
 *   registerPlugin(EMoneyNfcPlugin::class.java)
 */
@CapacitorPlugin(name = "EMoneyNfc")
class EMoneyNfcPlugin : Plugin() {

    private var nfcAdapter: NfcAdapter? = null
    private var pendingCall: PluginCall? = null

    override fun load() {
        nfcAdapter = NfcAdapter.getDefaultAdapter(context)
    }

    @PluginMethod
    fun isNfcAvailable(call: PluginCall) {
        val adapter = nfcAdapter ?: NfcAdapter.getDefaultAdapter(context)
        val result = JSObject()
        result.put("available", adapter != null)
        result.put("enabled", adapter?.isEnabled == true)
        result.put("platform", "android")
        result.put("supportsIsoDep", adapter != null)
        call.resolve(result)
    }

    @PluginMethod
    fun scanEMoneyCard(call: PluginCall) {
        val adapter = nfcAdapter ?: NfcAdapter.getDefaultAdapter(context)
        if (adapter == null) {
            call.reject("Perangkat Android ini tidak memiliki chip NFC.")
            return
        }
        if (!adapter.isEnabled) {
            call.reject("NFC belum aktif. Aktifkan NFC di Pengaturan perangkat Anda.")
            return
        }

        val currentActivity = activity
        if (currentActivity == null) {
            call.reject("Activity tidak tersedia.")
            return
        }

        pendingCall = call
        val flags = NfcAdapter.FLAG_READER_NFC_A or
            NfcAdapter.FLAG_READER_NFC_B or
            NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK

        val extras = Bundle()
        extras.putInt(NfcAdapter.EXTRA_READER_PRESENCE_CHECK_DELAY, 250)

        adapter.enableReaderMode(
            currentActivity,
            { tag: Tag -> handleTagDiscovered(tag) },
            flags,
            extras
        )
    }

    @PluginMethod
    fun stopScan(call: PluginCall) {
        disableReaderMode()
        pendingCall = null
        call.resolve()
    }

    private fun disableReaderMode() {
        val currentActivity = activity ?: return
        try {
            nfcAdapter?.disableReaderMode(currentActivity)
        } catch (_: Exception) {
            // ignore if already disabled
        }
    }

    private fun handleTagDiscovered(tag: Tag) {
        val call = pendingCall ?: return
        pendingCall = null
        disableReaderMode()

        val uidHex = tag.id.toHex()
        val isoDep = IsoDep.get(tag)
        if (isoDep == null) {
            call.reject("Kartu tidak mendukung ISO-DEP (ISO 14443-4). UID: $uidHex")
            return
        }

        try {
            isoDep.connect()
            isoDep.timeout = 4000

            val parsed = tryReadMandiri(isoDep, uidHex)
                ?: tryReadTapCash(isoDep, uidHex)
                ?: tryReadBrizzi(isoDep, uidHex)
                ?: tryReadFlazzGen2(isoDep, uidHex)

            isoDep.close()

            if (parsed != null) {
                call.resolve(parsed)
            } else {
                call.reject("Kartu terdeteksi (UID: $uidHex), namun protokol bank belum dikenali.")
            }
        } catch (ex: IOException) {
            try { isoDep.close() } catch (_: Exception) {}
            call.reject("Koneksi kartu terputus. Tahan kartu di belakang HP selama 1-2 detik: ${ex.message}")
        } catch (ex: Exception) {
            try { isoDep.close() } catch (_: Exception) {}
            call.reject("Gagal membaca chip kartu: ${ex.message}")
        }
    }

    /**
     * Mandiri e-Money:
     * 1) SELECT AID 0000000000000001
     * 2) GET CARD INFO 00 B3 00 00 3F (card PAN in bytes 0..7 BCD)
     * 3) GET BALANCE 00 B5 00 00 0A (4-byte little-endian balance)
     */
    private fun tryReadMandiri(isoDep: IsoDep, uidHex: String): JSObject? {
        val selectResp = isoDep.transceive("00A40400080000000000000001".hexToBytes())
        if (!selectResp.isSuccessSw()) return null

        val infoResp = isoDep.transceive("00B300003F".hexToBytes())
        val balResp = isoDep.transceive("00B500000A".hexToBytes())
        if (!balResp.isSuccessSw() || balResp.size < 6) return null

        val balance = (balResp[0].toInt() and 0xFF) or
            ((balResp[1].toInt() and 0xFF) shl 8) or
            ((balResp[2].toInt() and 0xFF) shl 16) or
            ((balResp[3].toInt() and 0xFF) shl 24)

        val panRaw = if (infoResp.isSuccessSw() && infoResp.size >= 8) {
            infoResp.copyOfRange(0, 8).toHex()
        } else {
            uidHex.padEnd(16, '0').take(16)
        }

        return buildResult(
            issuer = "Mandiri e-Money",
            cardNumber = formatPan(panRaw),
            balance = balance.coerceAtLeast(0),
            chipInfo = "Chip: ISO-DEP Mandiri",
            rawUid = uidHex,
            rawApduHex = balResp.toHex()
        )
    }

    /**
     * BNI TapCash:
     * 1) SELECT AID A000424E49100001
     * 2) READ PURSE 90 32 03 00 00
     */
    private fun tryReadTapCash(isoDep: IsoDep, uidHex: String): JSObject? {
        val selectResp = isoDep.transceive("00A4040008A000424E49100001".hexToBytes())
        if (!selectResp.isSuccessSw()) return null

        val purseResp = isoDep.transceive("9032030000".hexToBytes())
        if (!purseResp.isSuccessSw() || purseResp.size < 16) return null

        // 3-byte signed/unsigned big-endian purse balance (bytes 2..4)
        val balance = ((purseResp[2].toInt() and 0xFF) shl 16) or
            ((purseResp[3].toInt() and 0xFF) shl 8) or
            (purseResp[4].toInt() and 0xFF)

        val panRaw = purseResp.copyOfRange(8, 16).toHex()
        return buildResult(
            issuer = "BNI TapCash",
            cardNumber = formatPan(panRaw),
            balance = balance.coerceAtLeast(0),
            chipInfo = "Chip: ISO-DEP TapCash",
            rawUid = uidHex,
            rawApduHex = purseResp.toHex()
        )
    }

    /**
     * BRI BRIZZI (DESFire ISO-7816 Wrapped):
     * 1) SELECT APP 90 5A 00 00 03 00 00 01 00
     * 2) GET VALUE 90 6C 00 00 01 00 00
     */
    private fun tryReadBrizzi(isoDep: IsoDep, uidHex: String): JSObject? {
        val selectResp = isoDep.transceive("905A00000300000100".hexToBytes())
        if (!selectResp.isDesfireOk()) return null

        val balResp = isoDep.transceive("906C0000010000".hexToBytes())
        if (!balResp.isDesfireOk() || balResp.size < 6) return null

        val balance = (balResp[0].toInt() and 0xFF) or
            ((balResp[1].toInt() and 0xFF) shl 8) or
            ((balResp[2].toInt() and 0xFF) shl 16) or
            ((balResp[3].toInt() and 0xFF) shl 24)

        return buildResult(
            issuer = "BRI BRIZZI",
            cardNumber = formatPan(uidHex.padEnd(16, '0').take(16)),
            balance = balance.coerceAtLeast(0),
            chipInfo = "Chip: DESFire BRIZZI",
            rawUid = uidHex,
            rawApduHex = balResp.toHex()
        )
    }

    /**
     * BCA Flazz Gen 2:
     * 1) SELECT AID A0000000180F0000018001
     * 2) GET BALANCE 90 5C 00 00 00
     */
    private fun tryReadFlazzGen2(isoDep: IsoDep, uidHex: String): JSObject? {
        val selectResp = isoDep.transceive("00A404000BA0000000180F0000018001".hexToBytes())
        if (!selectResp.isSuccessSw()) return null

        val balResp = isoDep.transceive("905C000000".hexToBytes())
        if (!balResp.isSuccessSw() || balResp.size < 6) return null

        val balance = ((balResp[1].toInt() and 0xFF) shl 16) or
            ((balResp[2].toInt() and 0xFF) shl 8) or
            (balResp[3].toInt() and 0xFF)

        return buildResult(
            issuer = "BCA Flazz",
            cardNumber = formatPan(uidHex.padEnd(16, '0').take(16)),
            balance = balance.coerceAtLeast(0),
            chipInfo = "Chip: ISO-DEP Flazz Gen 2",
            rawUid = uidHex,
            rawApduHex = balResp.toHex()
        )
    }

    private fun buildResult(
        issuer: String,
        cardNumber: String,
        balance: Int,
        chipInfo: String,
        rawUid: String,
        rawApduHex: String
    ): JSObject {
        val obj = JSObject()
        obj.put("issuer", issuer)
        obj.put("cardNumber", cardNumber)
        obj.put("balance", balance)
        obj.put("chipInfo", chipInfo)
        obj.put("rawUid", rawUid)
        obj.put("rawApduHex", rawApduHex)
        obj.put("transactions", JSArray())
        return obj
    }

    private fun formatPan(raw: String): String {
        val digits = raw.filter { it.isDigit() || it in 'A'..'F' }.take(16)
        return digits.chunked(4).joinToString(" ")
    }

    private fun ByteArray.isSuccessSw(): Boolean {
        if (size < 2) return false
        return this[size - 2] == 0x90.toByte() && this[size - 1] == 0x00.toByte()
    }

    private fun ByteArray.isDesfireOk(): Boolean {
        if (size < 2) return false
        val sw1 = this[size - 2]
        val sw2 = this[size - 1]
        return (sw1 == 0x91.toByte() && sw2 == 0x00.toByte()) ||
            (sw1 == 0x90.toByte() && sw2 == 0x00.toByte())
    }

    private fun String.hexToBytes(): ByteArray {
        val clean = replace(" ", "")
        return ByteArray(clean.length / 2) { i ->
            clean.substring(i * 2, i * 2 + 2).toInt(16).toByte()
        }
    }

    private fun ByteArray.toHex(): String =
        joinToString("") { "%02X".format(it) }
}
