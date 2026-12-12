import type { Classification } from '@/lib/engine';

export type MoveBadgeSize = 'board' | 'list';

interface MoveBadgeProps {
  classification: Classification | string;
  size: MoveBadgeSize;
  title?: string;
  className?: string;
}

const BADGE_COLORS: Record<string, string> = {
  Brilliant: '#10D096',
  Great: '#4B9CF5',
  Best: '#62C53A',
  Book: '#D59B63',
  Mistake: '#F8C332',
  Blunder: '#D92B2B',
  Excellent: '#8BCB3F',
  Good: '#32BE7A',
  Okay: '#8392A6',
  Inaccuracy: '#E6B62E',
};

const FALLBACK_SYMBOLS: Record<string, string> = {
  Excellent: '✓',
  Good: '✓',
  Okay: '·',
  Inaccuracy: '?!',
};

export function MoveBadge({ classification, size, title, className = '' }: MoveBadgeProps) {
  const fill = BADGE_COLORS[classification] ?? '#64748B';
  const label = classification === 'Best' ? 'Best Move' : classification === 'Book' ? 'Book Move' : classification;

  return (
    <span
      className={`move-badge move-badge--${size} ${className}`.trim()}
      title={title ?? label}
      role="img"
      aria-label={title ?? label}
    >
      <svg className="move-badge-svg" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        <circle cx="16" cy="16" r="14.8" fill={fill} stroke="#FFFFFF" strokeWidth="2" />
        {classification === 'Best' ? (
          <path
            d="m16 7.8 2.45 5 5.52.8-3.99 3.89.94 5.5L16 20.4l-4.92 2.59.94-5.5-3.99-3.89 5.52-.8L16 7.8Z"
            fill="#FFFFFF"
            stroke="#FFFFFF"
            strokeWidth="0.55"
            strokeLinejoin="round"
          />
        ) : classification === 'Book' ? (
          <g fill="#FFFFFF">
            <path d="M6.7 10.2h5.15c1.63 0 2.83.48 3.45 1.23v11.2c-.68-.7-1.87-1.05-3.45-1.05H6.7V10.2Z" />
            <path d="M25.3 10.2h-5.15c-1.63 0-2.83.48-3.45 1.23v11.2c.68-.7 1.87-1.05 3.45-1.05h5.15V10.2Z" />
            <path d="M15.35 12.1h1.3v10.6h-1.3z" fill={fill} />
          </g>
        ) : classification === 'Brilliant' ? (
          <text className="move-badge-symbol move-badge-symbol--double" x="16" y="21.8">!!</text>
        ) : classification === 'Great' ? (
          <text className="move-badge-symbol" x="16" y="22">!</text>
        ) : classification === 'Mistake' ? (
          <text className="move-badge-symbol" x="16" y="22">?</text>
        ) : classification === 'Blunder' ? (
          <text className="move-badge-symbol move-badge-symbol--double" x="16" y="21.8">??</text>
        ) : (
          <text className={`move-badge-symbol ${classification === 'Inaccuracy' ? 'move-badge-symbol--double' : ''}`} x="16" y="22">
            {FALLBACK_SYMBOLS[classification] ?? '•'}
          </text>
        )}
      </svg>
    </span>
  );
}
