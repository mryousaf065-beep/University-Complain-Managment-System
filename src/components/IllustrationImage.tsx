import { useState } from 'react';
import { Sparkles } from 'lucide-react';

interface IllustrationImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function IllustrationImage({
  src,
  alt,
  className = '',
  fallbackTitle = 'KUST Campus Care',
}: IllustrationImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F3EEFF] via-white to-[#E6FAF7] text-[#6941C6] p-6 text-center ${className}`}
      >
        <div className="w-11 h-11 rounded-2xl bg-[#6941C6]/10 flex items-center justify-center mb-2.5">
          <Sparkles className="w-5 h-5 text-[#6941C6]" />
        </div>
        <span className="font-display text-sm font-semibold text-[#24213A]">
          {fallbackTitle}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
