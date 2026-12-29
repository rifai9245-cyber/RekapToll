import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Cloud,
  FileCheck2,
  QrCode,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  formatDateTimeTable,
  formatRupiah,
  formatShortDate,
} from '../data/seedData';
import { fetchCloudReportById } from '../services/firestoreService';
import {
  ClaimStatus,
  CloudReimburseReport,
  EMoneyCard,
  ExportSettings,
  TransactionItem,
} from '../types/rekap';
import {
  buildSignedPayload,
  buildVerificationUrlFromPayload,
  codeToCategory,
  extractCloudReportId,
  parseAndVerifyQrInput,
  VerificationResult,
} from '../utils/qrVerification';

interface FinanceVerifyViewProps {
  initialToken?: string | null;
  user?: { uid: string; displayName: string | null; email: string | null } | null;
  isFinanceAdmin?: boolean;
  activeCard: EMoneyCard;
  activeCardTransactions: TransactionItem[];
  exportSettings: ExportSettings;
  onUpdateReportStatus?: (
    reportId: string,
    nextStatus: ClaimStatus,
    note?: string
  ) => Promise<void>;
  onClearUrlToken?: () => void;
}

function ClaimStatusInline({ status }: { status: ClaimStatus }) {
  if (status === 'Dibayar') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--success)]">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Dibayar
      </span>
    );
  }
  if (status === 'Disetujui') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent)]">
        <ShieldCheck className="h-3.5 w-3.5" />
        Disetujui
      </span>
    );
  }
  if (status === 'Ditolak') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--danger)]">
        <XCircle className="h-3.5 w-3.5" />
        Ditolak
      </span>
    );
  }
  if (status === 'Diajukan') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--warning)]">
        <Clock className="h-3.5 w-3.5" />
        Menunggu Finance
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)]">
      <FileCheck2 className="h-3.5 w-3.5" />
      Draft
    </span>
  );
}

export function FinanceVerifyView({
  initialToken,
  isFinanceAdmin = false,
  activeCard,
  activeCardTransactions,
  exportSettings,
  onUpdateReportStatus,
  onClearUrlToken,
}: FinanceVerifyViewProps) {
  const [inputText, setInputText] = useState(initialToken ?? '');
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [cloudReport, setCloudReport] = useState<CloudReimburseReport | null>(
    null
  );
  const [cloudPageInfo, setCloudPageInfo] = useState<{
    pg?: number;
    tp?: number;
  } | null>(null);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [approverNote, setApproverNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [checkedRowNos, setCheckedRowNos] = useState<number[]>([]);
  const [scanError, setScanError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const runVerification = async (raw: string) => {
    setScanError(null);
    setCloudError(null);
    setCheckedRowNos([]);

    const cloudRef = extractCloudReportId(raw);
    if (cloudRef) {
      setResult(null);
      setCloudReport(null);
      setCloudPageInfo({ pg: cloudRef.pageNumber, tp: cloudRef.totalPages });
      setLoadingCloud(true);
      try {
        const fetched = await fetchCloudReportById(cloudRef.reportId);
        if (!fetched) {
          setCloudError(
            `Laporan dengan ID "${cloudRef.reportId}" tidak ditemukan di server Cloud Firestore.`
          );
        } else {
          setCloudReport(fetched);
          setApproverNote(fetched.approverNote ?? '');
        }
      } catch {
        setCloudError(
          `Gagal mengambil arsip laporan "${cloudRef.reportId}" dari Firestore. Periksa koneksi internet Anda.`
        );
      } finally {
        setLoadingCloud(false);
      }
      return;
    }

    setCloudReport(null);
    setCloudPageInfo(null);
    const res = await parseAndVerifyQrInput(raw);
    setResult(res);
  };

  useEffect(() => {
    if (initialToken) {
      setInputText(initialToken);
      runVerification(initialToken);
    }
  }, [initialToken]);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const handleStartCamera = async () => {
    setScanError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setScanError(
        'Browser ini tidak mendukung akses kamera. Gunakan unggah gambar QR atau tempel tautan.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
          scanFrameLoop();
        }
      });
    } catch {
      setScanError(
        'Izin kamera ditolak atau kamera tidak ditemukan. Anda tetap bisa mengunggah foto/screenshot QR PDF.'
      );
    }
  };

  const scanFrameLoop = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;

    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height);
        if (decoded?.data) {
          stopCamera();
          setInputText(decoded.data);
          runVerification(decoded.data);
          return;
        }
      }
    }
    rafRef.current = requestAnimationFrame(scanFrameLoop);
  };

  const handleUploadQrImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanError(null);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height);
        if (decoded?.data) {
          setInputText(decoded.data);
          runVerification(decoded.data);
        } else {
          setScanError(
            'Kode QR tidak terbaca pada gambar tersebut. Pastikan area QR di PDF terlihat tajam dan tidak terpotong.'
          );
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleTestActiveReportQr = async () => {
    const sorted = [...activeCardTransactions].sort((a, b) =>
      exportSettings.sortOrder === 'newest'
        ? b.timestamp.localeCompare(a.timestamp)
        : a.timestamp.localeCompare(b.timestamp)
    );
    const payload = await buildSignedPayload(
      activeCard,
      sorted,
      exportSettings,
      1,
      2
    );
    const url = buildVerificationUrlFromPayload(payload);
    setInputText(url);
    await runVerification(url);
  };

  const handleSimulateTamper = async () => {
    if (!result?.payload) return;
    const tampered = {
      ...result.payload,
      rmb: result.payload.rmb + 50000,
    };
    const fakeUrl = buildVerificationUrlFromPayload(tampered);
    setInputText(fakeUrl);
    await runVerification(fakeUrl);
  };

  const handleCloudStatusUpdate = async (nextStatus: ClaimStatus) => {
    if (!cloudReport || !onUpdateReportStatus) return;
    setUpdatingStatus(true);
    try {
      await onUpdateReportStatus(
        cloudReport.id,
        nextStatus,
        approverNote.trim() || undefined
      );
      setCloudReport((prev) =>
        prev
          ? {
              ...prev,
              status: nextStatus,
              approverNote: approverNote.trim() || prev.approverNote,
            }
          : prev
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  const toggleRowCheck = (rowNo: number) => {
    setCheckedRowNos((prev) =>
      prev.includes(rowNo) ? prev.filter((n) => n !== rowNo) : [...prev, rowNo]
    );
  };

  const handleCheckAllOfflineRows = () => {
    if (!result?.payload) return;
    const allNos = result.payload.rows.map((r) => r[0]);
    if (checkedRowNos.length === allNos.length) {
      setCheckedRowNos([]);
    } else {
      setCheckedRowNos(allNos);
    }
  };

  const handleCheckAllCloudRows = () => {
    if (!cloudReport) return;
    const allNos = cloudReport.items.map((r) => r.no);
    if (checkedRowNos.length === allNos.length) {
      setCheckedRowNos([]);
    } else {
      setCheckedRowNos(allNos);
    }
  };

  const handleReset = () => {
    onClearUrlToken?.();
    setResult(null);
    setCloudReport(null);
    setCloudError(null);
    setInputText('');
    setCheckedRowNos([]);
  };

  const hasAnyView = Boolean(result || cloudReport || cloudError || loadingCloud);

  return (
    <div className="space-y-6">
      {/* Scanner & Input Bar */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              Verifikasi QR Laporan Finance
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Mendukung dua mode verifikasi: ID QR Pendek terhubung ke arsip permanen Cloud Firestore (<span className="font-mono-tabular">RPT-...</span>) maupun QR offline bertanda tangan SHA-256 (<span className="font-mono-tabular">?verify=...</span>).
            </p>
          </div>

          <button
            type="button"
            onClick={handleTestActiveReportQr}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-soft)] px-4 py-2 text-xs font-semibold text-[var(--accent)] hover:brightness-95 transition-all whitespace-nowrap shrink-0"
          >
            <QrCode className="h-3.5 w-3.5" />
            Uji QR Laporan Aktif
          </button>
        </div>

        {/* Action Controls */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={cameraActive ? stopCamera : handleStartCamera}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--cta-primary)] px-4 py-2.5 text-xs font-semibold text-[var(--cta-primary-fg)] hover:bg-[var(--cta-primary-hover)] transition-colors whitespace-nowrap"
          >
            <Camera className="h-3.5 w-3.5" />
            {cameraActive ? 'Hentikan Kamera' : 'Pindai dengan Kamera'}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadQrImage}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Unggah Foto / Screenshot QR
          </button>
        </div>

        {/* Camera Viewport */}
        {cameraActive && (
          <div className="mt-4 relative overflow-hidden rounded-xl border border-[var(--border-strong)] bg-black max-w-md">
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-64 object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="h-44 w-44 rounded-lg border-2 border-white/85" />
            </div>
            <button
              type="button"
              onClick={stopCamera}
              aria-label="Tutup kamera"
              className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Paste URL / Report ID input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runVerification(inputText);
          }}
          className="mt-4 flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <ClipboardPaste className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Tempel tautan QR (?rid=RPT-... atau ?verify=...) atau ketik ID Laporan RPT-..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-9 pr-3.5 py-2.5 text-xs font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-[var(--accent)] px-5 py-2.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap"
          >
            Verifikasi Data
          </button>
        </form>

        {scanError && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{scanError}</span>
          </div>
        )}
      </div>

      {/* LOADING CLOUD */}
      {loadingCloud && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-10 text-center text-xs text-[var(--text-muted)]">
          Mengambil arsip laporan permanen dari Cloud Firestore...
        </div>
      )}

      {/* CLOUD ERROR */}
      {cloudError && (
        <div className="rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] p-5 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-[var(--danger)] shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold text-[var(--danger)]">
                Laporan Cloud Tidak Ditemukan
              </div>
              <p className="mt-1 text-xs text-[var(--text-primary)]">
                {cloudError}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap"
          >
            Reset
          </button>
        </div>
      )}

      {/* CLOUD VERIFIED RESULT */}
      {cloudReport && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[var(--success)]/35 bg-[var(--success-soft)] p-5 flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--success)] text-white">
                <Cloud className="h-5 w-5" />
              </div>
              <div>
                <div className="text-base font-bold text-[var(--success)]">
                  Terverifikasi Cloud · Snapshot Permanen Firestore
                </div>
                <p className="mt-1 text-xs text-[var(--text-primary)] leading-relaxed">
                  Data di bawah ini diambil langsung dari arsip laporan permanen di server dan tidak dapat dimodifikasi nominalnya setelah diterbitkan oleh pengaju.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2.5 text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                  <span>ID: {cloudReport.id}</span>
                  <span aria-hidden="true">·</span>
                  <span>Digest: {cloudReport.allHash}</span>
                  {cloudPageInfo?.pg && cloudPageInfo?.tp && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        Halaman {cloudPageInfo.pg} dari {cloudPageInfo.tp}
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <ClaimStatusInline status={cloudReport.status} />
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleReset}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] whitespace-nowrap shrink-0"
            >
              Reset
            </button>
          </div>

          {/* Finance Admin Direct Approval Bar */}
          {isFinanceAdmin &&
            onUpdateReportStatus &&
            cloudReport.status !== 'Dibayar' && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-bold text-[var(--text-primary)]">
                    Tindakan Persetujuan Finance
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    Perbarui status klaim laporan {cloudReport.id} langsung setelah mencocokkan dokumen PDF.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={approverNote}
                    onChange={(e) => setApproverNote(e.target.value)}
                    placeholder="Catatan Finance (opsional)"
                    className="w-56 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  {(cloudReport.status === 'Diajukan' ||
                    cloudReport.status === 'Draft') && (
                    <>
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleCloudStatusUpdate('Disetujui')}
                        className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60 whitespace-nowrap"
                      >
                        Setujui Klaim
                      </button>
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleCloudStatusUpdate('Ditolak')}
                        className="rounded-lg border border-[var(--danger)]/40 px-3.5 py-2 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-soft)] disabled:opacity-60 whitespace-nowrap"
                      >
                        Tolak
                      </button>
                    </>
                  )}
                  {cloudReport.status === 'Disetujui' && (
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() => handleCloudStatusUpdate('Dibayar')}
                      className="rounded-lg bg-[var(--success)] px-4 py-2 text-xs font-semibold text-white hover:brightness-95 disabled:opacity-60 whitespace-nowrap"
                    >
                      Tandai Sudah Dibayar
                    </button>
                  )}
                </div>
              </div>
            )}

          {/* Cloud Report Metadata & KPIs */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-4">
              <div>
                <div className="text-sm font-bold text-[var(--text-primary)]">
                  {cloudReport.cardLabel} · {cloudReport.cardIssuer} (••••{' '}
                  {cloudReport.cardLast4})
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                  <span>
                    Periode {formatShortDate(cloudReport.dateFrom)} –{' '}
                    {formatShortDate(cloudReport.dateTo)}
                  </span>
                  {cloudReport.employeeName && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Pengaju: {cloudReport.employeeName}</span>
                    </>
                  )}
                  {cloudReport.department && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{cloudReport.department}</span>
                    </>
                  )}
                </div>
                {cloudReport.approverNote && (
                  <div className="mt-1 text-xs text-[var(--text-secondary)]">
                    Catatan Finance: <strong className="text-[var(--text-primary)]">{cloudReport.approverNote}</strong>
                  </div>
                )}
              </div>
              <div className="text-xs font-mono-tabular text-[var(--text-muted)]">
                {cloudReport.title}
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)]">
              <div className="p-5">
                <div className="text-xs text-[var(--text-muted)]">
                  Total Siap Reimburse
                </div>
                <div className="mt-1 text-xl font-extrabold font-mono-tabular text-[var(--accent)]">
                  {formatRupiah(cloudReport.totalReimburse)}
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  {cloudReport.txCount} transaksi · {cloudReport.receiptCount}{' '}
                  struk asli
                </div>
              </div>
              <div className="p-5">
                <div className="text-xs text-[var(--text-muted)]">
                  Total Jalan Tol
                </div>
                <div className="mt-1 text-xl font-bold font-mono-tabular text-[var(--text-primary)]">
                  {formatRupiah(cloudReport.totalToll)}
                </div>
              </div>
              <div className="p-5">
                <div className="text-xs text-[var(--text-muted)]">
                  Total Parkir
                </div>
                <div className="mt-1 text-xl font-bold font-mono-tabular text-[var(--text-primary)]">
                  {formatRupiah(cloudReport.totalParking)}
                </div>
              </div>
              <div className="p-5">
                <div className="text-xs text-[var(--text-muted)]">
                  Saldo Akhir Kartu
                </div>
                <div className="mt-1 text-xl font-bold font-mono-tabular text-[var(--text-primary)]">
                  {formatRupiah(cloudReport.lastBalance)}
                </div>
                {cloudReport.totalTopUp > 0 && (
                  <div className="mt-0.5 text-[11px] font-mono-tabular text-[var(--success)]">
                    Isi ulang {formatRupiah(cloudReport.totalTopUp, true)}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Cloud Line-by-Line Audit Table */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-6 py-4">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Daftar Pencocokan Baris Cloud ({checkedRowNos.length}/
                  {cloudReport.items.length} cocok)
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Seluruh transaksi tersimpan lengkap hingga 100 baris tanpa terpotong batas kapasitas QR.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCheckAllCloudRows}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
              >
                <Check className="h-3.5 w-3.5" />
                {checkedRowNos.length === cloudReport.items.length
                  ? 'Batalkan Semua'
                  : 'Tandai Semua Cocok'}
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px] font-semibold text-[var(--text-muted)]">
                    <th className="py-2.5 pl-6 pr-2 w-12">Cocok</th>
                    <th className="py-2.5 px-2 w-10">No</th>
                    <th className="py-2.5 px-3">Tanggal</th>
                    <th className="py-2.5 px-3">Lokasi</th>
                    <th className="py-2.5 px-3">Jenis</th>
                    <th className="py-2.5 px-3 text-right">Nominal</th>
                    <th className="py-2.5 px-3 text-right">Saldo</th>
                    <th className="py-2.5 pl-3 pr-6 text-right">Resi / Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                  {cloudReport.items.map((item) => {
                    const isChecked = checkedRowNos.includes(item.no);
                    return (
                      <tr
                        key={item.no}
                        onClick={() => toggleRowCheck(item.no)}
                        className={`cursor-pointer transition-colors ${
                          isChecked
                            ? 'bg-[var(--success-soft)]/50'
                            : 'hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <td className="py-2.5 pl-6 pr-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleRowCheck(item.no)}
                            onClick={(e) => e.stopPropagation()}
                            className="h-4 w-4 accent-[var(--success)]"
                          />
                        </td>
                        <td className="py-2.5 px-2 font-mono-tabular text-[var(--text-muted)]">
                          {item.no}
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular text-[var(--text-secondary)] whitespace-nowrap">
                          {formatDateTimeTable(item.timestamp)}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[var(--text-primary)]">
                          {item.location}
                        </td>
                        <td className="py-2.5 px-3 text-[var(--text-secondary)] whitespace-nowrap">
                          {item.category}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-bold font-mono-tabular whitespace-nowrap ${
                            item.amount > 0
                              ? 'text-[var(--success)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {formatRupiah(item.amount, true)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular text-[var(--text-secondary)] whitespace-nowrap">
                          {formatRupiah(item.balanceAfter)}
                        </td>
                        <td className="py-2.5 pl-3 pr-6 text-right">
                          {item.receiptNumber ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono-tabular font-semibold text-[var(--accent)]">
                              <Receipt className="h-3 w-3" />
                              {item.receiptNumber}
                            </span>
                          ) : item.note ? (
                            <span className="text-[11px] text-[var(--text-secondary)]">
                              {item.note}
                            </span>
                          ) : (
                            <span className="text-[var(--text-muted)]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* OFFLINE VERIFICATION RESULT */}
      {result && (
        <div className="space-y-6">
          {/* Integrity Banner */}
          <div
            className={`rounded-xl border p-5 flex flex-wrap items-start justify-between gap-4 ${
              result.status === 'valid'
                ? 'border-[var(--success)]/35 bg-[var(--success-soft)]'
                : 'border-[var(--danger)]/35 bg-[var(--danger-soft)]'
            }`}
          >
            <div className="flex items-start gap-3.5 min-w-0">
              <div
                className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                  result.status === 'valid'
                    ? 'bg-[var(--success)] text-white'
                    : 'bg-[var(--danger)] text-white'
                }`}
              >
                {result.status === 'valid' ? (
                  <ShieldCheck className="h-5 w-5" />
                ) : (
                  <ShieldAlert className="h-5 w-5" />
                )}
              </div>
              <div>
                <div
                  className={`text-base font-bold ${
                    result.status === 'valid'
                      ? 'text-[var(--success)]'
                      : 'text-[var(--danger)]'
                  }`}
                >
                  {result.status === 'valid'
                    ? 'Terverifikasi Offline · Integritas SHA-256 Valid'
                    : result.status === 'tampered'
                      ? 'Peringatan · Data Terindikasi Dimodifikasi'
                      : 'Kode QR Tidak Valid'}
                </div>
                <p className="mt-1 text-xs text-[var(--text-primary)] leading-relaxed">
                  {result.reason}
                </p>
                {result.embeddedSig && (
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                    <span>Seal QR: {result.embeddedSig}</span>
                    {result.computedSig && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Hash Hitung: {result.computedSig}</span>
                      </>
                    )}
                    {result.payload && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          Halaman {result.payload.pg} dari {result.payload.tp}
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {result.status === 'valid' && (
                <button
                  type="button"
                  onClick={handleSimulateTamper}
                  className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--danger)] transition-colors whitespace-nowrap"
                >
                  Uji Deteksi Ubah Nominal
                </button>
              )}
              <button
                type="button"
                onClick={handleReset}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] whitespace-nowrap"
              >
                Reset
              </button>
            </div>
          </div>

          {result.payload && (
            <>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-4">
                  <div>
                    <div className="text-sm font-bold text-[var(--text-primary)]">
                      {result.payload.lbl} · {result.payload.iss} (••••{' '}
                      {result.payload.c4})
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                      <span>
                        Periode {formatShortDate(result.payload.fr)} –{' '}
                        {formatShortDate(result.payload.to)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Dibuat {result.payload.gen}</span>
                      {result.payload.emp && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Pengaju: {result.payload.emp}</span>
                        </>
                      )}
                      {result.payload.dep && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{result.payload.dep}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-xs font-mono-tabular text-[var(--text-muted)]">
                    Digest Baris: {result.payload.allHash}
                  </div>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)]">
                  <div className="p-5">
                    <div className="text-xs text-[var(--text-muted)]">
                      Total Siap Reimburse
                    </div>
                    <div className="mt-1 text-xl font-extrabold font-mono-tabular text-[var(--accent)]">
                      {formatRupiah(result.payload.rmb)}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {result.payload.cnt} transaksi · {result.payload.rc} struk asli
                    </div>
                  </div>

                  <div className="p-5">
                    <div className="text-xs text-[var(--text-muted)]">
                      Total Jalan Tol
                    </div>
                    <div className="mt-1 text-xl font-bold font-mono-tabular text-[var(--text-primary)]">
                      {formatRupiah(result.payload.tol)}
                    </div>
                  </div>

                  <div className="p-5">
                    <div className="text-xs text-[var(--text-muted)]">
                      Total Parkir
                    </div>
                    <div className="mt-1 text-xl font-bold font-mono-tabular text-[var(--text-primary)]">
                      {formatRupiah(result.payload.prk)}
                    </div>
                  </div>

                  <div className="p-5">
                    <div className="text-xs text-[var(--text-muted)]">
                      Saldo Akhir Kartu
                    </div>
                    <div className="mt-1 text-xl font-bold font-mono-tabular text-[var(--text-primary)]">
                      {formatRupiah(result.payload.bal)}
                    </div>
                    {result.payload.top > 0 && (
                      <div className="mt-0.5 text-[11px] font-mono-tabular text-[var(--success)]">
                        Isi ulang {formatRupiah(result.payload.top, true)}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-6 py-4">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      Daftar Pencocokan Baris Transaksi ({checkedRowNos.length}/
                      {result.payload.rows.length} cocok)
                    </h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      Centang setiap baris saat mencocokkan angka dengan cetakan PDF atau file PDF yang dikirim karyawan.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCheckAllOfflineRows}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {checkedRowNos.length === result.payload.rows.length
                      ? 'Batalkan Semua'
                      : 'Tandai Semua Cocok'}
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px] font-semibold text-[var(--text-muted)]">
                        <th className="py-2.5 pl-6 pr-2 w-12">Cocok</th>
                        <th className="py-2.5 px-2 w-10">No</th>
                        <th className="py-2.5 px-3">Tanggal</th>
                        <th className="py-2.5 px-3">Lokasi</th>
                        <th className="py-2.5 px-3">Jenis</th>
                        <th className="py-2.5 px-3 text-right">Nominal</th>
                        <th className="py-2.5 pl-3 pr-6 text-right">Struk Tol</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                      {result.payload.rows.map((row) => {
                        const [no, dt, loc, catCode, amount, hasReceipt] = row;
                        const isChecked = checkedRowNos.includes(no);
                        return (
                          <tr
                            key={no}
                            onClick={() => toggleRowCheck(no)}
                            className={`cursor-pointer transition-colors ${
                              isChecked
                                ? 'bg-[var(--success-soft)]/50'
                                : 'hover:bg-[var(--bg-hover)]'
                            }`}
                          >
                            <td className="py-2.5 pl-6 pr-2">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleRowCheck(no)}
                                onClick={(e) => e.stopPropagation()}
                                className="h-4 w-4 accent-[var(--success)]"
                              />
                            </td>
                            <td className="py-2.5 px-2 font-mono-tabular text-[var(--text-muted)]">
                              {no}
                            </td>
                            <td className="py-2.5 px-3 font-mono-tabular text-[var(--text-secondary)] whitespace-nowrap">
                              {dt}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-[var(--text-primary)]">
                              {loc}
                            </td>
                            <td className="py-2.5 px-3 text-[var(--text-secondary)] whitespace-nowrap">
                              {codeToCategory(catCode)}
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right font-bold font-mono-tabular whitespace-nowrap ${
                                amount > 0
                                  ? 'text-[var(--success)]'
                                  : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {formatRupiah(amount, true)}
                            </td>
                            <td className="py-2.5 pl-3 pr-6 text-right">
                              {hasReceipt === 1 ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)]">
                                  <Receipt className="h-3 w-3" />
                                  Terlampir
                                </span>
                              ) : (
                                <span className="text-[var(--text-muted)]">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {result.payload.cnt > result.payload.rows.length && (
                  <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-6 py-3 text-xs text-[var(--text-muted)]">
                    Menampilkan {result.payload.rows.length} dari{' '}
                    {result.payload.cnt} baris di dalam QR offline. Gunakan mode &quot;Terbitkan Cloud &amp; Unduh PDF&quot; agar seluruh baris hingga 100 transaksi tampil penuh di lembar audit.
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* How It Works Guide when idle */}
      {!hasAnyView && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="text-xs font-bold text-[var(--accent)] mb-1.5">
              01. QR Pendek Terhubung Cloud
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Laporan yang diterbitkan ke Cloud Firestore menghasilkan ID QR pendek yang tajam saat dicetak maupun difotokopi, menyimpan seluruh transaksi secara permanen.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="text-xs font-bold text-[var(--accent)] mb-1.5">
              02. Pindai Langsung &amp; Setujui Klaim
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Tim Finance cukup memindai QR halaman mana pun dengan kamera HP atau unggah gambar QR, lalu langsung mencocokkan baris dan mengubah status menjadi Disetujui atau Dibayar.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="text-xs font-bold text-[var(--accent)] mb-1.5">
              03. Cadangan Verifikasi Offline SHA-256
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Laporan yang diekspor tanpa masuk akun tetap dilindungi segel SHA-256 lokal agar perubahan nominal di editor PDF langsung terdeteksi.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
