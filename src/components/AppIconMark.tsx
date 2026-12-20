interface AppIconMarkProps {
  size?: number;
  className?: string;
}

/**
 * Geometric app emblem: minimal museum arch + integrated downward arrow.
 */
export function AppIconMark({ size = 56, className = '' }: AppIconMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Appleseum icon"
    >
      <defs>
        <linearGradient id="appleseumBg" x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0066CC" />
          <stop offset="100%" stopColor="#004499" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="url(#appleseumBg)" />
      {/* Classical arch cornice */}
      <rect x="14" y="15" width="36" height="4.5" rx="1.5" fill="#FFFFFF" />
      {/* Left & right arch columns */}
      <path
        d="M17 21H23.5V48.5H17V21ZM40.5 21H47V48.5H40.5V21Z"
        fill="#FFFFFF"
      />
      {/* Arch bridge */}
      <path
        d="M23.5 21H40.5V29C40.5 24.3056 36.6944 20.5 32 20.5C27.3056 20.5 23.5 24.3056 23.5 29V21Z"
        fill="#FFFFFF"
      />
      {/* Base plinths */}
      <rect x="14.5" y="46.5" width="11.5" height="3.5" rx="1" fill="#FFFFFF" />
      <rect x="38" y="46.5" width="11.5" height="3.5" rx="1" fill="#FFFFFF" />
      {/* Downward arrow inside the arch */}
      <path
        d="M32 27.5V43.5M32 43.5L26 37.5M32 43.5L38 37.5"
        stroke="#FFFFFF"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
