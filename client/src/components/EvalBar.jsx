import React from 'react';

// score: pawns, positive = White better. Map to a percentage with a sigmoid
// so the bar moves visibly near 0 and saturates for big advantages.
export default function EvalBar({ score, gameOverResult }) {
  let whiteShare;

  if (gameOverResult === 'white') {
    whiteShare = 100;
  } else if (gameOverResult === 'black') {
    whiteShare = 0;
  } else if (gameOverResult === 'draw') {
    whiteShare = 50;
  } else {
    const s = Math.max(-10, Math.min(10, score || 0));
    whiteShare = 100 / (1 + Math.exp(-s * 0.5));
  }

  return (
    <div className="evalbar" title="Who is winning: white fill = you, dark = computer">
      <div className="evalbar-black" style={{ height: `${100 - whiteShare}%` }} />
      <div className="evalbar-white" style={{ height: `${whiteShare}%` }} />
    </div>
  );
}
