import { useEffect, useState } from 'react';

export function RemotionLoadingScreen() {
  const [progress, setProgress] = useState(12);

  useEffect(() => {
    const interval = setInterval(() => {
      setProgress((prev) => (prev >= 100 ? 100 : prev + 4));
    }, 100);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="fixed inset-0 z-50 bg-[#eef7fc] flex items-center justify-center overflow-hidden">
      {/* Top Clouds (uncropped viewBox) */}
      <svg className="absolute top-6 left-4 w-28 drop-shadow-sm pointer-events-none" viewBox="0 0 140 80">
        <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#ffffff" stroke="#7dd3fc" strokeWidth="3" strokeLinejoin="round" />
      </svg>
      <svg className="absolute top-12 right-4 w-32 drop-shadow-sm pointer-events-none" viewBox="0 0 140 80">
        <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#e0f2fe" stroke="#7dd3fc" strokeWidth="3" strokeLinejoin="round" />
      </svg>
      <svg className="absolute top-4 left-1/2 -translate-x-1/2 w-24 drop-shadow-sm pointer-events-none" viewBox="0 0 140 80">
        <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#ffffff" stroke="#bae6fd" strokeWidth="3" strokeLinejoin="round" />
      </svg>

      {/* Extra Cute Pastel Sky Accents */}
      <svg className="absolute top-20 left-10 w-6 h-6 pointer-events-none animate-bounce" style={{ animationDuration: '2.6s' }} viewBox="0 0 24 24">
        <path d="M12 3l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.3 6.8 19l1-5.8-4.2-4.1 5.8-.8L12 3z" fill="#FEF08A" stroke="#1E3A5F" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <svg className="absolute top-6 right-16 w-6 h-6 pointer-events-none animate-pulse" viewBox="0 0 24 24">
        <path d="M12 20.5s-7-4.5-9-8.7C1.4 8.5 3.6 5 7 5c2 0 3.6 1 5 2.7C13.4 6 15 5 17 5c3.4 0 5.6 3.5 4 6.8-2 4.2-9 8.7-9 8.7z" fill="#FBCFE8" stroke="#1E3A5F" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <svg className="absolute top-24 left-1/3 w-5 h-5 pointer-events-none" viewBox="0 0 24 24">
        <path d="M12 20.5s-7-4.5-9-8.7C1.4 8.5 3.6 5 7 5c2 0 3.6 1 5 2.7C13.4 6 15 5 17 5c3.4 0 5.6 3.5 4 6.8-2 4.2-9 8.7-9 8.7z" fill="#BAE6FD" stroke="#1E3A5F" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <svg className="absolute top-28 right-12 w-6 h-6 pointer-events-none" viewBox="0 0 24 24" fill="none">
        <path d="M15.5 7.5l-6.8 6.8a2.5 2.5 0 003.5 3.5l7.5-7.5a4.5 4.5 0 00-6.4-6.4L5.8 11.4a6.5 6.5 0 009.2 9.2l6.5-6.5" stroke="#1E3A5F" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span className="absolute top-16 left-1/2 w-2.5 h-2.5 rounded-full bg-pink-300 pointer-events-none" />
      <span className="absolute top-8 left-36 w-2 h-2 rounded-full bg-sky-300 pointer-events-none" />

      <div className="relative w-full h-full max-w-md mx-auto flex items-center justify-center animate-[fadeInUp_0.5s_ease-out]">
        <img
          src="/welcome-bg.jpg"
          alt="Selamat Datang di Catatanku ID"
          className="w-full h-full object-contain sm:object-cover sm:rounded-3xl"
        />

        {/* Glassmorphic Loading Pill */}
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 w-[82%] max-w-[300px] bg-white/95 rounded-3xl px-4 py-3.5 shadow-lg shadow-sky-200/50 border border-sky-100">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-700">Menyiapkan Catatanku...</span>
            <span className="text-xs font-bold text-sky-600 tabular-nums">{progress}%</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-sky-300 transition-all duration-150 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
