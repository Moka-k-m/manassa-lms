alter table questions add column if not exists rubric text;
alter table submissions add column if not exists grade_log jsonb not null default '[]'::jsonb;
