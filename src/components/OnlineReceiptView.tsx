import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Check,
  ExternalLink,
  Eye,
  FileDown,
  Plus,
  Receipt,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  compressImageFile,
  formatDateTimeTable,
  formatRupiah,
  formatShortDate,
} from '../data/seedData';
import {
  EMoneyCard,
  OfficialTollReceipt,
  TransactionItem,
} from '../types/rekap';
import { TollReceiptCard } from './TollReceiptCard';

interface OnlineReceiptViewProps {
  activeCard: EMoneyCard;
  transactions: TransactionItem[];
  onImportOnlineReceipts: (
    items: Omit<TransactionItem, 'id' | 'cardId'>[]
  ) => void;
  onAttachReceiptToTransaction: (
    txId: string,
    receipt: OfficialTollReceipt
  ) => void;
  onSelectTransaction: (tx: TransactionItem) => void;
  onOpenReportWithReceipts: () => void;
}

interface DiscoveredReceipt {
  key: string;
  timestamp: string;
  location: string;
  operator: string;
  amount: number;
  balanceAfter: number;
  officialReceipt: OfficialTollReceipt;
}

const OPERATOR_PRESETS = [
  {
    brand: 'Travoy',
    fullName: 'PT Jasa Marga (Persero) Tbk',
    url: 'https://travoy.jasamarga.co.id',
    desc: 'Ruas Jabodetabek, Cipularang, Jagorawi, JORR',
  },
  {
    brand: 'AstraTol',
    fullName: 'PT Marga Mandalasakti (AstraTol)',
    url: 'https://astratol.co.id',
    desc: 'Ruas Tangerang–Merak, Cikopo–Palimanan, Jombang',
  },
  {
    brand: 'Hutama Karya',
    fullName: 'PT Hutama Karya (Persero)',
    url: 'https://www.hutamakarya.com',
    desc: 'Ruas JORR Seksi S, Akses Tanjung Priok, Trans Sumatera',
  },
];

export function OnlineReceiptView({
  activeCard,
  transactions,
  onImportOnlineReceipts,
  onAttachReceiptToTransaction,
  onSelectTransaction,
  onOpenReportWithReceipts,
}: OnlineReceiptViewProps) {
  const [periodDays, setPeriodDays] = useState<7 | 14 | 30>(30);
  const [operatorFilter, setOperatorFilter] = useState<
    'Semua' | 'Travoy' | 'AstraTol' | 'Hutama Karya'
  >('Semua');
  const [searching, setSearching] = useState(false);
  const [discovered, setDiscovered] = useState<DiscoveredReceipt[]>([]);
  const [addedKeys, setAddedKeys] = useState<string[]>([]);

  // Receipt Preview Modal state
  const [previewTarget, setPreviewTarget] = useState<{
    receipt: OfficialTollReceipt;
    timestamp: string;
    amount: number;
    balanceAfter: number;
  } | null>(null);

  // Manual Add / Attach Receipt Modal state
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [attachMode, setAttachMode] = useState<'new' | 'existing'>('new');
  const [targetTxId, setTargetTxId] = useState('');
  const [formOperatorBrand, setFormOperatorBrand] = useState('Travoy');
  const [formReceiptNo, setFormReceiptNo] = useState(
    `TRV-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100000 + Math.random() * 899999)}`
  );
  const [formSegment, setFormSegment] = useState('Jakarta – Cikampek');
  const [formEntryGate, setFormEntryGate] = useState('GT Halim');
  const [formExitGate, setFormExitGate] = useState('GT Karawang Barat');
  const [formLane, setFormLane] = useState('Gardu 04 (GTO)');
  const [formVehicleClass, setFormVehicleClass] = useState('Golongan I');
  const [formTimestamp, setFormTimestamp] = useState(
    new Date().toISOString().slice(0, 16)
  );
  const [formAmount, setFormAmount] = useState('25000');
  const [formNote, setFormNote] = useState('');
  const [formSourceUrl, setFormSourceUrl] = useState(
    'https://travoy.jasamarga.co.id'
  );
  const [formImageUrl, setFormImageUrl] = useState<string | undefined>(
    undefined
  );
  const receiptFileRef = useRef<HTMLInputElement>(null);

  const cardTransactions = useMemo(
    () =>
      transactions
        .filter((t) => t.cardId === activeCard.id)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    [transactions, activeCard.id]
  );

  // All transactions on active card that have an attached official receipt
  const attachedReceiptTransactions = useMemo(
    () => cardTransactions.filter((t) => Boolean(t.officialReceipt)),
    [cardTransactions]
  );

  // Existing toll transactions without a receipt yet (for pairing)
  const unattachedTollTransactions = useMemo(
    () =>
      cardTransactions.filter(
        (t) => t.category === 'Jalan tol' && !t.officialReceipt
      ),
    [cardTransactions]
  );

  const dateRangeLabel = useMemo(() => {
    const end = new Date('2026-11-18T12:00:00');
    const start = new Date(end.getTime() - periodDays * 86400000);
    return `${formatShortDate(start.toISOString().slice(0, 10))} – ${formatShortDate(end.toISOString().slice(0, 10))}`;
  }, [periodDays]);

  const handleSearchOnline = () => {
    setSearching(true);
    setTimeout(() => {
      const baseBal = activeCard.balance;
      const nowIso = new Date().toISOString().slice(0, 19);
      const pool: DiscoveredReceipt[] = [
        {
          key: `online-karawang-${periodDays}`,
          timestamp: '2026-11-16T08:10:00',
          location: 'Gerbang tol: Karawang Barat',
          operator: 'AstraTol',
          amount: -25000,
          balanceAfter: Math.max(0, baseBal + 25000),
          officialReceipt: {
            receiptNumber: 'AST-20261116-904218',
            operatorName: 'PT Jasa Marga & Astra Infra',
            operatorBrand: 'AstraTol',
            tollSegment: 'Jakarta – Cikampek',
            entryGate: 'GT Cikunir 2',
            exitGate: 'GT Karawang Barat',
            laneCode: 'Gardu 04 (GTO)',
            vehicleClass: 'Golongan I',
            sourceUrl: 'https://astratol.co.id',
            fetchedAt: nowIso,
          },
        },
        {
          key: `online-kunciran-${periodDays}`,
          timestamp: '2026-11-12T20:14:00',
          location: 'Gerbang tol: Kunciran 4',
          operator: 'Travoy',
          amount: -21500,
          balanceAfter: Math.max(0, baseBal + 46500),
          officialReceipt: {
            receiptNumber: 'TRV-20261112-441820',
            operatorName: 'PT Jasa Marga (Persero) Tbk',
            operatorBrand: 'Travoy',
            tollSegment: 'JORR II Kunciran – Serpong',
            entryGate: 'GT Serpong 4',
            exitGate: 'GT Kunciran 4',
            laneCode: 'Gardu 06 (GTO)',
            vehicleClass: 'Golongan I',
            sourceUrl: 'https://travoy.jasamarga.co.id',
            fetchedAt: nowIso,
          },
        },
        {
          key: `online-jorr-s-${periodDays}`,
          timestamp: '2026-11-09T09:05:00',
          location: 'Gerbang tol: Pondok Pinang',
          operator: 'Hutama Karya',
          amount: -17000,
          balanceAfter: Math.max(0, baseBal + 63500),
          officialReceipt: {
            receiptNumber: 'HKT-20261109-712093',
            operatorName: 'PT Hutama Karya (Persero)',
            operatorBrand: 'Hutama Karya',
            tollSegment: 'JORR Seksi S (Pondok Pinang – TMII)',
            exitGate: 'GT Pondok Pinang',
            laneCode: 'Gardu 02 (GTO)',
            vehicleClass: 'Golongan I',
            sourceUrl: 'https://www.hutamakarya.com',
            fetchedAt: nowIso,
          },
        },
        {
          key: `online-cikupa-${periodDays}`,
          timestamp: '2026-11-05T17:42:00',
          location: 'Gerbang tol: Cikupa Utama',
          operator: 'AstraTol',
          amount: -19500,
          balanceAfter: Math.max(0, baseBal + 83000),
          officialReceipt: {
            receiptNumber: 'AST-20261105-621905',
            operatorName: 'PT Marga Mandalasakti (AstraTol)',
            operatorBrand: 'AstraTol',
            tollSegment: 'Tangerang – Merak',
            entryGate: 'GT Balaraja Timur',
            exitGate: 'GT Cikupa Utama',
            laneCode: 'Gardu 08 (GTO)',
            vehicleClass: 'Golongan I',
            sourceUrl: 'https://astratol.co.id',
            fetchedAt: nowIso,
          },
        },
      ];

      const maxByPeriod = periodDays === 7 ? 2 : periodDays === 14 ? 3 : 4;
      const filteredPool = pool
        .slice(0, maxByPeriod)
        .filter(
          (item) =>
            operatorFilter === 'Semua' || item.operator === operatorFilter
        );

      setDiscovered(filteredPool);
      setSearching(false);
    }, 500);
  };

  const handleSaveReceipt = (item: DiscoveredReceipt) => {
    if (addedKeys.includes(item.key)) return;
    onImportOnlineReceipts([
      {
        timestamp: item.timestamp,
        location: item.location,
        source: 'Online',
        category: 'Jalan tol',
        amount: item.amount,
        balanceAfter: item.balanceAfter,
        operator: item.operator,
        officialReceipt: item.officialReceipt,
      },
    ]);
    setAddedKeys((prev) => [...prev, item.key]);
  };

  const handleSaveAllDiscovered = () => {
    const unsaved = discovered.filter((d) => !addedKeys.includes(d.key));
    if (unsaved.length === 0) {
      onOpenReportWithReceipts();
      return;
    }
    onImportOnlineReceipts(
      unsaved.map((item) => ({
        timestamp: item.timestamp,
        location: item.location,
        source: 'Online',
        category: 'Jalan tol',
        amount: item.amount,
        balanceAfter: item.balanceAfter,
        operator: item.operator,
        officialReceipt: item.officialReceipt,
      }))
    );
    setAddedKeys((prev) => [...prev, ...unsaved.map((u) => u.key)]);
  };

  const handleReceiptFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 1080);
      setFormImageUrl(dataUrl);
    } catch {
      // ignore invalid image
    }
  };

  const handleOpenManualModal = () => {
    setFormReceiptNo(
      `TRV-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100000 + Math.random() * 899999)}`
    );
    setFormImageUrl(undefined);
    setAttachMode('new');
    setTargetTxId(unattachedTollTransactions[0]?.id ?? '');
    setManualModalOpen(true);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const matchedPreset = OPERATOR_PRESETS.find(
      (p) => p.brand === formOperatorBrand
    );
    const receipt: OfficialTollReceipt = {
      receiptNumber: formReceiptNo.trim() || `TOL-${Date.now()}`,
      operatorName: matchedPreset?.fullName || formOperatorBrand,
      operatorBrand: formOperatorBrand,
      tollSegment: formSegment.trim() || 'Ruas Tol Jabodetabek',
      entryGate: formEntryGate.trim() || undefined,
      exitGate: formExitGate.trim() || 'Gerbang Tol',
      laneCode: formLane.trim() || 'Gardu 01 (GTO)',
      vehicleClass: formVehicleClass,
      sourceUrl: formSourceUrl.trim() || matchedPreset?.url,
      receiptImageUrl: formImageUrl,
      fetchedAt: new Date().toISOString().slice(0, 19),
    };

    if (attachMode === 'existing' && targetTxId) {
      onAttachReceiptToTransaction(targetTxId, receipt);
    } else {
      const amt = -Math.abs(Number(formAmount) || 0);
      onImportOnlineReceipts([
        {
          timestamp:
            formTimestamp.length === 16 ? `${formTimestamp}:00` : formTimestamp,
          location: `Gerbang tol: ${receipt.exitGate.replace(/^GT\s*/i, '')}`,
          source: 'Online',
          category: 'Jalan tol',
          amount: amt,
          balanceAfter: Math.max(0, activeCard.balance + amt),
          operator: receipt.operatorBrand,
          note: formNote.trim() || undefined,
          officialReceipt: receipt,
        },
      ]);
    }
    setManualModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Lookup Control Panel */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              Struk asli dari halaman operator tol
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Tarik struk elektronik resmi berdasarkan nomor kartu{' '}
              <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                {activeCard.cardNumber}
              </span>{' '}
              atau unggah struk asli dari situs operator untuk langsung dilampirkan di laporan PDF reimburse.
            </p>
          </div>

          <button
            type="button"
            onClick={handleOpenManualModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            Tambah / Unggah Struk Asli
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          {/* Period selector */}
          <div className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1">
            {([7, 14, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setPeriodDays(days)}
                className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  periodDays === days
                    ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {days} hari
              </button>
            ))}
          </div>

          {/* Operator filter */}
          <select
            value={operatorFilter}
            onChange={(e) =>
              setOperatorFilter(
                e.target.value as
                  | 'Semua'
                  | 'Travoy'
                  | 'AstraTol'
                  | 'Hutama Karya'
              )
            }
            aria-label="Filter operator tol"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="Semua">Semua Operator</option>
            <option value="Travoy">Travoy (Jasa Marga)</option>
            <option value="AstraTol">AstraTol (Astra Infra)</option>
            <option value="Hutama Karya">Hutama Karya</option>
          </select>

          <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
            <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span>{dateRangeLabel}</span>
          </div>

          <button
            type="button"
            onClick={handleSearchOnline}
            disabled={searching}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-5 py-2.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <Search className="h-3.5 w-3.5" />
            {searching ? 'Mencari struk...' : 'Cari online'}
          </button>
        </div>

        {/* Discovered Operator Receipts */}
        {discovered.length > 0 && (
          <div className="mt-6 border-t border-[var(--border-subtle)] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  Struk Asli Ditemukan ({discovered.length} transaksi)
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Pratinjau struk atau simpan untuk langsung dilampirkan pada halaman Lampiran Struk di PDF
                </div>
              </div>

              <button
                type="button"
                onClick={handleSaveAllDiscovered}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--cta-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--cta-primary-fg)] hover:bg-[var(--cta-primary-hover)] transition-colors whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Lampirkan Semua ke Laporan
              </button>
            </div>

            <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)]">
              {discovered.map((item) => {
                const isAdded = addedKeys.includes(item.key);
                return (
                  <div
                    key={item.key}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text-primary)]">
                        {item.location}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                        <span className="font-mono-tabular">
                          {formatDateTimeTable(item.timestamp)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[var(--text-secondary)]">
                          {item.operator}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          Resi {item.officialReceipt.receiptNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.officialReceipt.tollSegment}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-sm font-bold font-mono-tabular text-[var(--text-primary)] mr-1">
                        {formatRupiah(item.amount, true)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewTarget({
                            receipt: item.officialReceipt,
                            timestamp: item.timestamp,
                            amount: item.amount,
                            balanceAfter: item.balanceAfter,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Lihat Struk
                      </button>
                      <button
                        type="button"
                        disabled={isAdded}
                        onClick={() => handleSaveReceipt(item)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          isAdded
                            ? 'bg-[var(--success-soft)] text-[var(--success)]'
                            : 'bg-[var(--accent)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]'
                        }`}
                      >
                        {isAdded ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Terlampir
                          </>
                        ) : (
                          <>
                            <Plus className="h-3.5 w-3.5" />
                            Lampirkan
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Attached Official Receipts & Official Portals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-6 py-4">
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Struk Asli Siap Dilampirkan ke Laporan (
                {attachedReceiptTransactions.length})
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Otomatis tercetak di halaman Lampiran Struk Asli Operator Tol pada laporan PDF
              </p>
            </div>
            {attachedReceiptTransactions.length > 0 && (
              <button
                type="button"
                onClick={onOpenReportWithReceipts}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent)] hover:brightness-95 transition-all whitespace-nowrap"
              >
                <FileDown className="h-3.5 w-3.5" />
                Lihat di Laporan PDF
              </button>
            )}
          </div>

          {attachedReceiptTransactions.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-[var(--text-secondary)]">
                Belum ada struk asli operator tol yang dilampirkan pada kartu ini.
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Klik &quot;Cari online&quot; atau &quot;Tambah / Unggah Struk Asli&quot; untuk melampirkan bukti tol resmi ke laporan PDF.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {attachedReceiptTransactions.map((tx) => {
                const rc = tx.officialReceipt!;
                return (
                  <div
                    key={tx.id}
                    className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)] mt-0.5">
                        <Receipt className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {rc.exitGate} · {rc.tollSegment}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                          <span className="font-mono-tabular">
                            {formatDateTimeTable(tx.timestamp)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[var(--text-secondary)]">
                            {rc.operatorBrand}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            {rc.receiptNumber}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{rc.laneCode}</span>
                          {rc.receiptImageUrl && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[var(--accent)] font-medium">
                                Ada foto struk
                              </span>
                            </>
                          )}
                        </div>
                        {tx.note && (
                          <div className="mt-1 text-xs text-[var(--text-secondary)]">
                            Catatan: {tx.note}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-sm font-bold font-mono-tabular text-[var(--text-primary)] mr-1">
                        {formatRupiah(tx.amount, true)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewTarget({
                            receipt: rc,
                            timestamp: tx.timestamp,
                            amount: tx.amount,
                            balanceAfter: tx.balanceAfter,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Lihat Struk
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectTransaction(tx)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                        Edit
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Official Portals Reference */}
        <div className="lg:col-span-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 h-fit space-y-4">
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Halaman Struk Operator Resmi
            </h3>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Buka situs operator tol resmi untuk mengecek nomor resi atau mengunduh tangkapan struk, lalu unggah di sini.
            </p>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {OPERATOR_PRESETS.map((portal) => (
              <a
                key={portal.brand}
                href={portal.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-start justify-between gap-3 py-3 group"
              >
                <div>
                  <div className="text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                    {portal.brand} ({portal.fullName})
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {portal.desc}
                  </div>
                </div>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] group-hover:text-[var(--accent)] mt-0.5" />
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* RECEIPT PREVIEW MODAL */}
      {previewTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 no-print"
          onClick={() => setPreviewTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-[var(--border-subtle)]">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Pratinjau Struk Asli Operator Tol
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Tampilan yang akan ikut tercetak di lampiran PDF
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTarget(null)}
                aria-label="Tutup pratinjau struk"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <TollReceiptCard
              receipt={previewTarget.receipt}
              card={activeCard}
              timestamp={previewTarget.timestamp}
              amount={previewTarget.amount}
              balanceAfter={previewTarget.balanceAfter}
            />

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewTarget(null)}
                className="rounded-lg bg-[var(--cta-primary)] px-4 py-2 text-xs font-semibold text-[var(--cta-primary-fg)] hover:bg-[var(--cta-primary-hover)]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MANUAL ADD / UPLOAD RECEIPT MODAL */}
      {manualModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 no-print"
          onClick={() => setManualModalOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  Tambah / Unggah Struk Asli Operator Tol
                </h3>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Masukkan detail dari halaman struk operator tol atau unggah tangkapan layarnya untuk dilampirkan ke PDF.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                aria-label="Tutup"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleManualSubmit} className="mt-4 space-y-4">
              {/* Target mode */}
              {unattachedTollTransactions.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    Tujuan Lampiran
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[var(--bg-subtle)] p-1">
                    <button
                      type="button"
                      onClick={() => setAttachMode('new')}
                      className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                        attachMode === 'new'
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      Buat Transaksi Baru
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttachMode('existing')}
                      className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                        attachMode === 'existing'
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      Pasangkan ke Riwayat Tol
                    </button>
                  </div>
                </div>
              )}

              {attachMode === 'existing' && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    Pilih Transaksi Tol di Kartu Ini
                  </label>
                  <select
                    value={targetTxId}
                    onChange={(e) => {
                      setTargetTxId(e.target.value);
                      const found = unattachedTollTransactions.find(
                        (t) => t.id === e.target.value
                      );
                      if (found) {
                        setFormExitGate(found.location);
                      }
                    }}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    {unattachedTollTransactions.map((tx) => (
                      <option key={tx.id} value={tx.id}>
                        {formatDateTimeTable(tx.timestamp)} · {tx.location} ·{' '}
                        {formatRupiah(tx.amount, true)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    Operator Tol
                  </label>
                  <select
                    value={formOperatorBrand}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormOperatorBrand(val);
                      const preset = OPERATOR_PRESETS.find(
                        (p) => p.brand === val
                      );
                      if (preset) setFormSourceUrl(preset.url);
                    }}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="Travoy">Travoy (Jasa Marga)</option>
                    <option value="AstraTol">AstraTol (Astra Infra)</option>
                    <option value="Hutama Karya">Hutama Karya</option>
                    <option value="Operator Lainnya">Operator Lainnya</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    Nomor Resi / Struk
                  </label>
                  <input
                    type="text"
                    required
                    value={formReceiptNo}
                    onChange={(e) => setFormReceiptNo(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Ruas Tol
                </label>
                <input
                  type="text"
                  required
                  value={formSegment}
                  onChange={(e) => setFormSegment(e.target.value)}
                  placeholder="Contoh: Jakarta – Cikampek, Tangerang – Merak"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    Gerbang Asal (Opsional)
                  </label>
                  <input
                    type="text"
                    value={formEntryGate}
                    onChange={(e) => setFormEntryGate(e.target.value)}
                    placeholder="Contoh: GT Halim"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    Gerbang Keluar
                  </label>
                  <input
                    type="text"
                    required
                    value={formExitGate}
                    onChange={(e) => setFormExitGate(e.target.value)}
                    placeholder="Contoh: GT Karawang Barat"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    Gardu
                  </label>
                  <input
                    type="text"
                    value={formLane}
                    onChange={(e) => setFormLane(e.target.value)}
                    placeholder="Gardu 04 (GTO)"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    Golongan Kendaraan
                  </label>
                  <select
                    value={formVehicleClass}
                    onChange={(e) => setFormVehicleClass(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="Golongan I">Golongan I</option>
                    <option value="Golongan II">Golongan II</option>
                    <option value="Golongan III">Golongan III</option>
                    <option value="Golongan IV">Golongan IV</option>
                    <option value="Golongan V">Golongan V</option>
                  </select>
                </div>
              </div>

              {attachMode === 'new' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                      Tanggal & Jam
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={formTimestamp}
                      onChange={(e) => setFormTimestamp(e.target.value)}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                      Tarif Tol (Rp)
                    </label>
                    <input
                      type="number"
                      required
                      min={500}
                      step={500}
                      value={formAmount}
                      onChange={(e) => setFormAmount(e.target.value)}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Tautan Halaman Struk Operator (Opsional)
                </label>
                <input
                  type="url"
                  value={formSourceUrl}
                  onChange={(e) => setFormSourceUrl(e.target.value)}
                  placeholder="https://travoy.jasamarga.co.id/..."
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              {attachMode === 'new' && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    Keterangan Reimburse (Opsional)
                  </label>
                  <input
                    type="text"
                    value={formNote}
                    onChange={(e) => setFormNote(e.target.value)}
                    placeholder="Contoh: Perjalanan dinas Karawang"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              )}

              {/* Upload original receipt screenshot */}
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Unggah Screenshot / Gambar Struk Asli (Opsional)
                </label>
                <input
                  ref={receiptFileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleReceiptFileChange}
                  className="hidden"
                />
                {formImageUrl ? (
                  <div className="flex items-center gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5">
                    <img
                      src={formImageUrl}
                      alt="Pratinjau screenshot struk asli"
                      referrerPolicy="no-referrer"
                      className="h-16 w-16 rounded object-cover border border-[var(--border-subtle)]"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        Gambar struk asli siap dilampirkan
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        Akan ikut tampil di dalam kartu struk pada laporan PDF
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFormImageUrl(undefined)}
                      className="text-xs font-medium text-[var(--danger)] hover:underline"
                    >
                      Hapus
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => receiptFileRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] py-3 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
                  >
                    <Upload className="h-4 w-4" />
                    Unggah Screenshot Struk dari Situs Operator
                  </button>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--cta-primary)] px-5 py-2 text-xs font-semibold text-[var(--cta-primary-fg)] hover:bg-[var(--cta-primary-hover)]"
                >
                  Simpan & Lampirkan ke Laporan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
