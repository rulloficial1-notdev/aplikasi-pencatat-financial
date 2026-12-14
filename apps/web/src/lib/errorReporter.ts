import { addDoc, collection, deleteDoc, doc, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db } from './firebase';
import { isNativeCapacitor } from './notifications';
import { APP_VERSION_NAME } from './appVersion';

export interface AppErrorLogEntry {
  id: string;
  source: 'web_error' | 'react_boundary' | 'unhandled_rejection' | 'android_crash';
  message: string;
  stack?: string;
  route?: string;
  platform: string;
  appVersion: string;
  userId?: string | null;
  createdAt: number;
}

const APP_VERSION = APP_VERSION_NAME;
const reportedKeys = new Set<string>();
let globalListenersAttached = false;

export async function reportAppError(input: {
  source: AppErrorLogEntry['source'];
  message: string;
  stack?: string;
  userId?: string | null;
}): Promise<void> {
  const cleanMessage = (input.message || 'Unknown error').replace(/\s+/g, ' ').trim().slice(0, 400);
  if (!cleanMessage) return;

  const dedupKey = `${input.source}:${cleanMessage.slice(0, 120)}`;
  if (reportedKeys.has(dedupKey)) return;
  reportedKeys.add(dedupKey);
  if (reportedKeys.size > 25) return;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  try {
    await addDoc(collection(db, 'app_error_logs'), {
      source: input.source,
      message: cleanMessage,
      ...(input.stack ? { stack: input.stack.slice(0, 800) } : {}),
      route: typeof window !== 'undefined' ? window.location.pathname.slice(0, 100) : '/',
      platform: isNativeCapacitor() ? 'android-capacitor' : 'web',
      appVersion: APP_VERSION,
      ...(input.userId ? { userId: input.userId.slice(0, 80) } : {}),
      createdAt: Date.now(),
    });
  } catch {
    // Jangan sampai pelapor error memicu error baru
  }
}

export function installGlobalErrorReporters(getUserId: () => string | null): () => void {
  if (globalListenersAttached || typeof window === 'undefined') return () => {};
  globalListenersAttached = true;

  const onError = (event: ErrorEvent) => {
    void reportAppError({
      source: 'web_error',
      message: event.message || 'Script error',
      stack: event.error instanceof Error ? event.error.stack : undefined,
      userId: getUserId(),
    });
  };

  const onRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    const msg =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : 'Unhandled promise rejection';
    void reportAppError({
      source: 'unhandled_rejection',
      message: msg,
      stack: reason instanceof Error ? reason.stack : undefined,
      userId: getUserId(),
    });
  };

  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
    globalListenersAttached = false;
  };
}

export async function fetchAppErrorLogs(maxCount = 50): Promise<AppErrorLogEntry[]> {
  try {
    const q = query(collection(db, 'app_error_logs'), orderBy('createdAt', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        source:
          data.source === 'react_boundary' ||
          data.source === 'unhandled_rejection' ||
          data.source === 'android_crash'
            ? data.source
            : 'web_error',
        message: typeof data.message === 'string' ? data.message : '-',
        ...(typeof data.stack === 'string' ? { stack: data.stack } : {}),
        ...(typeof data.route === 'string' ? { route: data.route } : {}),
        platform: typeof data.platform === 'string' ? data.platform : 'web',
        appVersion: typeof data.appVersion === 'string' ? data.appVersion : '-',
        ...(typeof data.userId === 'string' ? { userId: data.userId } : {}),
        createdAt: typeof data.createdAt === 'number' ? data.createdAt : 0,
      };
    });
  } catch {
    return [];
  }
}

export async function deleteAppErrorLog(logId: string): Promise<void> {
  await deleteDoc(doc(db, 'app_error_logs', logId));
}
