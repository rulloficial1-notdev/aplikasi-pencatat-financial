import type { Transaction, Wallet } from '../types/finance';

export type ExportFormat = 'csv' | 'xlsx' | 'pdf';

export function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function escapeXml(value: string | number): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// CRC32 table for standards-compliant ZIP (.xlsx OOXML) generation
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipBytes(entries: Array<{ name: string; content: string }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const checksum = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true); // STORE (no compression needed)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const result = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of localParts) {
    result.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    result.set(part, pos);
    pos += part.length;
  }
  result.set(eocd, pos);
  return result;
}

export function buildCsvBytes(transactions: Transaction[], wallets: Wallet[]): Uint8Array {
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));
  const header = ['Tanggal', 'Judul', 'Tipe', 'Kategori', 'Dompet', 'Nominal (Rp)'].join(',');
  const rows = transactions.map((t) => {
    const typeLabel =
      t.type === 'income' ? 'Pemasukan' : t.type === 'transfer' ? 'Transfer' : 'Pengeluaran';
    const sourceName = walletMap.get(t.walletId) || t.walletId;
    const walletCell =
      t.type === 'transfer' && t.toWalletId
        ? `${sourceName} -> ${walletMap.get(t.toWalletId) || t.toWalletId}`
        : sourceName;
    return [
      escapeCsvCell(t.date),
      escapeCsvCell(t.title),
      escapeCsvCell(typeLabel),
      escapeCsvCell(t.category),
      escapeCsvCell(walletCell),
      escapeCsvCell(t.amount),
    ].join(',');
  });

  // Include UTF-8 BOM so Excel recognizes Indonesian characters cleanly
  const csvText = `\uFEFF${header}\r\n${rows.join('\r\n')}\r\n`;
  return new TextEncoder().encode(csvText);
}

function colLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

export function buildXlsxBytes(transactions: Transaction[], wallets: Wallet[]): Uint8Array {
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));
  const headers = ['Tanggal', 'Judul', 'Tipe', 'Kategori', 'Dompet', 'Nominal (Rp)'];

  const xmlRows: string[] = [];
  const headerCells = headers
    .map(
      (h, idx) =>
        `<c r="${colLetter(idx)}1" t="inlineStr" s="1"><is><t>${escapeXml(h)}</t></is></c>`,
    )
    .join('');
  xmlRows.push(`<row r="1">${headerCells}</row>`);

  transactions.forEach((t, i) => {
    const rowNum = i + 2;
    const typeLabel =
      t.type === 'income' ? 'Pemasukan' : t.type === 'transfer' ? 'Transfer' : 'Pengeluaran';
    const walletName = walletMap.get(t.walletId) || t.walletId;
    const stringCols = [t.date, t.title, typeLabel, t.category, walletName];
    const cells = stringCols
      .map(
        (val, colIdx) =>
          `<c r="${colLetter(colIdx)}${rowNum}" t="inlineStr"><is><t>${escapeXml(val)}</t></is></c>`,
      )
      .join('');
    const amountCell = `<c r="F${rowNum}"><v>${Number.isFinite(t.amount) ? t.amount : 0}</v></c>`;
    xmlRows.push(`<row r="${rowNum}">${cells}${amountCell}</row>`);
  });

  const totalIncome = transactions
    .filter((t) => t.type === 'income')
    .reduce((acc, t) => acc + t.amount, 0);
  const totalExpense = transactions
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + t.amount, 0);
  const totalBalance = wallets.reduce((acc, w) => acc + w.balance, 0);

  const summaryStart = transactions.length + 3;
  xmlRows.push(
    `<row r="${summaryStart}"><c r="A${summaryStart}" t="inlineStr" s="1"><is><t>Total Pemasukan</t></is></c><c r="F${summaryStart}"><v>${totalIncome}</v></c></row>`,
  );
  xmlRows.push(
    `<row r="${summaryStart + 1}"><c r="A${summaryStart + 1}" t="inlineStr" s="1"><is><t>Total Pengeluaran</t></is></c><c r="F${summaryStart + 1}"><v>${totalExpense}</v></c></row>`,
  );
  xmlRows.push(
    `<row r="${summaryStart + 2}"><c r="A${summaryStart + 2}" t="inlineStr" s="1"><is><t>Total Saldo Dompet</t></is></c><c r="F${summaryStart + 2}"><v>${totalBalance}</v></c></row>`,
  );

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>
    <col min="1" max="1" width="14" customWidth="1"/>
    <col min="2" max="2" width="28" customWidth="1"/>
    <col min="3" max="3" width="15" customWidth="1"/>
    <col min="4" max="4" width="18" customWidth="1"/>
    <col min="5" max="5" width="16" customWidth="1"/>
    <col min="6" max="6" width="18" customWidth="1"/>
  </cols>
  <sheetData>${xmlRows.join('')}</sheetData>
</worksheet>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills count="2">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
  </cellXfs>
</styleSheet>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Laporan Catatanku" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  return buildZipBytes([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { name: 'xl/styles.xml', content: stylesXml },
    { name: 'xl/worksheets/sheet1.xml', content: sheetXml },
  ]);
}

function toPdfAscii(input: string, maxLen = 48): string {
  const normalized = String(input ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const clipped =
    normalized.length > maxLen ? `${normalized.slice(0, Math.max(0, maxLen - 3))}...` : normalized;
  return clipped.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function formatRupiahAscii(amount: number): string {
  const safe = Math.round(amount || 0);
  const absFormatted = Math.abs(safe)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return safe < 0 ? `-Rp ${absFormatted}` : `Rp ${absFormatted}`;
}

export function buildPdfBytes(
  transactions: Transaction[],
  wallets: Wallet[],
  options?: { periodLabel?: string },
): Uint8Array {
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));
  const periodLabel = options?.periodLabel?.trim() || 'Semua Catatan';

  const totalIncome = transactions
    .filter((t) => t.type === 'income')
    .reduce((acc, t) => acc + t.amount, 0);
  const totalExpense = transactions
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + t.amount, 0);
  const netBalance = totalIncome - totalExpense;

  const sortedTx = [...transactions].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const rowsPerPageFirst = 28;
  const rowsPerPageNext = 34;

  const pageChunks: Transaction[][] = [];
  if (sortedTx.length === 0) {
    pageChunks.push([]);
  } else {
    pageChunks.push(sortedTx.slice(0, rowsPerPageFirst));
    let cursor = rowsPerPageFirst;
    while (cursor < sortedTx.length) {
      pageChunks.push(sortedTx.slice(cursor, cursor + rowsPerPageNext));
      cursor += rowsPerPageNext;
    }
  }

  const pageStreams: string[] = pageChunks.map((rows, pageIdx) => {
    const cmds: string[] = [];
    const drawText = (
      x: number,
      y: number,
      size: number,
      font: 'F1' | 'F2',
      text: string,
      maxLen = 60,
      rgb = '0.118 0.227 0.373',
    ) => {
      cmds.push(`BT /${font} ${size} Tf ${rgb} rg ${x} ${y} Td (${toPdfAscii(text, maxLen)}) Tj ET`);
    };

    if (pageIdx === 0) {
      cmds.push('0.922 0.961 1.000 rg 36 742 523 64 re f');
      cmds.push('0.118 0.227 0.373 RG 1.2 w 36 742 523 64 re S');
      drawText(48, 782, 16, 'F2', 'Catatanku ID - Laporan Keuangan', 60);
      drawText(
        48,
        762,
        10,
        'F1',
        `Periode: ${periodLabel}  |  Dicetak: ${new Date().toISOString().slice(0, 10)}  |  ${transactions.length} Transaksi`,
        90,
        '0.28 0.36 0.48',
      );

      cmds.push('0.941 0.976 1.000 rg 36 680 168 50 re f');
      cmds.push('0.722 0.878 0.965 RG 1 w 36 680 168 50 re S');
      drawText(46, 712, 9, 'F1', 'Total Pemasukan', 30, '0.012 0.412 0.631');
      drawText(46, 693, 12, 'F2', formatRupiahAscii(totalIncome), 24);

      cmds.push('1.000 0.941 0.965 rg 213 680 168 50 re f');
      cmds.push('1.000 0.718 0.835 RG 1 w 213 680 168 50 re S');
      drawText(223, 712, 9, 'F1', 'Total Pengeluaran', 30, '0.745 0.094 0.365');
      drawText(223, 693, 12, 'F2', formatRupiahAscii(totalExpense), 24);

      cmds.push('1.000 0.976 0.902 rg 390 680 169 50 re f');
      cmds.push('0.95 0.80 0.45 RG 1 w 390 680 169 50 re S');
      drawText(400, 712, 9, 'F1', 'Selisih Bersih', 30, '0.45 0.32 0.05');
      drawText(400, 693, 12, 'F2', formatRupiahAscii(netBalance), 24);
    } else {
      drawText(36, 796, 11, 'F2', `Catatanku ID - Lanjutan Laporan (${periodLabel})`, 80);
    }

    const headerY = pageIdx === 0 ? 648 : 766;
    cmds.push(`0.118 0.227 0.373 rg 36 ${headerY - 6} 523 20 re f`);
    drawText(42, headerY, 8.5, 'F2', 'Tanggal', 12, '1 1 1');
    drawText(104, headerY, 8.5, 'F2', 'Tipe', 12, '1 1 1');
    drawText(156, headerY, 8.5, 'F2', 'Judul Catatan', 26, '1 1 1');
    drawText(306, headerY, 8.5, 'F2', 'Kategori', 16, '1 1 1');
    drawText(392, headerY, 8.5, 'F2', 'Dompet', 14, '1 1 1');
    drawText(470, headerY, 8.5, 'F2', 'Nominal', 18, '1 1 1');

    if (rows.length === 0) {
      drawText(42, headerY - 26, 10, 'F1', 'Belum ada transaksi pada periode ini.', 70, '0.4 0.45 0.52');
    } else {
      let rowY = headerY - 22;
      rows.forEach((tx, idx) => {
        if (idx % 2 === 1) {
          cmds.push(`0.968 0.985 1.000 rg 36 ${rowY - 5} 523 17 re f`);
        }
        const typeLabel =
          tx.type === 'income' ? 'Masuk' : tx.type === 'transfer' ? 'Transfer' : 'Keluar';
        const typeColor =
          tx.type === 'income'
            ? '0.016 0.471 0.341'
            : tx.type === 'transfer'
              ? '0.012 0.412 0.631'
              : '0.745 0.094 0.365';
        const walletName = walletMap.get(tx.walletId) || tx.walletId;
        const amountStr =
          tx.type === 'income'
            ? `+${formatRupiahAscii(tx.amount)}`
            : tx.type === 'expense'
              ? `-${formatRupiahAscii(tx.amount)}`
              : formatRupiahAscii(tx.amount);

        drawText(42, rowY, 8.2, 'F1', (tx.date || '').slice(0, 10), 12);
        drawText(104, rowY, 8.2, 'F2', typeLabel, 10, typeColor);
        drawText(156, rowY, 8.2, 'F1', tx.title, 26);
        drawText(306, rowY, 8.2, 'F1', tx.category, 14);
        drawText(392, rowY, 8.2, 'F1', walletName, 13);
        drawText(470, rowY, 8.2, 'F2', amountStr, 16, typeColor);
        rowY -= 19;
      });
    }

    drawText(
      36,
      26,
      8.5,
      'F1',
      `Catatanku ID  |  Halaman ${pageIdx + 1} dari ${pageChunks.length}`,
      60,
      '0.45 0.52 0.60',
    );
    return cmds.join('\n');
  });

  const pageCount = pageStreams.length;
  const pageObjNums = pageStreams.map((_, i) => 5 + i);
  const contentObjNums = pageStreams.map((_, i) => 5 + pageCount + i);

  const objects: string[] = [];
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageCount} >>\nendobj\n`,
  );
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n');

  for (let i = 0; i < pageCount; i++) {
    const pageNum = pageObjNums[i];
    const contentNum = contentObjNums[i];
    objects.push(
      `${pageNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNum} 0 R >>\nendobj\n`,
    );
  }

  for (let i = 0; i < pageCount; i++) {
    const contentNum = contentObjNums[i];
    const streamBody = pageStreams[i];
    objects.push(
      `${contentNum} 0 obj\n<< /Length ${streamBody.length} >>\nstream\n${streamBody}\nendstream\nendobj\n`,
    );
  }

  let pdfStr = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdfStr.length);
    pdfStr += obj;
  }

  const xrefOffset = pdfStr.length;
  pdfStr += `xref\n0 ${objects.length + 1}\n`;
  pdfStr += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdfStr += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdfStr += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  const bytes = new Uint8Array(pdfStr.length);
  for (let i = 0; i < pdfStr.length; i++) {
    bytes[i] = pdfStr.charCodeAt(i) & 0xff;
  }
  return bytes;
}

function splitDelimitedLine(line: string, delimiter: ',' | ';'): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function normalizeImportedDate(raw: string): string {
  const clean = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(clean)) return clean.slice(0, 10);
  const dmy = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return new Date().toISOString().slice(0, 10);
}

function parseAmountCell(raw: string): number {
  const negative = /-/.test(raw);
  const digits = raw.replace(/[^0-9]/g, '');
  const val = parseInt(digits, 10);
  if (!Number.isFinite(val) || val <= 0) return 0;
  return negative && val === 0 ? 0 : val;
}

export function parseCsvTransactions(
  csvText: string,
  wallets: Wallet[],
  fallbackWalletId: string,
): { transactions: Transaction[]; skippedRows: number } {
  const cleanText = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleanText) return { transactions: [], skippedRows: 0 };
  const rawLines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (rawLines.length === 0) return { transactions: [], skippedRows: 0 };

  const firstLine = rawLines[0];
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const delimiter: ',' | ';' = semiCount > commaCount ? ';' : ',';

  const firstCells = splitDelimitedLine(firstLine, delimiter).map((c) => c.toLowerCase());
  const looksLikeHeader =
    firstCells.some((c) => c.includes('tanggal') || c.includes('date')) &&
    firstCells.some((c) => c.includes('nominal') || c.includes('amount') || c.includes('judul'));

  let idxDate = 0;
  let idxTitle = 1;
  let idxType = 2;
  let idxCat = 3;
  let idxWallet = 4;
  let idxAmount = 5;

  if (looksLikeHeader) {
    const findCol = (keys: string[], fallbackIdx: number) => {
      const found = firstCells.findIndex((h) => keys.some((k) => h.includes(k)));
      return found >= 0 ? found : fallbackIdx;
    };
    idxDate = findCol(['tanggal', 'date'], 0);
    idxTitle = findCol(['judul', 'title', 'deskripsi', 'catatan'], 1);
    idxType = findCol(['tipe', 'jenis', 'type'], 2);
    idxCat = findCol(['kategori', 'category'], 3);
    idxWallet = findCol(['dompet', 'wallet', 'akun'], 4);
    idxAmount = findCol(['nominal', 'amount', 'jumlah', 'rp'], 5);
  }

  const startRow = looksLikeHeader ? 1 : 0;
  const transactions: Transaction[] = [];
  let skippedRows = 0;
  const stamp = Date.now();

  for (let i = startRow; i < rawLines.length; i++) {
    const cells = splitDelimitedLine(rawLines[i], delimiter);
    const amount = parseAmountCell(cells[idxAmount] || '');
    if (amount <= 0) {
      skippedRows++;
      continue;
    }

    const rawType = (cells[idxType] || '').toLowerCase();
    let type: Transaction['type'] =
      rawType.includes('masuk') || rawType.includes('income')
        ? 'income'
        : rawType.includes('transfer')
          ? 'transfer'
          : 'expense';

    const rawWalletCell = (cells[idxWallet] || '').trim();
    const arrowParts = rawWalletCell.split(/\s*->\s*/);
    const findWallet = (token: string) => {
      const key = token.toLowerCase().trim();
      return wallets.find((w) => w.id.toLowerCase() === key || w.name.toLowerCase() === key);
    };

    const matchedWallet = findWallet(arrowParts[0] || '');
    const matchedTargetWallet = arrowParts.length > 1 ? findWallet(arrowParts[1] || '') : undefined;

    if (type === 'transfer' && (!matchedTargetWallet || matchedTargetWallet.id === (matchedWallet?.id || fallbackWalletId))) {
      // Cegah saldo terpotong satu sisi jika file CSV tidak menyertakan dompet tujuan yang valid
      type = 'expense';
    }

    const category = (cells[idxCat] || '').trim() || 'Lainnya';
    const title = (cells[idxTitle] || '').trim() || category;

    transactions.push({
      id: `t-csv-${stamp}-${i}`,
      title,
      amount,
      type,
      category,
      walletId: matchedWallet?.id || fallbackWalletId || wallets[0]?.id || 'tunai',
      ...(type === 'transfer' && matchedTargetWallet ? { toWalletId: matchedTargetWallet.id } : {}),
      date: normalizeImportedDate(cells[idxDate] || ''),
      note: 'Diimpor dari CSV',
    });
  }

  return { transactions, skippedRows };
}
