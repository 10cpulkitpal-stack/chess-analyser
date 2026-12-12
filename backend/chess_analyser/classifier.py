"""Configurable expected-points move labels and player accuracy."""

from math import exp

import chess

from .analysis import EngineScore
from .config import CLASSIFICATION


def expected_points(score: EngineScore) -> float:
    """Approximate expected game points from a side-to-move centipawn score."""
    if score.mate_in is not None:
        if score.mate_in > 0:
            return 1.0
        if score.mate_in < 0:
            return 0.0
        return 0.0
    cp = score.centipawns or 0
    cp = max(-CLASSIFICATION["sigmoid_cp_limit"], min(CLASSIFICATION["sigmoid_cp_limit"], cp))
    k = CLASSIFICATION["sigmoid_slope"]
    return 1.0 / (1.0 + exp(-k * cp))


def is_piece_sacrifice(
    before: chess.Board, after: chess.Board, move: chess.Move, player: chess.Color
) -> bool:
    """Conservative v1 heuristic: a non-pawn is left attacked and undefended."""
    piece = after.piece_at(move.to_square)
    if piece is None or piece.piece_type in (chess.PAWN, chess.KING):
        return False
    if before.is_capture(move) or move.promotion is not None:
        return False
    threatened = after.is_attacked_by(not player, move.to_square)
    defended = after.is_attacked_by(player, move.to_square)
    return threatened and not defended


def classify_move(
    *,
    played_best: bool,
    expected_loss: float,
    before_score: EngineScore,
    after_score: EngineScore,
    sacrifice: bool = False,
) -> str:
    """Classify a move from expected-points loss plus simple special cases."""
    before_points = expected_points(before_score)
    after_points = expected_points(after_score)
    near_best = expected_loss <= CLASSIFICATION["excellent_max_loss"]

    # V1 Brilliant detection: near-best, sacrifices an undefended piece,
    # leaves a favourable position, and was not played from an already won game.
    if (
        sacrifice
        and near_best
        and after_points >= CLASSIFICATION["brilliant_min_after"]
        and before_points < CLASSIFICATION["already_winning_points"]
    ):
        return "Brilliant"

    # Great marks a near-best move that swings a losing game to at least equal.
    if (
        near_best
        and before_points <= CLASSIFICATION["great_before_max"]
        and after_points >= CLASSIFICATION["great_after_min"]
    ):
        return "Great"

    if played_best:
        return "Best"
    if expected_loss <= CLASSIFICATION["excellent_max_loss"]:
        return "Excellent"
    if expected_loss <= CLASSIFICATION["good_max_loss"]:
        return "Good"
    if expected_loss <= CLASSIFICATION["okay_max_loss"]:
        return "Okay"
    if expected_loss <= CLASSIFICATION["inaccuracy_max_loss"]:
        return "Inaccuracy"
    if expected_loss <= CLASSIFICATION["mistake_max_loss"]:
        return "Mistake"
    return "Blunder"


def accuracy_score(losses: list[float]) -> float | None:
    """Simple, transparent accuracy approximation based on average point loss."""
    if not losses:
        return None
    average_loss = sum(losses) / len(losses)
    return round(max(0.0, min(100.0, 100.0 * (1.0 - average_loss))), 1)
