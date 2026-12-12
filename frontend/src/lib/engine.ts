export interface Score {
  centipawns: number;
  mate_in: number | null;
  text: string;
}

export type Classification =
  | 'Brilliant'
  | 'Great'
  | 'Best'
  | 'Excellent'
  | 'Good'
  | 'Okay'
  | 'Inaccuracy'
  | 'Mistake'
  | 'Blunder';

export interface MoveRow {
  ply: number;
  move_number: number;
  player: 'White' | 'Black';
  played_move: string;
  played_move_uci: string;
  best_move: string;
  best_move_uci: string;
  classification: Classification;
  evaluation_before: Score;
  evaluation_after: Score;
  expected_points_loss: number;
  fen_before?: string;
  fen_after: string;
}

export interface PlayerSummary {
  accuracy: number | null;
  move_count: number;
  classifications: Record<string, number>;
}

export interface PgnAnalysisResult {
  kind: 'pgn';
  starting_fen: string;
  moves: MoveRow[];
  headers: Record<string, string>;
  summary: { white: PlayerSummary; black: PlayerSummary };
  depth: number;
  move_count: number;
}

export interface FenAnalysisResult {
  kind: 'fen';
  fen: string;
  score: Score;
  best_move_san: string;
  best_move_uci: string | null;
  top_lines: { rank: number; score: Score; moves_san: string[]; moves_uci?: string[] }[];
  depth: number;
}

export type AnalysisResult = PgnAnalysisResult | FenAnalysisResult;
export type AnalysisProgress = (row: MoveRow | null, total: number) => void;

interface ApiScore {
  centipawns: number | null;
  mate_in: number | null;
  text: string;
}

function normalizeScore(score: ApiScore): Score {
  const mateSign = Math.sign(score.mate_in || 1);
  return {
    ...score,
    centipawns: score.centipawns ?? mateSign * 10_000,
  };
}

function normalizeMoveRow(row: MoveRow): MoveRow {
  return {
    ...row,
    evaluation_before: normalizeScore(row.evaluation_before as unknown as ApiScore),
    evaluation_after: normalizeScore(row.evaluation_after as unknown as ApiScore),
  };
}

function normalizeFenResult(payload: FenAnalysisResult & { id?: number }): FenAnalysisResult {
  return {
    ...payload,
    score: normalizeScore(payload.score as unknown as ApiScore),
    top_lines: payload.top_lines.map((line) => ({
      ...line,
      score: normalizeScore(line.score as unknown as ApiScore),
    })),
  };
}

async function responseError(response: Response): Promise<Error> {
  let detail = `Request failed (${response.status}).`;
  try {
    const payload = await response.json() as { detail?: string };
    if (payload.detail) detail = payload.detail;
  } catch {
    // Keep the HTTP status message when the server didn't return JSON.
  }
  return new Error(detail);
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await responseError(response);
  return await response.json() as T;
}

function parseServerEvent(frame: string): Record<string, unknown> | null {
  const data = frame.split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trimStart())
    .join('\n');
  if (!data) return null;
  return JSON.parse(data) as Record<string, unknown>;
}

export async function analyzePgn(
  pgnText: string,
  depth: number,
  onProgress?: AnalysisProgress,
): Promise<PgnAnalysisResult> {
  const response = await fetch('/api/analyze/pgn/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pgn: pgnText, depth }),
  });
  if (!response.ok) throw await responseError(response);
  if (!response.body) {
    return await postJson<PgnAnalysisResult>('/api/analyze/pgn', { pgn: pgnText, depth });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let result: PgnAnalysisResult | null = null;
  const handleFrame = (frame: string) => {
    const event = parseServerEvent(frame);
    if (!event) return;
    if (event.type === 'start') {
      onProgress?.(null, Number(event.total_moves) || 0);
    } else if (event.type === 'progress') {
      const row = normalizeMoveRow(event.move as MoveRow);
      const total = Number(event.total_moves) || 0;
      onProgress?.(row, total);
    } else if (event.type === 'error') {
      throw new Error(String(event.detail || 'Stockfish analysis failed.'));
    } else if (event.type === 'done') {
      const payload = event.result as PgnAnalysisResult;
      payload.moves = payload.moves.map(normalizeMoveRow);
      result = payload;
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      let boundary = buffer.search(/\r?\n\r?\n/);
      while (boundary >= 0) {
        const frame = buffer.slice(0, boundary);
        const separator = buffer.slice(boundary).match(/^\r?\n\r?\n/)?.[0] ?? '\n\n';
        buffer = buffer.slice(boundary + separator.length);
        handleFrame(frame);
        boundary = buffer.search(/\r?\n\r?\n/);
      }
      if (done) break;
    }
    if (buffer.trim()) handleFrame(buffer);
  } finally {
    reader.releaseLock();
  }

  if (!result) throw new Error('The analysis stream ended before Stockfish returned a result.');
  return result;
}

export async function analyzeFen(fen: string, depth: number): Promise<FenAnalysisResult> {
  const payload = await postJson<FenAnalysisResult & { id?: number }>('/api/analyze/fen', { fen, depth });
  return normalizeFenResult(payload);
}

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const SAMPLE_PGN = `[Event "Live Chess"]
[Site "Chess.com"]
[White "Morphy_Fan"]
[Black "Vienna_Club"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d4 Bxd4 6. Nxd4 Nxd4 7. Bg5 h6 8. Bh4 g5 9. f4 gxh4 10. fxe5 Nxe4 11. Qxd4 Ng5 12. Nc3 Qe7 13. Nd5 1-0`;

export function parseFenBoard(fen: string): (string | null)[][] {
  const placement = (fen || '').trim().split(/\s+/)[0] || '';
  const ranks = placement.split('/');
  const grid: (string | null)[][] = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let rank = 0; rank < 8; rank++) {
    let file = 0;
    for (const token of ranks[rank] ?? '') {
      if (/^[1-8]$/.test(token)) {
        file += Number(token);
      } else if (file < 8) {
        grid[rank][file] = token;
        file++;
      }
    }
  }
  return grid;
}

export function materialBalance(fen: string, color: 'White' | 'Black'): number {
  const values: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  let white = 0;
  let black = 0;
  for (const piece of (fen || '').split(/\s+/)[0] || '') {
    const value = values[piece.toLowerCase()];
    if (!value) continue;
    if (piece === piece.toUpperCase()) white += value;
    else black += value;
  }
  return color === 'White' ? white - black : black - white;
}
