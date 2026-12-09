import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PushNotifications } from '@capacitor/push-notifications';
import { getToken, onMessage } from 'firebase/messaging';
import { getFirebaseMessaging } from './firebase';

const DAILY_CHANNEL_ID = 'catatanku_daily';
const PUSH_CHANNEL_ID = 'catatanku_push';

function isNativeCapacitor(): boolean {
  return (
    Capacitor.isNativePlatform() ||
    Capacitor.getPlatform() === 'android' ||
    Capacitor.getPlatform() === 'ios'
  );
}

async function ensureAndroidChannels() {
  if (!isNativeCapacitor()) return;
  try {
    await LocalNotifications.createChannel({
      id: DAILY_CHANNEL_ID,
      name: 'Pengingat Harian Catatanku',
      description: 'Notifikasi pengingat harian mencatat keuangan',
      importance: 4,
      sound: 'default',
      vibration: true,
    });
  } catch {
    // Ignore on platforms/versions without channel support
  }
  try {
    await PushNotifications.createChannel({
      id: PUSH_CHANNEL_ID,
      name: 'Notifikasi Catatanku ID',
      description: 'Notifikasi push dan pengumuman dari Catatanku ID',
      importance: 4,
      sound: 'default',
      vibration: true,
    });
  } catch {
    // Ignore on platforms/versions without channel support
  }
}

export async function scheduleDailyLocalNotifications(userName: string, morningTime = '07:00') {
  if (!isNativeCapacitor()) return false;
  try {
    await ensureAndroidChannels();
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
          title: 'Catatanku ID — Pengingat Harian',
          body: `Halo ${name}, yuk catat pemasukan dan pengeluaranmu hari ini!`,
          channelId: DAILY_CHANNEL_ID,
          sound: 'default',
          schedule: { on: { hour: morningHour, minute: morningMin }, repeats: true },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}

export async function sendTestNotification(title: string, body: string): Promise<boolean> {
  if (isNativeCapacitor()) {
    try {
      await ensureAndroidChannels();
      const perm = await LocalNotifications.requestPermissions();
      if (perm.display !== 'granted') return false;
      await LocalNotifications.schedule({
        notifications: [
          {
            id: Math.floor((Date.now() % 900000) + 1000),
            title,
            body,
            channelId: DAILY_CHANNEL_ID,
            sound: 'default',
            schedule: { at: new Date(Date.now() + 500) },
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }

  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, {
      body,
      icon: '/app-icon.svg',
      tag: `morning-summary-${new Date().toISOString().slice(0, 10)}`,
    });
    return true;
  }
  return false;
}

function registerNativePushToken(): Promise<string | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (token: string | null) => {
      if (settled) return;
      settled = true;
      resolve(token);
    };

    const timer = setTimeout(() => finish(null), 8000);

    PushNotifications.addListener('registration', (token) => {
      clearTimeout(timer);
      finish(token.value || null);
    }).catch(() => {});

    PushNotifications.addListener('registrationError', () => {
      clearTimeout(timer);
      finish(null);
    }).catch(() => {});

    PushNotifications.register().catch(() => {
      clearTimeout(timer);
      finish(null);
    });
  });
}

export async function requestNotificationPermission(): Promise<{
  granted: boolean;
  token: string | null;
  error?: string;
}> {
  if (isNativeCapacitor()) {
    await ensureAndroidChannels();
    const pushPerm = await PushNotifications.requestPermissions().catch(() => ({
      receive: 'denied' as const,
    }));
    const localPerm =
      pushPerm.receive === 'granted'
        ? { display: 'granted' as const }
        : await LocalNotifications.requestPermissions().catch(() => ({
            display: 'denied' as const,
          }));

    const granted = pushPerm.receive === 'granted' || localPerm.display === 'granted';
    if (!granted) {
      return {
        granted: false,
        token: null,
        error: 'Izin notifikasi belum diaktifkan. Aktifkan izin Notifikasi di Pengaturan Aplikasi Android.',
      };
    }

    const token = pushPerm.receive === 'granted' ? await registerNativePushToken() : null;
    return { granted: true, token };
  }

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
  if (isNativeCapacitor()) {
    const handle = await PushNotifications.addListener('pushNotificationReceived', (notification) => {
      const title = notification.title || 'Catatanku ID';
      const body = notification.body || 'Pengingat harian mencatat keuangan!';
      onPayload(title, body);
    });
    return () => {
      handle.remove().catch(() => {});
    };
  }

  const messaging = await getFirebaseMessaging();
  if (!messaging) return () => {};
  return onMessage(messaging, (payload) => {
    const title = payload.notification?.title || 'Catatanku ID';
    const body = payload.notification?.body || 'Pengingat harian mencatat keuangan!';
    onPayload(title, body);
  });
}
