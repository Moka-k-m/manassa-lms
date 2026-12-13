alter table courses add column if not exists invite_code text;
create unique index if not exists courses_invite_code_idx on courses (invite_code) where invite_code is not null;
