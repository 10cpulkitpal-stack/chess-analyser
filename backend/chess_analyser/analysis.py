"""Analysis of one chess position with Stockfish."""

from contextlib import nullcontext
from dataclasses import dataclass

import chess
import chess.engine

from .config import DEFAULT_TOP_LINES
from .engine import configured_depth, engine_session


@dataclass(frozen=True)
class EngineScore:
    """Evaluation from the side-to-move perspective."""

    centipawns: int | None
    mate_in: int | None

    @property
    def text(self) -> str:
        if self.mate_in is not None:
            if self.mate_in == 0:
                return "#0"
            return f"#{self.mate_in:+d}"
        return f"{self.centipawns / 100:+.2f}"


@dataclass(frozen=True)
class EngineLine:
    """One principal variation returned by Stockfish."""

    rank: int
    score: EngineScore
    moves_uci: tuple[str, ...]
    moves_san: tuple[str, ...]


@dataclass(frozen=True)
class PositionAnalysis:
    """Best move, evaluation, and top engine lines for a position."""

    depth: int
    best_move_uci: str | None
    best_move_san: str | None
    score: EngineScore
    top_lines: tuple[EngineLine, ...]


def _score_from_info(info: dict, pov: chess.Color) -> EngineScore:
    pov_score = info["score"].pov(pov)
    mate_in = pov_score.mate()
    if mate_in is not None:
        return EngineScore(centipawns=None, mate_in=mate_in)
    return EngineScore(centipawns=pov_score.score(), mate_in=None)


def _make_line(board: chess.Board, info: dict, rank: int) -> EngineLine:
    pv = info.get("pv", [])
    replay = board.copy()
    moves_uci: list[str] = []
    moves_san: list[str] = []
    for move in pv:
        if move not in replay.legal_moves:
            break
        moves_uci.append(move.uci())
        moves_san.append(replay.san(move))
        replay.push(move)
    return EngineLine(
        rank=rank,
        score=_score_from_info(info, board.turn),
        moves_uci=tuple(moves_uci),
        moves_san=tuple(moves_san),
    )


def _terminal_score(board: chess.Board) -> EngineScore:
    if board.is_checkmate():
        # The side to move has already been mated; keep the negative sign so
        # expected-points conversion treats it as a loss.
        return EngineScore(centipawns=None, mate_in=-1)
    return EngineScore(centipawns=0, mate_in=None)


def _analyse_with_engine(
    board: chess.Board, engine: chess.engine.SimpleEngine, depth: int, num_lines: int
) -> PositionAnalysis:
    if board.is_game_over(claim_draw=True):
        return PositionAnalysis(
            depth=depth,
            best_move_uci=None,
            best_move_san=None,
            score=_terminal_score(board),
            top_lines=(),
        )

    infos = engine.analyse(
        board,
        chess.engine.Limit(depth=depth),
        multipv=num_lines,
    )
    if isinstance(infos, dict):
        infos = [infos]

    lines = tuple(
        _make_line(board, info, rank)
        for rank, info in enumerate(infos, start=1)
    )
    best = infos[0] if infos else None
    best_move = best.get("pv", [None])[0] if best else None
    return PositionAnalysis(
        depth=depth,
        best_move_uci=best_move.uci() if best_move else None,
        best_move_san=board.san(best_move) if best_move else None,
        score=_score_from_info(best, board.turn) if best else EngineScore(0, None),
        top_lines=lines,
    )


def analyse_position(
    board: chess.Board,
    *,
    depth: int | None = None,
    num_lines: int = DEFAULT_TOP_LINES,
    engine: chess.engine.SimpleEngine | None = None,
    stockfish_path: str | None = None,
) -> PositionAnalysis:
    """Analyse one board; pass an open engine to reuse it for more positions."""
    if not isinstance(board, chess.Board):
        raise TypeError("board must be a validated python-chess Board.")
    if not board.is_valid():
        raise ValueError("Cannot analyse an invalid chess position.")
    if num_lines < 1:
        raise ValueError("num_lines must be at least 1.")

    chosen_depth = configured_depth(depth)
    session = engine_session(stockfish_path) if engine is None else nullcontext(engine)
    with session as active_engine:
        return _analyse_with_engine(board, active_engine, chosen_depth, num_lines)
