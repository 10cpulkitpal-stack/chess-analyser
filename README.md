# Chess Analyser

A React and TypeScript frontend backed by a Python FastAPI service, `python-chess`, Stockfish over UCI, and a local SQLite database.

## Requirements

- Python 3.10 or newer
- Node.js 20.19+ (or 22.12+)
- Stockfish for your operating system

Set `STOCKFISH_PATH` to the Stockfish executable, or update `backend/chess_analyser/config.py`.

## Local development

From the project root, install backend dependencies and start the API:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
\.venv\Scripts\python.exe -m backend.run_local
```

In a second PowerShell window, start the frontend:

```powershell
cd frontend
npm ci
npm run dev
```

Open the Vite URL printed in the terminal (normally `http://localhost:5173`). Vite proxies `/api` requests to the Python service at `http://127.0.0.1:8000`.

## Production-style local run

Build the frontend, then start FastAPI:

```powershell
cd frontend
npm ci
npm run build
cd ..
\.venv\Scripts\python.exe -m backend.run_local
```

Open <http://127.0.0.1:8000>. FastAPI serves the compiled React app and its assets alongside the analysis API. SQLite history is stored in `backend/data/chess_analyser.sqlite3`.

## Features

- PGN and FEN validation and analysis
- Stockfish move evaluations and best lines
- Streaming move-by-move PGN analysis progress
- Move labels, player accuracy estimates, board review, and evaluation graph
- SQLite-backed saved analyses and history

The review labels and accuracy scores are configurable estimates; they are not Chess.com's proprietary calculations.
