import { Capacitor, registerPlugin } from '@capacitor/core';
import { CardIssuer, TransactionCategory, TransactionItem } from '../types/rekap';

/**
 * ISO 7816-4 APDU protocol profiles for Indonesian e-Money smart cards.
 * Used by both Android (android.nfc.tech.IsoDep) and iOS (CoreNFC NFCISO7816Tag)
 * native plugins to read card number, balance, and chip log entries directly.
 */
export interface BankApduProfile {
  issuer: CardIssuer;
  aids: string[];
  selectApduHex: string;
  readCardNumberApduHex: string;
  readBalanceApduHex: string;
  readHistoryApduHex?: string;
  notes: string;
}

export const INDONESIAN_EMONEY_APDU_PROFILES: BankApduProfile[] = [
  {
    issuer: 'Mandiri e-Money',
    aids: ['0000000000000001'],
    selectApduHex: '00A40400080000000000000001',
    readCardNumberApduHex: '00B300003F',
    readBalanceApduHex: '00B500000A',
    readHistoryApduHex: '00B2010C00',
    notes: 'ISO 14443-A / ISO-DEP (Android & iOS CoreNFC didukung penuh)',
  },
  {
    issuer: 'BNI TapCash',
    aids: ['A000424E49100001', 'A000000000000001'],
    selectApduHex: '00A4040008A000424E49100001',
    readCardNumberApduHex: '9032030000',
    readBalanceApduHex: '9032030000',
    readHistoryApduHex: '9032030001',
    notes: 'ISO-DEP / Purse APDU (Android & iOS CoreNFC didukung)',
  },
  {
    issuer: 'BRI BRIZZI',
    aids: ['D2760000850101', 'A000000396564341'],
    selectApduHex: '905A00000300000100',
    readCardNumberApduHex: '90BD00000700000000170000',
    readBalanceApduHex: '906C0000010000',
    notes: 'DESFire ISO-7816 Wrapped APDU (Android & iOS CoreNFC didukung)',
  },
  {
    issuer: 'BCA Flazz',
    aids: ['A0000000180F0000018001'],
    selectApduHex: '00A404000BA0000000180F0000018001',
    readCardNumberApduHex: '00B0000010',
    readBalanceApduHex: '905C000000',
    notes: 'Flazz Gen 2 ISO-7816 (Android penuh; iOS khusus Gen 2)',
  },
  {
    issuer: 'JakCard',
    aids: ['A0000000041010'],
    selectApduHex: '00A4040007A0000000041010',
    readCardNumberApduHex: '00B0000010',
    readBalanceApduHex: '805C000204',
    notes: 'ISO-DEP (Android penuh)',
  },
];

export interface NativeChipTransaction {
  timestamp: string;
  location: string;
  category: TransactionCategory;
  amount: number;
  balanceAfter: number;
}

export interface NativeEMoneyScanResult {
  issuer: CardIssuer;
  cardNumber: string;
  balance: number;
  chipInfo: string;
  rawUid: string;
  rawApduHex?: string;
  transactions: NativeChipTransaction[];
}

export interface EMoneyNfcPlugin {
  isNfcAvailable(): Promise<{
    available: boolean;
    enabled: boolean;
    platform: 'android' | 'ios' | 'web';
    supportsIsoDep: boolean;
  }>;
  scanEMoneyCard(options?: {
    promptMessage?: string;
    timeoutMs?: number;
  }): Promise<NativeEMoneyScanResult>;
  stopScan(): Promise<void>;
}

export const EMoneyNfc = registerPlugin<EMoneyNfcPlugin>('EMoneyNfc', {
  web: async () => ({
    async isNfcAvailable() {
      const hasWebNfc =
        typeof window !== 'undefined' &&
        'NDEFReader' in (window as unknown as Record<string, unknown>);
      return {
        available: hasWebNfc,
        enabled: hasWebNfc,
        platform: 'web' as const,
        supportsIsoDep: false,
      };
    },
    async scanEMoneyCard() {
      throw new Error(
        'Pembacaan chip APDU/ISO-DEP langsung hanya tersedia pada aplikasi native Android/iOS (Capacitor).'
      );
    },
    async stopScan() {
      // No-op on web
    },
  }),
});

export interface NfcPlatformCapabilities {
  runtime: 'capacitor-android' | 'capacitor-ios' | 'web-nfc' | 'web-desktop';
  supportsNativeIsoDep: boolean;
  supportsWebNfc: boolean;
  label: string;
  description: string;
}

export function getNfcPlatformCapabilities(): NfcPlatformCapabilities {
  const platform = Capacitor.getPlatform();
  if (Capacitor.isNativePlatform() && platform === 'android') {
    return {
      runtime: 'capacitor-android',
      supportsNativeIsoDep: true,
      supportsWebNfc: false,
      label: 'Android Native · ISO-DEP APDU Aktif',
      description:
        'Terhubung langsung ke chip NFC Android (IsoDep) untuk membaca nomor kartu, saldo, dan riwayat e-Money.',
    };
  }
  if (Capacitor.isNativePlatform() && platform === 'ios') {
    return {
      runtime: 'capacitor-ios',
      supportsNativeIsoDep: true,
      supportsWebNfc: false,
      label: 'iOS Native · CoreNFC ISO-7816 Aktif',
      description:
        'Terhubung langsung ke CoreNFC iPhone untuk membaca saldo & chip Mandiri e-Money, TapCash, BRIZZI, dan Flazz Gen 2.',
    };
  }

  const hasWebNfc =
    typeof window !== 'undefined' &&
    'NDEFReader' in (window as unknown as Record<string, unknown>);

  if (hasWebNfc) {
    return {
      runtime: 'web-nfc',
      supportsNativeIsoDep: false,
      supportsWebNfc: true,
      label: 'Browser Web NFC (Terbatas NDEF)',
      description:
        'Browser hanya mendukung deteksi tag NDEF. Build aplikasi native Android/iOS (Capacitor) untuk membaca saldo & mutasi APDU langsung dari chip bank.',
    };
  }

  return {
    runtime: 'web-desktop',
    supportsNativeIsoDep: false,
    supportsWebNfc: false,
    label: 'Mode Web / PWA (Tanpa Sensor ISO-DEP)',
    description:
      'Build proyek ini lewat Android Studio atau Xcode (Capacitor) untuk membaca chip kartu e-Money secara langsung, atau gunakan simulasi & impor CSV di bawah.',
  };
}

/**
 * Format 16-digit PAN string into "XXXX XXXX XXXX XXXX".
 */
export function formatCardPan(rawDigits: string): string {
  const digits = rawDigits.replace(/\D/g, '').slice(0, 16);
  if (digits.length < 4) return rawDigits || '0000 0000 0000 0000';
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
}

/**
 * Parse little-endian 4-byte balance (used by Mandiri e-Money APDU 00 B5 00 00 0A).
 */
export function parseMandiriBalanceFromHex(responseHex: string): number {
  const clean = responseHex.replace(/\s+/g, '').toUpperCase();
  if (clean.length < 8) return 0;
  const b0 = parseInt(clean.slice(0, 2), 16) || 0;
  const b1 = parseInt(clean.slice(2, 4), 16) || 0;
  const b2 = parseInt(clean.slice(4, 6), 16) || 0;
  const b3 = parseInt(clean.slice(6, 8), 16) || 0;
  return b0 + (b1 << 8) + (b2 << 16) + (b3 << 24);
}

/**
 * Parse big-endian 3-byte or 4-byte balance (used by BNI TapCash / BCA Flazz).
 */
export function parseBigEndianBalanceFromHex(
  responseHex: string,
  byteOffset = 0,
  byteLength = 3
): number {
  const clean = responseHex.replace(/\s+/g, '').toUpperCase();
  const start = byteOffset * 2;
  const slice = clean.slice(start, start + byteLength * 2);
  if (!slice) return 0;
  return parseInt(slice, 16) || 0;
}

/**
 * Convert native chip scan output into RekapTol TransactionItems ready to append.
 */
export function mapNativeScanToTransactions(
  scan: NativeEMoneyScanResult
): Omit<TransactionItem, 'id' | 'cardId'>[] {
  return scan.transactions.map((tx) => ({
    timestamp: tx.timestamp,
    location: tx.location,
    source: 'Kartu',
    category: tx.category,
    amount: tx.amount,
    balanceAfter: tx.balanceAfter,
  }));
}

export async function scanEMoneyCardNative(
  promptMessage = 'Tempelkan kartu e-Money di bagian belakang ponsel...'
): Promise<NativeEMoneyScanResult> {
  const availability = await EMoneyNfc.isNfcAvailable();
  if (!availability.supportsIsoDep) {
    throw new Error(
      'Sensor ISO-DEP Native tidak tersedia di browser. Gunakan build aplikasi Android (.apk) atau iOS (.ipa) melalui Capacitor.'
    );
  }
  if (!availability.enabled) {
    throw new Error(
      'Sensor NFC ponsel sedang nonaktif. Aktifkan NFC di Pengaturan perangkat Anda lalu coba lagi.'
    );
  }
  return EMoneyNfc.scanEMoneyCard({
    promptMessage,
    timeoutMs: 30000,
  });
}
