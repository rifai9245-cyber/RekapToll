export type CardIssuer =
  | 'BNI TapCash'
  | 'Mandiri e-Money'
  | 'BCA Flazz'
  | 'BRI BRIZZI'
  | 'JakCard';

export type TransactionCategory = 'Jalan tol' | 'Parkir' | 'Isi ulang' | 'Lainnya';

export type TransactionSource = 'Kartu' | 'Online';

export type AppThemeId =
  | 'clean-light'
  | 'slate-dark'
  | 'corporate-navy'
  | 'emerald-bank'
  | 'swiss-mono';

export interface ThemeDefinition {
  id: AppThemeId;
  name: string;
  subtitle: string;
  isDark: boolean;
  swatches: {
    canvas: string;
    surface: string;
    accent: string;
    ink: string;
  };
}

export interface EMoneyCard {
  id: string;
  label: string; // e.g. "Veloz / B 1111 XYZ"
  issuer: CardIssuer;
  cardNumber: string; // 16 digits formatted "1234 5678 9012 3456"
  balance: number;
  lastScannedAt: string; // ISO string
  chipInfo: string; // e.g. "Chip: terbatas" or "Chip: standar"
}

export interface OfficialTollReceipt {
  receiptNumber: string;
  operatorName: string;
  operatorBrand: string;
  tollSegment: string;
  entryGate?: string;
  exitGate: string;
  laneCode: string;
  vehicleClass: string;
  sourceUrl?: string;
  receiptImageUrl?: string;
  fetchedAt: string;
}

export interface TransactionItem {
  id: string;
  cardId: string;
  timestamp: string; // ISO string e.g. "2026-11-14T17:03:00"
  location: string; // e.g. "GD.02 PRD.2", "AEON MALL BSD CITY"
  source: TransactionSource;
  category: TransactionCategory;
  amount: number; // negative for toll/parking/other, positive for top-up
  balanceAfter: number;
  note?: string;
  operator?: string; // e.g. "AstraTol", "Travoy", "MMS"
  photoUrl?: string; // data URL or bundled asset path
  photoCapturedAt?: string; // optional timestamp/label
  officialReceipt?: OfficialTollReceipt;
}

export interface ExportSettings {
  sourceFilter: 'Gabungan' | 'Kartu' | 'Online';
  dateMode: 'Rentang' | 'Satu hari';
  dateFrom: string; // YYYY-MM-DD
  dateTo: string; // YYYY-MM-DD
  singleDate: string; // YYYY-MM-DD
  categories: TransactionCategory[];
  sortOrder: 'newest' | 'oldest';
  includeQr: boolean;
  includeReceipts: boolean;
  includePhotos: boolean;
  includeSignatures: boolean;
  pdfStyle: 'resmi' | 'aksen';
  employeeName: string;
  department: string;
  reimburseTitle: string;
  approverName: string;
  excludedIds: string[];
}

export type ClaimStatus =
  | 'Draft'
  | 'Diajukan'
  | 'Disetujui'
  | 'Dibayar'
  | 'Ditolak';

export interface CloudReportItem {
  no: number;
  timestamp: string;
  location: string;
  source: TransactionSource;
  category: TransactionCategory;
  amount: number;
  balanceAfter: number;
  note?: string;
  receiptNumber?: string;
}

export interface CloudReimburseReport {
  id: string;
  ownerId: string;
  cardId: string;
  cardLabel: string;
  cardIssuer: string;
  cardLast4: string;
  title: string;
  employeeName?: string;
  department?: string;
  dateFrom: string;
  dateTo: string;
  totalToll: number;
  totalParking: number;
  totalOther: number;
  totalReimburse: number;
  totalTopUp: number;
  lastBalance: number;
  txCount: number;
  receiptCount: number;
  allHash: string;
  status: ClaimStatus;
  approverName?: string;
  approverNote?: string;
  items: CloudReportItem[];
  createdAtIso: string;
  updatedAtIso: string;
}

export type ActiveTab =
  | 'beranda'
  | 'riwayat'
  | 'online'
  | 'ekspor'
  | 'klaim'
  | 'verifikasi';
