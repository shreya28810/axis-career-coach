import React from 'react';

interface AxisLogoProps {
  variant?: 'light' | 'dark';
  showTagline?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function AxisLogo({
  variant = 'dark',
  showTagline = false,
  size = 'md',
}: AxisLogoProps) {
  const iconDim = size === 'sm' ? 28 : size === 'lg' ? 42 : 34;
  const wordmarkClass =
    size === 'sm'
      ? 'text-lg tracking-[0.14em]'
      : size === 'lg'
      ? 'text-3xl tracking-[0.16em]'
      : 'text-xl tracking-[0.15em]';

  const isLightOnDark = variant === 'light';
  const primaryStroke = isLightOnDark ? '#F8FAFC' : '#0B192C';
  const accentStroke = isLightOnDark ? '#2DD4BF' : '#0D9488';

  return (
    <div className="inline-flex items-center gap-3 select-none">
      <svg
        width={iconDim}
        height={iconDim}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1.5"
          y="1.5"
          width="37"
          height="37"
          rx="9"
          stroke={isLightOnDark ? 'rgba(255,255,255,0.16)' : 'rgba(11,25,44,0.14)'}
          strokeWidth="1.5"
          fill={isLightOnDark ? 'rgba(255,255,255,0.04)' : '#FFFFFF'}
        />
        {/* Ascending career trajectory stroke with forward chevron tip */}
        <path
          d="M10.5 29.5L28.5 11.5"
          stroke={accentStroke}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M22.5 11.5H28.5V17.5"
          stroke={accentStroke}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Intersecting foundational path */}
        <path
          d="M11.5 11.5L28.5 28.5"
          stroke={primaryStroke}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        {/* Focal intersection axis point */}
        <circle
          cx="20"
          cy="20"
          r="2.4"
          fill={isLightOnDark ? '#0B192C' : '#FFFFFF'}
          stroke={accentStroke}
          strokeWidth="1.8"
        />
      </svg>

      <div className="min-w-0">
        <div
          className={`font-display font-extrabold leading-none whitespace-nowrap ${wordmarkClass} ${
            isLightOnDark ? 'text-white' : 'text-[#0B192C]'
          }`}
        >
          AXIS
        </div>
        {showTagline && (
          <p
            className={`mt-1 text-xs leading-snug ${
              isLightOnDark ? 'text-slate-300' : 'text-slate-600'
            }`}
          >
            Assess. eXplore. Improve. Succeed.
          </p>
        )}
      </div>
    </div>
  );
}
