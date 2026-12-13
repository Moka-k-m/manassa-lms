alter table users drop constraint if exists users_role_check;
alter table users add constraint users_role_check check (role in ('student','teacher','admin'));
alter table users add column if not exists status text not null default 'active';
alter table users drop constraint if exists users_status_check;
alter table users add constraint users_status_check check (status in ('active','suspended'));
alter table users add column if not exists approved boolean not null default true;

create table if not exists reports (
  id serial primary key,
  reporter_id int references users(id) on delete set null,
  subject_type text not null default 'course',
  subject_id int,
  subject_label text,
  reason text not null,
  details text,
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by int references users(id) on delete set null
);

create index if not exists reports_status_idx on reports (status, created_at desc);

-- teachers that already exist stay approved; new ones start pending
update users set approved = true where role in ('student','teacher');
