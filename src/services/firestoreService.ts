import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ClaimStatus,
  CloudReimburseReport,
  CloudReportItem,
  EMoneyCard,
  ExportSettings,
  OfficialTollReceipt,
  TransactionItem,
} from '../types/rekap';
import {
  computeReportTotals,
  getEffectiveDateRange,
} from '../utils/exportEngine';
import { sha256Short } from '../utils/qrVerification';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120);
  return cleaned || `id-${Date.now()}`;
}

function clampStr(val: string | undefined, max: number): string | undefined {
  if (!val) return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, max);
}

function sanitizeOfficialReceiptForFirestore(
  rc?: OfficialTollReceipt
): Record<string, string> | undefined {
  if (!rc) return undefined;
  const clean: Record<string, string> = {
    receiptNumber: (rc.receiptNumber || 'RESI').trim().slice(0, 60),
    operatorName: (rc.operatorName || rc.operatorBrand || 'Operator Tol')
      .trim()
      .slice(0, 100),
    operatorBrand: (rc.operatorBrand || 'Travoy').trim().slice(0, 40),
    tollSegment: (rc.tollSegment || 'Ruas Tol').trim().slice(0, 100),
    exitGate: (rc.exitGate || 'Gerbang Tol').trim().slice(0, 80),
    laneCode: (rc.laneCode || 'Gardu 01').trim().slice(0, 40),
    vehicleClass: (rc.vehicleClass || 'Golongan I').trim().slice(0, 30),
    fetchedAt: (rc.fetchedAt || new Date().toISOString().slice(0, 19)).slice(
      0,
      40
    ),
  };
  const entry = clampStr(rc.entryGate, 80);
  if (entry) clean.entryGate = entry;
  const rawUrl = clampStr(rc.sourceUrl, 200);
  if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
    clean.sourceUrl = rawUrl;
  }
  // Never store base64 receiptImageUrl in Firestore (kept in local storage cache)
  return clean;
}

function buildCardPayload(uid: string, card: EMoneyCard, isCreate: boolean) {
  const base = {
    ownerId: uid,
    label: card.label.trim().slice(0, 80) || 'Kartu e-Money',
    issuer: card.issuer,
    cardNumber: card.cardNumber.trim().slice(0, 32) || '0000 0000 0000 0000',
    balance: Math.max(0, Math.round(card.balance)),
    lastScannedAt: (
      card.lastScannedAt || new Date().toISOString().slice(0, 19)
    ).slice(0, 40),
    chipInfo: (card.chipInfo || 'Chip: terbatas').trim().slice(0, 40),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    return { ...base, createdAt: serverTimestamp() };
  }
  return base;
}

function buildTransactionPayload(
  uid: string,
  tx: TransactionItem,
  isCreate: boolean
) {
  const payload: Record<string, unknown> = {
    ownerId: uid,
    cardId: sanitizeId(tx.cardId),
    timestamp: tx.timestamp.slice(0, 40),
    location: tx.location.trim().slice(0, 120) || 'Transaksi e-Money',
    source: tx.source,
    category: tx.category,
    amount: Math.round(tx.amount),
    balanceAfter: Math.max(0, Math.round(tx.balanceAfter)),
    updatedAt: serverTimestamp(),
  };

  const note = clampStr(tx.note, 240);
  if (note) payload.note = note;
  const operator = clampStr(tx.operator, 60);
  if (operator) payload.operator = operator;
  const photoCapturedAt = clampStr(tx.photoCapturedAt, 60);
  if (photoCapturedAt) payload.photoCapturedAt = photoCapturedAt;
  const rc = sanitizeOfficialReceiptForFirestore(tx.officialReceipt);
  if (rc) payload.officialReceipt = rc;

  if (isCreate) {
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function loadUserWorkspaceFromCloud(
  uid: string,
  localTransactions: TransactionItem[]
): Promise<{ cards: EMoneyCard[]; transactions: TransactionItem[] } | null> {
  const cardsPath = `users/${uid}/cards`;
  const txPath = `users/${uid}/transactions`;

  // Preserve locally stored image blobs (photoUrl, receiptImageUrl) keyed by txId
  const localMediaById = new Map<
    string,
    { photoUrl?: string; receiptImageUrl?: string }
  >();
  for (const tx of localTransactions) {
    if (tx.photoUrl || tx.officialReceipt?.receiptImageUrl) {
      localMediaById.set(tx.id, {
        photoUrl: tx.photoUrl,
        receiptImageUrl: tx.officialReceipt?.receiptImageUrl,
      });
    }
  }

  let cardSnaps;
  try {
    cardSnaps = await getDocs(query(collection(db, cardsPath), limit(50)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, cardsPath);
  }

  if (cardSnaps.empty) {
    return null;
  }

  const cards: EMoneyCard[] = cardSnaps.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      label: String(data.label ?? ''),
      issuer: data.issuer,
      cardNumber: String(data.cardNumber ?? ''),
      balance: Number(data.balance ?? 0),
      lastScannedAt: String(data.lastScannedAt ?? new Date().toISOString()),
      chipInfo: String(data.chipInfo ?? 'Chip: terbatas'),
    };
  });

  let txSnaps;
  try {
    txSnaps = await getDocs(query(collection(db, txPath), limit(300)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, txPath);
  }

  const transactions: TransactionItem[] = txSnaps.docs.map((d) => {
    const data = d.data();
    const media = localMediaById.get(d.id);
    const officialReceipt = data.officialReceipt
      ? {
          ...(data.officialReceipt as OfficialTollReceipt),
          ...(media?.receiptImageUrl
            ? { receiptImageUrl: media.receiptImageUrl }
            : {}),
        }
      : undefined;

    return {
      id: d.id,
      cardId: String(data.cardId ?? ''),
      timestamp: String(data.timestamp ?? ''),
      location: String(data.location ?? ''),
      source: data.source,
      category: data.category,
      amount: Number(data.amount ?? 0),
      balanceAfter: Number(data.balanceAfter ?? 0),
      note: data.note ? String(data.note) : undefined,
      operator: data.operator ? String(data.operator) : undefined,
      photoCapturedAt: data.photoCapturedAt
        ? String(data.photoCapturedAt)
        : undefined,
      photoUrl: media?.photoUrl,
      officialReceipt,
    };
  });

  return { cards, transactions };
}

export async function syncWorkspaceToCloud(
  uid: string,
  cards: EMoneyCard[],
  transactions: TransactionItem[]
): Promise<void> {
  const path = `users/${uid}/cards`;
  try {
    // Check existing doc IDs once so updates preserve existing createdAt
    const [existingCardSnaps, existingTxSnaps] = await Promise.all([
      getDocs(query(collection(db, `users/${uid}/cards`), limit(50))),
      getDocs(query(collection(db, `users/${uid}/transactions`), limit(350))),
    ]);
    const existingCardIds = new Set(existingCardSnaps.docs.map((d) => d.id));
    const existingTxIds = new Set(existingTxSnaps.docs.map((d) => d.id));

    const batch = writeBatch(db);
    for (const card of cards.slice(0, 40)) {
      const cardId = sanitizeId(card.id);
      const ref = doc(db, 'users', uid, 'cards', cardId);
      if (existingCardIds.has(cardId)) {
        batch.set(ref, buildCardPayload(uid, card, false), { merge: true });
      } else {
        batch.set(ref, buildCardPayload(uid, card, true));
      }
    }
    const validCardIds = new Set(cards.slice(0, 40).map((c) => sanitizeId(c.id)));
    for (const tx of transactions.slice(0, 350)) {
      if (!validCardIds.has(sanitizeId(tx.cardId))) continue;
      const txId = sanitizeId(tx.id);
      const ref = doc(db, 'users', uid, 'transactions', txId);
      if (existingTxIds.has(txId)) {
        batch.set(ref, buildTransactionPayload(uid, tx, false), { merge: true });
      } else {
        batch.set(ref, buildTransactionPayload(uid, tx, true));
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertCardInCloud(
  uid: string,
  card: EMoneyCard,
  isNew: boolean
): Promise<void> {
  const cardId = sanitizeId(card.id);
  const path = `users/${uid}/cards/${cardId}`;
  try {
    const ref = doc(db, 'users', uid, 'cards', cardId);
    if (isNew) {
      await setDoc(ref, buildCardPayload(uid, card, true));
    } else {
      await updateDoc(ref, buildCardPayload(uid, card, false));
    }
  } catch (error) {
    // Fallback to create if doc did not exist yet in cloud
    if (!isNew) {
      try {
        const ref = doc(db, 'users', uid, 'cards', cardId);
        await setDoc(ref, buildCardPayload(uid, card, true));
        return;
      } catch (err2) {
        handleFirestoreError(err2, OperationType.WRITE, path);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCardAndTxInCloud(
  uid: string,
  cardId: string,
  txIds: string[]
): Promise<void> {
  const cleanCardId = sanitizeId(cardId);
  const path = `users/${uid}/cards/${cleanCardId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'cards', cleanCardId));
    for (const txId of txIds.slice(0, 400)) {
      batch.delete(doc(db, 'users', uid, 'transactions', sanitizeId(txId)));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertTransactionsBatchInCloud(
  uid: string,
  card: EMoneyCard,
  txList: TransactionItem[]
): Promise<void> {
  const path = `users/${uid}/transactions`;
  try {
    const cleanCardId = sanitizeId(card.id);
    const [cardSnap, existingTxSnaps] = await Promise.all([
      getDoc(doc(db, 'users', uid, 'cards', cleanCardId)),
      getDocs(query(collection(db, `users/${uid}/transactions`), limit(350))),
    ]);
    const existingTxIds = new Set(existingTxSnaps.docs.map((d) => d.id));

    const batch = writeBatch(db);
    const cardRef = doc(db, 'users', uid, 'cards', cleanCardId);
    if (cardSnap.exists()) {
      batch.set(cardRef, buildCardPayload(uid, card, false), { merge: true });
    } else {
      batch.set(cardRef, buildCardPayload(uid, card, true));
    }
    for (const tx of txList.slice(0, 300)) {
      const txId = sanitizeId(tx.id);
      const ref = doc(db, 'users', uid, 'transactions', txId);
      if (existingTxIds.has(txId)) {
        batch.set(ref, buildTransactionPayload(uid, tx, false), { merge: true });
      } else {
        batch.set(ref, buildTransactionPayload(uid, tx, true));
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTransactionInCloud(
  uid: string,
  txId: string
): Promise<void> {
  const cleanId = sanitizeId(txId);
  const path = `users/${uid}/transactions/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'transactions', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function generateShortReportId(): string {
  const now = new Date();
  const ym = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}`;
  // 8 random bytes = 64 bits of cryptographic entropy (16 uppercase hex chars)
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 8; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `RPT-${ym}-${hex}`;
}

export async function createCloudReimburseReport(
  uid: string,
  card: EMoneyCard,
  rows: TransactionItem[],
  settings: ExportSettings,
  status: 'Draft' | 'Diajukan' = 'Diajukan'
): Promise<CloudReimburseReport> {
  const reportId = generateShortReportId();
  const path = `reports/${reportId}`;
  const range = getEffectiveDateRange(settings, rows);
  const totals = computeReportTotals(rows);
  const receiptCount = rows.filter((r) => Boolean(r.officialReceipt)).length;

  const fingerprint = rows
    .map(
      (r, idx) =>
        `${idx + 1}|${r.timestamp}|${r.location}|${r.category}|${r.amount}|${r.balanceAfter}|${r.officialReceipt?.receiptNumber ?? ''}`
    )
    .join(';');
  const allHash = await sha256Short(`CLOUD-REPORT|${reportId}|${fingerprint}`);

  const items: CloudReportItem[] = rows.slice(0, 100).map((r, idx) => {
    const item: CloudReportItem = {
      no: idx + 1,
      timestamp: r.timestamp.slice(0, 40),
      location: r.location.trim().slice(0, 120),
      source: r.source,
      category: r.category,
      amount: Math.round(r.amount),
      balanceAfter: Math.max(0, Math.round(r.balanceAfter)),
    };
    if (r.note?.trim()) item.note = r.note.trim().slice(0, 120);
    if (r.officialReceipt?.receiptNumber) {
      item.receiptNumber = r.officialReceipt.receiptNumber.slice(0, 60);
    }
    return item;
  });

  const last4 = card.cardNumber.replace(/\D/g, '').slice(-4).padStart(4, '0');

  const rawFrom = range.from.slice(0, 10);
  const rawTo = range.to.slice(0, 10);
  const [dateFrom, dateTo] =
    rawFrom <= rawTo ? [rawFrom, rawTo] : [rawTo, rawFrom];

  const totalToll = Math.max(0, Math.round(totals.tollTotal));
  const totalParking = Math.max(0, Math.round(totals.parkingTotal));
  const totalOther = Math.max(0, Math.round(totals.otherExpenseTotal));
  const totalReimburse = totalToll + totalParking + totalOther;

  const docPayload: Record<string, unknown> = {
    ownerId: uid,
    cardId: sanitizeId(card.id),
    cardLabel: card.label.trim().slice(0, 80) || 'Kartu e-Money',
    cardIssuer: card.issuer,
    cardLast4: last4,
    title: (settings.reimburseTitle || 'RIWAYAT TRANSAKSI').trim().slice(0, 80),
    dateFrom,
    dateTo,
    totalToll,
    totalParking,
    totalOther,
    totalReimburse,
    totalTopUp: Math.max(0, Math.round(totals.topUpTotal)),
    lastBalance: Math.max(0, Math.round(card.balance)),
    txCount: rows.length,
    receiptCount,
    allHash,
    status,
    items,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const emp = clampStr(settings.employeeName, 80);
  if (emp) docPayload.employeeName = emp;
  const dep = clampStr(settings.department, 60);
  if (dep) docPayload.department = dep;

  try {
    await setDoc(doc(db, 'reports', reportId), docPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const nowIso = new Date().toISOString();
  return {
    id: reportId,
    ownerId: uid,
    cardId: sanitizeId(card.id),
    cardLabel: String(docPayload.cardLabel),
    cardIssuer: String(docPayload.cardIssuer),
    cardLast4: last4,
    title: String(docPayload.title),
    employeeName: emp,
    department: dep,
    dateFrom: range.from.slice(0, 10),
    dateTo: range.to.slice(0, 10),
    totalToll: Number(docPayload.totalToll),
    totalParking: Number(docPayload.totalParking),
    totalOther: Number(docPayload.totalOther),
    totalReimburse: Number(docPayload.totalReimburse),
    totalTopUp: Number(docPayload.totalTopUp),
    lastBalance: Number(docPayload.lastBalance),
    txCount: rows.length,
    receiptCount,
    allHash,
    status,
    items,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}

function mapReportDoc(id: string, data: Record<string, unknown>): CloudReimburseReport {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    cardId: String(data.cardId ?? ''),
    cardLabel: String(data.cardLabel ?? ''),
    cardIssuer: String(data.cardIssuer ?? ''),
    cardLast4: String(data.cardLast4 ?? '0000'),
    title: String(data.title ?? 'RIWAYAT TRANSAKSI'),
    employeeName: data.employeeName ? String(data.employeeName) : undefined,
    department: data.department ? String(data.department) : undefined,
    dateFrom: String(data.dateFrom ?? ''),
    dateTo: String(data.dateTo ?? ''),
    totalToll: Number(data.totalToll ?? 0),
    totalParking: Number(data.totalParking ?? 0),
    totalOther: Number(data.totalOther ?? 0),
    totalReimburse: Number(data.totalReimburse ?? 0),
    totalTopUp: Number(data.totalTopUp ?? 0),
    lastBalance: Number(data.lastBalance ?? 0),
    txCount: Number(data.txCount ?? 0),
    receiptCount: Number(data.receiptCount ?? 0),
    allHash: String(data.allHash ?? ''),
    status: (data.status as ClaimStatus) ?? 'Diajukan',
    approverName: data.approverName ? String(data.approverName) : undefined,
    approverNote: data.approverNote ? String(data.approverNote) : undefined,
    items: Array.isArray(data.items) ? (data.items as CloudReportItem[]) : [],
    createdAtIso: tsToIso(data.createdAt),
    updatedAtIso: tsToIso(data.updatedAt),
  };
}

export async function fetchCloudReportById(
  reportId: string
): Promise<CloudReimburseReport | null> {
  const cleanId = sanitizeId(reportId);
  const path = `reports/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'reports', cleanId));
    if (!snap.exists()) return null;
    return mapReportDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listCloudReports(
  uid: string,
  isFinanceAdmin: boolean
): Promise<CloudReimburseReport[]> {
  const path = 'reports';
  try {
    const q = isFinanceAdmin
      ? query(collection(db, path), limit(50))
      : query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snaps = await getDocs(q);
    return snaps.docs
      .map((d) => mapReportDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateCloudReportStatus(
  reportId: string,
  status: ClaimStatus,
  options?: { approverName?: string; approverNote?: string }
): Promise<void> {
  const cleanId = sanitizeId(reportId);
  const path = `reports/${cleanId}`;
  const patch: Record<string, unknown> = {
    status,
    updatedAt: serverTimestamp(),
  };
  if (options?.approverName !== undefined) {
    const cleanName = clampStr(options.approverName, 80);
    if (cleanName) patch.approverName = cleanName;
  }
  if (options?.approverNote !== undefined) {
    const cleanNote = clampStr(options.approverNote, 240);
    if (cleanNote) patch.approverNote = cleanNote;
  }

  try {
    await updateDoc(doc(db, 'reports', cleanId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
