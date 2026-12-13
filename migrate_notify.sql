create table if not exists notifications (
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists notifications_dedupe_idx on notifications (user_id, dedupe_key) where dedupe_key is not null;
create index if not exists notifications_user_idx on notifications (user_id, created_at desc);
