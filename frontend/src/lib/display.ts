import type { Classification, Score } from './engine';

export const QUALITY_ICONS: Record<Classification, string> = {
  Brilliant: '!!',
  Great: '!',
  Best: '★',
  Excellent: '✓',
  Good: '✓',
  Okay: '·',
  Inaccuracy: '?!',
  Mistake: '?',
  Blunder: '??',
};

export const ALL_LABELS: Classification[] = [
  'Brilliant',
  'Great',
  'Best',
  'Excellent',
  'Good',
  'Okay',
  'Inaccuracy',
  'Mistake',
  'Blunder',
];

export const CRITICAL_LABELS = new Set<Classification>([
  'Inaccuracy',
  'Mistake',
  'Blunder',
  'Brilliant',
  'Great',
]);

export function qualityClass(label: string): string {
  return label ? `quality-${label.toLowerCase().replace(/[^a-z]+/g, '-')}` : '';
}

export function displayEval(score: Score | null | undefined): string {
  if (!score) return '0.0';
  if (score.mate_in !== null && score.mate_in !== undefined) {
    return score.mate_in > 0 ? `M${score.mate_in}` : `−M${Math.abs(score.mate_in)}`;
  }
  const n = Number(score.text);
  if (!Number.isNaN(n)) return `${n > 0 ? '+' : n < 0 ? '' : ''}${n.toFixed(1)}`;
  return score.text;
}

export function scoreNumber(score: Score | null | undefined): number {
  if (!score) return 0;
  if (score.mate_in !== null && score.mate_in !== undefined) {
    return Math.sign(score.mate_in || 1) * 10;
  }
  return score.centipawns / 100;
}

export function oppositeScore(score: Score | null | undefined): Score | null {
  if (!score) return score ?? null;
  if (score.mate_in !== null && score.mate_in !== undefined) {
    return { ...score, mate_in: -score.mate_in };
  }
  const cp = -(score.centipawns || 0);
  return { ...score, centipawns: cp, text: `${cp >= 0 ? '+' : ''}${(cp / 100).toFixed(2)}` };
}

const EXPLANATIONS: Record<Classification, string> = {
  Brilliant: 'A rare sacrifice that keeps or builds a decisive advantage.',
  Great: 'A critical find that swings the momentum in a sharp position.',
  Best: 'Matches the engine’s top recommendation.',
  Excellent: 'Virtually as strong as the engine’s first choice.',
  Good: 'Solid, practical move with a minimal evaluation drop.',
  Okay: 'Playable, though slightly less accurate than the best line.',
  Inaccuracy: 'Hands the opponent a noticeable edge.',
  Mistake: 'Weakens the position or misses a strong tactic.',
  Blunder: 'Allows a major tactical or positional swing.',
};

export function explanationFor(label: string): string {
  return EXPLANATIONS[label as Classification] ?? 'The engine evaluated this continuation.';
}

export function uciSquares(uci: string | null | undefined): [string, string] {
  if (!uci || uci.length < 4) return ['', ''];
  return [uci.slice(0, 2), uci.slice(2, 4)];
}

export function squareToGrid(sq: string): { file: number; rank: number } | null {
  if (!sq || sq.length < 2) return null;
  const file = sq.charCodeAt(0) - 97;
  const rank = 8 - Number(sq[1]);
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  return { file, rank };
}
