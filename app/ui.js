import Link from 'next/link';

export function Pill({ tone = 'gray', children }) {
  const map = {
    gray: 'pill pill-gray',
    gold: 'pill pill-gold',
    green: 'pill pill-green',
    amber: 'pill pill-amber',
    red: 'pill pill-red',
    solid: 'pill pill-solid',
  };
  return <span className={map[tone] || map.gray}>{children}</span>;
}

export function Progress({ value }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className="progress" aria-label={`التقدم ${v}%`}>
      <i style={{ width: `${v}%` }} />
    </div>
  );
}

const COVER_TONES = ['navy', 'maroon', 'green', 'blue', 'gold', 'violet'];

export function coverTone(seed) {
  const s = String(seed || '');
  let n = 0;
  for (let i = 0; i < s.length; i += 1) n += s.charCodeAt(i);
  return COVER_TONES[n % COVER_TONES.length];
}

export function CourseCover({ title, category, tone, compact }) {
  return (
    <div className={`cover cover-${tone || 'navy'}`} style={compact ? { height: 104 } : undefined}>
      <span className="ring" />
      <span className="cover-chip pill pill-solid">{category}</span>
      <span className="cover-title">{title}</span>
    </div>
  );
}

export function Stat({ label, value, hint }) {
  return (
    <div className="card stat">
      <span className="muted small">{label}</span>
      <b>{value}</b>
      {hint ? <span className="tiny muted">{hint}</span> : null}
    </div>
  );
}

export function Empty({ children }) {
  return <div className="card pad center muted">{children}</div>;
}

export function SectionHead({ title, action }) {
  return (
    <div className="row between" style={{ margin: '6px 0 2px' }}>
      <h2 className="section-title">{title}</h2>
      {action || null}
    </div>
  );
}

export function Alert({ kind = 'info', children }) {
  const map = { ok: 'alert alert-ok', err: 'alert alert-err', info: 'alert alert-info' };
  return <div className={map[kind] || map.info}>{children}</div>;
}

export function Avatar({ name }) {
  const letter = (name || '؟').trim().charAt(0);
  return <span className="avatar">{letter}</span>;
}

export function RankChip({ rank }) {
  const cls = rank === 1 ? 'rank-1' : rank === 2 ? 'rank-2' : rank === 3 ? 'rank-3' : '';
  return <span className={`rank-chip ${cls}`}>{rank}</span>;
}

export function BackLink({ href, children }) {
  return (
    <Link href={href} className="row small muted" style={{ gap: 6 }}>
      <span aria-hidden>›</span>
      {children}
    </Link>
  );
}

export { fmtDate, fmtDateTime, fmtWeekday, pct, relTime, moneyLabel } from '@/lib/format';
