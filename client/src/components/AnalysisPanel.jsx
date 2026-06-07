import React from 'react';

// history: [{ ply, san, side: 'w'|'b'|null, pawns }] — pawns is the
// White-perspective Stockfish eval AFTER that ply (ply 0 = start position).

const W = 360;
const H = 140;
const PAD = { l: 30, r: 8, t: 10, b: 18 };

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export default function AnalysisPanel({ history }) {
  const plies = history.filter((h) => h.ply > 0);

  if (plies.length < 2) {
    return (
      <div className="analysis">
        <p className="analysis-empty">
          Play a few moves and the graphs will appear here: the advantage over time, and how many
          centipawns each of your moves gave away.
        </p>
      </div>
    );
  }

  // ---------- advantage graph ----------
  const n = history.length;
  const xOf = (i) => PAD.l + (i * (W - PAD.l - PAD.r)) / Math.max(1, n - 1);
  const yOf = (pawns) => {
    const v = clamp(pawns, -5, 5); // clamp for display; mate scores saturate
    return PAD.t + ((5 - v) * (H - PAD.t - PAD.b)) / 10;
  };
  const points = history.map((h, i) => `${xOf(i).toFixed(1)},${yOf(h.pawns).toFixed(1)}`).join(' ');
  const zeroY = yOf(0);

  // ---------- CPL per White move ----------
  const cplBars = [];
  for (let i = 1; i < history.length; i++) {
    if (history[i].side !== 'w') continue;
    const before = history[i - 1].pawns;
    const after = history[i].pawns;
    const cpl = Math.round(clamp((before - after) * 100, 0, 999));
    cplBars.push({ moveNo: Math.ceil(history[i].ply / 2), san: history[i].san, cpl });
  }
  const avgCpl = cplBars.length ? Math.round(cplBars.reduce((s, b) => s + b.cpl, 0) / cplBars.length) : 0;
  const blunders = cplBars.filter((b) => b.cpl >= 200).length;
  const mistakes = cplBars.filter((b) => b.cpl >= 100 && b.cpl < 200).length;
  const inaccuracies = cplBars.filter((b) => b.cpl >= 50 && b.cpl < 100).length;

  const BH = 120;
  const BPAD = { l: 30, r: 8, t: 8, b: 18 };
  const barW = Math.max(3, Math.min(18, (W - BPAD.l - BPAD.r) / Math.max(1, cplBars.length) - 2));
  const cplColor = (c) => (c >= 200 ? '#c4493c' : c >= 100 ? '#d98a3d' : c >= 50 ? '#c9a45c' : '#8fce6f');

  return (
    <div className="analysis">
      <h3 className="analysis-title">Advantage over the game</h3>
      <svg viewBox={`0 0 ${W} ${H}`} className="analysis-chart" role="img" aria-label="Evaluation per move">
        {/* zero line + guides */}
        <line x1={PAD.l} y1={zeroY} x2={W - PAD.r} y2={zeroY} stroke="rgba(201,164,92,0.5)" strokeDasharray="4 4" />
        {[5, -5].map((g) => (
          <g key={g}>
            <line x1={PAD.l} y1={yOf(g)} x2={W - PAD.r} y2={yOf(g)} stroke="rgba(236,231,218,0.08)" />
            <text x={4} y={yOf(g) + 4} className="chart-label">
              {g > 0 ? '+' + g : g}
            </text>
          </g>
        ))}
        <text x={4} y={zeroY + 4} className="chart-label">0</text>
        <polyline points={points} fill="none" stroke="#c9a45c" strokeWidth="2" strokeLinejoin="round" />
        {history.map((h, i) => (
          <circle key={i} cx={xOf(i)} cy={yOf(h.pawns)} r="2.4" fill={h.pawns >= 0 ? '#efe9da' : '#33372f'} stroke="#c9a45c" strokeWidth="1">
            <title>
              {h.ply === 0 ? 'Start' : `Move ${Math.ceil(h.ply / 2)} (${h.side === 'w' ? 'you' : 'computer'}): ${h.san} → ${h.pawns >= 0 ? '+' : ''}${clamp(h.pawns, -9.9, 9.9).toFixed(1)}`}
            </title>
          </circle>
        ))}
        <text x={PAD.l} y={H - 4} className="chart-label">above the line = you're better</text>
      </svg>

      <h3 className="analysis-title">Centipawns lost per move (your moves)</h3>
      <svg viewBox={`0 0 ${W} ${BH}`} className="analysis-chart" role="img" aria-label="Centipawn loss per move">
        {[0, 100, 200, 300].map((g) => {
          const y = BPAD.t + ((300 - g) * (BH - BPAD.t - BPAD.b)) / 300;
          return (
            <g key={g}>
              <line x1={BPAD.l} y1={y} x2={W - BPAD.r} y2={y} stroke="rgba(236,231,218,0.08)" />
              <text x={4} y={y + 4} className="chart-label">{g}</text>
            </g>
          );
        })}
        {cplBars.map((b, i) => {
          const h = (clamp(b.cpl, 0, 300) * (BH - BPAD.t - BPAD.b)) / 300;
          const x = BPAD.l + i * ((W - BPAD.l - BPAD.r) / Math.max(1, cplBars.length));
          return (
            <rect key={i} x={x} y={BH - BPAD.b - h} width={barW} height={Math.max(1, h)} rx="1.5" fill={cplColor(b.cpl)}>
              <title>{`Move ${b.moveNo}: ${b.san} — ${b.cpl} cp lost`}</title>
            </rect>
          );
        })}
        <text x={BPAD.l} y={BH - 4} className="chart-label">green ok · gold inaccuracy · orange mistake · red blunder</text>
      </svg>

      <div className="analysis-summary">
        Avg loss: <strong>{avgCpl} cp/move</strong> · Blunders: <strong>{blunders}</strong> · Mistakes:{' '}
        <strong>{mistakes}</strong> · Inaccuracies: <strong>{inaccuracies}</strong>
      </div>
      <p className="analysis-note">
        Evals by Stockfish (quick pass, ±5 shown on the graph; forced mates saturate). Hover any point or bar
        for details.
      </p>
    </div>
  );
}
