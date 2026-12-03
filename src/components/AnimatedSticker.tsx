import { useState } from 'react';
import type { AnimatedStickerKey } from '../shared/types.ts';

interface AnimatedStickerProps {
  stickerKey?: AnimatedStickerKey;
  customUrl?: string;
  title?: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-12 h-12',
  md: 'w-16 h-16',
  lg: 'w-24 h-24',
};

export function AnimatedSticker({
  stickerKey = 'dancing-frog',
  customUrl,
  title = 'Sticker animado',
  size = 'md',
}: AnimatedStickerProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (customUrl && !imgFailed) {
    return (
      <img
        src={customUrl}
        alt={title}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${SIZE_CLASSES[size]} rounded-lg object-cover bg-slate-900`}
      />
    );
  }

  const boxClass = `${SIZE_CLASSES[size]} flex items-center justify-center rounded-lg bg-[#161E2E] border border-slate-800 overflow-hidden select-none`;

  switch (stickerKey) {
    case 'dancing-frog':
      return (
        <div className={boxClass} aria-label={title}>
          <svg viewBox="0 0 64 64" className="w-4/5 h-4/5 animate-sticker-bounce">
            <circle cx="32" cy="36" r="18" fill="#10B981" />
            <circle cx="22" cy="20" r="7" fill="#34D399" />
            <circle cx="42" cy="20" r="7" fill="#34D399" />
            <circle cx="22" cy="20" r="3" fill="#0F172A" />
            <circle cx="42" cy="20" r="3" fill="#0F172A" />
            <path d="M22 39 Q32 47 42 39" stroke="#0F172A" strokeWidth="3" fill="none" strokeLinecap="round" />
            <circle cx="19" cy="36" r="2.5" fill="#F472B6" />
            <circle cx="45" cy="36" r="2.5" fill="#F472B6" />
          </svg>
        </div>
      );
    case 'rocket-moon':
      return (
        <div className={boxClass} aria-label={title}>
          <svg viewBox="0 0 64 64" className="w-4/5 h-4/5 animate-sticker-rocket">
            <path d="M32 8 C42 18 44 34 40 44 L24 44 C20 34 22 18 32 8 Z" fill="#F8FAFC" />
            <path d="M32 8 C37 14 40 22 41 28 L23 28 C24 22 27 14 32 8 Z" fill="#10B981" />
            <circle cx="32" cy="33" r="4.5" fill="#0F172A" />
            <path d="M24 38 L16 46 L24 45 Z" fill="#38BDF8" />
            <path d="M40 38 L48 46 L40 45 Z" fill="#38BDF8" />
            <path d="M27 46 L32 57 L37 46 Z" fill="#F59E0B" />
          </svg>
        </div>
      );
    case 'pixel-coins':
      return (
        <div className={boxClass} aria-label={title}>
          <svg viewBox="0 0 64 64" className="w-4/5 h-4/5 animate-sticker-pulse">
            <circle cx="26" cy="28" r="13" fill="#F59E0B" />
            <circle cx="26" cy="28" r="9" fill="#FBBF24" />
            <text x="26" y="33" textAnchor="middle" fontSize="13" fontWeight="bold" fill="#78350F">$</text>
            <circle cx="40" cy="38" r="13" fill="#10B981" />
            <circle cx="40" cy="38" r="9" fill="#34D399" />
            <text x="40" y="43" textAnchor="middle" fontSize="12" fontWeight="bold" fill="#064E3B">₵</text>
          </svg>
        </div>
      );
    case 'hype-train':
      return (
        <div className={boxClass} aria-label={title}>
          <svg viewBox="0 0 64 64" className="w-4/5 h-4/5 animate-sticker-bounce">
            <rect x="12" y="22" width="40" height="22" rx="4" fill="#6366F1" />
            <rect x="16" y="26" width="12" height="9" rx="2" fill="#E0E7FF" />
            <rect x="32" y="26" width="14" height="9" rx="2" fill="#E0E7FF" />
            <circle cx="21" cy="46" r="5" fill="#F59E0B" />
            <circle cx="43" cy="46" r="5" fill="#F59E0B" />
            <path d="M40 16 L46 12 M44 20 L52 17" stroke="#38BDF8" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        </div>
      );
    case 'party-cat':
      return (
        <div className={boxClass} aria-label={title}>
          <svg viewBox="0 0 64 64" className="w-4/5 h-4/5 animate-sticker-pulse">
            <polygon points="18,24 22,12 30,22" fill="#F472B6" />
            <polygon points="46,24 42,12 34,22" fill="#F472B6" />
            <circle cx="32" cy="36" r="16" fill="#E2E8F0" />
            <rect x="20" y="30" width="10" height="6" rx="1.5" fill="#0F172A" />
            <rect x="34" y="30" width="10" height="6" rx="1.5" fill="#0F172A" />
            <line x1="30" y1="33" x2="34" y2="33" stroke="#0F172A" strokeWidth="2" />
            <path d="M28 42 Q32 45 36 42" stroke="#0F172A" strokeWidth="2" fill="none" strokeLinecap="round" />
          </svg>
        </div>
      );
    case 'gg-fireworks':
      return (
        <div className={boxClass} aria-label={title}>
          <svg viewBox="0 0 64 64" className="w-4/5 h-4/5 animate-sticker-bounce">
            <path d="M32 8 L35 20 L48 16 L38 26 L50 32 L38 36 L46 48 L34 40 L32 54 L28 40 L16 48 L24 36 L12 32 L24 26 L14 16 L27 20 Z" fill="#F59E0B" />
            <circle cx="32" cy="31" r="10" fill="#0F172A" />
            <text x="32" y="35" textAnchor="middle" fontSize="11" fontWeight="800" fill="#10B981">GG</text>
          </svg>
        </div>
      );
  }
}
