import {
  CardIssuer,
  EMoneyCard,
  TransactionCategory,
  TransactionItem,
} from '../types/rekap';

export const SAMPLE_PHOTO_DROP_BARANG =
  '/src/assets/images/activity_drop_barang_1798539967093.jpg';
export const SAMPLE_PHOTO_VISIT_CLIENT =
  '/src/assets/images/activity_visit_client_1798539967967.jpg';

export const ISSUER_LIST: CardIssuer[] = [
  'BNI TapCash',
  'Mandiri e-Money',
  'BCA Flazz',
  'BRI BRIZZI',
  'JakCard',
];

export const ISSUER_ACCENTS: Record<
  CardIssuer,
  { bg: string; text: string; short: string }
> = {
  'BNI TapCash': { bg: '#0f766e', text: '#ffffff', short: 'TapCash' },
  'Mandiri e-Money': { bg: '#1d4ed8', text: '#ffffff', short: 'e-Money' },
  'BCA Flazz': { bg: '#0369a1', text: '#ffffff', short: 'Flazz' },
  'BRI BRIZZI': { bg: '#1e40af', text: '#ffffff', short: 'BRIZZI' },
  JakCard: { bg: '#b91c1c', text: '#ffffff', short: 'JakCard' },
};

export const INITIAL_CARDS: EMoneyCard[] = [
  {
    id: 'card-bni-veloz',
    label: 'Veloz / B 1111 XYZ',
    issuer: 'BNI TapCash',
    cardNumber: '7546 1102 8834 9021',
    balance: 58000,
    lastScannedAt: '2026-11-18T11:36:00',
    chipInfo: 'Chip: terbatas',
  },
  {
    id: 'card-mandiri-innova',
    label: 'Innova / B 2094 RFS',
    issuer: 'Mandiri e-Money',
    cardNumber: '1234 5678 9012 3456',
    balance: 170000,
    lastScannedAt: '2026-10-29T16:49:00',
    chipInfo: 'Chip: terbatas',
  },
  {
    id: 'card-bca-ops',
    label: 'Operasional Kantor',
    issuer: 'BCA Flazz',
    cardNumber: '6013 5008 4412 7781',
    balance: 245000,
    lastScannedAt: '2026-11-15T09:12:00',
    chipInfo: 'Chip: standar',
  },
];

export const INITIAL_TRANSACTIONS: TransactionItem[] = [
  // Card 1: Veloz / B 1111 XYZ · BNI TapCash (mirrors attachment 1 & 7)
  {
    id: 'tx-1',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-14T17:03:00',
    location: 'GD.02 PRD.2',
    source: 'Kartu',
    category: 'Jalan tol',
    amount: -9500,
    balanceAfter: 58000,
  },
  {
    id: 'tx-2',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-14T16:50:00',
    location: 'BSD Barat',
    source: 'Kartu',
    category: 'Jalan tol',
    amount: -6000,
    balanceAfter: 67500,
    note: 'Visit client',
    operator: 'Travoy',
    photoUrl: SAMPLE_PHOTO_VISIT_CLIENT,
    photoCapturedAt: '14 Nov 2026, 16:42',
    officialReceipt: {
      receiptNumber: 'TRV-20261114-084219',
      operatorName: 'PT Bintaro Serpong Damai / Travoy',
      operatorBrand: 'Travoy',
      tollSegment: 'Ulujami – Serpong',
      entryGate: 'GT Pondok Aren',
      exitGate: 'GT BSD Barat',
      laneCode: 'Gardu 03 (GTO)',
      vehicleClass: 'Golongan I',
      sourceUrl: 'https://travoy.jasamarga.co.id',
      fetchedAt: '2026-11-18T11:30:00',
    },
  },
  {
    id: 'tx-3',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-14T14:26:00',
    location: 'AEON MALL BSD CITY',
    source: 'Kartu',
    category: 'Parkir',
    amount: -16000,
    balanceAfter: 73500,
    note: 'Drop barang di gudang',
    photoUrl: SAMPLE_PHOTO_DROP_BARANG,
    photoCapturedAt: '14 Nov 2026, 14:15',
  },
  {
    id: 'tx-4',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-14T11:39:00',
    location: 'BSD Timur 2',
    source: 'Kartu',
    category: 'Jalan tol',
    amount: -6000,
    balanceAfter: 89500,
  },
  {
    id: 'tx-5',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-14T11:34:00',
    location: 'GD.05 PRD.1',
    source: 'Kartu',
    category: 'Jalan tol',
    amount: -9500,
    balanceAfter: 95500,
  },
  {
    id: 'tx-6',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-10T21:36:00',
    location: 'Exchange Mall Bintaro',
    source: 'Kartu',
    category: 'Parkir',
    amount: -9000,
    balanceAfter: 105000,
    note: 'Dinner koordinasi proyek',
  },
  {
    id: 'tx-7',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-10T13:17:00',
    location: 'Subang',
    source: 'Kartu',
    category: 'Isi ulang',
    amount: 100000,
    balanceAfter: 114000,
  },
  {
    id: 'tx-8',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-10T13:06:00',
    location: 'RAWA BUAYA SELATAN',
    source: 'Kartu',
    category: 'Jalan tol',
    amount: -17000,
    balanceAfter: 14000,
  },
  {
    id: 'tx-9',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-10T12:59:00',
    location: 'MERUYA UTARA 2',
    source: 'Kartu',
    category: 'Jalan tol',
    amount: -25500,
    balanceAfter: 31000,
  },
  {
    id: 'tx-10',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-09T14:23:00',
    location: 'Tomang',
    source: 'Kartu',
    category: 'Jalan tol',
    amount: -11000,
    balanceAfter: 56500,
  },
  {
    id: 'tx-11',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-09T10:00:00',
    location: 'Tol Jauh',
    source: 'Kartu',
    category: 'Jalan tol',
    amount: -19500,
    balanceAfter: 67500,
  },
  {
    id: 'tx-12',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-09T09:05:00',
    location: 'GT Pondok Ranji',
    source: 'Kartu',
    category: 'Jalan tol',
    amount: -17000,
    balanceAfter: 87000,
  },
  {
    id: 'tx-13',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-08T18:11:00',
    location: 'GD.04 PRD.2',
    source: 'Kartu',
    category: 'Jalan tol',
    amount: -9500,
    balanceAfter: 104000,
  },
  {
    id: 'tx-14',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-08T18:07:00',
    location: 'GT Benda',
    source: 'Kartu',
    category: 'Jalan tol',
    amount: -21500,
    balanceAfter: 113500,
  },
  {
    id: 'tx-15',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-08T17:47:00',
    location: 'Cikupa',
    source: 'Kartu',
    category: 'Jalan tol',
    amount: -43500,
    balanceAfter: 135000,
    operator: 'AstraTol',
    officialReceipt: {
      receiptNumber: 'AST-20261108-519044',
      operatorName: 'PT Marga Mandalasakti (AstraTol)',
      operatorBrand: 'AstraTol',
      tollSegment: 'Tangerang – Merak',
      entryGate: 'GT Serang Barat',
      exitGate: 'GT Cikupa',
      laneCode: 'Gardu 07 (GTO)',
      vehicleClass: 'Golongan I',
      sourceUrl: 'https://astratol.co.id',
      fetchedAt: '2026-11-18T11:32:00',
    },
  },
  {
    id: 'tx-16',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-06T20:54:00',
    location: 'SERANG BARAT',
    source: 'Kartu',
    category: 'Jalan tol',
    amount: -39500,
    balanceAfter: 178500,
    note: 'Survey lokasi cabang',
  },
  {
    id: 'tx-17',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-06T20:09:00',
    location: 'CIKUPA',
    source: 'Kartu',
    category: 'Jalan tol',
    amount: -8500,
    balanceAfter: 218000,
  },
  {
    id: 'tx-18',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-06T19:45:00',
    location: 'GT Cikunir',
    source: 'Kartu',
    category: 'Jalan tol',
    amount: -21500,
    balanceAfter: 226500,
  },
  {
    id: 'tx-19',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-06T19:34:00',
    location: 'GD.03 PRD.2',
    source: 'Kartu',
    category: 'Jalan tol',
    amount: -9500,
    balanceAfter: 248000,
  },
  {
    id: 'tx-20',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-06T18:03:00',
    location: 'Subang',
    source: 'Kartu',
    category: 'Isi ulang',
    amount: 100000,
    balanceAfter: 257500,
  },
  {
    id: 'tx-21',
    cardId: 'card-bni-veloz',
    timestamp: '2026-11-06T18:02:00',
    location: 'Subang',
    source: 'Kartu',
    category: 'Isi ulang',
    amount: 100000,
    balanceAfter: 157500,
  },

  // Card 2: Mandiri e-Money (mirrors attachment 2, 3, 5)
  {
    id: 'tx-m1',
    cardId: 'card-mandiri-innova',
    timestamp: '2026-10-25T08:10:00',
    location: 'Gerbang tol: Karawang Barat',
    source: 'Online',
    category: 'Jalan tol',
    amount: -25000,
    balanceAfter: 170000,
    operator: 'AstraTol',
    note: 'Kunjungan pabrik Karawang',
    officialReceipt: {
      receiptNumber: 'AST-20261025-881204',
      operatorName: 'PT Jasa Marga & Astra Infra',
      operatorBrand: 'AstraTol',
      tollSegment: 'Jakarta – Cikampek',
      entryGate: 'GT Halim',
      exitGate: 'GT Karawang Barat',
      laneCode: 'Gardu 02 (GTO)',
      vehicleClass: 'Golongan I',
      sourceUrl: 'https://astratol.co.id',
      fetchedAt: '2026-10-29T16:40:00',
    },
  },
  {
    id: 'tx-m2',
    cardId: 'card-mandiri-innova',
    timestamp: '2026-10-22T15:40:00',
    location: 'Senayan City Parkir',
    source: 'Kartu',
    category: 'Parkir',
    amount: -18000,
    balanceAfter: 195000,
    note: 'Meeting vendor',
  },
  {
    id: 'tx-m3',
    cardId: 'card-mandiri-innova',
    timestamp: '2026-10-18T13:30:00',
    location: 'GT Dalam Kota Semanggi',
    source: 'Kartu',
    category: 'Jalan tol',
    amount: -12500,
    balanceAfter: 213000,
  },
  {
    id: 'tx-m4',
    cardId: 'card-mandiri-innova',
    timestamp: '2026-10-15T10:15:00',
    location: 'Livin Mandiri Top Up',
    source: 'Kartu',
    category: 'Isi ulang',
    amount: 150000,
    balanceAfter: 225500,
  },
  {
    id: 'tx-m5',
    cardId: 'card-mandiri-innova',
    timestamp: '2026-10-09T20:14:00',
    location: 'Gerbang tol: Kunciran 4',
    source: 'Online',
    category: 'Jalan tol',
    amount: -21500,
    balanceAfter: 75500,
    operator: 'Travoy',
    officialReceipt: {
      receiptNumber: 'TRV-20261009-330192',
      operatorName: 'PT Jasa Marga (Persero) Tbk',
      operatorBrand: 'Travoy',
      tollSegment: 'JORR II Kunciran – Serpong',
      exitGate: 'GT Kunciran 4',
      laneCode: 'Gardu 05 (GTO)',
      vehicleClass: 'Golongan I',
      sourceUrl: 'https://travoy.jasamarga.co.id',
      fetchedAt: '2026-10-29T16:41:00',
    },
  },
  {
    id: 'tx-m6',
    cardId: 'card-mandiri-innova',
    timestamp: '2026-10-05T09:20:00',
    location: 'Gerbang tol: Cikampek Utama',
    source: 'Online',
    category: 'Jalan tol',
    amount: -27000,
    balanceAfter: 97000,
    operator: 'Travoy',
    officialReceipt: {
      receiptNumber: 'TRV-20261005-119820',
      operatorName: 'PT Jasa Marga (Persero) Tbk',
      operatorBrand: 'Travoy',
      tollSegment: 'Jakarta – Cikampek',
      entryGate: 'GT Halim',
      exitGate: 'GT Cikampek Utama',
      laneCode: 'Gardu 09 (GTO)',
      vehicleClass: 'Golongan I',
      sourceUrl: 'https://travoy.jasamarga.co.id',
      fetchedAt: '2026-10-29T16:41:00',
    },
  },

  // Card 3: BCA Flazz
  {
    id: 'tx-f1',
    cardId: 'card-bca-ops',
    timestamp: '2026-11-15T08:45:00',
    location: 'GT Veteran Bintaro',
    source: 'Kartu',
    category: 'Jalan tol',
    amount: -17000,
    balanceAfter: 245000,
    note: 'Antar dokumen kontrak',
  },
  {
    id: 'tx-f2',
    cardId: 'card-bca-ops',
    timestamp: '2026-11-14T16:20:00',
    location: 'Grand Indonesia Parkir',
    source: 'Kartu',
    category: 'Parkir',
    amount: -20000,
    balanceAfter: 262000,
    note: 'Presentasi klien',
  },
  {
    id: 'tx-f3',
    cardId: 'card-bca-ops',
    timestamp: '2026-11-12T10:05:00',
    location: 'BCA Mobile Top Up',
    source: 'Kartu',
    category: 'Isi ulang',
    amount: 200000,
    balanceAfter: 282000,
  },
];

// Formatting utilities (Indonesian locale)
const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const MONTHS_LONG = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const DAYS_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const DAYS_LONG = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export function formatRupiah(amount: number, showSign = false): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (!showSign) {
    return `Rp ${formatted}`;
  }
  if (amount > 0) return `+Rp ${formatted}`;
  if (amount < 0) return `-Rp ${formatted}`;
  return `Rp 0`;
}

export function formatDateTimeTable(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function formatTimeOnly(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${min}`;
}

export function formatShortDate(dateStr: string): string {
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDayGroupShort(dateKey: string): string {
  const d = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return `${DAYS_SHORT[d.getDay()]}, ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

export function formatDayGroupLong(dateKey: string): string {
  const d = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return `${DAYS_LONG[d.getDay()]}, ${d.getDate()} ${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatFullTimestampId(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${date.getDate()} ${MONTHS_LONG[date.getMonth()]} ${date.getFullYear()} pukul ${hh}.${min}`;
}

export function formatLastReadId(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${DAYS_SHORT[d.getDay()]}, ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}, ${hh}:${min}`;
}

export function toDateKey(iso: string): string {
  return iso.slice(0, 10);
}

/**
 * Automatically categorizes a location/description into Jalan tol, Parkir, Isi ulang, or Lainnya
 */
export function autoDetectCategory(
  location: string,
  amount?: number
): TransactionCategory {
  const lower = location.toLowerCase();
  if (
    (amount !== undefined && amount > 0) ||
    lower.includes('isi ulang') ||
    lower.includes('top up') ||
    lower.includes('topup') ||
    lower.includes('livin') ||
    lower.includes('bca mobile') ||
    lower.includes('subang')
  ) {
    return 'Isi ulang';
  }
  if (
    lower.includes('parkir') ||
    lower.includes('mall') ||
    lower.includes('plaza') ||
    lower.includes('aeon') ||
    lower.includes('senayan') ||
    lower.includes('grand indonesia') ||
    lower.includes('secure parking') ||
    lower.includes('gedung') ||
    lower.includes('bintaro')
  ) {
    return 'Parkir';
  }
  if (
    lower.includes('tol') ||
    lower.includes('gt ') ||
    lower.includes('gd.') ||
    lower.includes('gerbang') ||
    lower.includes('bsd') ||
    lower.includes('cikupa') ||
    lower.includes('tomang') ||
    lower.includes('meruya') ||
    lower.includes('rawa buaya') ||
    lower.includes('serang') ||
    lower.includes('karawang') ||
    lower.includes('kunciran') ||
    lower.includes('cikunir') ||
    lower.includes('pondok ranji') ||
    lower.includes('benda')
  ) {
    return 'Jalan tol';
  }
  return 'Lainnya';
}

export function compressImageFile(file: File, maxWidth = 960): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Gagal memproses gambar'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('File gambar tidak valid'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('Gagal membaca file'));
    reader.readAsDataURL(file);
  });
}

export async function urlToDataUrl(url: string): Promise<string | null> {
  if (url.startsWith('data:image/')) return url;
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}
