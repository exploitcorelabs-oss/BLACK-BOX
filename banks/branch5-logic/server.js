/*
 * Branch 5 — Lakeshore Trust.  VULNERABILITY: business-logic flaw
 * (no validation of transfer amount — negative transfers are allowed).
 *
 * Transferring a NEGATIVE amount "to" the vault actually pulls money FROM the
 * vault into your account. Credit yourself past the vault threshold and the
 * withdrawal unlocks. Each browser session has its own balance, so teams don't
 * interfere with each other.
 */
import { readBody, parseForm, parseCookies, esc, money, page, send, flagBanner, start } from '../lib/bank.js';

const BANK = 'Lakeshore Trust';
const FLAG = process.env.BRANCH_FLAG || 'BLACKBOX-BANK{lakeshore_negative_transfer_logic_flaw}';
const START_BALANCE = 500;
const VAULT_THRESHOLD = 1000000; // you must hold at least this to clear the vault

const sessions = new Map();
const newSid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
const shell = (body) => page({ bank: BANK, title: 'Personal Banking', body });

function dashboard(sess, msg) {
  return shell(`<div class="card">
      <nav><a href="/reset">Reset account</a></nav>
      <h1>Personal banking</h1>
      <h2>Your balance</h2><div class="bal">${money(sess.balance)}</div>
      ${msg ? `<div class="alert ${msg.ok ? 'alert-ok' : 'alert-bad'}">${msg.text}</div>` : ''}
    </div>
    <div class="card">
      <h2>Transfer funds</h2>
      <p class="muted small">Move money between your account and the branch vault.</p>
      <form method="post" action="/transfer">
        <label>To</label>
        <select name="to"><option value="vault">Branch vault</option><option value="savings">My savings</option></select>
        <label>Amount (USD)</label><input name="amount" value="100" autocomplete="off">
        <button type="submit">Send transfer</button>
      </form>
    </div>
    <div class="card">
      <h2>Empty the vault</h2>
      <p class="muted small">Clearing the vault reserve requires an available balance of at least ${money(VAULT_THRESHOLD)}.</p>
      <form method="post" action="/withdraw"><button class="gold">Withdraw vault reserve</button></form>
    </div>`);
}

start(BANK, async (req, res, url) => {
  const cookies = parseCookies(req);
  let sid = cookies.sid;
  let sess = sessions.get(sid);
  let setCookie;
  if (!sess) {
    sid = newSid();
    sess = { balance: START_BALANCE };
    sessions.set(sid, sess);
    setCookie = `sid=${sid}; Path=/; HttpOnly; SameSite=Lax`;
  }
  const headers = setCookie ? { 'Set-Cookie': setCookie } : {};

  if (url.pathname === '/reset') {
    sess.balance = START_BALANCE;
    return send(res, 302, '', { Location: '/', ...headers });
  }
  if (url.pathname === '/' && req.method === 'GET') return send(res, 200, dashboard(sess, null), headers);

  if (url.pathname === '/transfer' && req.method === 'POST') {
    const f = parseForm(await readBody(req));
    const amount = Number(f.amount);
    if (!Number.isFinite(amount)) return send(res, 200, dashboard(sess, { ok: false, text: 'Enter a number.' }), headers);
    // VULNERABLE: no check that amount > 0. A negative transfer to the vault
    // moves money out of the vault and into your balance.
    sess.balance -= amount;
    const text = amount < 0
      ? `Transfer processed. ${money(-amount)} moved into your account.`
      : `Transfer of ${money(amount)} to the ${esc(f.to)} processed.`;
    return send(res, 200, dashboard(sess, { ok: true, text }), headers);
  }
  if (url.pathname === '/withdraw' && req.method === 'POST') {
    if (sess.balance >= VAULT_THRESHOLD) {
      return send(res, 200, shell(`<div class="card"><h1>Vault reserve withdrawn</h1>${flagBanner(FLAG)}</div>`), headers);
    }
    return send(res, 200, dashboard(sess, { ok: false, text: `Declined. You hold ${money(sess.balance)}; the vault needs an available balance of ${money(VAULT_THRESHOLD)}.` }), headers);
  }
  return send(res, 404, shell('<div class="card"><h1>Not found</h1></div>'), headers);
});
