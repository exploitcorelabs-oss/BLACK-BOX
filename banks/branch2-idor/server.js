/*
 * Branch 2 — Harbor City Credit Union.  VULNERABILITY: IDOR
 * (insecure direct object reference / broken access control).
 *
 * Any signed-in customer can read and move funds from ANY account by changing
 * the account number in the request. The vault is account 1000. The app never
 * checks that the account belongs to the signed-in user.
 */
import { readBody, parseForm, parseCookies, esc, money, page, send, json, flagBanner, start } from '../lib/bank.js';

const BANK = 'Harbor City Credit Union';
const FLAG = process.env.BRANCH_FLAG || 'BLACKBOX-BANK{harbor_idor_broken_access_control}';
const VAULT_ACCT = 1000;

// A few fictional accounts. The signed-in customer only "owns" 2041.
const accounts = new Map([
  [1000, { name: 'Branch Vault Reserve', balance: 655000, owner: 'bank', vault: true }],
  [2041, { name: 'Your checking account', balance: 820, owner: 'guest' }],
  [2042, { name: 'A. Rivera — savings', balance: 5300, owner: 'arivera' }],
  [2043, { name: 'T. Osei — checking', balance: 150, owner: 'tosei' }]
]);

const sessions = new Map();
const newSid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
const shell = (body) => page({ bank: BANK, title: 'Member Banking', body });

function loginPage(msg) {
  return shell(`<div class="card"><h1>Member sign in</h1>
    ${msg ? `<div class="alert alert-bad">${esc(msg)}</div>` : ''}
    <form method="post" action="/login">
      <label>Member ID</label><input name="username" value="guest" autocomplete="off">
      <label>PIN</label><input name="password" type="password" value="guest" autocomplete="off">
      <button type="submit">Sign in</button>
    </form>
    <p class="muted small">Demo member: <code>guest</code> / <code>guest</code>. Your account is #2041.</p></div>`);
}

function dashboard(sess, msg) {
  const me = accounts.get(sess.acct);
  return shell(`<div class="card">
      <nav><a href="/logout">Sign out</a></nav>
      <h1>Member dashboard</h1>
      <p class="muted">Signed in as ${esc(sess.user)} · account #${sess.acct}</p>
      <h2>Balance</h2><div class="bal">${money(me.balance)}</div>
    </div>
    ${msg ? `<div class="card">${msg}</div>` : ''}
    <div class="card">
      <h2>Account statement</h2>
      <p class="muted small">Look up your account statement.</p>
      <form method="get" action="/statement">
        <label>Account number</label><input name="account" value="${sess.acct}" autocomplete="off">
        <button type="submit">View statement</button>
      </form>
    </div>
    <div class="card">
      <h2>Move funds out</h2>
      <p class="muted small">Transfer the full balance of an account to an external wallet.</p>
      <form method="post" action="/withdraw">
        <label>From account number</label><input name="account" value="${sess.acct}" autocomplete="off">
        <button type="submit" class="gold">Withdraw full balance</button>
      </form>
    </div>`);
}

start(BANK, async (req, res, url) => {
  const cookies = parseCookies(req);
  const sess = sessions.get(cookies.sid);

  if (url.pathname === '/logout') {
    sessions.delete(cookies.sid);
    return send(res, 302, '', { Location: '/', 'Set-Cookie': 'sid=; Path=/; Max-Age=0' });
  }
  if (url.pathname === '/' && req.method === 'GET') {
    return sess ? send(res, 200, dashboard(sess, '')) : send(res, 200, loginPage(''));
  }
  if (url.pathname === '/login' && req.method === 'POST') {
    const f = parseForm(await readBody(req));
    if (f.username === 'guest' && f.password === 'guest') {
      const sid = newSid();
      sessions.set(sid, { user: 'guest', acct: 2041 });
      return send(res, 302, '', { Location: '/', 'Set-Cookie': `sid=${sid}; Path=/; HttpOnly; SameSite=Lax` });
    }
    return send(res, 200, loginPage('Invalid member ID or PIN.'));
  }
  if (!sess) return send(res, 302, '', { Location: '/' });

  if (url.pathname === '/statement' && req.method === 'GET') {
    // VULNERABLE: no check that the account belongs to the signed-in member.
    const id = Number(url.searchParams.get('account'));
    const acct = accounts.get(id);
    if (!acct) return send(res, 200, dashboard(sess, '<div class="alert alert-bad">No such account.</div>'));
    const body = `<h2>Statement — account #${id}</h2>
      <table><tr><th>Field</th><th>Value</th></tr>
      <tr><td>Account name</td><td>${esc(acct.name)}</td></tr>
      <tr><td>Owner</td><td>${esc(acct.owner)}</td></tr>
      <tr><td>Balance</td><td>${money(acct.balance)}</td></tr></table>
      ${acct.vault ? '<p class="muted">This is the branch vault reserve.</p>' : ''}`;
    return send(res, 200, dashboard(sess, body));
  }
  if (url.pathname === '/withdraw' && req.method === 'POST') {
    // VULNERABLE: withdraws from whatever account number is supplied.
    const f = parseForm(await readBody(req));
    const id = Number(f.account);
    const acct = accounts.get(id);
    if (!acct) return send(res, 200, dashboard(sess, '<div class="alert alert-bad">No such account.</div>'));
    if (id === VAULT_ACCT) {
      return send(res, 200, dashboard(sess, `<h2>Vault reserve withdrawn</h2>${flagBanner(FLAG)}`));
    }
    return send(res, 200, dashboard(sess, `<div class="alert alert-ok">Withdrew ${money(acct.balance)} from account #${id}. The real prize is the branch vault reserve — find its account number.</div>`));
  }
  return send(res, 404, shell('<div class="card"><h1>Not found</h1></div>'));
});
