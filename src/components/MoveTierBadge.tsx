import { MOVE_TIER_META, type MoveTier } from '../types/chess';

interface MoveTierBadgeProps {
  tier: MoveTier;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'w-4 h-4 text-[9px]',
  sm: 'w-5 h-5 text-[10px]',
  md: 'w-6 h-6 text-[11px]',
  lg: 'w-7 h-7 text-[12px]',
};

export function MoveTierBadge({ tier, size = 'sm', className = '' }: MoveTierBadgeProps) {
  const meta = MOVE_TIER_META[tier];

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full font-sans font-bold text-white leading-none select-none shrink-0 ${SIZE_CLASSES[size]} ${className}`}
      style={{
        backgroundColor: meta.color,
        letterSpacing: meta.symbol.length > 1 ? '-0.05em' : '0',
      }}
      title={meta.label}
      aria-label={meta.label}
    >
      {meta.symbol}
    </span>
  );
}
