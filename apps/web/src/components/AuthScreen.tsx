import { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { PastelDecorSvg } from './PastelIllustrations';
import { CloudflareTurnstileWidget } from './CloudflareTurnstileWidget';
import { APP_VERSION_NAME } from '../lib/appVersion';

interface AuthScreenProps {
  onGuestEnter: () => void;
  turnstileSiteKey?: string;
}

export function AuthScreen({
  onGuestEnter: _onGuestEnter,
  turnstileSiteKey = '',
}: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [notif, setNotif] = useState<{ type: 'error' | 'info'; text: string } | null>(null);
  const [touchStartY, setTouchStartY] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetCounter, setTurnstileResetCounter] = useState(0);

  const requireTurnstile = Boolean(turnstileSiteKey.trim() && !Capacitor.isNativePlatform());
  const handleTurnstileToken = useCallback((token: string | null) => {
    setTurnstileToken(token);
  }, []);

  useEffect(() => {
    if (!notif) return;
    const timer = setTimeout(() => setNotif(null), 3500);
    return () => clearTimeout(timer);
  }, [notif]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setNotif(null);
    if (requireTurnstile && !turnstileToken) {
      setNotif({
        type: 'error',
        text: 'Tunggu verifikasi keamanan Cloudflare Turnstile selesai terlebih dahulu ya!',
      });
      return;
    }
    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        if (fullName.trim()) {
          await updateProfile(cred.user, { displayName: fullName.trim() });
        }
        await setDoc(doc(db, 'users', cred.user.uid), {
          uid: cred.user.uid,
          fullName: fullName.trim(),
          phone: phone.trim(),
          email,
          createdAt: serverTimestamp(),
        });
        localStorage.setItem(
          'catatku_profile',
          JSON.stringify({ fullName: fullName.trim(), phone: phone.trim(), email })
        );
        localStorage.setItem('catatku_fresh_register_uid', cred.user.uid);
        localStorage.removeItem(`catatku_tutorial_done_${cred.user.uid}`);
        localStorage.removeItem(`catatku_tutorial_understood_v2_${cred.user.uid}`);
      }
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : '';
      const friendly = raw.includes('wrong-password') || raw.includes('invalid-credential')
        ? 'Kata sandi atau email salah. Yuk cek lagi!'
        : raw.includes('email-already-in-use')
        ? 'Email ini sudah terdaftar. Silakan masuk ya!'
        : 'Gagal memproses. Periksa kembali data kamu.';
      setNotif({ type: 'error', text: friendly });
      if (requireTurnstile) {
        setTurnstileToken(null);
        setTurnstileResetCounter((c) => c + 1);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotPassword() {
    if (!email) {
      setNotif({ type: 'error', text: 'Masukkan email kamu dulu untuk reset kata sandi.' });
      return;
    }
    setNotif(null);
    try {
      await sendPasswordResetEmail(auth, email);
      setNotif({ type: 'info', text: 'Link reset kata sandi sudah dikirim ke email kamu!' });
    } catch {
      setNotif({ type: 'error', text: 'Gagal mengirim email reset. Pastikan email benar.' });
    }
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#eef7fc] flex flex-col items-center justify-start sm:justify-center px-4 pt-4 pb-24 relative">
      {/* Cute White Cloud Popup Notification Navbar (swipe up to dismiss) */}
      {notif && (
        <div
          role="alert"
          onTouchStart={(e) => setTouchStartY(e.touches[0].clientY)}
          onTouchEnd={(e) => {
            if (touchStartY !== null && touchStartY - e.changedTouches[0].clientY > 24) {
              setNotif(null);
            }
            setTouchStartY(null);
          }}
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-sm flex items-center justify-between gap-3 px-4 py-3 rounded-3xl bg-white shadow-lg border-2 animate-[fadeInUp_0.3s_ease-out] touch-pan-y select-none ${
            notif.type === 'error'
              ? 'border-pink-200 text-slate-700'
              : 'border-sky-200 text-slate-700'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span
              className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                notif.type === 'error' ? 'bg-pink-50' : 'bg-sky-50'
              }`}
            >
              <svg className="w-6 h-6" viewBox="0 0 36 24" aria-hidden="true">
                <path
                  d="M9 20h18a5.5 5.5 0 001.2-10.8A7.2 7.2 0 0014.5 7.5a6 6 0 00-9.2 4.5A4.8 4.8 0 009 20z"
                  fill={notif.type === 'error' ? '#FBCFE8' : '#BAE6FD'}
                  stroke="#1E3A5F"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <p className="text-xs font-semibold leading-snug">{notif.text}</p>
          </div>
        </div>
      )}

      <PastelDecorSvg />

      <div className="w-full max-w-[380px] relative z-10 animate-[fadeInUp_0.5s_ease-out]">
        {/* Header Ilustrasi & Branding */}
        <div className="relative flex flex-col items-center text-center mb-3">
          <img
            src="/cat-mascot.png"
            alt="Catatanku ID"
            width={280}
            height={260}
            loading="eager"
            decoding="async"
            className="w-64 h-auto object-contain mix-blend-multiply [mask-image:radial-gradient(ellipse_at_center,black_68%,transparent_100%)]"
          />
          <p className="text-xs font-medium text-slate-500 mt-1">
            {mode === 'login'
              ? 'Yuk, masuk dan mulai mencatat!'
              : 'Yuk, bikin akun dan mulai catat harimu!'}
          </p>
        </div>

        {/* Kartu Form Masuk / Daftar Akun (Double-border soft 3D pastel) */}
        <div className="p-1.5 rounded-[30px] bg-white/80 border border-pink-200/80 shadow-[0_14px_34px_rgba(148,163,184,0.2)]">
          <div key={mode} className="bg-white rounded-3xl p-6 border border-sky-200/80 animate-[slideSwitch_0.35s_ease-out]">
          <h2 className="text-lg font-bold text-slate-800 text-center mb-5">
            {mode === 'login' ? 'Masuk Akun' : 'Daftar Akun'}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label htmlFor="auth-fullname" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nama Lengkap
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    autoComplete="off"
                    placeholder="Masukkan nama lengkap"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-200 focus:border-sky-400 focus:bg-white transition"
                  />
                </div>
                <div>
                  <label htmlFor="auth-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nomor Telepon
                  </label>
                  <input
                    id="auth-phone"
                    type="tel"
                    required
                    autoComplete="off"
                    placeholder="Contoh: 08123456789"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-pink-200 focus:border-pink-400 focus:bg-white transition"
                  />
                </div>
              </>
            )}
            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Email atau Username
              </label>
              <div className="relative">
                <svg
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="2" y="4" width="20" height="16" rx="3" />
                  <path d="M22 7l-10 6L2 7" />
                </svg>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="off"
                  placeholder="Masukkan email atau username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-200 focus:border-sky-400 focus:bg-white transition"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Kata Sandi
              </label>
              <div className="relative">
                <svg
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="4" y="11" width="16" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 018 0v4" />
                </svg>
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="Masukkan kata sandi"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-11 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-pink-200 focus:border-pink-400 focus:bg-white transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="absolute right-3 top-2.5 p-1 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? (
                    <svg
                      className="w-4 h-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg
                      className="w-4 h-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {mode === 'login' && (
              <div className="text-right">
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="text-xs font-medium text-slate-400 hover:text-pink-500 transition py-1"
                >
                  Lupa Kata Sandi?
                </button>
              </div>
            )}

            {requireTurnstile && (
              <CloudflareTurnstileWidget
                siteKey={turnstileSiteKey.trim()}
                resetTrigger={turnstileResetCounter}
                onTokenChange={handleTurnstileToken}
              />
            )}

            <button
              type="submit"
              disabled={loading || (requireTurnstile && !turnstileToken)}
              className="relative w-full py-3 rounded-2xl bg-pink-300 hover:bg-pink-400 active:translate-y-0.5 active:border-b-2 text-white font-bold text-sm transition border-b-4 border-pink-400 shadow-[0_6px_16px_rgba(244,114,182,0.35)] disabled:opacity-60 overflow-hidden"
            >
              <span className="pointer-events-none absolute inset-x-3 top-1 h-2 rounded-full bg-white/35" />
              <span className="relative">{loading ? 'Memproses...' : mode === 'login' ? 'Masuk' : 'Daftar Sekarang'}</span>
            </button>
          </form>
          <div className="mt-4 flex justify-center">
            <span className="inline-flex items-center rounded-full border-2 border-[#1E3A5F] bg-[#FFF9E6] px-3 py-0.5 text-[11px] font-extrabold text-[#1E3A5F]">
              Catatanku ID v{APP_VERSION_NAME}
            </span>
          </div>
          </div>
        </div>

        {/* Bottom Switch Button Card */}
        <button
          type="button"
          onClick={() => {
            setMode(mode === 'login' ? 'register' : 'login');
            setNotif(null);
            setTurnstileToken(null);
            setTurnstileResetCounter((c) => c + 1);
          }}
          className="w-full mt-4 bg-white/90 hover:bg-white rounded-2xl px-4 py-3 border border-sky-100 shadow-sm text-center text-xs text-slate-600 transition active:scale-[0.99]"
        >
          {mode === 'login' ? 'Belum punya akun?' : 'Sudah punya akun?'}{' '}
          <span className="font-bold text-pink-500">
            {mode === 'login' ? 'Daftar Sekarang' : 'Masuk'}
          </span>
        </button>
      </div>
    </div>
  );
}
