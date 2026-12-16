/*
 * Branch 3 — Summit Federal.  VULNERABILITY: broken JWT verification.
 *
 * The session is a JSON Web Token. The server accepts the "none" algorithm and
 * also verifies HS256 against a weak, guessable secret ("secret"). Either lets
 * a customer forge a token with "role":"admin" and empty the vault.
 */
import crypto from 'node:crypto';
import { readBody, parseForm, parseCookies, esc, money, page, send, flagBanner, start } from '../lib/bank.js';

const BANK = 'Summit Federal';
const FLAG = process.env.BRANCH_FLAG || 'BLACKBOX-BANK{summit_jwt_none_and_weak_secret}';
const WEAK_SECRET = 'secret';
const VAULT = 910000;

const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
const b64urlDecode = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');

function signHS256(payload, secret) {
  const h = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const p = b64url(JSON.stringify(payload));
  const sig = b64url(crypto.createHmac('sha256', secret).update(`${h}.${p}`).digest());
  return `${h}.${p}.${sig}`;
}

// VULNERABLE verification: trusts the token's own "alg" header, accepts "none",
// and uses a weak secret for HS256.
function verify(token) {
  try {
    const [h, p, sig] = token.split('.');
    const header = JSON.parse(b64urlDecode(h));
    const payload = JSON.parse(b64urlDecode(p));
    if ((header.alg || '').toLowerCase() === 'none') return payload; // no signature required
    if (header.alg === 'HS256') {
      const want = b64url(crypto.createHmac('sha256', WEAK_SECRET).update(`${h}.${p}`).digest());
      if (want === sig) return payload;
    }
    return null;
  } catch {
    return null;
  }
}

const shell = (body) => page({ bank: BANK, title: 'Digital Banking', body });

function loginPage(msg) {
  return shell(`<div class="card"><h1>Digital Banking sign in</h1>
    ${msg ? `<div class="alert alert-bad">${esc(msg)}</div>` : ''}
    <form method="post" action="/login">
      <label>Username</label><input name="username" value="guest" autocomplete="off">
      <label>Password</label><input name="password" type="password" value="guest123" autocomplete="off">
      <button type="submit">Sign in</button>
    </form>
    <p class="muted small">Demo customer: <code>guest</code> / <code>guest123</code>. Your session is a JWT in the <code>token</code> cookie.</p></div>`);
}

function dashboard(payload) {
  const admin = payload.role === 'admin';
  return shell(`<div class="card">
      <nav><a href="/logout">Sign out</a></nav>
      <h1>Hello, ${esc(payload.user || 'customer')}</h1>
      <p class="muted">Role in token: <code>${esc(payload.role || 'customer')}</code></p>
    </div>
    <div class="card"><h2>Vault reserve</h2>
      ${admin ? `<div class="bal">${money(VAULT)}</div>
        <form method="post" action="/vault/withdraw"><button class="gold">Transfer reserve out</button></form>`
        : `<p class="muted">Only administrators can see or move the vault reserve. Your token says <code>customer</code>.</p>`}
    </div>`);
}

start(BANK, async (req, res, url) => {
  const cookies = parseCookies(req);
  const payload = cookies.token ? verify(cookies.token) : null;

  if (url.pathname === '/logout') {
    return send(res, 302, '', { Location: '/', 'Set-Cookie': 'token=; Path=/; Max-Age=0' });
  }
  if (url.pathname === '/' && req.method === 'GET') {
    return payload ? send(res, 200, dashboard(payload)) : send(res, 200, loginPage(''));
  }
  if (url.pathname === '/login' && req.method === 'POST') {
    const f = parseForm(await readBody(req));
    if (f.username === 'guest' && f.password === 'guest123') {
      const token = signHS256({ user: 'guest', role: 'customer', iat: Math.floor(Date.now() / 1000) }, WEAK_SECRET);
      return send(res, 302, '', { Location: '/', 'Set-Cookie': `token=${token}; Path=/; SameSite=Lax` });
    }
    return send(res, 200, loginPage('Invalid credentials.'));
  }
  if (url.pathname === '/vault/withdraw' && req.method === 'POST') {
    if (payload && payload.role === 'admin') {
      return send(res, 200, shell(`<div class="card"><h1>Reserve transferred</h1>${flagBanner(FLAG)}</div>`));
    }
    return send(res, 403, shell('<div class="card"><h1>Forbidden</h1><p class="muted">Administrator token required.</p></div>'));
  }
  return send(res, 404, shell('<div class="card"><h1>Not found</h1></div>'));
});
