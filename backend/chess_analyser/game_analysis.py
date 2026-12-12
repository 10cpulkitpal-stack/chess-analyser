"""Move-by-move PGN analysis using a single Stockfish process."""

import chess
import chess.engine
import chess.pgn

from .analysis import EngineScore, analyse_position
from .classifier import accuracy_score, classify_move, expected_points, is_piece_sacrifice
from .config import CLASSIFICATION
from .engine import engine_session


def _opposite(score: EngineScore) -> EngineScore:
    if score.mate_in is not None:
        return EngineScore(centipawns=None, mate_in=-score.mate_in)
    return EngineScore(centipawns=-(score.centipawns or 0), mate_in=None)


def _score_dict(score: EngineScore) -> dict:
    return {"centipawns": score.centipawns, "mate_in": score.mate_in, "text": score.text}


def iter_analyse_game(game: chess.pgn.Game, depth: int):
    """Yield start, per-move progress, and final summary events for a parsed game."""
    board = game.board()
    starting_fen = board.fen()
    mainline = list(game.mainline_moves())
    total_moves = len(mainline)
    headers = dict(game.headers)
    yield {
        "type": "start",
        "total_moves": total_moves,
        "headers": headers,
        "starting_fen": starting_fen,
        "depth": depth,
    }

    rows = []
    losses = {"White": [], "Black": []}
    labels = ("Brilliant", "Great", "Best", "Excellent", "Good", "Okay", "Inaccuracy", "Mistake", "Blunder")
    counts = {side: {label: 0 for label in labels} for side in ("White", "Black")}
    with engine_session() as engine:
        position = analyse_position(board, depth=depth, num_lines=1, engine=engine)
        for ply, move in enumerate(mainline, start=1):
            player_color = board.turn
            player = "White" if player_color == chess.WHITE else "Black"
            san = board.san(move)
            before_score = position.score
            best_move_san = position.best_move_san
            best_move_uci = position.best_move_uci
            fen_before = board.fen()
            board_before = board.copy()
            board.push(move)
            position = analyse_position(board, depth=depth, num_lines=1, engine=engine)
            after_score = _opposite(position.score)
            point_loss = max(0.0, expected_points(before_score) - expected_points(after_score))
            label = classify_move(
                played_best=move.uci() == best_move_uci,
                expected_loss=point_loss,
                before_score=before_score,
                after_score=after_score,
                sacrifice=is_piece_sacrifice(board_before, board, move, player_color),
            )
            losses[player].append(point_loss)
            counts[player][label] += 1
            row = {
                "ply": ply,
                "move_number": (ply + 1) // 2,
                "player": player,
                "played_move": san,
                "played_move_uci": move.uci(),
                "best_move": best_move_san,
                "best_move_uci": best_move_uci,
                "fen_before": fen_before,
                "fen_after": board.fen(),
                "evaluation_before": _score_dict(before_score),
                "evaluation_after": _score_dict(after_score),
                "expected_points_loss": round(point_loss, 4),
                "classification": label,
            }
            rows.append(row)
            yield {
                "type": "progress",
                "ply": ply,
                "total_moves": total_moves,
                "move": row,
            }

    summaries = {
        side.lower(): {
            "accuracy": accuracy_score(losses[side]),
            "move_count": len(losses[side]),
            "classifications": counts[side],
        }
        for side in ("White", "Black")
    }
    yield {
        "type": "done",
        "result": {
            "kind": "pgn",
            "headers": headers,
            "starting_fen": starting_fen,
            "depth": depth,
            "moves": rows,
            "move_count": len(rows),
            "summary": summaries,
            "classification_settings": dict(CLASSIFICATION),
        },
    }


def analyse_game(game: chess.pgn.Game, depth: int) -> dict:
    """Analyse a parsed game's positions, returning evaluations per played move."""
    result = {}
    for event in iter_analyse_game(game, depth):
        if event["type"] == "done":
            result = event["result"]
    return result
