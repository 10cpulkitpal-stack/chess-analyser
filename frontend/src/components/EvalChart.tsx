import { useEffect, useRef, useState } from 'react';
import type { MoveRow } from '@/lib/engine';
import { displayEval, oppositeScore } from '@/lib/display';

interface ChartPoint {
  x: number;
  y: number;
}

function whiteWinFactor(score: { centipawns: number; mate_in: number | null } | null | undefined): number {
  if (!score) return 0.5;
  if (score.mate_in !== null && score.mate_in !== undefined) {
    return score.mate_in > 0 ? 0.96 : 0.04;
  }
  return 1 / (1 + Math.exp(-0.004 * score.centipawns));
}

function buildSmoothAreaPath(points: ChartPoint[], height: number): string {
  if (!points.length) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M0,${p.y.toFixed(2)} L${p.x.toFixed(2)},${p.y.toFixed(2)} L${p.x.toFixed(2)},${height} L0,${height} Z`;
  }
  const clampY = (y: number) => Math.max(2, Math.min(height - 2, y));
  let d = `M${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`;
  const tension = 0.22;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = clampY(p1.y + (p2.y - p0.y) * tension);
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = clampY(p2.y - (p3.y - p1.y) * tension);
    d += ` C${cp1x.toFixed(2)},${cp1y.toFixed(2)} ${cp2x.toFixed(2)},${cp2y.toFixed(2)} ${p2.x.toFixed(2)},${p2.y.toFixed(2)}`;
  }
  const last = points[points.length - 1];
  d += ` L${last.x.toFixed(2)},${height} L0,${height} Z`;
  return d;
}

export function EvalChart({
  rows,
  currentPly,
  onSeek,
}: {
  rows: MoveRow[];
  currentPly: number;
  onSeek: (ply: number) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const W = 600;
  const H = 110;

  const points: ChartPoint[] = (() => {
    if (!rows.length) return [];
    const first = rows[0];
    const startScore = first.player === 'White'
      ? first.evaluation_before
      : oppositeScore(first.evaluation_before);
    const scores = [
      startScore ?? { centipawns: 0, mate_in: null },
      ...rows.map((r) => {
        const sc = r.player === 'White' ? r.evaluation_after : oppositeScore(r.evaluation_after);
        return sc ?? { centipawns: 0, mate_in: null };
      }),
    ];
    return scores.map((sc, i) => ({
      x: (i / (scores.length - 1 || 1)) * W,
      y: H - whiteWinFactor(sc) * H,
    }));
  })();

  const currentPoint = points[Math.min(currentPly, points.length - 1)] ?? { x: 0, y: H / 2 };

  const markers = rows.map((r, i) => {
    if (!['Inaccuracy', 'Mistake', 'Blunder', 'Brilliant', 'Great'].includes(r.classification)) return null;
    const color =
      r.classification === 'Blunder' ? '#ef4444'
      : r.classification === 'Mistake' ? '#f97316'
      : r.classification === 'Inaccuracy' ? '#eab308'
      : r.classification === 'Brilliant' ? '#14b8a6'
      : '#3b82f6';
    const pt = points[i + 1];
    if (!pt) return null;
    return (
      <circle
        key={r.ply}
        cx={pt.x}
        cy={pt.y}
        r={currentPly === i + 1 ? 5 : 3.5}
        fill={color}
        stroke="#0b0f18"
        strokeWidth="1.2"
      />
    );
  });

  useEffect(() => {
    const box = boxRef.current;
    if (!box || !rows.length) return;

    const plyFromEvent = (clientX: number) => {
      const rect = box.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return Math.round(ratio * rows.length);
    };

    const onDown = (e: PointerEvent) => {
      setDragging(true);
      box.setPointerCapture(e.pointerId);
      onSeek(plyFromEvent(e.clientX));
    };
    const onMove = (e: PointerEvent) => {
      if (dragging) onSeek(plyFromEvent(e.clientX));
    };
    const onUp = () => setDragging(false);

    box.addEventListener('pointerdown', onDown);
    box.addEventListener('pointermove', onMove);
    box.addEventListener('pointerup', onUp);
    return () => {
      box.removeEventListener('pointerdown', onDown);
      box.removeEventListener('pointermove', onMove);
      box.removeEventListener('pointerup', onUp);
    };
  }, [rows, dragging, onSeek]);

  if (!rows.length) return null;

  return (
    <div className="eval-chart" ref={boxRef}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <defs>
          <linearGradient id="eval-area-white" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </linearGradient>
          <linearGradient id="eval-area-black" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width={W} height={H} fill="url(#eval-area-black)" />
        <path d={buildSmoothAreaPath(points, H)} fill="url(#eval-area-white)" />
        <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke="rgba(148,163,184,0.5)" strokeWidth="1" strokeDasharray="4 4" />
        {markers}
        <line x1={currentPoint.x} y1="0" x2={currentPoint.x} y2={H} stroke="#fbbf24" strokeWidth="2" />
        <circle cx={currentPoint.x} cy={currentPoint.y} r="9" fill="rgba(251,191,36,0.25)" />
        <circle cx={currentPoint.x} cy={currentPoint.y} r="4.5" fill="#fbbf24" stroke="#fff" strokeWidth="1.6" />
      </svg>
      <div className="eval-chart-labels">
        <span>Black</span>
        <span>{displayEval(rows[Math.min(currentPly, rows.length - 1)]?.evaluation_after)}</span>
        <span>White</span>
      </div>
    </div>
  );
}
