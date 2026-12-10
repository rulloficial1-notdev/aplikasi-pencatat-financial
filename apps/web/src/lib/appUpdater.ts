import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  CHANNEL_CUSTOM_AUDIO,
  CHANNEL_TTS_SILENT,
  NOTIFICATION_ICON_COLOR,
  NOTIFICATION_SMALL_ICON,
  isNativeCapacitor,
} from './notifications';

export const CURRENT_APP_VERSION_NAME = '2.0.1';
export const CURRENT_APP_VERSION_CODE = 3;
export const UPDATE_PROGRESS_NOTIF_ID = 950;

const SKIPPED_VERSION_STORAGE_KEY = 'catatku_skipped_update_version_code_v1';
const RELEASES_LIST_API =
  'https://api.github.com/repos/rulloficial1-notdev/aplikasi-pencatat-financial/releases?per_page=10';
const DEFAULT_APK_FALLBACK_URL =
  'https://github.com/rulloficial1-notdev/aplikasi-pencatat-financial/releases/download/v2.0.1/catatanku-id-v2.0.1.apk';

export interface AppVersionInfo {
  versionName: string;
  versionCode: number;
}

export interface ReleaseUpdateInfo {
  versionName: string;
  versionCode: number;
  tagName: string;
  apkUrl: string;
  fileName: string;
  changelog: string[];
  publishedAt?: string;
}

export interface DownloadProgressState {
  status: 'idle' | 'downloading' | 'completed' | 'cancelled' | 'error';
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  displayPath?: string;
  localPath?: string;
  error?: string;
}

interface CatatankuExportUpdaterInterface {
  getAppVersion(): Promise<AppVersionInfo>;
  downloadAndInstallApk(options: {
    url: string;
    fileName: string;
    versionName: string;
  }): Promise<{ started: boolean; fileName: string }>;
  cancelApkDownload(): Promise<{ cancelling: boolean }>;
  installLastApk(options?: {
    localPath?: string;
  }): Promise<{ launched: boolean; needsInstallPermission: boolean }>;
  addListener(
    eventName: 'updateDownloadProgress',
    listenerFunc: (event: DownloadProgressState) => void,
  ): Promise<PluginListenerHandle>;
}

const CatatankuExport = registerPlugin<CatatankuExportUpdaterInterface>('CatatankuExport');

function extractSemver(raw: string): string | null {
  const match = raw.match(/v?(\d+\.\d+\.\d+)/i);
  return match ? match[1] : null;
}

export function compareSemver(latest: string, current: string): number {
  const cleanA = (extractSemver(latest) || '0.0.0').split('.').map((n) => parseInt(n, 10) || 0);
  const cleanB = (extractSemver(current) || '0.0.0').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(cleanA.length, cleanB.length);
  for (let i = 0; i < len; i++) {
    const a = cleanA[i] ?? 0;
    const b = cleanB[i] ?? 0;
    if (a > b) return 1;
    if (a < b) return -1;
  }
  return 0;
}

function parseVersionCodeFromText(text: string): number | null {
  const match = text.match(/versionCode\s*[:=]\s*(\d+)/i);
  if (!match) return null;
  const parsed = parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function deriveVersionCode(versionName: string, explicitCode?: number | null): number {
  if (explicitCode && explicitCode > 0) return explicitCode;
  const parts = (extractSemver(versionName) || '0.0.0').split('.').map((n) => parseInt(n, 10) || 0);
  const semverWeight = (parts[0] ?? 0) * 10000 + (parts[1] ?? 0) * 100 + (parts[2] ?? 0);
  return semverWeight > 0 ? semverWeight : CURRENT_APP_VERSION_CODE;
}

function sanitizeChangelogLines(body: string | undefined): string[] {
  if (!body || !body.trim()) {
    return [
      'Perbaikan stabilitas pencatatan keuangan & sinkronisasi data.',
      'Pembaruan sistem notifikasi, suara, dan ekspor laporan CSV/Excel.',
      'Peningkatan performa aplikasi Catatanku ID.',
    ];
  }
  const lines = body
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^\s*[-*#>]+\s*/, '')
        .replace(/\[versionCode\s*[:=]\s*\d+\]/gi, '')
        .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
        .trim(),
    )
    .filter((line) => line.length >= 3);

  return lines.length > 0
    ? lines.slice(0, 8)
    : ['Pembaruan fitur dan perbaikan bug terbaru Catatanku ID.'];
}

export async function getInstalledAppVersion(): Promise<AppVersionInfo> {
  if (isNativeCapacitor()) {
    try {
      const info = await CatatankuExport.getAppVersion();
      if (info && typeof info.versionName === 'string' && typeof info.versionCode === 'number') {
        return info;
      }
    } catch {
      // Fallback to bundled constants
    }
  }
  return {
    versionName: CURRENT_APP_VERSION_NAME,
    versionCode: CURRENT_APP_VERSION_CODE,
  };
}

export function getSkippedVersionCode(): number | null {
  try {
    const raw = localStorage.getItem(SKIPPED_VERSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function skipUpdateVersionCode(versionCode: number): void {
  try {
    localStorage.setItem(SKIPPED_VERSION_STORAGE_KEY, String(versionCode));
  } catch {
    // Ignore storage error
  }
}

export function hasNewerRelease(installed: AppVersionInfo, latest: ReleaseUpdateInfo): boolean {
  const semverDiff = compareSemver(latest.versionName, installed.versionName);
  if (semverDiff > 0) return true;
  if (semverDiff < 0) return false;
  return latest.versionCode > installed.versionCode;
}

async function fetchReleaseFromApi(): Promise<ReleaseUpdateInfo | null> {
  const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
  if (!apiBase) return null;
  try {
    const res = await fetch(`${apiBase}/api/app/version`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      versionName?: string;
      versionCode?: number;
      tagName?: string;
      apkUrl?: string;
      changelog?: string[] | string;
      publishedAt?: string;
    };
    if (!data?.versionName || !data?.apkUrl) return null;
    const cleanVersion = extractSemver(data.versionName) || data.versionName;
    const versionCode = deriveVersionCode(cleanVersion, data.versionCode);
    const changelog = Array.isArray(data.changelog)
      ? data.changelog
      : sanitizeChangelogLines(typeof data.changelog === 'string' ? data.changelog : undefined);
    return {
      versionName: cleanVersion,
      versionCode,
      tagName: data.tagName || `v${cleanVersion}`,
      apkUrl: data.apkUrl,
      fileName: `catatanku-id-v${cleanVersion}.apk`,
      changelog,
      publishedAt: data.publishedAt,
    };
  } catch {
    return null;
  }
}

async function fetchReleaseFromGithub(): Promise<ReleaseUpdateInfo | null> {
  try {
    const res = await fetch(RELEASES_LIST_API, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return null;
    const releases = (await res.json()) as Array<{
      draft?: boolean;
      prerelease?: boolean;
      tag_name?: string;
      name?: string;
      body?: string;
      published_at?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    }>;

    if (!Array.isArray(releases)) return null;

    let best: ReleaseUpdateInfo | null = null;
    for (const data of releases) {
      if (data.draft || data.prerelease) continue;
      const assets = Array.isArray(data.assets) ? data.assets : [];
      const apkAsset =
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

      const detectedVersion =
        extractSemver(data.tag_name || '') ||
        extractSemver(data.name || '') ||
        extractSemver(apkAsset?.name || '');

      if (!detectedVersion) continue;

      const explicitCode = parseVersionCodeFromText(data.body || '');
      const versionCode = deriveVersionCode(detectedVersion, explicitCode);
      const apkUrl = apkAsset?.browser_download_url || DEFAULT_APK_FALLBACK_URL;

      const candidate: ReleaseUpdateInfo = {
        versionName: detectedVersion,
        versionCode,
        tagName: data.tag_name || `v${detectedVersion}`,
        apkUrl,
        fileName: `catatanku-id-v${detectedVersion}.apk`,
        changelog: sanitizeChangelogLines(data.body),
        publishedAt: data.published_at,
      };

      if (
        !best ||
        compareSemver(candidate.versionName, best.versionName) > 0 ||
        (compareSemver(candidate.versionName, best.versionName) === 0 &&
          candidate.versionCode > best.versionCode)
      ) {
        best = candidate;
      }
    }

    return best;
  } catch {
    return null;
  }
}

export async function checkForAppUpdate(options?: {
  ignoreSkipped?: boolean;
}): Promise<{
  installed: AppVersionInfo;
  latest: ReleaseUpdateInfo | null;
  updateAvailable: boolean;
}> {
  const installed = await getInstalledAppVersion();
  const latest = (await fetchReleaseFromApi()) || (await fetchReleaseFromGithub());
  if (!latest) {
    return { installed, latest: null, updateAvailable: false };
  }

  const isNewer = hasNewerRelease(installed, latest);
  if (!isNewer) {
    return { installed, latest, updateAvailable: false };
  }

  if (!options?.ignoreSkipped) {
    const skippedCode = getSkippedVersionCode();
    if (skippedCode !== null && skippedCode === latest.versionCode) {
      return { installed, latest, updateAvailable: false };
    }
  }

  return { installed, latest, updateAvailable: true };
}

let activeProgressHandle: PluginListenerHandle | null = null;
let jsAbortController: AbortController | null = null;

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function updateSingleLocalProgressNotif(
  title: string,
  body: string,
  completed = false,
): Promise<void> {
  if (!isNativeCapacitor()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: UPDATE_PROGRESS_NOTIF_ID }] }).catch(
      () => {},
    );
    await LocalNotifications.schedule({
      notifications: [
        {
          id: UPDATE_PROGRESS_NOTIF_ID,
          title,
          body,
          largeBody: body,
          summaryText: 'Pembaruan Catatanku ID',
          smallIcon: NOTIFICATION_SMALL_ICON,
          iconColor: NOTIFICATION_ICON_COLOR,
          channelId: completed ? CHANNEL_CUSTOM_AUDIO : CHANNEL_TTS_SILENT,
          ongoing: !completed,
          autoCancel: completed,
          schedule: { at: new Date(Date.now() + 100) },
        },
      ],
    });
  } catch {
    // Ignore notification scheduling errors
  }
}

export async function startBackgroundApkDownload(
  release: ReleaseUpdateInfo,
  onProgress: (state: DownloadProgressState) => void,
): Promise<void> {
  if (!isNativeCapacitor()) {
    window.open(release.apkUrl, '_blank', 'noopener,noreferrer');
    onProgress({
      status: 'completed',
      percent: 100,
      downloadedBytes: 0,
      totalBytes: 0,
      displayPath: release.fileName,
    });
    return;
  }

  // Request notification & storage permissions cleanly before downloading
  await LocalNotifications.requestPermissions().catch(() => {});
  const storagePerm = await Filesystem.requestPermissions().catch(() => ({
    publicStorage: 'granted' as const,
  }));
  if (storagePerm.publicStorage === 'denied') {
    onProgress({
      status: 'error',
      percent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      error:
        'Izin penyimpanan ditolak. Aktifkan izin Penyimpanan di Pengaturan Aplikasi Android lalu coba lagi.',
    });
    return;
  }

  // Primary path: Native background downloader with live notification progress bar & auto-installer
  try {
    if (activeProgressHandle) {
      await activeProgressHandle.remove().catch(() => {});
      activeProgressHandle = null;
    }
    activeProgressHandle = await CatatankuExport.addListener('updateDownloadProgress', (event) => {
      onProgress(event);
      if (event.status === 'completed' || event.status === 'cancelled' || event.status === 'error') {
        activeProgressHandle?.remove().catch(() => {});
        activeProgressHandle = null;
      }
    });

    await CatatankuExport.downloadAndInstallApk({
      url: release.apkUrl,
      fileName: release.fileName,
      versionName: release.versionName,
    });
    return;
  } catch {
    activeProgressHandle?.remove().catch(() => {});
    activeProgressHandle = null;
  }

  // Fallback path: JS stream download + single LocalNotifications ID + @capacitor/filesystem
  jsAbortController = new AbortController();
  try {
    onProgress({
      status: 'downloading',
      percent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      displayPath: `Download/${release.fileName}`,
    });
    await updateSingleLocalProgressNotif(
      `Mengunduh Catatanku ID v${release.versionName}`,
      'Progres unduhan: 0%',
      false,
    );

    const res = await fetch(release.apkUrl, { signal: jsAbortController.signal });
    if (!res.ok) {
      throw new Error(`Server mengembalikan HTTP ${res.status}`);
    }
    const totalBytes = Number(res.headers.get('content-length') || 0);
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let downloadedBytes = 0;
    let lastPct = 0;

    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          downloadedBytes += value.length;
          const pct = totalBytes > 0 ? Math.min(99, Math.round((downloadedBytes / totalBytes) * 100)) : 50;
          if (pct - lastPct >= 10) {
            lastPct = pct;
            onProgress({
              status: 'downloading',
              percent: pct,
              downloadedBytes,
              totalBytes,
              displayPath: `Download/${release.fileName}`,
            });
            await updateSingleLocalProgressNotif(
              `Mengunduh Catatanku ID v${release.versionName}`,
              `Progres unduhan: ${pct}%`,
              false,
            );
          }
        }
      }
    }

    const merged = new Uint8Array(downloadedBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }

    const base64Data = uint8ToBase64(merged);
    await Filesystem.writeFile({
      path: `Download/${release.fileName}`,
      data: base64Data,
      directory: Directory.ExternalStorage,
      recursive: true,
    });

    await updateSingleLocalProgressNotif(
      'Unduhan Selesai — Ketuk untuk Memasang',
      `${release.fileName} tersimpan di Download/`,
      true,
    );

    onProgress({
      status: 'completed',
      percent: 100,
      downloadedBytes,
      totalBytes: totalBytes || downloadedBytes,
      displayPath: `Download/${release.fileName}`,
    });
  } catch (err: unknown) {
    const isCancelled = err instanceof DOMException && err.name === 'AbortError';
    if (isCancelled) {
      await LocalNotifications.cancel({ notifications: [{ id: UPDATE_PROGRESS_NOTIF_ID }] }).catch(
        () => {},
      );
      onProgress({
        status: 'cancelled',
        percent: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        error: 'Unduhan pembaruan dibatalkan.',
      });
    } else {
      const msg = err instanceof Error ? err.message : 'Gagal mengunduh pembaruan APK.';
      await updateSingleLocalProgressNotif('Unduhan Pembaruan Gagal', msg, true);
      onProgress({
        status: 'error',
        percent: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        error: msg,
      });
    }
  } finally {
    jsAbortController = null;
  }
}

export async function cancelBackgroundApkDownload(): Promise<void> {
  if (jsAbortController) {
    jsAbortController.abort();
    jsAbortController = null;
  }
  if (isNativeCapacitor()) {
    await CatatankuExport.cancelApkDownload().catch(() => {});
  }
}

export async function installDownloadedApk(
  localPath?: string,
): Promise<{ launched: boolean; needsInstallPermission: boolean }> {
  if (!isNativeCapacitor()) {
    return { launched: false, needsInstallPermission: false };
  }
  return CatatankuExport.installLastApk(localPath ? { localPath } : {});
}
