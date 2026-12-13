import Link from 'next/link';
import { currentUser } from '@/lib/auth';
import { one } from '@/lib/db';
import { joinByCodeAction } from '../../actions';
import { Alert, Pill } from '../../ui';

export default async function JoinPage({ params }) {
  const { code } = await params;
  const user = await currentUser();
  const course = await one(
    'select c.id, c.title, c.slug, c.category, u.name as teacher_name from courses c join users u on u.id = c.teacher_id where c.invite_code = $1',
    [String(code || '').toUpperCase()]
  );

  return (
    <div className="container" style={{ maxWidth: 560, paddingTop: 34 }}>
      <div className="card pad stack">
        {!course ? (
          <>
            <h1 style={{ fontSize: 20 }}>كود الدعوة غير صحيح</h1>
            <p className="small muted">اتأكد من الكود أو اطلب من المعلم يبعتهولك تاني.</p>
            <Link href="/courses" className="btn btn-gold">استعرض الكورسات</Link>
          </>
        ) : (
          <>
            <Pill tone="gold">دعوة للانضمام</Pill>
            <h1 style={{ fontSize: 22 }}>{course.title}</h1>
            <p className="small muted">أ. {course.teacher_name} · {course.category}</p>

            {!user ? (
              <>
                <Alert kind="info">سجّل دخولك أو اعمل حساب طالب الأول، وبعدها افتح نفس الرابط تاني.</Alert>
                <div className="row">
                  <Link href="/login" className="btn btn-gold">تسجيل الدخول</Link>
                  <Link href="/signup" className="btn btn-ghost">حساب جديد</Link>
                </div>
              </>
            ) : user.role !== 'student' ? (
              <Alert kind="info">الكود ده للطلاب بس.</Alert>
            ) : (
              <form action={joinByCodeAction}>
                <input type="hidden" name="code" value={course.invite_code || String(code).toUpperCase()} />
                <button className="btn btn-gold btn-block" type="submit">انضم للكورس بكود الدعوة</button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
