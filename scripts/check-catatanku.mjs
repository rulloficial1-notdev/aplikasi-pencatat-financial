import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = process.cwd();
const webSrc = path.join(root, 'apps', 'web', 'src');
const webPublic = path.join(root, 'apps', 'web', 'public');

const results = [];
let hasFailure = false;

function check(name, passed, detail = '') {
  results.push({ name, status: passed ? 'LULUS' : 'PERLU PERBAIKAN', detail });
  if (!passed) hasFailure = true;
}

// 1. Cek kelengkapan file & komponen utama
const requiredFiles = [
  'App.tsx',
  'components/AuthScreen.tsx',
  'components/ConfirmActionModal.tsx',
  'components/KawaiiPopups.tsx',
  'components/CatatankuAppIcon.tsx',
  'components/DashboardSkeleton.tsx',
  'components/TutorialModal.tsx',
  'components/PastelIllustrations.tsx',
  'lib/firebase.ts',
  'lib/notifications.ts',
  'lib/walletApi.ts',
];

for (const file of requiredFiles) {
  const exists = fs.existsSync(path.join(webSrc, file));
  check(`Komponen ${file}`, exists);
}

check('Service Worker FCM (public/firebase-messaging-sw.js)', fs.existsSync(path.join(webPublic, 'firebase-messaging-sw.js')));
check('PWA Manifest (public/manifest.json)', fs.existsSync(path.join(webPublic, 'manifest.json')));

// 2. Cek keamanan (tidak ada dangerouslySetInnerHTML)
let hasDangerousHtml = false;
function scanDir(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) scanDir(full);
    else if (/\.(ts|tsx)$/.test(entry.name)) {
      const content = fs.readFileSync(full, 'utf8');
      if (content.includes('dangerouslySetInnerHTML')) hasDangerousHtml = true;
    }
  }
}
scanDir(webSrc);
check('Keamanan: Bebas dangerouslySetInnerHTML', !hasDangerousHtml);

// 3. Jalankan build produksi
try {
  execSync('npm run build:web', { stdio: 'inherit' });
  check('Build Produksi (npm run build:web)', true);
} catch {
  check('Build Produksi (npm run build:web)', false, 'TypeScript atau Vite build gagal');
}

console.log('\n=== RINGKASAN AUDIT CATATANKU ID ===');
for (const r of results) {
  console.log(`[${r.status}] ${r.name}${r.detail ? ` — ${r.detail}` : ''}`);
}

if (hasFailure) {
  process.exit(1);
}
