import { useState } from 'react';
import { ChevronUp } from 'lucide-react';
import type { MoveRow } from '@/lib/engine';

type CategoryName = 'Brilliant' | 'Great' | 'Best' | 'Excellent' | 'Good' | 'Book' | 'Inaccuracy' | 'Mistake' | 'Miss' | 'Blunder';
type PlayerColor = 'White' | 'Black';

interface Category {
  name: CategoryName;
  color: string;
  icon: 'brilliant' | 'great' | 'best' | 'excellent' | 'good' | 'book' | 'inaccuracy' | 'mistake' | 'miss' | 'blunder';
}

interface MoveClassificationBreakdownProps {
  moves: MoveRow[];
  onJumpToMove: (category: CategoryName, player?: PlayerColor) => void;
}

const CATEGORIES: Category[] = [
  { name: 'Brilliant', color: '#1AC096', icon: 'brilliant' },
  { name: 'Great', color: '#6A99C7', icon: 'great' },
  { name: 'Best', color: '#81B64C', icon: 'best' },
  { name: 'Excellent', color: '#81B64C', icon: 'excellent' },
  { name: 'Good', color: '#88A86C', icon: 'good' },
  { name: 'Book', color: '#C79B73', icon: 'book' },
  { name: 'Inaccuracy', color: '#F0C132', icon: 'inaccuracy' },
  { name: 'Mistake', color: '#E69138', icon: 'mistake' },
  { name: 'Miss', color: '#F2645A', icon: 'miss' },
  { name: 'Blunder', color: '#E03C31', icon: 'blunder' },
];

function CategoryIcon({ category }: { category: Category }) {
  return (
    <svg className="classification-icon" viewBox="0 0 24 24" role="img" aria-label={`${category.name} icon`}>
      <circle cx="12" cy="12" r="12" fill={category.color} />
      {category.icon === 'best' ? (
        <path d="m12 4.5 2.18 4.42 4.88.71-3.53 3.44.83 4.86L12 15.64l-4.36 2.29.83-4.86-3.53-3.44 4.88-.71L12 4.5Z" fill="#fff" stroke="#fff" strokeWidth=".45" strokeLinejoin="round" />
      ) : category.icon === 'excellent' ? (
        <path d="M8.1 10.3 12 4.7c.56-.8 1.66-.48 1.66.47v3.06h3.27c1.17 0 1.82.93 1.53 2.02l-1.6 6.03a1.8 1.8 0 0 1-1.72 1.34h-4.3c-.72 0-1.34-.25-1.77-.75l-1.28-1.47v-4.4l.31-.7Z" fill="#fff" />
      ) : category.icon === 'good' ? (
        <path d="m5.1 12.3 4.25 4.25 9.55-9.2" fill="none" stroke="#fff" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round" />
      ) : category.icon === 'book' ? (
        <g fill="#fff">
          <path d="M4.2 6.1h5.4c1.1 0 1.9.28 2.4.78v12.4c-.55-.55-1.35-.83-2.4-.83H4.2V6.1Zm15.6 0h-5.4c-1.1 0-1.9.28-2.4.78v12.4c.55-.55 1.35-.83 2.4-.83h5.4V6.1Z" />
          <path d="M11.35 7h1.3v11.7h-1.3z" fill={category.color} />
        </g>
      ) : (
        <text
          x="12"
          y={category.icon === 'brilliant' || category.icon === 'inaccuracy' || category.icon === 'blunder' ? '16.1' : '17'}
          textAnchor="middle"
          className={`classification-icon-text ${category.icon === 'brilliant' || category.icon === 'inaccuracy' || category.icon === 'blunder' ? 'is-double' : ''}`}
        >
          {category.icon === 'brilliant' ? '!!'
            : category.icon === 'great' ? '!'
              : category.icon === 'inaccuracy' ? '?!'
                : category.icon === 'mistake' ? '?'
                  : category.icon === 'miss' ? '×'
                    : '??'}
        </text>
      )}
    </svg>
  );
}

export function MoveClassificationBreakdown({ moves, onJumpToMove }: MoveClassificationBreakdownProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <section className={`classification-breakdown ${collapsed ? 'is-collapsed' : ''}`} aria-label="Move classification breakdown">
      <div className="classification-breakdown-header">
        <strong>Move Classification Breakdown</strong>
        <span>White · Black</span>
      </div>
      <div className={`classification-breakdown-body ${collapsed ? 'is-collapsed' : ''}`}>
        <div className="classification-breakdown-grid" role="table" aria-label="Move counts by classification">
          <div className="classification-breakdown-columns" role="row">
            <span role="columnheader" />
            <span role="columnheader">White</span>
            <span role="columnheader" />
            <span role="columnheader">Black</span>
          </div>
          {CATEGORIES.map((category) => {
            const whiteCount = moves.filter((move) => move.player === 'White' && move.classification === category.name).length;
            const blackCount = moves.filter((move) => move.player === 'Black' && move.classification === category.name).length;
            return (
              <div
                className="classification-breakdown-row"
                key={category.name}
                role="row"
              >
                <button
                  className="classification-row-select"
                  onClick={() => onJumpToMove(category.name)}
                  disabled={whiteCount + blackCount === 0}
                  aria-label={`Jump to next ${category.name} move. White ${whiteCount}, Black ${blackCount}.`}
                />
                <span className="classification-name" role="cell">{category.name}</span>
                <button
                  className="classification-count"
                  style={{ color: category.color }}
                  onClick={() => onJumpToMove(category.name, 'White')}
                  disabled={whiteCount === 0}
                  aria-label={`${whiteCount} White ${category.name} moves`}
                >
                  {whiteCount}
                </button>
                <span className="classification-icon-cell" role="cell"><CategoryIcon category={category} /></span>
                <button
                  className="classification-count"
                  style={{ color: category.color }}
                  onClick={() => onJumpToMove(category.name, 'Black')}
                  disabled={blackCount === 0}
                  aria-label={`${blackCount} Black ${category.name} moves`}
                >
                  {blackCount}
                </button>
              </div>
            );
          })}
        </div>
      </div>
      <button
        className="classification-breakdown-toggle"
        onClick={() => setCollapsed((value) => !value)}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Expand move classification breakdown' : 'Collapse move classification breakdown'}
      >
        <ChevronUp size={17} className={collapsed ? 'is-collapsed' : ''} />
      </button>
    </section>
  );
}
