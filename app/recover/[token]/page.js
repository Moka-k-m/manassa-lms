import crypto from 'node:crypto';
import Link from 'next/link';
import { one } from '@/lib/db';
import { redeemRecoveryAction } from '../../actions';
import { Alert } from '../../ui';

export const metadata = { robots: { index: false, follow: false } };

export default async function RecoverPage({ params, searchParams }) {
  const { token } = await params;
  const query = await searchParams;
  const raw = String(token || '');
  const hash = crypto.createHash('sha256').update(raw).digest('hex');

  const row = raw
    ? await one(
        `select r.id, u.id as user_id, u.name, r.expires_at
         from password_resets r join users u on u.id = r.user_id
         where r.token_hash = $1 and r.used_at is null and r.expires_at > now()`,
        [hash]
      )
    : null;

  if (!row) {
    return (
      <div className="container" style={{ paddingTop: 34, maxWidth: 560 }}>
        <div className="card pad stack">
          <h1 style={{ fontSize: 20 }}>الرابط مش صالح</h1>
          <p className="small muted">
            الرابط ده انتهى أو اتستخدم قبل كده. اطلب رابط جديد من إدارة المنصة.
          </p>
          <Link href="/login" className="btn btn-gold">رجوع لتسجيل الدخول</Link>
        </div>
      </div>
    );
  }

  const expiry = new Intl.DateTimeFormat('ar-EG', {
    timeZone: 'Africa/Cairo',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(row.expires_at));

  return (
    <div className="container" style={{ paddingTop: 34, maxWidth: 560 }}>
      <div className="card pad stack">
        <h1 style={{ fontSize: 20 }}>كلمة سر جديدة</h1>
        <p className="small muted">
          أهلاً {row.name}. اختار كلمة سر جديدة لحسابك. الرابط ده بيشتغل مرة واحدة، وبينتهي الساعة {expiry} بتوقيت القاهرة.
        </p>
        {query?.error ? <Alert kind="err">{query.error}</Alert> : null}
        <form action={redeemRecoveryAction} className="stack">
          <input type="hidden" name="token" value={raw} />
          <div className="field">
            <label className="label" htmlFor="rec-new">كلمة السر الجديدة (8 حروف على الأقل)</label>
            <input id="rec-new" className="input" name="newPassword" type="password" required minLength={8} autoComplete="new-password" />
          </div>
          <div className="field">
            <label className="label" htmlFor="rec-confirm">تأكيد كلمة السر الجديدة</label>
            <input id="rec-confirm" className="input" name="confirmPassword" type="password" required minLength={8} autoComplete="new-password" />
          </div>
          <button className="btn btn-gold" type="submit">حفظ كلمة السر والدخول</button>
        </form>
      </div>
    </div>
  );
}
