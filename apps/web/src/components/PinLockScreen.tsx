import { useCallback, useEffect, useRef, useState } from 'react';
import { Fingerprint, KeyRound, Lock } from 'lucide-react';
import {
  authenticateWithBiometric,
  isBiometricEnabled,
  isNativeBiometricAvailable,
  verifyUserPin,
} from '../lib/pinLock';
import { CatAvatarSvg } from './PastelIllustrations';

interface PinLockScreenProps {
  userId: string | null;
  onUnlocked: () => void;
  onForgotPinReset?: () => Promise<void> | void;
}

export function PinLockScreen({ userId, onUnlocked, onForgotPinReset }: PinLockScreenProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [confirmForgot, setConfirmForgot] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [biometricReady, setBiometricReady] = useState(false);
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [failCount, setFailCount] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const autoPromptedRef = useRef(false);

  useEffect(() => {
    if (lockedUntil <= Date.now()) {
      setCooldownLeft(0);
      return;
    }
    const updateTick = () => {
      const sec = Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000));
      setCooldownLeft(sec);
      if (sec === 0) setFailCount(0);
    };
    updateTick();
    const timer = window.setInterval(updateTick, 500);
    return () => window.clearInterval(timer);
  }, [lockedUntil]);

  const handleBiometricUnlock = useCallback(async () => {
    setBiometricBusy(true);
    setError(null);
    try {
      const res = await authenticateWithBiometric();
      if (res.authenticated) {
        onUnlocked();
      }
    } finally {
      setBiometricBusy(false);
    }
  }, [onUnlocked]);

  useEffect(() => {
    let active = true;
    const enabled = isBiometricEnabled(userId);
    if (!enabled) return;
    isNativeBiometricAvailable().then((avail) => {
      if (!active || !avail) return;
      setBiometricReady(true);
      if (!autoPromptedRef.current) {
        autoPromptedRef.current = true;
        void handleBiometricUnlock();
      }
    });
    return () => {
      active = false;
    };
  }, [userId, handleBiometricUnlock]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pin.trim() || checking || cooldownLeft > 0) return;
    setChecking(true);
    setError(null);
    try {
      const ok = await verifyUserPin(userId, pin);
      if (ok) {
        setFailCount(0);
        onUnlocked();
      } else {
        const nextFails = failCount + 1;
        setFailCount(nextFails);
        setPin('');
        if (nextFails >= 5) {
          setLockedUntil(Date.now() + 30_000);
          setError('Terlalu banyak percobaan salah. Tunggu 30 detik atau gunakan Lupa PIN.');
        } else {
          setError(`PIN salah (${nextFails}/5). Coba cek lagi ya!`);
        }
      }
    } finally {
      setChecking(false);
    }
  }

  async function handleResetPin() {
    if (!onForgotPinReset || resetting) return;
    setResetting(true);
    try {
      await onForgotPinReset();
    } finally {
      setResetting(false);
      setConfirmForgot(false);
    }
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#eef7fc] flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xs bg-white rounded-3xl p-6 border-2 border-[#1E3A5F] shadow-[0_8px_0_#1E3A5F] text-center space-y-4 animate-[fadeInUp_0.25s_ease-out]"
      >
        <div className="w-16 h-16 mx-auto rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-1 overflow-hidden">
          <CatAvatarSvg mood="happy" />
        </div>
        <div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF0F6] border border-[#FFB7D5] text-[10.5px] font-extrabold text-[#9D174D]">
            <Lock className="w-3 h-3" />
            Keamanan Aplikasi
          </span>
          <h1 className="text-lg font-extrabold text-[#1E3A5F] mt-1.5">Masukkan PIN Kamu</h1>
          <p className="text-xs text-slate-500 mt-0.5">Buka catatan keuanganmu dengan aman</p>
        </div>

        <input
          type="password"
          inputMode="numeric"
          autoFocus
          maxLength={6}
          placeholder="••••"
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
          className="w-full text-center tracking-[0.5em] text-lg font-extrabold px-4 py-3 rounded-2xl bg-slate-50 border-2 border-[#B8E0F6] text-[#1E3A5F] focus:outline-none focus:border-pink-300"
        />

        {error && (
          <p className="text-[11px] font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl py-1.5 px-3">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pin.length < 4 || checking || cooldownLeft > 0}
          className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-extrabold text-xs border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] transition disabled:opacity-50"
        >
          {cooldownLeft > 0
            ? `Coba lagi dalam ${cooldownLeft}d`
            : checking
              ? 'Memeriksa...'
              : 'Buka Catatanku'}
        </button>

        {biometricReady && (
          <button
            type="button"
            disabled={biometricBusy}
            onClick={() => void handleBiometricUnlock()}
            className="w-full py-2 rounded-2xl bg-[#EBF5FF] hover:bg-sky-100 text-[#0369A1] font-extrabold text-xs border-2 border-[#B8E0F6] inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50"
          >
            <Fingerprint className="w-4 h-4" />
            {biometricBusy ? 'Memindai...' : 'Buka dengan Sidik Jari'}
          </button>
        )}

        {onForgotPinReset && !confirmForgot && (
          <button
            type="button"
            onClick={() => setConfirmForgot(true)}
            className="inline-flex items-center justify-center gap-1 text-[11px] font-bold text-[#0369A1] hover:underline pt-1"
          >
            <KeyRound className="w-3 h-3" />
            Lupa PIN?
          </button>
        )}

        {onForgotPinReset && confirmForgot && (
          <div className="rounded-2xl bg-[#FFF9E6] border border-amber-300 p-3 text-left space-y-2">
            <p className="text-[11px] font-bold text-[#1E3A5F]">Reset Kunci PIN?</p>
            <p className="text-[10px] leading-relaxed text-slate-600">
              {userId
                ? 'PIN lokal akan dihapus dan sesi keluar otomatis agar kamu verifikasi ulang dengan login akun.'
                : 'PIN mode tamu di perangkat ini akan dihapus dan kembali ke layar masuk.'}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmForgot(false)}
                className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-[10px] font-bold text-slate-600"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={() => void handleResetPin()}
                className="px-2.5 py-1 rounded-xl bg-rose-500 text-white text-[10px] font-extrabold disabled:opacity-50"
              >
                {resetting ? 'Mereset...' : 'Reset & Keluar'}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
