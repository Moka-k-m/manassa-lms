import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { loginAction } from '../actions';
import { Alert } from '../ui';
import PasswordField from '../PasswordField';
import { googleConfigured } from '@/lib/google';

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
        {params?.ok ? <Alert kind="ok">{params.ok}</Alert> : null}
        {googleConfigured() ? (
          <>
            <a href="/api/auth/google/start" className="btn btn-ghost btn-block">
              الدخول بحساب جوجل
            </a>
            <div className="tiny muted" style={{ textAlign: 'center' }}>أو بكلمة السر</div>
          </>
        ) : null}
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
        {googleConfigured() ? (
          <p className="tiny muted" style={{ margin: 0 }}>
            الدخول بجوجل بيعمل حساب طالب جديد. لو إيميلك عليه حساب بكلمة سر، ادخل بكلمة السر الأول.
          </p>
        ) : null}
      </div>
    </div>
  );
}
