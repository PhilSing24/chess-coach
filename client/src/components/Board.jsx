import React from 'react';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function pieceImg(piece) {
  // piece: { type: 'p'|'n'|..., color: 'w'|'b' }
  return `/pieces/${piece.color}${piece.type.toUpperCase()}.svg`;
}

export default function Board({ game, selected, legalTargets, lastMove, onSquareClick, thinking }) {
  const board = game.board(); // [0] = rank 8
  const inCheck = game.inCheck();
  const turn = game.turn();

  // Find the checked king's square for highlighting.
  let checkedKingSq = null;
  if (inCheck) {
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const sq = board[r][f];
        if (sq && sq.type === 'k' && sq.color === turn) {
          checkedKingSq = FILES[f] + (8 - r);
        }
      }
    }
  }

  return (
    <div className={`board ${thinking ? 'board-locked' : ''}`}>
      {board.map((rank, r) =>
        rank.map((sq, f) => {
          const square = FILES[f] + (8 - r);
          const isLight = (r + f) % 2 === 0;
          const isSelected = selected === square;
          const isTarget = legalTargets.includes(square);
          const isCapture = isTarget && sq != null;
          const isLast = lastMove && (lastMove.from === square || lastMove.to === square);
          const isCheck = square === checkedKingSq;
          return (
            <div
              key={square}
              className={[
                'square',
                isLight ? 'light' : 'dark',
                isSelected ? 'selected' : '',
                isLast ? 'last-move' : '',
                isCheck ? 'in-check' : ''
              ].join(' ')}
              onClick={() => onSquareClick(square)}
            >
              {sq && <img className="piece" src={pieceImg(sq)} alt={`${sq.color}${sq.type}`} draggable={false} />}
              {isTarget && !isCapture && <div className="dot" />}
              {isCapture && <div className="capture-ring" />}
              {f === 0 && <span className="coord rank-coord">{8 - r}</span>}
              {r === 7 && <span className="coord file-coord">{FILES[f]}</span>}
            </div>
          );
        })
      )}
    </div>
  );
}
