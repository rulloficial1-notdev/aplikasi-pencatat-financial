import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  RefreshCw,
  SkipForward,
  X,
} from 'lucide-react';
import {
  CURRENT_APP_VERSION_CODE,
  CURRENT_APP_VERSION_NAME,
  cancelBackgroundApkDownload,
  checkForAppUpdate,
  installDownloadedApk,
  skipUpdateVersionCode,
  startBackgroundApkDownload,
  type AppVersionInfo,
  type DownloadProgressState,
  type ReleaseUpdateInfo,
} from '../lib/appUpdater';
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
  const [minimized, setMinimized] = useState(false);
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
    const now = Date.now();
    if (checkingRef.current) return;
    if (!force && now - lastCheckAtRef.current < 180_000) return;

    checkingRef.current = true;
    lastCheckAtRef.current = now;
    try {
      const res = await checkForAppUpdate();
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

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleResume);
    document.addEventListener('resume', handleResume);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleResume);
      document.removeEventListener('resume', handleResume);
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

  const handleCancelDownload = async () => {
    await cancelBackgroundApkDownload();
    setDownloadState({
      status: 'cancelled',
      percent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      error: 'Unduhan dibatalkan.',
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

  const handleSkipVersion = () => {
    if (latest) {
      skipUpdateVersionCode(latest.versionCode);
    }
    setModalOpen(false);
    setMinimized(false);
  };

  const handleLater = () => {
    if (downloadState.status === 'downloading') {
      setMinimized(true);
      setModalOpen(false);
    } else {
      setModalOpen(false);
    }
  };

  // Compact floating pill when downloading or finished in background
  if (!modalOpen && latest && (minimized || downloadState.status === 'downloading' || downloadState.status === 'completed')) {
    const isDone = downloadState.status === 'completed';
    return (
      <div className="fixed bottom-20 left-3 right-3 z-50 flex justify-center pointer-events-none">
        <button
          type="button"
          onClick={() => {
            setMinimized(false);
            setModalOpen(true);
          }}
          className="pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-2xl border-2 border-[#1E3A5F] bg-[#FFF9E6] text-[#1E3A5F] shadow-[0_4px_0_#1E3A5F] max-w-sm w-full"
        >
          <div className="w-8 h-8 rounded-xl bg-[#B8E0F6] border-2 border-[#1E3A5F] flex items-center justify-center shrink-0">
            {isDone ? <CheckCircle2 className="w-4 h-4" /> : <Download className="w-4 h-4" />}
          </div>
          <div className="min-w-0 flex-1 text-left">
            <p className="text-xs font-extrabold truncate">
              {isDone
                ? 'Unduhan Selesai — Ketuk untuk Memasang'
                : `Mengunduh Catatanku ID v${latest.versionName} (${downloadState.percent}%)`}
            </p>
            <div className="w-full h-1.5 rounded-full bg-white border border-[#1E3A5F] mt-1 overflow-hidden">
              <div
                className="h-full bg-[#FFB7D5] transition-all"
                style={{ width: `${isDone ? 100 : downloadState.percent}%` }}
              />
            </div>
          </div>
        </button>
      </div>
    );
  }

  if (!modalOpen || !latest) return null;

  const isDownloading = downloadState.status === 'downloading';
  const isCompleted = downloadState.status === 'completed';
  const isError = downloadState.status === 'error' || downloadState.status === 'cancelled';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E3A5F]/45 px-4">
      <div className="relative w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-3xl border-2 border-[#1E3A5F] bg-white p-5 shadow-[0_6px_0_#1E3A5F]">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-12 h-12 rounded-2xl border-2 border-[#1E3A5F] bg-[#B8E0F6] p-1 flex items-center justify-center shrink-0">
              <CatAvatarSvg mood="happy" />
            </div>
            <div>
              <span className="inline-block px-2 py-0.5 rounded-full bg-[#FFB7D5] border border-[#1E3A5F] text-[10px] font-extrabold text-[#1E3A5F]">
                Pembaruan Tersedia
              </span>
              <h3 className="text-base font-extrabold text-[#1E3A5F] mt-0.5">
                Catatanku ID v{latest.versionName}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLater}
            aria-label="Tutup popup update"
            className="p-1.5 rounded-xl bg-[#FFF9E6] border-2 border-[#1E3A5F] text-[#1E3A5F]"
          >
            <X className="w-4 h-4" />
          </button>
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
                Mengunduh di Latar Belakang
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
              <span>{downloadState.displayPath || `Download/${latest.fileName}`}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={handleLater}
                className="py-2 rounded-xl bg-white border-2 border-[#1E3A5F] text-[11px] font-extrabold text-[#1E3A5F]"
              >
                Sembunyikan
              </button>
              <button
                type="button"
                onClick={handleCancelDownload}
                className="py-2 rounded-xl bg-[#FFB7D5] border-2 border-[#1E3A5F] text-[11px] font-extrabold text-[#1E3A5F]"
              >
                Batalkan
              </button>
            </div>
          </div>
        )}

        {/* Completed State */}
        {isCompleted && (
          <div className="mt-3.5 rounded-2xl border-2 border-[#1E3A5F] bg-[#EBF5FF] p-3 space-y-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#1E3A5F]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Unduhan Selesai — Ketuk untuk Memasang</span>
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

        {/* Primary Action Buttons */}
        {!isDownloading && (
          <div className="mt-4 space-y-2">
            {!isCompleted && (
              <button
                type="button"
                onClick={handleStartBackgroundDownload}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[#1E3A5F] bg-[#FFB7D5] px-4 py-2.5 text-xs font-extrabold text-[#1E3A5F] shadow-[0_3px_0_#1E3A5F] active:translate-y-0.5 active:shadow-none transition-all"
              >
                <Download className="w-4 h-4" />
                <span>Unduh di Latar Belakang</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleLater}
                className="rounded-2xl border-2 border-[#1E3A5F] bg-white px-3 py-2 text-xs font-bold text-[#1E3A5F]"
              >
                Nanti
              </button>
              <button
                type="button"
                onClick={handleSkipVersion}
                className="inline-flex items-center justify-center gap-1 rounded-2xl border-2 border-[#1E3A5F] bg-[#EBF5FF] px-3 py-2 text-xs font-bold text-[#1E3A5F]"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Lewati Versi Ini</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
