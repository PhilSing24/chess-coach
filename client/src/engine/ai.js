// Built-in computer opponent.
// Isolated interface: chooseMove(game, level) -> { move, score }
// To upgrade to Stockfish later, replace only this module.

const PIECE_VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

// Piece-square tables (from White's perspective, a8 = index 0).
const PST = {
  p: [
    0, 0, 0, 0, 0, 0, 0, 0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
    5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0,
    5, -5, -10, 0, 0, -10, -5, 5,
    5, 10, 10, -20, -20, 10, 10, 5,
    0, 0, 0, 0, 0, 0, 0, 0
  ],
  n: [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 0, 0, 0, -20, -40,
    -30, 0, 10, 15, 15, 10, 0, -30,
    -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30,
    -30, 5, 10, 15, 15, 10, 5, -30,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50
  ],
  b: [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 10, 10, 5, 0, -10,
    -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 5, 0, 0, 0, 0, 5, -10,
    -20, -10, -10, -10, -10, -10, -10, -20
  ],
  r: [
    0, 0, 0, 0, 0, 0, 0, 0,
    5, 10, 10, 10, 10, 10, 10, 5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    0, 0, 0, 5, 5, 0, 0, 0
  ],
  q: [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5,
    -10, 5, 5, 5, 5, 5, 0, -10,
    -10, 0, 5, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20
  ],
  k: [
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20,
    20, 30, 10, 0, 0, 10, 30, 20
  ]
};

// Static evaluation in centipawns, positive = White better.
export function evaluate(game) {
  if (game.isCheckmate()) return game.turn() === 'w' ? -100000 : 100000;
  if (game.isDraw() || game.isStalemate()) return 0;

  let score = 0;
  const board = game.board(); // board[0] = rank 8
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = board[r][f];
      if (!sq) continue;
      const idx = r * 8 + f;
      const pst = PST[sq.type];
      if (sq.color === 'w') {
        score += PIECE_VALUE[sq.type] + pst[idx];
      } else {
        // Mirror the table vertically for Black.
        const mirror = (7 - r) * 8 + f;
        score -= PIECE_VALUE[sq.type] + pst[mirror];
      }
    }
  }
  return score;
}

function orderedMoves(game) {
  const moves = game.moves({ verbose: true });
  // Captures and promotions first: cheap, big alpha-beta speedup.
  return moves.sort((a, b) => {
    const va = (a.captured ? PIECE_VALUE[a.captured] : 0) + (a.promotion ? 800 : 0);
    const vb = (b.captured ? PIECE_VALUE[b.captured] : 0) + (b.promotion ? 800 : 0);
    return vb - va;
  });
}

function alphabeta(game, depth, alpha, beta, maximizing) {
  if (depth === 0 || game.isGameOver()) {
    return evaluate(game);
  }
  const moves = orderedMoves(game);
  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      game.move(m);
      best = Math.max(best, alphabeta(game, depth - 1, alpha, beta, false));
      game.undo();
      alpha = Math.max(alpha, best);
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      game.move(m);
      best = Math.min(best, alphabeta(game, depth - 1, alpha, beta, true));
      game.undo();
      beta = Math.min(beta, best);
      if (beta <= alpha) break;
    }
    return best;
  }
}

// Levels: 1 = Beginner (~800), 2 = Casual (~1200), 3 = Club (~1600).
const LEVEL_CONFIG = {
  1: { depth: 1, blunderChance: 0.35 },
  2: { depth: 2, blunderChance: 0.12 },
  3: { depth: 3, blunderChance: 0 }
};

// The computer plays Black (minimizing side). Returns { move, score } where
// score is centipawns from White's perspective after the chosen move.
export function chooseMove(game, level) {
  const cfg = LEVEL_CONFIG[level] || LEVEL_CONFIG[2];
  const moves = orderedMoves(game);
  if (moves.length === 0) return null;

  // Occasional imperfection at lower levels: pick a random legal move.
  if (Math.random() < cfg.blunderChance) {
    const m = moves[Math.floor(Math.random() * moves.length)];
    game.move(m);
    const score = evaluate(game);
    game.undo();
    return { move: m, score: score / 100 };
  }

  let bestMove = null;
  let bestScore = Infinity; // Black minimizes White's score.
  for (const m of moves) {
    game.move(m);
    const score = alphabeta(game, cfg.depth - 1, -Infinity, Infinity, true);
    game.undo();
    if (score < bestScore) {
      bestScore = score;
      bestMove = m;
    }
  }
  return { move: bestMove, score: bestScore / 100 };
}

// Quick eval for the bar after the player's own move (pawns, White perspective).
export function quickEval(game) {
  return evaluate(game) / 100;
}
