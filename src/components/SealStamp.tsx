import React from 'react';
import { BadgeCheck, ShieldCheck } from 'lucide-react';
import { shortHash } from '../utils/crypto';

interface WaxSealProps {
  variant?: 'dashed' | 'jagged' | 'verified-badge';
  label?: string;
  subLabel?: string;
  hash?: string;
  timestamp?: string;
  size?: 'sm' | 'md';
  className?: string;
}

const JAGGED_SEAL_PATH =
  'M60 4 L69 11 L80 8 L86 18 L97 19 L99 30 L109 35 L107 46 L115 54 L109 64 L114 75 L105 82 L106 93 L95 96 L92 107 L81 106 L74 115 L64 110 L54 116 L46 108 L35 111 L30 101 L19 100 L18 89 L8 84 L11 73 L4 64 L10 54 L6 43 L15 36 L14 25 L25 22 L28 11 L39 12 L46 4 L56 9 Z';

export const SealStamp: React.FC<WaxSealProps> = ({
  variant = 'dashed',
  label = 'IIC Sealed',
  subLabel = 'DRAFT 1',
  hash = '9f4c...8a2e',
  timestamp = '18 Dec 2026',
  size = 'md',
  className = '',
}) => {
  if (variant === 'jagged') {
    const dim = size === 'sm' ? 'w-24 h-24' : 'w-32 h-32';
    return (
      <div className={`relative ${dim} flex items-center justify-center seal-stamp-in ${className}`}>
        <svg
          viewBox="0 0 120 120"
          className="w-full h-full text-ink dark:text-electric-violet"
          aria-hidden="true"
        >
          <path d={JAGGED_SEAL_PATH} fill="currentColor" />
          <circle
            cx="60"
            cy="60"
            r="42"
            fill="none"
            stroke="#FF6B4A"
            strokeWidth="2.5"
            strokeDasharray="4 3"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-lime dark:text-white text-center px-2">
          <ShieldCheck className={size === 'sm' ? 'w-4 h-4' : 'w-6 h-6'} />
          <span className="font-mono text-[11px] font-semibold tracking-wider mt-0.5 leading-none">
            {label}
          </span>
          <span className="font-mono text-[9px] opacity-90 mt-1">{subLabel}</span>
        </div>
      </div>
    );
  }

  if (variant === 'verified-badge') {
    return (
      <div className={`relative w-24 h-24 flex items-center justify-center seal-stamp-in ${className}`}>
        <svg
          viewBox="0 0 120 120"
          className="w-full h-full text-ink dark:text-electric-violet"
          aria-hidden="true"
        >
          <path d={JAGGED_SEAL_PATH} fill="currentColor" />
          <circle
            cx="60"
            cy="60"
            r="42"
            fill="none"
            stroke="#FF6B4A"
            strokeWidth="2.5"
            strokeDasharray="4 3"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-lime dark:text-white text-center px-2">
          <BadgeCheck className="w-5 h-5" />
          <span className="font-mono text-[9px] font-semibold tracking-wider leading-tight mt-0.5">
            VERIFIED
            <br />
            BY IIC
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`shrink-0 w-36 h-36 rounded-full bg-spark-coral-tint dark:bg-dark-secondary-container border-4 border-dashed border-spark-coral flex flex-col items-center justify-center text-center p-3 shadow-sm seal-stamp-in ${className}`}
    >
      <BadgeCheck className="w-6 h-6 text-light-on-secondary-container dark:text-dark-on-secondary-container mb-0.5" />
      <span className="font-label text-[11px] font-bold text-light-on-secondary-container dark:text-dark-on-secondary-container uppercase tracking-wider">
        {label}
      </span>
      <span className="font-mono text-xs font-medium text-ink dark:text-dark-on-surface mt-1 tabular-nums">
        {shortHash(hash)}
      </span>
      <span className="font-mono text-[11px] text-ink-muted dark:text-dark-on-surface-variant tabular-nums">
        {timestamp}
      </span>
    </div>
  );
};
