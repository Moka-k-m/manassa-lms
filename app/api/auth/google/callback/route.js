import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { one, q } from '@/lib/db';
import { setSession } from '@/lib/auth';
import { checkState, exchangeCode, userInfo } from '@/lib/google';

export const dynamic = 'force-dynamic';

function back(request, message, kind = 'err') {
  const url = new URL('/login', request.url);
  url.searchParams.set(kind === 'err' ? 'error' : 'ok', message);
  return NextResponse.redirect(url);
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const origin = new URL(request.url).origin;
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const cookieState = request.cookies.get('g_state')?.value;

    if (process.env.GOOGLE_SIGNIN_ENABLED !== '1') return back(request, 'تسجيل الدخول بجوجل مش متاح حاليًا');
if (searchParams.get('error')) return back(request, 'تم إلغاء تسجيل الدخول بجوجل');
  if (!code) return back(request, 'تسجيل جوجل مكتملش، جرب تاني');
  if (!state || !cookieState || state !== cookieState || !checkState(state)) {
    return back(request, 'الطلب مش صالح، جرب تسجيل الدخول بجوجل تاني');
  }

  const tokens = await exchangeCode({ code, origin });
  const accessToken = tokens?.access_token;
  if (!accessToken) return back(request, 'جوجل مرجّعش تصريح صالح، جرب تاني');

  const info = await userInfo(accessToken);
  const sub = String(info?.sub || '');
  const email = String(info?.email || '').trim().toLowerCase();
  const emailVerified = info?.email_verified === true || info?.email_verified === 'true';
  const name = String(info?.name || '').trim().slice(0, 80) || email.split('@')[0];

  if (!sub || !email || !emailVerified) {
    return back(request, 'حساب جوجل لازم يكون فيه إيميل موثّق');
  }

  // 1) حساب مربوط بجوجل بالفعل
  const linked = await one('select id, role, status from users where google_sub = $1', [sub]);
  if (linked) {
    if (linked.status === 'suspended') return back(request, 'الحساب ده موقوف. كلم إدارة المنصة.');
    await setSession(linked.id);
    const target = linked.role === 'admin' ? '/admin' : linked.role === 'teacher' ? '/teacher' : '/dashboard';
    return NextResponse.redirect(new URL(target, request.url));
  }

  // 2) الإيميل موجود بحساب بكلمة سر — مفيش ربط تلقائي ومفيش تغيير دور
  const existing = await one('select id from users where lower(email) = $1', [email]);
  if (existing) {
    return back(
      request,
      'الإيميل ده عليه حساب بكلمة سر على المنصة. سجّل دخول بكلمة السر، وبعدها تقدر تطلب ربط حساب جوجل من الإدارة.'
    );
  }

  // 3) حساب جديد — طالب دايمًا، من غير أي صلاحيات معلم أو إدارة
  const unusable = `google$${crypto.randomBytes(24).toString('hex')}`;
  const created = await one(
    `insert into users (name, email, password_hash, role, approved, google_sub)
     values ($1, $2, $3, 'student', true, $4) returning id`,
    [name, email, unusable, sub]
  );
  await q('delete from login_throttle where key = $1', [`email:${email}`]);
  await setSession(created.id);
  return NextResponse.redirect(new URL('/dashboard', request.url));
}
