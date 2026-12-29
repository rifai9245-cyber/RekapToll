import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { formatDateTimeTable, formatRupiah } from '../data/seedData';
import { EMoneyCard, OfficialTollReceipt } from '../types/rekap';

interface TollReceiptCardProps {
  receipt: OfficialTollReceipt;
  card: EMoneyCard;
  timestamp: string;
  amount: number;
  balanceAfter: number;
  rowNumber?: number;
  compact?: boolean;
}

export function TollReceiptCard({
  receipt,
  card,
  timestamp,
  amount,
  balanceAfter,
  rowNumber,
  compact = false,
}: TollReceiptCardProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className={`rounded-lg border border-slate-300 bg-white text-slate-900 ${
        compact ? 'p-3.5 text-[10px]' : 'p-5 text-xs'
      }`}
    >
      {/* Operator Header */}
      <div className="border-b border-dashed border-slate-300 pb-2.5 text-center">
        <div
          className={`font-extrabold uppercase tracking-wide text-slate-900 ${
            compact ? 'text-[10.5px]' : 'text-xs'
          }`}
        >
          {receipt.operatorName}
        </div>
        <div className="mt-0.5 text-[10px] font-semibold text-slate-600">
          STRUK ELEKTRONIK TOL · {receipt.operatorBrand.toUpperCase()}
        </div>
        <div className="mt-0.5 text-[9.5px] text-slate-500">
          Ruas: {receipt.tollSegment}
        </div>
      </div>

      {/* Receipt Metadata Rows */}
      <div className="mt-2.5 space-y-1 font-mono-tabular">
        {rowNumber !== undefined && (
          <div className="flex justify-between gap-2 text-slate-500">
            <span>Baris Laporan</span>
            <span className="font-bold text-slate-900">No. {rowNumber}</span>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <span className="text-slate-500">No. Resi</span>
          <span className="font-semibold text-slate-900 text-right">
            {receipt.receiptNumber}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-500">Waktu</span>
          <span className="text-slate-800 text-right">
            {formatDateTimeTable(timestamp)}
          </span>
        </div>
        {receipt.entryGate && (
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Asal</span>
            <span className="text-slate-800 text-right">
              {receipt.entryGate}
            </span>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <span className="text-slate-500">Gerbang</span>
          <span className="font-semibold text-slate-900 text-right">
            {receipt.exitGate}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-500">Gardu / Gol</span>
          <span className="text-slate-800 text-right">
            {receipt.laneCode} · {receipt.vehicleClass}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-500">Kartu</span>
          <span className="text-slate-800 text-right">
            {card.issuer} ({card.cardNumber.slice(-4)})
          </span>
        </div>
      </div>

      {/* Totals */}
      <div className="mt-2.5 border-t border-dashed border-slate-300 pt-2 space-y-1 font-mono-tabular">
        <div className="flex justify-between gap-2 font-bold text-slate-900">
          <span>TARIF TOL</span>
          <span>{formatRupiah(Math.abs(amount))}</span>
        </div>
        <div className="flex justify-between gap-2 text-slate-600">
          <span>SISA SALDO</span>
          <span>{formatRupiah(balanceAfter)}</span>
        </div>
      </div>

      {/* Optional Uploaded Screenshot of Original Operator Receipt */}
      {receipt.receiptImageUrl && (
        <div className="mt-3 border-t border-dashed border-slate-300 pt-2.5">
          <div className="text-[9.5px] font-semibold text-slate-500 mb-1.5">
            Tangkapan Struk Asli Operator
          </div>
          {imgError ? (
            <div className="flex h-24 items-center justify-center gap-1.5 rounded border border-slate-200 bg-slate-50 text-slate-400">
              <ImageOff className="h-4 w-4" />
              <span>Gambar struk tidak tersedia</span>
            </div>
          ) : (
            <img
              src={receipt.receiptImageUrl}
              alt={`Struk asli ${receipt.exitGate}`}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className={`w-full rounded border border-slate-200 object-contain bg-slate-50 ${
                compact ? 'max-h-40' : 'max-h-64'
              }`}
            />
          )}
        </div>
      )}

      {/* Footer note */}
      <div className="mt-2.5 border-t border-dashed border-slate-300 pt-2 text-center text-[9px] text-slate-500">
        Sumber resmi: {receipt.sourceUrl ? receipt.sourceUrl.replace(/^https?:\/\//, '') : receipt.operatorBrand}
      </div>
    </div>
  );
}
