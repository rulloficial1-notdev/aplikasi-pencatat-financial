import { Directory, Filesystem } from '@capacitor/filesystem';
import { isNativeCapacitor } from './notifications';
import type { Transaction, Wallet } from '../types/finance';
import { CatatankuExport } from './catatankuExportPlugin';
import {
  buildCsvBytes,
  buildPdfBytes,
  buildXlsxBytes,
  type ExportFormat,
} from './exportBuilders';

export type { ExportFormat };
export { buildCsvBytes, buildPdfBytes, buildXlsxBytes };

export interface ExportFileResult {
  ok: boolean;
  fileName: string;
  displayPath?: string;
  error?: string;
}

function buildTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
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

export async function exportTransactionsFile(
  transactions: Transaction[],
  wallets: Wallet[],
  format: ExportFormat,
  options?: { periodLabel?: string },
): Promise<ExportFileResult> {
  const stamp = buildTimestamp();
  const fileName = `catatanku-export-${stamp}.${format}`;
  const mimeType =
    format === 'xlsx'
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : format === 'pdf'
        ? 'application/pdf'
        : 'text/csv;charset=utf-8';
  const bytes =
    format === 'xlsx'
      ? buildXlsxBytes(transactions, wallets)
      : format === 'pdf'
        ? buildPdfBytes(transactions, wallets, options)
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
