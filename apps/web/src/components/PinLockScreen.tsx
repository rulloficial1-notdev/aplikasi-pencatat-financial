import { useState } from 'react';
import { Lock } from 'lucide-react';
import { verifyUserPin } from '../lib/pinLock';
import { CatAvatarSvg } from './PastelIllustrations';

interface PinLockScreenProps {
  userId: string | null;
  onUnlocked: () => void;
}

export function PinLockScreen({ userId, onUnlocked }: PinLockScreenProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pin.trim() || checking) return;
    setChecking(true);
    setError(null);
    try {
      const ok = await verifyUserPin(userId, pin);
      if (ok) {
        onUnlocked();
      } else {
        setError('PIN salah. Coba cek lagi ya!');
        setPin('');
      }
    } finally {
      setChecking(false);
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
          disabled={pin.length < 4 || checking}
          className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-extrabold text-xs border-2 border-[#1E3A5F] shadow-[0_2px_0_#1E3A5F] transition disabled:opacity-50"
        >
          {checking ? 'Memeriksa...' : 'Buka Catatanku'}
        </button>
      </form>
    </div>
  );
}
