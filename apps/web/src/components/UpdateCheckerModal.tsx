import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  RefreshCw,
} from 'lucide-react';
import {
  CURRENT_APP_VERSION_CODE,
  CURRENT_APP_VERSION_NAME,
  checkForAppUpdate,
  installDownloadedApk,
  startBackgroundApkDownload,
  type AppVersionInfo,
  type DownloadProgressState,
  type ReleaseUpdateInfo,
} from '../lib/appUpdater';
import { isNativeCapacitor } from '../lib/notifications';
import { CatAvatarSvg } from './PastelIllustrations';

export const APP_VERSION = CURRENT_APP_VERSION_NAME;

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function UpdateCheckerModal() {
  const [installed, setInstalled] = useState<AppVersionInfo>({
    versionName: CURRENT_APP_VERSION_NAME,
    versionCode: CURRENT_APP_VERSION_CODE,
  });
  const [latest, setLatest] = useState<ReleaseUpdateInfo | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [downloadState, setDownloadState] = useState<DownloadProgressState>({
    status: 'idle',
    percent: 0,
    downloadedBytes: 0,
    totalBytes: 0,
  });
  const [installHint, setInstallHint] = useState<string | null>(null);

  const lastCheckAtRef = useRef<number>(0);
  const checkingRef = useRef<boolean>(false);

  const runVersionCheck = useCallback(async (force = false) => {
    // Popup update APK wajib hanya untuk aplikasi Android native (bukan browser web)
    if (!isNativeCapacitor()) return;

    const now = Date.now();
    if (checkingRef.current) return;
    if (!force && now - lastCheckAtRef.current < 180_000) return;

    checkingRef.current = true;
    lastCheckAtRef.current = now;
    try {
      const res = await checkForAppUpdate({ ignoreSkipped: true });
      setInstalled(res.installed);
      if (res.updateAvailable && res.latest) {
        setLatest(res.latest);
        setModalOpen(true);
      }
    } catch {
      // Safe offline fallback
    } finally {
      checkingRef.current = false;
    }
  }, []);

  useEffect(() => {
    void runVersionCheck(true);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runVersionCheck(false);
      }
    };
    const handleResume = () => {
      void runVersionCheck(false);
    };

    const handleManualTrigger = () => {
      void runVersionCheck(true).then(async () => {
        const res = await checkForAppUpdate({ ignoreSkipped: true }).catch(() => null);
        if (res && !res.updateAvailable) {
          window.dispatchEvent(
            new CustomEvent('catatanku-update-checked', {
              detail: {
                upToDate: true,
                versionName: res.installed.versionName,
              },
            }),
          );
        }
      });
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleResume);
    document.addEventListener('resume', handleResume);
    window.addEventListener('catatanku-check-update', handleManualTrigger);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleResume);
      document.removeEventListener('resume', handleResume);
      window.removeEventListener('catatanku-check-update', handleManualTrigger);
    };
  }, [runVersionCheck]);

  const handleStartBackgroundDownload = async () => {
    if (!latest || downloadState.status === 'downloading') return;
    setInstallHint(null);
    setDownloadState({
      status: 'downloading',
      percent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      displayPath: `Download/${latest.fileName}`,
    });

    await startBackgroundApkDownload(latest, (next) => {
      setDownloadState(next);
    });
  };

  const handleInstallNow = async () => {
    try {
      const res = await installDownloadedApk(downloadState.localPath);
      if (res.needsInstallPermission) {
        setInstallHint(
          'Aktifkan izin "Pasang aplikasi yang tidak dikenal" untuk Catatanku ID, lalu ketuk Pasang APK lagi.',
        );
      }
    } catch (err: unknown) {
      setInstallHint(
        err instanceof Error
          ? err.message
          : 'Buka folder Download di HP Anda untuk memasang file APK secara manual.',
      );
    }
  };

  if (!modalOpen || !latest) return null;

  const isDownloading = downloadState.status === 'downloading';
  const isCompleted = downloadState.status === 'completed';
  const isError = downloadState.status === 'error' || downloadState.status === 'cancelled';

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#1E3A5F]/55 backdrop-blur-[2px] px-4">
      <div className="relative w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-3xl border-2 border-[#1E3A5F] bg-white p-5 shadow-[0_6px_0_#1E3A5F]">
        {/* Header (tanpa tombol tutup karena pembaruan wajib) */}
        <div className="flex items-start gap-2.5">
          <div className="w-12 h-12 rounded-2xl border-2 border-[#1E3A5F] bg-[#B8E0F6] p-1 flex items-center justify-center shrink-0">
            <CatAvatarSvg mood="happy" />
          </div>
          <div>
            <span className="inline-block px-2 py-0.5 rounded-full bg-[#FFB7D5] border border-[#1E3A5F] text-[10px] font-extrabold text-[#1E3A5F]">
              Pembaruan Wajib
            </span>
            <h3 className="text-base font-extrabold text-[#1E3A5F] mt-0.5">
              Catatanku ID v{latest.versionName}
            </h3>
            <p className="text-[11px] font-medium text-[#1E3A5F]/75 mt-0.5">
              Perbarui aplikasi untuk melanjutkan pencatatan dengan lancar.
            </p>
          </div>
        </div>

        {/* Version Comparison */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl border-2 border-[#1E3A5F] bg-[#EBF5FF] p-2.5 text-center">
            <p className="text-[10px] font-bold text-[#1E3A5F]/75">Versi Saat Ini</p>
            <p className="text-sm font-extrabold text-[#1E3A5F] mt-0.5">
              v{installed.versionName}
            </p>
            <p className="text-[10px] font-semibold text-[#1E3A5F]/70">
              Build {installed.versionCode}
            </p>
          </div>
          <div className="rounded-2xl border-2 border-[#1E3A5F] bg-[#FFF0F6] p-2.5 text-center">
            <p className="text-[10px] font-bold text-[#1E3A5F]/75">Versi Terbaru</p>
            <p className="text-sm font-extrabold text-[#1E3A5F] mt-0.5">
              v{latest.versionName}
            </p>
            <p className="text-[10px] font-semibold text-[#1E3A5F]/70">
              Build {latest.versionCode}
            </p>
          </div>
        </div>

        {/* Changelog */}
        <div className="mt-3.5 rounded-2xl border-2 border-[#1E3A5F] bg-[#FFF9E6] p-3 space-y-1.5">
          <p className="text-[11px] font-extrabold text-[#1E3A5F]">Catatan Perubahan</p>
          <ul className="space-y-1 max-h-28 overflow-y-auto pr-1">
            {latest.changelog.map((line, idx) => (
              <li
                key={idx}
                className="flex items-start gap-1.5 text-[11px] leading-relaxed text-[#1E3A5F]/85"
              >
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#1E3A5F] shrink-0" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Download Progress */}
        {isDownloading && (
          <div className="mt-3.5 rounded-2xl border-2 border-[#1E3A5F] bg-[#EBF5FF] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-extrabold text-[#1E3A5F]">
              <span className="inline-flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Mengunduh Pembaruan...
              </span>
              <span className="tabular-nums">{downloadState.percent}%</span>
            </div>
            <div className="w-full h-3 rounded-full bg-white border-2 border-[#1E3A5F] overflow-hidden">
              <div
                className="h-full bg-[#FFB7D5] transition-all duration-200"
                style={{ width: `${downloadState.percent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] font-semibold text-[#1E3A5F]/75">
              <span>
                {formatBytes(downloadState.downloadedBytes)}
                {downloadState.totalBytes > 0 ? ` / ${formatBytes(downloadState.totalBytes)}` : ''}
              </span>
              <span>Cek progres di notifikasi HP</span>
            </div>
          </div>
        )}

        {/* Completed State */}
        {isCompleted && (
          <div className="mt-3.5 rounded-2xl border-2 border-[#1E3A5F] bg-[#EBF5FF] p-3 space-y-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#1E3A5F]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Unduhan Selesai — Siap Dipasang</span>
            </div>
            <p className="text-[11px] text-[#1E3A5F]/80">
              File tersimpan di <span className="font-bold">{downloadState.displayPath || `Download/${latest.fileName}`}</span>.
            </p>
            {installHint && (
              <p className="text-[10px] font-bold text-[#1E3A5F] bg-[#FFF9E6] p-2 rounded-xl border border-[#1E3A5F]">
                {installHint}
              </p>
            )}
            <button
              type="button"
              onClick={handleInstallNow}
              className="w-full py-2.5 rounded-2xl border-2 border-[#1E3A5F] bg-[#FFB7D5] text-xs font-extrabold text-[#1E3A5F] shadow-[0_3px_0_#1E3A5F] active:translate-y-0.5 active:shadow-none"
            >
              Pasang APK Sekarang
            </button>
          </div>
        )}

        {/* Error / Cancelled State */}
        {isError && downloadState.error && (
          <div className="mt-3.5 rounded-2xl border-2 border-[#1E3A5F] bg-[#FFF0F6] p-3 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-[#1E3A5F] shrink-0 mt-0.5" />
            <p className="text-[11px] font-bold text-[#1E3A5F]">{downloadState.error}</p>
          </div>
        )}

        {/* Primary Action Button (wajib update — tanpa tombol Nanti/Lewati) */}
        {!isDownloading && !isCompleted && (
          <div className="mt-4">
            <button
              type="button"
              onClick={handleStartBackgroundDownload}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[#1E3A5F] bg-[#FFB7D5] px-4 py-3 text-xs font-extrabold text-[#1E3A5F] shadow-[0_3px_0_#1E3A5F] active:translate-y-0.5 active:shadow-none transition-all"
            >
              <Download className="w-4 h-4" />
              <span>{isError ? 'Coba Unduh Lagi' : 'Update Sekarang'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
