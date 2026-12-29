import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  FileSpreadsheet,
  Nfc,
  Plus,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import {
  autoDetectCategory,
  compressImageFile,
  formatRupiah,
} from '../data/seedData';
import {
  getNfcPlatformCapabilities,
  INDONESIAN_EMONEY_APDU_PROFILES,
  NativeEMoneyScanResult,
  scanEMoneyCardNative,
} from '../plugins/emoneyNfcPlugin';
import {
  EMoneyCard,
  TransactionCategory,
  TransactionItem,
  TransactionSource,
} from '../types/rekap';

interface ScanAndImportModalProps {
  isOpen: boolean;
  initialMode?: 'nfc' | 'manual' | 'csv';
  card: EMoneyCard;
  onAddTransactions: (items: Omit<TransactionItem, 'id' | 'cardId'>[]) => void;
  onNativeCardScanned?: (result: NativeEMoneyScanResult) => void;
  onClose: () => void;
}

const NFC_SIM_SCENARIOS = [
  {
    id: 'bsd-trip',
    title: 'Perjalanan Dinas BSD – Tomang',
    subtitle: '3 transaksi tol & parkir · Total -Rp 36.500',
    items: [
      {
        location: 'GT Pondok Ranji',
        category: 'Jalan tol' as TransactionCategory,
        amount: -17000,
        note: 'Berangkat meeting klien',
      },
      {
        location: 'The Breeze BSD Parkir',
        category: 'Parkir' as TransactionCategory,
        amount: -10000,
        note: 'Visit client BSD',
      },
      {
        location: 'GD.02 PRD.2',
        category: 'Jalan tol' as TransactionCategory,
        amount: -9500,
        note: 'Kembali ke kantor',
      },
    ],
  },
  {
    id: 'cikampek-delivery',
    title: 'Pengiriman Gudang Karawang',
    subtitle: '2 gerbang tol + 1 isi ulang · Saldo bertambah',
    items: [
      {
        location: 'Livin / Mobile Top Up',
        category: 'Isi ulang' as TransactionCategory,
        amount: 100000,
        note: 'Isi saldo operasional',
      },
      {
        location: 'GT Cikunir 2',
        category: 'Jalan tol' as TransactionCategory,
        amount: -17000,
        note: 'Kirim barang ke gudang',
      },
      {
        location: 'GT Karawang Barat',
        category: 'Jalan tol' as TransactionCategory,
        amount: -25000,
        note: 'Drop barang cabang Karawang',
      },
    ],
  },
  {
    id: 'bandara-pickup',
    title: 'Penjemputan Bandara Soetta',
    subtitle: 'Tol bandara + parkir Terminal 3 · Total -Rp 47.000',
    items: [
      {
        location: 'GT Benda Utama',
        category: 'Jalan tol' as TransactionCategory,
        amount: -21500,
        note: 'Jemput tamu kantor',
      },
      {
        location: 'Parkir Terminal 3 Soetta',
        category: 'Parkir' as TransactionCategory,
        amount: -17000,
        note: 'Parkir penjemputan',
      },
      {
        location: 'GT Cengkareng',
        category: 'Jalan tol' as TransactionCategory,
        amount: -8500,
        note: 'Arah pulang kantor',
      },
    ],
  },
];

const SAMPLE_CSV = `Tanggal,Lokasi,Jenis,Nominal,Keterangan
2026-11-18 08:15,GT Pondok Ranji,Jalan tol,-17000,Berangkat dinas
2026-11-18 11:40,AEON MALL BSD CITY,Parkir,-12000,Meeting supplier
2026-11-18 16:05,BSD Barat,Jalan tol,-6000,Kembali ke kantor`;

export function ScanAndImportModal({
  isOpen,
  initialMode = 'nfc',
  card,
  onAddTransactions,
  onNativeCardScanned,
  onClose,
}: ScanAndImportModalProps) {
  const [mode, setMode] = useState<'nfc' | 'manual' | 'csv'>(initialMode);
  const [nfcStatus, setNfcStatus] = useState<
    'idle' | 'scanning' | 'done' | 'unsupported'
  >('idle');
  const [nfcMessage, setNfcMessage] = useState('');
  const [showApduProfiles, setShowApduProfiles] = useState(false);

  const nfcCaps = useMemo(() => getNfcPlatformCapabilities(), []);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setNfcStatus('idle');
      setNfcMessage('');
      setCsvError('');
      setShowApduProfiles(false);
    }
  }, [isOpen, initialMode]);

  // Manual form state
  const nowIso = new Date().toISOString().slice(0, 16);
  const [timestamp, setTimestamp] = useState(nowIso);
  const [location, setLocation] = useState('');
  const [source, setSource] = useState<TransactionSource>('Kartu');
  const [category, setCategory] = useState<TransactionCategory>('Jalan tol');
  const [amountInput, setAmountInput] = useState('17000');
  const [note, setNote] = useState('');
  const [operator, setOperator] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(undefined);
  const [photoCapturedAt, setPhotoCapturedAt] = useState<string | undefined>(
    undefined
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  // CSV state
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [csvError, setCsvError] = useState('');

  if (!isOpen) return null;

  const handleStartNfcScan = async () => {
    setNfcStatus('scanning');

    // 1. Native Capacitor Android (IsoDep) or iOS (CoreNFC ISO-7816) APDU flow
    if (nfcCaps.supportsNativeIsoDep) {
      setNfcMessage(
        'Tempelkan kartu e-Money di area sensor NFC ponsel dan tahan 1–2 detik...'
      );
      try {
        const result = await scanEMoneyCardNative(
          'Tempelkan kartu e-Money di bagian belakang ponsel...'
        );
        onNativeCardScanned?.(result);
        setNfcStatus('done');
        setNfcMessage(
          `${result.issuer} (${result.cardNumber}) terbaca langsung dari chip · Saldo ${formatRupiah(result.balance)}.`
        );
        setTimeout(() => {
          onClose();
        }, 900);
      } catch (err) {
        setNfcStatus('unsupported');
        setNfcMessage(
          err instanceof Error
            ? err.message
            : 'Gagal membaca chip kartu melalui sensor NFC native.'
        );
      }
      return;
    }

    // 2. Fallback: Web NFC (Chrome Android NDEF only)
    setNfcMessage('Memeriksa sensor NFC perangkat...');
    const win = window as unknown as {
      NDEFReader?: new () => {
        scan: () => Promise<void>;
        onreading: ((e: { serialNumber?: string }) => void) | null;
      };
    };

    if (typeof win.NDEFReader === 'function') {
      try {
        const reader = new win.NDEFReader();
        await reader.scan();
        reader.onreading = (event) => {
          const serial = event.serialNumber || card.cardNumber;
          setNfcStatus('done');
          setNfcMessage(
            `Tag NFC terdeteksi (${serial}). Untuk baca saldo & mutasi APDU langsung, gunakan build aplikasi native Android/iOS (Capacitor).`
          );
          handleSimulateScenario(NFC_SIM_SCENARIOS[0]);
        };
      } catch {
        setNfcStatus('unsupported');
        setNfcMessage(
          'Browser membatasi akses ISO-DEP/APDU. Gunakan build native Capacitor (Android Studio / Xcode) atau pilih simulasi di bawah.'
        );
      }
    } else {
      setTimeout(() => {
        setNfcStatus('unsupported');
        setNfcMessage(
          'Mode Web/PWA tidak memiliki akses chip ISO-DEP. Build via Capacitor untuk baca chip langsung di Android/iOS, atau pilih simulasi di bawah.'
        );
      }, 450);
    }
  };

  const handleSimulateScenario = (scenario: (typeof NFC_SIM_SCENARIOS)[0]) => {
    let runningBalance = card.balance;
    const now = Date.now();
    const generated: Omit<TransactionItem, 'id' | 'cardId'>[] = [];

    // Apply chronologically so balanceAfter is accurate
    scenario.items.forEach((item, idx) => {
      runningBalance = Math.max(0, runningBalance + item.amount);
      const ts = new Date(now - (scenario.items.length - idx) * 42 * 60000);
      generated.push({
        timestamp: ts.toISOString().slice(0, 19),
        location: item.location,
        source: 'Kartu',
        category: item.category,
        amount: item.amount,
        balanceAfter: runningBalance,
        note: item.note,
      });
    });

    onAddTransactions(generated);
    setNfcStatus('done');
    setNfcMessage(
      `Berhasil membaca ${generated.length} transaksi dari ${card.issuer}.`
    );
    setTimeout(() => {
      onClose();
    }, 650);
  };

  const handleLocationChange = (val: string) => {
    setLocation(val);
    const detected = autoDetectCategory(val);
    setCategory(detected);
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setPhotoUrl(compressed);
      setPhotoCapturedAt(
        new Date(file.lastModified || Date.now()).toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      );
    } catch {
      // ignore invalid file
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!location.trim()) return;
    const rawNum = Math.abs(Number(amountInput) || 0);
    const signedAmount = category === 'Isi ulang' ? rawNum : -rawNum;
    const balanceAfter = Math.max(0, card.balance + signedAmount);

    onAddTransactions([
      {
        timestamp: timestamp.length === 16 ? `${timestamp}:00` : timestamp,
        location: location.trim(),
        source,
        category,
        amount: signedAmount,
        balanceAfter,
        note: note.trim() || undefined,
        operator: source === 'Online' ? operator.trim() || 'Travoy' : undefined,
        photoUrl,
        photoCapturedAt,
      },
    ]);
    onClose();
  };

  const handleCsvImport = () => {
    setCsvError('');
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      setCsvError('Minimal berisi baris header dan 1 baris transaksi.');
      return;
    }

    let runningBalance = card.balance;
    const parsed: Omit<TransactionItem, 'id' | 'cardId'>[] = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      if (cols.length < 4) continue;
      const [rawDate, loc, rawCat, rawNominal, rawNote] = cols;
      const num = Number(rawNominal.replace(/[^\d.-]/g, ''));
      if (Number.isNaN(num)) continue;

      let cat: TransactionCategory = autoDetectCategory(loc, num);
      if (
        rawCat === 'Jalan tol' ||
        rawCat === 'Parkir' ||
        rawCat === 'Isi ulang' ||
        rawCat === 'Lainnya'
      ) {
        cat = rawCat;
      }

      const signed = cat === 'Isi ulang' ? Math.abs(num) : -Math.abs(num);
      runningBalance = Math.max(0, runningBalance + signed);

      // Parse date string safely
      const normalizedDate = rawDate.includes('T')
        ? rawDate
        : rawDate.replace(' ', 'T');
      const d = new Date(normalizedDate);
      const iso = Number.isNaN(d.getTime())
        ? new Date().toISOString().slice(0, 19)
        : d.toISOString().slice(0, 19);

      parsed.push({
        timestamp: iso,
        location: loc || 'Transaksi e-Money',
        source: 'Kartu',
        category: cat,
        amount: signed,
        balanceAfter: runningBalance,
        note: rawNote || undefined,
      });
    }

    if (parsed.length === 0) {
      setCsvError(
        'Format CSV tidak terbaca. Pastikan kolom: Tanggal,Lokasi,Jenis,Nominal,Keterangan.'
      );
      return;
    }

    onAddTransactions(parsed);
    onClose();
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              Pindai Kartu & Tambah Transaksi
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {card.label} · {card.issuer} · Saldo {formatRupiah(card.balance)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode switcher */}
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-lg bg-[var(--bg-subtle)] p-1">
          <button
            type="button"
            onClick={() => setMode('nfc')}
            className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'nfc'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Nfc className="h-3.5 w-3.5" />
            Tempel NFC
          </button>
          <button
            type="button"
            onClick={() => setMode('manual')}
            className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'manual'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            Input Manual
          </button>
          <button
            type="button"
            onClick={() => setMode('csv')}
            className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'csv'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Impor CSV
          </button>
        </div>

        {/* Tab 1: NFC */}
        {mode === 'nfc' && (
          <div className="mt-5 space-y-5">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                {nfcStatus === 'done' ? (
                  <CheckCircle2 className="h-7 w-7 text-[var(--success)]" />
                ) : (
                  <Nfc className="h-7 w-7" />
                )}
              </div>
              <div className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent)]">
                <Smartphone className="h-3.5 w-3.5" />
                <span>{nfcCaps.label}</span>
              </div>
              <h3 className="mt-1.5 text-sm font-bold text-[var(--text-primary)]">
                Tempel kartu ke belakang HP
              </h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)] max-w-md mx-auto">
                {nfcMessage || nfcCaps.description}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleStartNfcScan}
                  disabled={nfcStatus === 'scanning'}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--cta-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--cta-primary-fg)] hover:bg-[var(--cta-primary-hover)] disabled:opacity-60 transition-colors"
                >
                  <Nfc className="h-4 w-4" />
                  {nfcStatus === 'scanning'
                    ? 'Menunggu kartu...'
                    : nfcCaps.supportsNativeIsoDep
                      ? 'Pindai Chip APDU Native'
                      : 'Aktifkan Sensor NFC'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowApduProfiles((prev) => !prev)}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                >
                  {showApduProfiles ? 'Tutup Profil Bank' : 'Lihat Dukungan Bank APDU'}
                </button>
              </div>

              {showApduProfiles && (
                <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-left space-y-2">
                  <div className="text-[11px] font-bold text-[var(--text-primary)]">
                    Protokol ISO-7816 APDU Native (Android IsoDep &amp; iOS CoreNFC)
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {INDONESIAN_EMONEY_APDU_PROFILES.map((p) => (
                      <div key={p.issuer} className="py-2 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {p.issuer}
                          </span>
                          <span className="font-mono-tabular text-[10.5px] text-[var(--text-muted)]">
                            AID {p.aids[0]}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {p.notes}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div>
              <div className="text-xs font-semibold text-[var(--text-secondary)] mb-2.5">
                Simulasi Pindai Chip Kartu (Desktop & Uji Cepat)
              </div>
              <div className="space-y-2">
                {NFC_SIM_SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => handleSimulateScenario(sc)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-left hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors"
                  >
                    <div>
                      <div className="text-sm font-semibold text-[var(--text-primary)]">
                        {sc.title}
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {sc.subtitle}
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[var(--accent)] whitespace-nowrap">
                      Baca Chip
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Manual */}
        {mode === 'manual' && (
          <form onSubmit={handleManualSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Tanggal & Jam
                </label>
                <input
                  type="datetime-local"
                  required
                  value={timestamp}
                  onChange={(e) => setTimestamp(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Sumber Data
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['Kartu', 'Online'] as TransactionSource[]).map((src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => setSource(src)}
                      className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
                        source === src
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {src}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Lokasi Gerbang Tol / Tempat Parkir
              </label>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => handleLocationChange(e.target.value)}
                placeholder="Contoh: GT Pondok Ranji, AEON MALL BSD CITY"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Jenis Transaksi (Otomatis)
                </label>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as TransactionCategory)
                  }
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="Jalan tol">Jalan tol</option>
                  <option value="Parkir">Parkir</option>
                  <option value="Isi ulang">Isi ulang</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Nominal (Rp)
                </label>
                <input
                  type="number"
                  required
                  min={500}
                  step={500}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>

            {source === 'Online' && (
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Operator Tol (Opsional)
                </label>
                <input
                  type="text"
                  value={operator}
                  onChange={(e) => setOperator(e.target.value)}
                  placeholder="Contoh: Travoy, AstraTol, MMS"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Keterangan Reimburse (Opsional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Contoh: Visit client, Drop barang di gudang"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            {/* Photo attachment */}
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Lampiran Foto Kegiatan / Struk (Opsional)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoSelect}
                className="hidden"
              />
              {photoUrl ? (
                <div className="flex items-center gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5">
                  <img
                    src={photoUrl}
                    alt="Pratinjau foto kegiatan"
                    referrerPolicy="no-referrer"
                    className="h-14 w-20 rounded object-cover"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      Foto kegiatan terlampir
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {photoCapturedAt || 'Akan ikut tercetak di lampiran PDF'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoUrl(undefined);
                      setPhotoCapturedAt(undefined);
                    }}
                    className="text-xs font-medium text-[var(--danger)] hover:underline"
                  >
                    Hapus
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] py-3 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
                >
                  <Camera className="h-4 w-4" />
                  Pilih Foto Kegiatan atau Struk
                </button>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[var(--cta-primary)] px-5 py-2 text-sm font-semibold text-[var(--cta-primary-fg)] hover:bg-[var(--cta-primary-hover)]"
              >
                Simpan Transaksi
              </button>
            </div>
          </form>
        )}

        {/* Tab 3: CSV */}
        {mode === 'csv' && (
          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[var(--text-secondary)]">
                Format kolom: <span className="font-mono-tabular">Tanggal,Lokasi,Jenis,Nominal,Keterangan</span>
              </p>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]">
                <Upload className="h-3.5 w-3.5" />
                Pilih File CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <textarea
              rows={7}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />

            {csvError && (
              <p className="text-xs font-medium text-[var(--danger)]">
                {csvError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleCsvImport}
                className="rounded-lg bg-[var(--cta-primary)] px-5 py-2 text-sm font-semibold text-[var(--cta-primary-fg)] hover:bg-[var(--cta-primary-hover)]"
              >
                Impor ke Riwayat
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
