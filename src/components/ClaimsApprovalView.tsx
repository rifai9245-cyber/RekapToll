import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Cloud,
  CloudUpload,
  Download,
  FileCheck2,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import { formatRupiah, formatShortDate } from '../data/seedData';
import { ClaimStatus, CloudReimburseReport } from '../types/rekap';

interface ClaimsApprovalViewProps {
  user: { uid: string; displayName: string | null; email: string | null } | null;
  isFinanceAdmin: boolean;
  reports: CloudReimburseReport[];
  loadingReports: boolean;
  syncingCloud: boolean;
  onSignIn: () => void;
  onRefreshReports: () => void;
  onSyncWorkspace: () => void;
  onUpdateStatus: (
    reportId: string,
    nextStatus: ClaimStatus,
    note?: string
  ) => Promise<void>;
  onOpenVerifyReport: (reportId: string) => void;
  onDownloadBackup: () => void;
  onRestoreBackup: (file: File) => void;
}

const STATUS_FILTERS: Array<'Semua' | ClaimStatus> = [
  'Semua',
  'Draft',
  'Diajukan',
  'Disetujui',
  'Dibayar',
  'Ditolak',
];

function StatusDisplay({ status }: { status: ClaimStatus }) {
  if (status === 'Dibayar') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--success)]">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Dibayar
      </span>
    );
  }
  if (status === 'Disetujui') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--accent)]">
        <ShieldCheck className="h-3.5 w-3.5" />
        Disetujui
      </span>
    );
  }
  if (status === 'Ditolak') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--danger)]">
        <XCircle className="h-3.5 w-3.5" />
        Ditolak
      </span>
    );
  }
  if (status === 'Diajukan') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--warning)]">
        <Clock className="h-3.5 w-3.5" />
        Menunggu Finance
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
      <FileCheck2 className="h-3.5 w-3.5" />
      Draft
    </span>
  );
}

export function ClaimsApprovalView({
  user,
  isFinanceAdmin,
  reports,
  loadingReports,
  syncingCloud,
  onSignIn,
  onRefreshReports,
  onSyncWorkspace,
  onUpdateStatus,
  onOpenVerifyReport,
  onDownloadBackup,
  onRestoreBackup,
}: ClaimsApprovalViewProps) {
  const [statusFilter, setStatusFilter] = useState<'Semua' | ClaimStatus>(
    'Semua'
  );
  const [busyReportId, setBusyReportId] = useState<string | null>(null);
  const [noteByReport, setNoteByReport] = useState<Record<string, string>>({});
  const backupFileRef = useRef<HTMLInputElement>(null);

  const filteredReports = useMemo(() => {
    if (statusFilter === 'Semua') return reports;
    return reports.filter((r) => r.status === statusFilter);
  }, [reports, statusFilter]);

  const summary = useMemo(() => {
    let pendingAmount = 0;
    let approvedAmount = 0;
    let paidAmount = 0;
    for (const r of reports) {
      if (r.status === 'Diajukan') pendingAmount += r.totalReimburse;
      if (r.status === 'Disetujui') approvedAmount += r.totalReimburse;
      if (r.status === 'Dibayar') paidAmount += r.totalReimburse;
    }
    return { pendingAmount, approvedAmount, paidAmount };
  }, [reports]);

  const handleTransition = async (reportId: string, nextStatus: ClaimStatus) => {
    setBusyReportId(reportId);
    try {
      await onUpdateStatus(reportId, nextStatus, noteByReport[reportId]);
    } finally {
      setBusyReportId(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onRestoreBackup(file);
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Top 2-column strip: Cloud Sync & Backup/Restore */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                <Cloud className="h-4 w-4 text-[var(--accent)]" />
                <span>Sinkronisasi Cloud & Persetujuan Finance</span>
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
                {user
                  ? `Masuk sebagai ${user.displayName || user.email} (${isFinanceAdmin ? 'Akses Finance & Karyawan' : 'Akses Karyawan'}). Laporan PDF yang diterbitkan tersimpan permanen di Firestore dengan ID QR pendek.`
                  : 'Masuk dengan akun Google untuk menyinkronkan kartu & riwayat lintas perangkat, menerbitkan ID QR pendek yang terverifikasi cloud, serta memantau status persetujuan klaim.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {user ? (
              <>
                <button
                  type="button"
                  disabled={syncingCloud}
                  onClick={onSyncWorkspace}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--cta-primary)] px-4 py-2 text-xs font-semibold text-[var(--cta-primary-fg)] hover:bg-[var(--cta-primary-hover)] disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  {syncingCloud ? 'Menyinkronkan...' : 'Simpan Data ke Cloud'}
                </button>
                <button
                  type="button"
                  disabled={loadingReports}
                  onClick={onRefreshReports}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loadingReports ? 'animate-spin' : ''}`}
                  />
                  Muat Ulang Klaim
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-5 py-2.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap"
              >
                <Cloud className="h-4 w-4" />
                Masuk dengan Google
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Backup & Restore Lokal (JSON)
            </h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
              Unduh salinan lengkap seluruh kartu, transaksi, foto kegiatan, dan struk asli ke file JSON untuk arsip offline atau pindah perangkat.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onDownloadBackup}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh Backup JSON
            </button>
            <input
              ref={backupFileRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => backupFileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              Pulihkan JSON
            </button>
          </div>
        </div>
      </div>

      {/* Claims KPI Summary */}
      {user && (
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="p-5">
            <div className="text-xs text-[var(--text-muted)]">
              Menunggu Persetujuan Finance
            </div>
            <div className="mt-1 text-xl font-bold font-mono-tabular text-[var(--warning)]">
              {formatRupiah(summary.pendingAmount)}
            </div>
            <div className="mt-0.5 text-xs text-[var(--text-muted)]">
              {reports.filter((r) => r.status === 'Diajukan').length} laporan diajukan
            </div>
          </div>
          <div className="p-5">
            <div className="text-xs text-[var(--text-muted)]">
              Disetujui (Menunggu Transfer)
            </div>
            <div className="mt-1 text-xl font-bold font-mono-tabular text-[var(--accent)]">
              {formatRupiah(summary.approvedAmount)}
            </div>
            <div className="mt-0.5 text-xs text-[var(--text-muted)]">
              {reports.filter((r) => r.status === 'Disetujui').length} laporan disetujui
            </div>
          </div>
          <div className="p-5">
            <div className="text-xs text-[var(--text-muted)]">
              Total Sudah Dibayar
            </div>
            <div className="mt-1 text-xl font-bold font-mono-tabular text-[var(--success)]">
              {formatRupiah(summary.paidAmount)}
            </div>
            <div className="mt-0.5 text-xs text-[var(--text-muted)]">
              {reports.filter((r) => r.status === 'Dibayar').length} laporan selesai
            </div>
          </div>
        </div>
      )}

      {/* Claims Registry List */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-6 py-4">
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Histori Laporan Reimburse Terbit ({filteredReports.length})
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Setiap laporan memiliki ID QR pendek yang tidak dapat diubah nominalnya setelah terbit.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {STATUS_FILTERS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {!user ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Masuk dengan Google untuk melihat riwayat klaim cloud
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)] max-w-md mx-auto">
              Setelah masuk, setiap kali Anda menerbitkan laporan di menu Ekspor PDF, laporan otomatis tercatat di sini dengan ID QR pendek untuk verifikasi Finance.
            </p>
          </div>
        ) : loadingReports ? (
          <div className="px-6 py-10 text-center text-xs text-[var(--text-muted)]">
            Memuat daftar klaim dari Firestore...
          </div>
        ) : filteredReports.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Belum ada laporan klaim pada status ini
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Buka menu Ekspor PDF lalu klik &quot;Terbitkan Cloud &amp; Unduh PDF&quot; untuk mendaftarkan laporan reimburse baru.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {filteredReports.map((report) => {
              const isBusy = busyReportId === report.id;
              return (
                <div key={report.id} className="px-6 py-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-sm font-bold font-mono-tabular text-[var(--text-primary)]">
                          {report.id}
                        </span>
                        <span aria-hidden="true" className="text-[var(--text-muted)]">
                          ·
                        </span>
                        <StatusDisplay status={report.status} />
                      </div>

                      <div className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                        {report.cardLabel} · {report.cardIssuer} (••••{' '}
                        {report.cardLast4})
                      </div>

                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                        <span>
                          Periode {formatShortDate(report.dateFrom)} –{' '}
                          {formatShortDate(report.dateTo)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {report.txCount} transaksi · {report.receiptCount}{' '}
                          struk asli
                        </span>
                        {report.employeeName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Pengaju: {report.employeeName}</span>
                          </>
                        )}
                      </div>

                      {report.approverNote && (
                        <div className="mt-1.5 text-xs text-[var(--text-secondary)]">
                          Catatan Finance ({report.approverName || 'Finance'}):{' '}
                          <span className="font-medium text-[var(--text-primary)]">
                            {report.approverNote}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-lg font-extrabold font-mono-tabular text-[var(--accent)]">
                        {formatRupiah(report.totalReimburse)}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-[var(--text-muted)]">
                        Tol {formatRupiah(report.totalToll)} · Parkir{' '}
                        {formatRupiah(report.totalParking)}
                      </div>
                    </div>
                  </div>

                  {/* Action Row */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => onOpenVerifyReport(report.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      Buka Lembar Audit QR
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Owner submit Draft -> Diajukan */}
                      {report.status === 'Draft' &&
                        report.ownerId === user.uid && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleTransition(report.id, 'Diajukan')
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60 whitespace-nowrap"
                          >
                            <Send className="h-3.5 w-3.5" />
                            Ajukan ke Finance
                          </button>
                        )}

                      {/* Finance Admin review controls */}
                      {isFinanceAdmin && report.status !== 'Dibayar' && (
                        <>
                          <input
                            type="text"
                            value={noteByReport[report.id] ?? ''}
                            onChange={(e) =>
                              setNoteByReport((prev) => ({
                                ...prev,
                                [report.id]: e.target.value,
                              }))
                            }
                            placeholder="Catatan Finance (opsional)"
                            className="w-48 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                          />

                          {(report.status === 'Diajukan' ||
                            report.status === 'Draft') && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleTransition(report.id, 'Disetujui')
                                }
                                className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60 whitespace-nowrap"
                              >
                                Setujui
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleTransition(report.id, 'Ditolak')
                                }
                                className="rounded-lg border border-[var(--danger)]/40 px-3 py-1.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-soft)] disabled:opacity-60 whitespace-nowrap"
                              >
                                Tolak
                              </button>
                            </>
                          )}

                          {report.status === 'Disetujui' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleTransition(report.id, 'Dibayar')
                              }
                              className="rounded-lg bg-[var(--success)] px-3.5 py-1.5 text-xs font-semibold text-white hover:brightness-95 disabled:opacity-60 whitespace-nowrap"
                            >
                              Tandai Sudah Dibayar
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
