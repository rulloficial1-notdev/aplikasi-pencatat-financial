import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { playDingSound } from '../lib/sound';
import { CatAvatarSvg, CatCheckmarkSvg } from './PastelIllustrations';

interface SuccessPopupProps {
  message: string;
  playSound?: boolean;
  onUndo?: () => void;
  onClose: () => void;
}

export function SuccessPopup({ message, playSound = true, onUndo, onClose }: SuccessPopupProps) {
  const duration = onUndo ? 5000 : 4000;
  const [closing, setClosing] = useState(false);
  const [paused, setPaused] = useState(false);
  const [remaining, setRemaining] = useState(duration);
  const lastTickRef = useRef<number>(Date.now());

  function triggerClose(afterExit?: () => void) {
    if (closing) return;
    setClosing(true);
    setTimeout(() => {
      if (afterExit) afterExit();
      onClose();
    }, 350);
  }

  useEffect(() => {
    setRemaining(duration);
    setClosing(false);
    if (playSound) {
      playDingSound();
    }
  }, [message, duration, playSound]);

  useEffect(() => {
    if (paused || closing) return;
    lastTickRef.current = Date.now();
    const interval = setInterval(() => {
      const now = Date.now();
      const delta = now - lastTickRef.current;
      lastTickRef.current = now;
      setRemaining((prev) => {
        const next = prev - delta;
        if (next <= 0) {
          clearInterval(interval);
          triggerClose();
          return 0;
        }
        return next;
      });
    }, 50);
    return () => clearInterval(interval);
  }, [paused, closing]);

  const pct = Math.max(0, Math.min(100, (remaining / duration) * 100));

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
      style={{
        transition: closing ? 'opacity 350ms ease, transform 350ms ease' : 'opacity 250ms ease, transform 250ms ease',
        opacity: closing ? 0 : 1,
        transform: closing ? 'translateY(-14px)' : 'translateY(0)',
      }}
      className="fixed top-3 inset-x-3 sm:top-5 max-w-md mx-auto z-[80] rounded-3xl bg-white shadow-lg border-2 border-[#B8E0F6] overflow-hidden animate-[fadeInUp_0.25s_ease-out]"
    >
      <div className="flex items-center justify-between gap-2.5 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-0.5 shrink-0">
            <CatCheckmarkSvg />
          </div>
          <p className="text-xs sm:text-sm font-bold text-[#1E3A5F] leading-snug">{message}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onUndo && (
            <button
              type="button"
              onClick={() => triggerClose(onUndo)}
              className="px-2.5 py-1 rounded-full bg-[#FFF0F6] border border-[#FFB7D5] text-[11px] font-bold text-[#BE185D] hover:bg-pink-100 transition"
            >
              Urungkan
            </button>
          )}
          <button
            type="button"
            onClick={() => triggerClose()}
            aria-label="Tutup notifikasi"
            className="p-1 text-slate-400 hover:text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Thin Pastel Progress Bar */}
      <div className="w-full h-1 bg-slate-100">
        <div
          className={`h-full transition-all duration-75 ${onUndo ? 'bg-[#FFB7D5]' : 'bg-[#B8E0F6]'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

interface ErrorPopupModalProps {
  title?: string;
  message: string;
  onClose: () => void;
  onRetry?: () => void;
}

export function ErrorPopupModal({
  title = 'Ups, Ada Kendala',
  message,
  onClose,
  onRetry,
}: ErrorPopupModalProps) {
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-slate-900/35 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative bg-white w-full max-w-xs rounded-3xl p-6 border-2 border-[#FFB7D5] shadow-xl text-center animate-[fadeInUp_0.25s_ease-out] overflow-hidden"
      >
        <svg className="absolute -top-2 -left-3 w-20 opacity-85 pointer-events-none" viewBox="0 0 140 80" aria-hidden="true">
          <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#FCE7F3" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />
        </svg>

        <div className="w-16 h-16 mx-auto rounded-full bg-[#FFF0F6] border-2 border-[#1E3A5F] p-1 flex items-center justify-center relative z-10">
          <CatAvatarSvg mood="cry" />
        </div>

        <h4 className="font-extrabold text-[#1E3A5F] text-base mt-3">{title}</h4>
        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{message}</p>

        <div className={`grid ${onRetry ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5 mt-5`}>
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 rounded-2xl bg-[#EBF5FF] hover:bg-sky-200 text-[#1E3A5F] font-bold text-xs transition border border-[#B8E0F6]"
          >
            Tutup
          </button>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 text-white font-bold text-xs transition border-b-2 border-pink-400"
            >
              Coba Lagi
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
