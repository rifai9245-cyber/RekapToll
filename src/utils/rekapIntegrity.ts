import { EMoneyCard, ExportSettings, TransactionItem } from '../types/rekap';

/**
 * Generates a normalized fingerprint key to detect duplicate claims/transactions
 * (same card, same minute timestamp, same normalized location, and same amount).
 */
export function getDuplicateSignature(
  tx: Pick<TransactionItem, 'cardId' | 'timestamp' | 'location' | 'amount'>
): string {
  const minuteTs = tx.timestamp.slice(0, 16);
  const normLoc = tx.location.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${tx.cardId}|${minuteTs}|${normLoc}|${Math.round(tx.amount)}`;
}

/**
 * Returns a Set of transaction IDs that appear to be duplicates within the list.
 * Also flags matching officialReceipt receiptNumber duplicates across the same card.
 */
export function findDuplicateTransactionIds(
  transactions: TransactionItem[]
): Set<string> {
  const seenSig = new Map<string, string[]>();
  const seenReceipt = new Map<string, string[]>();

  for (const tx of transactions) {
    const sig = getDuplicateSignature(tx);
    const list = seenSig.get(sig) ?? [];
    list.push(tx.id);
    seenSig.set(sig, list);

    const receiptNo = tx.officialReceipt?.receiptNumber?.trim().toLowerCase();
    if (receiptNo) {
      const rKey = `${tx.cardId}|${receiptNo}`;
      const rList = seenReceipt.get(rKey) ?? [];
      rList.push(tx.id);
      seenReceipt.set(rKey, rList);
    }
  }

  const dupIds = new Set<string>();
  for (const ids of seenSig.values()) {
    if (ids.length > 1) {
      ids.forEach((id) => dupIds.add(id));
    }
  }
  for (const ids of seenReceipt.values()) {
    if (ids.length > 1) {
      ids.forEach((id) => dupIds.add(id));
    }
  }
  return dupIds;
}

/**
 * Checks whether an incoming transaction matches an existing transaction on the same card.
 */
export function hasMatchingDuplicate(
  existingList: TransactionItem[],
  candidate: Pick<
    TransactionItem,
    'cardId' | 'timestamp' | 'location' | 'amount' | 'officialReceipt'
  >
): TransactionItem | undefined {
  const candSig = getDuplicateSignature(candidate);
  const candReceipt = candidate.officialReceipt?.receiptNumber
    ?.trim()
    .toLowerCase();

  return existingList.find((tx) => {
    if (getDuplicateSignature(tx) === candSig) return true;
    if (
      candReceipt &&
      tx.cardId === candidate.cardId &&
      tx.officialReceipt?.receiptNumber?.trim().toLowerCase() === candReceipt
    ) {
      return true;
    }
    return false;
  });
}

/**
 * Recalculates running balances (`balanceAfter`) backwards from the card's current latest balance
 * across all transactions belonging to `cardId`, sorted chronologically.
 * This ensures deleting or editing any transaction keeps every row's balance mathematically consistent.
 */
export function recalculateCardRunningBalances(
  allTransactions: TransactionItem[],
  cardId: string,
  latestBalance: number
): TransactionItem[] {
  const cardTxs = allTransactions
    .filter((t) => t.cardId === cardId)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp)); // newest first

  if (cardTxs.length === 0) return allTransactions;

  // Walk newest -> oldest:
  // For the newest transaction, balanceAfter = latestBalance.
  // The balance BEFORE that transaction was: balanceAfter - amount.
  // Therefore, the immediately preceding transaction's balanceAfter = balanceAfter - amount.
  let runningAfter = Math.max(0, Math.round(latestBalance));
  const updatedById = new Map<string, number>();

  for (const tx of cardTxs) {
    updatedById.set(tx.id, runningAfter);
    runningAfter = Math.max(0, runningAfter - Math.round(tx.amount));
  }

  return allTransactions.map((tx) =>
    updatedById.has(tx.id)
      ? { ...tx, balanceAfter: updatedById.get(tx.id)! }
      : tx
  );
}

/**
 * Recalculates forward from the oldest balance when a brand-new transaction is appended
 * (or adjusts card balance based on delta).
 */
export function computeLatestBalanceFromTransactions(
  cardTxs: TransactionItem[],
  fallbackBalance: number
): number {
  if (cardTxs.length === 0) return fallbackBalance;
  const newest = [...cardTxs].sort((a, b) =>
    b.timestamp.localeCompare(a.timestamp)
  )[0];
  return newest.balanceAfter;
}

export interface RekapBackupBundle {
  version: 1;
  exportedAt: string;
  cards: EMoneyCard[];
  transactions: TransactionItem[];
  exportSettings?: Partial<ExportSettings>;
}

export function downloadJsonBackup(
  cards: EMoneyCard[],
  transactions: TransactionItem[],
  exportSettings: ExportSettings
): void {
  const bundle: RekapBackupBundle = {
    version: 1,
    exportedAt: new Date().toISOString(),
    cards,
    transactions,
    exportSettings,
  };
  const blob = new Blob([JSON.stringify(bundle, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateTag = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `RekapTol_Backup_${dateTag}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseJsonBackup(rawText: string): RekapBackupBundle {
  const parsed = JSON.parse(rawText) as Partial<RekapBackupBundle>;
  if (
    !parsed ||
    !Array.isArray(parsed.cards) ||
    !Array.isArray(parsed.transactions) ||
    parsed.cards.length === 0
  ) {
    throw new Error('Format file backup tidak valid atau kosong.');
  }
  return {
    version: 1,
    exportedAt: parsed.exportedAt || new Date().toISOString(),
    cards: parsed.cards,
    transactions: parsed.transactions,
    exportSettings: parsed.exportSettings,
  };
}
