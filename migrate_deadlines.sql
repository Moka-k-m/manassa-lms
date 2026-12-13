alter table assessments add column if not exists grace_minutes int not null default 0;

create table if not exists deadline_overrides (
  id serial primary key,
  unit_id int not null references units(id) on delete cascade,
  kind text not null,
  student_id int not null references users(id) on delete cascade,
  due_at timestamptz not null,
  created_by int references users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (unit_id, kind, student_id)
);

alter table submissions add column if not exists reopened_at timestamptz;
