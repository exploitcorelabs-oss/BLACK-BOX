/*
 * Shared helpers for the BLACK BOX "bank heist" challenge branches.
 *
 * These five apps are DELIBERATELY VULNERABLE training targets for an
 * authorised capture-the-flag event. They are fictional banks, the money is
 * game points, and they are meant to be run only inside the isolated Docker
 * network defined in banks/docker-compose.banks.yml. Never expose one to a
 * real network or put real data in it.
 *
 * Each branch is a small, dependency-free Node HTTP server. This file is
 * copied into every branch image so each container stays self-contained.
 */
import http from 'node:http';

export function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve) => {
    let data = '';
    let over = false;
    req.on('data', (c) => {
      data += c;
      if (data.length > limit) { over = true; req.destroy(); }
    });
    req.on('end', () => resolve(over ? '' : data));
    req.on('error', () => resolve(''));
  });
}

export function parseForm(body) {
  const out = {};
  for (const pair of String(body).split('&')) {
    if (!pair) continue;
    const i = pair.indexOf('=');
    const k = decodeURIComponent((i < 0 ? pair : pair.slice(0, i)).replace(/\+/g, ' '));
    const v = i < 0 ? '' : decodeURIComponent(pair.slice(i + 1).replace(/\+/g, ' '));
    out[k] = v;
  }
  return out;
}

export function parseCookies(req) {
  const out = {};
  for (const c of String(req.headers.cookie || '').split(';')) {
    const i = c.indexOf('=');
    if (i < 0) continue;
    out[c.slice(0, i).trim()] = decodeURIComponent(c.slice(i + 1).trim());
  }
  return out;
}

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const money = (n) => '$' + Number(n).toLocaleString('en-US');

const STYLE = `
:root{--bg:#0b1020;--panel:#141c33;--line:#26324f;--ink:#e8eef8;--dim:#9fb0cc;--gold:#e8b949;--green:#49e0a3;--red:#ff7a7a;--accent:#4fd8f0}
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(900px 500px at 80% -10%,rgba(79,216,240,.08),transparent),var(--bg);color:var(--ink);font:16px/1.6 system-ui,Segoe UI,Roboto,Arial,sans-serif}
header{display:flex;align-items:center;gap:.7rem;padding:1rem 1.25rem;border-bottom:1px solid var(--line);background:#0c1326}
.brand{font-weight:800;letter-spacing:.04em}.brand small{color:var(--dim);font-weight:500;margin-left:.4rem}
.seal{width:34px;height:34px;border-radius:9px;background:linear-gradient(135deg,var(--gold),#b5801f);display:grid;place-items:center;color:#2a1c00;font-weight:900}
.wrap{max-width:820px;margin:0 auto;padding:1.5rem 1.25rem}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:1.25rem 1.4rem;margin:0 0 1.1rem}
h1{font-size:1.5rem;margin:.2rem 0 1rem}h2{font-size:1.15rem;margin:.1rem 0 .8rem}
label{display:block;font-weight:600;margin:.6rem 0 .3rem}
input,select{width:100%;padding:.6rem .7rem;border-radius:9px;border:1px solid var(--line);background:#0a1224;color:var(--ink);font:inherit}
button,.btn{display:inline-block;margin-top:.9rem;padding:.6rem 1.1rem;border:0;border-radius:9px;background:var(--accent);color:#04212a;font:inherit;font-weight:700;cursor:pointer;text-decoration:none}
button.gold,.btn.gold{background:var(--gold);color:#2a1c00}
.muted{color:var(--dim)}.small{font-size:.9rem}
table{width:100%;border-collapse:collapse;margin:.5rem 0}td,th{padding:.45rem .6rem;border-bottom:1px solid var(--line);text-align:left}
th{color:var(--dim);font-size:.8rem;text-transform:uppercase;letter-spacing:.05em}
.bal{font-size:2rem;font-weight:800;color:var(--gold)}
.alert{padding:.7rem .9rem;border-radius:9px;margin:.6rem 0}
.alert-bad{background:rgba(255,122,122,.12);border:1px solid rgba(255,122,122,.5)}
.alert-ok{background:rgba(73,224,163,.12);border:1px solid rgba(73,224,163,.5)}
.flag{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:1.15rem;color:var(--green);background:#06231a;border:1px solid var(--green);padding:.7rem .9rem;border-radius:9px;word-break:break-all;margin-top:.6rem}
code{font-family:ui-monospace,Menlo,Consolas,monospace;background:#0a1224;padding:.1rem .35rem;border-radius:5px;color:var(--accent)}
a{color:var(--accent)}
pre{background:#0a1224;border:1px solid var(--line);border-radius:9px;padding:.8rem;overflow:auto}
nav a{margin-right:1rem}
`;

export function page({ bank, title, body }) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)} · ${esc(bank)}</title><style>${STYLE}</style></head>
<body><header><span class="seal">$</span><span class="brand">${esc(bank)}<small>Online Banking</small></span></header>
<div class="wrap">${body}</div></body></html>`;
}

export function send(res, status, html, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', ...headers });
  res.end(html);
}

export function json(res, status, obj, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(obj));
}

export function flagBanner(flag) {
  return `<div class="alert alert-ok"><strong>Vault emptied.</strong> You moved the branch's reserve out. Submit this proof in the BLACK BOX game:</div><div class="flag">${esc(flag)}</div>`;
}

export function start(name, handler) {
  const port = Number(process.env.PORT || 3000);
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      await handler(req, res, url);
    } catch (e) {
      send(res, 500, page({ bank: name, title: 'Error', body: `<div class="card"><h1>Server error</h1><p class="muted">${esc(e.message)}</p></div>` }));
    }
  });
  server.listen(port, '0.0.0.0', () => console.log(`${name} listening on ${port}`));
  return server;
}
