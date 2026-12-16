import { useCallback, useEffect, useState } from 'react';
import { api, clock, duration } from '../api.js';
import Dialog from '../Dialog.jsx';
import Icon from '../icons.jsx';

const KEY = 'blackbox-admin';
const POLL_MS = 5000;

function loadToken() {
  try {
    const t = JSON.parse(sessionStorage.getItem(KEY));
    return t && t.expires > Date.now() ? t.token : null;
  } catch {
    return null;
  }
}

function Login({ onLogin }) {
  const [status, setStatus] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/admin/status').then(setStatus).catch((e) => setError(e.message));
  }, []);

  const setup = status && status.setupRequired;
  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (setup && password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const r = await api(setup ? '/admin/signup' : '/admin/login', { method: 'POST', body: { email, password } });
      sessionStorage.setItem(KEY, JSON.stringify(r));
      onLogin(r.token);
    } catch (err) {
      setError(err.message);
      if (err.status === 403 && setup) api('/admin/status').then(setStatus).catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="main">
      <section className="screen screen--center">
        <div className="hero">
          <span className="logo logo--lg" aria-hidden="true" />
          <p className="eyebrow">Organiser console</p>
          <h1 className="hero__title hero__title--sm">BLACK BOX<span>{setup ? 'Create the admin account' : 'Admin sign-in'}</span></h1>
          {!status && !error && <p className="loading" role="status">Loading…</p>}
          {(status || error) && (
            <form className="panel form-team" onSubmit={submit} noValidate>
              {setup && (
                <p className="notice small">
                  No admin exists yet. The account you create now becomes the only admin, and sign-up closes straight after.
                </p>
              )}
              <label className="field-label" htmlFor="admin-email">E-mail</label>
              <input id="admin-email" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
              <label className="field-label field-gap" htmlFor="admin-pass">Password</label>
              <input
                id="admin-pass" className="input" type="password" autoComplete={setup ? 'new-password' : 'current-password'}
                value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby={setup ? 'pass-help' : undefined}
              />
              {setup && <p className="muted small" id="pass-help">At least 10 characters.</p>}
              {setup && (
                <>
                  <label className="field-label field-gap" htmlFor="admin-pass2">Confirm password</label>
                  <input id="admin-pass2" className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                </>
              )}
              <p className="field-error" role="alert">{error}</p>
              <button type="submit" className="btn btn--primary btn--block" disabled={busy || !email || !password || (setup && !confirm)}>
                {setup ? 'Create admin account' : 'Sign in'}
              </button>
            </form>
          )}
          <p className="fineprint"><a href="/">Back to the game</a></p>
        </div>
      </section>
    </main>
  );
}

function PasswordDialog({ open, onClose, token, onChanged }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await api('/admin/password', { method: 'POST', token, body: { current, next } });
      onChanged(r);
      setCurrent('');
      setNext('');
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onClose={onClose} labelledBy="pw-title">
      <form onSubmit={submit}>
        <h2 id="pw-title">Change password</h2>
        <label className="field-label" htmlFor="pw-current">Current password</label>
        <input id="pw-current" className="input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} autoFocus />
        <label className="field-label field-gap" htmlFor="pw-next">New password (at least 10 characters)</label>
        <input id="pw-next" className="input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        <p className="field-error" role="alert">{error}</p>
        <div className="modal__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn--primary" disabled={busy || !current || next.length < 10}>Change password</button>
        </div>
      </form>
    </Dialog>
  );
}

const STATUS_LABEL = { registered: 'Registered', playing: 'Playing', overtime: 'Overtime', finished: 'Finished' };
const ago = (ms) => (ms < 60000 ? `${Math.max(0, Math.round(ms / 1000))} s ago` : ms < 3600000 ? `${Math.round(ms / 60000)} min ago` : `${Math.round(ms / 3600000)} h ago`);
const timeOf = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function Toggle({ label, help, checked, onChange, disabled }) {
  return (
    <label className="toggle">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled} />
      <span className="toggle__track" aria-hidden="true"><span className="toggle__thumb" /></span>
      <span className="toggle__text"><strong>{label}</strong>{help && <span className="muted small">{help}</span>}</span>
    </label>
  );
}

function TeamRow({ t, rank, stages, now, onAction, busy }) {
  const [confirm, setConfirm] = useState(null);
  const remaining = t.startTime && !t.endTime ? t.timeLimitMs - (t.elapsedMs + now) : null;
  return (
    <tr>
      <td className="num">{rank}</td>
      <th scope="row" className="team-cell">
        {t.name}
        <span className="muted small">Seen {ago(Date.now() - t.lastSeen)}</span>
      </th>
      <td><span className={'status status--' + t.status}>{STATUS_LABEL[t.status]}</span></td>
      <td>
        <ol className="pips" aria-label={`${t.solved.filter(Boolean).length} of ${stages.length} stages solved, flag ${t.flag}`}>
          {t.solved.map((s, i) => (
            <li key={i} className={'pip' + (s ? ' is-done' : i === t.current ? ' is-active' : '')} title={`Stage ${i + 1}: ${stages[i]}`} />
          ))}
          <li className={'pip pip--flag is-' + t.flag} title={`Flag: ${t.flag}`}><Icon name="flag" /></li>
        </ol>
      </td>
      <td>
        <div className="roundcols" aria-label={`${t.banks.filter(Boolean).length} of ${t.banks.length} banks cleared`}>
          {t.banks.map((s, i) => <span key={i} className={'rpip rpip--bank' + (s ? ' on' : '')} title={`Bank ${i + 1}`} />)}
        </div>
        {t.heistDone && <span className="heist-flag small" title="Cleared every bank">heist ✓</span>}
      </td>
      <td>
        <div className="roundcols" aria-label={`${t.teasers.filter(Boolean).length} of ${t.teasers.length} teasers solved`}>
          {t.teasers.map((s, i) => <span key={i} className={'rpip' + (s ? ' on' : '')} title={`Teaser ${i + 1}`} />)}
        </div>
      </td>
      <td className="num"><strong>{t.score}</strong></td>
      <td className="num">{t.hints}</td>
      <td className="num">{t.wrongAnswers + t.flagAttempts - (t.flag === 'captured' ? 1 : 0)}</td>
      <td className="mono">
        {t.startTime ? duration(t.elapsedMs + (t.endTime ? 0 : now)).replace(/ s$/, 's') : '—'}
        {remaining !== null && (
          <span className={'small ' + (remaining < 0 ? 'text-bad' : remaining < 600000 ? 'text-amber' : 'muted')}>
            {remaining < 0 ? ` +${clock(remaining)} over` : ` ${clock(remaining)} left`}
          </span>
        )}
        {t.extraMinutes !== 0 && <span className="muted small"> ({t.extraMinutes > 0 ? '+' : ''}{t.extraMinutes} min)</span>}
      </td>
      <td>
        {confirm ? (
          <div className="row-actions">
            <span className="small">{confirm === 'reset' ? 'Reset progress?' : 'Delete team?'}</span>
            <button type="button" className="btn btn--danger btn--xs" disabled={busy} onClick={() => { onAction(confirm, t); setConfirm(null); }}>Yes</button>
            <button type="button" className="btn btn--ghost btn--xs" onClick={() => setConfirm(null)}>No</button>
          </div>
        ) : (
          <div className="row-actions">
            <button type="button" className="btn btn--ghost btn--xs" disabled={busy} onClick={() => onAction('time', t, 5)} aria-label={`Give ${t.name} 5 more minutes`}>+5 min</button>
            <button type="button" className="btn btn--ghost btn--xs" disabled={busy} onClick={() => onAction('time', t, 15)} aria-label={`Give ${t.name} 15 more minutes`}>+15</button>
            <button type="button" className="btn btn--ghost btn--xs" disabled={busy} onClick={() => onAction('rename', t)}>Rename</button>
            <button type="button" className="btn btn--ghost btn--xs" disabled={busy} onClick={() => setConfirm('reset')}>Reset</button>
            <button type="button" className="btn btn--ghost btn--xs btn--danger-text" disabled={busy} onClick={() => setConfirm('delete')}>Delete</button>
          </div>
        )}
      </td>
    </tr>
  );
}

export default function AdminApp() {
  const [token, setToken] = useState(loadToken);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [welcome, setWelcome] = useState('');
  const [welcomeSet, setWelcomeSet] = useState(false);
  const [limit, setLimit] = useState('');
  const [rename, setRename] = useState(null);
  const [tick, setTick] = useState(0);
  const [fetchedAt, setFetchedAt] = useState(Date.now());

  const [pwOpen, setPwOpen] = useState(false);

  const signOut = useCallback((callServer) => {
    if (callServer === true) api('/admin/logout', { method: 'POST', token }).catch(() => {});
    sessionStorage.removeItem(KEY);
    setToken(null);
    setData(null);
  }, [token]);

  const refresh = useCallback(async () => {
    try {
      const d = await api('/admin/overview', { token });
      setData(d);
      setFetchedAt(Date.now());
      setError('');
      return d;
    } catch (e) {
      if (e.status === 401) signOut();
      else setError(e.message);
      return null;
    }
  }, [token, signOut]);

  useEffect(() => {
    if (!token) return undefined;
    refresh().then((d) => {
      if (d) {
        setAnnouncement(d.settings.announcement);
        setLimit(String(d.settings.timeLimitMinutes));
      }
    });
    api('/content').then((c) => setWelcome(c.arena.welcomeDefault)).catch(() => {});
    const id = window.setInterval(refresh, POLL_MS);
    return () => window.clearInterval(id);
  }, [token, refresh]);

  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const call = async (path, opts) => {
    setBusy(true);
    try {
      const r = await api(path, { token, ...opts });
      await refresh();
      return r;
    } catch (e) {
      if (e.status === 401) signOut();
      setError(e.message);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const setSetting = (patch) => call('/admin/settings', { method: 'POST', body: patch });

  const playWelcome = async () => {
    const r = await call('/admin/welcome', { method: 'POST', body: { text: welcome } });
    if (r) { setWelcomeSet(true); window.setTimeout(() => setWelcomeSet(false), 4000); }
  };

  const onAction = (kind, t, arg) => {
    if (kind === 'time') call(`/admin/teams/${t.id}/time`, { method: 'POST', body: { minutes: arg } });
    if (kind === 'reset') call(`/admin/teams/${t.id}/reset`, { method: 'POST' });
    if (kind === 'delete') call(`/admin/teams/${t.id}`, { method: 'DELETE' });
    if (kind === 'rename') setRename({ id: t.id, name: t.name });
  };

  const exportCsv = async () => {
    try {
      const res = await fetch('/api/admin/export.csv', { headers: { Authorization: 'Bearer ' + token } });
      if (!res.ok) throw new Error('Export failed (' + res.status + ').');
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = `blackbox-scores-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e.message);
    }
  };

  if (!token) return <Login onLogin={setToken} />;
  if (!data) return <main className="main"><p className="loading" role="status">{error || 'Loading…'}</p></main>;

  const s = data.settings;
  const st = data.stats;
  const now = Date.now() - fetchedAt; // time since the snapshot, so clocks keep running between polls
  void tick;

  return (
    <>
      <header className="topbar">
        <div className="topbar__brand">
          <span className="logo" aria-hidden="true" />
          <span className="topbar__title">BLACK BOX <span className="topbar__sub">Admin panel</span></span>
        </div>
        <p className="live-dot" role="status">
          <span className={'dot' + (error ? ' dot--bad' : '')} aria-hidden="true" />
          {error ? 'Connection problem' : `Live · updated ${ago(Date.now() - fetchedAt)} · ${data.admin.email}`}
        </p>
        <div className="topbar__actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={exportCsv}>Export CSV</button>
          <a className="btn btn--ghost btn--sm" href="/" target="_blank" rel="noreferrer">Open game</a>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPwOpen(true)} title={data.admin.email}>Password</button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => signOut(true)}>Sign out</button>
        </div>
      </header>

      <main id="main" className="main main--admin">
        {error && <p className="toast toast--inline" role="alert">{error}</p>}

        <section className="tiles" aria-label="Challenge summary">
          {[
            ['Teams', st.teams], ['Playing now', st.playing], ['Finished', st.finished],
            ['Flags captured', st.flags], ['Full heists', st.heistWinners.length], ['Avg score', st.avgScore]
          ].map(([label, v]) => (
            <div key={label} className="tile"><span className="tile__v">{v}</span><span className="tile__l">{label}</span></div>
          ))}
        </section>

        {st.heistWinners.length > 0 && (
          <section className="card heist-banner">
            <h2 className="card__title">Bank heist — teams that cleared all {data.rounds.banks.length} vaults</h2>
            <ol className="heist-list">
              {st.heistWinners.map((w, i) => (
                <li key={w.name}><span className="heist-rank">{i === 0 ? '🏆 Winner' : `#${i + 1}`}</span> <strong>{w.name}</strong> <span className="muted small">at {timeOf(w.at)}</span></li>
              ))}
            </ol>
          </section>
        )}

        <div className="admin-grid">
          <section className="card">
            <h2 className="card__title">Challenge controls</h2>
            <div className="controls">
              <Toggle
                label={s.submissionsOpen ? 'Challenge running' : 'Challenge paused'}
                help="When paused, teams can read evidence but cannot start, answer, use hints or submit flags."
                checked={s.submissionsOpen} disabled={busy} onChange={(v) => setSetting({ submissionsOpen: v })}
              />
              <Toggle label="Registration open" help="Allow new teams to sign up." checked={s.registrationOpen} disabled={busy} onChange={(v) => setSetting({ registrationOpen: v })} />
              <Toggle label="Show leaderboard to teams" help="Finished teams see the live leaderboard on their debrief." checked={s.showLeaderboard} disabled={busy} onChange={(v) => setSetting({ showLeaderboard: v })} />
              <Toggle label="Teams can reset themselves" help="Off for competitions. On for practice sessions." checked={s.allowTeamReset} disabled={busy} onChange={(v) => setSetting({ allowTeamReset: v })} />
            </div>
            <form className="inline-form" onSubmit={(e) => { e.preventDefault(); setSetting({ timeLimitMinutes: Number(limit) }); }}>
              <label className="field-label" htmlFor="limit">Time limit for every team (minutes)</label>
              <div className="inline-form__row">
                <input id="limit" className="input" type="number" min="5" max="600" value={limit} onChange={(e) => setLimit(e.target.value)} />
                <button type="submit" className="btn btn--primary" disabled={busy || Number(limit) === s.timeLimitMinutes}>Save</button>
              </div>
            </form>
          </section>

          <section className="card">
            <h2 className="card__title">Announcement</h2>
            <form onSubmit={(e) => { e.preventDefault(); setSetting({ announcement }); }}>
              <label className="field-label" htmlFor="announce">Message shown at the top of every team’s screen</label>
              <textarea id="announce" className="input textarea" maxLength={400} rows={3} value={announcement} onChange={(e) => setAnnouncement(e.target.value)} placeholder="e.g. 15 minutes left. Remember to file your report." />
              <div className="inline-form__row">
                <button type="submit" className="btn btn--primary" disabled={busy || announcement.trim() === s.announcement}>Post announcement</button>
                <button type="button" className="btn btn--ghost" disabled={busy || !s.announcement} onClick={() => { setAnnouncement(''); setSetting({ announcement: '' }); }}>Clear</button>
              </div>
              {s.announcement && <p className="muted small">Live now: “{s.announcement}”</p>}
            </form>
            <h3 className="card__sub">Spoken welcome</h3>
            <p className="muted small">Pushes a spoken message to every team’s screen (their browser reads it aloud). Use it to kick off the arena.</p>
            <textarea className="input textarea" maxLength={400} rows={2} value={welcome} onChange={(e) => setWelcome(e.target.value)} aria-label="Welcome message" />
            <div className="inline-form__row">
              <button type="button" className="btn btn--amber" disabled={busy || !welcome.trim()} onClick={playWelcome}>▶ Play welcome to all teams</button>
              {welcomeSet && <span className="muted small">Sent. Teams hear it within a few seconds.</span>}
            </div>
          </section>
        </div>

        <section className="card">
          <h2 className="card__title">Solves by challenge</h2>
          <h3 className="card__sub">Investigation stages</h3>
          <table className="data data--compact">
            <thead><tr>{data.stages.map((n, i) => <th key={i} scope="col">{i + 1}. {n}</th>)}<th scope="col">Flag</th></tr></thead>
            <tbody><tr>{st.stageSolves.map((n, i) => <td key={i} className="num">{n}</td>)}<td className="num">{st.flags}</td></tr></tbody>
          </table>
          <h3 className="card__sub">Bank branches</h3>
          <table className="data data--compact">
            <thead><tr>{data.rounds.banks.map((b, i) => <th key={i} scope="col">{b.name}</th>)}</tr></thead>
            <tbody><tr>{st.bankSolves.map((n, i) => <td key={i} className="num">{n}</td>)}</tr></tbody>
          </table>
          <h3 className="card__sub">Brain teasers</h3>
          <table className="data data--compact">
            <thead><tr>{data.rounds.teasers.map((n, i) => <th key={i} scope="col">{n}</th>)}</tr></thead>
            <tbody><tr>{st.teaserSolves.map((n, i) => <td key={i} className="num">{n}</td>)}</tr></tbody>
          </table>
        </section>

        <section className="card">
          <h2 className="card__title">Teams <span className="muted">({data.teams.length})</span></h2>
          {data.teams.length === 0 ? (
            <p className="muted">No teams yet. Share the game link and teams will appear here as they register.</p>
          ) : (
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Teams (scrollable)">
              <table className="data admin-teams">
                <thead>
                  <tr>
                    <th scope="col" className="num">#</th><th scope="col">Team</th><th scope="col">Status</th><th scope="col">Investigation</th>
                    <th scope="col">Banks</th><th scope="col">Teasers</th>
                    <th scope="col" className="num">Score</th><th scope="col" className="num">Hints</th><th scope="col" className="num">Wrong</th>
                    <th scope="col">Time</th><th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.teams.map((t, i) => (
                    <TeamRow key={t.id} t={t} rank={i + 1} stages={data.stages} now={now} busy={busy} onAction={onAction} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <h2 className="card__title">Activity</h2>
          {data.events.length === 0 ? <p className="muted">Nothing yet.</p> : (
            <ol className="feed">
              {data.events.map((e, i) => (
                <li key={e.t + ':' + i} className={'feed__item' + (/FLAG/.test(e.text) ? ' is-flag' : e.team ? '' : ' is-admin')}>
                  <time>{timeOf(e.t)}</time>
                  <span>{e.team && <strong>{e.team} </strong>}{e.text}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </main>

      <PasswordDialog
        open={pwOpen} onClose={() => setPwOpen(false)} token={token}
        onChanged={(r) => { sessionStorage.setItem(KEY, JSON.stringify(r)); setToken(r.token); }}
      />

      <Dialog open={!!rename} onClose={() => setRename(null)} labelledBy="rename-title">
        {rename && (
          <form onSubmit={async (e) => { e.preventDefault(); const r = await call(`/admin/teams/${rename.id}/rename`, { method: 'POST', body: { name: rename.name } }); if (r) setRename(null); }}>
            <h2 id="rename-title">Rename team</h2>
            <label className="field-label" htmlFor="rename-input">Team name</label>
            <input id="rename-input" className="input" maxLength={40} value={rename.name} onChange={(e) => setRename({ ...rename, name: e.target.value })} autoFocus />
            <div className="modal__actions">
              <button type="button" className="btn btn--ghost" onClick={() => setRename(null)}>Cancel</button>
              <button type="submit" className="btn btn--primary" disabled={busy || !rename.name.trim()}>Save</button>
            </div>
          </form>
        )}
      </Dialog>
    </>
  );
}
