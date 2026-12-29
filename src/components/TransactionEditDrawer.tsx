import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImageOff, Receipt, Trash2, Upload, X } from 'lucide-react';
import { compressImageFile, formatRupiah } from '../data/seedData';
import {
  EMoneyCard,
  OfficialTollReceipt,
  TransactionCategory,
  TransactionItem,
  TransactionSource,
} from '../types/rekap';
import { TollReceiptCard } from './TollReceiptCard';

interface TransactionEditDrawerProps {
  transaction: TransactionItem | null;
  activeCard: EMoneyCard;
  onSave: (updated: TransactionItem) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export function TransactionEditDrawer({
  transaction,
  activeCard,
  onSave,
  onDelete,
  onClose,
}: TransactionEditDrawerProps) {
  const [location, setLocation] = useState('');
  const [timestamp, setTimestamp] = useState('');
  const [source, setSource] = useState<TransactionSource>('Kartu');
  const [category, setCategory] = useState<TransactionCategory>('Jalan tol');
  const [amountInput, setAmountInput] = useState('0');
  const [balanceInput, setBalanceInput] = useState('0');
  const [note, setNote] = useState('');
  const [operator, setOperator] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(undefined);
  const [photoCapturedAt, setPhotoCapturedAt] = useState<string>('');
  const [officialReceipt, setOfficialReceipt] = useState<
    OfficialTollReceipt | undefined
  >(undefined);
  const [imgError, setImgError] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const receiptImgRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!transaction) return;
    setLocation(transaction.location);
    setTimestamp(transaction.timestamp.slice(0, 16));
    setSource(transaction.source);
    setCategory(transaction.category);
    setAmountInput(String(Math.abs(transaction.amount)));
    setBalanceInput(String(transaction.balanceAfter));
    setNote(transaction.note ?? '');
    setOperator(transaction.operator ?? '');
    setPhotoUrl(transaction.photoUrl);
    setPhotoCapturedAt(transaction.photoCapturedAt ?? '');
    setOfficialReceipt(transaction.officialReceipt);
    setImgError(false);
  }, [transaction]);

  if (!transaction) return null;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      setPhotoUrl(dataUrl);
      setImgError(false);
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
      // ignore invalid image
    }
  };

  const handleReceiptScreenshotUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 1080);
      const brand = operator.trim() || 'Travoy';
      setOfficialReceipt((prev) =>
        prev
          ? { ...prev, receiptImageUrl: dataUrl }
          : {
              receiptNumber: `TOL-${timestamp.slice(0, 10).replace(/-/g, '')}-${Math.floor(100000 + Math.random() * 899999)}`,
              operatorName:
                brand === 'AstraTol'
                  ? 'PT Marga Mandalasakti (AstraTol)'
                  : 'PT Jasa Marga (Persero) Tbk',
              operatorBrand: brand,
              tollSegment: 'Ruas Tol Jabodetabek',
              exitGate: location || 'Gerbang Tol',
              laneCode: 'Gardu 01 (GTO)',
              vehicleClass: 'Golongan I',
              sourceUrl:
                brand === 'AstraTol'
                  ? 'https://astratol.co.id'
                  : 'https://travoy.jasamarga.co.id',
              receiptImageUrl: dataUrl,
              fetchedAt: new Date().toISOString().slice(0, 19),
            }
      );
    } catch {
      // ignore invalid image
    }
  };

  const handleCreateQuickReceipt = () => {
    const brand = operator.trim() || 'Travoy';
    setOfficialReceipt({
      receiptNumber: `TRV-${timestamp.slice(0, 10).replace(/-/g, '')}-${Math.floor(100000 + Math.random() * 899999)}`,
      operatorName:
        brand === 'AstraTol'
          ? 'PT Marga Mandalasakti (AstraTol)'
          : 'PT Jasa Marga (Persero) Tbk',
      operatorBrand: brand,
      tollSegment: 'Ruas Tol Jabodetabek',
      exitGate: location || 'Gerbang Tol',
      laneCode: 'Gardu 03 (GTO)',
      vehicleClass: 'Golongan I',
      sourceUrl:
        brand === 'AstraTol'
          ? 'https://astratol.co.id'
          : 'https://travoy.jasamarga.co.id',
      fetchedAt: new Date().toISOString().slice(0, 19),
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const absAmount = Math.abs(Number(amountInput) || 0);
    const signedAmount = category === 'Isi ulang' ? absAmount : -absAmount;

    onSave({
      ...transaction,
      location: location.trim() || transaction.location,
      timestamp: timestamp.length === 16 ? `${timestamp}:00` : timestamp,
      source,
      category,
      amount: signedAmount,
      balanceAfter: Math.max(0, Number(balanceInput) || 0),
      note: note.trim() || undefined,
      operator: operator.trim() || officialReceipt?.operatorBrand || undefined,
      photoUrl,
      photoCapturedAt: photoUrl
        ? photoCapturedAt.trim() || undefined
        : undefined,
      officialReceipt,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 no-print"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Detail & Lampiran Transaksi
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Keterangan dan foto akan ikut tercetak di PDF reimburse
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-6 py-5 space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Lokasi / Gerbang Tol
            </label>
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Tanggal & Jam
              </label>
              <input
                type="datetime-local"
                required
                value={timestamp}
                onChange={(e) => setTimestamp(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Jenis Transaksi
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as TransactionCategory)
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="Jalan tol">Jalan tol</option>
                <option value="Parkir">Parkir</option>
                <option value="Isi ulang">Isi ulang</option>
                <option value="Lainnya">Lainnya</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Nominal (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
              <span className="mt-1 block text-[11px] font-mono-tabular text-[var(--text-muted)]">
                {formatRupiah(
                  category === 'Isi ulang'
                    ? Math.abs(Number(amountInput) || 0)
                    : -Math.abs(Number(amountInput) || 0),
                  true
                )}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Saldo Setelahnya (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={balanceInput}
                onChange={(e) => setBalanceInput(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Sumber
              </label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as TransactionSource)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="Kartu">Kartu</option>
                <option value="Online">Online</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Operator (Opsional)
              </label>
              <input
                type="text"
                value={operator}
                onChange={(e) => setOperator(e.target.value)}
                placeholder="Travoy / AstraTol"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Keterangan Reimburse
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: Visit client, Drop barang di gudang, Meeting proyek"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          {/* Photo Attachment Section */}
          <div className="pt-2 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                Foto Kegiatan / Bukti Struk
              </label>
              {photoUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setPhotoUrl(undefined);
                    setPhotoCapturedAt('');
                  }}
                  className="text-xs font-medium text-[var(--danger)] hover:underline"
                >
                  Hapus foto
                </button>
              )}
            </div>

            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="hidden"
            />

            {photoUrl ? (
              <div className="space-y-2.5">
                <div className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                  {imgError ? (
                    <div className="flex h-44 flex-col items-center justify-center gap-2 text-[var(--text-muted)]">
                      <ImageOff className="h-6 w-6" />
                      <span className="text-xs">Pratinjau foto tidak tersedia</span>
                    </div>
                  ) : (
                    <img
                      src={photoUrl}
                      alt={`Foto kegiatan ${location}`}
                      referrerPolicy="no-referrer"
                      onError={() => setImgError(true)}
                      className="h-48 w-full object-cover"
                    />
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={photoCapturedAt}
                    onChange={(e) => setPhotoCapturedAt(e.target.value)}
                    placeholder="Tanggal foto (opsional)"
                    className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] whitespace-nowrap"
                  >
                    Ganti Foto
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] py-7 text-center hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors"
              >
                <Camera className="h-5 w-5 text-[var(--accent)]" />
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Unggah Foto Kegiatan atau Struk
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Akan tercetak otomatis di halaman Lampiran PDF
                </span>
              </button>
            )}
          </div>

          {/* Official Toll Operator Receipt Section */}
          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                Struk Asli Operator Tol
              </label>
              {officialReceipt && (
                <button
                  type="button"
                  onClick={() => setOfficialReceipt(undefined)}
                  className="text-xs font-medium text-[var(--danger)] hover:underline"
                >
                  Lepas struk
                </button>
              )}
            </div>

            <input
              ref={receiptImgRef}
              type="file"
              accept="image/*"
              onChange={handleReceiptScreenshotUpload}
              className="hidden"
            />

            {officialReceipt ? (
              <div className="space-y-2.5">
                <TollReceiptCard
                  receipt={officialReceipt}
                  card={activeCard}
                  timestamp={
                    timestamp.length === 16 ? `${timestamp}:00` : timestamp
                  }
                  amount={
                    category === 'Isi ulang'
                      ? Math.abs(Number(amountInput) || 0)
                      : -Math.abs(Number(amountInput) || 0)
                  }
                  balanceAfter={Math.max(0, Number(balanceInput) || 0)}
                  compact
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={officialReceipt.receiptNumber}
                    onChange={(e) =>
                      setOfficialReceipt((prev) =>
                        prev ? { ...prev, receiptNumber: e.target.value } : prev
                      )
                    }
                    placeholder="No. Resi"
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={officialReceipt.tollSegment}
                    onChange={(e) =>
                      setOfficialReceipt((prev) =>
                        prev ? { ...prev, tollSegment: e.target.value } : prev
                      )
                    }
                    placeholder="Ruas Tol"
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => receiptImgRef.current?.click()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {officialReceipt.receiptImageUrl
                    ? 'Ganti Screenshot Struk Asli'
                    : 'Unggah Screenshot Struk Operator'}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCreateQuickReceipt}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
                >
                  <Receipt className="h-3.5 w-3.5" />
                  Buat e-Struk Tol
                </button>
                <button
                  type="button"
                  onClick={() => receiptImgRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] py-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Unggah Struk
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 pt-4 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => {
                onDelete(transaction.id);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus
            </button>

            <div className="flex items-center gap-2">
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
                Simpan
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
