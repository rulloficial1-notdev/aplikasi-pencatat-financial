importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyBwyVbHpLP8QET_wIsZQzjxxETFuGH-_I0',
  authDomain: 'catatanku-id.firebaseapp.com',
  projectId: 'catatanku-id',
  storageBucket: 'catatanku-id.firebasestorage.app',
  messagingSenderId: '871561476142',
  appId: '1:871561476142:web:9ebc4de972a3d6f758c7bf',
  measurementId: 'G-KFJYK5XTRV',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || 'Catatku — Pengingat Harian';
  const options = {
    body: payload.notification?.body || 'Jangan lupa catat pemasukan dan pengeluaranmu hari ini!',
  };
  self.registration.showNotification(title, options);
});
