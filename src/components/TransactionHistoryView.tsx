import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowUpDown,
  Camera,
  LayoutList,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Table2,
} from 'lucide-react';
import {
  formatDateTimeTable,
  formatDayGroupShort,
  formatLastReadId,
  formatRupiah,
  formatTimeOnly,
  toDateKey,
} from '../data/seedData';
import {
  EMoneyCard,
  TransactionCategory,
  TransactionItem,
} from '../types/rekap';
import { findDuplicateTransactionIds } from '../utils/rekapIntegrity';

interface TransactionHistoryViewProps {
  activeCard: EMoneyCard;
  transactions: TransactionItem[];
  onSelectTransaction: (tx: TransactionItem) => void;
  onOpenAdd: () => void;
  onRecalculateBalances: () => void;
  onGoToExport: () => void;
}

const CATEGORIES: Array<'Semua' | TransactionCategory> = [
  'Semua',
  'Jalan tol',
  'Parkir',
  'Isi ulang',
  'Lainnya',
];

export function TransactionHistoryView({
  activeCard,
  transactions,
  onSelectTransaction,
  onOpenAdd,
  onRecalculateBalances,
  onGoToExport,
}: TransactionHistoryViewProps) {
  const [sourceFilter, setSourceFilter] = useState<
    'Gabungan' | 'Kartu' | 'Online'
  >('Gabungan');
  const [categoryFilter, setCategoryFilter] = useState<
    'Semua' | TransactionCategory
  >('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest' | 'largest'>(
    'newest'
  );
  const [viewMode, setViewMode] = useState<'grouped' | 'table'>('grouped');

  const cardTransactions = useMemo(
    () => transactions.filter((t) => t.cardId === activeCard.id),
    [transactions, activeCard.id]
  );

  const duplicateIds = useMemo(
    () => findDuplicateTransactionIds(cardTransactions),
    [cardTransactions]
  );

  const kartuCount = useMemo(
    () => cardTransactions.filter((t) => t.source === 'Kartu').length,
    [cardTransactions]
  );
  const onlineCount = useMemo(
    () => cardTransactions.filter((t) => t.source === 'Online').length,
    [cardTransactions]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = cardTransactions.filter((tx) => {
      if (sourceFilter !== 'Gabungan' && tx.source !== sourceFilter) {
        return false;
      }
      if (categoryFilter !== 'Semua' && tx.category !== categoryFilter) {
        return false;
      }
      if (q) {
        const hay = `${tx.location} ${tx.note ?? ''} ${tx.category} ${tx.operator ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortOrder === 'newest') return b.timestamp.localeCompare(a.timestamp);
      if (sortOrder === 'oldest') return a.timestamp.localeCompare(b.timestamp);
      return Math.abs(b.amount) - Math.abs(a.amount);
    });
  }, [cardTransactions, sourceFilter, categoryFilter, searchQuery, sortOrder]);

  const groupedByDay = useMemo(() => {
    const map = new Map<
      string,
      {
        dateKey: string;
        spent: number;
        topUp: number;
        items: TransactionItem[];
      }
    >();

    for (const tx of filtered) {
      const key = toDateKey(tx.timestamp);
      const entry = map.get(key) ?? {
        dateKey: key,
        spent: 0,
        topUp: 0,
        items: [],
      };
      if (tx.amount > 0) {
        entry.topUp += tx.amount;
      } else {
        entry.spent += Math.abs(tx.amount);
      }
      entry.items.push(tx);
      map.set(key, entry);
    }

    return Array.from(map.values());
  }, [filtered]);

  const filteredTopUp = useMemo(
    () =>
      filtered.reduce((acc, t) => (t.amount > 0 ? acc + t.amount : acc), 0),
    [filtered]
  );
  const filteredSpent = useMemo(
    () =>
      filtered.reduce(
        (acc, t) => (t.amount < 0 ? acc + Math.abs(t.amount) : acc),
        0
      ),
    [filtered]
  );

  const cycleSort = () => {
    setSortOrder((prev) =>
      prev === 'newest' ? 'oldest' : prev === 'oldest' ? 'largest' : 'newest'
    );
  };

  return (
    <div className="space-y-6">
      {/* Compact Card Header Summary */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-5">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
            <span className="font-semibold text-[var(--text-secondary)]">
              {activeCard.issuer}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{activeCard.cardNumber}</span>
            <span aria-hidden="true">·</span>
            <span>{activeCard.chipInfo}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-3">
            <h2 className="text-2xl font-extrabold font-mono-tabular text-[var(--text-primary)]">
              {formatRupiah(activeCard.balance)}
            </h2>
            <span className="text-xs text-[var(--text-muted)]">
              {activeCard.label} · {formatLastReadId(activeCard.lastScannedAt)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onRecalculateBalances}
            title="Hitung ulang saldo berjalan seluruh transaksi kartu ini berdasarkan saldo terakhir"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Hitung Ulang Saldo
          </button>
          <button
            type="button"
            onClick={onOpenAdd}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Transaksi
          </button>
          <button
            type="button"
            onClick={onGoToExport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            Ekspor PDF
          </button>
        </div>
      </div>

      {/* Duplicate Warning Banner */}
      {duplicateIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--warning)]/35 bg-[var(--warning-soft)] px-5 py-3.5 text-xs">
          <div className="flex items-center gap-2.5 text-[var(--text-primary)]">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--warning)]" />
            <span>
              Terdeteksi <strong>{duplicateIds.size} transaksi</strong> berpotensi duplikat (waktu, lokasi, nominal, atau nomor resi sama). Klik baris bertanda <strong>Duplikat</strong> untuk memeriksa atau menghapus sebelum klaim reimburse.
            </span>
          </div>
        </div>
      )}

      {/* Filters & Controls */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="p-5 space-y-4 border-b border-[var(--border-subtle)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Source Segmented Control */}
            <div className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1">
              {(
                [
                  { id: 'Gabungan', label: `Semua · ${cardTransactions.length}` },
                  { id: 'Kartu', label: `Dari kartu · ${kartuCount}` },
                  { id: 'Online', label: `Online · ${onlineCount}` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSourceFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    sourceFilter === tab.id
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Search + View mode */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari gerbang tol, mall, catatan..."
                  className="w-60 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-9 pr-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('grouped')}
                  aria-label="Tampilan per hari"
                  className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    viewMode === 'grouped'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <LayoutList className="h-3.5 w-3.5" />
                  Harian
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  aria-label="Tampilan tabel"
                  className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    viewMode === 'table'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" />
                  Tabel
                </button>
              </div>
            </div>
          </div>

          {/* Category Filter Bar + Sort */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    categoryFilter === cat
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-4 text-xs">
              <span className="text-[var(--text-muted)] font-mono-tabular">
                {filtered.length} transaksi · Terpakai {formatRupiah(filteredSpent)}
                {filteredTopUp > 0 ? ` · Isi ulang ${formatRupiah(filteredTopUp)}` : ''}
              </span>
              <button
                type="button"
                onClick={cycleSort}
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                {sortOrder === 'newest'
                  ? 'Terbaru'
                  : sortOrder === 'oldest'
                    ? 'Terlama'
                    : 'Nominal terbesar'}
              </button>
            </div>
          </div>
        </div>

        {/* Empty state */}
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Tidak ada transaksi yang cocok
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Ubah filter kategori atau tambahkan transaksi baru untuk kartu ini.
            </p>
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('Semua');
                setSourceFilter('Gabungan');
                setSearchQuery('');
              }}
              className="mt-4 rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              Reset Filter
            </button>
          </div>
        ) : viewMode === 'grouped' ? (
          /* Grouped Daily View (mirrors Screenshot 3) */
          <div className="divide-y divide-[var(--border-subtle)]">
            {groupedByDay.map((group) => (
              <div key={group.dateKey}>
                <div className="flex items-center justify-between bg-[var(--bg-canvas)] px-6 py-2.5">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    {formatDayGroupShort(group.dateKey)}
                  </span>
                  <div className="flex items-center gap-3 text-xs font-mono-tabular text-[var(--text-secondary)]">
                    {group.spent > 0 && (
                      <span>Terpakai {formatRupiah(group.spent)}</span>
                    )}
                    {group.topUp > 0 && (
                      <span className="text-[var(--success)]">
                        Isi ulang {formatRupiah(group.topUp)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-[var(--border-subtle)]">
                  {group.items.map((tx) => {
                    const isTopUp = tx.amount > 0;
                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => onSelectTransaction(tx)}
                        className="flex w-full items-center justify-between gap-4 px-6 py-3.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                              isTopUp
                                ? 'bg-[var(--success-soft)] text-[var(--success)]'
                                : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {isTopUp ? (
                              <ArrowDownLeft className="h-4 w-4" />
                            ) : (
                              <ArrowUpRight className="h-4 w-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                                {tx.location}
                              </span>
                              {tx.photoUrl && (
                                <Camera className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                              <span className="font-mono-tabular">
                                {formatTimeOnly(tx.timestamp)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{tx.category}</span>
                              <span aria-hidden="true">·</span>
                              <span>{tx.source}</span>
                              {duplicateIds.has(tx.id) && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--warning)]">
                                    <AlertTriangle className="h-3 w-3" />
                                    Duplikat
                                  </span>
                                </>
                              )}
                              {tx.note && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-medium text-[var(--text-secondary)]">
                                    {tx.note}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div
                            className={`text-sm font-bold font-mono-tabular ${
                              isTopUp
                                ? 'text-[var(--success)]'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {formatRupiah(tx.amount, true)}
                          </div>
                          <div className="text-xs font-mono-tabular text-[var(--text-muted)]">
                            Saldo akhir: {formatRupiah(tx.balanceAfter)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* High-Density Ledger Table View */
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px] font-semibold text-[var(--text-muted)]">
                  <th className="py-2.5 pl-6 pr-3 w-10">No</th>
                  <th className="py-2.5 px-3">Tanggal</th>
                  <th className="py-2.5 px-3">Lokasi</th>
                  <th className="py-2.5 px-3">Sumber</th>
                  <th className="py-2.5 px-3">Jenis</th>
                  <th className="py-2.5 px-3 text-right">Nominal</th>
                  <th className="py-2.5 px-3 text-right">Saldo</th>
                  <th className="py-2.5 pl-3 pr-6">Keterangan & Foto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {filtered.map((tx, idx) => (
                  <tr
                    key={tx.id}
                    onClick={() => onSelectTransaction(tx)}
                    className="cursor-pointer hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <td className="py-2.5 pl-6 pr-3 font-mono-tabular text-[var(--text-muted)]">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 font-mono-tabular text-[var(--text-secondary)] whitespace-nowrap">
                      {formatDateTimeTable(tx.timestamp)}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-[var(--text-primary)]">
                      <div className="flex items-center gap-2">
                        <span>{tx.location}</span>
                        {duplicateIds.has(tx.id) && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--warning)] whitespace-nowrap">
                            <AlertTriangle className="h-3 w-3" />
                            Duplikat
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[var(--text-secondary)]">
                      {tx.source}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--text-secondary)]">
                      {tx.category}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-bold font-mono-tabular whitespace-nowrap ${
                        tx.amount > 0
                          ? 'text-[var(--success)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {formatRupiah(tx.amount, true)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular text-[var(--text-secondary)] whitespace-nowrap">
                      {formatRupiah(tx.balanceAfter)}
                    </td>
                    <td className="py-2.5 pl-3 pr-6 text-[var(--text-secondary)]">
                      <div className="flex items-center gap-2">
                        <span className="truncate max-w-[180px]">
                          {tx.note || '—'}
                        </span>
                        {tx.photoUrl && (
                          <Camera className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
