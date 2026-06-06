import React, { useCallback, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import Board from './components/Board.jsx';
import EvalBar from './components/EvalBar.jsx';
import CoachPanel from './components/CoachPanel.jsx';
import { chooseMove, quickEval } from './engine/ai.js';

const LEVELS = [
  { id: 1, name: 'Beginner', elo: '~800' },
  { id: 2, name: 'Casual', elo: '~1200' },
  { id: 3, name: 'Club', elo: '~1600' }
];

export default function App() {
  const gameRef = useRef(new Chess());
  const [, forceRender] = useState(0);
  const rerender = () => forceRender((n) => n + 1);

  const [level, setLevel] = useState(2);
  const [selected, setSelected] = useState(null);
  const [legalTargets, setLegalTargets] = useState([]);
  const [lastMove, setLastMove] = useState(null);
  const [evalScore, setEvalScore] = useState(0);
  const [thinking, setThinking] = useState(false); // computer is moving
  const [coachBusy, setCoachBusy] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'coach',
      text: "Welcome! You're White — click a piece to see its moves. I'll comment after each exchange, and you can ask me anything below."
    }
  ]);

  const game = gameRef.current;

  const addMessage = (msg) => setMessages((prev) => [...prev, msg]);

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

  const computerReply = (playerSan) => {
    setThinking(true);
    // Let React paint before the (synchronous) search runs.
    setTimeout(() => {
      const result = chooseMove(game, level);
      if (!result) {
        setThinking(false);
        return;
      }
      game.move(result.move);
      setLastMove({ from: result.move.from, to: result.move.to });
      setEvalScore(result.score);
      setThinking(false);
      rerender();

      const computerSan = result.move.san;
      addMessage({ role: 'moves', text: `You: ${playerSan}   ·   Computer: ${computerSan}` });

      if (game.isGameOver()) {
        finishGame(game.isCheckmate() ? 'black' : 'draw');
      } else {
        callCoach({
          mode: 'comment',
          lastPlayerMove: playerSan,
          lastComputerMove: computerSan,
          evalScore: result.score
        });
      }
    }, 50);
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
      setEvalScore(quickEval(game));
      rerender();

      if (game.isGameOver()) {
        addMessage({ role: 'moves', text: `You: ${move.san}` });
        finishGame(game.isCheckmate() ? 'white' : 'draw');
      } else {
        computerReply(move.san);
      }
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
    setEvalScore(0);
    setMessages([{ role: 'coach', text: 'Fresh board. Good luck — make your first move!' }]);
    rerender();
  };

  const undo = () => {
    if (thinking || game.history().length === 0) return;
    // Take back the computer's move and yours.
    game.undo();
    if (game.turn() !== 'w') game.undo();
    setSelected(null);
    setLegalTargets([]);
    setLastMove(null);
    setEvalScore(quickEval(game));
    addMessage({ role: 'moves', text: 'Move taken back.' });
    rerender();
  };

  const status = gameOverResult
    ? gameOverResult === 'draw'
      ? 'Game over — draw'
      : `Checkmate — ${gameOverResult === 'white' ? 'you win!' : 'computer wins'}`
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
          <CoachPanel
            messages={messages}
            busy={coachBusy}
            onAsk={(q) => {
              addMessage({ role: 'user', text: q });
              callCoach({ mode: 'question', question: q });
            }}
            onHint={() => {
              addMessage({ role: 'user', text: 'Help me with my next move.' });
              callCoach({ mode: 'hint' });
            }}
          />
        </aside>
      </main>
    </div>
  );
}
