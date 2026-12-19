import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { loginAction } from '../actions';
import { Alert } from '../ui';
import PasswordField from '../PasswordField';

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
          <PasswordField id="password" name="password" label="كلمة السر" autoComplete="current-password" />
          <button className="btn btn-gold btn-block" type="submit">دخول</button>
        </form>
        <p className="small muted">
          مفيش حساب؟ <Link href="/signup" className="gold">اعمل حساب طالب</Link>
        </p>
        <p className="tiny muted" style={{ margin: 0 }}>
          نسيت كلمة السر؟ اطلب من إدارة المنصة رابط تغيير آمن، بيشتغل مرة واحدة.
        </p>
      </div>
    </div>
  );
}
