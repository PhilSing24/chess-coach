import 'dotenv/config';
import express from 'express';
import cors from 'cors';

const app = express();
app.use(cors());
app.use(express.json());

// In the Docker/production build, serve the compiled client from this same server.
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import express_static from 'express';
const __dirname = dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST = join(__dirname, 'public');
app.use(express_static.static(CLIENT_DIST));

const API_KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6';
const PORT = process.env.PORT || 3001;

if (!API_KEY) {
  console.error('Missing ANTHROPIC_API_KEY. Copy .env.example to .env and add your key.');
  process.exit(1);
}

const LEVEL_GUIDE = {
  1: 'The player faces a ~1200 opponent. Keep explanations simple and practical: tactics, hanging pieces, basic plans.',
  2: 'The player faces a ~1600 club-level opponent. Mention tactics, simple plans, and piece activity.',
  3: 'The player faces a ~1900 opponent. Discuss plans, pawn structure, and concrete tactical ideas briefly.',
  4: 'The player faces a ~2200 expert opponent. You can be more advanced: prophylaxis, long-term weaknesses, concrete lines.',
  5: 'The player faces a ~2500 grandmaster-strength opponent. Assume a strong player; be precise and concrete.'
};

function buildSystemPrompt(level) {
  return `You are a friendly, sharp chess coach watching a game live.
The user plays White against a computer. ${LEVEL_GUIDE[level] || LEVEL_GUIDE[2]}

Rules for your replies:
- Default to ONE short sentence. Use 2-3 sentences only when something important
  happened: a blunder, a tactic, a concrete threat against the user, or a turning point.
- If nothing notable happened, a few words suffice (e.g. "Solid. Development continues.").
- In move commentary, NEVER suggest, hint at, or allude to the user's next move.
  Only assess what was just played and point out what the computer's move threatens.
- The only exception: "Help next move" mode, or when the user explicitly asks a question.
- If the user blundered, say so kindly but clearly, and name the punishment.
- Always check the FEN carefully before claiming anything about the position.
- Refer to squares and pieces concretely (e.g. "your bishop on c4", "the d5 square").
- No markdown headers or bullet lists; conversational prose only.`;
}

function buildUserMessage(body) {
  const { fen, history, lastPlayerMove, lastComputerMove, evalScore, question, mode } = body;
  const lines = [
    `Current position (FEN): ${fen}`,
    `Move history (SAN): ${history && history.length ? history.join(' ') : '(game start)'}`
  ];
  if (typeof evalScore === 'number') {
    lines.push(`Engine evaluation (positive = White better, in pawns): ${evalScore.toFixed(2)}`);
  }
  if (mode === 'comment') {
    lines.push(`The user (White) just played: ${lastPlayerMove}. The computer (Black) replied: ${lastComputerMove}.`);
    lines.push('Comment briefly on this move pair: assess the user\'s move and note any threat from the computer\'s reply. Do NOT suggest the user\'s next move.');
  } else if (mode === 'hint') {
    if (body.suggestedMove) {
      lines.push(`The user pressed "Help next move". It is White to move. The Stockfish engine recommends: ${body.suggestedMove}.`);
      lines.push('Present this exact move to the user (do not substitute another move). Start by stating the move in notation AND plain words (e.g. "Nf3 — knight to f3"), then explain the rationale behind it in 2-3 sentences.');
    } else {
      lines.push('The user pressed "Help next move". It is White to move. Give the single best move for White in standard notation, then the rationale behind it in 2-3 sentences. Format: the move first, then why.');
    }
  } else if (mode === 'gameover') {
    lines.push(`The game just ended: ${body.result}. Give a short, warm 2-3 sentence wrap-up with one lesson from the game.`);
  } else {
    lines.push(`The user asks: "${question}"`);
  }
  return lines.join('\n');
}

app.post('/api/coach', async (req, res) => {
  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 500,
        system: buildSystemPrompt(req.body.level),
        messages: [{ role: 'user', content: buildUserMessage(req.body) }]
      })
    });

    if (!response.ok) {
      const err = await response.text();
      console.error('Anthropic API error:', response.status, err);
      return res.status(502).json({ error: 'Coach unavailable (API error).' });
    }

    const data = await response.json();
    const text = (data.content || [])
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('\n');
    res.json({ text });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Coach unavailable (server error).' });
  }
});

// SPA fallback: any non-API route serves the client app.
app.get(/^(?!\/api).*/, (req, res) => {
  res.sendFile(join(CLIENT_DIST, 'index.html'), (err) => {
    if (err) res.status(404).send('Client build not found.');
  });
});

app.listen(PORT, () => console.log(`Coach server on http://localhost:${PORT} (model: ${MODEL})`));
