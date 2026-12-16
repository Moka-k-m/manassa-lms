import Link from 'next/link';
import { currentUser } from '@/lib/auth';
import { one } from '@/lib/db';
import { joinByCodeAction } from '../../actions';
import { Alert, Pill } from '../../ui';

export default async function JoinPage({ params }) {
  const { code } = await params;
  const user = await currentUser();
  const clean = String(code || '').trim().toUpperCase();
  const invite = await one(
    `select i.id, i.code, i.used_at, i.revoked_at, c.id as course_id, c.title, c.slug, c.category,
            u.name as teacher_name
     from invite_codes i
     join courses c on c.id = i.course_id
     join users u on u.id = c.teacher_id
     where i.code = $1`,
    [clean]
  );

  const blocked = invite && (invite.revoked_at || invite.used_at);

  return (
    <div className="container" style={{ maxWidth: 520, paddingTop: 34 }}>
      <div className="card pad stack">
        {!invite || blocked ? (
          <>
            <h1 style={{ fontSize: 20 }}>
              {!invite ? 'الكود مش موجود' : invite.used_at ? 'الكود اتستخدم' : 'الكود اتلغى'}
            </h1>
            <p className="small muted">
              {!invite
                ? 'اتأكد من الكود، أو اطلب من معلمك يبعتلك واحد جديد.'
                : invite.used_at
                  ? 'كل كود دعوة بيشتغل لطالب واحد بس. اطلب من معلمك كود جديد.'
                  : 'المعلم لغى الكود ده. اطلب منه كود جديد.'}
            </p>
            <Link href="/courses" className="btn btn-gold">استعرض الكورسات</Link>
          </>
        ) : (
          <>
            <Pill tone="gold">دعوة للانضمام</Pill>
            <h1 style={{ fontSize: 22 }}>{invite.title}</h1>
            <p className="small muted">أ. {invite.teacher_name} · {invite.category}</p>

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
              <form action={joinByCodeAction} className="stack">
                <input type="hidden" name="code" value={invite.code || clean} />
                <input type="hidden" name="from" value={`/join/${clean}`} />
                <button className="btn btn-gold btn-block" type="submit">افتح لي الكورس</button>
                <p className="tiny muted">الكود بيتقفل بعد ما تدخل، فمتشاركوش.</p>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
