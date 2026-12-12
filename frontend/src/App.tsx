import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload, Sparkles, Trash2, History as HistoryIcon, BarChart3, Play, Pause,
  ChevronsLeft, ChevronLeft, ChevronRight, ChevronsRight, RefreshCw, Search,
  FlipHorizontal2, Lightbulb, Trophy, Zap, Target, Download,
} from 'lucide-react';
import { Board } from '@/components/Board';
import { MoveBadge } from '@/components/MoveBadge';
import { MoveClassificationBreakdown } from '@/components/MoveClassificationBreakdown';
import { BOARD_THEMES, type BoardTheme } from '@/components/boardThemes';
import { EvalChart } from '@/components/EvalChart';
import { Piece } from '@/components/Piece';
import {
  analyzePgn, analyzeFen, START_FEN, SAMPLE_PGN,
  type AnalysisResult, type MoveRow, type Classification, type Score,
} from '@/lib/engine';
import {
  QUALITY_ICONS, ALL_LABELS, CRITICAL_LABELS, qualityClass, displayEval,
  oppositeScore, explanationFor, uciSquares,
} from '@/lib/display';
import { loadAnalysis, loadAnalysisHistory, deleteAnalysis, type HistoryItem } from '@/lib/history';

type Tab = 'analyze' | 'review' | 'history';

interface Players {
  white: { name: string; rating: string; title: string };
  black: { name: string; rating: string; title: string };
}

function cleanHeader(val: string | undefined, fallback = ''): string {
  if (!val || val === '?' || val === '-') return fallback;
  return val.trim();
}

function parsePgnHeaders(text: string): Record<string, string> {
  const headers: Record<string, string> = {};
  const regex = /^\s*\[([A-Za-z0-9_]+)\s+"([^"]*)"\]/gm;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) headers[match[1]] = match[2];
  return headers;
}

const START_PLAYERS: Players = {
  white: { name: 'White', rating: '', title: '' },
  black: { name: 'Black', rating: '', title: '' },
};

export default function App() {
  const [tab, setTab] = useState<Tab>('analyze');
  const [inputKind, setInputKind] = useState<'pgn' | 'fen'>('pgn');
  const [pgn, setPgn] = useState('');
  const [fen, setFen] = useState('');
  const [depth, setDepth] = useState(14);
  const [error, setError] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, lastMove: '' });
  const [result, setResult] = useState<AnalysisResult | null>(null);

  const [ply, setPly] = useState(0);
  const [prevPly, setPrevPly] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHints, setShowHints] = useState(true);
  const [theme, setTheme] = useState<BoardTheme>(() => {
    const saved = localStorage.getItem('chess-theme-v3');
    return BOARD_THEMES.find((t) => t.id === saved) ?? BOARD_THEMES[0];
  });
  const [autoplay, setAutoplay] = useState(false);
  const [filterCritical, setFilterCritical] = useState(false);
  const [reviewSubtab, setReviewSubtab] = useState<'moves' | 'breakdown'>('moves');
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historySearch, setHistorySearch] = useState('');
  const [players, setPlayers] = useState<Players>(START_PLAYERS);
  const [apiOnline, setApiOnline] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const autoplayRef = useRef<number | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      const items = await loadAnalysisHistory();
      setHistory(items);
    } catch {
      setHistory([]);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    let active = true;
    const checkApi = async () => {
      try {
        const response = await fetch('/api/health');
        if (active) setApiOnline(response.ok);
      } catch {
        if (active) setApiOnline(false);
      }
    };
    void checkApi();
    const timer = window.setInterval(() => void checkApi(), 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  const boardFens = useMemo(() => {
    if (!result) return [START_FEN];
    if (result.kind === 'pgn') {
      return [result.starting_fen, ...result.moves.map((m) => m.fen_after)];
    }
    return [result.fen];
  }, [result]);

  const currentFen = boardFens[Math.min(ply, boardFens.length - 1)] ?? START_FEN;

  const activeRow: MoveRow | null = result?.kind === 'pgn' && ply > 0
    ? result.moves[ply - 1] ?? null
    : null;
  const previewRow: MoveRow | null = result?.kind === 'pgn' ? result.moves[0] ?? null : null;

  /* ── Sliding animation data ── */
  const slides = useMemo(() => {
    const map = new Map<string, string>();
    if (!result || result.kind !== 'pgn') return map;
    if (Math.abs(ply - prevPly) !== 1) return map;
    const forward = ply > prevPly;
    const row = forward ? result.moves[ply - 1] : result.moves[prevPly - 1];
    if (!row?.played_move_uci) return map;
    const [fromSq, toSq] = uciSquares(row.played_move_uci);
    if (!fromSq || !toSq) return map;
    map.set(forward ? toSq : fromSq, forward ? fromSq : toSq);

    if (row.played_move === 'O-O' || row.played_move === 'O-O-O') {
      const rankChar = fromSq[1];
      const rookFrom = row.played_move === 'O-O' ? `h${rankChar}` : `a${rankChar}`;
      const rookTo = row.played_move === 'O-O' ? `f${rankChar}` : `d${rankChar}`;
      map.set(forward ? rookTo : rookFrom, forward ? rookFrom : rookTo);
    }
    return map;
  }, [result, ply, prevPly]);

  /* ── Slide animation trigger ── */
  useEffect(() => {
    const sliding = boardRef.current?.querySelectorAll('.piece[data-slide="1"]');
    if (!sliding?.length) return;
    requestAnimationFrame(() => {
      boardRef.current?.getBoundingClientRect();
      sliding.forEach((el) => {
        (el as HTMLElement).classList.add('is-sliding');
        (el as HTMLElement).style.transform = 'translate(0, 0)';
      });
    });
  }, [ply, slides]);

  const goToPly = useCallback((target: number) => {
    setPly((current) => {
      const clamped = Math.max(0, Math.min(target, boardFens.length - 1));
      if (clamped !== current) setPrevPly(current);
      return clamped;
    });
  }, [boardFens.length]);

  /* ── Autoplay ── */
  useEffect(() => {
    if (autoplayRef.current) {
      window.clearInterval(autoplayRef.current);
      autoplayRef.current = null;
    }
    if (!autoplay) return;
    autoplayRef.current = window.setInterval(() => {
      setPly((current) => {
        if (current >= boardFens.length - 1) {
          setAutoplay(false);
          return current;
        }
        setPrevPly(current);
        return current + 1;
      });
    }, 1200);
    return () => {
      if (autoplayRef.current) {
        window.clearInterval(autoplayRef.current);
        autoplayRef.current = null;
      }
    };
  }, [autoplay, boardFens.length]);

  /* ── Keyboard shortcuts ── */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, select')) return;
      if (e.key === 'ArrowRight') { setAutoplay(false); goToPly(ply + 1); }
      else if (e.key === 'ArrowLeft') { setAutoplay(false); goToPly(ply - 1); }
      else if (e.key === 'Home') { setAutoplay(false); goToPly(0); }
      else if (e.key === 'End') { setAutoplay(false); goToPly(boardFens.length - 1); }
      else if (e.key === 'f') setFlipped((f) => !f);
      else if (e.key === 'h') setShowHints((h) => !h);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ply, boardFens.length, goToPly]);

  /* ── Live header preview while typing PGN ── */
  useEffect(() => {
    if (result) return;
    if (inputKind !== 'pgn' || !pgn.trim()) {
      setPlayers(START_PLAYERS);
      return;
    }
    const headers = parsePgnHeaders(pgn);
    if (headers.White || headers.Black) {
      setPlayers({
        white: {
          name: cleanHeader(headers.White, 'White'),
          rating: cleanHeader(headers.WhiteElo),
          title: cleanHeader(headers.WhiteTitle),
        },
        black: {
          name: cleanHeader(headers.Black, 'Black'),
          rating: cleanHeader(headers.BlackElo),
          title: cleanHeader(headers.BlackTitle),
        },
      });
    } else {
      setPlayers(START_PLAYERS);
    }
  }, [pgn, inputKind, result]);

  /* ── Analyze handlers ── */
  const runAnalysis = async () => {
    setError('');
    if (inputKind === 'pgn' && !pgn.trim()) {
      setError('Paste a PGN, import a file, or load the sample game first.');
      return;
    }
    if (inputKind === 'fen' && !fen.trim()) {
      setError('Paste a FEN string first.');
      return;
    }

    setAnalyzing(true);
    setProgress({ done: 0, total: 0, lastMove: '' });

    try {
      let data: AnalysisResult;
      if (inputKind === 'pgn') {
        data = await analyzePgn(pgn, depth, (row, total) => {
          if (!row) {
            setProgress({ done: 0, total, lastMove: '' });
            return;
          }
          setProgress((current) => ({
            done: current.done + 1,
            total,
            lastMove: `${row.move_number}${row.player === 'White' ? '.' : '…'} ${row.played_move}`,
          }));
        });
      } else {
        data = await analyzeFen(fen.trim(), depth);
      }

      setResult(data);
      setPrevPly(0);
      setPly(0);
      setTab('review');

      if (data.kind === 'pgn') {
        const headers = data.headers ?? {};
        setPlayers({
          white: {
            name: cleanHeader(headers.White, 'White'),
            rating: cleanHeader(headers.WhiteElo),
            title: cleanHeader(headers.WhiteTitle),
          },
          black: {
            name: cleanHeader(headers.Black, 'Black'),
            rating: cleanHeader(headers.BlackElo),
            title: cleanHeader(headers.BlackTitle),
          },
        });
      }

      void loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const loadPgnFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pgn')) {
      setError('Please choose a file with the .pgn extension.');
      return;
    }
    file.text()
      .then((text) => { setPgn(text); setInputKind('pgn'); setError(''); })
      .catch(() => setError('Could not read the selected file.'));
  };

  const openHistoryItem = async (item: HistoryItem) => {
    setError('');
    try {
      const saved = await loadAnalysis(item.id);
      setResult(saved.result);
      setPrevPly(0);
      setPly(0);
      setTab('review');
      if (saved.kind === 'pgn') {
        const headers = parsePgnHeaders(saved.input_text);
        setPlayers({
          white: {
            name: cleanHeader(headers.White, 'White'),
            rating: cleanHeader(headers.WhiteElo),
            title: cleanHeader(headers.WhiteTitle),
          },
          black: {
            name: cleanHeader(headers.Black, 'Black'),
            rating: cleanHeader(headers.BlackElo),
            title: cleanHeader(headers.BlackTitle),
          },
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load that saved analysis.');
    }
  };

  const removeHistoryItem = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await deleteAnalysis(id);
      setHistory((items) => items.filter((i) => i.id !== id));
    } catch {
      /* best-effort */
    }
  };

  const exportPgn = () => {
    if (!result || result.kind !== 'pgn') return;
    const headers = result.headers;
    const movetext = result.moves
      .map((m) => (m.player === 'White' ? `${m.move_number}. ${m.played_move}` : m.played_move))
      .join(' ');
    const pgnText = Object.entries(headers)
      .map(([k, v]) => `[${k} "${v}"]`)
      .join('\n') + `\n\n${movetext}`;
    const blob = new Blob([pgnText], { type: 'application/x-chess-pgn' });
    const urlObj = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = urlObj;
    a.download = 'analyzed-game.pgn';
    a.click();
    URL.revokeObjectURL(urlObj);
  };

  /* ── Eval bar state ── */
  const evalForBar = (() => {
    const zero: Score = { centipawns: 0, mate_in: null, text: '0.0' };
    if (!result) return zero;
    if (result.kind === 'fen') return result.score;
    const row = activeRow ?? previewRow;
    if (!row) return zero;
    const white = activeRow
      ? (activeRow.player === 'White' ? activeRow.evaluation_after : oppositeScore(activeRow.evaluation_after))
      : row.evaluation_before;
    return white ?? zero;
  })();

  const whiteEvalNum = (() => {
    if (evalForBar.mate_in !== null) return Math.sign(evalForBar.mate_in || 1) * 10;
    return evalForBar.centipawns / 100;
  })();
  const clamped = Math.max(-8, Math.min(8, whiteEvalNum));
  const whitePct = 50 + clamped * 5.75;

  const activeTurn = currentFen.split(/\s+/)[1] === 'b' ? 'Black' : 'White';
  const topColor = flipped ? 'White' : 'Black';
  const bottomColor = flipped ? 'Black' : 'White';

  const jumpToMistake = () => {
    if (result?.kind !== 'pgn') return;
    const rows = result.moves;
    let idx = rows.findIndex((r, i) =>
      i >= ply && ['Inaccuracy', 'Mistake', 'Blunder'].includes(r.classification));
    if (idx < 0) {
      idx = rows.findIndex((r) => ['Inaccuracy', 'Mistake', 'Blunder'].includes(r.classification));
    }
    if (idx >= 0) { setAutoplay(false); goToPly(idx + 1); }
  };

  const filteredHistory = history.filter((item) => {
    if (!historySearch.trim()) return true;
    const q = historySearch.toLowerCase();
    return item.input_text.toLowerCase().includes(q);
  });

  const historyLabel = (item: HistoryItem): { title: string; badge: string } => {
    if (item.kind === 'pgn') {
      const h = parsePgnHeaders(item.input_text);
      return {
        title: `${cleanHeader(h.White, 'White')} vs ${cleanHeader(h.Black, 'Black')}`,
        badge: cleanHeader(h.Result, 'PGN'),
      };
    }
    return { title: item.input_text.slice(0, 44), badge: 'FEN' };
  };

  const feedbackRow = result?.kind === 'pgn' ? (activeRow ?? previewRow) : null;

  return (
    <div className="app-shell">
      {/* ═══ Top bar ═══ */}
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark"><Sparkles size={17} /></span>
          <div className="brand-text">
            <span className="brand-title">Chess Analyser</span>
            <span className="brand-sub">AI-powered game review</span>
          </div>
        </div>
        <div className="topbar-actions">
          <div className="theme-switcher">
            {BOARD_THEMES.map((t) => (
              <button
                key={t.id}
                className={`theme-dot ${theme.id === t.id ? 'active' : ''}`}
                style={{ background: `linear-gradient(135deg, ${t.light} 50%, ${t.dark} 50%)` }}
                onClick={() => { setTheme(t); localStorage.setItem('chess-theme-v3', t.id); }}
                title={t.name}
                aria-label={`${t.name} board`}
              />
            ))}
          </div>
          <span className="server-pill">
            <span className={`status-dot ${apiOnline ? '' : 'offline'}`} />
            {apiOnline ? 'Stockfish API' : 'API Offline'}
          </span>
        </div>
      </header>

      <main className="workspace">
        {/* ═══ LEFT: Board stage ═══ */}
        <section className="board-stage">
          <div className={`player-bar top ${activeTurn === topColor ? 'is-turn' : ''}`}>
            <div className="player-identity">
              <span className={`player-avatar ${topColor === 'White' ? 'is-white' : 'is-black'}`}>
                {topColor === 'White' ? '♔' : '♚'}
              </span>
              <div className="player-meta">
                <strong className="player-name">
                  {players[topColor.toLowerCase() as 'white' | 'black'].name}
                </strong>
                {players[topColor.toLowerCase() as 'white' | 'black'].rating && (
                  <span className="player-rating">{players[topColor.toLowerCase() as 'white' | 'black'].rating}</span>
                )}
              </div>
            </div>
            <div className="player-status">
              <MaterialBadge fen={currentFen} color={topColor} />
              <span className={`turn-dot ${activeTurn === topColor ? 'active' : ''}`} />
            </div>
          </div>

          <div className="board-row">
            <div className={`eval-bar ${flipped ? 'is-flipped' : ''}`}>
              <div
                className="eval-fill"
                style={{ height: `${flipped ? whitePct : 100 - whitePct}%` }}
              />
              <span className={`eval-score ${whiteEvalNum >= 0 ? '' : 'is-top'}`}>
                {displayEval(flipped ? oppositeScore(evalForBar) ?? null : evalForBar)}
              </span>
            </div>
            <Board
              fen={currentFen}
              flipped={flipped}
              theme={theme}
              playedUci={activeRow?.played_move_uci ?? null}
              bestUci={showHints
                ? (activeRow?.best_move_uci ?? (result?.kind === 'fen' ? result.best_move_uci : previewRow?.best_move_uci ?? null))
                : null}
              label={activeRow?.classification ?? ''}
              badgeTitle={activeRow ? moveBadgeTooltip(activeRow) : ''}
              slides={slides}
              boardRef={boardRef}
            />
          </div>

          <div className={`player-bar bottom ${activeTurn === bottomColor ? 'is-turn' : ''}`}>
            <div className="player-identity">
              <span className={`player-avatar ${bottomColor === 'White' ? 'is-white' : 'is-black'}`}>
                {bottomColor === 'White' ? '♔' : '♚'}
              </span>
              <div className="player-meta">
                <strong className="player-name">
                  {players[bottomColor.toLowerCase() as 'white' | 'black'].name}
                </strong>
                {players[bottomColor.toLowerCase() as 'white' | 'black'].rating && (
                  <span className="player-rating">{players[bottomColor.toLowerCase() as 'white' | 'black'].rating}</span>
                )}
              </div>
            </div>
            <div className="player-status">
              <MaterialBadge fen={currentFen} color={bottomColor} />
              <span className={`turn-dot ${activeTurn === bottomColor ? 'active' : ''}`} />
            </div>
          </div>

          {/* Board controls */}
          <div className="board-controls">
            <button className="ctrl-btn" onClick={() => { setAutoplay(false); goToPly(0); }} disabled={ply === 0} title="First move">
              <ChevronsLeft size={17} />
            </button>
            <button className="ctrl-btn" onClick={() => { setAutoplay(false); goToPly(ply - 1); }} disabled={ply === 0} title="Previous move">
              <ChevronLeft size={19} />
            </button>
            <button
              className="ctrl-btn ctrl-play"
              onClick={() => setAutoplay((a) => !a)}
              disabled={!result || result.kind !== 'pgn' || !result.moves.length}
              title="Autoplay"
            >
              {autoplay ? <Pause size={17} /> : <Play size={17} />}
            </button>
            <button className="ctrl-btn" onClick={() => { setAutoplay(false); goToPly(ply + 1); }} disabled={ply >= boardFens.length - 1} title="Next move">
              <ChevronRight size={19} />
            </button>
            <button className="ctrl-btn" onClick={() => { setAutoplay(false); goToPly(boardFens.length - 1); }} disabled={ply >= boardFens.length - 1} title="Last move">
              <ChevronsRight size={17} />
            </button>
            <span className="ctrl-divider" />
            <button className="ctrl-btn ctrl-mistake" onClick={jumpToMistake} disabled={result?.kind !== 'pgn'} title="Jump to next mistake">
              <Zap size={15} />
              <span>Mistake</span>
            </button>
            <button
              className={`ctrl-btn ${showHints ? 'is-active' : ''}`}
              onClick={() => setShowHints((h) => !h)}
              title="Toggle best-move hints"
            >
              <Lightbulb size={16} />
            </button>
            <button className="ctrl-btn" onClick={() => setFlipped((f) => !f)} title="Flip board">
              <FlipHorizontal2 size={16} />
            </button>
          </div>
        </section>

        {/* ═══ RIGHT: Side panel ═══ */}
        <aside className="studio-panel">
          <nav className="studio-nav">
            <button className={`studio-tab ${tab === 'analyze' ? 'active' : ''}`} onClick={() => setTab('analyze')}>
              <Target size={15} /> Analyze
            </button>
            <button className={`studio-tab ${tab === 'review' ? 'active' : ''}`} onClick={() => result && setTab('review')} disabled={!result}>
              <BarChart3 size={15} /> Review
            </button>
            <button className={`studio-tab ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>
              <HistoryIcon size={15} /> History
              {history.length > 0 && <span className="tab-count">{history.length}</span>}
            </button>
          </nav>

          {/* ── ANALYZE view ── */}
          {tab === 'analyze' && (
            <div className="studio-view">
              {analyzing ? (
                <div className="evaluating-panel">
                  <div className="analyzing-hero">
                    <div className="analyzing-ring"><Piece piece="Q" className="spinning-queen" /></div>
                    <h2>Evaluating your game…</h2>
                    <p className="analyzing-move">{progress.lastMove || 'Warming up the engine'}</p>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{ width: progress.total ? `${(progress.done / progress.total) * 100}%` : '8%' }}
                      />
                    </div>
                    <span className="progress-pct">
                      {progress.total ? `${Math.round((progress.done / progress.total) * 100)}%` : '…'}
                    </span>
                    <p className="progress-hint">Bigger evaluations run move by move — lower the depth for a faster pass.</p>
                  </div>
                </div>
              ) : (
                <div className="view-scroll">
                  <div className="input-row">
                    <div className="segmented">
                      <button className={inputKind === 'pgn' ? 'active' : ''} onClick={() => { setInputKind('pgn'); setError(''); }}>Game PGN</button>
                      <button className={inputKind === 'fen' ? 'active' : ''} onClick={() => { setInputKind('fen'); setError(''); }}>Position FEN</button>
                    </div>
                    <div className="quick-actions">
                      <button className="ghost-btn" onClick={() => { setPgn(SAMPLE_PGN); setInputKind('pgn'); setError(''); }}>Sample</button>
                      <button className="ghost-btn" onClick={() => { setPgn(''); setFen(''); setError(''); }}>Clear</button>
                    </div>
                  </div>

                  {inputKind === 'pgn' ? (
                    <div
                      className="drop-zone"
                      onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('drag-over'); }}
                      onDragLeave={(e) => e.currentTarget.classList.remove('drag-over')}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.currentTarget.classList.remove('drag-over');
                        loadPgnFile(e.dataTransfer.files?.[0]);
                      }}
                    >
                      <div className="drop-bar">
                        <button className="upload-btn" onClick={() => fileRef.current?.click()}>
                          <Upload size={14} /> Import .pgn
                        </button>
                        <input
                          ref={fileRef}
                          type="file"
                          accept=".pgn,text/plain"
                          hidden
                          onChange={(e) => loadPgnFile(e.target.files?.[0] ?? undefined)}
                        />
                        <span className="file-hint">or paste / drop a PGN below</span>
                      </div>
                      <textarea
                        value={pgn}
                        onChange={(e) => setPgn(e.target.value)}
                        spellCheck={false}
                        placeholder={'[Event "Live Chess"]\n[White "Player1"]\n[Black "Player2"]\n\n1. e4 e5 2. Nf3 Nc6 ...'}
                      />
                    </div>
                  ) : (
                    <div className="fen-box">
                      <textarea
                        value={fen}
                        onChange={(e) => setFen(e.target.value)}
                        rows={4}
                        spellCheck={false}
                        placeholder="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
                      />
                      <div className="fen-presets">
                        {[
                          ['Starting', START_FEN],
                          ['Sicilian', 'r1bqkbnr/pp1ppppp/2n5/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'],
                          ['Endgame', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'],
                        ].map(([label, presetFen]) => (
                          <button key={label} className="preset-chip" onClick={() => { setFen(presetFen); setError(''); }}>
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="depth-row">
                    <span className="depth-title">Engine Depth</span>
                    <div className="depth-chips">
                      {[10, 14, 18].map((d) => (
                        <button
                          key={d}
                          className={`depth-chip ${depth === d ? 'active' : ''}`}
                          onClick={() => setDepth(d)}
                        >
                          {d} · {d === 10 ? 'Fast' : d === 14 ? 'Balanced' : 'Deep'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {error && <p className="form-error">{error}</p>}

                  <button className="primary-cta" onClick={runAnalysis} disabled={analyzing}>
                    <Sparkles size={17} />
                    {inputKind === 'pgn' ? 'Analyze Game' : 'Analyze Position'}
                  </button>

                  {history.length > 0 && (
                    <div className="recent-preview">
                      <div className="section-head">
                        <span>Recent analyses</span>
                        <button className="link-btn" onClick={() => setTab('history')}>View all →</button>
                      </div>
                      {history.slice(0, 3).map((item) => {
                        const info = historyLabel(item);
                        return (
                          <button key={item.id} className="history-card" onClick={() => openHistoryItem(item)}>
                            <div className="history-top">
                              <span className="history-title">{info.title}</span>
                              <span className="history-badge">{info.badge}</span>
                            </div>
                            <div className="history-meta">
                              <span>Depth {item.depth}</span>
                              <span>{new Date(item.created_at).toLocaleDateString()}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── REVIEW view ── */}
          {tab === 'review' && result && (
            <div className="studio-view">
              <div className="review-scroll">
                {result.kind === 'pgn' ? (
                  <>
                    <div className="match-header">
                      <div className="match-meta">
                        <span>{cleanHeader(result.headers.Event, 'Game Review')}{result.headers.ECO ? ` · ${result.headers.ECO}` : ''}</span>
                        <span className="result-pill">{cleanHeader(result.headers.Result, '*')}</span>
                      </div>
                      <div className="accuracy-grid">
                        <AccuracyCard
                          color="white"
                          name={players.white.name}
                          accuracy={result.summary.white.accuracy}
                        />
                        <AccuracyCard
                          color="black"
                          name={players.black.name}
                          accuracy={result.summary.black.accuracy}
                        />
                      </div>
                    </div>

                    <EvalChart rows={result.moves} currentPly={ply} onSeek={(p) => { setAutoplay(false); goToPly(p); }} />

                    {reviewSubtab === 'moves' && feedbackRow && (
                      <div className={`feedback-card ${qualityClass(feedbackRow.classification)}`}>
                        <div className="feedback-top">
                          <div className="feedback-title">
                            <span className="feedback-san">
                              {feedbackRow.move_number}{feedbackRow.player === 'White' ? '.' : '…'} {feedbackRow.played_move}
                            </span>
                            <span className="feedback-who">
                              {activeRow ? '' : 'Up next · '}{feedbackRow.player}
                            </span>
                          </div>
                          <span className={`quality-pill badge-${feedbackRow.classification.toLowerCase()}`}>
                            {QUALITY_ICONS[feedbackRow.classification as Classification]} {feedbackRow.classification}
                          </span>
                        </div>
                        <p className="feedback-desc">{explanationFor(feedbackRow.classification)}</p>
                        <div className="feedback-bottom">
                          <span className="best-line">
                            {feedbackRow.best_move && feedbackRow.best_move !== feedbackRow.played_move
                              ? <>↗ Best: <strong>{feedbackRow.best_move}</strong></>
                              : <>✓ Played the top engine move</>}
                          </span>
                          <span className="eval-delta">
                            <span>{displayEval(feedbackRow.evaluation_before)}</span>
                            <span>→</span>
                            <strong>{displayEval(feedbackRow.evaluation_after)}</strong>
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="review-subnav">
                      <div className="subnav">
                        <button className={reviewSubtab === 'moves' ? 'active' : ''} onClick={() => setReviewSubtab('moves')}>
                          Moves ({result.move_count})
                        </button>
                        <button className={reviewSubtab === 'breakdown' ? 'active' : ''} onClick={() => setReviewSubtab('breakdown')}>
                          Breakdown
                        </button>
                      </div>
                      {reviewSubtab === 'moves' && (
                        <button
                          className={`filter-toggle ${filterCritical ? 'active' : ''}`}
                          onClick={() => setFilterCritical((f) => !f)}
                        >
                          <Trophy size={12} /> Key moments
                        </button>
                      )}
                    </div>

                    {reviewSubtab === 'moves' ? (
                      <>
                        <div className="move-list">
                          {[...new Set(result.moves.map((m) => m.move_number))].map((num) => {
                            const white = result.moves.find((m) => m.move_number === num && m.player === 'White');
                            const black = result.moves.find((m) => m.move_number === num && m.player === 'Black');
                            return (
                              <div key={num} className="move-pair">
                                <span className="pair-num">{num}.</span>
                                {white ? <MoveChip row={white} active={ply === white.ply} dimmed={filterCritical && !CRITICAL_LABELS.has(white.classification)} onClick={() => { setAutoplay(false); goToPly(white.ply); }} /> : <span />}
                                {black ? <MoveChip row={black} active={ply === black.ply} dimmed={filterCritical && !CRITICAL_LABELS.has(black.classification)} onClick={() => { setAutoplay(false); goToPly(black.ply); }} /> : <span />}
                              </div>
                            );
                          })}
                        </div>
                      <MoveClassificationBreakdown
                        moves={result.moves}
                        onJumpToMove={(category, player) => {
                          const matching = result.moves.filter((row) => row.classification === category && (!player || row.player === player));
                          if (matching.length === 0) return;
                          const next = matching.find((row) => row.ply > ply) ?? matching[0];
                          setAutoplay(false);
                          setFilterCritical(false);
                          goToPly(next.ply);
                        }}
                      />
                      </>
                    ) : (
                      <div className="breakdown">
                        <div className="breakdown-card">
                          {ALL_LABELS.map((label) => (
                            <div key={label} className={`breakdown-row ${qualityClass(label)}`}>
                              <span className={`b-icon badge-${label.toLowerCase()}`}>{QUALITY_ICONS[label]}</span>
                              <span className="breakdown-label">{label}</span>
                              <span className="val">{result.summary.white.classifications[label] ?? 0}</span>
                              <span className="val">{result.summary.black.classifications[label] ?? 0}</span>
                            </div>
                          ))}
                        </div>
                        <div className="breakdown-card meta-card">
                          {[
                            ['Event', cleanHeader(result.headers.Event, '—')],
                            ['Site', cleanHeader(result.headers.Site, '—')],
                            ['Date', cleanHeader(result.headers.Date, '—')],
                            ['Opening', cleanHeader(result.headers.ECO, '—')],
                          ].map(([k, v]) => (
                            <div key={k} className="meta-item">
                              <span>{k}</span>
                              <span>{v}</span>
                            </div>
                          ))}
                        </div>
                        <button className="ghost-btn export-btn" onClick={exportPgn}>
                          <Download size={14} /> Export annotated PGN
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <FenReview result={result} />
                )}
              </div>
            </div>
          )}

          {/* ── HISTORY view ── */}
          {tab === 'history' && (
            <div className="studio-view">
              <div className="history-toolbar">
                <div className="search-wrap">
                  <Search size={14} />
                  <input
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Search saved analyses…"
                  />
                </div>
                <button className="icon-btn" onClick={() => void loadHistory()} title="Refresh">
                  <RefreshCw size={15} />
                </button>
              </div>
              <div className="history-list">
                {filteredHistory.length === 0 ? (
                  <p className="muted">{history.length ? 'No matching analyses.' : 'Run an analysis to see it saved here.'}</p>
                ) : filteredHistory.map((item) => {
                  const info = historyLabel(item);
                  return (
                    <div key={item.id} className="history-card" onClick={() => openHistoryItem(item)} role="button" tabIndex={0}>
                      <div className="history-top">
                        <span className="history-title">{info.title}</span>
                        <span className="history-badge">{info.badge}</span>
                      </div>
                      <div className="history-meta">
                        <span>{item.kind.toUpperCase()} · Depth {item.depth}</span>
                        <span className="history-actions">
                          {new Date(item.created_at).toLocaleDateString()}
                          <button className="delete-btn" onClick={(e) => void removeHistoryItem(item.id, e)} title="Delete">
                            <Trash2 size={13} />
                          </button>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <footer className="panel-footer">
            <span className="position-label">
              {activeRow
                ? `${activeRow.move_number}${activeRow.player === 'White' ? '.' : '…'} ${activeRow.played_move}`
                : 'Starting position'}
            </span>
            <span className="move-counter">{ply} / {boardFens.length - 1}</span>
          </footer>
        </aside>
      </main>
    </div>
  );
}

/* ── Small building blocks ── */

function MaterialBadge({ fen, color }: { fen: string; color: 'White' | 'Black' }) {
  const values: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  let white = 0;
  let black = 0;
  for (const p of (fen || '').split(/\s+/)[0] || '') {
    const v = values[p.toLowerCase()];
    if (!v) continue;
    if (p === p.toUpperCase()) white += v;
    else black += v;
  }
  const diff = color === 'White' ? white - black : black - white;
  if (diff <= 0) return null;
  return <span className="material-badge">+{diff}</span>;
}

function AccuracyCard({ color, name, accuracy }: { color: 'white' | 'black'; name: string; accuracy: number | null }) {
  return (
    <div className="accuracy-card">
      <div className="accuracy-info">
        <span className={`side-swatch ${color}`} />
        <div className="accuracy-name">
          <strong>{name}</strong>
          <span>{color === 'white' ? 'White' : 'Black'}</span>
        </div>
      </div>
      <div className="accuracy-value">
        <strong>{accuracy != null ? `${accuracy}%` : '—'}</strong>
        <span>accuracy</span>
      </div>
    </div>
  );
}

function MoveChip({ row, active, dimmed, onClick }: {
  row: MoveRow;
  active: boolean;
  dimmed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className={`move-chip ${active ? 'active' : ''} ${dimmed ? 'is-dimmed' : ''}`}
      onClick={onClick}
      title={moveBadgeTooltip(row)}
    >
      <span className="chip-san">{row.played_move}</span>
      <MoveBadge classification={row.classification} size="list" title={moveBadgeTooltip(row)} />
    </button>
  );
}

function moveBadgeTooltip(row: MoveRow): string {
  const before = row.evaluation_before;
  const after = row.evaluation_after;
  if (before.mate_in !== null || after.mate_in !== null) {
    return `${row.classification} · ${displayEval(before)} → ${displayEval(after)}`;
  }
  const delta = after.centipawns - before.centipawns;
  return `${row.classification} · ${delta > 0 ? '+' : ''}${delta} cp evaluation change`;
}

function FenReview({ result }: { result: Extract<AnalysisResult, { kind: 'fen' }> }) {
  const sideToMove = (result.fen.split(/\s+/)[1] ?? 'w') === 'b' ? 'Black' : 'White';
  return (
    <>
      <div className="fen-hero">
        <div className="fen-best-badge">{result.best_move_san}</div>
        <div className="fen-hero-text">
          <strong>Best move · {displayEval(result.score)}</strong>
          <span>{sideToMove} to move · depth {result.depth}</span>
        </div>
      </div>
      <div className="section-head" style={{ padding: '0 2px' }}>
        <span>Top engine lines</span>
      </div>
      <div className="lines-list">
        {result.top_lines.map((line) => (
          <div key={line.rank} className="engine-line">
            <span className="rank">#{line.rank}</span>
            <span className="score">{displayEval(line.score)}</span>
            <span className="pv">{line.moves_san.join(' ')}</span>
          </div>
        ))}
        {result.top_lines.length === 0 && <p className="muted">No legal moves in this position.</p>}
      </div>
    </>
  );
}
