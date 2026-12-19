-- معاينة عامة لحصة واحدة: مقفولة افتراضيًا لكل الحصص
alter table units add column if not exists preview_public boolean not null default false;
