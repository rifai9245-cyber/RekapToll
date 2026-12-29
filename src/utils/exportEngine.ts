import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  formatDateTimeTable,
  formatDayGroupLong,
  formatFullTimestampId,
  formatRupiah,
  formatShortDate,
  toDateKey,
  urlToDataUrl,
} from '../data/seedData';
import { EMoneyCard, ExportSettings, TransactionItem } from '../types/rekap';
import {
  generateCloudShortPageQr,
  generateSignedPageQr,
} from './qrVerification';

export interface ReportTotals {
  tollTotal: number;
  parkingTotal: number;
  otherExpenseTotal: number;
  reimburseTotal: number;
  topUpTotal: number;
}

export function computeReportTotals(rows: TransactionItem[]): ReportTotals {
  let tollTotal = 0;
  let parkingTotal = 0;
  let otherExpenseTotal = 0;
  let topUpTotal = 0;

  for (const row of rows) {
    if (row.category === 'Isi ulang' || row.amount > 0) {
      topUpTotal += Math.abs(row.amount);
    } else if (row.category === 'Jalan tol') {
      tollTotal += Math.abs(row.amount);
    } else if (row.category === 'Parkir') {
      parkingTotal += Math.abs(row.amount);
    } else {
      otherExpenseTotal += Math.abs(row.amount);
    }
  }

  return {
    tollTotal,
    parkingTotal,
    otherExpenseTotal,
    reimburseTotal: tollTotal + parkingTotal + otherExpenseTotal,
    topUpTotal,
  };
}

export function getEffectiveDateRange(
  settings: ExportSettings,
  rows: TransactionItem[]
): { from: string; to: string } {
  if (settings.dateMode === 'Satu hari') {
    return { from: settings.singleDate, to: settings.singleDate };
  }
  if (settings.dateFrom && settings.dateTo) {
    return { from: settings.dateFrom, to: settings.dateTo };
  }
  if (rows.length > 0) {
    const sortedDates = rows.map((r) => toDateKey(r.timestamp)).sort();
    return {
      from: sortedDates[0],
      to: sortedDates[sortedDates.length - 1],
    };
  }
  const today = new Date().toISOString().slice(0, 10);
  return { from: today, to: today };
}

export async function generateVerificationQr(
  card: EMoneyCard,
  rows: TransactionItem[],
  settings: ExportSettings,
  pageNumber = 1,
  totalPages = 1
): Promise<string> {
  const { dataUrl } = await generateSignedPageQr(
    card,
    rows,
    settings,
    pageNumber,
    totalPages
  );
  return dataUrl;
}

export function downloadCsvReport(
  card: EMoneyCard,
  rows: TransactionItem[],
  settings: ExportSettings
): void {
  const range = getEffectiveDateRange(settings, rows);
  const headers = [
    'No',
    'Tanggal',
    'Lokasi',
    'Sumber',
    'Jenis',
    'Nominal',
    'Saldo',
    'Keterangan',
  ];

  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.join(','),
    ...rows.map((row, idx) =>
      [
        idx + 1,
        formatDateTimeTable(row.timestamp),
        row.location,
        row.source,
        row.category,
        row.amount,
        row.balanceAfter,
        row.note ?? '',
      ]
        .map(escapeCsv)
        .join(',')
    ),
  ];

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeLabel = card.label.replace(/[^a-zA-Z0-9_-]+/g, '_');
  a.href = url;
  a.download = `RekapTol_${safeLabel}_${range.from}_${range.to}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [15, 23, 42];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export async function downloadPdfReport(
  card: EMoneyCard,
  rows: TransactionItem[],
  settings: ExportSettings,
  themeAccentHex: string,
  cloudReportId?: string
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const range = getEffectiveDateRange(settings, rows);
  const totals = computeReportTotals(rows);
  const createdLabel = formatFullTimestampId(new Date());

  const accentRgb: [number, number, number] =
    settings.pdfStyle === 'aksen' ? hexToRgb(themeAccentHex) : [15, 23, 42];

  // --- PAGE 1 HEADER ---
  let y = 15;

  // Brand wordmark
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.text('RekapTol', marginX, y);

  // Reserve top-right QR box (actual page-specific QR stamped after totalPages is known)
  const qrSize = 24;
  const rightEdge = pageWidth - marginX;

  // Right metadata next to QR
  const metaRightX = settings.includeQr ? rightEdge - qrSize - 4 : rightEdge;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `DARI ${formatShortDate(range.from)}  ·  SAMPAI ${formatShortDate(range.to)}`,
    metaRightX,
    21,
    { align: 'right' }
  );

  doc.setFontSize(7.5);
  doc.text('SALDO TERAKHIR', metaRightX, 26.5, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(formatRupiah(card.balance), metaRightX, 33, { align: 'right' });

  // Left main title
  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  doc.text(
    (settings.reimburseTitle || 'RIWAYAT TRANSAKSI').toUpperCase(),
    marginX,
    y
  );

  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Riwayat dari sumber yang kamu pilih.', marginX, y);

  y += 5.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`${card.label}  ·  ${card.issuer}`, marginX, y);

  // Optional employee & card number line
  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  const subParts = [`No. Kartu: ${card.cardNumber}`];
  if (settings.employeeName.trim()) {
    subParts.push(`Pengaju: ${settings.employeeName.trim()}`);
  }
  if (settings.department.trim()) {
    subParts.push(`Divisi: ${settings.department.trim()}`);
  }
  doc.text(subParts.join('  ·  '), marginX, y);

  // Meta count + created timestamp + disclaimer
  y += 6.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`${rows.length} TRANSAKSI`, marginX, y);

  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  const qrHint = settings.includeQr
    ? ' · Pindai QR di tiap halaman untuk memverifikasi transaksi kartunya'
    : '';
  doc.text(`Dibuat ${createdLabel}${qrHint}`, marginX, y);

  y += 3.8;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Keterangan dan foto ditambahkan pemilik kartu, bukan dari chip kartu.',
    marginX,
    y
  );

  // Divider line
  y += 3;
  doc.setDrawColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.setLineWidth(0.45);
  doc.line(marginX, y, rightEdge, y);

  // Table rows
  const tableBody = rows.map((row, index) => [
    String(index + 1),
    formatDateTimeTable(row.timestamp),
    row.operator ? `${row.location} (${row.operator})` : row.location,
    row.source,
    row.category,
    formatRupiah(row.amount, true),
    formatRupiah(row.balanceAfter),
    row.note ?? '',
  ]);

  autoTable(doc, {
    startY: y + 1.5,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [
      [
        'NO',
        'TANGGAL',
        'LOKASI',
        'SUMBER',
        'JENIS',
        'NOMINAL',
        'SALDO',
        'KETERANGAN',
      ],
    ],
    body: tableBody,
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      textColor: [15, 23, 42],
      cellPadding: { top: 2.2, bottom: 2.2, left: 1.5, right: 1.5 },
      lineColor: [226, 232, 240],
      lineWidth: { bottom: 0.2 },
      valign: 'middle',
    },
    headStyles: {
      fontStyle: 'bold',
      fontSize: 7,
      textColor: [71, 85, 105],
      fillColor: [248, 250, 252],
      lineColor: [203, 213, 225],
      lineWidth: { bottom: 0.35 },
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 25, font: 'courier', fontSize: 7 },
      2: { cellWidth: 40 },
      3: { cellWidth: 14 },
      4: { cellWidth: 18 },
      5: { cellWidth: 22, halign: 'right', fontStyle: 'bold' },
      6: { cellWidth: 22, halign: 'right' },
      7: { cellWidth: 'auto' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 5) {
        const text = String(data.cell.raw ?? '');
        if (text.startsWith('+')) {
          data.cell.styles.textColor = [21, 128, 61];
        } else {
          data.cell.styles.textColor = [15, 23, 42];
        }
      }
    },
  });

  // Summary block below table
  const finalY =
    (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? y + 20;

  let summaryY = finalY + 5;
  if (summaryY > pageHeight - 45) {
    doc.addPage();
    summaryY = 20;
  }

  const summaryRows: Array<[string, string, boolean]> = [
    ['Total jalan tol', formatRupiah(-totals.tollTotal, totals.tollTotal > 0), false],
    ['Total parkir', formatRupiah(-totals.parkingTotal, totals.parkingTotal > 0), false],
  ];
  if (totals.otherExpenseTotal > 0) {
    summaryRows.push([
      'Total lainnya',
      formatRupiah(-totals.otherExpenseTotal, true),
      false,
    ]);
  }
  summaryRows.push([
    'Total siap reimburse',
    formatRupiah(totals.reimburseTotal),
    true,
  ]);
  if (totals.topUpTotal > 0) {
    summaryRows.push([
      'Total isi ulang',
      formatRupiah(totals.topUpTotal, true),
      false,
    ]);
  }

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(marginX, summaryY - 2, rightEdge, summaryY - 2);

  for (const [label, value, bold] of summaryRows) {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 9 : 8);
    doc.setTextColor(bold ? accentRgb[0] : 51, bold ? accentRgb[1] : 65, bold ? accentRgb[2] : 85);
    doc.text(label, marginX + 28, summaryY + 3);
    doc.text(value, marginX + 127, summaryY + 3, { align: 'right' });
    summaryY += bold ? 5.8 : 4.8;
  }

  // Optional signature block
  if (settings.includeSignatures) {
    summaryY += 8;
    if (summaryY > pageHeight - 36) {
      doc.addPage();
      summaryY = 24;
    }
    const col1X = marginX + 15;
    const col2X = pageWidth - marginX - 55;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text('Diajukan oleh,', col1X, summaryY);
    doc.text('Disetujui oleh,', col2X, summaryY);

    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.25);
    doc.line(col1X, summaryY + 18, col1X + 46, summaryY + 18);
    doc.line(col2X, summaryY + 18, col2X + 46, summaryY + 18);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      settings.employeeName.trim() || '( Nama Pengaju )',
      col1X,
      summaryY + 23
    );
    doc.text(
      settings.approverName.trim() || '( Finance / Atasan )',
      col2X,
      summaryY + 23
    );
  }

  // --- OFFICIAL TOLL RECEIPTS APPENDIX PAGES ---
  const rowsWithReceipts = rows
    .map((row, idx) => ({ row, rowNumber: idx + 1 }))
    .filter((item) => Boolean(item.row.officialReceipt));

  if (settings.includeReceipts && rowsWithReceipts.length > 0) {
    const addReceiptsHeader = () => {
      doc.addPage();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
      doc.text('RekapTol', marginX, 15);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(`${card.label} · ${card.issuer}`, marginX, 20);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text('RIWAYAT TRANSAKSI  ·  LANJUTAN', rightEdge, 15, {
        align: 'right',
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `DARI ${formatShortDate(range.from)}  ·  SAMPAI ${formatShortDate(range.to)}`,
        rightEdge,
        20,
        { align: 'right' }
      );

      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.35);
      doc.line(marginX, 23, rightEdge, 23);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text('LAMPIRAN  ·  STRUK ASLI OPERATOR TOL', marginX, 29);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        'Struk elektronik resmi dari halaman operator tol untuk baris transaksi bernomor',
        marginX,
        33.5
      );
      return 39;
    };

    let ry = addReceiptsHeader();
    const colGap = 8;
    const cardW = (contentWidth - colGap) / 2;

    for (let i = 0; i < rowsWithReceipts.length; i += 2) {
      const pair = rowsWithReceipts.slice(i, i + 2);
      const hasImageInPair = pair.some(
        (p) => Boolean(p.row.officialReceipt?.receiptImageUrl)
      );
      const boxH = hasImageInPair ? 106 : 68;

      if (ry + boxH > pageHeight - 16) {
        ry = addReceiptsHeader();
      }

      for (let col = 0; col < pair.length; col++) {
        const { row, rowNumber } = pair[col];
        const rc = row.officialReceipt!;
        const x = marginX + col * (cardW + colGap);

        // Card border
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.3);
        doc.roundedRect(x, ry, cardW, boxH, 1.5, 1.5);

        // Header centered
        let cy = ry + 6;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(15, 23, 42);
        doc.text(rc.operatorName.toUpperCase().slice(0, 44), x + cardW / 2, cy, {
          align: 'center',
        });

        cy += 3.6;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(71, 85, 105);
        doc.text(
          `STRUK ELEKTRONIK TOL · ${rc.operatorBrand.toUpperCase()}`,
          x + cardW / 2,
          cy,
          { align: 'center' }
        );

        cy += 3.2;
        doc.text(`Ruas: ${rc.tollSegment.slice(0, 42)}`, x + cardW / 2, cy, {
          align: 'center',
        });

        cy += 2.6;
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.2);
        doc.line(x + 4, cy, x + cardW - 4, cy);

        // Receipt fields
        const fields: Array<[string, string, boolean?]> = [
          ['Baris Laporan', `No. ${rowNumber}`, true],
          ['No. Resi', rc.receiptNumber, true],
          ['Waktu', formatDateTimeTable(row.timestamp)],
          ...(rc.entryGate ? [['Asal', rc.entryGate] as [string, string]] : []),
          ['Gerbang', rc.exitGate, true],
          ['Gardu / Gol', `${rc.laneCode} · ${rc.vehicleClass}`],
          ['Kartu', `${card.issuer} (${card.cardNumber.slice(-4)})`],
        ];

        cy += 4.2;
        for (const [k, v, bold] of fields) {
          doc.setFont('courier', 'normal');
          doc.setFontSize(6.8);
          doc.setTextColor(100, 116, 139);
          doc.text(k, x + 4, cy);

          doc.setFont('courier', bold ? 'bold' : 'normal');
          doc.setTextColor(15, 23, 42);
          doc.text(v.slice(0, 32), x + cardW - 4, cy, { align: 'right' });
          cy += 3.9;
        }

        // Totals divider
        doc.setDrawColor(203, 213, 225);
        doc.line(x + 4, cy - 1.5, x + cardW - 4, cy - 1.5);
        cy += 2.8;

        doc.setFont('courier', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(15, 23, 42);
        doc.text('TARIF TOL', x + 4, cy);
        doc.text(formatRupiah(Math.abs(row.amount)), x + cardW - 4, cy, {
          align: 'right',
        });

        cy += 4;
        doc.setFont('courier', 'normal');
        doc.setFontSize(6.8);
        doc.setTextColor(71, 85, 105);
        doc.text('SISA SALDO', x + 4, cy);
        doc.text(formatRupiah(row.balanceAfter), x + cardW - 4, cy, {
          align: 'right',
        });

        // Optional uploaded receipt screenshot
        if (rc.receiptImageUrl) {
          const imgY = cy + 3.5;
          const imgAvailH = ry + boxH - imgY - 6;
          if (imgAvailH > 14) {
            const dataUrl = await urlToDataUrl(rc.receiptImageUrl);
            if (dataUrl) {
              const fmt = dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
              try {
                doc.addImage(
                  dataUrl,
                  fmt,
                  x + 4,
                  imgY,
                  cardW - 8,
                  imgAvailH
                );
              } catch {
                // Skip invalid image gracefully
              }
            }
          }
        }

        // Source footer
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6);
        doc.setTextColor(100, 116, 139);
        const sourceText = rc.sourceUrl
          ? rc.sourceUrl.replace(/^https?:\/\//, '')
          : rc.operatorBrand;
        doc.text(`Sumber resmi: ${sourceText}`, x + cardW / 2, ry + boxH - 2.5, {
          align: 'center',
        });
      }

      ry += boxH + 6;
    }
  }

  // --- PHOTO APPENDIX PAGES (matches Attachment 7) ---
  const rowsWithPhotos = rows
    .map((row, idx) => ({ row, rowNumber: idx + 1 }))
    .filter((item) => Boolean(item.row.photoUrl));

  if (settings.includePhotos && rowsWithPhotos.length > 0) {
    // Group by dateKey
    const grouped = new Map<
      string,
      Array<{ row: TransactionItem; rowNumber: number }>
    >();
    for (const item of rowsWithPhotos) {
      const key = toDateKey(item.row.timestamp);
      const list = grouped.get(key) ?? [];
      list.push(item);
      grouped.set(key, list);
    }

    const addAppendixHeader = () => {
      doc.addPage();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
      doc.text('RekapTol', marginX, 15);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(`${card.label} · ${card.issuer}`, marginX, 20);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text('RIWAYAT TRANSAKSI  ·  LANJUTAN', rightEdge, 15, {
        align: 'right',
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `DARI ${formatShortDate(range.from)}  ·  SAMPAI ${formatShortDate(range.to)}`,
        rightEdge,
        20,
        { align: 'right' }
      );

      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.35);
      doc.line(marginX, 23, rightEdge, 23);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text('LAMPIRAN  ·  FOTO KEGIATAN', marginX, 29);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        'Foto ditambahkan pemilik kartu untuk baris bernomor',
        marginX,
        33.5
      );
      return 41;
    };

    let py = addAppendixHeader();
    const colGap = 8;
    const cardW = (contentWidth - colGap) / 2;
    const imgH = 56;
    const blockH = imgH + 18;

    for (const [dateKey, items] of grouped.entries()) {
      if (py + blockH + 8 > pageHeight - 14) {
        py = addAppendixHeader();
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(formatDayGroupLong(dateKey), marginX, py);
      py += 4;

      for (let i = 0; i < items.length; i += 2) {
        if (py + blockH > pageHeight - 14) {
          py = addAppendixHeader();
        }
        const pair = items.slice(i, i + 2);
        for (let col = 0; col < pair.length; col++) {
          const { row, rowNumber } = pair[col];
          const x = marginX + col * (cardW + colGap);

          // Image frame
          doc.setDrawColor(203, 213, 225);
          doc.setLineWidth(0.25);
          doc.rect(x, py, cardW, imgH);

          if (row.photoUrl) {
            const dataUrl = await urlToDataUrl(row.photoUrl);
            if (dataUrl) {
              const fmt = dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
              try {
                doc.addImage(dataUrl, fmt, x + 1, py + 1, cardW - 2, imgH - 2);
              } catch {
                // Skip invalid image gracefully
              }
            }
          }

          // Caption
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.5);
          doc.setTextColor(15, 23, 42);
          const capLine1 = `No. ${rowNumber} · ${formatDateTimeTable(row.timestamp)} · ${row.location} · ${formatRupiah(row.amount, true)}`;
          const wrappedCap1 = doc.splitTextToSize(capLine1, cardW);
          doc.text(wrappedCap1.slice(0, 2), x, py + imgH + 4.5);

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(51, 65, 85);
          const noteText = row.note || row.category;
          doc.text(noteText.slice(0, 65), x, py + imgH + 11.2);

          doc.setFontSize(6.8);
          doc.setTextColor(100, 116, 139);
          doc.text(
            row.photoCapturedAt
              ? `Tanggal foto: ${row.photoCapturedAt}`
              : 'Tanggal foto tidak diketahui',
            x,
            py + imgH + 15
          );
        }
        py += blockH + 5;
      }
    }
  }

  // Stamp page numbers & page-specific QR code on EVERY page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    if (settings.includeQr) {
      let dataUrl = '';
      let badgeLabel = '';

      if (cloudReportId) {
        const res = await generateCloudShortPageQr(cloudReportId, p, totalPages);
        dataUrl = res.dataUrl;
        badgeLabel = `${cloudReportId} · CLOUD`;
      } else {
        const res = await generateSignedPageQr(
          card,
          rows,
          settings,
          p,
          totalPages
        );
        dataUrl = res.dataUrl;
        badgeLabel = `SEAL ${res.payload.sig.slice(0, 8)}`;
      }

      if (p === 1) {
        doc.addImage(dataUrl, 'PNG', rightEdge - qrSize, 11, qrSize, qrSize);
        doc.setFont('courier', 'normal');
        doc.setFontSize(5.8);
        doc.setTextColor(100, 116, 139);
        doc.text(badgeLabel, rightEdge - qrSize / 2, 36.8, {
          align: 'center',
        });
      } else {
        // Continuation pages get a crisp 17mm QR in bottom-left with seal & scan prompt
        const contQr = 17;
        doc.addImage(
          dataUrl,
          'PNG',
          marginX,
          pageHeight - contQr - 4.5,
          contQr,
          contQr
        );
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.8);
        doc.setTextColor(51, 65, 85);
        doc.text(
          'Pindai QR untuk verifikasi Finance',
          marginX + contQr + 3,
          pageHeight - 13.5
        );
        doc.setFont('courier', 'normal');
        doc.setFontSize(6.2);
        doc.setTextColor(100, 116, 139);
        doc.text(
          `Hal. ${p}/${totalPages} · ${badgeLabel} · Total Reimburse ${formatRupiah(totals.reimburseTotal)}`,
          marginX + contQr + 3,
          pageHeight - 9.5
        );
      }
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `RekapTol · Halaman ${p} dari ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 8,
      { align: 'right' }
    );
  }

  const safeLabel = card.label.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Laporan_Reimburse_${safeLabel}_${range.from}_${range.to}.pdf`);
}
