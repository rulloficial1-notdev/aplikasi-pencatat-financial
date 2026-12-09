import { registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { isNativeCapacitor } from './notifications';
import type { Transaction, Wallet } from '../types/finance';

export type ExportFormat = 'csv' | 'xlsx';

export interface ExportFileResult {
  ok: boolean;
  fileName: string;
  displayPath?: string;
  error?: string;
}

interface CatatankuExportPluginInterface {
  saveToDownloads(options: {
    fileName: string;
    mimeType: string;
    base64Data: string;
  }): Promise<{ saved: boolean; uri: string; displayPath: string }>;
}

const CatatankuExport = registerPlugin<CatatankuExportPluginInterface>('CatatankuExport');

function buildTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

function escapeCsvCell(value: string | number): string {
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

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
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

function buildCsvBytes(transactions: Transaction[], wallets: Wallet[]): Uint8Array {
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));
  const header = ['Tanggal', 'Judul', 'Tipe', 'Kategori', 'Dompet', 'Nominal (Rp)'].join(',');
  const rows = transactions.map((t) => {
    const typeLabel =
      t.type === 'income' ? 'Pemasukan' : t.type === 'transfer' ? 'Transfer' : 'Pengeluaran';
    const walletName = walletMap.get(t.walletId) || t.walletId;
    return [
      escapeCsvCell(t.date),
      escapeCsvCell(t.title),
      escapeCsvCell(typeLabel),
      escapeCsvCell(t.category),
      escapeCsvCell(walletName),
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

function buildXlsxBytes(transactions: Transaction[], wallets: Wallet[]): Uint8Array {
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

export async function exportTransactionsFile(
  transactions: Transaction[],
  wallets: Wallet[],
  format: ExportFormat,
): Promise<ExportFileResult> {
  const stamp = buildTimestamp();
  const fileName = `catatanku-export-${stamp}.${format}`;
  const mimeType =
    format === 'xlsx'
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'text/csv;charset=utf-8';
  const bytes =
    format === 'xlsx'
      ? buildXlsxBytes(transactions, wallets)
      : buildCsvBytes(transactions, wallets);

  if (isNativeCapacitor()) {
    try {
      const perm = await Filesystem.requestPermissions().catch(() => ({
        publicStorage: 'denied' as const,
      }));
      if (perm.publicStorage !== 'granted') {
        return {
          ok: false,
          fileName,
          error:
            'Izin penyimpanan ditolak. Aktifkan izin Penyimpanan di Pengaturan Aplikasi Android lalu coba lagi.',
        };
      }

      const base64Data = uint8ToBase64(bytes);

      // 1. Primary path: Native MediaStore.Downloads / public Download folder
      try {
        const nativeRes = await CatatankuExport.saveToDownloads({
          fileName,
          mimeType,
          base64Data,
        });
        if (nativeRes?.saved) {
          return {
            ok: true,
            fileName,
            displayPath: nativeRes.displayPath || `Download/${fileName}`,
          };
        }
      } catch {
        // Fallback to @capacitor/filesystem below
      }

      // 2. Fallback: @capacitor/filesystem ExternalStorage/Download
      try {
        await Filesystem.writeFile({
          path: `Download/${fileName}`,
          data: base64Data,
          directory: Directory.ExternalStorage,
          recursive: true,
        });
        return {
          ok: true,
          fileName,
          displayPath: `Download/${fileName}`,
        };
      } catch {
        // 3. Final fallback: @capacitor/filesystem Documents/CatatankuID
        await Filesystem.writeFile({
          path: `CatatankuID/${fileName}`,
          data: base64Data,
          directory: Directory.Documents,
          recursive: true,
        });
        return {
          ok: true,
          fileName,
          displayPath: `Documents/CatatankuID/${fileName}`,
        };
      }
    } catch (err: unknown) {
      return {
        ok: false,
        fileName,
        error:
          err instanceof Error
            ? `Gagal mengekspor file: ${err.message}`
            : 'Gagal mengekspor file ke penyimpanan perangkat.',
      };
    }
  }

  // Standard Web Browser fallback
  try {
    const copy = new Uint8Array(bytes.length);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return {
      ok: true,
      fileName,
      displayPath: fileName,
    };
  } catch {
    return {
      ok: false,
      fileName,
      error: 'Gagal mengunduh file laporan di browser.',
    };
  }
}
