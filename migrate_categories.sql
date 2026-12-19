-- تصنيفات الكورسات: الإدارة تقدر تضيف تصنيفات، والكورسات بتختار منها
create table if not exists course_categories (
  id serial primary key,
  name text not null unique,
  position int not null default 0,
  created_at timestamptz not null default now()
);

insert into course_categories (name)
select distinct trim(category) from courses
where category is not null and trim(category) <> ''
on conflict (name) do nothing;

insert into course_categories (name) values ('برمجة'), ('علوم حاسب'), ('تصميم'), ('أعمال')
on conflict (name) do nothing;
