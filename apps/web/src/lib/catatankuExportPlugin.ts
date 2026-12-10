import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface CatatankuExportSaveResult {
  saved: boolean;
  uri: string;
  displayPath: string;
}

export interface CatatankuExportAppVersion {
  versionName: string;
  versionCode: number;
}

export interface CatatankuExportDownloadProgress {
  status: 'idle' | 'downloading' | 'completed' | 'cancelled' | 'error';
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  displayPath?: string;
  localPath?: string;
  error?: string;
}

export interface CatatankuExportPlugin {
  saveToDownloads(options: {
    fileName: string;
    mimeType: string;
    base64Data: string;
  }): Promise<CatatankuExportSaveResult>;

  getAppVersion(): Promise<CatatankuExportAppVersion>;

  downloadAndInstallApk(options: {
    url: string;
    fileName: string;
    versionName: string;
  }): Promise<{ started: boolean; fileName: string }>;

  cancelApkDownload(): Promise<{ cancelling: boolean }>;

  installLastApk(options?: { localPath?: string }): Promise<{
    launched: boolean;
    needsInstallPermission: boolean;
  }>;

  addListener(
    eventName: 'updateDownloadProgress',
    listenerFunc: (event: CatatankuExportDownloadProgress) => void,
  ): Promise<PluginListenerHandle>;
}

export const CatatankuExport = registerPlugin<CatatankuExportPlugin>('CatatankuExport');
