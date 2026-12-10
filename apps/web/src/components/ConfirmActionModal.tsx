import { CatAvatarSvg } from './PastelIllustrations';

interface ConfirmActionModalProps {
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmActionModal({
  title,
  description,
  confirmLabel = 'Setujui',
  onConfirm,
  onCancel,
}: ConfirmActionModalProps) {
  return (
    <div
      onClick={onCancel}
      className="fixed inset-0 z-[60] bg-slate-900/35 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative bg-white w-full max-w-xs rounded-3xl p-6 border-2 border-[#B8E0F6] shadow-xl text-center animate-[fadeInUp_0.25s_ease-out] overflow-hidden"
      >
        {/* Bold-Outline Pastel Clouds */}
        <svg className="absolute -top-2 -left-3 w-20 opacity-85 pointer-events-none" viewBox="0 0 140 80" aria-hidden="true">
          <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#E0F2FE" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />
        </svg>
        <svg className="absolute -top-2 -right-3 w-20 opacity-85 pointer-events-none" viewBox="0 0 140 80" aria-hidden="true">
          <path d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z" fill="#FCE7F3" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />
        </svg>

        <div className="w-16 h-16 mx-auto rounded-full bg-[#EBF5FF] border-2 border-[#1E3A5F] p-1 flex items-center justify-center relative z-10">
          <CatAvatarSvg mood="happy" />
        </div>

        <h4 className="font-extrabold text-[#1E3A5F] text-base mt-3">{title}</h4>
        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{description}</p>

        <div className="grid grid-cols-2 gap-2.5 mt-5">
          <button
            type="button"
            onClick={onCancel}
            className="py-2.5 rounded-2xl bg-[#EBF5FF] hover:bg-sky-200 text-[#1E3A5F] font-bold text-xs transition border border-[#B8E0F6]"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="py-2.5 rounded-2xl bg-pink-300 hover:bg-pink-400 active:scale-[0.99] text-white font-bold text-xs transition border-b-2 border-pink-400"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
