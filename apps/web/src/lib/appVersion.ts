/**
 * Satu sumber kebenaran versi aplikasi.
 *
 * Saat merilis APK baru, ubah DUA tempat dan pastikan angkanya sama:
 *   1. berkas ini (APP_VERSION_NAME + APP_VERSION_CODE)
 *   2. apps/web/android/app/build.gradle (versionName + versionCode)
 * Lalu buat tag rilis: git tag v<APP_VERSION_NAME> && git push origin v<tag>
 *
 * Workflow APK memakai nama tag sebagai versi rilis, dan aset APK-nya selalu
 * dinamai `catatanku-id-v<versi>.apk` — jadi tautan cadangan di bawah otomatis
 * ikut versi terbaru.
 */
export const APP_VERSION_NAME = '2.0.14';
export const APP_VERSION_CODE = 16;

const RELEASES_BASE_URL =
  'https://github.com/rulloficial1-notdev/aplikasi-pencatat-financial/releases';

export const APP_APK_FILE_NAME = `catatanku-id-v${APP_VERSION_NAME}.apk`;
export const APP_APK_FALLBACK_URL = `${RELEASES_BASE_URL}/download/v${APP_VERSION_NAME}/${APP_APK_FILE_NAME}`;
