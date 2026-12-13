import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Coffee, Download, Smartphone } from 'lucide-react';
import { doc, increment, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { CatatankuAppIcon } from './CatatankuAppIcon';
import { ConfirmActionModal } from './ConfirmActionModal';
import { DonationQrisModal } from './DonationQrisModal';
import { SuccessPopup } from './KawaiiPopups';
import {
  loadSystemControlLocal,
  subscribeSystemControl,
  type SystemControlConfig,
} from '../lib/systemControl';

const RELEASES_LIST_API =
  'https://api.github.com/repos/rulloficial1-notdev/aplikasi-pencatat-financial/releases?per_page=10';
const FALLBACK_VERSION = '2.0.13';
const FALLBACK_APK_NAME = 'catatanku-id-v2.0.13.apk';
const FALLBACK_APK_URL =
  'https://github.com/rulloficial1-notdev/aplikasi-pencatat-financial/releases/download/v2.0.13/catatanku-id-v2.0.13.apk';

function parseSemverScore(raw: string): number {
  const match = raw.match(/v?(\d+)\.(\d+)\.(\d+)/i);
  if (!match) return 0;
  return parseInt(match[1], 10) * 10000 + parseInt(match[2], 10) * 100 + parseInt(match[3], 10);
}

export function DownloadPage() {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [donationOpen, setDonationOpen] = useState(false);
  const [sysControl, setSysControl] = useState<SystemControlConfig>(() => loadSystemControlLocal());
  const [notif, setNotif] = useState<string | null>(null);
  const [latestInfo, setLatestInfo] = useState({
    version: FALLBACK_VERSION,
    fileName: FALLBACK_APK_NAME,
    downloadUrl: FALLBACK_APK_URL,
  });

  useEffect(() => {
    return subscribeSystemControl((cfg) => setSysControl(cfg));
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(RELEASES_LIST_API, { headers: { Accept: 'application/vnd.github+json' } })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          list: Array<{
            draft?: boolean;
            tag_name?: string;
            name?: string;
            assets?: Array<{ name?: string; browser_download_url?: string }>;
          }> | null,
        ) => {
          if (cancelled || !Array.isArray(list)) return;
          const ranked = list
            .filter((r) => !r.draft)
            .map((r) => {
              const assets = Array.isArray(r.assets) ? r.assets : [];
              const preferredApk =
                assets.find(
                  (a) =>
                    typeof a.name === 'string' &&
                    a.name.toLowerCase().includes('catatanku-id-v') &&
                    a.name.toLowerCase().endsWith('.apk') &&
                    a.browser_download_url,
                ) ||
                assets.find(
                  (a) =>
                    typeof a.name === 'string' &&
                    a.name.toLowerCase().endsWith('.apk') &&
                    a.browser_download_url,
                );
              const verText = r.tag_name || r.name || preferredApk?.name || '';
              const score = parseSemverScore(verText);
              const verMatch = verText.match(/v?(\d+\.\d+\.\d+)/i);
              return {
                score,
                version: verMatch ? verMatch[1] : FALLBACK_VERSION,
                fileName: preferredApk?.name || FALLBACK_APK_NAME,
                downloadUrl: preferredApk?.browser_download_url || '',
              };
            })
            .filter((item) => item.score > 0 && item.downloadUrl)
            .sort((a, b) => b.score - a.score);

          if (ranked.length > 0 && ranked[0].score >= parseSemverScore(FALLBACK_VERSION)) {
            setLatestInfo({
              version: ranked[0].version,
              fileName: ranked[0].fileName,
              downloadUrl: ranked[0].downloadUrl,
            });
          }
        },
      )
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#eef7fc] text-[#1E3A5F] py-8 px-4">
      <div className="max-w-2xl mx-auto space-y-6 animate-[fadeInUp_0.35s_ease-out]">
        <a
          href="/"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-[#B8E0F6] text-xs font-bold text-[#1E3A5F] hover:bg-[#EBF5FF] transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Kembali ke Aplikasi
        </a>

        {/* Hero Card */}
        <div className="relative bg-white rounded-3xl p-6 sm:p-8 border-2 border-[#1E3A5F] shadow-xl text-center overflow-hidden">
          <svg className="absolute -top-2 -left-3 w-24 opacity-70 pointer-events-none" viewBox="0 0 140 80" aria-hidden="true">
            <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#E0F2FE" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />
          </svg>
          <svg className="absolute -top-2 -right-3 w-24 opacity-70 pointer-events-none" viewBox="0 0 140 80" aria-hidden="true">
            <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#FCE7F3" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />
          </svg>

          <div className="flex justify-center mb-3 relative z-10">
            <CatatankuAppIcon className="w-20 h-20" title="Logo Catatan ID" />
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Download <span className="text-pink-500">Catatan ID</span>
          </h1>
          <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full bg-[#EBF5FF] border border-[#B8E0F6] text-[11px] font-bold text-[#0369A1]">
            v{latestInfo.version} • Android & Web
          </span>
          <p className="text-xs sm:text-sm text-slate-500 mt-2 max-w-md mx-auto leading-relaxed">
            Aplikasi pencatat keuangan pribadi bertema pastel lucu untuk HP Android & Desktop. Catat pengeluaran & pemasukanmu kurang dari 10 detik!
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-6">
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="w-full py-3.5 px-4 rounded-2xl bg-pink-300 hover:bg-pink-400 active:scale-[0.99] text-white font-bold text-xs sm:text-sm transition border-b-4 border-pink-400 inline-flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              Unduh APK Android
            </button>
            <a
              href="/"
              onClick={() => {
                const todayIso = new Date().toISOString().slice(0, 10);
                setDoc(
                  doc(db, 'system_stats', 'downloads'),
                  {
                    webClicks: increment(1),
                    [`dailyWeb.${todayIso}`]: increment(1),
                    lastWebClickAt: Date.now(),
                  },
                  { merge: true },
                ).catch(() => {});
              }}
              className="w-full py-3.5 px-4 rounded-2xl bg-[#EBF5FF] hover:bg-sky-200 text-[#1E3A5F] font-bold text-xs sm:text-sm transition border-2 border-[#B8E0F6] inline-flex items-center justify-center gap-2"
            >
              <Smartphone className="w-4 h-4" />
              Buka Versi Web / PWA
            </a>
          </div>
        </div>

        {/* Highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { title: 'Catat < 10 Detik', desc: 'Pintasan layar utama Android, foto struk, transaksi rutin & filter cepat.', bg: 'bg-[#EBF5FF] border-[#B8E0F6]' },
            { title: 'Pengingat & Tema', desc: 'Alarm utang H-1/Hari-H, suara ding, PWA offline & Mode Gelap.', bg: 'bg-[#FFF0F6] border-[#FFB7D5]' },
            { title: 'Aman & Lengkap', desc: 'PIN + Biometrik Sidik Jari, ekspor/impor CSV, PDF, & sinkron anti-konflik.', bg: 'bg-[#FFF9E6] border-amber-200' },
          ].map((item) => (
            <div key={item.title} className={`p-4 rounded-3xl border-2 ${item.bg} space-y-1`}>
              <div className="flex items-center gap-1.5 font-extrabold text-xs">
                <CheckCircle2 className="w-4 h-4 text-[#0369A1]" />
                <span>{item.title}</span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>

        {/* Kartu Dukungan QRIS (tampil otomatis jika diaktifkan & QRIS diupload dari Admin) */}
        {sysControl.donationEnabled && sysControl.donationQrisImage && (
          <div className="bg-white rounded-3xl p-5 border-2 border-[#FFB7D5] shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-center sm:text-left">
              <span className="w-11 h-11 rounded-2xl bg-[#FFF0F6] border border-[#FFB7D5] flex items-center justify-center shrink-0">
                <Coffee className="w-5 h-5 text-[#DB2777]" />
              </span>
              <div>
                <h2 className="font-extrabold text-sm text-[#1E3A5F]">
                  {sysControl.donationTitle}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  100% gratis tanpa iklan — dukung server Catatanku ID tetap aktif via QRIS seikhlasnya!
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDonationOpen(true)}
              className="px-4 py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] whitespace-nowrap shrink-0 transition"
            >
              Traktir via QRIS
            </button>
          </div>
        )}
      </div>

      {donationOpen && sysControl.donationEnabled && sysControl.donationQrisImage && (
        <DonationQrisModal
          config={sysControl}
          onClose={() => setDonationOpen(false)}
          onDownloaded={(msg) => setNotif(msg)}
        />
      )}

      {confirmOpen && (
        <ConfirmActionModal
          title="Unduh APK Catatan ID?"
          description="File APK Android siap dipasang di HP Android kamu (aktifkan izin sumber tidak dikenal jika diminta)."
          confirmLabel="Setujui"
          onConfirm={() => {
            setConfirmOpen(false);
            const todayIso = new Date().toISOString().slice(0, 10);
            const verKey = latestInfo.version.replace(/\./g, '_');
            setDoc(
              doc(db, 'system_stats', 'downloads'),
              {
                totalClicks: increment(1),
                [`byVersion.${verKey}`]: increment(1),
                [`daily.${todayIso}`]: increment(1),
                lastVersion: latestInfo.version,
                lastFileName: latestInfo.fileName,
                lastDownloadAt: Date.now(),
              },
              { merge: true },
            ).catch(() => {});
            const a = document.createElement('a');
            a.href = latestInfo.downloadUrl;
            a.download = latestInfo.fileName;
            a.click();
            setNotif(`Mengunduh ${latestInfo.fileName}...`);
          }}
          onCancel={() => setConfirmOpen(false)}
        />
      )}

      {notif && <SuccessPopup message={notif} onClose={() => setNotif(null)} />}
    </div>
  );
}
