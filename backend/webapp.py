"""Local web API and static frontend for the chess analyser."""

import json
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field

from backend.chess_analyser.analysis import analyse_position
from backend.chess_analyser.config import DEFAULT_ENGINE_DEPTH
from backend.chess_analyser.game_analysis import analyse_game, iter_analyse_game
from backend.chess_analyser.input_parser import InputValidationError, parse_fen, parse_pgn
from backend.database import delete_analysis, get_analysis, initialize_database, list_analyses, save_analysis


FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"
FRONTEND_BUILD_DIR = FRONTEND_DIR / "dist"
app = FastAPI(title="Chess Analyser", version="0.1.0")


class PGNRequest(BaseModel):
    pgn: str = Field(min_length=1, max_length=200_000)
    depth: int = Field(default=DEFAULT_ENGINE_DEPTH, ge=1, le=30)


class FENRequest(BaseModel):
    fen: str = Field(min_length=1, max_length=500)
    depth: int = Field(default=DEFAULT_ENGINE_DEPTH, ge=1, le=30)


@app.on_event("startup")
def startup() -> None:
    initialize_database()


@app.get("/")
def home() -> FileResponse:
    index = FRONTEND_BUILD_DIR / "index.html"
    if not index.is_file():
        raise HTTPException(
            status_code=503,
            detail="The frontend has not been built. Run `npm run build` in the frontend folder.",
        )
    return FileResponse(index)


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}


@app.post("/api/analyze/pgn")
def analyze_pgn(request: PGNRequest) -> dict:
    try:
        game = parse_pgn(request.pgn)
        result = analyse_game(game, request.depth)
    except InputValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except (FileNotFoundError, RuntimeError) as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    analysis_id = save_analysis("pgn", request.depth, request.pgn, result)
    return {"id": analysis_id, **result}


@app.post("/api/analyze/pgn/stream")
def analyze_pgn_stream(request: PGNRequest) -> StreamingResponse:
    try:
        game = parse_pgn(request.pgn)
    except InputValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    def event_stream():
        try:
            for event in iter_analyse_game(game, request.depth):
                if event["type"] == "done":
                    result = event["result"]
                    analysis_id = save_analysis("pgn", request.depth, request.pgn, result)
                    payload = {"type": "done", "result": {"id": analysis_id, **result}}
                else:
                    payload = event
                yield f"data: {json.dumps(payload)}\n\n"
        except (InputValidationError, FileNotFoundError, RuntimeError) as exc:
            yield f"data: {json.dumps({'type': 'error', 'detail': str(exc)})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.post("/api/analyze/fen")
def analyze_fen(request: FENRequest) -> dict:
    try:
        board = parse_fen(request.fen)
        result = analyse_position(board, depth=request.depth)
    except InputValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except (FileNotFoundError, RuntimeError) as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    payload = {
        "kind": "fen",
        "depth": result.depth,
        "fen": board.fen(),
        "best_move_uci": result.best_move_uci,
        "best_move_san": result.best_move_san,
        "score": {"centipawns": result.score.centipawns, "mate_in": result.score.mate_in, "text": result.score.text},
        "top_lines": [
            {"rank": line.rank, "score": {"centipawns": line.score.centipawns, "mate_in": line.score.mate_in, "text": line.score.text}, "moves_san": list(line.moves_san), "moves_uci": list(line.moves_uci)}
            for line in result.top_lines
        ],
    }
    analysis_id = save_analysis("fen", request.depth, request.fen, payload)
    return {"id": analysis_id, **payload}


@app.get("/api/history")
def history() -> list[dict]:
    return list_analyses()


@app.get("/api/history/{analysis_id}")
def history_item(analysis_id: int) -> dict:
    item = get_analysis(analysis_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Analysis not found.")
    return item


@app.delete("/api/history/{analysis_id}")
def remove_history_item(analysis_id: int) -> dict:
    if not delete_analysis(analysis_id):
        raise HTTPException(status_code=404, detail="Analysis not found.")
    return {"deleted": True}


@app.get("/{requested_path:path}")
def frontend_file(requested_path: str) -> FileResponse:
    """Serve built assets and let the React app own client-side paths."""
    build_root = FRONTEND_BUILD_DIR.resolve()
    requested_file = (build_root / requested_path).resolve()
    if build_root not in requested_file.parents and requested_file != build_root:
        raise HTTPException(status_code=404, detail="Not found.")
    if requested_file.is_file():
        return FileResponse(requested_file)
    index = build_root / "index.html"
    if index.is_file():
        return FileResponse(index)
    raise HTTPException(status_code=404, detail="Not found.")
