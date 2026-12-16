/*
 * BLACK BOX server: team API, admin API, and the built React app.
 *
 *   PORT              port to listen on (default 3000)
 *   HOST              address to bind (default 127.0.0.1; use 0.0.0.0 in Docker)
 *   ADMIN_EMAIL       optional: only this e-mail may create the first admin account
 *   DATA_DIR          where db.json is kept (default ./data)
 *   TRUST_PROXY       set to 1 behind nginx so client IPs are read correctly
 */
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as store from './store.js';
import * as auth from './auth.js';
import {
  STAGE_COUNT, content, publicContent, teamView, debriefView, computeScore, totalHints,
  submitAnswer, useHint, submitFlag
} from './game.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const DIST = path.resolve(__dirname, '..', 'dist');

store.load();
const db = () => store.getDb();

const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
app.use(express.json({ limit: '16kb' }));

app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; " +
      "media-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  });
  if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
  next();
});

/* ------------------------------------------------------------------ */
/* Rate limiting (in memory, per key)                                 */
/* ------------------------------------------------------------------ */

const buckets = new Map();
function limited(key, max, windowMs) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now - b.start > windowMs) {
    buckets.set(key, { start: now, n: 1 });
    return false;
  }
  b.n++;
  return b.n > max;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (now - b.start > 10 * 60 * 1000) buckets.delete(k);
}, 60 * 1000).unref();

const tooMany = (res) => res.status(429).json({ error: 'Too many attempts. Wait a minute and try again.' });

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

const bearer = (req) => {
  const h = req.get('authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : '';
};

const timeLimitMs = (team) => (db().settings.timeLimitMinutes + (team.extraMinutes || 0)) * 60 * 1000;

function teamPayload(team) {
  const s = db().settings;
  return {
    team: { id: team.id, name: team.name },
    progress: teamView(team.progress),
    timeLimitMs: timeLimitMs(team),
    settings: { announcement: s.announcement, submissionsOpen: s.submissionsOpen, showLeaderboard: s.showLeaderboard, allowTeamReset: s.allowTeamReset },
    serverTime: Date.now()
  };
}

function requireTeam(req, res, next) {
  const team = store.findTeamByToken(bearer(req));
  if (!team) return res.status(401).json({ error: 'Your team session was not found. It may have been removed by the organisers.' });
  team.lastSeen = Date.now();
  req.team = team;
  next();
}

function requireOpen(req, res, next) {
  if (!db().settings.submissionsOpen) {
    return res.status(423).json({ error: 'The organisers have paused the challenge. Please wait.', ...teamPayload(req.team) });
  }
  next();
}

function requireStarted(req, res, next) {
  if (!req.team.progress.startTime) return res.status(409).json({ error: 'Start the investigation first.' });
  next();
}

function cleanName(raw) {
  return String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
}

/* ------------------------------------------------------------------ */
/* Public + team API                                                  */
/* ------------------------------------------------------------------ */

const PUBLIC_CONTENT = publicContent();

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.get('/api/content', (req, res) => {
  res.json({ ...PUBLIC_CONTENT, registrationOpen: db().settings.registrationOpen, timeLimitMinutes: db().settings.timeLimitMinutes });
});

app.post('/api/teams', (req, res) => {
  if (limited('reg:' + req.ip, 10, 60 * 1000)) return tooMany(res);
  if (!db().settings.registrationOpen) return res.status(403).json({ error: 'Registration is closed. Ask the organisers for help.' });
  const name = cleanName(req.body?.name);
  if (!name) return res.status(400).json({ error: 'Enter a team name to begin.' });
  if (store.findTeamByName(name)) return res.status(409).json({ error: 'That team name is already taken. Choose another.' });
  const { team, token } = store.createTeam(name);
  res.status(201).json({ token, ...teamPayload(team) });
});

app.get('/api/state', requireTeam, (req, res) => res.json(teamPayload(req.team)));

app.post('/api/start', requireTeam, requireOpen, (req, res) => {
  const p = req.team.progress;
  if (!p.startTime) {
    p.startTime = Date.now();
    store.addEvent(req.team, 'started the investigation');
    store.save();
  }
  res.json(teamPayload(req.team));
});

app.post('/api/stages/:idx/answer', requireTeam, requireOpen, requireStarted, (req, res) => {
  if (limited('ans:' + req.team.id, 30, 60 * 1000)) return tooMany(res);
  const idx = Number.parseInt(req.params.idx, 10);
  if (!(idx >= 0 && idx < STAGE_COUNT)) return res.status(404).json({ error: 'Unknown stage.' });
  const r = submitAnswer(req.team.progress, idx, req.body?.answer);
  if (r.error) return res.status(409).json({ error: r.error, ...teamPayload(req.team) });
  if (r.event) store.addEvent(req.team, r.event);
  store.save();
  res.json({ ok: r.ok, perfect: r.perfect, message: r.message, ...teamPayload(req.team) });
});

app.post('/api/stages/:idx/hint', requireTeam, requireOpen, requireStarted, (req, res) => {
  const idx = Number.parseInt(req.params.idx, 10);
  if (!(idx >= 0 && idx < STAGE_COUNT)) return res.status(404).json({ error: 'Unknown stage.' });
  const r = useHint(req.team.progress, idx);
  if (r.error) return res.status(409).json({ error: r.error, ...teamPayload(req.team) });
  store.addEvent(req.team, r.event);
  store.save();
  res.json({ hint: r.hint, ...teamPayload(req.team) });
});

app.post('/api/flag', requireTeam, requireOpen, requireStarted, (req, res) => {
  if (limited('flag:' + req.team.id, 15, 60 * 1000)) return tooMany(res);
  const r = submitFlag(req.team.progress, req.body?.flag);
  if (r.error) return res.status(409).json({ error: r.error, ...teamPayload(req.team) });
  if (r.event) store.addEvent(req.team, r.event);
  store.save();
  res.json({ ok: r.ok, message: r.message, ...teamPayload(req.team) });
});

app.post('/api/flag/skip', requireTeam, requireStarted, (req, res) => {
  const f = req.team.progress.flag;
  if (f.solved) return res.status(409).json({ error: 'Flag already captured.' });
  if (f.attempts < content.flag.attemptsBeforeSkip) return res.status(409).json({ error: 'Keep trying a little longer.' });
  if (!f.skipped) {
    f.skipped = true;
    store.addEvent(req.team, 'continued without the flag');
    store.save();
  }
  res.json(teamPayload(req.team));
});

app.post('/api/finish', requireTeam, requireStarted, (req, res) => {
  const p = req.team.progress;
  if (!p.flag.solved && !p.flag.skipped) return res.status(409).json({ error: 'Submit the flag first.' });
  if (!p.endTime) {
    p.endTime = Date.now();
    store.addEvent(req.team, `finished with ${computeScore(p).total} points`);
    store.save();
  }
  res.json({ debrief: debriefView(p), ...teamPayload(req.team) });
});

app.post('/api/reset', requireTeam, (req, res) => {
  if (!db().settings.allowTeamReset) return res.status(403).json({ error: 'Only the organisers can reset your progress during this challenge.' });
  store.resetTeam(req.team);
  store.addEvent(req.team, 'reset its own progress');
  store.save();
  res.json(teamPayload(req.team));
});

app.get('/api/debrief', requireTeam, (req, res) => {
  if (!req.team.progress.endTime) return res.status(409).json({ error: 'Finish the challenge first.' });
  res.json({ debrief: debriefView(req.team.progress) });
});

function leaderboard() {
  return Object.values(db().teams)
    .map((t) => {
      const p = t.progress;
      return {
        name: t.name,
        score: computeScore(p).total,
        solved: p.stages.filter((s) => s.solved).length,
        flag: p.flag.solved,
        finished: !!p.endTime,
        elapsedMs: p.startTime ? (p.endTime || Date.now()) - p.startTime : null
      };
    })
    .filter((r) => r.elapsedMs !== null)
    .sort((a, b) => b.score - a.score || b.solved - a.solved || a.elapsedMs - b.elapsedMs);
}

app.get('/api/leaderboard', (req, res) => {
  if (!db().settings.showLeaderboard) return res.status(403).json({ error: 'The leaderboard is hidden.' });
  res.json({ rows: leaderboard() });
});

/* ------------------------------------------------------------------ */
/* Admin API                                                          */
/* ------------------------------------------------------------------ */

function requireAdmin(req, res, next) {
  const admin = auth.adminForToken(bearer(req));
  if (!admin) return res.status(401).json({ error: 'Your admin session has expired. Sign in again.' });
  req.admin = admin;
  next();
}

const authLimited = (req, res) => {
  if (limited('admin:' + req.ip, 10, 5 * 60 * 1000)) {
    tooMany(res);
    return true;
  }
  return false;
};

app.get('/api/admin/status', (req, res) => res.json({ setupRequired: auth.setupRequired(), emailLocked: !!process.env.ADMIN_EMAIL }));

app.post('/api/admin/signup', async (req, res, next) => {
  try {
    if (authLimited(req, res)) return;
    const r = await auth.signUp(req.body?.email, req.body?.password);
    if (r.error) return res.status(r.status).json({ error: r.error });
    store.addEvent(null, `Admin account created for ${r.admin.email}`);
    store.save();
    console.log(`Admin account created for ${r.admin.email}. Admin sign-up is now closed.`);
    res.status(201).json(r.session);
  } catch (e) { next(e); }
});

app.post('/api/admin/login', async (req, res, next) => {
  try {
    if (authLimited(req, res)) return;
    const r = await auth.signIn(req.body?.email, req.body?.password);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r.session);
  } catch (e) { next(e); }
});

app.post('/api/admin/logout', requireAdmin, (req, res) => {
  auth.signOut(bearer(req));
  res.json({ ok: true });
});

app.post('/api/admin/password', requireAdmin, async (req, res, next) => {
  try {
    if (authLimited(req, res)) return;
    const r = await auth.changePassword(req.admin, req.body?.current, req.body?.next);
    if (r.error) return res.status(r.status).json({ error: r.error });
    store.addEvent(null, 'Admin password changed');
    store.save();
    res.json(r.session);
  } catch (e) { next(e); }
});

function adminTeamRow(t) {
  const p = t.progress;
  const now = Date.now();
  const limit = timeLimitMs(t);
  const elapsed = p.startTime ? (p.endTime || now) - p.startTime : 0;
  const wrong = p.stages.reduce((n, s) => n + s.attempts - (s.solved ? 1 : 0), 0);
  let status = 'registered';
  if (p.endTime) status = 'finished';
  else if (p.startTime && elapsed > limit) status = 'overtime';
  else if (p.startTime) status = 'playing';
  return {
    id: t.id,
    name: t.name,
    createdAt: t.createdAt,
    lastSeen: t.lastSeen,
    status,
    startTime: p.startTime,
    endTime: p.endTime,
    elapsedMs: elapsed,
    timeLimitMs: limit,
    extraMinutes: t.extraMinutes || 0,
    current: Math.min(p.current, STAGE_COUNT),
    solved: p.stages.map((s) => s.solved),
    hints: totalHints(p),
    wrongAnswers: wrong,
    flag: p.flag.solved ? 'captured' : p.flag.skipped ? 'skipped' : p.stages[STAGE_COUNT - 1].solved ? 'trying' : 'locked',
    flagAttempts: p.flag.attempts,
    reportCorrect: p.report.results ? Object.values(p.report.results).filter(Boolean).length : null,
    score: computeScore(p)
  };
}

app.get('/api/admin/overview', requireAdmin, (req, res) => {
  const teams = Object.values(db().teams).map(adminTeamRow).sort((a, b) => b.score.total - a.score.total || a.createdAt - b.createdAt);
  const started = teams.filter((t) => t.startTime);
  const finished = teams.filter((t) => t.endTime);
  res.json({
    serverTime: Date.now(),
    admin: { email: req.admin.email },
    settings: db().settings,
    stages: content.stages.map((s) => s.short),
    stats: {
      teams: teams.length,
      playing: teams.filter((t) => t.status === 'playing' || t.status === 'overtime').length,
      finished: finished.length,
      flags: teams.filter((t) => t.flag === 'captured').length,
      avgScore: started.length ? Math.round(started.reduce((n, t) => n + t.score.total, 0) / started.length) : 0,
      hints: teams.reduce((n, t) => n + t.hints, 0),
      stageSolves: content.stages.map((_, i) => teams.filter((t) => t.solved[i]).length)
    },
    teams,
    events: db().events.slice(0, 120)
  });
});

const SETTING_LABELS = {
  submissionsOpen: ['challenge resumed', 'challenge paused'],
  registrationOpen: ['registration opened', 'registration closed'],
  showLeaderboard: ['leaderboard shown to teams', 'leaderboard hidden'],
  allowTeamReset: ['team self-reset allowed', 'team self-reset disabled']
};

app.post('/api/admin/settings', requireAdmin, (req, res) => {
  const s = db().settings;
  const b = req.body || {};
  const changes = [];
  for (const k of ['registrationOpen', 'submissionsOpen', 'showLeaderboard', 'allowTeamReset']) {
    if (typeof b[k] === 'boolean' && b[k] !== s[k]) {
      s[k] = b[k];
      changes.push(SETTING_LABELS[k][b[k] ? 0 : 1]);
    }
  }
  if (typeof b.announcement === 'string') {
    const a = b.announcement.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim().slice(0, 400);
    if (a !== s.announcement) {
      s.announcement = a;
      changes.push(a ? 'announcement posted' : 'announcement cleared');
    }
  }
  if (b.timeLimitMinutes !== undefined) {
    const m = Math.round(Number(b.timeLimitMinutes));
    if (!(m >= 5 && m <= 600)) return res.status(400).json({ error: 'Time limit must be between 5 and 600 minutes.' });
    if (m !== s.timeLimitMinutes) {
      s.timeLimitMinutes = m;
      changes.push(`time limit → ${m} min`);
    }
  }
  if (changes.length) store.addEvent(null, 'Admin: ' + changes.join(', '));
  store.save();
  res.json({ settings: s });
});

function adminTeam(req, res) {
  const t = db().teams[req.params.id];
  if (!t) res.status(404).json({ error: 'Team not found.' });
  return t;
}

app.post('/api/admin/teams/:id/time', requireAdmin, (req, res) => {
  const t = adminTeam(req, res);
  if (!t) return;
  const m = Math.round(Number(req.body?.minutes));
  if (!(m >= -120 && m <= 240) || m === 0) return res.status(400).json({ error: 'Minutes must be between −120 and 240.' });
  t.extraMinutes = Math.max(-db().settings.timeLimitMinutes + 1, (t.extraMinutes || 0) + m);
  store.addEvent(t, `Admin: ${m > 0 ? '+' : ''}${m} min (now ${t.extraMinutes >= 0 ? '+' : ''}${t.extraMinutes})`);
  store.save();
  res.json({ team: adminTeamRow(t) });
});

app.post('/api/admin/teams/:id/reset', requireAdmin, (req, res) => {
  const t = adminTeam(req, res);
  if (!t) return;
  store.resetTeam(t);
  store.addEvent(t, 'Admin: progress reset');
  store.save();
  res.json({ team: adminTeamRow(t) });
});

app.post('/api/admin/teams/:id/rename', requireAdmin, (req, res) => {
  const t = adminTeam(req, res);
  if (!t) return;
  const name = cleanName(req.body?.name);
  if (!name) return res.status(400).json({ error: 'Enter a name.' });
  const other = store.findTeamByName(name);
  if (other && other.id !== t.id) return res.status(409).json({ error: 'Another team already uses that name.' });
  const old = t.name;
  t.name = name;
  store.addEvent(t, `Admin: renamed from “${old}”`);
  store.save();
  res.json({ team: adminTeamRow(t) });
});

app.delete('/api/admin/teams/:id', requireAdmin, (req, res) => {
  const t = adminTeam(req, res);
  if (!t) return;
  store.deleteTeam(t.id);
  store.addEvent(null, `Admin: deleted team “${t.name}”`);
  store.save();
  res.json({ ok: true });
});

const csvCell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop spreadsheet formula injection
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

app.get('/api/admin/export.csv', requireAdmin, (req, res) => {
  const header = ['Rank', 'Team', 'Score', 'Status', 'Stages solved', 'Flag', 'Hints', 'Wrong answers', 'Flag attempts',
    'Report fields correct', 'Started', 'Finished', 'Time taken (min)'];
  const rows = Object.values(db().teams).map(adminTeamRow).sort((a, b) => b.score.total - a.score.total || a.elapsedMs - b.elapsedMs);
  const lines = [header.join(',')].concat(
    rows.map((t, i) => [
      i + 1, t.name, t.score.total, t.status, t.solved.filter(Boolean).length, t.flag, t.hints, t.wrongAnswers, t.flagAttempts,
      t.reportCorrect ?? '', t.startTime ? new Date(t.startTime).toISOString() : '', t.endTime ? new Date(t.endTime).toISOString() : '',
      t.startTime ? (t.elapsedMs / 60000).toFixed(1) : ''
    ].map(csvCell).join(','))
  );
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="blackbox-scores.csv"');
  res.send(lines.join('\n') + '\n');
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

/* ------------------------------------------------------------------ */
/* The built React app                                                */
/* ------------------------------------------------------------------ */

if (fs.existsSync(path.join(DIST, 'index.html'))) {
  app.use(express.static(DIST, { index: false, maxAge: '1h' }));
  app.get('/{*any}', (req, res) => res.sendFile(path.join(DIST, 'index.html')));
} else {
  app.get('/', (req, res) => res.type('text').send('BLACK BOX API is running. Build the app with "npm run build", or use "npm run dev" during development.'));
}

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') return res.status(400).json({ error: 'Bad request.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

app.listen(PORT, HOST, () => {
  console.log(`BLACK BOX listening on http://${HOST}:${PORT}`);
  if (auth.setupRequired()) console.warn('No admin account yet: the first person to open /admin and sign up becomes the admin.');
});
