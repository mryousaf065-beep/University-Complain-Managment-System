interface PortalLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
  tone?: 'dark' | 'light';
}

export function PortalLogo({
  size = 'md',
  showSubtitle = false,
  tone = 'dark',
}: PortalLogoProps) {
  const iconSizes = {
    sm: 'w-8 h-8 rounded-lg',
    md: 'w-9 h-9 rounded-xl',
    lg: 'w-11 h-11 rounded-xl',
  };

  return (
    <div className="inline-flex items-center gap-2.5 min-w-0">
      <div
        className={`${iconSizes[size]} shrink-0 bg-gradient-to-br from-[#6941C6] via-[#9061F9] to-[#21B8A6] flex items-center justify-center shadow-sm shadow-[#6941C6]/25`}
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
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M9 12.1L11.1 14.2L15.4 9.7"
            stroke="#FFBD59"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <div className="min-w-0 leading-tight">
        <div
          className={`font-display font-bold tracking-tight whitespace-nowrap ${
            size === 'lg' ? 'text-lg' : 'text-[15px]'
          } ${tone === 'light' ? 'text-white' : 'text-[#24213A]'}`}
        >
          KUST Campus Care
        </div>
        {showSubtitle && (
          <div
            className={`text-[11px] font-medium truncate ${
              tone === 'light' ? 'text-white/75' : 'text-[#77748B]'
            }`}
          >
            Smart University Complaint Portal
          </div>
        )}
      </div>
    </div>
  );
}
