import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { signupAction } from '../actions';
import { Alert } from '../ui';

export default async function SignupPage({ searchParams }) {
  const user = await currentUser();
  if (user) redirect(user.role === 'teacher' ? '/teacher' : '/dashboard');
  const params = await searchParams;

  return (
    <div className="container" style={{ maxWidth: 480, paddingTop: 34 }}>
      <div className="card pad stack">
        <div>
          <h1 style={{ fontSize: 22 }}>حساب جديد</h1>
          <p className="muted small">
            التسجيل هنا للطلاب. حسابات المعلمين بيعملها الأدمن من لوحة الإدارة.
          </p>
        </div>
        {params?.error ? <Alert kind="err">{params.error}</Alert> : null}
        <form action={signupAction} className="stack">
          <div className="field">
            <label className="label" htmlFor="name">الاسم</label>
            <input className="input" id="name" name="name" required />
          </div>
          <div className="field">
            <label className="label" htmlFor="email">البريد الإلكتروني</label>
            <input className="input" id="email" name="email" type="email" required dir="ltr" />
          </div>
          <div className="field">
            <label className="label" htmlFor="password">كلمة السر (8 حروف على الأقل)</label>
            <input className="input" id="password" name="password" type="password" minLength={8} required />
          </div>
          <button className="btn btn-gold btn-block" type="submit">إنشاء الحساب</button>
        </form>
        <p className="small muted">
          عندك حساب؟ <Link href="/login" className="gold">دخول</Link>
        </p>
      </div>
    </div>
  );
}
