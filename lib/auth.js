import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { one, q } from './db';

const COOKIE = 'manassa_session';
const MAX_AGE = 60 * 60 * 24 * 30;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) {
    // Fail closed: never sign a session with a guessable default.
    throw new Error('AUTH_SECRET is missing or too short; refusing to sign sessions.');
  }
  return s;
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.startsWith('scrypt$')) return false;
  const [, salt, hash] = stored.split('$');
  const candidate = crypto.scryptSync(password, salt, 64);
  const known = Buffer.from(hash, 'hex');
  if (known.length !== candidate.length) return false;
  return crypto.timingSafeEqual(known, candidate);
}

function sign(payload) {
  return crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
}

export function createToken(userId, jti) {
  const body = Buffer.from(
    JSON.stringify({ uid: userId, jti, exp: Date.now() + MAX_AGE * 1000 })
  ).toString('base64url');
  return `${body}.${sign(body)}`;
}

export function readToken(token) {
  if (!token || !token.includes('.')) return null;
  const [body, mac] = token.split('.');
  const expected = sign(body);
  if (
    mac.length !== expected.length ||
    !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))
  ) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!data.exp || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

export async function setSession(userId) {
  const store = await cookies();
  const jti = crypto.randomUUID();
  try {
    await q(
      `insert into sessions (jti, user_id, expires_at) values ($1, $2, now() + interval '30 days')`,
      [jti, userId]
    );
    await q('delete from sessions where expires_at < now()');
  } catch (error) {
    console.error('session insert failed', error?.message);
  }
  store.set(COOKIE, createToken(userId, jti), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: MAX_AGE,
  });
}

export async function clearSession() {
  const store = await cookies();
  const data = readToken(store.get(COOKIE)?.value);
  if (data?.jti) {
    try {
      await q('delete from sessions where jti = $1', [data.jti]);
    } catch (error) {
      console.error('session delete failed', error?.message);
    }
  }
  store.set(COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
}

export async function currentUser() {
  let data = null;
  try {
    const store = await cookies();
    data = readToken(store.get(COOKIE)?.value);
  } catch {
    return null;
  }
  if (!data || !data.jti) return null;
  try {
    const live = await one('select 1 from sessions where jti = $1 and expires_at > now()', [data.jti]);
    if (!live) return null;
    const user = await one(
      'select id, name, email, role, coalesce(is_demo, false) as is_demo, coalesce(status, $$active$$) as status, coalesce(approved, true) as approved from users where id = $1',
      [data.uid]
    );
    if (!user || user.status === 'suspended') return null;
    return user;
  } catch {
    return null;
  }
}

export async function requireUser() {
  const user = await currentUser();
  if (!user) {
    const { redirect } = await import('next/navigation');
    redirect('/login');
  }
  return user;
}
