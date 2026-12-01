import React from 'react';

export interface LogoProps {
  variant?: 'full' | 'mark' | 'on-dark';
  size?: 'sm' | 'md' | 'lg';
  subtitle?: string;
  src?: string;
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-14 w-14',
};

export const Logo: React.FC<LogoProps> = ({
  variant = 'full',
  size = 'md',
  subtitle = 'PP. Wahyu Hidayatul Islam',
  src = '/logo-mywhi.png',
  className = '',
}) => {
  const isOnDark = variant === 'on-dark';
  const imgClass = `${SIZE_MAP[size]} rounded-xl object-cover shadow-sm shrink-0`;

  if (variant === 'mark') {
    return (
      <img
        src={src || '/logo-mywhi.png'}
        alt="Logo MyWHI"
        className={`${imgClass} ${className}`}
      />
    );
  }

  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      <img src={src || '/logo-mywhi.png'} alt="Logo MyWHI" className={imgClass} />
      <div className="min-w-0 leading-tight">
        <div
          className={`font-extrabold tracking-tight ${
            size === 'lg' ? 'text-xl' : size === 'sm' ? 'text-sm' : 'text-base'
          } ${isOnDark ? 'text-white' : 'text-tertiary'}`}
        >
          My<span className={isOnDark ? 'text-secondary' : 'text-primary'}>WHI</span>
        </div>
        {subtitle && (
          <div
            className={`truncate text-xs font-medium ${
              isOnDark ? 'text-white/80' : 'text-muted'
            }`}
          >
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
};
