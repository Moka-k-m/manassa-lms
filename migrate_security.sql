-- sessions: lets logout actually revoke the cookie token
create table if not exists sessions (
  jti text primary key,
  user_id int not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists sessions_user_idx on sessions (user_id);

-- login throttle: 10 failed attempts per 15 minutes per ip / per email
create table if not exists login_throttle (
  key text primary key,
  count int not null default 0,
  window_start timestamptz not null default now()
);
