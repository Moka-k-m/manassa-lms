-- ربط حساب جوجل: معرّف جوجل الثابت (sub) لكل حساب، من غير أي ربط تلقائي بالإيميل
alter table users add column if not exists google_sub text;
create unique index if not exists users_google_sub_idx on users (google_sub) where google_sub is not null;
