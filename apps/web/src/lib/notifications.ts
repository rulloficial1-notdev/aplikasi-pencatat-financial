import { getToken, onMessage } from 'firebase/messaging';
import { LocalNotifications } from '@capacitor/local-notifications';
import { getFirebaseMessaging } from './firebase';

export async function scheduleDailyLocalNotifications(userName: string, morningTime = '07:00') {
  try {
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return false;

    const [hourStr, minStr] = morningTime.split(':');
    const morningHour = parseInt(hourStr || '7', 10);
    const morningMin = parseInt(minStr || '0', 10);
    const name = userName.trim() || 'Kak';

    await LocalNotifications.cancel({ notifications: [{ id: 101 }, { id: 102 }] }).catch(() => {});
    await LocalNotifications.schedule({
      notifications: [
        {
          id: 101,
          title: 'Catatanku ID — Ringkasan Pagi',
          body: `Halo ${name}, yuk cek sisa saldo dan pengeluaranmu pagi ini!`,
          schedule: { on: { hour: morningHour, minute: morningMin }, repeats: true },
        },
        {
          id: 102,
          title: 'Catatanku ID — Pengingat Harian',
          body: `Udah mencatat hari ini, ${name}? Yuk catat pengeluaran atau pemasukanmu biar rapi.`,
          schedule: { on: { hour: 20, minute: 0 }, repeats: true },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}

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
