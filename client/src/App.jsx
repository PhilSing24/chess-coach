import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import Board from './components/Board.jsx';
import EvalBar from './components/EvalBar.jsx';
import CoachPanel from './components/CoachPanel.jsx';
import AnalysisPanel from './components/AnalysisPanel.jsx';
import { engineMove, engineBest, engineEval, preloadEngine } from './engine/stockfish.js';

const LEVELS = [
  { id: 1, name: 'Casual', elo: '~1200', skill: 2, movetime: 300 },
  { id: 2, name: 'Club', elo: '~1600', skill: 6, movetime: 500 },
  { id: 3, name: 'Strong', elo: '~1900', skill: 10, movetime: 700 },
  { id: 4, name: 'Expert', elo: '~2200', skill: 14, movetime: 900 },
  { id: 5, name: 'Grandmaster', elo: '~2500', skill: 20, movetime: 1200 }
];

function uciToMove(uci) {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4, 5) || undefined };
}

export default function App() {
  const gameRef = useRef(new Chess());
  const [, forceRender] = useState(0);
  const rerender = () => forceRender((n) => n + 1);

  const [level, setLevel] = useState(1);
  const [selected, setSelected] = useState(null);
  const [legalTargets, setLegalTargets] = useState([]);
  const [lastMove, setLastMove] = useState(null);
  const [evalScore, setEvalScore] = useState(0.2);
  const [evalHistory, setEvalHistory] = useState([]);
  const [tab, setTab] = useState('coach');
  const [thinking, setThinking] = useState(false); // computer is moving
  const [engineReady, setEngineReady] = useState(false);
  const [coachBusy, setCoachBusy] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'coach',
      text: "Welcome! You're White — click a piece to see its moves. I'll comment after each exchange, and you can ask me anything below."
    }
  ]);

  const game = gameRef.current;

  const addMessage = (msg) => setMessages((prev) => [...prev, msg]);

  const seedBaseline = useCallback(async (fen) => {
    try {
      const r = await engineEval(fen);
      setEvalHistory([{ ply: 0, san: 'start', side: null, pawns: r.pawns }]);
      setEvalScore(r.pawns);
    } catch {
      setEvalHistory([{ ply: 0, san: 'start', side: null, pawns: 0.2 }]);
    }
  }, []);

  useEffect(() => {
    preloadEngine()
      .then(() => {
        setEngineReady(true);
        seedBaseline(gameRef.current.fen());
      })
      .catch(() =>
        addMessage({
          role: 'coach',
          text: 'The Stockfish engine failed to load. Check that the files are in client/public/stockfish/ (see README).'
        })
      );
  }, [seedBaseline]);

  const gameOverResult = (() => {
    if (!game.isGameOver()) return null;
    if (game.isCheckmate()) return game.turn() === 'b' ? 'white' : 'black';
    return 'draw';
  })();

  const callCoach = useCallback(
    async (payload) => {
      setCoachBusy(true);
      try {
        const res = await fetch('/api/coach', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fen: game.fen(),
            history: game.history(),
            level,
            ...payload
          })
        });
        const data = await res.json();
        addMessage({ role: 'coach', text: data.text || data.error || 'Sorry, I lost my train of thought.' });
      } catch {
        addMessage({ role: 'coach', text: 'I cannot reach the coach server — is it running on port 3001?' });
      } finally {
        setCoachBusy(false);
      }
    },
    [game, level]
  );

  const finishGame = (result) => {
    const text = result === 'white' ? 'You win — checkmate!' : result === 'black' ? 'Checkmate — the computer wins.' : 'Draw.';
    addMessage({ role: 'moves', text });
    callCoach({ mode: 'gameover', result: text });
  };

  // Evaluate the current position and append to the analysis series.
  const recordEval = async (san, side) => {
    const ply = game.history().length;
    let pawns;
    if (game.isCheckmate()) {
      pawns = game.turn() === 'b' ? 99 : -99;
    } else if (game.isGameOver()) {
      pawns = 0;
    } else {
      try {
        const r = await engineEval(game.fen());
        pawns = r.pawns;
      } catch {
        pawns = null;
      }
    }
    if (pawns !== null) {
      setEvalHistory((prev) => [...prev.filter((h) => h.ply < ply), { ply, san, side, pawns }]);
      setEvalScore(pawns);
    }
    return pawns;
  };

  const computerReply = async (playerSan) => {
    try {
      const cfg = LEVELS.find((l) => l.id === level) || LEVELS[0];
      const r = await engineMove(game.fen(), cfg);
      if (!r || !r.best) {
        setThinking(false);
        return;
      }
      const move = game.move(uciToMove(r.best));
      setLastMove({ from: move.from, to: move.to });
      rerender();

      addMessage({ role: 'moves', text: `You: ${playerSan}   ·   Computer: ${move.san}` });

      const pawns = await recordEval(move.san, 'b');
      setThinking(false);

      if (game.isGameOver()) {
        finishGame(game.isCheckmate() ? 'black' : 'draw');
      } else {
        callCoach({
          mode: 'comment',
          lastPlayerMove: playerSan,
          lastComputerMove: move.san,
          evalScore: typeof pawns === 'number' ? pawns : undefined
        });
      }
    } catch {
      setThinking(false);
      addMessage({ role: 'coach', text: 'The engine had a hiccup making its move. Try again or start a new game.' });
    }
  };

  const afterPlayerMove = async (move) => {
    setThinking(true);
    await recordEval(move.san, 'w');
    if (game.isGameOver()) {
      setThinking(false);
      addMessage({ role: 'moves', text: `You: ${move.san}` });
      finishGame(game.isCheckmate() ? 'white' : 'draw');
      return;
    }
    computerReply(move.san);
  };

  const onSquareClick = (square) => {
    if (thinking || game.isGameOver() || game.turn() !== 'w') return;

    const piece = game.get(square);

    // Select own piece (or reselect).
    if (piece && piece.color === 'w') {
      setSelected(square);
      setLegalTargets(game.moves({ square, verbose: true }).map((m) => m.to));
      return;
    }

    // Attempt a move to the clicked square.
    if (selected && legalTargets.includes(square)) {
      const move = game.move({ from: selected, to: square, promotion: 'q' });
      setSelected(null);
      setLegalTargets([]);
      setLastMove({ from: move.from, to: move.to });
      rerender();
      afterPlayerMove(move);
      return;
    }

    // Clicked elsewhere: clear selection.
    setSelected(null);
    setLegalTargets([]);
  };

  const newGame = () => {
    gameRef.current = new Chess();
    setSelected(null);
    setLegalTargets([]);
    setLastMove(null);
    setEvalScore(0.2);
    setEvalHistory([]);
    setTab('coach');
    setMessages([{ role: 'coach', text: 'Fresh board. Good luck — make your first move!' }]);
    rerender();
    if (engineReady) seedBaseline(gameRef.current.fen());
  };

  const undo = () => {
    if (thinking || game.history().length === 0) return;
    // Take back the computer's move and yours.
    game.undo();
    if (game.turn() !== 'w') game.undo();
    const plies = game.history().length;
    setEvalHistory((prev) => {
      const kept = prev.filter((h) => h.ply <= plies);
      const last = kept[kept.length - 1];
      if (last) setEvalScore(last.pawns);
      return kept;
    });
    setSelected(null);
    setLegalTargets([]);
    setLastMove(null);
    addMessage({ role: 'moves', text: 'Move taken back.' });
    rerender();
  };

  const helpNextMove = async () => {
    if (thinking || coachBusy || game.isGameOver() || game.turn() !== 'w') return;
    addMessage({ role: 'user', text: 'Help me with my next move.' });
    setCoachBusy(true);
    try {
      const r = await engineBest(game.fen());
      if (r && r.best) {
        const probe = new Chess(game.fen());
        const san = probe.move(uciToMove(r.best)).san;
        setCoachBusy(false);
        await callCoach({ mode: 'hint', suggestedMove: san });
        return;
      }
      setCoachBusy(false);
      callCoach({ mode: 'hint' });
    } catch {
      setCoachBusy(false);
      callCoach({ mode: 'hint' });
    }
  };

  const evalState = (() => {
    if (gameOverResult === 'white') return { text: 'You won the game', cls: 'ahead' };
    if (gameOverResult === 'black') return { text: 'The computer won', cls: 'behind' };
    if (gameOverResult === 'draw') return { text: 'Game drawn', cls: 'equal' };
    const s = evalScore || 0;
    if (s >= 50) return { text: 'You have a forced checkmate', cls: 'ahead' };
    if (s <= -50) return { text: 'The computer has a forced checkmate', cls: 'behind' };
    const fmt = Math.abs(s).toFixed(1);
    if (s > 0.3) return { text: `You're ahead by ${fmt} pawns`, cls: 'ahead' };
    if (s < -0.3) return { text: `Computer leads by ${fmt} pawns`, cls: 'behind' };
    return { text: 'Even game', cls: 'equal' };
  })();

  const status = gameOverResult
    ? gameOverResult === 'draw'
      ? 'Game over — draw'
      : `Checkmate — ${gameOverResult === 'white' ? 'you win!' : 'computer wins'}`
    : !engineReady
      ? 'Loading engine…'
      : thinking
        ? 'Computer is thinking…'
        : game.inCheck()
          ? 'Your move — you are in check!'
          : 'Your move';

  return (
    <div className="app">
      <header className="topbar">
        <h1>
          Chess <em>Coach</em>
        </h1>
        <span className="status">{status}</span>
      </header>

      <main className="layout">
        <section className="left">
          <div className="board-row">
            <EvalBar score={evalScore} gameOverResult={gameOverResult} />
            <Board
              game={game}
              selected={selected}
              legalTargets={legalTargets}
              lastMove={lastMove}
              onSquareClick={onSquareClick}
              thinking={thinking}
            />
          </div>
          <div className={`eval-readout ${evalState.cls}`}>{evalState.text}</div>
          <div className="controls">
            <button className="btn btn-primary" onClick={newGame}>
              New game
            </button>
            <button className="btn" onClick={undo} disabled={thinking || game.history().length === 0}>
              Undo
            </button>
            <label className="level-select">
              Opponent
              <select value={level} onChange={(e) => setLevel(Number(e.target.value))}>
                {LEVELS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.elo})
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <aside className="right">
          <div className="tabs">
            <button className={`tab-btn ${tab === 'coach' ? 'active' : ''}`} onClick={() => setTab('coach')}>
              Coach
            </button>
            <button className={`tab-btn ${tab === 'analysis' ? 'active' : ''}`} onClick={() => setTab('analysis')}>
              Analysis
            </button>
          </div>
          {tab === 'coach' ? (
            <CoachPanel
              messages={messages}
              busy={coachBusy}
              onAsk={(q) => {
                addMessage({ role: 'user', text: q });
                callCoach({ mode: 'question', question: q });
              }}
              onHint={helpNextMove}
            />
          ) : (
            <AnalysisPanel history={evalHistory} />
          )}
        </aside>
      </main>
    </div>
  );
}
