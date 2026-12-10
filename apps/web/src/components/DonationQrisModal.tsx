import { useState } from 'react';
import { Coffee, Download, Heart, X } from 'lucide-react';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { doc, increment, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { CatatankuExport } from '../lib/catatankuExportPlugin';
import { isNativeCapacitor } from '../lib/notifications';
import { CatAvatarSvg } from './PastelIllustrations';
import type { SystemControlConfig } from '../lib/systemControl';

interface DonationQrisModalProps {
  config: SystemControlConfig;
  milestoneMode?: boolean;
  onClose: () => void;
  onDownloaded?: (msg: string) => void;
}

export function DonationQrisModal({
  config,
  milestoneMode = false,
  onClose,
  onDownloaded,
}: DonationQrisModalProps) {
  const [downloading, setDownloading] = useState(false);

  async function handleDownloadQris() {
    if (!config.donationQrisImage || downloading) return;
    setDownloading(true);
    const todayIso = new Date().toISOString().slice(0, 10);
    setDoc(
      doc(db, 'system_stats', 'downloads'),
      {
        qrisDownloads: increment(1),
        [`dailyQris.${todayIso}`]: increment(1),
        lastQrisDownloadAt: Date.now(),
      },
      { merge: true },
    ).catch(() => {});

    try {
      const dataUrl = config.donationQrisImage;
      const mimeMatch = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
      const mimeType = mimeMatch?.[1] || 'image/jpeg';
      const base64Data = mimeMatch?.[2] || '';
      const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
      const fileName = `qris-catatanku-id.${ext}`;

      if (isNativeCapacitor() && base64Data) {
        await Filesystem.requestPermissions().catch(() => ({ publicStorage: 'granted' as const }));
        try {
          const nativeRes = await CatatankuExport.saveToDownloads({
            fileName,
            mimeType,
            base64Data,
          });
          if (nativeRes?.saved) {
            onDownloaded?.(
              `QRIS tersimpan di ${nativeRes.displayPath || `Download/${fileName}`}! Buka GoPay/DANA/m-banking untuk scan dari galeri.`,
            );
            return;
          }
        } catch {
          // Fallback ke @capacitor/filesystem
        }

        try {
          await Filesystem.writeFile({
            path: `Download/${fileName}`,
            data: base64Data,
            directory: Directory.ExternalStorage,
            recursive: true,
          });
          onDownloaded?.(
            `QRIS tersimpan di Download/${fileName}! Buka GoPay/DANA/m-banking untuk scan dari galeri.`,
          );
          return;
        } catch {
          await Filesystem.writeFile({
            path: `CatatankuID/${fileName}`,
            data: base64Data,
            directory: Directory.Documents,
            recursive: true,
          });
          onDownloaded?.(
            `QRIS tersimpan di Documents/CatatankuID/${fileName}! Scan lewat galeri GoPay/DANA/m-banking.`,
          );
          return;
        }
      }

      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onDownloaded?.('Gambar QRIS tersimpan! Buka GoPay/DANA/m-banking untuk scan dari galeri.');
    } catch {
      onDownloaded?.('Gagal menyimpan otomatis. Kamu bisa screenshot langsung gambar QRIS di atas ya!');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative bg-white w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-3xl p-5 border-2 border-[#1E3A5F] shadow-2xl text-center space-y-3.5 animate-[fadeInUp_0.25s_ease-out]"
      >
        {/* Top Close */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup popup dukungan"
          className="absolute top-3.5 right-3.5 w-7 h-7 rounded-full bg-[#F4FAFF] hover:bg-sky-100 border border-[#B8E0F6] text-[#1E3A5F] flex items-center justify-center transition"
        >
          <X className="w-3.5 h-3.5" />
        </button>

        {/* Cute Cat + Iced Matcha Header */}
        <div className="flex items-end justify-center gap-2 pt-1">
          <div className="w-12 h-12 rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-0.5 overflow-hidden">
            <CatAvatarSvg mood="happy" />
          </div>
          <svg className="w-10 h-12" viewBox="0 0 48 56" aria-hidden="true">
            <path d="M28 4l-4 14" stroke="#1E3A5F" strokeWidth="2.8" strokeLinecap="round" />
            <path
              d="M12 18h24l-3 32a4 4 0 01-4 3.5H19a4 4 0 01-4-3.5L12 18z"
              fill="#FFFFFF"
              stroke="#1E3A5F"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <path
              d="M13.5 30h21l-1.8 19a3 3 0 01-3 2.5H18.3a3 3 0 01-3-2.5L13.5 30z"
              fill="#86EFAC"
            />
            <rect x="17" y="21" width="6" height="6" rx="1.5" fill="#E0F2FE" stroke="#1E3A5F" strokeWidth="1.5" />
            <rect x="25" y="22" width="6" height="6" rx="1.5" fill="#E0F2FE" stroke="#1E3A5F" strokeWidth="1.5" />
            <ellipse cx="24" cy="18" rx="13" ry="3" fill="#FFF9E6" stroke="#1E3A5F" strokeWidth="2.2" />
          </svg>
        </div>

        <div className="space-y-1">
          {milestoneMode && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF9E6] border border-amber-200 text-[10px] font-extrabold text-amber-900">
              <Heart className="w-3 h-3 text-pink-500" />
              Yeay! Kamu sudah rajin mencatat 10x!
            </span>
          )}
          <h4 className="font-extrabold text-[#1E3A5F] text-base">{config.donationTitle}</h4>
          <p className="text-xs text-slate-600 leading-relaxed">{config.donationMessage}</p>
        </div>

        {/* QRIS Image Frame */}
        <div className="p-3 rounded-2xl bg-[#F4FAFF] border-2 border-[#B8E0F6] space-y-2">
          <div className="bg-white rounded-2xl p-2 border border-sky-100 inline-block mx-auto max-w-[230px]">
            <img
              src={config.donationQrisImage}
              alt={`QRIS ${config.donationAccountName}`}
              className="w-full h-auto max-h-56 object-contain rounded-xl"
            />
          </div>
          <div className="flex items-center justify-center gap-1.5 text-[11px] font-extrabold text-[#1E3A5F]">
            <Coffee className="w-3.5 h-3.5 text-pink-500" />
            <span>QRIS: {config.donationAccountName}</span>
          </div>
          <p className="text-[10px] text-slate-500">
            Scan langsung atau klik Unduh QRIS lalu upload dari galeri di GoPay, DANA, ShopeePay, atau m-banking.
          </p>
        </div>

        {/* Friendly Inspiration Chips */}
        <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold">
          <div className="py-1.5 px-2 rounded-xl bg-[#EBF5FF] border border-[#B8E0F6] text-[#0369A1]">
            Rp 5rb • Es Teh
          </div>
          <div className="py-1.5 px-2 rounded-xl bg-[#FFF0F6] border border-[#FFB7D5] text-[#9D174D]">
            Rp 15rb • Matcha
          </div>
          <div className="py-1.5 px-2 rounded-xl bg-[#FFF9E6] border border-amber-200 text-amber-900">
            Rp 25rb • + Kue
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2 pt-0.5">
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadQris()}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-2xl bg-pink-300 hover:bg-pink-400 active:scale-[0.99] text-white font-bold text-xs border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] transition disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {downloading ? 'Menyimpan QRIS...' : 'Unduh Gambar QRIS'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 rounded-2xl bg-sky-50 hover:bg-sky-100 text-[#0369A1] font-bold text-[11px] transition"
          >
            Doakan Saja Dulu
          </button>
        </div>
      </div>
    </div>
  );
}
