# Panduan Build Aplikasi Mobile RekapTol (Android Studio & Xcode)

Proyek ini sudah dilengkapi **PWA installable** (untuk langsung di-install dari browser) sekaligus kerangka **Capacitor + plugin jembatan APDU NFC Native** agar chip kartu e-Money (Mandiri e-Money, BNI TapCash, BRI BRIZZI, BCA Flazz Gen 2) bisa dibaca langsung melalui hardware NFC Android & iOS.

## 1. Persiapan Awal Setelah Clone Repository

Pastikan **Node.js (v20 atau v22 LTS)** dan **Android Studio** sudah terpasang di komputer Anda:

```bash
git clone <URL_REPOSITORY_GITHUB_ANDA>
cd <NAMA_FOLDER_REPO>
npm install
npm run build
npx cap sync android
```

## 2. Build Android (`.apk` / `.aab`) di Android Studio

Folder proyek Gradle **`android/`** sudah siap pakai — plugin native **`EMoneyNfcPlugin.java`**, registrasi di **`MainActivity.java`**, dan izin **`NFC` & `CAMERA`** di **`AndroidManifest.xml`** sudah terpasang otomatis di repository ini.

1. Buka folder **`android/`** di **Android Studio** (atau jalankan `npm run cap:android`).
2. Tunggu proses **Gradle Sync** selesai.
3. Sambungkan ponsel Android yang memiliki chip NFC (aktifkan USB Debugging), lalu klik **Run ▶**, atau pilih **Build -> Build Bundle(s) / APK(s) -> Build APK(s)**.
4. Setiap kali Anda mengubah kode web React (`src/`), jalankan ulang `npm run build && npx cap sync android` sebelum build ulang di Android Studio.

## 3. Build iOS (`.ipa`) di Xcode (macOS)

1. Tambahkan platform iOS:
   ```bash
   npx cap add ios
   ```
2. Buka proyek di Xcode:
   ```bash
   npm run build && npx cap sync ios && npx cap open ios
   ```
3. Tambahkan file `native-plugins/ios/EMoneyNfcPlugin.swift` ke target **App** di Xcode.
4. Di tab **Signing & Capabilities** -> klik **+ Capability** -> tambahkan **Near Field Communication Tag Reading**.
5. Salin daftar `NFCReaderUsageDescription` dan `com.apple.developer.nfc.readersession.iso7816.select-identifiers` dari `native-plugins/ios/Info.nfc.plist` ke `ios/App/App/Info.plist`.
6. Pilih perangkat iPhone fisik (CoreNFC tidak berjalan di Simulator) lalu klik **Run / Archive**.
