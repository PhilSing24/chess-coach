# Chess Coach

Play chess against a computer with **Claude as your live coach**. After every move pair, the coach comments on what happened and warns you about threats — and a "Help next move" button gives you the best move with the rationale behind it. Built with React, chess.js, and the Anthropic API.

![Chess Coach in action](docs/screenshot.png)

## Features

- **Live AI coaching** — Claude watches the game and comments after each exchange: brief by default, detailed when something important happens (blunders, tactics, threats). It never spoils your next move unless you ask.
- **Help next move** — on demand, the coach suggests a concrete move and explains why.
- **Ask anything** — a chat box to question the coach in plain language ("why was that bad?", "what is d5?").
- **Built-in opponent** — a minimax engine with three difficulty levels: Beginner (~800), Casual (~1200), Club (~1600).
- **Evaluation bar** — a live indicator of who is winning, in pawns.
- **Professional board** — the open-source cburnett piece set (as used by Lichess), legal-move highlights, last-move and check indicators, undo.

## Architecture

```
chess-coach/
├── client/   React (Vite) front end
│   └── src/
│       ├── components/   Board, EvalBar, CoachPanel
│       └── engine/ai.js  minimax opponent (isolated — swappable for Stockfish)
└── server/   minimal Node/Express proxy
    └── server.js         holds the Anthropic API key, builds the coach prompts
```

The browser never sees the API key: the client calls `/api/coach` on the local Node server, which forwards to the Anthropic API. The coach's entire personality lives in one system prompt in `server/server.js`.

## Setup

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
| Opponent strength | in-app dropdown | depth & blunder chance in `client/src/engine/ai.js` |

## Roadmap

- [ ] Engine-backed "Help next move" (engine picks the move, Claude explains it)
- [ ] Stockfish WASM opponent for higher difficulty levels and an accurate eval bar
- [ ] Replay famous games with guess-the-move coaching
- [ ] Pawn promotion choice (currently auto-queens)

## Credits

- [chess.js](https://github.com/jhlywa/chess.js) — game logic
- [cburnett piece set](https://github.com/lichess-org/lila/tree/master/public/piece/cburnett) — board graphics (CC BY-SA / GPL, via Lichess)
- [Anthropic API](https://docs.anthropic.com) — the coach
