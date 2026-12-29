import QRCode from 'qrcode';
import {
  EMoneyCard,
  ExportSettings,
  TransactionCategory,
  TransactionItem,
} from '../types/rekap';
import { computeReportTotals, getEffectiveDateRange } from './exportEngine';

export type CompactCategoryCode = 'T' | 'P' | 'U' | 'L';

// Tuple: [rowNo, "DD/MM HH:mm", location, catCode, amount, hasReceipt(0|1)]
export type CompactQrRow = [
  number,
  string,
  string,
  CompactCategoryCode,
  number,
  0 | 1,
];

export interface VerificationPayloadBody {
  v: 1;
  pg: number;
  tp: number;
  lbl: string;
  iss: string;
  c4: string;
  fr: string;
  to: string;
  gen: string;
  emp?: string;
  dep?: string;
  bal: number;
  cnt: number;
  rc: number;
  tol: number;
  prk: number;
  rmb: number;
  top: number;
  allHash: string;
  rows: CompactQrRow[];
}

export interface SignedVerificationPayload extends VerificationPayloadBody {
  sig: string;
}

export interface VerificationResult {
  status: 'valid' | 'tampered' | 'invalid';
  reason: string;
  payload?: SignedVerificationPayload;
  computedSig?: string;
  embeddedSig?: string;
}

const VERIFY_NAMESPACE = 'REKAPTOL-FINANCE-SEAL-2026-V1';

export function categoryToCode(cat: TransactionCategory): CompactCategoryCode {
  if (cat === 'Jalan tol') return 'T';
  if (cat === 'Parkir') return 'P';
  if (cat === 'Isi ulang') return 'U';
  return 'L';
}

export function codeToCategory(code: CompactCategoryCode): TransactionCategory {
  if (code === 'T') return 'Jalan tol';
  if (code === 'P') return 'Parkir';
  if (code === 'U') return 'Isi ulang';
  return 'Lainnya';
}

function fnv1aHex(str: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0')
  ).toUpperCase();
}

export async function sha256Short(input: string): Promise<string> {
  try {
    if (
      typeof crypto !== 'undefined' &&
      crypto.subtle &&
      typeof TextEncoder !== 'undefined'
    ) {
      const data = new TextEncoder().encode(input);
      const buf = await crypto.subtle.digest('SHA-256', data);
      const bytes = Array.from(new Uint8Array(buf));
      return bytes
        .slice(0, 8)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
    }
  } catch {
    // Fallback below if subtle crypto unavailable
  }
  return fnv1aHex(input);
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(token: string): string {
  const padded =
    token.replace(/-/g, '+').replace(/_/g, '/') +
    '==='.slice((token.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function formatCompactTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(5, 16);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${min}`;
}

export async function buildSignedPayload(
  card: EMoneyCard,
  rows: TransactionItem[],
  settings: ExportSettings,
  pageNumber = 1,
  totalPages = 1
): Promise<SignedVerificationPayload> {
  const range = getEffectiveDateRange(settings, rows);
  const totals = computeReportTotals(rows);
  const receiptCount = rows.filter((r) => Boolean(r.officialReceipt)).length;

  // Full digest across ALL rows so even if >22 rows are truncated for QR size,
  // the full dataset fingerprint is cryptographically bound.
  const allRowsFingerprint = rows
    .map(
      (r, idx) =>
        `${idx + 1}|${r.timestamp}|${r.location}|${r.category}|${r.amount}|${r.balanceAfter}|${r.officialReceipt?.receiptNumber ?? ''}`
    )
    .join(';');
  const allHash = await sha256Short(
    `${VERIFY_NAMESPACE}|ALL|${allRowsFingerprint}`
  );

  // Keep QR compact & crisp when printed (max 24 rows embedded directly)
  const compactRows: CompactQrRow[] = rows.slice(0, 24).map((r, idx) => [
    idx + 1,
    formatCompactTimestamp(r.timestamp),
    r.location.slice(0, 22),
    categoryToCode(r.category),
    r.amount,
    r.officialReceipt ? 1 : 0,
  ]);

  const now = new Date();
  const gen = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const body: VerificationPayloadBody = {
    v: 1,
    pg: pageNumber,
    tp: totalPages,
    lbl: card.label.slice(0, 32),
    iss: card.issuer,
    c4: card.cardNumber.replace(/\D/g, '').slice(-4) || '0000',
    fr: range.from,
    to: range.to,
    gen,
    ...(settings.employeeName.trim()
      ? { emp: settings.employeeName.trim().slice(0, 32) }
      : {}),
    ...(settings.department.trim()
      ? { dep: settings.department.trim().slice(0, 24) }
      : {}),
    bal: card.balance,
    cnt: rows.length,
    rc: receiptCount,
    tol: totals.tollTotal,
    prk: totals.parkingTotal,
    rmb: totals.reimburseTotal,
    top: totals.topUpTotal,
    allHash,
    rows: compactRows,
  };

  const sig = await sha256Short(`${VERIFY_NAMESPACE}|${JSON.stringify(body)}`);
  return { ...body, sig };
}

export function buildVerificationUrlFromPayload(
  payload: SignedVerificationPayload
): string {
  const token = toBase64Url(JSON.stringify(payload));
  const base =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://rekaptol.app/';
  return `${base}?verify=${token}`;
}

export function buildCloudReportQrUrl(
  reportId: string,
  pageNumber = 1,
  totalPages = 1
): string {
  const base =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://rekaptol.app/';
  return `${base}?rid=${encodeURIComponent(reportId)}&pg=${pageNumber}&tp=${totalPages}`;
}

export async function generateCloudShortPageQr(
  reportId: string,
  pageNumber = 1,
  totalPages = 1
): Promise<{ dataUrl: string; verifyUrl: string }> {
  const verifyUrl = buildCloudReportQrUrl(reportId, pageNumber, totalPages);
  const dataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 240,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
  return { dataUrl, verifyUrl };
}

export function extractCloudReportId(
  rawInput: string
): { reportId: string; pageNumber?: number; totalPages?: number } | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  try {
    if (trimmed.includes('rid=')) {
      const url = trimmed.startsWith('http')
        ? new URL(trimmed)
        : new URL(`https://local.test/${trimmed.replace(/^\?/, '?')}`);
      const rid = url.searchParams.get('rid')?.trim();
      if (rid && /^[a-zA-Z0-9_\-]+$/.test(rid)) {
        const pg = Number(url.searchParams.get('pg') || 0) || undefined;
        const tp = Number(url.searchParams.get('tp') || 0) || undefined;
        return { reportId: rid, pageNumber: pg, totalPages: tp };
      }
    }
  } catch {
    const match = trimmed.match(/rid=([a-zA-Z0-9_\-]+)/);
    if (match?.[1]) return { reportId: match[1] };
  }

  if (/^RPT-[A-Z0-9\-]{4,32}$/i.test(trimmed)) {
    return { reportId: trimmed.toUpperCase() };
  }

  return null;
}

export async function generateSignedPageQr(
  card: EMoneyCard,
  rows: TransactionItem[],
  settings: ExportSettings,
  pageNumber = 1,
  totalPages = 1
): Promise<{ dataUrl: string; verifyUrl: string; payload: SignedVerificationPayload }> {
  const payload = await buildSignedPayload(
    card,
    rows,
    settings,
    pageNumber,
    totalPages
  );
  const verifyUrl = buildVerificationUrlFromPayload(payload);
  const dataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 240,
    margin: 1,
    errorCorrectionLevel: 'L',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
  return { dataUrl, verifyUrl, payload };
}

export function extractVerifyToken(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  try {
    if (trimmed.includes('verify=')) {
      const url = trimmed.startsWith('http')
        ? new URL(trimmed)
        : new URL(`https://local.test/${trimmed.replace(/^\?/, '?')}`);
      const token = url.searchParams.get('verify');
      if (token) return token.trim();
    }
  } catch {
    const match = trimmed.match(/verify=([A-Za-z0-9_-]+)/);
    if (match?.[1]) return match[1];
  }

  // Raw base64url token directly
  if (/^[A-Za-z0-9_-]{20,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export async function parseAndVerifyQrInput(
  rawInput: string
): Promise<VerificationResult> {
  const token = extractVerifyToken(rawInput);
  if (!token) {
    return {
      status: 'invalid',
      reason:
        'Kode QR tidak dikenali sebagai tautan verifikasi resmi RekapTol.',
    };
  }

  try {
    const jsonStr = fromBase64Url(token);
    const parsed = JSON.parse(jsonStr) as Partial<SignedVerificationPayload>;

    if (
      !parsed ||
      parsed.v !== 1 ||
      typeof parsed.sig !== 'string' ||
      !Array.isArray(parsed.rows) ||
      typeof parsed.rmb !== 'number'
    ) {
      return {
        status: 'invalid',
        reason: 'Struktur data QR rusak atau tidak sesuai format RekapTol v1.',
      };
    }

    const { sig: embeddedSig, ...body } = parsed as SignedVerificationPayload;
    const computedSig = await sha256Short(
      `${VERIFY_NAMESPACE}|${JSON.stringify(body)}`
    );

    if (computedSig !== embeddedSig) {
      return {
        status: 'tampered',
        reason:
          'Segel integritas SHA-256 tidak cocok. Nominal atau isi tautan QR terindikasi telah dimodifikasi setelah PDF dibuat.',
        payload: parsed as SignedVerificationPayload,
        computedSig,
        embeddedSig,
      };
    }

    return {
      status: 'valid',
      reason:
        'Segel integritas SHA-256 valid. Cocokkan nominal dan baris transaksi di bawah ini dengan dokumen PDF cetak.',
      payload: parsed as SignedVerificationPayload,
      computedSig,
      embeddedSig,
    };
  } catch {
    return {
      status: 'invalid',
      reason: 'Gagal membaca payload QR. Pastikan gambar QR jelas dan tidak terpotong.',
    };
  }
}
