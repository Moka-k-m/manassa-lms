-- One-time invite codes. Replaces the single reusable courses.invite_code column.
create table if not exists invite_codes (
  id serial primary key,
  course_id integer not null references courses(id) on delete cascade,
  code text not null unique,
  created_by integer references users(id) on delete set null,
  created_at timestamptz not null default now(),
  used_by integer references users(id) on delete set null,
  used_at timestamptz,
  revoked_at timestamptz
);

create index if not exists invite_codes_course_idx on invite_codes (course_id);
create index if not exists invite_codes_open_idx on invite_codes (course_id) where used_at is null and revoked_at is null;

-- carry over any legacy per-course code so old links keep working
insert into invite_codes (course_id, code, created_by, created_at)
select c.id, c.invite_code, c.teacher_id, now()
from courses c
where c.invite_code is not null
  and not exists (select 1 from invite_codes i where i.code = c.invite_code);
