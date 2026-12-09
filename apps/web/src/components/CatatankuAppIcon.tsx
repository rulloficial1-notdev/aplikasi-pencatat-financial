interface CatatankuAppIconProps {
  className?: string;
  title?: string;
}

export function CatatankuAppIcon({
  className = 'w-12 h-12',
  title = 'Ikon Aplikasi Catatanku ID',
}: CatatankuAppIconProps) {
  return (
    <svg
      viewBox="0 0 256 256"
      className={className}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      {/* Rounded Pastel App Background */}
      <rect
        x="8"
        y="8"
        width="240"
        height="240"
        rx="56"
        fill="#EBF5FF"
        stroke="#1E3A5F"
        strokeWidth="8"
      />

      {/* Soft White Cloud Base */}
      <path
        d="M52 204h152a24 24 0 004-47.5A30 30 0 00150 144a26 26 0 00-48 8 24 24 0 00-50 52z"
        fill="#FFFFFF"
        stroke="#1E3A5F"
        strokeWidth="6"
        strokeLinejoin="round"
      />

      {/* Rounded 5-Point Star & Heart */}
      <path
        d="M46 58l4.5 9.2 10.1 1.5-7.3 7.1 1.7 10.1-9-4.7-9 4.7 1.7-10.1-7.3-7.1 10.1-1.5L46 58z"
        fill="#FFF9E6"
        stroke="#1E3A5F"
        strokeWidth="4.5"
        strokeLinejoin="round"
      />
      <path
        d="M206 76s-10-6.5-13-12.5c-2.2-4.7 1-9.5 5.8-9.5 2.9 0 5.2 1.5 7.2 3.8 2-2.3 4.3-3.8 7.2-3.8 4.8 0 8 4.8 5.8 9.5-3 6-13 12.5-13 12.5z"
        fill="#FFB7D5"
        stroke="#1E3A5F"
        strokeWidth="4.5"
        strokeLinejoin="round"
      />

      {/* Cat Ears */}
      <path d="M84 96L74 52l34 20z" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="6" strokeLinejoin="round" />
      <path d="M86 86l-6-20 18 11z" fill="#FFB7D5" />
      <path d="M172 96l10-44-34 20z" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="6" strokeLinejoin="round" />
      <path d="M170 86l6-20-18 11z" fill="#FFB7D5" />

      {/* Cat Head */}
      <ellipse cx="128" cy="112" rx="52" ry="40" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="6" />
      <path d="M96 140c0-20 14-36 32-36s32 16 32 36c-9 6-20 10-32 10s-23-4-32-10z" fill="#FFFFFF" />

      {/* Eyes & Cheeks */}
      <circle cx="106" cy="108" r="7.5" fill="#1E3A5F" />
      <circle cx="103.5" cy="105" r="2.6" fill="#FFFFFF" />
      <circle cx="150" cy="108" r="7.5" fill="#1E3A5F" />
      <circle cx="147.5" cy="105" r="2.6" fill="#FFFFFF" />
      <ellipse cx="90" cy="120" rx="8" ry="5" fill="#FFB7D5" />
      <ellipse cx="166" cy="120" rx="8" ry="5" fill="#FFB7D5" />
      <path d="M119 124c3 4 6 4 9 0 3 4 6 4 9 0" fill="none" stroke="#1E3A5F" strokeWidth="4.5" strokeLinecap="round" />

      {/* Mini Notebook */}
      <rect x="104" y="146" width="48" height="48" rx="8" fill="#FFF9E6" stroke="#1E3A5F" strokeWidth="5" />
      <path d="M115 162h26M115 174h18" stroke="#1E3A5F" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
