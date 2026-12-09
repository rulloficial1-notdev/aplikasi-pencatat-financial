import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { LocalNotifications } from '@capacitor/local-notifications';
import './index.css';
import { App } from './App';

if (Capacitor.isNativePlatform()) {
  PushNotifications.createChannel({
    id: 'catatanku_default',
    name: 'Notifikasi Catatanku ID',
    description: 'Pengingat harian & ringkasan keuangan Catatanku ID',
    importance: 4,
    visibility: 1,
    sound: 'default',
    vibration: true,
  }).catch(() => {});

  LocalNotifications.requestPermissions().catch(() => {});

  PushNotifications.requestPermissions()
    .then((result) => {
      if (result.receive === 'granted') {
        return PushNotifications.register();
      }
    })
    .catch(() => {});

  PushNotifications.addListener('registration', (token) => {
    try {
      localStorage.setItem('catatanku_native_fcm_token', token.value);
    } catch {}
  });

  PushNotifications.addListener('pushNotificationReceived', (notification) => {
    LocalNotifications.schedule({
      notifications: [
        {
          id: Math.floor(Date.now() % 2147483647),
          title: notification.title || 'Catatanku ID',
          body: notification.body || 'Ada pembaruan keuangan untukmu.',
          channelId: 'catatanku_default',
          sound: 'default',
        },
      ],
    }).catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
