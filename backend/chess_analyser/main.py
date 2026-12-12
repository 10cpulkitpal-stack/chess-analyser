"""Temporary command-line entry point for checking the Stockfish connection."""

from .engine import engine_session


def main() -> None:
    try:
        with engine_session() as engine:
            name = engine.id.get("name", "Stockfish")
            print(f"Connected to {name} successfully.")
    except (FileNotFoundError, RuntimeError) as exc:
        raise SystemExit(f"Engine connection failed: {exc}") from exc


if __name__ == "__main__":
    main()

