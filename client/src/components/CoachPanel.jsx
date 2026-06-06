import React, { useEffect, useRef, useState } from 'react';

export default function CoachPanel({ messages, onAsk, onHint, busy }) {
  const [input, setInput] = useState('');
  const feedRef = useRef(null);

  useEffect(() => {
    if (feedRef.current) feedRef.current.scrollTop = feedRef.current.scrollHeight;
  }, [messages, busy]);

  const submit = () => {
    const q = input.trim();
    if (!q || busy) return;
    setInput('');
    onAsk(q);
  };

  return (
    <div className="coach">
      <div className="coach-header">
        <span className="coach-title">Coach</span>
        <button className="btn btn-hint" onClick={onHint} disabled={busy}>
          Help next move
        </button>
      </div>

      <div className="coach-feed" ref={feedRef}>
        {messages.map((m, i) => (
          <div key={i} className={`msg msg-${m.role}`}>
            {m.role === 'moves' ? (
              <span className="msg-moves">{m.text}</span>
            ) : (
              <>
                {m.role === 'coach' && <span className="msg-author">Coach</span>}
                {m.role === 'user' && <span className="msg-author you">You</span>}
                <p>{m.text}</p>
              </>
            )}
          </div>
        ))}
        {busy && (
          <div className="msg msg-coach">
            <span className="msg-author">Coach</span>
            <p className="thinking-dots">thinking…</p>
          </div>
        )}
      </div>

      <div className="coach-input">
        <input
          type="text"
          value={input}
          placeholder="Ask the coach anything…"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
        />
        <button className="btn" onClick={submit} disabled={busy || !input.trim()}>
          Send
        </button>
      </div>
    </div>
  );
}
