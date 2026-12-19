import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { studentCourses, myRank } from '@/lib/data';
import { updateAccountAction } from '../actions';
import { Alert } from '../ui';
import { Avatar, Pill } from '../ui';

export default async function AccountPage({ searchParams }) {
  const query = await searchParams;
  const user = await requireUser();
  const courses = user.role === 'student' ? await studentCourses(user.id) : [];
  const approved = courses.filter((c) => c.status === 'approved');
  const ranks = await Promise.all(approved.map((c) => myRank(c.id, user.id)));

  return (
    <>
      <header className="topbar">
        <div>
          <h1>حسابي</h1>
          <div className="sub">بياناتك وتقدمك</div>
        </div>
      </header>
      <div className="container stack">
        {query?.error ? <Alert kind="err">{query.error}</Alert> : null}
        {query?.ok ? <Alert kind="ok">{query.ok}</Alert> : null}

        <div className="card pad row between wrap">
          <div className="row">
            <Avatar name={user.name} />
            <div>
              <div className="bold">{user.name}</div>
              <div className="small muted" dir="ltr">{user.email}</div>
            </div>
          </div>
          <Pill tone={user.role === 'teacher' ? 'gold' : 'green'}>
            {user.role === 'teacher' ? 'معلم' : 'طالب'}
          </Pill>
        </div>

        {user.role === 'student' ? (
          <div className="card">
            <div className="pad"><h2 className="section-title">كورساتي</h2></div>
            {courses.length === 0 ? (
              <div className="pad muted small">
                مشترك في ولا كورس لسه. <Link href="/courses" className="gold">استعرض الكورسات</Link>
              </div>
            ) : (
              courses.map((course, index) => (
                <div key={course.id} className="unit-row">
                  <div>
                    <Link href={`/courses/${course.slug}`} className="bold">{course.title}</Link>
                    <div className="small muted">
                      {course.units_done} من {course.units_total} حصة
                      {ranks[index] ? ` · المركز ${ranks[index].rank} من ${ranks[index].total}` : ''}
                    </div>
                  </div>
                  <Pill tone={course.status === 'approved' ? 'green' : course.status === 'pending' ? 'amber' : 'gray'}>
                    {course.status === 'approved' ? 'مشترك' : course.status === 'pending' ? 'مستني موافقة' : 'مرفوض'}
                  </Pill>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="card pad">
            <p className="small muted">
              {user.role === 'admin' ? (
                <>أنت إداري. <Link href="/admin" className="gold">لوحة الإدارة</Link></>
              ) : (
                <>أنت معلم. <Link href="/teacher" className="gold">لوحة المعلم</Link></>
              )}
            </p>
          </div>
        )}

        <section className="card pad stack">
          <h2 className="section-title">تغيير كلمة السر</h2>
          <form action={updateAccountAction} className="stack">
            <div className="field">
              <label className="label" htmlFor="acc-current">كلمة السر الحالية</label>
              <input id="acc-current" className="input" name="currentPassword" type="password" required autoComplete="current-password" />
            </div>
            <div className="field">
              <label className="label" htmlFor="acc-new">كلمة السر الجديدة (8 حروف على الأقل)</label>
              <input id="acc-new" className="input" name="newPassword" type="password" required minLength={8} autoComplete="new-password" />
            </div>
            <div className="field">
              <label className="label" htmlFor="acc-confirm">تأكيد كلمة السر الجديدة</label>
              <input id="acc-confirm" className="input" name="confirmPassword" type="password" required minLength={8} autoComplete="new-password" />
            </div>
            <button className="btn btn-gold" type="submit">تغيير كلمة السر</button>
            <p className="tiny muted" style={{ margin: 0 }}>
              بعد التغيير، أي جهاز تاني كان داخل بحسابك هيتسجل خروجه تلقائي. الاسم والإيميل مش بيتغيروا من هنا.
            </p>
          </form>
        </section>

        <form action="/logout" method="post">
          <button className="btn btn-ghost" type="submit">تسجيل الخروج</button>
        </form>
      </div>
    </>
  );
}
