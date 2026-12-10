export function CatMascotCloudSvg() {
  return (
    <svg
      viewBox="0 0 220 180"
      width={176}
      height={144}
      className="w-44 h-36 select-none"
      aria-label="Maskot Kucing Catatanku ID"
    >
      {/* Soft Pastel Cloud Base */}
      <path
        d="M42 156h136a22 22 0 004-43.5A28 28 0 00128 102a24 24 0 00-44 6 22 22 0 00-42 48z"
        fill="#FFFFFF"
        stroke="#1E3A5F"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path
        d="M54 150h112a14 14 0 000-28H54a14 14 0 000 28z"
        fill="#FCE7F3"
      />

      {/* Cat Tail */}
      <path
        d="M152 122c14-2 22-14 18-24-3-8-14-6-14 4 0 7-4 12-10 14"
        fill="#BAE6FD"
        stroke="#1E3A5F"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Cat Body */}
      <ellipse
        cx="110"
        cy="118"
        rx="34"
        ry="24"
        fill="#BAE6FD"
        stroke="#1E3A5F"
        strokeWidth="3.5"
      />
      <ellipse cx="110" cy="122" rx="18" ry="14" fill="#FFFFFF" />

      {/* Cat Ears */}
      <path
        d="M68 58L60 24l28 16z"
        fill="#BAE6FD"
        stroke="#1E3A5F"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path d="M70 50L65 32l16 10z" fill="#FBCFE8" />

      <path
        d="M152 58l8-34-28 16z"
        fill="#BAE6FD"
        stroke="#1E3A5F"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path d="M150 50l5-18-16 10z" fill="#FBCFE8" />

      {/* Cat Head */}
      <ellipse
        cx="110"
        cy="72"
        rx="44"
        ry="34"
        fill="#BAE6FD"
        stroke="#1E3A5F"
        strokeWidth="3.5"
      />
      {/* White Face Patch */}
      <path
        d="M84 96c0-18 14-32 26-32s26 14 26 32c-8 6-17 9-26 9s-18-3-26-9z"
        fill="#FFFFFF"
      />

      {/* Eyes (extra kawaii with double catchlights) */}
      <circle cx="91" cy="69" r="7" fill="#1E3A5F" />
      <circle cx="88.5" cy="66.5" r="2.6" fill="#FFFFFF" />
      <circle cx="93" cy="71.5" r="1.2" fill="#FFFFFF" />

      <circle cx="129" cy="69" r="7" fill="#1E3A5F" />
      <circle cx="126.5" cy="66.5" r="2.6" fill="#FFFFFF" />
      <circle cx="131" cy="71.5" r="1.2" fill="#FFFFFF" />

      {/* Forehead cute pastel highlight */}
      <ellipse cx="98" cy="48" rx="6" ry="2.5" fill="#E0F2FE" transform="rotate(-15 98 48)" />

      {/* Rosy Cheeks */}
      <ellipse cx="78" cy="79" rx="7.5" ry="4.5" fill="#F9A8D4" opacity="0.85" />
      <ellipse cx="142" cy="79" rx="7.5" ry="4.5" fill="#F9A8D4" opacity="0.85" />

      {/* Tiny Pink Nose & Happy Kawaii Smile */}
      <ellipse cx="110" cy="76" rx="3" ry="2" fill="#F472B6" />
      <path
        d="M104 81c2 3.5 4 3.5 6 0 2 3.5 4 3.5 6 0"
        fill="none"
        stroke="#1E3A5F"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M107 83.5c1.5 4 4.5 4 6 0z" fill="#F9A8D4" stroke="#1E3A5F" strokeWidth="2" strokeLinejoin="round" />

      {/* Whiskers */}
      <path d="M62 72l12 2M60 80l12-1" stroke="#1E3A5F" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M158 72l-12 2M160 80l-12-1" stroke="#1E3A5F" strokeWidth="2.8" strokeLinecap="round" />

      {/* Spiral Notebook */}
      <rect
        x="96"
        y="104"
        width="34"
        height="36"
        rx="6"
        fill="#FFFFFF"
        stroke="#1E3A5F"
        strokeWidth="3.2"
      />
      <path d="M104 114h18M104 122h14M104 130h10" stroke="#7DD3FC" strokeWidth="2.5" strokeLinecap="round" />
      <path
        d="M102 100v6M110 100v6M118 100v6M126 100v6"
        stroke="#1E3A5F"
        strokeWidth="2.8"
        strokeLinecap="round"
      />

      {/* Pink Pencil */}
      <g transform="rotate(-32 88 114)">
        <rect
          x="74"
          y="108"
          width="28"
          height="9"
          rx="3"
          fill="#F9A8D4"
          stroke="#1E3A5F"
          strokeWidth="2.8"
        />
        <path d="M102 108l8 4.5-8 4.5z" fill="#FEF08A" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export function PastelDecorSvg() {
  return (
    <div className="pointer-events-none select-none" aria-hidden="true">
      {/* Bottom-Left Cute Cat Paw Prints (visible on mobile & desktop) */}
      <svg className="absolute bottom-5 left-4 w-14 h-14" viewBox="0 0 64 64">
        <g transform="rotate(-12 20 22)">
          <ellipse cx="20" cy="24" rx="7" ry="6" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="2" />
          <ellipse cx="20" cy="25" rx="4.5" ry="3.5" fill="#FBCFE8" />
          <circle cx="12" cy="15" r="3" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.8" />
          <circle cx="20" cy="12" r="3" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.8" />
          <circle cx="28" cy="15" r="3" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.8" />
        </g>
        <g transform="translate(20, 22) rotate(10 20 22)">
          <ellipse cx="20" cy="24" rx="7" ry="6" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="2" />
          <ellipse cx="20" cy="25" rx="4.5" ry="3.5" fill="#FBCFE8" />
          <circle cx="12" cy="15" r="3" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.8" />
          <circle cx="20" cy="12" r="3" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.8" />
          <circle cx="28" cy="15" r="3" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.8" />
        </g>
      </svg>

      {/* Bottom-Right Pastel Plushie Cloud with Cute Face (visible on mobile & desktop) */}
      <svg className="absolute bottom-2 right-3 w-28" viewBox="0 0 140 80">
        <path
          d="M35 64h70a18 18 0 004-35.5A24 24 0 0062 20a20 20 0 00-31 15A16 16 0 0035 64z"
          fill="#FCE7F3"
          stroke="#1E3A5F"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <circle cx="62" cy="44" r="2.2" fill="#1E3A5F" />
        <circle cx="80" cy="44" r="2.2" fill="#1E3A5F" />
        <ellipse cx="57" cy="48" rx="3" ry="1.8" fill="#F9A8D4" />
        <ellipse cx="85" cy="48" rx="3" ry="1.8" fill="#F9A8D4" />
        <path d="M68 47c1.5 2 3.5 2 5 0" fill="none" stroke="#1E3A5F" strokeWidth="1.8" strokeLinecap="round" />
      </svg>

      {/* Extra Lively Pastel Particles (Blue & Pink) */}
      <span className="absolute top-28 left-4 w-3 h-3 rounded-full bg-pink-200 border border-slate-400/40" />
      <span className="absolute top-36 right-5 w-2.5 h-2.5 rounded-full bg-sky-200 border border-slate-400/40" />
      <span className="absolute bottom-24 left-6 w-2.5 h-2.5 rounded-full bg-sky-300/70" />
      <span className="absolute bottom-28 right-8 w-3 h-3 rounded-full bg-pink-300/70" />
    </div>
  );
}

export function CatAvatarSvg({ mood = 'normal' }: { mood?: 'normal' | 'happy' | 'cry' }) {
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full select-none" aria-hidden="true">
      <path d="M14 28L10 10l16 9z" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="3" strokeLinejoin="round" />
      <path d="M16 24l-3-9 9 5z" fill="#FFB7D5" />
      <path d="M50 28l4-18-16 9z" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="3" strokeLinejoin="round" />
      <path d="M48 24l3-9-9 5z" fill="#FFB7D5" />
      <ellipse cx="32" cy="36" rx="22" ry="18" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="3" />
      <path d="M18 48c0-9 6-16 14-16s14 7 14 16c-4 3-9 5-14 5s-10-2-14-5z" fill="#FFFFFF" />

      {mood === 'happy' ? (
        <>
          <path d="M21 35c1.5-3 4.5-3 6 0" fill="none" stroke="#1E3A5F" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M37 35c1.5-3 4.5-3 6 0" fill="none" stroke="#1E3A5F" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M28 41c2 4 6 4 8 0z" fill="#F472B6" stroke="#1E3A5F" strokeWidth="2" strokeLinejoin="round" />
        </>
      ) : mood === 'cry' ? (
        <>
          <circle cx="24" cy="34" r="3" fill="#1E3A5F" />
          <circle cx="40" cy="34" r="3" fill="#1E3A5F" />
          {/* Cute pastel blue tears */}
          <path d="M22 38c-1.5 3-1.5 5 0 6 1.5-1 1.5-3 0-6z" fill="#38BDF8" />
          <path d="M42 38c-1.5 3-1.5 5 0 6 1.5-1 1.5-3 0-6z" fill="#38BDF8" />
          <path d="M28 45c2-2.5 6-2.5 8 0" fill="none" stroke="#1E3A5F" strokeWidth="2.2" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="24" cy="34" r="3" fill="#1E3A5F" />
          <circle cx="40" cy="34" r="3" fill="#1E3A5F" />
          <path d="M28 42c1.5 2 2.5 2 4 0 1.5 2 2.5 2 4 0" fill="none" stroke="#1E3A5F" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}

      <ellipse cx="18" cy="40" rx="3.5" ry="2" fill="#FFB7D5" />
      <ellipse cx="46" cy="40" rx="3.5" ry="2" fill="#FFB7D5" />
    </svg>
  );
}

export function CatCoinMascotSvg() {
  return (
    <svg viewBox="0 0 120 110" className="w-24 h-24 select-none pointer-events-none" aria-hidden="true">
      {/* Rounded 5-Point Star & Small Pastel Heart */}
      <path d="M18 20l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5L18 20z" fill="#FEF08A" stroke="#1E3A5F" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M100 33s-4.5-2.8-5.8-5.5c-1-2.1.4-4.3 2.5-4.3 1.3 0 2.3.7 3.3 1.8 1-1.1 2-1.8 3.3-1.8 2.1 0 3.5 2.2 2.5 4.3-1.3 2.7-5.8 5.5-5.8 5.5z" fill="#FFB7D5" stroke="#1E3A5F" strokeWidth="1.5" strokeLinejoin="round" />

      {/* Ears */}
      <path d="M32 38L26 14l22 12z" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="2.8" strokeLinejoin="round" />
      <path d="M34 32l-4-11 11 6z" fill="#FFB7D5" />
      <path d="M88 38l6-24-22 12z" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="2.8" strokeLinejoin="round" />
      <path d="M86 32l4-11-11 6z" fill="#FFB7D5" />

      {/* Body */}
      <ellipse cx="60" cy="82" rx="22" ry="16" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="2.8" />
      <ellipse cx="60" cy="84" rx="12" ry="10" fill="#FFFFFF" />

      {/* Head */}
      <ellipse cx="60" cy="48" rx="30" ry="23" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="2.8" />
      <path d="M41 64c0-12 9-22 19-22s19 10 19 22c-6 4-12 6-19 6s-13-2-19-6z" fill="#FFFFFF" />

      {/* Eyes */}
      <circle cx="48" cy="46" r="4.2" fill="#1E3A5F" />
      <circle cx="46.5" cy="44.5" r="1.5" fill="#FFFFFF" />
      <circle cx="72" cy="46" r="4.2" fill="#1E3A5F" />
      <circle cx="70.5" cy="44.5" r="1.5" fill="#FFFFFF" />

      {/* Cheeks & Smile */}
      <ellipse cx="39" cy="53" rx="4.5" ry="2.8" fill="#FFB7D5" />
      <ellipse cx="81" cy="53" rx="4.5" ry="2.8" fill="#FFB7D5" />
      <ellipse cx="60" cy="51" rx="2.2" ry="1.5" fill="#F472B6" />
      <path d="M55 55c1.5 2.5 3.5 2.5 5 0 1.5 2.5 3.5 2.5 5 0" fill="none" stroke="#1E3A5F" strokeWidth="2.2" strokeLinecap="round" />

      {/* Gold Coin */}
      <circle cx="88" cy="78" r="11" fill="#FDE047" stroke="#1E3A5F" strokeWidth="2.5" />
      <circle cx="88" cy="78" r="6.5" fill="none" stroke="#CA8A04" strokeWidth="1.8" />

      {/* Pink Pencil */}
      <g transform="rotate(-25 34 78)">
        <rect x="22" y="74" width="22" height="7" rx="2.5" fill="#FFB7D5" stroke="#1E3A5F" strokeWidth="2.2" />
        <path d="M44 74l6 3.5-6 3.5z" fill="#FEF08A" stroke="#1E3A5F" strokeWidth="2" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export function SleepingWalletSvg() {
  return (
    <svg viewBox="0 0 80 64" className="w-16 h-12 shrink-0 select-none" aria-hidden="true">
      <rect x="10" y="20" width="46" height="32" rx="8" fill="#FFB7D5" stroke="#1E3A5F" strokeWidth="2.5" />
      <path d="M42 32h16v10H42a5 5 0 010-10z" fill="#FFF0F6" stroke="#1E3A5F" strokeWidth="2.2" />
      <circle cx="47" cy="37" r="1.8" fill="#1E3A5F" />
      {/* Sleeping eyes */}
      <path d="M20 34c2 2 4 2 6 0M30 34c2 2 4 2 6 0" fill="none" stroke="#1E3A5F" strokeWidth="2" strokeLinecap="round" />
      {/* zZ */}
      <path d="M58 14h8l-8 7h8" fill="none" stroke="#1E3A5F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M67 8h6l-6 5h6" fill="none" stroke="#1E3A5F" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      {/* Small Heart */}
      <path d="M16 14s-3-2-4-3.8c-.6-1.4.3-2.8 1.7-2.8.9 0 1.6.5 2.3 1.2.7-.7 1.4-1.2 2.3-1.2 1.4 0 2.3 1.4 1.7 2.8-1 1.8-4 3.8-4 3.8z" fill="#FFB7D5" stroke="#1E3A5F" strokeWidth="1.5" />
    </svg>
  );
}

export function CatQuestionNotebookSvg() {
  return (
    <svg viewBox="0 0 90 80" className="w-20 h-18 shrink-0 select-none" aria-hidden="true">
      {/* Ears */}
      <path d="M24 30L20 12l16 9z" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M25 25l-3-8 8 5z" fill="#FFB7D5" />
      <path d="M62 30l4-18-16 9z" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M61 25l3-8-8 5z" fill="#FFB7D5" />
      {/* Head */}
      <ellipse cx="43" cy="38" rx="22" ry="17" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="2.5" />
      <path d="M29 50c0-9 6-16 14-16s14 7 14 16c-4 3-9 4-14 4s-10-1-14-4z" fill="#FFFFFF" />
      <circle cx="34" cy="36" r="3" fill="#1E3A5F" />
      <circle cx="52" cy="36" r="3" fill="#1E3A5F" />
      <ellipse cx="28" cy="42" rx="3.5" ry="2" fill="#FFB7D5" />
      <ellipse cx="58" cy="42" rx="3.5" ry="2" fill="#FFB7D5" />
      {/* Spiral Notebook */}
      <rect x="30" y="50" width="26" height="24" rx="4" fill="#FFFFFF" stroke="#1E3A5F" strokeWidth="2.4" />
      <path d="M35 47v5M41 47v5M47 47v5M53 47v5" stroke="#1E3A5F" strokeWidth="2" strokeLinecap="round" />
      {/* Question Mark & Heart */}
      <path d="M72 18c0-3 2.5-5 5-5s4.5 2 4.5 4.5c0 2.5-3 3.5-3 6" fill="none" stroke="#1E3A5F" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="78.5" cy="28" r="1.4" fill="#1E3A5F" />
      <path d="M12 22s-3-2-4-3.8c-.6-1.4.3-2.8 1.7-2.8.9 0 1.6.5 2.3 1.2.7-.7 1.4-1.2 2.3-1.2 1.4 0 2.3 1.4 1.7 2.8-1 1.8-4 3.8-4 3.8z" fill="#FFB7D5" stroke="#1E3A5F" strokeWidth="1.5" />
    </svg>
  );
}

export function CatPieChartEmptySvg() {
  return (
    <svg viewBox="0 0 160 110" className="w-40 h-28 select-none" aria-hidden="true">
      {/* Soft Cloud */}
      <path d="M26 96h108a14 14 0 002-27.8A18 18 0 00102 62a16 16 0 00-28 4A14 14 0 0026 96z" fill="#EBF5FF" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />

      {/* Cat */}
      <path d="M48 44L44 26l14 8z" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M80 44l4-18-14 8z" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="2.5" strokeLinejoin="round" />
      <ellipse cx="64" cy="52" rx="20" ry="15" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="2.5" />
      <path d="M51 62c0-8 6-14 13-14s13 6 13 14c-4 3-8 4-13 4s-9-1-13-4z" fill="#FFFFFF" />
      <circle cx="56" cy="50" r="2.6" fill="#1E3A5F" />
      <circle cx="72" cy="50" r="2.6" fill="#1E3A5F" />
      <ellipse cx="50" cy="55" rx="3" ry="1.8" fill="#FFB7D5" />
      <ellipse cx="78" cy="55" rx="3" ry="1.8" fill="#FFB7D5" />

      {/* Small Pie Chart */}
      <circle cx="114" cy="56" r="14" fill="#FFFFFF" stroke="#1E3A5F" strokeWidth="2.4" />
      <path d="M114 56V42a14 14 0 0114 14h-14z" fill="#FFB7D5" stroke="#1E3A5F" strokeWidth="2" />
      <path d="M114 56h14a14 14 0 01-14 14V56z" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="2" />

      {/* Question Mark & Rounded Star */}
      <path d="M126 24c0-2.5 2-4 4-4s3.5 1.5 3.5 3.5c0 2-2.5 2.8-2.5 5" fill="none" stroke="#1E3A5F" strokeWidth="2" strokeLinecap="round" />
      <circle cx="131" cy="32" r="1.2" fill="#1E3A5F" />
      <path d="M26 32l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5L26 32z" fill="#FEF08A" stroke="#1E3A5F" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export function CatCheckmarkSvg() {
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full select-none" aria-hidden="true">
      <path d="M12 28L8 10l16 9z" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="2.8" strokeLinejoin="round" />
      <path d="M44 28l4-18-16 9z" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="2.8" strokeLinejoin="round" />
      <ellipse cx="28" cy="36" rx="20" ry="16" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="2.8" />
      <path d="M16 46c0-8 5-14 12-14s12 6 12 14c-4 3-8 4-12 4s-8-1-12-4z" fill="#FFFFFF" />
      <path d="M19 35c1.5-2.5 4-2.5 5.5 0M32 35c1.5-2.5 4-2.5 5.5 0" fill="none" stroke="#1E3A5F" strokeWidth="2.3" strokeLinecap="round" />
      <ellipse cx="16" cy="40" rx="3" ry="1.8" fill="#FFB7D5" />
      <ellipse cx="40" cy="40" rx="3" ry="1.8" fill="#FFB7D5" />
      <path d="M25 41c1.5 2.5 4.5 2.5 6 0" fill="none" stroke="#1E3A5F" strokeWidth="2" strokeLinecap="round" />
      {/* Green Checkmark Badge held by cat */}
      <circle cx="48" cy="46" r="12" fill="#86EFAC" stroke="#1E3A5F" strokeWidth="2.5" />
      <path d="M42.5 46l3.8 3.8 7.2-7.5" fill="none" stroke="#1E3A5F" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CatMaintenanceSvg() {
  return (
    <svg viewBox="0 0 180 132" className="w-44 h-32 mx-auto select-none" aria-hidden="true">
      {/* Soft Pastel Clouds Behind */}
      <path
        d="M22 114h136a13 13 0 001.5-25.8A18 18 0 00126 80a16 16 0 00-27 4A14 14 0 0066 86a12 12 0 00-44 28z"
        fill="#EBF5FF"
        stroke="#1E3A5F"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M16 42h24a6 6 0 001-11.9A8 8 0 0026 27a6 6 0 00-10 15z"
        fill="#FFF0F6"
        stroke="#1E3A5F"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Twinkle Star & Little Heart */}
      <path
        d="M148 22l2 4.2 4.6.6-3.3 3.2.8 4.6-4.1-2.1-4.1 2.1.8-4.6-3.3-3.2 4.6-.6L148 22z"
        fill="#FEF08A"
        stroke="#1E3A5F"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M34 62s-3.5-2.2-4.6-4.4c-.8-1.6.3-3.4 2-3.4 1 0 1.8.6 2.6 1.4.8-.8 1.6-1.4 2.6-1.4 1.7 0 2.8 1.8 2 3.4-1.1 2.2-4.6 4.4-4.6 4.4z"
        fill="#FFB7D5"
        stroke="#1E3A5F"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />

      {/* Cat Ears peeking beside helmet */}
      <path d="M62 46L54 24l20 11z" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M63 40l-4-9 10 5z" fill="#FFB7D5" />
      <path d="M118 46l8-22-20 11z" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M117 40l4-9-10 5z" fill="#FFB7D5" />

      {/* Cat Body */}
      <ellipse cx="90" cy="96" rx="26" ry="17" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="2.6" />
      <ellipse cx="90" cy="99" rx="14" ry="11" fill="#FFFFFF" />

      {/* Cat Head */}
      <ellipse cx="90" cy="60" rx="31" ry="24" fill="#B8E0F6" stroke="#1E3A5F" strokeWidth="2.6" />
      <path d="M70 76c0-12 9-21 20-21s20 9 20 21c-6 4-13 6-20 6s-14-2-20-6z" fill="#FFFFFF" />

      {/* Cute Yellow Safety Hard Hat */}
      <path
        d="M62 44c2-16 14-25 28-25s26 9 28 25z"
        fill="#FEF08A"
        stroke="#1E3A5F"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <rect x="84" y="19" width="12" height="23" rx="5" fill="#FDE047" stroke="#1E3A5F" strokeWidth="2.2" />
      <path
        d="M56 44h68a4 4 0 010 8H56a4 4 0 010-8z"
        fill="#FDE047"
        stroke="#1E3A5F"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />

      {/* Focused Happy Cat Eyes & Rosy Cheeks */}
      <circle cx="77" cy="61" r="4" fill="#1E3A5F" />
      <circle cx="75.6" cy="59.6" r="1.4" fill="#FFFFFF" />
      <circle cx="103" cy="61" r="4" fill="#1E3A5F" />
      <circle cx="101.6" cy="59.6" r="1.4" fill="#FFFFFF" />
      <ellipse cx="68" cy="68" rx="4.5" ry="2.6" fill="#FFB7D5" />
      <ellipse cx="112" cy="68" rx="4.5" ry="2.6" fill="#FFB7D5" />
      <ellipse cx="90" cy="66" rx="2.2" ry="1.5" fill="#F472B6" />
      <path
        d="M85 70c1.5 2.4 3.5 2.4 5 0 1.5 2.4 3.5 2.4 5 0"
        fill="none"
        stroke="#1E3A5F"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Little Pastel Wrench held in right paw */}
      <g transform="rotate(24 126 88)">
        <rect x="115" y="84" width="24" height="8" rx="4" fill="#FFB7D5" stroke="#1E3A5F" strokeWidth="2.3" />
        <path
          d="M138 80a8 8 0 110 16 8 8 0 01-4-1.1l3.5-4.4a3 3 0 000-5l-3.5-4.4A8 8 0 01138 80z"
          fill="#EBF5FF"
          stroke="#1E3A5F"
          strokeWidth="2.3"
          strokeLinejoin="round"
        />
      </g>
      {/* Cute Paws */}
      <circle cx="70" cy="96" r="7.5" fill="#FFFFFF" stroke="#1E3A5F" strokeWidth="2.4" />
      <circle cx="112" cy="94" r="7.5" fill="#FFFFFF" stroke="#1E3A5F" strokeWidth="2.4" />
    </svg>
  );
}
