import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Camera,
  Check,
  Cloud,
  CloudUpload,
  Download,
  FileSpreadsheet,
  FileText,
  ImageOff,
  Printer,
  QrCode,
  Receipt,
  SlidersHorizontal,
} from 'lucide-react';
import { TollReceiptCard } from './TollReceiptCard';
import {
  formatDateTimeTable,
  formatDayGroupLong,
  formatFullTimestampId,
  formatRupiah,
  formatShortDate,
  toDateKey,
} from '../data/seedData';
import {
  CloudReimburseReport,
  EMoneyCard,
  ExportSettings,
  TransactionCategory,
  TransactionItem,
} from '../types/rekap';
import {
  computeReportTotals,
  downloadCsvReport,
  downloadPdfReport,
  getEffectiveDateRange,
} from '../utils/exportEngine';
import {
  generateCloudShortPageQr,
  generateSignedPageQr,
} from '../utils/qrVerification';
import {
  findDuplicateTransactionIds,
  getDuplicateSignature,
} from '../utils/rekapIntegrity';

interface ExportReportViewProps {
  user: { uid: string; displayName: string | null; email: string | null } | null;
  activeCard: EMoneyCard;
  transactions: TransactionItem[];
  settings: ExportSettings;
  themeAccentHex: string;
  onUpdateSettings: (patch: Partial<ExportSettings>) => void;
  onSelectTransaction: (tx: TransactionItem) => void;
  onTestVerifyQr: (verifyUrl: string) => void;
  onPublishCloudReport: (
    rows: TransactionItem[]
  ) => Promise<CloudReimburseReport | null>;
  onRequestSignIn: () => void;
  onNotify: (msg: string) => void;
}

const ALL_CATEGORIES: TransactionCategory[] = [
  'Jalan tol',
  'Parkir',
  'Isi ulang',
  'Lainnya',
];

export function ExportReportView({
  user,
  activeCard,
  transactions,
  settings,
  themeAccentHex,
  onUpdateSettings,
  onSelectTransaction,
  onTestVerifyQr,
  onPublishCloudReport,
  onRequestSignIn,
  onNotify,
}: ExportReportViewProps) {
  const [pageQrs, setPageQrs] = useState<
    Record<number, { dataUrl: string; verifyUrl: string; seal: string }>
  >({});
  const [exportingPdf, setExportingPdf] = useState(false);
  const [publishingCloud, setPublishingCloud] = useState(false);
  const [publishedReport, setPublishedReport] =
    useState<CloudReimburseReport | null>(null);
  const [showAdvancedDoc, setShowAdvancedDoc] = useState(false);

  const cardTransactions = useMemo(
    () => transactions.filter((t) => t.cardId === activeCard.id),
    [transactions, activeCard.id]
  );

  // Filter matching source, date, category (before manual checkbox exclusion)
  const eligibleRows = useMemo(() => {
    const filtered = cardTransactions.filter((tx) => {
      if (
        settings.sourceFilter !== 'Gabungan' &&
        tx.source !== settings.sourceFilter
      ) {
        return false;
      }
      if (!settings.categories.includes(tx.category)) {
        return false;
      }
      const dateKey = toDateKey(tx.timestamp);
      if (settings.dateMode === 'Satu hari') {
        if (settings.singleDate && dateKey !== settings.singleDate) {
          return false;
        }
      } else {
        if (settings.dateFrom && dateKey < settings.dateFrom) return false;
        if (settings.dateTo && dateKey > settings.dateTo) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) =>
      settings.sortOrder === 'newest'
        ? b.timestamp.localeCompare(a.timestamp)
        : a.timestamp.localeCompare(b.timestamp)
    );
  }, [
    cardTransactions,
    settings.sourceFilter,
    settings.categories,
    settings.dateMode,
    settings.singleDate,
    settings.dateFrom,
    settings.dateTo,
    settings.sortOrder,
  ]);

  // Final included rows after individual checkbox toggles
  const includedRows = useMemo(
    () => eligibleRows.filter((r) => !settings.excludedIds.includes(r.id)),
    [eligibleRows, settings.excludedIds]
  );

  const duplicateIncludedIds = useMemo(
    () => findDuplicateTransactionIds(includedRows),
    [includedRows]
  );

  const includedFingerprint = useMemo(
    () =>
      `${activeCard.id}|${settings.reimburseTitle}|${settings.employeeName}|${settings.department}|${includedRows.map((r) => `${r.id}:${r.amount}`).join(',')}`,
    [
      activeCard.id,
      settings.reimburseTitle,
      settings.employeeName,
      settings.department,
      includedRows,
    ]
  );

  // Reset active cloud report snapshot whenever included rows or header details change
  useEffect(() => {
    setPublishedReport(null);
  }, [includedFingerprint]);

  const totals = useMemo(
    () => computeReportTotals(includedRows),
    [includedRows]
  );

  const effectiveRange = useMemo(
    () => getEffectiveDateRange(settings, includedRows),
    [settings, includedRows]
  );

  const receiptItems = useMemo(
    () =>
      includedRows
        .map((row, idx) => ({ row, rowNumber: idx + 1 }))
        .filter((item) => Boolean(item.row.officialReceipt)),
    [includedRows]
  );

  const photoGroups = useMemo(() => {
    const withPhotos = includedRows
      .map((row, idx) => ({ row, rowNumber: idx + 1 }))
      .filter((item) => Boolean(item.row.photoUrl));

    const map = new Map<
      string,
      Array<{ row: TransactionItem; rowNumber: number }>
    >();
    for (const item of withPhotos) {
      const key = toDateKey(item.row.timestamp);
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [includedRows]);

  const totalPreviewPages =
    1 +
    (settings.includeReceipts && receiptItems.length > 0 ? 1 : 0) +
    (settings.includePhotos && photoGroups.length > 0 ? 1 : 0);

  const receiptsPageNumber =
    settings.includeReceipts && receiptItems.length > 0 ? 2 : null;
  const photosPageNumber =
    settings.includePhotos && photoGroups.length > 0
      ? receiptsPageNumber
        ? 3
        : 2
      : null;

  // Generate per-page QR codes (short cloud QR if published, otherwise offline SHA-256 QR)
  useEffect(() => {
    let active = true;
    if (!settings.includeQr) {
      setPageQrs({});
      return;
    }
    Promise.all(
      Array.from({ length: totalPreviewPages }, (_, idx) => idx + 1).map(
        async (pg) => {
          if (publishedReport) {
            const cloudQr = await generateCloudShortPageQr(
              publishedReport.id,
              pg,
              totalPreviewPages
            );
            return [
              pg,
              {
                dataUrl: cloudQr.dataUrl,
                verifyUrl: cloudQr.verifyUrl,
                seal: `${publishedReport.id} · CLOUD`,
              },
            ] as const;
          }
          const res = await generateSignedPageQr(
            activeCard,
            includedRows,
            settings,
            pg,
            totalPreviewPages
          );
          return [
            pg,
            {
              dataUrl: res.dataUrl,
              verifyUrl: res.verifyUrl,
              seal: `SEAL ${res.payload.sig.slice(0, 8)}`,
            },
          ] as const;
        }
      )
    )
      .then((entries) => {
        if (!active) return;
        const map: Record<
          number,
          { dataUrl: string; verifyUrl: string; seal: string }
        > = {};
        for (const [pg, val] of entries) {
          map[pg] = val;
        }
        setPageQrs(map);
      })
      .catch(() => {
        if (active) setPageQrs({});
      });

    return () => {
      active = false;
    };
  }, [activeCard, includedRows, settings, totalPreviewPages, publishedReport]);

  const toggleCategory = (cat: TransactionCategory) => {
    const exists = settings.categories.includes(cat);
    const next = exists
      ? settings.categories.filter((c) => c !== cat)
      : [...settings.categories, cat];
    if (next.length === 0) return;
    onUpdateSettings({ categories: next });
  };

  const toggleRowInclusion = (id: string) => {
    const excluded = settings.excludedIds.includes(id);
    const next = excluded
      ? settings.excludedIds.filter((x) => x !== id)
      : [...settings.excludedIds, id];
    onUpdateSettings({ excludedIds: next });
  };

  const handleSelectAllRows = () => {
    onUpdateSettings({ excludedIds: [] });
  };

  const handleSelectTollParkingOnly = () => {
    onUpdateSettings({
      categories: ['Jalan tol', 'Parkir'],
      excludedIds: [],
    });
  };

  const handleExcludeDuplicates = () => {
    const seenSig = new Set<string>();
    const seenReceipt = new Set<string>();
    const toExclude = new Set<string>(settings.excludedIds);

    for (const row of includedRows) {
      const sig = getDuplicateSignature(row);
      const rc = row.officialReceipt?.receiptNumber?.trim().toLowerCase();
      if (seenSig.has(sig) || (rc && seenReceipt.has(rc))) {
        toExclude.add(row.id);
      } else {
        seenSig.add(sig);
        if (rc) seenReceipt.add(rc);
      }
    }

    onUpdateSettings({ excludedIds: Array.from(toExclude) });
    onNotify('Transaksi duplikat dikecualikan dari laporan reimburse.');
  };

  const handlePublishCloudAndDownloadPdf = async () => {
    if (includedRows.length === 0) {
      onNotify('Pilih minimal 1 transaksi untuk diterbitkan.');
      return;
    }
    setPublishingCloud(true);
    try {
      const report =
        publishedReport ?? (await onPublishCloudReport(includedRows));
      if (!report) return;
      setPublishedReport(report);
      await downloadPdfReport(
        activeCard,
        includedRows,
        settings,
        themeAccentHex,
        report.id
      );
      onNotify(
        `Laporan ${report.id} diterbitkan ke Cloud & PDF QR pendek berhasil diunduh.`
      );
    } catch {
      onNotify('Gagal menerbitkan laporan Cloud. Coba lagi.');
    } finally {
      setPublishingCloud(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (includedRows.length === 0) {
      onNotify('Pilih minimal 1 transaksi untuk diekspor ke PDF.');
      return;
    }
    setExportingPdf(true);
    try {
      await downloadPdfReport(
        activeCard,
        includedRows,
        settings,
        themeAccentHex,
        publishedReport?.id
      );
      onNotify('Laporan PDF siap reimburse berhasil diunduh.');
    } catch {
      onNotify('Gagal membuat file PDF. Coba lagi.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadCsv = () => {
    if (includedRows.length === 0) {
      onNotify('Pilih minimal 1 transaksi untuk diekspor ke CSV.');
      return;
    }
    downloadCsvReport(activeCard, includedRows, settings);
    onNotify('File CSV riwayat transaksi berhasil diunduh.');
  };

  const handlePrint = () => {
    if (includedRows.length === 0) {
      onNotify('Pilih minimal 1 transaksi untuk dicetak.');
      return;
    }
    window.print();
  };

  const createdNowLabel = useMemo(() => formatFullTimestampId(new Date()), []);
  const paperAccent =
    settings.pdfStyle === 'aksen' ? themeAccentHex : '#0f172a';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* LEFT PANEL: Export Configurator (hidden on print) */}
      <div className="xl:col-span-5 space-y-5 no-print">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Ekspor riwayat
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Atur sumber, rentang tanggal, jenis transaksi, dan lampiran PDF reimburse.
            </p>
          </div>

          {/* Sumber */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
              Sumber
            </label>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--bg-subtle)] p-1">
              {(['Gabungan', 'Kartu', 'Online'] as const).map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => onUpdateSettings({ sourceFilter: src })}
                  className={`rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    settings.sourceFilter === src
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {src === 'Kartu' ? 'Dari kartu' : src}
                </button>
              ))}
            </div>
          </div>

          {/* Tanggal */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
              Tanggal
            </label>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--bg-subtle)] p-1 mb-3">
              {(['Rentang', 'Satu hari'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateSettings({ dateMode: mode })}
                  className={`rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    settings.dateMode === mode
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            {settings.dateMode === 'Rentang' ? (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                    Dari
                  </span>
                  <input
                    type="date"
                    value={settings.dateFrom}
                    onChange={(e) =>
                      onUpdateSettings({ dateFrom: e.target.value })
                    }
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                    Sampai
                  </span>
                  <input
                    type="date"
                    value={settings.dateTo}
                    onChange={(e) =>
                      onUpdateSettings({ dateTo: e.target.value })
                    }
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              <div>
                <span className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                  Pilih Tanggal
                </span>
                <input
                  type="date"
                  value={settings.singleDate}
                  onChange={(e) =>
                    onUpdateSettings({ singleDate: e.target.value })
                  }
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Jenis */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                Jenis
              </label>
              <button
                type="button"
                onClick={handleSelectTollParkingOnly}
                className="text-[11px] font-semibold text-[var(--accent)] hover:underline"
              >
                Hanya Tol & Parkir
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {ALL_CATEGORIES.map((cat) => {
                const active = settings.categories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {active && <Check className="h-3.5 w-3.5" />}
                    <span>{cat}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pengaturan Ekspor Accordion */}
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
            <button
              type="button"
              onClick={() => setShowAdvancedDoc((prev) => !prev)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
            >
              <div className="flex items-center gap-3">
                <SlidersHorizontal className="h-4 w-4 text-[var(--accent)] shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Pengaturan ekspor & info reimburse
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {[
                      settings.includeQr ? 'QR verifikasi' : null,
                      settings.includeReceipts
                        ? `Lampiran struk (${receiptItems.length})`
                        : null,
                      settings.includePhotos ? 'Lampiran foto' : null,
                      settings.includeSignatures ? 'Tanda tangan' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Standar'}
                  </div>
                </div>
              </div>
              <span className="text-xs font-semibold text-[var(--accent)]">
                {showAdvancedDoc ? 'Tutup' : 'Atur'}
              </span>
            </button>

            {showAdvancedDoc && (
              <div className="border-t border-[var(--border-subtle)] px-4 py-4 space-y-3.5">
                <div className="space-y-2">
                  <label className="flex items-center justify-between gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
                    <span className="flex items-center gap-2">
                      <QrCode className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      Sertakan QR verifikasi tiap halaman
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.includeQr}
                      onChange={(e) =>
                        onUpdateSettings({ includeQr: e.target.checked })
                      }
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
                    <span className="flex items-center gap-2">
                      <Receipt className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      Sertakan Lampiran Struk Asli Operator Tol ({receiptItems.length})
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.includeReceipts}
                      onChange={(e) =>
                        onUpdateSettings({ includeReceipts: e.target.checked })
                      }
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
                    <span className="flex items-center gap-2">
                      <Camera className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      Sertakan halaman Lampiran Foto Kegiatan
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.includePhotos}
                      onChange={(e) =>
                        onUpdateSettings({ includePhotos: e.target.checked })
                      }
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
                    <span className="flex items-center gap-2">
                      <FileText className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      Tampilkan kolom tanda tangan persetujuan
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.includeSignatures}
                      onChange={(e) =>
                        onUpdateSettings({
                          includeSignatures: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                  </label>
                </div>

                {/* PDF Style */}
                <div>
                  <span className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
                    Gaya Warna Dokumen PDF
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ pdfStyle: 'resmi' })}
                      className={`rounded-md border py-1.5 text-xs font-semibold ${
                        settings.pdfStyle === 'resmi'
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                      }`}
                    >
                      Hitam Putih Resmi
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ pdfStyle: 'aksen' })}
                      className={`rounded-md border py-1.5 text-xs font-semibold ${
                        settings.pdfStyle === 'aksen'
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                      }`}
                    >
                      Aksen Tema Aktif
                    </button>
                  </div>
                </div>

                {/* Reimburse metadata */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                      Judul Dokumen
                    </label>
                    <input
                      type="text"
                      value={settings.reimburseTitle}
                      onChange={(e) =>
                        onUpdateSettings({ reimburseTitle: e.target.value })
                      }
                      placeholder="RIWAYAT TRANSAKSI"
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                      Nama Pengaju
                    </label>
                    <input
                      type="text"
                      value={settings.employeeName}
                      onChange={(e) =>
                        onUpdateSettings({ employeeName: e.target.value })
                      }
                      placeholder="Nama karyawan"
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                      Divisi / Departemen
                    </label>
                    <input
                      type="text"
                      value={settings.department}
                      onChange={(e) =>
                        onUpdateSettings({ department: e.target.value })
                      }
                      placeholder="Contoh: Operasional / Sales"
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                      Nama Penyetuju (Finance)
                    </label>
                    <input
                      type="text"
                      value={settings.approverName}
                      onChange={(e) =>
                        onUpdateSettings({ approverName: e.target.value })
                      }
                      placeholder="Manajer / Finance"
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Duplicate Claim Alert */}
          {duplicateIncludedIds.size > 0 && (
            <div className="rounded-lg border border-[var(--warning)]/35 bg-[var(--warning-soft)] p-3.5 space-y-2">
              <div className="flex items-start gap-2 text-xs text-[var(--text-primary)]">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--warning)] mt-0.5" />
                <span>
                  Terdeteksi <strong>{duplicateIncludedIds.size} baris duplikat</strong> ikut terpilih dalam laporan ini.
                </span>
              </div>
              <button
                type="button"
                onClick={handleExcludeDuplicates}
                className="text-xs font-semibold text-[var(--accent)] hover:underline"
              >
                Kecualikan Duplikat Otomatis
              </button>
            </div>
          )}

          {/* Cloud Publish Primary CTA & Export Action Buttons */}
          <div className="space-y-2.5 pt-1">
            {user ? (
              <button
                type="button"
                disabled={publishingCloud || includedRows.length === 0}
                onClick={handlePublishCloudAndDownloadPdf}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <CloudUpload className="h-4 w-4" />
                {publishingCloud
                  ? 'Menerbitkan ke Cloud...'
                  : publishedReport
                    ? `Unduh Ulang PDF Cloud (${publishedReport.id})`
                    : 'Terbitkan Cloud & Unduh PDF (QR Pendek)'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequestSignIn}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-4 py-2 text-xs font-semibold text-[var(--accent)] hover:brightness-95 transition-all whitespace-nowrap"
              >
                <Cloud className="h-3.5 w-3.5" />
                Masuk Google untuk QR Cloud Pendek &amp; Persetujuan Finance
              </button>
            )}

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={exportingPdf}
                onClick={handleDownloadPdf}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-xs font-semibold disabled:opacity-60 transition-colors whitespace-nowrap ${
                  user
                    ? 'border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                    : 'bg-[var(--accent)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]'
                }`}
              >
                <Download className="h-3.5 w-3.5" />
                {exportingPdf ? 'Proses...' : user ? 'PDF Lokal' : 'Unduh PDF'}
              </button>
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                CSV
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak
              </button>
            </div>
          </div>
        </div>

        {/* Transaksi yang disertakan checklist */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
            <div className="text-xs font-bold text-[var(--text-primary)]">
              Transaksi yang disertakan ({includedRows.length}/{eligibleRows.length})
            </div>
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={handleSelectAllRows}
                className="font-semibold text-[var(--accent)] hover:underline"
              >
                Pilih semua
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    sortOrder:
                      settings.sortOrder === 'newest' ? 'oldest' : 'newest',
                  })
                }
                className="inline-flex items-center gap-1 font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <ArrowUpDown className="h-3 w-3" />
                {settings.sortOrder === 'newest' ? 'Terbaru' : 'Terlama'}
              </button>
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)]">
            {eligibleRows.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-[var(--text-muted)]">
                Tidak ada transaksi pada rentang tanggal & filter yang dipilih.
              </div>
            ) : (
              eligibleRows.map((tx) => {
                const checked = !settings.excludedIds.includes(tx.id);
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-[var(--bg-hover)]"
                  >
                    <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRowInclusion(tx.id)}
                        className="h-4 w-4 shrink-0 accent-[var(--accent)]"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] truncate">
                          <span className="truncate">{tx.location}</span>
                          {tx.officialReceipt && (
                            <Receipt
                              className="h-3 w-3 shrink-0 text-[var(--accent)]"
                              aria-label="Memiliki struk asli tol"
                            />
                          )}
                          {tx.photoUrl && (
                            <Camera className="h-3 w-3 shrink-0 text-[var(--accent)]" />
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] font-mono-tabular">
                          {formatDateTimeTable(tx.timestamp)} · {tx.category}
                          {duplicateIncludedIds.has(tx.id) && (
                            <span className="ml-1.5 font-sans font-semibold text-[var(--warning)]">
                              · Duplikat
                            </span>
                          )}
                        </div>
                      </div>
                    </label>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-bold font-mono-tabular text-[var(--text-primary)]">
                        {formatRupiah(tx.amount, true)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectTransaction(tx)}
                        className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                      >
                        Edit
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* RIGHT PANEL: Live A4 Printable Preview (mirrors Attachments 1 & 7) */}
      <div className="xl:col-span-7 space-y-6 print-only-container">
        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="text-xs font-semibold text-[var(--text-secondary)]">
            Pratinjau Dokumen A4 · {totalPreviewPages} Halaman
          </div>
          <div className="flex items-center gap-3">
            {settings.includeQr && pageQrs[1] && (
              <button
                type="button"
                onClick={() => onTestVerifyQr(pageQrs[1].verifyUrl)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
              >
                <QrCode className="h-3.5 w-3.5" />
                Simulasi Pindai Finance
              </button>
            )}
            <div className="text-xs font-mono-tabular text-[var(--text-muted)]">
              Siap Reimburse:{' '}
              <strong className="text-[var(--text-primary)]">
                {formatRupiah(totals.reimburseTotal)}
              </strong>
            </div>
          </div>
        </div>

        {/* PAGE 1: RIWAYAT TRANSAKSI */}
        <article className="a4-sheet rounded-xl border border-[var(--border-subtle)] bg-white text-slate-900 shadow-sm p-6 sm:p-9">
          {/* Header Grid */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1">
              <div
                className="text-sm font-extrabold tracking-tight"
                style={{ color: paperAccent }}
              >
                RekapTol
              </div>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
                {(settings.reimburseTitle || 'RIWAYAT TRANSAKSI').toUpperCase()}
              </h1>
              <p className="text-[11px] text-slate-500">
                Riwayat dari sumber yang kamu pilih.
              </p>
              <div className="pt-1 text-xs font-bold text-slate-900">
                {activeCard.label} · {activeCard.issuer}
              </div>
              <div className="text-[11px] text-slate-600 font-mono-tabular">
                No. Kartu: {activeCard.cardNumber}
                {settings.employeeName.trim()
                  ? ` · Pengaju: ${settings.employeeName.trim()}`
                  : ''}
                {settings.department.trim()
                  ? ` · ${settings.department.trim()}`
                  : ''}
              </div>
            </div>

            <div className="flex items-start justify-end gap-3.5 shrink-0">
              <div className="text-right">
                <div className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">
                  Dari {formatShortDate(effectiveRange.from)} · Sampai{' '}
                  {formatShortDate(effectiveRange.to)}
                </div>
                <div className="mt-2 text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                  Saldo Terakhir
                </div>
                <div className="text-xl font-extrabold font-mono-tabular text-slate-900">
                  {formatRupiah(activeCard.balance)}
                </div>
              </div>

              {settings.includeQr && pageQrs[1] && (
                <div className="flex flex-col items-center shrink-0">
                  <img
                    src={pageQrs[1].dataUrl}
                    alt="QR Verifikasi Halaman 1"
                    className="h-20 w-20 rounded border border-slate-200 p-0.5 bg-white"
                  />
                  <span className="mt-0.5 text-[8.5px] font-mono-tabular text-slate-500">
                    {pageQrs[1].seal}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Sub-header meta & disclaimer */}
          <div
            className="mt-5 pb-3 border-b-2"
            style={{ borderColor: paperAccent }}
          >
            <div className="text-[11px] font-bold text-slate-900">
              {includedRows.length} TRANSAKSI
            </div>
            <div className="mt-0.5 text-[10px] text-slate-500">
              Dibuat {createdNowLabel}
              {settings.includeQr
                ? ' · Pindai QR di tiap halaman untuk memverifikasi transaksi kartunya'
                : ''}
            </div>
            <div className="mt-0.5 text-[10px] italic text-slate-600">
              Keterangan dan foto ditambahkan pemilik kartu, bukan dari chip kartu.
            </div>
          </div>

          {/* Transaction Ledger Table */}
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-300 text-[9.5px] font-bold text-slate-600 uppercase">
                  <th className="py-2 pr-2 w-7 text-center">No</th>
                  <th className="py-2 px-1.5">Tanggal</th>
                  <th className="py-2 px-1.5">Lokasi</th>
                  <th className="py-2 px-1.5">Sumber</th>
                  <th className="py-2 px-1.5">Jenis</th>
                  <th className="py-2 px-1.5 text-right">Nominal</th>
                  <th className="py-2 px-1.5 text-right">Saldo</th>
                  <th className="py-2 pl-2">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[10.5px]">
                {includedRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-8 text-center text-xs text-slate-400"
                    >
                      Belum ada transaksi yang dipilih untuk laporan ini.
                    </td>
                  </tr>
                ) : (
                  includedRows.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="py-1.5 pr-2 text-center font-mono-tabular text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-1.5 px-1.5 font-mono-tabular text-slate-700 whitespace-nowrap">
                        {formatDateTimeTable(row.timestamp)}
                      </td>
                      <td className="py-1.5 px-1.5 font-medium text-slate-900">
                        {row.location}
                        {row.operator ? ` (${row.operator})` : ''}
                      </td>
                      <td className="py-1.5 px-1.5 text-slate-600 whitespace-nowrap">
                        {row.source}
                      </td>
                      <td className="py-1.5 px-1.5 text-slate-700 whitespace-nowrap">
                        {row.category}
                      </td>
                      <td
                        className={`py-1.5 px-1.5 text-right font-bold font-mono-tabular whitespace-nowrap ${
                          row.amount > 0 ? 'text-emerald-700' : 'text-slate-900'
                        }`}
                      >
                        {formatRupiah(row.amount, true)}
                      </td>
                      <td className="py-1.5 px-1.5 text-right font-mono-tabular text-slate-700 whitespace-nowrap">
                        {formatRupiah(row.balanceAfter)}
                      </td>
                      <td className="py-1.5 pl-2 text-slate-600">
                        {row.note || ''}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Summary Footer */}
          {includedRows.length > 0 && (
            <div className="mt-4 border-t border-slate-300 pt-3">
              <div className="ml-auto max-w-xs space-y-1 text-[11px]">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Total jalan tol</span>
                  <span className="font-mono-tabular font-medium text-slate-900">
                    {formatRupiah(-totals.tollTotal, totals.tollTotal > 0)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>Total parkir</span>
                  <span className="font-mono-tabular font-medium text-slate-900">
                    {formatRupiah(-totals.parkingTotal, totals.parkingTotal > 0)}
                  </span>
                </div>
                {totals.otherExpenseTotal > 0 && (
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Total lainnya</span>
                    <span className="font-mono-tabular font-medium text-slate-900">
                      {formatRupiah(-totals.otherExpenseTotal, true)}
                    </span>
                  </div>
                )}
                <div
                  className="flex items-center justify-between pt-1.5 border-t border-slate-200 text-xs font-extrabold"
                  style={{ color: paperAccent }}
                >
                  <span>Total siap reimburse</span>
                  <span className="font-mono-tabular">
                    {formatRupiah(totals.reimburseTotal)}
                  </span>
                </div>
                {totals.topUpTotal > 0 && (
                  <div className="flex items-center justify-between text-slate-600 pt-0.5">
                    <span>Total isi ulang</span>
                    <span className="font-mono-tabular font-semibold text-emerald-700">
                      {formatRupiah(totals.topUpTotal, true)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Optional Signature Block */}
          {settings.includeSignatures && (
            <div className="mt-10 grid grid-cols-2 gap-12 pt-4 text-[11px] text-slate-600">
              <div>
                <div>Diajukan oleh,</div>
                <div className="mt-14 border-b border-slate-400 w-44" />
                <div className="mt-1.5 font-bold text-slate-900">
                  {settings.employeeName.trim() || '( Nama Pengaju )'}
                </div>
              </div>
              <div className="justify-self-end">
                <div>Disetujui oleh,</div>
                <div className="mt-14 border-b border-slate-400 w-44" />
                <div className="mt-1.5 font-bold text-slate-900">
                  {settings.approverName.trim() || '( Finance / Atasan )'}
                </div>
              </div>
            </div>
          )}
        </article>

        {/* PAGE: LAMPIRAN STRUK ASLI OPERATOR TOL */}
        {settings.includeReceipts && receiptItems.length > 0 && (
          <article className="a4-sheet rounded-xl border border-[var(--border-subtle)] bg-white text-slate-900 shadow-sm p-6 sm:p-9">
            <div className="flex items-start justify-between gap-4 border-b border-slate-300 pb-3">
              <div>
                <div
                  className="text-sm font-extrabold tracking-tight"
                  style={{ color: paperAccent }}
                >
                  RekapTol
                </div>
                <div className="text-[11px] text-slate-600">
                  {activeCard.label} · {activeCard.issuer}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs font-extrabold tracking-tight text-slate-900">
                  RIWAYAT TRANSAKSI · LANJUTAN
                </div>
                <div className="text-[10px] text-slate-500 uppercase">
                  Dari {formatShortDate(effectiveRange.from)} · Sampai{' '}
                  {formatShortDate(effectiveRange.to)}
                </div>
              </div>
            </div>

            <div className="mt-4">
              <div className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                Lampiran · Struk Asli Operator Tol
              </div>
              <div className="text-[10.5px] text-slate-500">
                Struk elektronik resmi dari halaman operator tol untuk baris transaksi bernomor
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {receiptItems.map(({ row, rowNumber }) => (
                <TollReceiptCard
                  key={row.id}
                  receipt={row.officialReceipt!}
                  card={activeCard}
                  timestamp={row.timestamp}
                  amount={row.amount}
                  balanceAfter={row.balanceAfter}
                  rowNumber={rowNumber}
                  compact
                />
              ))}
            </div>

            {settings.includeQr &&
              receiptsPageNumber &&
              pageQrs[receiptsPageNumber] && (
                <div className="mt-6 pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={pageQrs[receiptsPageNumber].dataUrl}
                      alt={`QR Verifikasi Halaman ${receiptsPageNumber}`}
                      className="h-14 w-14 rounded border border-slate-200 p-0.5 bg-white shrink-0"
                    />
                    <div className="text-[9.5px] leading-snug">
                      <div className="font-bold text-slate-700">
                        Pindai QR untuk verifikasi Finance
                      </div>
                      <div className="font-mono-tabular text-slate-500">
                        Hal. {receiptsPageNumber}/{totalPreviewPages} ·{' '}
                        {pageQrs[receiptsPageNumber].seal} · Reimburse{' '}
                        {formatRupiah(totals.reimburseTotal)}
                      </div>
                    </div>
                  </div>
                  <span className="text-[9.5px] text-slate-400">
                    RekapTol · Halaman {receiptsPageNumber} dari {totalPreviewPages}
                  </span>
                </div>
              )}
          </article>
        )}

        {/* PAGE 2: LAMPIRAN FOTO KEGIATAN (mirrors Attachment 7) */}
        {settings.includePhotos && photoGroups.length > 0 && (
          <article className="a4-sheet rounded-xl border border-[var(--border-subtle)] bg-white text-slate-900 shadow-sm p-6 sm:p-9">
            <div className="flex items-start justify-between gap-4 border-b border-slate-300 pb-3">
              <div>
                <div
                  className="text-sm font-extrabold tracking-tight"
                  style={{ color: paperAccent }}
                >
                  RekapTol
                </div>
                <div className="text-[11px] text-slate-600">
                  {activeCard.label} · {activeCard.issuer}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs font-extrabold tracking-tight text-slate-900">
                  RIWAYAT TRANSAKSI · LANJUTAN
                </div>
                <div className="text-[10px] text-slate-500 uppercase">
                  Dari {formatShortDate(effectiveRange.from)} · Sampai{' '}
                  {formatShortDate(effectiveRange.to)}
                </div>
              </div>
            </div>

            <div className="mt-4">
              <div className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                Lampiran · Foto Kegiatan
              </div>
              <div className="text-[10.5px] text-slate-500">
                Foto ditambahkan pemilik kartu untuk baris bernomor
              </div>
            </div>

            <div className="mt-5 space-y-6">
              {photoGroups.map(([dateKey, items]) => (
                <div key={dateKey}>
                  <div className="text-xs font-bold text-slate-900 mb-3">
                    {formatDayGroupLong(dateKey)}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    {items.map(({ row, rowNumber }) => (
                      <div key={row.id} className="space-y-2">
                        <div className="aspect-[4/3] overflow-hidden rounded border border-slate-200 bg-slate-50">
                          {row.photoUrl ? (
                            <img
                              src={row.photoUrl}
                              alt={`Lampiran No. ${rowNumber} ${row.location}`}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full items-center justify-center text-slate-400">
                              <ImageOff className="h-5 w-5" />
                            </div>
                          )}
                        </div>
                        <div className="text-[10.5px] leading-snug">
                          <div className="font-bold text-slate-900 font-mono-tabular">
                            No. {rowNumber} · {formatDateTimeTable(row.timestamp)}{' '}
                            · {row.location} · {formatRupiah(row.amount, true)}
                          </div>
                          {row.note && (
                            <div className="mt-0.5 text-slate-700">
                              {row.note}
                            </div>
                          )}
                          <div className="mt-0.5 text-[10px] text-slate-400">
                            {row.photoCapturedAt
                              ? `Tanggal foto: ${row.photoCapturedAt}`
                              : 'Tanggal foto tidak diketahui'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {settings.includeQr &&
              photosPageNumber &&
              pageQrs[photosPageNumber] && (
                <div className="mt-6 pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={pageQrs[photosPageNumber].dataUrl}
                      alt={`QR Verifikasi Halaman ${photosPageNumber}`}
                      className="h-14 w-14 rounded border border-slate-200 p-0.5 bg-white shrink-0"
                    />
                    <div className="text-[9.5px] leading-snug">
                      <div className="font-bold text-slate-700">
                        Pindai QR untuk verifikasi Finance
                      </div>
                      <div className="font-mono-tabular text-slate-500">
                        Hal. {photosPageNumber}/{totalPreviewPages} ·{' '}
                        {pageQrs[photosPageNumber].seal} · Reimburse{' '}
                        {formatRupiah(totals.reimburseTotal)}
                      </div>
                    </div>
                  </div>
                  <span className="text-[9.5px] text-slate-400">
                    RekapTol · Halaman {photosPageNumber} dari {totalPreviewPages}
                  </span>
                </div>
              )}
          </article>
        )}
      </div>
    </div>
  );
}
