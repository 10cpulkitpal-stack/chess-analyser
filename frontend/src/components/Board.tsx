import { useMemo } from 'react';
import { Piece } from './Piece';
import { MoveBadge } from './MoveBadge';
import type { BoardTheme } from './boardThemes';
import { parseFenBoard, START_FEN } from '@/lib/engine';
import { qualityClass, uciSquares, squareToGrid } from '@/lib/display';

export interface BoardProps {
  fen: string;
  flipped: boolean;
  theme: BoardTheme;
  playedUci: string | null;
  bestUci: string | null;
  label: string;
  badgeTitle: string;
  /** map of destination coord -> origin coord for sliding animation */
  slides: Map<string, string>;
  boardRef?: React.Ref<HTMLDivElement>;
}

function gridToVisual(file: number, rank: number, flipped: boolean) {
  return {
    col: flipped ? 7 - file : file,
    row: flipped ? 7 - rank : rank,
  };
}

export function Board({
  fen,
  flipped,
  theme,
  playedUci,
  bestUci,
  label,
  badgeTitle,
  slides,
  boardRef,
}: BoardProps) {
  const grid = useMemo(() => parseFenBoard(fen || START_FEN), [fen]);

  const [playedFrom, playedTo] = uciSquares(playedUci);
  const [bestFrom, bestTo] = uciSquares(bestUci);
  const showBest = Boolean(bestUci && bestUci !== playedUci);
  const labelClass = label ? qualityClass(label) : '';

  const squares: React.ReactNode[] = [];
  for (let vRow = 0; vRow < 8; vRow++) {
    for (let vCol = 0; vCol < 8; vCol++) {
      const rank = flipped ? 7 - vRow : vRow;
      const file = flipped ? 7 - vCol : vCol;
      const coord = `${String.fromCharCode(97 + file)}${8 - rank}`;
      const isDark = (file + rank) % 2 === 1;
      const piece = grid[rank][file];

      const classes = [isDark ? 'square dark' : 'square light'];
      if (coord === playedFrom) classes.push('move-from');
      if (coord === playedTo) {
        classes.push('move-to');
      }
      if (labelClass && (coord === playedFrom || coord === playedTo)) classes.push(labelClass);
      if (showBest && coord === bestFrom) classes.push('best-from');
      if (showBest && coord === bestTo) classes.push('best-to');

      let slideOffset = '';
      if (piece && slides.has(coord)) {
        const originGrid = squareToGrid(slides.get(coord)!);
        if (originGrid) {
          const originVis = gridToVisual(originGrid.file, originGrid.rank, flipped);
          slideOffset = `translate(${(originVis.col - vCol) * 100}%, ${(originVis.row - vRow) * 100}%)`;
        }
      }

      squares.push(
        <div key={coord} className={classes.join(' ')} data-square={coord}>
          {piece && (
            <span
              className="piece"
              style={slideOffset ? { transform: slideOffset } : undefined}
              data-slide={slideOffset ? '1' : undefined}
            >
              <Piece piece={piece} />
            </span>
          )}
          {vCol === 0 && <span className={`coord rank-coord ${isDark ? 'on-dark' : 'on-light'}`}>{8 - rank}</span>}
          {vRow === 7 && <span className={`coord file-coord ${isDark ? 'on-dark' : 'on-light'}`}>{String.fromCharCode(97 + file)}</span>}
          {coord === playedTo && label && (
            <MoveBadge
              classification={label}
              size="board"
              title={badgeTitle}
              className={`square-label ${vRow === 0 ? 'edge-top' : ''} ${vCol === 7 ? 'edge-right' : ''}`}
            />
          )}
        </div>,
      );
    }
  }

  const arrow = (() => {
    if (!showBest) return null;
    const fromG = squareToGrid(bestFrom);
    const toG = squareToGrid(bestTo);
    if (!fromG || !toG) return null;
    const a = gridToVisual(fromG.file, fromG.rank, flipped);
    const b = gridToVisual(toG.file, toG.rank, flipped);
    const ax = a.col * 100 + 50;
    const ay = a.row * 100 + 50;
    const bx = b.col * 100 + 50;
    const by = b.row * 100 + 50;
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const ex = bx - (dx / len) * 20;
    const ey = by - (dy / len) * 20;
    return (
      <svg className="best-arrow-overlay" viewBox="0 0 800 800" aria-hidden="true">
        <defs>
          <marker id="best-arrow-head" markerWidth="6" markerHeight="6" refX="4.2" refY="3" orient="auto">
            <path d="M0,0.4 L0,5.6 L5.8,3 z" fill="rgba(251, 191, 36, 0.95)" />
          </marker>
        </defs>
        <path
          className="best-arrow-line"
          d={`M${ax} ${ay} L${ex} ${ey}`}
          markerEnd="url(#best-arrow-head)"
        />
      </svg>
    );
  })();

  return (
    <div
      ref={boardRef}
      className="chessboard"
      style={{
        '--sq-light': theme.light,
        '--sq-dark': theme.dark,
        '--coord-light': theme.lightCoord,
        '--coord-dark': theme.darkCoord,
        '--board-glow': theme.glow,
      } as React.CSSProperties}
      role="img"
      aria-label="Chess board"
    >
      {squares}
      {arrow}
    </div>
  );
}
