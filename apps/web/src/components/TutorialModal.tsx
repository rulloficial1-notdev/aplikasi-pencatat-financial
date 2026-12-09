import { useState } from 'react';
import { CatCoinMascotSvg, CatQuestionNotebookSvg, SleepingWalletSvg } from './PastelIllustrations';

interface TutorialModalProps {
  onClose: () => void;
}

const STEPS = [
  {
    title: 'Catat Cepat (< 10 Detik)',
    desc: 'Tekan tombol + biru di bawah kapan saja untuk mencatat pengeluaran, pemasukan, atau transfer antar dompet.',
    illustration: 'cat',
  },
  {
    title: 'Pantau Dompet & Saldo',
    desc: 'Semua saldo BCA, GoPay, dan Tunai terhitung otomatis. Kamu juga bisa atur anggaran bulanan di Beranda.',
    illustration: 'wallet',
  },
  {
    title: 'Laporan & Pengingat Harian',
    desc: 'Lihat grafik pengeluaran per kategori, ekspor ke CSV, dan aktifkan pengingat harian pukul 20:00 WIB!',
    illustration: 'notebook',
  },
] as const;

export function TutorialModal({ onClose }: TutorialModalProps) {
  const [step, setStep] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  function handleNext() {
    if (isLast) {
      onClose();
    } else {
      setStep((s) => s + 1);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/35 flex items-center justify-center p-4">
      <div
        onTouchStart={(e) => setTouchStartX(e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchStartX === null) return;
          const diff = touchStartX - e.changedTouches[0].clientX;
          if (diff > 30 && step < STEPS.length - 1) setStep((s) => s + 1);
          if (diff < -30 && step > 0) setStep((s) => s - 1);
          setTouchStartX(null);
        }}
        className="relative bg-white w-full max-w-xs rounded-3xl p-6 border-2 border-[#B8E0F6] shadow-xl text-center animate-[fadeInUp_0.25s_ease-out] select-none"
      >
        <div className="flex justify-between items-center mb-2">
          <span className="text-[11px] font-bold text-sky-600 bg-sky-50 px-2.5 py-0.5 rounded-full">
            Tutorial {step + 1}/{STEPS.length}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-slate-400 hover:text-slate-600"
          >
            Lewati
          </button>
        </div>

        <div key={step} className="py-3 flex flex-col items-center animate-[slideSwitch_0.3s_ease-out]">
          <div className="h-24 flex items-center justify-center">
            {current.illustration === 'cat' && <CatCoinMascotSvg />}
            {current.illustration === 'wallet' && <SleepingWalletSvg />}
            {current.illustration === 'notebook' && <CatQuestionNotebookSvg />}
          </div>
          <h4 className="font-extrabold text-[#1E3A5F] text-base mt-2">{current.title}</h4>
          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{current.desc}</p>
        </div>

        {/* Dots Indicator */}
        <div className="flex items-center justify-center gap-1.5 my-3">
          {STEPS.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setStep(idx)}
              aria-label={`Langkah ${idx + 1}`}
              className={`h-2 rounded-full transition-all ${
                idx === step ? 'w-6 bg-pink-400' : 'w-2 bg-slate-200'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={handleNext}
          className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 active:scale-[0.99] text-white font-bold text-xs transition border-b-2 border-pink-400"
        >
          {isLast ? 'Mulai Mencatat!' : 'Lanjut'}
        </button>
      </div>
    </div>
  );
}
