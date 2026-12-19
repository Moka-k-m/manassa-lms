-- صلاحية أكواد الدعوة: العمود اللي الكود بيستخدمه من غير ما يكون موجود في الإنتاج
alter table invite_codes add column if not exists expires_at timestamptz;

-- الأكواد القديمة اللي اتعملت قبل الصلاحية: نديها مهلة معقولة من تاريخ إنشائها
update invite_codes
set expires_at = created_at + interval '14 days'
where expires_at is null;
