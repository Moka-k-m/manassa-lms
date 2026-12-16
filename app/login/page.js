import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { loginAction } from '../actions';
import { Alert } from '../ui';

export default async function LoginPage({ searchParams }) {
  const user = await currentUser();
  if (user) redirect(user.role === 'teacher' ? '/teacher' : '/dashboard');
  const params = await searchParams;

  return (
    <div className="container" style={{ maxWidth: 480, paddingTop: 34 }}>
      <div className="card pad stack">
        <div>
          <h1 style={{ fontSize: 22 }}>تسجيل الدخول</h1>
          <p className="muted small">بالبريد الإلكتروني وكلمة السر</p>
        </div>
        {params?.error ? <Alert kind="err">{params.error}</Alert> : null}
        <form action={loginAction} className="stack">
          <div className="field">
            <label className="label" htmlFor="email">البريد الإلكتروني</label>
            <input className="input" id="email" name="email" type="email" required dir="ltr" />
          </div>
          <div className="field">
            <label className="label" htmlFor="password">كلمة السر</label>
            <input className="input" id="password" name="password" type="password" required />
          </div>
          <button className="btn btn-gold btn-block" type="submit">دخول</button>
        </form>
        <p className="small muted">
          مفيش حساب؟ <Link href="/signup" className="gold">اعمل حساب طالب</Link>
        </p>
      </div>
    </div>
  );
}
