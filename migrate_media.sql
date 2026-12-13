create table if not exists unit_media (
  id serial primary key,
  unit_id int not null references units(id) on delete cascade,
  kind text not null default 'board',
  filename text,
  mime text not null,
  byte_size int not null,
  data bytea not null,
  position int not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists unit_media_unit_idx on unit_media (unit_id, position);
