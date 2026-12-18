interface BrandLogoProps {
  className?: string;
  onDark?: boolean;
}

export function BrandLogo({ className = 'h-12 w-auto', onDark = false }: BrandLogoProps) {
  return (
    <img
      src="/assets/aistudio/logo_ed36e3d3.svg"
      alt="HazardSense — AI-Powered Real-Time Safety Monitoring"
      referrerPolicy="no-referrer"
      className={`object-contain select-none ${onDark ? 'brightness-0 invert' : ''} ${className}`}
    />
  );
}
