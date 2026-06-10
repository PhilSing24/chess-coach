# Chess Coach

Play chess against a computer with **Claude as your live coach**. After every move pair, the coach comments on what happened and warns you about threats — and a "Help next move" button gives you the best move with the rationale behind it. Built with React, chess.js, and the Anthropic API.

| Coach mode | Analysis mode |
|---|---|
| ![Coach view](docs/screenshot-coach.png) | ![Analysis view](docs/screenshot-analysis.png) |

## Features

- **Live AI coaching** — Claude watches the game and comments after each exchange: brief by default, detailed when something important happens (blunders, tactics, threats). It never spoils your next move unless you ask.
- **Help next move** — on demand, Stockfish picks the best move and Claude explains the rationale in plain language.
- **Ask anything** — a chat box to question the coach in plain language ("why was that bad?", "what is d5?").
- **Stockfish opponent** — the real engine (Stockfish 18 WASM, in a Web Worker) with five difficulty levels from Casual (~1200) to Grandmaster (~2500).
- **Evaluation readout** — a live, plain-language indicator of who is winning ("You're ahead by 1.3 pawns"), backed by Stockfish's evaluation, plus a visual bar.
- **Analysis tab** — a live advantage graph (Stockfish eval after every half-move) and a centipawn-loss histogram of your moves, color-graded from fine (green) to blunder (red), with an average-CPL accuracy summary.
- **Professional board** — the open-source cburnett piece set (as used by Lichess), legal-move highlights, last-move and check indicators, undo.

## Architecture

```
chess-coach/
├── client/   React (Vite) front end
│   └── src/
│       ├── components/   Board, EvalBar, CoachPanel, AnalysisPanel
│       └── engine/stockfish.js  Stockfish 18 (WASM worker) opponent + analysis
└── server/   minimal Node/Express proxy
    └── server.js         holds the Anthropic API key, builds the coach prompts
```

The browser never sees the API key: the client calls `/api/coach` on the local Node server, which forwards to the Anthropic API. The coach's entire personality lives in one system prompt in `server/server.js`.

## Run with Docker (one command)

The easiest way to run Chess Coach. **You need:** [Docker](https://docs.docker.com/get-docker/) installed and an [Anthropic API key](https://console.anthropic.com/settings/keys).

```bash
git clone <your-repo-url> chess-coach
cd chess-coach
echo "ANTHROPIC_API_KEY=sk-ant-your-key-here" > .env
docker compose up --build
```

Then open **http://localhost:3001** — board, coach, engine, and analysis all served from the single container. The API key stays in your local `.env` (never baked into the image). Stop with `Ctrl+C`, or run detached with `docker compose up -d` and stop with `docker compose down`.

Optional: change the coach model by adding `ANTHROPIC_MODEL=claude-haiku-4-5-20251001` to `.env`.

## Setup (for development)

Prerequisites: Node 20+ (via [nvm](https://github.com/nvm-sh/nvm)) and an [Anthropic API key](https://console.anthropic.com/settings/keys).

### 1. Server

```bash
cd server
npm install
cp .env.example .env     # then edit .env and paste your API key
npm start                # http://localhost:3001
```

### 2. Client (second terminal)

```bash
cd client
npm install
mkdir -p public/stockfish
cp node_modules/stockfish/bin/stockfish-18-lite-single.js public/stockfish/
cp node_modules/stockfish/bin/stockfish-18-lite-single.wasm public/stockfish/
npm run dev              # http://localhost:5173
```

Open **http://localhost:5173** — you play White; click a piece, then a highlighted square.

> **Note:** if `ANTHROPIC_API_KEY` is also exported in your shell (e.g. `~/.bashrc`), dotenv will not override it by default. Either keep both in sync, or use `dotenv.config({ override: true })` in `server.js`.

## Configuration

| Setting | Where | Notes |
|---|---|---|
| API key | `server/.env` | `ANTHROPIC_API_KEY=sk-ant-...` — never committed (gitignored) |
| Coach model | `server/.env` | `ANTHROPIC_MODEL`, e.g. `claude-sonnet-4-6` |
| Coach personality & verbosity | `server/server.js` | `buildSystemPrompt()` |
| Opponent strength | in-app dropdown | skill/movetime mapping in `LEVELS`, `client/src/App.jsx` |

## Roadmap

- [x] Engine-backed "Help next move" (engine picks the move, Claude explains it)
- [x] Stockfish WASM opponent for higher difficulty levels and an accurate eval bar
- [ ] Replay famous games with guess-the-move coaching
- [ ] Pawn promotion choice (currently auto-queens)
- [ ] Depth-based analysis evals + noise floor for steadier CPL numbers
- [ ] Post-game debrief mode (coach reviews the whole game at the end)

## Credits

- [chess.js](https://github.com/jhlywa/chess.js) — game logic
- [Stockfish / stockfish.js](https://github.com/nmrugg/stockfish.js) — the opponent and evaluation (GPLv3)
- [cburnett piece set](https://github.com/lichess-org/lila/tree/master/public/piece/cburnett) — board graphics (CC BY-SA / GPL, via Lichess)
- [Anthropic API](https://docs.anthropic.com) — the coach
