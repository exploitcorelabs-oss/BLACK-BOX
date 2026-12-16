import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-auth-'));
delete process.env.ADMIN_EMAIL;
const store = await import('../server/store.js');
const auth = await import('../server/auth.js');
store.load();

test('the first sign-up becomes admin and sign-up then closes', async () => {
  assert.equal(auth.setupRequired(), true);
  assert.equal((await auth.signUp('not-an-email', 'longenough1')).status, 400);
  assert.equal((await auth.signUp('boss@example.com', 'short')).status, 400);
  const first = await auth.signUp(' Boss@Example.com ', 'correct horse battery');
  assert.ok(first.session.token);
  assert.equal(first.admin.email, 'boss@example.com');
  assert.equal(auth.setupRequired(), false);
  assert.equal((await auth.signUp('intruder@example.com', 'another long password')).status, 403);
  assert.equal(auth.adminForToken(first.session.token).email, 'boss@example.com');
  const raw = fs.readFileSync(path.join(process.env.DATA_DIR, 'db.json'), 'utf8');
  assert.equal(raw.includes('correct horse battery'), false, 'password is not stored in plain text');
  assert.equal(raw.includes(first.session.token), false, 'session token is not stored in plain text');
});

test('sign-in, wrong password, sign-out and password change', async () => {
  assert.equal((await auth.signIn('boss@example.com', 'wrong password!')).status, 401);
  assert.equal((await auth.signIn('nobody@example.com', 'correct horse battery')).status, 401);
  const s = await auth.signIn('BOSS@example.com', 'correct horse battery');
  assert.ok(auth.adminForToken(s.session.token));
  auth.signOut(s.session.token);
  assert.equal(auth.adminForToken(s.session.token), null);
  const s2 = await auth.signIn('boss@example.com', 'correct horse battery');
  const admin = auth.adminForToken(s2.session.token);
  assert.equal((await auth.changePassword(admin, 'nope', 'brand new password')).status, 401);
  const c = await auth.changePassword(admin, 'correct horse battery', 'brand new password');
  assert.equal(auth.adminForToken(s2.session.token), null, 'old sessions end after a password change');
  assert.ok(auth.adminForToken(c.session.token));
  assert.ok((await auth.signIn('boss@example.com', 'brand new password')).session);
});
