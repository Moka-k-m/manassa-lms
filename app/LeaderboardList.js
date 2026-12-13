'use client';

import { useState } from 'react';

function RankChip({ rank }) {
  const cls = rank === 1 ? 'rank-1' : rank === 2 ? 'rank-2' : rank === 3 ? 'rank-3' : '';
  return <span className={`rank-chip ${cls}`}>{rank}</span>;
}

export default function LeaderboardList({ rows, meId, initial = 10 }) {
  const [expanded, setExpanded] = useState(false);
  const podium = rows.slice(0, 3);
  const rest = rows.slice(3);
  const visible = expanded ? rest : rest.slice(0, Math.max(0, initial - 3));
  const mine = rows.find((r) => r.id === meId);
  const mineHidden = mine && !podium.some((r) => r.id === meId) && !visible.some((r) => r.id === meId);

  return (
    <div className="stack">
      {podium.length ? (
        <div className="podium">
          {[1, 0, 2].map((slot) => {
            const row = podium[slot];
            if (!row) return <div key={slot} />;
            const rank = slot + 1;
            return (
              <div key={row.id} className={`card podium-card ${rank === 1 ? 'card-gold' : ''}`}>
                <RankChip rank={rank} />
                <div className="avatar" style={{ margin: '10px auto 6px' }}>
                  {row.name.trim().charAt(0)}
                </div>
                <div className="bold small">{row.name}</div>
                <div className="tiny muted">{row.graded_count} تسليم</div>
                <div className="pill pill-gold" style={{ marginTop: 8 }}>{row.pct}%</div>
              </div>
            );
          })}
        </div>
      ) : null}

      {rows.length === 0 ? (
        <div className="card pad center muted small">
          لسه مفيش درجات مسجلة. أول ما حد يسلّم ويتصحح، الترتيب يظهر هنا.
        </div>
      ) : (
        <div className="card">
          {visible.map((row) => {
            const rank = rows.findIndex((r) => r.id === row.id) + 1;
            return (
              <div key={row.id} className="unit-row" style={row.id === meId ? { background: '#fdf9ec' } : undefined}>
                <div className="row">
                  <RankChip rank={rank} />
                  <span className="bold small">{row.name}</span>
                  {row.id === meId ? <span className="pill pill-gold">أنت</span> : null}
                </div>
                <div className="row">
                  <span className="tiny muted">{row.graded_count} تسليم</span>
                  <span className="pill pill-gold">{row.pct}%</span>
                </div>
              </div>
            );
          })}

          {rest.length > visible.length ? (
            <div className="pad center">
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => setExpanded(true)}>
                عرض المزيد
              </button>
            </div>
          ) : null}

          {mineHidden ? (
            <div className="unit-row" style={{ background: '#fdf9ec', borderTop: '1px solid var(--line)' }}>
              <div className="row">
                <RankChip rank={rows.findIndex((r) => r.id === meId) + 1} />
                <span className="bold small">{mine.name}</span>
                <span className="pill pill-gold">أنت</span>
              </div>
              <span className="pill pill-gold">{mine.pct}%</span>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
