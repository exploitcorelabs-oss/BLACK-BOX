/*
 * Branch 1 — Riverside Mutual.  VULNERABILITY: SQL injection (login).
 *
 * The login query concatenates user input straight into SQL, so the password
 * check can be bypassed to sign in as the branch manager and empty the vault.
 * Intended solution and isolation notes are in banks/README.md.
 */
import { DatabaseSync } from 'node:sqlite';
import { readBody, parseForm, parseCookies, esc, money, page, send, flagBanner, start } from '../lib/bank.js';

const BANK = 'Riverside Mutual';
const FLAG = process.env.BRANCH_FLAG || 'BLACKBOX-BANK{riverside_sql_injection_login_bypass}';
const VAULT = 480000;

const db = new DatabaseSync(':memory:');
db.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, password TEXT, role TEXT, balance INTEGER);`);
const seed = db.prepare('INSERT INTO users (username,password,role,balance) VALUES (?,?,?,?)');
// The manager password is long and random: it cannot be guessed, only bypassed.
seed.run('guest', 'guest123', 'customer', 1200);
seed.run('m.okonkwo', Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2), 'manager', VAULT);

// Per-browser session so each team's login is their own.
const sessions = new Map();
const newSid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

const shell = (body) => page({ bank: BANK, title: 'Online Banking', body });

function loginPage(msg) {
  return shell(`
    <div class="card">
      <h1>Sign in to Online Banking</h1>
      ${msg ? `<div class="alert alert-bad">${esc(msg)}</div>` : ''}
      <form method="post" action="/login">
        <label for="u">Username</label><input id="u" name="username" autocomplete="off" autofocus>
        <label for="p">Password</label><input id="p" name="password" type="password" autocomplete="off">
        <button type="submit">Sign in</button>
      </form>
      <p class="muted small">Demo customer access: <code>guest</code> / <code>guest123</code>. Manager and vault access is staff only.</p>
      <!-- TODO(dev): move auth off the raw SQL string before launch. Query: SELECT ... WHERE username='$u' AND password='$p' -->
    </div>`);
}

function dashboard(user) {
  const isStaff = user.role === 'manager' || user.role === 'admin';
  return shell(`
    <div class="card">
      <nav><a href="/logout">Sign out</a></nav>
      <h1>Welcome, ${esc(user.username)}</h1>
      <p class="muted">Role: ${esc(user.role)}</p>
      <h2>Your balance</h2>
      <div class="bal">${money(user.balance)}</div>
    </div>
    ${isStaff ? `
    <div class="card">
      <h2>Branch vault reserve</h2>
      <div class="bal">${money(VAULT)}</div>
      <p class="muted">Manager controls. Moving the reserve out requires manager sign-in — which you now have.</p>
      ${flagBanner(FLAG)}
    </div>` : `
    <div class="card"><h2>Branch vault</h2><p class="muted">Only branch managers can view or move the vault reserve.</p></div>`}`);
}

start(BANK, async (req, res, url) => {
  const cookies = parseCookies(req);
  const user = sessions.get(cookies.sid);

  if (url.pathname === '/logout') {
    sessions.delete(cookies.sid);
    return send(res, 302, '', { Location: '/', 'Set-Cookie': 'sid=; Path=/; Max-Age=0' });
  }
  if (url.pathname === '/' && req.method === 'GET') {
    return user ? send(res, 200, dashboard(user)) : send(res, 200, loginPage(''));
  }
  if (url.pathname === '/login' && req.method === 'POST') {
    const f = parseForm(await readBody(req));
    const u = f.username || '';
    const p = f.password || '';
    let row;
    try {
      // VULNERABLE: user input is concatenated directly into the query.
      const sql = `SELECT id, username, role, balance FROM users WHERE username = '${u}' AND password = '${p}'`;
      row = db.prepare(sql).get();
    } catch (e) {
      return send(res, 200, loginPage('Query error: ' + e.message));
    }
    if (!row) return send(res, 200, loginPage('Invalid username or password.'));
    const sid = newSid();
    sessions.set(sid, row);
    return send(res, 302, '', { Location: '/', 'Set-Cookie': `sid=${sid}; Path=/; HttpOnly; SameSite=Lax` });
  }
  return send(res, 404, shell('<div class="card"><h1>Not found</h1></div>'));
});
