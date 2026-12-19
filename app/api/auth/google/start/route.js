import { NextResponse } from 'next/server';
import { googleConfigured, makeState, authUrl } from '@/lib/google';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  if (!googleConfigured()) {
    return NextResponse.redirect(new URL('/login?error=' + encodeURIComponent('تسجيل جوجل مش متاح حاليًا'), request.url));
  }
  const origin = new URL(request.url).origin;
  const state = makeState();
  const res = NextResponse.redirect(authUrl({ origin, state }));
  res.cookies.set('g_state', state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 600,
  });
  return res;
}
