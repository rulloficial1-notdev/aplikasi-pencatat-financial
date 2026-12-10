import { CatAvatarSvg } from './PastelIllustrations';

interface WelcomeUserModalProps {
  userName: string;
  isNewUser?: boolean;
  onStartTour: () => void;
  onClose: () => void;
}

export function WelcomeUserModal({
  userName,
  isNewUser = false,
  onStartTour,
  onClose,
}: WelcomeUserModalProps) {
  const displayName = userName.trim() || 'Kakak';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/35 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative bg-white w-full max-w-xs rounded-3xl p-6 border-2 border-[#B8E0F6] shadow-xl text-center animate-[fadeInUp_0.3s_ease-out] overflow-hidden"
      >
        {/* Top Pastel Clouds */}
        <svg className="absolute -top-2 -left-3 w-20 opacity-80 pointer-events-none" viewBox="0 0 140 80" aria-hidden="true">
          <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#E0F2FE" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />
        </svg>
        <svg className="absolute -top-2 -right-3 w-20 opacity-80 pointer-events-none" viewBox="0 0 140 80" aria-hidden="true">
          <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#FCE7F3" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />
        </svg>

        {/* Cute Flower & Heart SVG */}
        <svg className="absolute top-16 left-4 w-7 h-7 pointer-events-none" viewBox="0 0 32 32" aria-hidden="true">
          <circle cx="16" cy="9" r="4.5" fill="#FBCFE8" stroke="#1E3A5F" strokeWidth="1.5" />
          <circle cx="23" cy="14" r="4.5" fill="#FBCFE8" stroke="#1E3A5F" strokeWidth="1.5" />
          <circle cx="20" cy="22" r="4.5" fill="#FBCFE8" stroke="#1E3A5F" strokeWidth="1.5" />
          <circle cx="12" cy="22" r="4.5" fill="#FBCFE8" stroke="#1E3A5F" strokeWidth="1.5" />
          <circle cx="9" cy="14" r="4.5" fill="#FBCFE8" stroke="#1E3A5F" strokeWidth="1.5" />
          <circle cx="16" cy="16" r="4" fill="#FEF08A" stroke="#1E3A5F" strokeWidth="1.5" />
        </svg>

        <svg className="absolute top-20 right-5 w-6 h-6 pointer-events-none" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 20.5s-7-4.5-9-8.7C1.4 8.5 3.6 5 7 5c2 0 3.6 1 5 2.7C13.4 6 15 5 17 5c3.4 0 5.6 3.5 4 6.8-2 4.2-9 8.7-9 8.7z" fill="#FFB7D5" stroke="#1E3A5F" strokeWidth="2" strokeLinejoin="round" />
        </svg>

        {/* Cat + Iced Matcha Duo */}
        <div className="flex items-end justify-center gap-2 mt-2 relative z-10">
          <div className="w-16 h-16 rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-1">
            <CatAvatarSvg mood="happy" />
          </div>
          {/* Cute Iced Matcha SVG */}
          <svg className="w-12 h-14" viewBox="0 0 48 56" aria-hidden="true">
            <path d="M28 4l-4 14" stroke="#1E3A5F" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M12 18h24l-3 32a4 4 0 01-4 3.5H19a4 4 0 01-4-3.5L12 18z" fill="#FFFFFF" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M13.5 30h21l-1.8 19a3 3 0 01-3 2.5H18.3a3 3 0 01-3-2.5L13.5 30z" fill="#86EFAC" />
            <rect x="17" y="21" width="6" height="6" rx="1.5" fill="#E0F2FE" stroke="#1E3A5F" strokeWidth="1.5" />
            <rect x="25" y="22" width="6" height="6" rx="1.5" fill="#E0F2FE" stroke="#1E3A5F" strokeWidth="1.5" />
            <ellipse cx="24" cy="18" rx="13" ry="3" fill="#FFF9E6" stroke="#1E3A5F" strokeWidth="2.2" />
          </svg>
        </div>

        <h4 className="font-extrabold text-[#1E3A5F] text-base mt-3">
          Halo, <span className="text-pink-500">{displayName}</span>!
        </h4>
        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
          {isNewUser ? (
            <>
              Yeay, akunmu di <span className="font-bold text-[#1E3A5F]">Catatanku ID</span> sudah siap! Mau lihat <span className="font-semibold text-pink-500">panduan singkat + contoh layar</span> cara pakainya dulu? Cuma 1 menit kok!
            </>
          ) : (
            <>
              Selamat datang di <span className="font-bold text-[#1E3A5F]">Catatanku ID</span>! Yuk, seruput es matcha dulu sambil catat keuanganmu hari ini biar makin rapi dan tenang!
            </>
          )}
        </p>

        <div className="mt-5 space-y-2">
          <button
            type="button"
            onClick={onStartTour}
            className="w-full py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 active:scale-[0.99] text-white font-bold text-xs transition border-b-2 border-pink-400 shadow-sm"
          >
            Mulai Tur Panduan (Otomatis)
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 rounded-2xl bg-sky-50 hover:bg-sky-100 text-[#0369A1] font-semibold text-[11px] transition"
          >
            Nanti Dulu, Langsung Catat
          </button>
        </div>
      </div>
    </div>
  );
}
