import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';

export const APP_VERSION = '1.0.0';
const LATEST_RELEASE_API =
  'https://api.github.com/repos/rulloficial1-notdev/aplikasi-pencatat-financial/releases/latest';
const LATEST_APK_URL =
  'https://github.com/rulloficial1-notdev/aplikasi-pencatat-financial/releases/latest/download/catatan-id.apk';

function isNewerVersion(latestTag: string, currentVersion: string): boolean {
  const cleanLatest = latestTag.replace(/^v/i, '').split('-')[0];
  const cleanCurrent = currentVersion.replace(/^v/i, '').split('-')[0];
  const a = cleanLatest.split('.').map((n) => parseInt(n, 10) || 0);
  const b = cleanCurrent.split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const numA = a[i] ?? 0;
    const numB = b[i] ?? 0;
    if (numA > numB) return true;
    if (numA < numB) return false;
  }
  return false;
}

export function UpdateCheckerModal() {
  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let cancelled = false;
    fetch(LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data || typeof data.tag_name !== 'string') return;
        if (isNewerVersion(data.tag_name, APP_VERSION)) {
          setLatestVersion(data.tag_name);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  if (!latestVersion || dismissed) return null;

  const handleUpdate = () => {
    window.open(LATEST_APK_URL, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E3A5F]/40 px-4 backdrop-blur-[2px]">
      <div className="w-full max-w-sm rounded-3xl border-[2.5px] border-[#1E3A5F] bg-[#FFF9E6] p-6 shadow-[0_6px_0_#1E3A5F]">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border-[2.5px] border-[#1E3A5F] bg-[#B8E0F6]">
          <svg
            viewBox="0 0 24 24"
            className="h-7 w-7 text-[#1E3A5F]"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 3v12" />
            <path d="m7 11 5 5 5-5" />
            <path d="M5 20h14" />
          </svg>
        </div>

        <h3 className="text-center text-lg font-extrabold text-[#1E3A5F]">
          Update Tersedia!
        </h3>
        <p className="mt-2 text-center text-sm font-medium leading-relaxed text-[#1E3A5F]/80">
          Versi baru Catatanku ID ({latestVersion}) sudah rilis. Yuk perbarui aplikasi supaya fitur dan notifikasi makin lancar!
        </p>

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="flex-1 rounded-2xl border-[2.5px] border-[#1E3A5F] bg-white px-4 py-2.5 text-sm font-bold text-[#1E3A5F] active:scale-95 transition-transform"
          >
            Nanti Saja
          </button>
          <button
            type="button"
            onClick={handleUpdate}
            className="flex-1 rounded-2xl border-[2.5px] border-[#1E3A5F] bg-[#FFB7D5] px-4 py-2.5 text-sm font-extrabold text-[#1E3A5F] shadow-[0_3px_0_#1E3A5F] active:translate-y-0.5 active:shadow-none transition-all"
          >
            Update Sekarang
          </button>
        </div>
      </div>
    </div>
  );
}
