"""Small lifecycle wrapper for a Stockfish UCI process."""

from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

import chess.engine

from .config import DEFAULT_ENGINE_DEPTH, STOCKFISH_PATH


def start_engine(path: str | Path | None = None) -> chess.engine.SimpleEngine:
    """Start Stockfish and return a python-chess engine connection."""
    configured_path = path if path is not None else STOCKFISH_PATH
    if not str(configured_path).strip():
        raise FileNotFoundError(
            "Stockfish path is not configured. Set STOCKFISH_PATH in config.py "
            "or provide it with the STOCKFISH_PATH environment variable."
        )
    engine_path = Path(configured_path).expanduser()
    if not engine_path.is_file():
        raise FileNotFoundError(
            f"Stockfish executable not found at: {engine_path}. "
            "Check STOCKFISH_PATH in config.py."
        )

    try:
        return chess.engine.SimpleEngine.popen_uci(str(engine_path))
    except (chess.engine.EngineError, OSError) as exc:
        raise RuntimeError(
            f"Could not start Stockfish at {engine_path}: {exc}"
        ) from exc


@contextmanager
def engine_session(
    path: str | Path | None = None,
) -> Iterator[chess.engine.SimpleEngine]:
    """Start Stockfish for a block of work and always shut it down afterward."""
    engine = start_engine(path)
    try:
        yield engine
    finally:
        engine.quit()


def configured_depth(depth: int | None = None) -> int:
    """Return the requested depth, defaulting to the development setting."""
    result = DEFAULT_ENGINE_DEPTH if depth is None else depth
    if result < 1:
        raise ValueError("Engine depth must be a positive integer.")
    return result

