import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
  hoverable?: boolean;
}

const PADDING_MAP = {
  none: '',
  sm: 'p-3.5',
  md: 'p-5',
  lg: 'p-6',
};

export const Card: React.FC<CardProps> = ({
  padding = 'md',
  hoverable = false,
  className = '',
  children,
  ...props
}) => {
  return (
    <div
      className={`bg-card border border-line rounded-card shadow-card ${
        PADDING_MAP[padding]
      } ${hoverable ? 'transition-shadow hover:shadow-floating' : ''} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

export interface MetricTileProps {
  label: string;
  value: React.ReactNode;
  sublabel?: string;
  icon: React.ReactNode;
  trend?: { text: string; tone?: 'positive' | 'negative' | 'neutral' };
  onClick?: () => void;
  className?: string;
}

export const MetricTile: React.FC<MetricTileProps> = ({
  label,
  value,
  sublabel,
  icon,
  trend,
  onClick,
  className = '',
}) => {
  const trendColor =
    trend?.tone === 'positive'
      ? 'text-success-text'
      : trend?.tone === 'negative'
        ? 'text-critical'
        : 'text-muted';

  const Comp = onClick ? 'button' : 'div';

  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`w-full text-left bg-card border border-line rounded-card p-4 shadow-card flex items-start gap-3.5 ${
        onClick
          ? 'hover:border-primary/50 hover:shadow-floating transition-all cursor-pointer focus:outline-none focus:ring-4 focus:ring-secondary/25'
          : ''
      } ${className}`}
    >
      <div className="h-11 w-11 rounded-base bg-hover text-primary flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-muted truncate">{label}</p>
        <div className="mt-1 text-xl font-extrabold text-ink tracking-tight truncate">
          {value}
        </div>
        {(sublabel || trend) && (
          <div className="mt-1 flex items-center gap-2 text-xs">
            {trend && <span className={`font-semibold ${trendColor}`}>{trend.text}</span>}
            {sublabel && <span className="text-muted truncate">{sublabel}</span>}
          </div>
        )}
      </div>
    </Comp>
  );
};

export interface HeroCardProps {
  title: string;
  subtitle?: string;
  badge?: string;
  action?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

export const HeroCard: React.FC<HeroCardProps> = ({
  title,
  subtitle,
  badge,
  action,
  children,
  className = '',
}) => {
  return (
    <div
      className={`relative overflow-hidden rounded-hero bg-gradient-to-br from-primary to-tertiary text-white p-6 shadow-floating ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-secondary/20 blur-2xl"
      />
      <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1.5">
          {badge && (
            <span className="inline-flex items-center rounded-full bg-secondary px-3 py-0.5 text-xs font-bold text-tertiary">
              {badge}
            </span>
          )}
          <h2 className="text-xl md:text-2xl font-extrabold tracking-tight">
            {title}
          </h2>
          {subtitle && (
            <p className="text-sm text-white/85 max-w-2xl">{subtitle}</p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children && <div className="relative z-10 mt-5">{children}</div>}
    </div>
  );
};

export interface SectionHeaderProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  description,
  action,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between ${className}`}
    >
      <div>
        <h3 className="text-base md:text-lg font-bold text-tertiary tracking-tight">
          {title}
        </h3>
        {description && <p className="text-xs md:text-sm text-muted">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};
