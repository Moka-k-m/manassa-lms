import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { studentCourses, myRank } from '@/lib/data';
import { Avatar, Pill } from '../ui';

export default async function AccountPage() {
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
              أنت معلم. <Link href="/teacher" className="gold">لوحة المعلم</Link>
            </p>
          </div>
        )}

        <form action="/logout" method="post">
          <button className="btn btn-ghost" type="submit">تسجيل الخروج</button>
        </form>
      </div>
    </>
  );
}
