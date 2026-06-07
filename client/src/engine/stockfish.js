// Stockfish 18 (lite, single-threaded WASM) running in a Web Worker.
// The engine files must be at client/public/stockfish/ :
//   stockfish-18-lite-single.js
//   stockfish-18-lite-single.wasm
// Copy them from node_modules/stockfish/bin/ after `npm install stockfish`.

const ENGINE_URL = '/stockfish/stockfish-18-lite-single.js';

let worker = null;
let readyPromise = null;
let queue = Promise.resolve();

function init() {
  if (readyPromise) return readyPromise;
  readyPromise = new Promise((resolve, reject) => {
    let settled = false;
    try {
      worker = new Worker(ENGINE_URL);
    } catch (e) {
      reject(e);
      return;
    }
    const onMsg = (e) => {
      const line = typeof e.data === 'string' ? e.data : '';
      if (line === 'uciok') {
        worker.postMessage('isready');
      } else if (line === 'readyok') {
        worker.removeEventListener('message', onMsg);
        settled = true;
        resolve();
      }
    };
    worker.addEventListener('message', onMsg);
    worker.addEventListener('error', (e) => {
      if (!settled) reject(new Error('Stockfish failed to load: ' + (e.message || 'worker error')));
    });
    worker.postMessage('uci');
  });
  return readyPromise;
}

// One search at a time; each search returns
// { best: 'e7e5' | null, pawns: <White-perspective score in pawns>, mate: <int|null> }
function runSearch(fen, { skill, movetime }) {
  const job = queue.then(
    () =>
      new Promise((resolve) => {
        let lastCp = null;
        let lastMate = null;
        const onMsg = (e) => {
          const line = typeof e.data === 'string' ? e.data : '';
          const cp = line.match(/score cp (-?\d+)/);
          const mate = line.match(/score mate (-?\d+)/);
          if (cp) {
            lastCp = parseInt(cp[1], 10);
            lastMate = null;
          } else if (mate) {
            lastMate = parseInt(mate[1], 10);
            lastCp = null;
          }
          if (line.startsWith('bestmove')) {
            worker.removeEventListener('message', onMsg);
            const best = line.split(' ')[1];
            // UCI scores are from the side to move; convert to White's perspective.
            const blackToMove = fen.split(' ')[1] === 'b';
            let pawns;
            if (lastMate !== null) {
              pawns = (lastMate > 0 ? 99 : -99) * (blackToMove ? -1 : 1);
            } else {
              pawns = ((lastCp ?? 0) / 100) * (blackToMove ? -1 : 1);
            }
            resolve({ best: best && best !== '(none)' ? best : null, pawns, mate: lastMate });
          }
        };
        worker.addEventListener('message', onMsg);
        worker.postMessage('setoption name Skill Level value ' + skill);
        worker.postMessage('position fen ' + fen);
        worker.postMessage('go movetime ' + movetime);
      })
  );
  queue = job.catch(() => {});
  return job;
}

// Opponent move at the chosen difficulty.
export async function engineMove(fen, cfg) {
  await init();
  return runSearch(fen, cfg);
}

// Full-strength search, used for "Help next move".
export async function engineBest(fen) {
  await init();
  return runSearch(fen, { skill: 20, movetime: 1200 });
}

// Quick fixed-strength evaluation used for the analysis graph (consistent
// across difficulty levels so the eval/CPL series is comparable).
export async function engineEval(fen) {
  await init();
  return runSearch(fen, { skill: 20, movetime: 250 });
}

// Warm the engine up at app start.
export function preloadEngine() {
  return init();
}
