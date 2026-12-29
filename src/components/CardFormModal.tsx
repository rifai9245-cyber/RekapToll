import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ISSUER_LIST } from '../data/seedData';
import { CardIssuer, EMoneyCard } from '../types/rekap';

interface CardFormModalProps {
  isOpen: boolean;
  editingCard: EMoneyCard | null;
  onSave: (data: {
    id?: string;
    label: string;
    issuer: CardIssuer;
    cardNumber: string;
    balance: number;
    chipInfo: string;
  }) => void;
  onClose: () => void;
}

function formatCardDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function CardFormModal({
  isOpen,
  editingCard,
  onSave,
  onClose,
}: CardFormModalProps) {
  const [label, setLabel] = useState('');
  const [issuer, setIssuer] = useState<CardIssuer>('Mandiri e-Money');
  const [cardNumber, setCardNumber] = useState('');
  const [balance, setBalance] = useState('100000');
  const [chipInfo, setChipInfo] = useState('Chip: terbatas');

  useEffect(() => {
    if (!isOpen) return;
    if (editingCard) {
      setLabel(editingCard.label);
      setIssuer(editingCard.issuer);
      setCardNumber(editingCard.cardNumber);
      setBalance(String(editingCard.balance));
      setChipInfo(editingCard.chipInfo);
    } else {
      setLabel('');
      setIssuer('Mandiri e-Money');
      setCardNumber('1234 5678 9012 3456');
      setBalance('150000');
      setChipInfo('Chip: terbatas');
    }
  }, [isOpen, editingCard]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    onSave({
      id: editingCard?.id,
      label: label.trim(),
      issuer,
      cardNumber: cardNumber.trim() || '0000 0000 0000 0000',
      balance: Math.max(0, Number(balance) || 0),
      chipInfo,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-[var(--border-subtle)]">
          <h2 className="text-lg font-bold text-[var(--text-primary)]">
            {editingCard ? 'Edit Detail Kartu' : 'Tambah Kartu e-Money'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Nama Kartu / Kendaraan & Plat Nomor
            </label>
            <input
              type="text"
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Contoh: Veloz / B 1111 XYZ"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Penerbit Kartu
            </label>
            <div className="grid grid-cols-2 gap-2">
              {ISSUER_LIST.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setIssuer(item)}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium text-left transition-colors ${
                    issuer === item
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Nomor Kartu (16 digit)
            </label>
            <input
              type="text"
              value={cardNumber}
              onChange={(e) => setCardNumber(formatCardDigits(e.target.value))}
              placeholder="1234 5678 9012 3456"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Saldo Terakhir (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm font-mono-tabular text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Tipe Chip
              </label>
              <select
                value={chipInfo}
                onChange={(e) => setChipInfo(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="Chip: terbatas">Chip: terbatas</option>
                <option value="Chip: standar">Chip: standar</option>
                <option value="Chip: penuh">Chip: penuh</option>
              </select>
            </div>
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
              Simpan Kartu
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
