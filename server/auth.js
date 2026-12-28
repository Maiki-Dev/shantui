// Нэг админ, нэг нууц үг (ADMIN_PASSWORD). Нууц үгийг солиход хуучин бүх нэвтрэлт хүчингүй болно.
import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';
import { HttpError } from './http.js';

const COOKIE = 'admin';
const DAYS = 7;
const MIN_LENGTH = 12;

let cached;
function key() {
  const password = process.env.ADMIN_PASSWORD || '';
  if (password.length < MIN_LENGTH) throw new HttpError(503, `ADMIN_PASSWORD тохируулаагүй эсвэл ${MIN_LENGTH} тэмдэгтээс богино байна.`);
  if (cached?.password !== password) cached = { password, key: scryptSync(password, 'shantui-admin', 32) };
  return cached.key;
}

const sign = (text) => createHmac('sha256', key()).update(text).digest('hex');
const same = (a, b) => timingSafeEqual(createHmac('sha256', key()).update(a).digest(), createHmac('sha256', key()).update(b).digest());

function cookie(request, value, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

export async function login(request, password) {
  key();
  if (typeof password !== 'string' || !same(password, process.env.ADMIN_PASSWORD)) {
    await new Promise((r) => setTimeout(r, 800));
    throw new HttpError(401, 'Нууц үг таарахгүй байна.');
  }
  const expires = String(Date.now() + DAYS * 864e5);
  return cookie(request, `${expires}.${sign(expires)}`, DAYS * 86400);
}

export const logout = (request) => cookie(request, '', 0);

export function requireAdmin(request) {
  const m = (request.headers.get('cookie') || '').match(/(?:^|;\s*)admin=(\d+)\.([0-9a-f]+)/);
  if (!m || Number(m[1]) < Date.now() || !same(m[2], sign(m[1]))) throw new HttpError(401, 'Нэвтэрнэ үү.');
}
