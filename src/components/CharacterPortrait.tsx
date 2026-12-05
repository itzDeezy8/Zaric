import React, { useEffect, useState } from 'react';

export interface CharacterPortraitProps {
  name: string;
  src?: string;
  accentHex?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'full';
  className?: string;
  roundedClass?: string;
}

const SIZE_CLASSES: Record<NonNullable<CharacterPortraitProps['size']>, string> = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-12 h-12 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-24 h-24 text-2xl',
  full: 'w-full h-full text-3xl',
};

function sanitizeHex(hex?: string): string {
  if (!hex || typeof hex !== 'string') return '#f59e0b';
  const cleaned = hex.trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(cleaned) ? cleaned : '#f59e0b';
}

export const CharacterPortrait: React.FC<CharacterPortraitProps> = ({
  name,
  src,
  accentHex,
  size = 'md',
  className = '',
  roundedClass = 'rounded-xl',
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const accent = sanitizeHex(accentHex);
  const initial = (name || 'Z').trim().charAt(0).toUpperCase() || 'Z';
  const sizeClass = SIZE_CLASSES[size];

  const showImg = Boolean(src && src.trim() && !imgError);

  return (
    <div
      className={`relative overflow-hidden shrink-0 select-none border border-[#2b2b40] bg-[#12121e] flex items-center justify-center ${sizeClass} ${roundedClass} ${className}`}
      style={{
        background: showImg
          ? '#12121e'
          : `radial-gradient(circle at 30% 25%, ${accent}44 0%, #141422 68%, #0a0a12 100%)`,
      }}
      title={name}
    >
      {showImg ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <div className="relative w-full h-full flex items-center justify-center">
          <svg
            viewBox="0 0 64 64"
            className="absolute inset-0 w-full h-full opacity-35"
            aria-hidden="true"
          >
            <polygon
              points="32,4 58,20 58,44 32,60 6,44 6,20"
              fill="none"
              stroke={accent}
              strokeWidth="1.5"
            />
            <circle cx="32" cy="32" r="14" fill="none" stroke={accent} strokeWidth="1" strokeDasharray="3 3" />
          </svg>
          <span
            className="relative font-semibold tracking-tight"
            style={{ color: accent }}
          >
            {initial}
          </span>
        </div>
      )}
    </div>
  );
};
