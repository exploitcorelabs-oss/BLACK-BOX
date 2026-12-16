/*
 * Branch 4 — Eastgate Savings.  VULNERABILITY: OS command injection.
 *
 * A staff "network diagnostics" tool builds a shell command from user input
 * and runs it. Injecting a second command runs it inside the container, which
 * lets you read the vault release key file that holds the flag.
 *
 * The container is locked down (no root, no network egress, read-only where
 * possible, resource limits) so the injection is contained to this disposable
 * target — see banks/README.md.
 */
import { exec } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readBody, parseForm, esc, page, send, start } from '../lib/bank.js';

const BANK = 'Eastgate Savings';
const FLAG = process.env.BRANCH_FLAG || 'BLACKBOX-BANK{eastgate_os_command_injection}';

// Write the "vault release key" to a file the injected command can read.
const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(SERVER_DIR, 'vault');
fs.mkdirSync(dir, { recursive: true });
const KEYFILE = path.join(dir, 'release_key.txt');
fs.writeFileSync(KEYFILE, `Vault release key (submit this in BLACK BOX):\n${FLAG}\n`);

const shell = (body) => page({ bank: BANK, title: 'Operations Console', body });

function consolePage(input, output) {
  return shell(`<div class="card">
      <h1>Branch operations console</h1>
      <p class="muted">Staff tool. Check whether a branch server is reachable before moving the vault reserve.</p>
      <form method="post" action="/diagnostics">
        <label>Host to ping</label><input name="host" value="${esc(input || '127.0.0.1')}" autocomplete="off">
        <button type="submit">Run diagnostics</button>
      </form>
      ${output != null ? `<h2>Output</h2><pre>${esc(output)}</pre>` : ''}
      <p class="muted small">The vault release key is stored on this host in <code>vault/release_key.txt</code>, readable only by branch operations staff.</p>
    </div>`);
}

start(BANK, async (req, res, url) => {
  if (url.pathname === '/' && req.method === 'GET') return send(res, 200, consolePage('', null));
  if (url.pathname === '/diagnostics' && req.method === 'POST') {
    const f = parseForm(await readBody(req));
    const host = f.host || '127.0.0.1';
    // VULNERABLE: user input is placed straight into a shell command.
    const cmd = `ping -c 1 -w 2 ${host}`;
    return exec(cmd, { timeout: 4000, maxBuffer: 1 << 20, cwd: SERVER_DIR }, (err, stdout, stderr) => {
      const out = (stdout || '') + (stderr || '') + (err && !stdout && !stderr ? String(err.message) : '');
      send(res, 200, consolePage(host, out || '(no output)'));
    });
  }
  return send(res, 404, shell('<div class="card"><h1>Not found</h1></div>'));
});
