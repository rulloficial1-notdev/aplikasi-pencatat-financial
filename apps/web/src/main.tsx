import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import './index.css';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';

try {
  if (localStorage.getItem('catatku_theme_v1') === 'dark') {
    document.documentElement.classList.add('theme-dark');
  }
} catch {
  // Ignore localStorage unavailability
}

if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  !Capacitor.isNativePlatform()
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/firebase-messaging-sw.js').catch(() => {
      // Ignore SW registration failure on unsupported/incognito contexts
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
