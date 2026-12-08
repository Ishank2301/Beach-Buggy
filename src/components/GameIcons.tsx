import { PowerUpType } from '../game/types';

export function TikiBuggyTitleLockup() {
  return (
    <svg
      viewBox="0 0 420 142"
      className="w-[310px] sm:w-[390px] h-auto drop-shadow-[0_8px_18px_rgba(24,12,6,0.48)]"
      role="img"
      aria-label="Tiki Buggy"
    >
      {/* Rising tropical sun crest behind lettering */}
      <circle cx="96" cy="54" r="42" fill="#ffc83d" opacity="0.94" />
      <circle cx="96" cy="54" r="33" fill="#ff9f1c" opacity="0.6" />
      {/* Sun rays */}
      <g stroke="#ffe58f" strokeWidth="3.5" strokeLinecap="round" opacity="0.88">
        <line x1="96" y1="4" x2="96" y2="14" />
        <line x1="56" y1="16" x2="64" y2="23" />
        <line x1="136" y1="16" x2="128" y2="23" />
        <line x1="38" y1="48" x2="49" y2="49" />
        <line x1="154" y1="48" x2="143" y2="49" />
      </g>

      {/* Stylized palm frond silhouette arching from left */}
      <path
        d="M36 96 C40 62, 54 38, 76 26 C64 42, 60 64, 58 96 Z"
        fill="#1e5128"
      />
      <path
        d="M54 34 C34 22, 16 28, 6 44 C22 39, 38 40, 52 47 Z"
        fill="#2da44e"
      />
      <path
        d="M58 29 C72 12, 94 11, 112 22 C93 22, 76 28, 64 40 Z"
        fill="#2da44e"
      />

      {/* Carved teak surfboard backing plaque */}
      <path
        d="M22 86 C64 68, 326 66, 398 84 C384 114, 344 128, 206 130 C82 132, 34 116, 22 86 Z"
        fill="#3b2012"
        stroke="#f3b664"
        strokeWidth="4"
      />
      <path
        d="M38 89 C80 76, 316 74, 382 88"
        fill="none"
        stroke="#ff6b35"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.7"
      />

      {/* Primary bold layered title typography: TIKI */}
      <text
        x="72"
        y="74"
        fontFamily="Outfit, sans-serif"
        fontWeight="900"
        fontSize="60"
        letterSpacing="2"
        fill="#fff7e6"
        stroke="#241208"
        strokeWidth="11"
        paintOrder="stroke fill"
      >
        TIKI
      </text>
      <text
        x="72"
        y="74"
        fontFamily="Outfit, sans-serif"
        fontWeight="900"
        fontSize="60"
        letterSpacing="2"
        fill="#ffd166"
      >
        TIKI
      </text>

      {/* Secondary bold title typography: BUGGY */}
      <text
        x="48"
        y="120"
        fontFamily="Outfit, sans-serif"
        fontWeight="900"
        fontSize="56"
        letterSpacing="3"
        fill="#ff6b35"
        stroke="#241208"
        strokeWidth="10"
        paintOrder="stroke fill"
      >
        BUGGY
      </text>

      {/* Carved Tiki totem emblem on right */}
      <g transform="translate(324, 24)">
        <rect x="6" y="4" width="42" height="54" rx="8" fill="#5c2f16" stroke="#241208" strokeWidth="4" />
        <rect x="12" y="12" width="30" height="7" rx="2" fill="#f3b664" />
        <circle cx="19" cy="28" r="5" fill="#ffd166" stroke="#241208" strokeWidth="2" />
        <circle cx="35" cy="28" r="5" fill="#ffd166" stroke="#241208" strokeWidth="2" />
        <rect x="15" y="41" width="24" height="9" rx="3" fill="#fff7e6" stroke="#241208" strokeWidth="2" />
        <line x1="23" y1="41" x2="23" y2="50" stroke="#241208" strokeWidth="2" />
        <line x1="31" y1="41" x2="31" y2="50" stroke="#241208" strokeWidth="2" />
      </g>
    </svg>
  );
}

export function CoinSvg({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#ffb703" stroke="#2a160b" strokeWidth="2.2" />
      <circle cx="12" cy="12" r="6.8" fill="#ffd166" stroke="#c97a00" strokeWidth="1.2" />
      <path d="M12 7.5 L14.8 12 L12 16.5 L9.2 12 Z" fill="#fff3c4" stroke="#b45309" strokeWidth="1" />
    </svg>
  );
}

export function PowerUpIconSvg({
  type,
  className = 'w-10 h-10',
}: {
  type: PowerUpType;
  className?: string;
}) {
  if (type === 'nitro') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path
          d="M17 3 C21 9, 25 13, 24 20 C23.5 25, 19.5 29, 15.5 29 C10.5 29, 7.5 25, 8 19.5 C8.3 15.5, 11 13, 12.5 10 C12.8 13, 14.5 14, 15 12 C16 9, 16 6, 17 3 Z"
          fill="#ff5a2c"
          stroke="#241208"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M16 14 C18.5 17, 20 20, 19.2 23.5 C18.6 26, 16.8 27.2, 15.2 27.2 C13 27.2, 11.8 25.4, 12 22.8 C12.2 20, 14.4 17.6, 16 14 Z"
          fill="#ffd166"
        />
      </svg>
    );
  }
  if (type === 'shield') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path
          d="M16 3 L27 7.5 V15.5 C27 22.2, 22.2 27, 16 29.5 C9.8 27, 5 22.2, 5 15.5 V7.5 Z"
          fill="#22d3ee"
          stroke="#162936"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M16 7 L23 10 V15.5 C23 20.1, 19.9 23.4, 16 25.2 C12.1 23.4, 9 20.1, 9 15.5 V10 Z"
          fill="#a5f3fc"
          opacity="0.7"
        />
      </svg>
    );
  }
  if (type === 'coconut') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path
          d="M6 10 C10 4, 20 4, 26 9"
          fill="none"
          stroke="#ff9f1c"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="16" cy="17" r="10.5" fill="#6b3416" stroke="#241208" strokeWidth="2.4" />
        <circle cx="13" cy="14" r="1.9" fill="#241208" />
        <circle cx="18.5" cy="13.5" r="1.9" fill="#241208" />
        <circle cx="16" cy="18.5" r="1.9" fill="#241208" />
        <path d="M22 9 L28 5 L25 12 Z" fill="#ffd166" stroke="#241208" strokeWidth="1.5" />
      </svg>
    );
  }
  // crabtrap
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <ellipse cx="16" cy="19" rx="9.5" ry="6.5" fill="#e63946" stroke="#241208" strokeWidth="2.4" />
      <path d="M8 15 C5 10, 8 6, 12 9" fill="none" stroke="#ff6b35" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M24 15 C27 10, 24 6, 20 9" fill="none" stroke="#ff6b35" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="13" cy="13" r="1.8" fill="#fff7e6" stroke="#241208" strokeWidth="1.4" />
      <circle cx="19" cy="13" r="1.8" fill="#fff7e6" stroke="#241208" strokeWidth="1.4" />
    </svg>
  );
}

export function TrophySvg({
  rank,
  className = 'w-12 h-12',
}: {
  rank: number;
  className?: string;
}) {
  const fill = rank === 1 ? '#ffd166' : rank === 2 ? '#e2e8f0' : rank === 3 ? '#e08e45' : '#94a3b8';
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path
        d="M11 7 H29 V17 C29 22.8, 25 26.5, 20 26.5 C15 26.5, 11 22.8, 11 17 Z"
        fill={fill}
        stroke="#241208"
        strokeWidth="2.5"
      />
      <path d="M11 10 H6 C6 15, 7.5 18.5, 11 18.5" fill="none" stroke={fill} strokeWidth="3" />
      <path d="M29 10 H34 C34 15, 32.5 18.5, 29 18.5" fill="none" stroke={fill} strokeWidth="3" />
      <rect x="17.5" y="26" width="5" height="6" fill={fill} stroke="#241208" strokeWidth="2" />
      <rect x="12" y="31.5" width="16" height="4.5" rx="1.5" fill="#5c2f16" stroke="#241208" strokeWidth="2" />
    </svg>
  );
}
