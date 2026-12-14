import { useState } from 'react';

export const KUST_OFFICIAL_LOGO_URL = 'https://admissions.kohat.edu.pk/img/logo.gif';
export const KUST_LOCAL_LOGO_FALLBACK = '/kust-logo.gif';

interface PortalLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
  subtitleText?: string;
  hideSubtitleOnXs?: boolean;
  tone?: 'dark' | 'light';
  variant?: 'portal' | 'kust';
}

export function PortalLogo({
  size = 'md',
  showSubtitle = false,
  subtitleText = 'Kohat University of Science & Technology',
  hideSubtitleOnXs = false,
  tone = 'dark',
}: PortalLogoProps) {
  const [srcStage, setSrcStage] = useState<'remote' | 'local' | 'svg'>('remote');

  const boxSizes = {
    sm: 'w-8 h-8',
    md: 'w-9 h-9 sm:w-10 sm:h-10',
    lg: 'w-11 h-11 sm:w-12 sm:h-12',
  };

  const titleSizes = {
    sm: 'text-sm',
    md: 'text-[14px] sm:text-base',
    lg: 'text-base sm:text-xl',
  };

  const handleImageError = () => {
    setSrcStage((prev) => (prev === 'remote' ? 'local' : 'svg'));
  };

  return (
    <div className="inline-flex items-center gap-2.5 sm:gap-3 min-w-0 max-w-full">
      {srcStage !== 'svg' ? (
        <img
          src={srcStage === 'remote' ? KUST_OFFICIAL_LOGO_URL : KUST_LOCAL_LOGO_FALLBACK}
          alt="Kohat University of Science & Technology Official Emblem"
          referrerPolicy="no-referrer"
          onError={handleImageError}
          className={`${boxSizes[size]} rounded-full object-contain bg-white border ${
            tone === 'light' ? 'border-white/30' : 'border-[#E2E8F0]'
          } p-0.5 shrink-0`}
        />
      ) : (
        <div
          aria-label="KUST Emblem"
          className={`${boxSizes[size]} rounded-full shrink-0 bg-[#0B4F32] border border-[#D97706]/60 flex items-center justify-center shadow-xs`}
        >
          <svg
            viewBox="0 0 24 24"
            className="w-5 h-5 text-white"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M12 2.75L19.5 6.2V11.8C19.5 16.35 16.3 20.15 12 21.25C7.7 20.15 4.5 16.35 4.5 11.8V6.2L12 2.75Z"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path
              d="M9 12.1L11.1 14.2L15.4 9.7"
              stroke="#D97706"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}

      <div className="min-w-0 leading-tight">
        <div
          className={`font-display font-bold tracking-[-0.02em] truncate ${titleSizes[size]} ${
            tone === 'light' ? 'text-white' : 'text-[#0F172A]'
          }`}
        >
          KUST Campus Care
        </div>
        {showSubtitle && (
          <div
            className={`text-[10px] sm:text-[11px] font-medium truncate ${
              hideSubtitleOnXs ? 'hidden min-[400px]:block' : ''
            } ${tone === 'light' ? 'text-white/80' : 'text-[#475569]'}`}
          >
            {subtitleText}
          </div>
        )}
      </div>
    </div>
  );
}
