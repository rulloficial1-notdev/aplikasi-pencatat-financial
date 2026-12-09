import { getToken, onMessage } from 'firebase/messaging';
import { getFirebaseMessaging } from './firebase';

export async function requestNotificationPermission(): Promise<{
  granted: boolean;
  token: string | null;
  error?: string;
}> {
  if (!('Notification' in window)) {
    return { granted: false, token: null, error: 'Browser ini tidak mendukung notifikasi.' };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { granted: false, token: null, error: 'Izin notifikasi belum diaktifkan di browser.' };
  }

  try {
    const messaging = await getFirebaseMessaging();
    if (!messaging) {
      return { granted: true, token: null };
    }
    const token = await getToken(messaging).catch(() => null);
    return { granted: true, token };
  } catch {
    return { granted: true, token: null };
  }
}

export async function listenForegroundMessages(onPayload: (title: string, body: string) => void) {
  const messaging = await getFirebaseMessaging();
  if (!messaging) return () => {};
  return onMessage(messaging, (payload) => {
    const title = payload.notification?.title || 'Catatanku ID';
    const body = payload.notification?.body || 'Pengingat harian mencatat keuangan!';
    onPayload(title, body);
  });
}
