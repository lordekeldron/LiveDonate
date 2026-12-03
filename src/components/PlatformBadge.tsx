import type { Platform } from '../shared/types.ts';

interface PlatformBadgeProps {
  platform: Platform | 'crypto' | 'pix';
}

const CONFIG: Record<Platform | 'crypto' | 'pix', { label: string; colorClass: string; dotColor: string }> = {
  twitch: {
    label: 'Twitch',
    colorClass: 'text-[#A970FF]',
    dotColor: 'bg-[#9146FF]',
  },
  kick: {
    label: 'Kick',
    colorClass: 'text-[#53FC18]',
    dotColor: 'bg-[#53FC18]',
  },
  youtube: {
    label: 'YouTube',
    colorClass: 'text-[#FF4E6A]',
    dotColor: 'bg-[#FF0033]',
  },
  crypto: {
    label: 'Stablecoin',
    colorClass: 'text-emerald-400',
    dotColor: 'bg-emerald-400',
  },
  pix: {
    label: 'Pix',
    colorClass: 'text-teal-300',
    dotColor: 'bg-teal-400',
  },
};

export function PlatformLabel({ platform }: PlatformBadgeProps) {
  const item = CONFIG[platform];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${item.colorClass} whitespace-nowrap shrink-0`}>
      <span className={`w-1.5 h-1.5 rounded-xs ${item.dotColor}`} aria-hidden="true" />
      {item.label}
    </span>
  );
}
