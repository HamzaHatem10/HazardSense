import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function ResilientImage({ src, alt, className = '', fallbackLabel }: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-navy/90 to-light-inverse-surface text-on-navy/80 p-3 text-center ${className}`}
      >
        <ShieldAlert className="w-6 h-6 text-safety-orange mb-1 shrink-0" aria-hidden="true" />
        {fallbackLabel && <span className="text-xs font-medium truncate max-w-full">{fallbackLabel}</span>}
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
