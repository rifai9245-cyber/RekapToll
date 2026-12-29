import Foundation
import Capacitor
import CoreNFC

/**
 * RekapTol Native iOS Capacitor Plugin for reading Indonesian e-Money smart cards
 * over Apple CoreNFC (NFCTagReaderSession + NFCISO7816Tag APDU commands).
 *
 * Placement after `npx cap add ios`:
 *   ios/App/App/Plugins/EMoneyNfcPlugin.swift
 * Add to Xcode Capabilities:
 *   Near Field Communication Tag Reading (entitlement: com.apple.developer.nfc.readersession.formats = TAG)
 * Add AIDs from native-plugins/ios/Info.nfc.plist into ios/App/App/Info.plist.
 */
@objc(EMoneyNfcPlugin)
public class EMoneyNfcPlugin: CAPPlugin, CAPBridgedPlugin, NFCTagReaderSessionDelegate {
    public let identifier = "EMoneyNfcPlugin"
    public let jsName = "EMoneyNfc"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isNfcAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scanEMoneyCard", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopScan", returnType: CAPPluginReturnPromise)
    ]

    private var nfcSession: NFCTagReaderSession?
    private var pendingCall: CAPPluginCall?

    @objc func isNfcAvailable(_ call: CAPPluginCall) {
        let supported = NFCTagReaderSession.readingAvailable
        call.resolve([
            "available": supported,
            "enabled": supported,
            "platform": "ios",
            "supportsIsoDep": supported
        ])
    }

    @objc func scanEMoneyCard(_ call: CAPPluginCall) {
        guard NFCTagReaderSession.readingAvailable else {
            call.reject("Perangkat iOS ini tidak mendukung CoreNFC Tag Reading.")
            return
        }

        pendingCall = call
        let prompt = call.getString("promptMessage") ?? "Tempelkan kartu e-Money di bagian atas iPhone..."

        DispatchQueue.main.async {
            self.nfcSession = NFCTagReaderSession(pollingOption: [.iso14443], delegate: self, queue: nil)
            self.nfcSession?.alertMessage = prompt
            self.nfcSession?.begin()
        }
    }

    @objc func stopScan(_ call: CAPPluginCall) {
        nfcSession?.invalidate()
        nfcSession = nil
        pendingCall = nil
        call.resolve()
    }

    public func tagReaderSessionDidBecomeActive(_ session: NFCTagReaderSession) {
        // CoreNFC session active
    }

    public func tagReaderSession(_ session: NFCTagReaderSession, didInvalidateWithError error: Error) {
        if let call = pendingCall {
            pendingCall = nil
            call.reject("Sesi NFC iOS berakhir: \(error.localizedDescription)")
        }
        nfcSession = nil
    }

    public func tagReaderSession(_ session: NFCTagReaderSession, didDetect tags: [NFCTag]) {
        guard let firstTag = tags.first else { return }

        session.connect(to: firstTag) { [weak self] error in
            guard let self = self else { return }
            if let error = error {
                session.invalidate(errorMessage: "Gagal terhubung ke kartu: \(error.localizedDescription)")
                return
            }

            switch firstTag {
            case .iso7816(let isoTag):
                self.readIso7816Card(isoTag: isoTag, session: session)
            default:
                session.invalidate(errorMessage: "Kartu bukan ISO-7816 (e-Money generasi baru).")
            }
        }
    }

    private func readIso7816Card(isoTag: NFCISO7816Tag, session: NFCTagReaderSession) {
        let uidHex = isoTag.identifier.hexString
        let aidHex = isoTag.initialSelectedAID.uppercased()

        if aidHex == "0000000000000001" {
            readMandiri(isoTag: isoTag, uidHex: uidHex, session: session)
        } else if aidHex == "A000424E49100001" || aidHex == "A000000000000001" {
            readTapCash(isoTag: isoTag, uidHex: uidHex, session: session)
        } else if aidHex == "A0000000180F0000018001" {
            readFlazzGen2(isoTag: isoTag, uidHex: uidHex, session: session)
        } else {
            // Fallback: try Mandiri balance APDU directly
            readMandiri(isoTag: isoTag, uidHex: uidHex, session: session)
        }
    }

    private func readMandiri(isoTag: NFCISO7816Tag, uidHex: String, session: NFCTagReaderSession) {
        guard let infoCmd = NFCISO7816APDU(data: Data(hexString: "00B300003F")),
              let balCmd = NFCISO7816APDU(data: Data(hexString: "00B500000A")) else {
            session.invalidate(errorMessage: "Perintah APDU tidak valid.")
            return
        }

        isoTag.sendCommand(apdu: infoCmd) { infoData, _, _, _ in
            isoTag.sendCommand(apdu: balCmd) { balData, sw1, sw2, err in
                if let err = err {
                    session.invalidate(errorMessage: "Gagal membaca saldo: \(err.localizedDescription)")
                    return
                }
                guard sw1 == 0x90, sw2 == 0x00, balData.count >= 4 else {
                    session.invalidate(errorMessage: "Respon saldo Mandiri tidak dikenali.")
                    return
                }
                let bytes = [UInt8](balData)
                let balance = Int(bytes[0]) | (Int(bytes[1]) << 8) | (Int(bytes[2]) << 16) | (Int(bytes[3]) << 24)
                let panRaw = infoData.count >= 8 ? infoData.prefix(8).hexString : uidHex.padding(toLength: 16, withPad: "0", startingAt: 0)

                self.finishSuccess(
                    session: session,
                    issuer: "Mandiri e-Money",
                    cardNumber: self.formatPan(panRaw),
                    balance: max(0, balance),
                    chipInfo: "Chip: CoreNFC Mandiri",
                    rawUid: uidHex,
                    rawApduHex: balData.hexString
                )
            }
        }
    }

    private func readTapCash(isoTag: NFCISO7816Tag, uidHex: String, session: NFCTagReaderSession) {
        guard let purseCmd = NFCISO7816APDU(data: Data(hexString: "9032030000")) else {
            session.invalidate(errorMessage: "Perintah APDU TapCash tidak valid.")
            return
        }

        isoTag.sendCommand(apdu: purseCmd) { data, sw1, sw2, err in
            if let err = err {
                session.invalidate(errorMessage: "Gagal membaca TapCash: \(err.localizedDescription)")
                return
            }
            guard sw1 == 0x90, sw2 == 0x00, data.count >= 16 else {
                session.invalidate(errorMessage: "Respon saldo BNI TapCash tidak dikenali.")
                return
            }
            let bytes = [UInt8](data)
            let balance = (Int(bytes[2]) << 16) | (Int(bytes[3]) << 8) | Int(bytes[4])
            let panRaw = data.subdata(in: 8..<16).hexString

            self.finishSuccess(
                session: session,
                issuer: "BNI TapCash",
                cardNumber: self.formatPan(panRaw),
                balance: max(0, balance),
                chipInfo: "Chip: CoreNFC TapCash",
                rawUid: uidHex,
                rawApduHex: data.hexString
            )
        }
    }

    private func readFlazzGen2(isoTag: NFCISO7816Tag, uidHex: String, session: NFCTagReaderSession) {
        guard let balCmd = NFCISO7816APDU(data: Data(hexString: "905C000000")) else {
            session.invalidate(errorMessage: "Perintah APDU Flazz tidak valid.")
            return
        }

        isoTag.sendCommand(apdu: balCmd) { data, sw1, sw2, err in
            if let err = err {
                session.invalidate(errorMessage: "Gagal membaca Flazz: \(err.localizedDescription)")
                return
            }
            guard sw1 == 0x90, sw2 == 0x00, data.count >= 4 else {
                session.invalidate(errorMessage: "Respon saldo Flazz Gen 2 tidak dikenali.")
                return
            }
            let bytes = [UInt8](data)
            let balance = (Int(bytes[1]) << 16) | (Int(bytes[2]) << 8) | Int(bytes[3])
            let panRaw = uidHex.padding(toLength: 16, withPad: "0", startingAt: 0)

            self.finishSuccess(
                session: session,
                issuer: "BCA Flazz",
                cardNumber: self.formatPan(panRaw),
                balance: max(0, balance),
                chipInfo: "Chip: CoreNFC Flazz Gen 2",
                rawUid: uidHex,
                rawApduHex: data.hexString
            )
        }
    }

    private func finishSuccess(
        session: NFCTagReaderSession,
        issuer: String,
        cardNumber: String,
        balance: Int,
        chipInfo: String,
        rawUid: String,
        rawApduHex: String
    ) {
        session.alertMessage = "\(issuer) terbaca · Saldo Rp \(balance)"
        session.invalidate()

        if let call = pendingCall {
            pendingCall = nil
            call.resolve([
                "issuer": issuer,
                "cardNumber": cardNumber,
                "balance": balance,
                "chipInfo": chipInfo,
                "rawUid": rawUid,
                "rawApduHex": rawApduHex,
                "transactions": []
            ])
        }
        nfcSession = nil
    }

    private func formatPan(_ raw: String) -> String {
        let chars = Array(raw.prefix(16))
        return stride(from: 0, to: chars.count, by: 4)
            .map { String(chars[$0..<min($0 + 4, chars.count)]) }
            .joined(separator: " ")
    }
}

private extension Data {
    init(hexString: String) {
        let clean = hexString.replacingOccurrences(of: " ", with: "")
        var bytes = [UInt8]()
        var idx = clean.startIndex
        while idx < clean.endIndex {
            let nextIdx = clean.index(idx, offsetBy: 2, limitedBy: clean.endIndex) ?? clean.endIndex
            if let byte = UInt8(clean[idx..<nextIdx], radix: 16) {
                bytes.append(byte)
            }
            idx = nextIdx
        }
        self.init(bytes)
    }

    var hexString: String {
        map { String(format: "%02X", $0) }.joined()
    }
}
