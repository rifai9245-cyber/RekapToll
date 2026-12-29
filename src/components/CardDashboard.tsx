import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  Info,
  Nfc,
  Pencil,
  Plus,
  Receipt,
  Trash2,
} from 'lucide-react';
import {
  formatDateTimeTable,
  formatLastReadId,
  formatRupiah,
  ISSUER_ACCENTS,
} from '../data/seedData';
import { EMoneyCard, TransactionItem } from '../types/rekap';
import { computeReportTotals } from '../utils/exportEngine';

interface CardDashboardProps {
  cards: EMoneyCard[];
  activeCard: EMoneyCard;
  transactions: TransactionItem[];
  onSelectCard: (cardId: string) => void;
  onAddCard: () => void;
  onEditCard: (card: EMoneyCard) => void;
  onDeleteCard: (cardId: string) => void;
  onOpenScan: (mode?: 'nfc' | 'manual' | 'csv') => void;
  onSelectTransaction: (tx: TransactionItem) => void;
  onNavigate: (tab: 'riwayat' | 'online' | 'ekspor') => void;
}

export function CardDashboard({
  cards,
  activeCard,
  transactions,
  onSelectCard,
  onAddCard,
  onEditCard,
  onDeleteCard,
  onOpenScan,
  onSelectTransaction,
  onNavigate,
}: CardDashboardProps) {
  const [hideBalance, setHideBalance] = useState(false);
  const [sourceTab, setSourceTab] = useState<'Kartu' | 'Online'>('Kartu');

  const cardTransactions = useMemo(
    () =>
      transactions
        .filter((t) => t.cardId === activeCard.id)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    [transactions, activeCard.id]
  );

  const kartuCount = useMemo(
    () => cardTransactions.filter((t) => t.source === 'Kartu').length,
    [cardTransactions]
  );
  const onlineCount = useMemo(
    () => cardTransactions.filter((t) => t.source === 'Online').length,
    [cardTransactions]
  );

  const visibleRecent = useMemo(
    () =>
      cardTransactions
        .filter((t) => t.source === sourceTab)
        .slice(0, 7),
    [cardTransactions, sourceTab]
  );

  const totals = useMemo(
    () => computeReportTotals(cardTransactions),
    [cardTransactions]
  );

  const issuerStyle = ISSUER_ACCENTS[activeCard.issuer];

  return (
    <div className="space-y-6">
      {/* Card selector strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {cards.map((card) => {
            const isActive = card.id === activeCard.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelectCard(card.id)}
                className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                <CreditCard className="h-3.5 w-3.5" />
                <span>{card.label}</span>
                <span className="text-[var(--text-muted)] font-normal">
                  · {ISSUER_ACCENTS[card.issuer].short}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={onAddCard}
            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[var(--border-strong)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Kartu
          </button>
        </div>

        <div className="text-xs text-[var(--text-muted)]">
          Terakhir dibaca: {formatLastReadId(activeCard.lastScannedAt)}
        </div>
      </div>

      {/* Main 2-column hero: Active e-Money Card + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Active Card Surface */}
        <div className="lg:col-span-7 flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                style={{
                  backgroundColor: issuerStyle.bg,
                  color: issuerStyle.text,
                }}
              >
                <Nfc className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
                    {activeCard.label}
                  </h2>
                  <button
                    type="button"
                    onClick={() => onEditCard(activeCard)}
                    aria-label="Edit kartu"
                    className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                  <span className="font-medium text-[var(--text-secondary)]">
                    {activeCard.issuer}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">
                    {activeCard.cardNumber}
                  </span>
                </div>
              </div>
            </div>

            {cards.length > 1 && (
              <button
                type="button"
                onClick={() => onDeleteCard(activeCard.id)}
                aria-label="Hapus kartu"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] transition-colors"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="mt-7 mb-6">
            <div className="text-xs font-medium text-[var(--text-muted)]">
              Saldo Kartu
            </div>
            <div className="mt-1 flex items-center justify-between gap-4">
              <div className="text-4xl font-extrabold tracking-tight font-mono-tabular text-[var(--text-primary)]">
                {hideBalance ? 'Rp •••••••' : formatRupiah(activeCard.balance)}
              </div>
              <button
                type="button"
                onClick={() => setHideBalance((prev) => !prev)}
                aria-label={hideBalance ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors"
              >
                {hideBalance ? (
                  <Eye className="h-5 w-5" />
                ) : (
                  <EyeOff className="h-5 w-5" />
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--success)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Saldo berhasil dibaca</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <Info className="h-3.5 w-3.5 shrink-0" />
              <span>{activeCard.chipInfo}</span>
            </div>
          </div>
        </div>

        {/* Right Action Column */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Aksi Cepat Rekap
            </h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
              Tempel kartu e-money untuk membaca mutasi baru, input manual, impor CSV, atau langsung cetak laporan reimburse A4.
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => onOpenScan('nfc')}
              className="flex w-full items-center justify-between rounded-xl bg-[var(--cta-primary)] px-5 py-3.5 text-sm font-semibold text-[var(--cta-primary-fg)] hover:bg-[var(--cta-primary-hover)] transition-colors"
            >
              <span>Pindai kartu</span>
              <Nfc className="h-5 w-5" />
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onOpenScan('manual')}
                className="flex items-center justify-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Input Manual
              </button>
              <button
                type="button"
                onClick={() => onOpenScan('csv')}
                className="flex items-center justify-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5" />
                Impor CSV
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('ekspor')}
              className="flex w-full items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--accent-soft)] px-4 py-3 text-left text-xs font-semibold text-[var(--accent)] hover:brightness-95 transition-all"
            >
              <span>Buat Laporan PDF Reimburse</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 4-column flat KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="p-5">
          <div className="text-xs font-medium text-[var(--text-muted)]">
            Total Jalan Tol
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono-tabular text-[var(--text-primary)]">
            {formatRupiah(totals.tollTotal)}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            {cardTransactions.filter((t) => t.category === 'Jalan tol').length}{' '}
            transaksi tol
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-[var(--text-muted)]">
            Total Parkir
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono-tabular text-[var(--text-primary)]">
            {formatRupiah(totals.parkingTotal)}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            {cardTransactions.filter((t) => t.category === 'Parkir').length}{' '}
            transaksi parkir
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-[var(--text-muted)]">
            Total Siap Reimburse
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono-tabular text-[var(--accent)]">
            {formatRupiah(totals.reimburseTotal)}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            Tol + parkir terhitung
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-[var(--text-muted)]">
            Total Isi Ulang
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono-tabular text-[var(--success)]">
            {formatRupiah(totals.topUpTotal, totals.topUpTotal > 0)}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            {cardTransactions.filter((t) => t.category === 'Isi ulang').length}{' '}
            kali pengisian
          </div>
        </div>
      </div>

      {/* Recent Transactions Section */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-6 py-4">
          <h3 className="text-base font-bold text-[var(--text-primary)]">
            Riwayat transaksi
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('riwayat')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
          >
            Lihat semua
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="px-6 pt-4 space-y-4">
          {/* Segmented Source Tabs */}
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--bg-subtle)] p-1 max-w-md">
            <button
              type="button"
              onClick={() => setSourceTab('Kartu')}
              className={`rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                sourceTab === 'Kartu'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Dari kartu · {kartuCount}
            </button>
            <button
              type="button"
              onClick={() => setSourceTab('Online')}
              className={`rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                sourceTab === 'Online'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Online · {onlineCount}
            </button>
          </div>

          {/* Shortcut Banner to Struk Asli */}
          <button
            type="button"
            onClick={() => onNavigate('online')}
            className="flex w-full items-center justify-between gap-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-left hover:border-[var(--accent)] transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                <Receipt className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  Cari struk asli
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  Dari situs operator tol (Travoy, AstraTol, MMS)
                </div>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
          </button>
        </div>

        {/* Rows */}
        <div className="mt-4 divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          {visibleRecent.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <p className="text-sm font-medium text-[var(--text-secondary)]">
                Belum ada transaksi dari sumber {sourceTab}.
              </p>
              <button
                type="button"
                onClick={() =>
                  sourceTab === 'Online'
                    ? onNavigate('online')
                    : onOpenScan('manual')
                }
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[var(--cta-primary)] px-4 py-2 text-xs font-semibold text-[var(--cta-primary-fg)] hover:bg-[var(--cta-primary-hover)]"
              >
                {sourceTab === 'Online'
                  ? 'Cari Struk Operator Tol'
                  : 'Tambah Transaksi Pertama'}
              </button>
            </div>
          ) : (
            visibleRecent.map((tx) => {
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
                          <Camera
                            className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                            aria-label="Memiliki lampiran foto"
                          />
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                        <span className="font-mono-tabular">
                          {formatDateTimeTable(tx.timestamp)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{tx.category}</span>
                        {tx.operator && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{tx.operator}</span>
                          </>
                        )}
                        {tx.note && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[var(--text-secondary)] truncate max-w-[200px]">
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
                      Saldo {formatRupiah(tx.balanceAfter)}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
