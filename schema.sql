drop table if exists submissions cascade;
drop table if exists enrollments cascade;
drop table if exists questions cascade;
drop table if exists assessments cascade;
drop table if exists units cascade;
drop table if exists courses cascade;
drop table if exists users cascade;
-- legacy tables from the first build
drop table if exists quiz_attempts cascade;
drop table if exists lesson_progress cascade;
drop table if exists lessons cascade;
drop table if exists quizzes cascade;
drop table if exists assignments cascade;

create table users (
  id serial primary key,
  name text not null,
  email text not null unique,
  password_hash text not null,
  role text not null default 'student' check (role in ('student','teacher')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table courses (
  id serial primary key,
  title text not null,
  slug text not null unique,
  description text default '',
  category text not null default 'شهور',
  teacher_id int not null references users(id) on delete cascade,
  published boolean not null default true,
  source_url text,
  source_license text,
  source_author text,
  created_at timestamptz not null default now()
);

create table units (
  id serial primary key,
  course_id int not null references courses(id) on delete cascade,
  position int not null default 1,
  title text not null,
  summary text default '',
  duration_minutes int default 45,
  video_url text,
  video_note text,
  handout_url text,
  handout_note text,
  board_note text,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

create table assessments (
  id serial primary key,
  unit_id int not null references units(id) on delete cascade,
  kind text not null check (kind in ('quiz','assignment','exam')),
  title text,
  due_at timestamptz,
  unique (unit_id, kind)
);

create table questions (
  id serial primary key,
  unit_id int not null references units(id) on delete cascade,
  kind text not null check (kind in ('quiz','assignment','exam')),
  qtype text not null check (qtype in ('mcq','essay')),
  prompt text not null,
  options jsonb,
  correct_index int,
  answer_key text,
  points int not null default 1,
  position int not null default 1
);

create table enrollments (
  id serial primary key,
  course_id int not null references courses(id) on delete cascade,
  student_id int not null references users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (course_id, student_id)
);

create table submissions (
  id serial primary key,
  unit_id int not null references units(id) on delete cascade,
  kind text not null,
  student_id int not null references users(id) on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  essay_detail jsonb,
  auto_score numeric(8,2) default 0,
  essay_score numeric(8,2),
  total_score numeric(8,2) default 0,
  max_score numeric(8,2) default 0,
  status text not null default 'awaiting_grade' check (status in ('graded','awaiting_grade')),
  ai_feedback text,
  teacher_note text,
  graded_by text,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  graded_at timestamptz,
  unique (unit_id, kind, student_id)
);

create index on courses (teacher_id);
create index on units (course_id);
create index on questions (unit_id, kind);
create index on enrollments (student_id, status);
create index on submissions (student_id, status);

create table if not exists invite_codes (
  id serial primary key,
  course_id integer not null references courses(id) on delete cascade,
  code text not null unique,
  created_by integer references users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  used_by integer references users(id) on delete set null,
  used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists invite_codes_course_idx on invite_codes (course_id);
create index if not exists invite_codes_open_idx on invite_codes (course_id) where used_at is null and revoked_at is null;
