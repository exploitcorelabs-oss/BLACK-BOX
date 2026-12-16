/*
 * Organiser (admin) accounts: e-mail + password.
 * The first account created on a fresh server becomes the admin, and sign-up
 * closes after that. Passwords are hashed with scrypt; sessions are random
 * tokens stored only as SHA-256 hashes.
 *
 * Optional: set ADMIN_EMAIL to allow only that address to claim the first account.
 * Locked out? Run `npm run reset-admin` on the server to remove all admin accounts.
 */
import crypto from 'node:crypto';
import { getDb, hashToken, save } from './store.js';

const SESSION_MS = 12 * 60 * 60 * 1000;
const MIN_PASSWORD = 10;
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

const scrypt = (password, salt) =>
  new Promise((resolve, reject) =>
    crypto.scrypt(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p }, (err, key) => (err ? reject(err) : resolve(key)))
  );

const admins = () => getDb().admins;
const sessions = () => getDb().adminSessions;

export const normEmail = (e) => String(e ?? '').trim().toLowerCase().slice(0, 254);
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export function setupRequired() {
  return admins().length === 0;
}

function newSession(admin) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = Date.now() + SESSION_MS;
  sessions()[hashToken(token)] = { adminId: admin.id, expires };
  pruneSessions();
  save();
  return { token, expires, email: admin.email };
}

function pruneSessions() {
  const now = Date.now();
  for (const [k, s] of Object.entries(sessions())) if (s.expires < now) delete sessions()[k];
}

export async function signUp(emailRaw, password) {
  if (!setupRequired()) return { status: 403, error: 'An admin account already exists. Sign in instead.' };
  const email = normEmail(emailRaw);
  if (!validEmail(email)) return { status: 400, error: 'Enter a valid e-mail address.' };
  const only = normEmail(process.env.ADMIN_EMAIL);
  if (only && email !== only) return { status: 403, error: 'This server only allows its configured admin e-mail to create the admin account.' };
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
    return { status: 400, error: `Use a password of at least ${MIN_PASSWORD} characters.` };
  }
  if (password.length > 200) return { status: 400, error: 'That password is too long.' };
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = (await scrypt(password, salt)).toString('hex');
  // Re-check after the async hash so two simultaneous sign-ups cannot both win.
  if (!setupRequired()) return { status: 403, error: 'An admin account already exists. Sign in instead.' };
  const admin = { id: crypto.randomUUID(), email, salt, hash, createdAt: Date.now() };
  admins().push(admin);
  return { session: newSession(admin), admin };
}

// A fixed dummy hash keeps the timing similar whether or not the e-mail exists.
const DUMMY = { salt: '00'.repeat(16), hash: '00'.repeat(SCRYPT.keylen) };

export async function signIn(emailRaw, password) {
  const email = normEmail(emailRaw);
  const admin = admins().find((a) => a.email === email);
  const rec = admin || DUMMY;
  const key = await scrypt(String(password ?? '').slice(0, 200), rec.salt);
  const ok = crypto.timingSafeEqual(key, Buffer.from(rec.hash, 'hex'));
  if (!admin || !ok) return { status: 401, error: 'Wrong e-mail or password.' };
  return { session: newSession(admin), admin };
}

export function adminForToken(token) {
  if (!token) return null;
  const s = sessions()[hashToken(token)];
  if (!s || s.expires < Date.now()) return null;
  return admins().find((a) => a.id === s.adminId) || null;
}

export function signOut(token) {
  delete sessions()[hashToken(token)];
  save();
}

export async function changePassword(admin, current, next) {
  const key = await scrypt(String(current ?? '').slice(0, 200), admin.salt);
  if (!crypto.timingSafeEqual(key, Buffer.from(admin.hash, 'hex'))) return { status: 401, error: 'Your current password is wrong.' };
  if (typeof next !== 'string' || next.length < MIN_PASSWORD || next.length > 200) {
    return { status: 400, error: `Use a new password of at least ${MIN_PASSWORD} characters.` };
  }
  admin.salt = crypto.randomBytes(16).toString('hex');
  admin.hash = (await scrypt(next, admin.salt)).toString('hex');
  // Sign out every other session for this account.
  for (const [k, s] of Object.entries(sessions())) if (s.adminId === admin.id) delete sessions()[k];
  return { session: newSession(admin) };
}
