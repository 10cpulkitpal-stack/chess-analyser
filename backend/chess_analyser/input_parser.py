"""Parse and validate PGN games and FEN positions."""

from io import StringIO
from pathlib import Path

import chess
import chess.pgn


class InputValidationError(ValueError):
    """Raised when supplied PGN or FEN text is invalid or incomplete."""


_FEN_STATUS_MESSAGES = (
    (chess.STATUS_NO_WHITE_KING, "the white king is missing"),
    (chess.STATUS_NO_BLACK_KING, "the black king is missing"),
    (chess.STATUS_TOO_MANY_KINGS, "a side has more than one king"),
    (chess.STATUS_TOO_MANY_WHITE_PAWNS, "there are too many white pawns"),
    (chess.STATUS_TOO_MANY_BLACK_PAWNS, "there are too many black pawns"),
    (chess.STATUS_PAWNS_ON_BACKRANK, "a pawn is on the first or eighth rank"),
    (chess.STATUS_TOO_MANY_CHECKERS, "the side to move is checking with too many pieces"),
    (chess.STATUS_IMPOSSIBLE_CHECK, "the kings are in an impossible check position"),
    (chess.STATUS_OPPOSITE_CHECK, "the side that just moved left its own king in check"),
)


def parse_pgn(pgn_text: str) -> chess.pgn.Game:
    """Parse one PGN game, rejecting empty input and parser errors."""
    if not isinstance(pgn_text, str) or not pgn_text.strip():
        raise InputValidationError("PGN is empty. Paste a game in PGN format.")

    stream = StringIO(pgn_text)
    try:
        game = chess.pgn.read_game(stream)
    except (ValueError, UnicodeError) as exc:
        raise InputValidationError(f"Could not read the PGN: {exc}") from exc

    if game is None:
        raise InputValidationError("No PGN game was found. Check the pasted text.")
    if game.errors:
        details = "; ".join(str(error) for error in game.errors)
        raise InputValidationError(f"PGN contains invalid or illegal moves: {details}")
    if not any(game.mainline_moves()):
        raise InputValidationError("The PGN contains no moves to analyse.")

    try:
        extra_game = chess.pgn.read_game(stream)
    except (ValueError, UnicodeError) as exc:
        raise InputValidationError(f"Could not read the PGN: {exc}") from exc
    if extra_game is not None:
        raise InputValidationError(
            "The input contains more than one game. Provide a PGN with one game at a time."
        )

    return game


def parse_pgn_file(path: str | Path) -> chess.pgn.Game:
    """Read and parse a single-game .pgn file."""
    pgn_path = Path(path).expanduser()
    if pgn_path.suffix.lower() != ".pgn":
        raise InputValidationError("Please choose a file with the .pgn extension.")
    try:
        pgn_text = pgn_path.read_text(encoding="utf-8-sig")
    except FileNotFoundError as exc:
        raise InputValidationError(f"PGN file not found: {pgn_path}") from exc
    except PermissionError as exc:
        raise InputValidationError(f"Cannot read PGN file: {pgn_path}") from exc
    except UnicodeDecodeError as exc:
        raise InputValidationError("The PGN file must be readable as UTF-8 text.") from exc
    except OSError as exc:
        raise InputValidationError(f"Could not read PGN file: {exc}") from exc
    return parse_pgn(pgn_text)


def parse_fen(fen_text: str) -> chess.Board:
    """Parse a FEN string and ensure it describes a valid chess position."""
    if not isinstance(fen_text, str) or not fen_text.strip():
        raise InputValidationError("FEN is empty. Paste a six-field FEN position.")

    try:
        board = chess.Board(fen_text.strip())
    except ValueError as exc:
        raise InputValidationError(
            f"Invalid FEN format. A FEN must contain six valid fields: {exc}"
        ) from exc

    status = board.status()
    if status != chess.STATUS_VALID:
        problems = [
            message
            for flag, message in _FEN_STATUS_MESSAGES
            if status & flag
        ]
        explanation = "; ".join(problems) or "the position is not legally valid"
        raise InputValidationError(f"Invalid FEN position: {explanation}.")

    return board

