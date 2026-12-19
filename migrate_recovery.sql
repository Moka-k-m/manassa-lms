-- روابط استرجاع كلمة السر: توكن متشفر، استخدام مرة واحدة، وله مدة صلاحية
create table if not exists password_resets (
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists password_resets_user_idx on password_resets (user_id);
