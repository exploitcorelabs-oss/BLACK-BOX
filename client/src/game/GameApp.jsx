import { useCallback, useEffect, useRef, useState } from 'react';
import { api, loadJson, saveJson, clock } from '../api.js';
import S from '../sound.js';
import Icon from '../icons.jsx';
import Dialog from '../Dialog.jsx';
import { TeamScreen, BriefingScene, MissionScreen, FlagScreen, DebriefScreen } from './screens.jsx';
import StageScreen from './Stage.jsx';
import { RoundBar, BanksScreen, TeasersScreen } from './rounds.jsx';

const TOKEN_KEY = 'blackbox-token';
const UI_KEY = 'blackbox-ui';
const SOUND_KEY = 'blackbox-sound';
const WARNINGS = [30, 10, 1, 0];
const POLL_MS = 10000;

const freshUi = () => ({ screen: 'briefing', round: 'investigation', briefScene: 0, view: 0, drafts: {}, linkOpen: false, warned: {} });

// Speak the admin's welcome using the browser's built-in speech synthesis.
// No audio files to host. Silently does nothing where speech is unavailable.
function speakWelcome(text) {
  try {
    const synth = window.speechSynthesis;
    if (!synth || !window.SpeechSynthesisUtterance || !text) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.98;
    u.pitch = 0.9;
    synth.speak(u);
  } catch {
    /* speech is a nice-to-have */
  }
}

export default function GameApp() {
  const [content, setContent] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [token, setToken] = useState(() => loadJson(TOKEN_KEY, null));
  const [data, setData] = useState(null);
  const [ui, setUi] = useState(() => ({ ...freshUi(), ...loadJson(UI_KEY, {}) }));
  const [sound, setSound] = useState(() => loadJson(SOUND_KEY, true));
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [debrief, setDebrief] = useState(null);
  const [leaderboard, setLeaderboard] = useState(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [briefOpen, setBriefOpen] = useState(false);
  const [dialogScene, setDialogScene] = useState(0);
  const [live, setLive] = useState('');
  const [flash, setFlash] = useState(false);
  const lastKey = useRef(null);
  const lastAnnouncement = useRef(null);
  const primed = useRef(false);
  const lastWelcome = useRef(null);
  const welcomeInit = useRef(false);

  const announce = useCallback((msg) => {
    setLive('');
    window.setTimeout(() => setLive(msg), 30);
  }, []);

  const patchUi = useCallback((patch) => setUi((u) => ({ ...u, ...(typeof patch === 'function' ? patch(u) : patch) })), []);

  useEffect(() => saveJson(UI_KEY, ui), [ui]);
  useEffect(() => {
    saveJson(SOUND_KEY, sound);
    S.setEnabled(sound);
  }, [sound]);

  const signOut = useCallback((message) => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setData(null);
    setDebrief(null);
    setUi(freshUi());
    lastKey.current = null;
    if (message) setNotice(message);
  }, []);

  const apply = useCallback((payload) => {
    if (!payload || !payload.progress) return;
    setData(payload);
    setOffset(payload.serverTime - Date.now());
    const a = payload.settings.announcement || '';
    if (lastAnnouncement.current !== null && a && a !== lastAnnouncement.current) {
      S.play('alarm');
      announce('Announcement from the organisers: ' + a);
    }
    lastAnnouncement.current = a;
    // Spoken "welcome to the arena", triggered by the admin. Speak it once per
    // new broadcast; don't replay an old one when the page first loads.
    const w = payload.settings.welcome;
    const wid = w && w.id ? w.id : null;
    if (!welcomeInit.current) {
      welcomeInit.current = true;
      lastWelcome.current = wid; // remember what was already broadcast before we joined
    } else if (wid && wid !== lastWelcome.current) {
      lastWelcome.current = wid;
      speakWelcome(w.text);
      announce('Arena announcement: ' + w.text);
    }
    if (!payload.progress.startTime) setDebrief(null);
  }, [announce]);

  const handleError = useCallback((err) => {
    if (err.status === 401) return signOut(err.message);
    if (err.data && err.data.progress) apply(err.data);
    setNotice(err.message);
    announce(err.message);
  }, [apply, signOut, announce]);

  /* Load content, then this device's team (if any). */
  useEffect(() => {
    api('/content').then(setContent).catch((e) => setLoadError(e.message));
  }, []);

  useEffect(() => {
    if (!token) return undefined;
    let stop = false;
    const pull = () =>
      api('/state', { token })
        .then((p) => { if (!stop) apply(p); })
        .catch((e) => { if (!stop && e.status === 401) signOut(e.message); });
    pull();
    const id = window.setInterval(pull, POLL_MS);
    return () => { stop = true; window.clearInterval(id); };
  }, [token, apply, signOut]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  /* Work out which round and screen to show. */
  const p = data && data.progress;
  const stageCount = content ? content.stages.length : 6;
  const round = p && p.startTime ? (ui.round || 'investigation') : 'investigation';
  let screen = !token || !data ? 'team' : ui.screen;
  if (p) {
    if (!p.startTime && ['stage', 'flag', 'debrief'].includes(screen)) screen = 'mission';
    if (p.startTime && ['briefing', 'mission'].includes(screen)) screen = 'stage';
    if (screen === 'flag' && !p.stages[stageCount - 1].solved) screen = 'stage';
    if (screen === 'debrief' && !p.endTime) screen = p.stages[stageCount - 1].solved ? 'flag' : 'stage';
  }
  const view = p ? Math.min(ui.view, p.current, stageCount - 1) : 0;

  /* Timer and warnings. */
  const elapsed = p && p.startTime ? (p.endTime || now + offset) - p.startTime : 0;
  const left = data ? data.timeLimitMs - elapsed : 0;

  useEffect(() => {
    if (!p || !p.startTime || p.endTime) return;
    const due = WARNINGS.filter((m) => left <= m * 60000 && !ui.warned[m]);
    if (!due.length) { primed.current = true; return; }
    patchUi((u) => ({ warned: { ...u.warned, ...Object.fromEntries(due.map((m) => [m, true])) } }));
    if (primed.current) {
      const m = Math.min(...due);
      S.play('warn');
      announce(m === 0 ? 'Time is up. You can still finish the investigation.' : `${m} ${m === 1 ? 'minute' : 'minutes'} remaining.`);
    }
    primed.current = true;
  }, [left, p, ui.warned, patchUi, announce]);

  /* Faint "anomaly" sounds now and then during the investigation. */
  const screenRef = useRef(screen);
  screenRef.current = screen;
  useEffect(() => {
    let id;
    const next = () => {
      id = window.setTimeout(() => {
        if (screenRef.current === 'stage' && !document.hidden) S.play('anomaly');
        next();
      }, 70000 + Math.random() * 80000);
    };
    next();
    return () => window.clearTimeout(id);
  }, []);

  /* Debrief and leaderboard data. */
  useEffect(() => {
    if (screen !== 'debrief' || debrief || !token) return;
    api('/debrief', { token }).then((r) => setDebrief(r.debrief)).catch(handleError);
  }, [screen, debrief, token, handleError]);

  const showBoard = data && data.settings.showLeaderboard;
  useEffect(() => {
    if (screen !== 'debrief' || !showBoard) { setLeaderboard(null); return undefined; }
    const pull = () => api('/leaderboard').then((r) => setLeaderboard(r.rows)).catch(() => setLeaderboard(null));
    pull();
    const id = window.setInterval(pull, 15000);
    return () => window.clearInterval(id);
  }, [screen, showBoard]);

  /* Move focus to the new heading when the screen changes. */
  const screenKey = round + ':' + screen + ':' + (screen === 'stage' ? view : screen === 'briefing' ? ui.briefScene : '');
  useEffect(() => {
    if (lastKey.current !== null && lastKey.current !== screenKey) {
      const h = document.getElementById('screen-title');
      if (h) h.focus();
      window.scrollTo(0, 0);
    }
    lastKey.current = screenKey;
  }, [screenKey]);

  useEffect(() => {
    if (!notice) return undefined;
    const id = window.setTimeout(() => setNotice(null), 8000);
    return () => window.clearTimeout(id);
  }, [notice]);

  /* ------------------------------------------------------------ */
  /* Actions                                                      */
  /* ------------------------------------------------------------ */

  const run = async (fn) => {
    if (busy) return undefined;
    setBusy(true);
    S.unlock();
    try {
      return await fn();
    } catch (e) {
      handleError(e);
      return undefined;
    } finally {
      setBusy(false);
    }
  };

  const register = (name) => run(async () => {
    const r = await api('/teams', { method: 'POST', body: { name } });
    saveJson(TOKEN_KEY, r.token);
    setUi(freshUi());
    setToken(r.token);
    apply(r);
    setNotice(null);
    S.play('alarm');
  });

  const start = () => run(async () => {
    const r = await api('/start', { method: 'POST', token });
    apply(r);
    patchUi({ screen: 'stage', view: r.progress.current });
    S.play('unlock');
    announce(`Investigation started. ${Math.round(r.timeLimitMs / 60000)} minutes on the clock.`);
  });

  const answer = (idx, value) => run(async () => {
    const r = await api(`/stages/${idx}/answer`, { method: 'POST', token, body: { answer: value } });
    apply(r);
    if (r.ok) {
      S.play(r.perfect === false ? 'unlock' : 'correct');
      if (r.perfect === undefined) window.setTimeout(() => S.play('unlock'), 700);
    } else {
      S.play('wrong');
    }
    announce(r.message);
  });

  const hint = (idx) => run(async () => {
    const r = await api(`/stages/${idx}/hint`, { method: 'POST', token });
    apply(r);
    S.play('hint');
    announce('Hint: ' + r.hint);
  });

  const bankSubmit = (value) => run(async () => {
    const r = await api('/bank', { method: 'POST', token, body: { flag: value } });
    apply(r);
    if (r.ok && !r.already) {
      if (r.heistComplete) { S.play('flag'); setFlash(true); window.setTimeout(() => setFlash(false), 1600); }
      else S.play('correct');
    } else if (!r.ok) {
      S.play('wrong');
    }
    announce(r.message);
    return r;
  });

  const bankHint = (idx) => run(async () => {
    const r = await api(`/bank/${idx}/hint`, { method: 'POST', token });
    apply(r);
    S.play('hint');
    announce('Hint: ' + r.hint);
  });

  const teaserAnswer = (idx, value) => run(async () => {
    const r = await api(`/teasers/${idx}/answer`, { method: 'POST', token, body: { answer: value } });
    apply(r);
    S.play(r.ok ? 'correct' : 'wrong');
    announce(r.message);
    return r;
  });

  const teaserHint = (idx) => run(async () => {
    const r = await api(`/teasers/${idx}/hint`, { method: 'POST', token });
    apply(r);
    S.play('hint');
    announce('Hint: ' + r.hint);
  });

  const submitFlag = (value) => run(async () => {
    const r = await api('/flag', { method: 'POST', token, body: { flag: value } });
    apply(r);
    if (r.ok) {
      S.play('flag');
      setFlash(true);
      window.setTimeout(() => setFlash(false), 1600);
      announce('Flag captured. Correct flag.');
    } else {
      S.play('wrong');
      announce(r.message);
    }
    return r.ok;
  });

  const skipFlag = () => run(async () => apply(await api('/flag/skip', { method: 'POST', token })));

  const finish = () => run(async () => {
    const r = await api('/finish', { method: 'POST', token });
    setDebrief(r.debrief);
    apply(r);
    patchUi({ screen: 'debrief' });
  });

  const resetProgress = () => run(async () => {
    const r = await api('/reset', { method: 'POST', token });
    setDebrief(null);
    setUi(freshUi());
    lastKey.current = null;
    apply(r);
    setResetOpen(false);
  });

  const leaveDevice = () => {
    setResetOpen(false);
    signOut(null);
  };

  const setDraft = (idx, value) => patchUi((u) => ({ drafts: { ...u.drafts, [idx]: value } }));

  /* ------------------------------------------------------------ */
  /* Render                                                       */
  /* ------------------------------------------------------------ */

  if (loadError) {
    return (
      <main className="main"><section className="screen screen--center"><div className="panel panel--scene">
        <h1>Cannot load the game</h1><p>{loadError}</p>
        <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>Try again</button>
      </div></section></main>
    );
  }
  if (!content || (token && !data)) {
    return <main className="main"><p className="loading" role="status">Loading…</p></main>;
  }

  const settings = data ? data.settings : {};
  const showHeader = screen !== 'team' && !(screen === 'briefing' && !p.startTime);
  const inRounds = !!(p && p.startTime);
  const roundLabel = round === 'banks' ? 'Bank heist' : round === 'teasers' ? 'Teasers'
    : screen === 'stage' ? `Stage ${view + 1}/${stageCount}` : screen === 'flag' ? 'Flag' : screen === 'debrief' ? 'Results'
    : inRounds ? `Stage ${Math.min(p.current + 1, stageCount)}/${stageCount}` : '—';
  const timerCls = 'hud__item hud__item--timer' + (left < 0 && p && p.startTime ? ' is-over' : left <= 600000 && p && p.startTime && !p.endTime ? ' is-low' : '');
  const timerLabel = !p || !p.startTime ? 'Time limit' : left < 0 ? 'Overtime' : p.endTime ? 'Finished' : 'Time left';
  const timerText = !p || !p.startTime ? clock(data ? data.timeLimitMs : content.timeLimitMinutes * 60000) : (left < 0 ? '+' : '') + clock(left);

  const common = { content, data, busy, ui, patchUi };

  let body;
  if (round === 'banks') {
    body = <BanksScreen content={content} data={data} busy={busy} onSubmit={bankSubmit} onHint={bankHint} />;
  } else if (round === 'teasers') {
    body = <TeasersScreen content={content} data={data} busy={busy} onAnswer={teaserAnswer} onHint={teaserHint} />;
  } else if (screen === 'team') body = <TeamScreen content={content} busy={busy} onSubmit={register} />;
  else if (screen === 'briefing') {
    body = (
      <section className="screen screen--center"><div className="panel panel--scene">
        <BriefingScene
          content={content}
          idx={ui.briefScene}
          mode="screen"
          onBack={() => patchUi((u) => ({ briefScene: Math.max(0, u.briefScene - 1) }))}
          onNext={() => {
            S.play('click');
            if (ui.briefScene >= content.briefing.length - 1) patchUi({ screen: 'mission' });
            else patchUi((u) => ({ briefScene: u.briefScene + 1 }));
          }}
          onSkip={() => patchUi({ screen: 'mission' })}
        />
      </div></section>
    );
  } else if (screen === 'mission') {
    body = (
      <MissionScreen
        {...common}
        onStart={start}
        onReplay={() => { S.play('alarm'); patchUi({ screen: 'briefing', briefScene: 0 }); }}
      />
    );
  } else if (screen === 'stage') {
    body = (
      <StageScreen
        {...common}
        view={view}
        setView={(i) => patchUi({ view: i, screen: 'stage' })}
        toFlag={() => patchUi({ screen: 'flag' })}
        setDraft={setDraft}
        onAnswer={answer}
        onHint={hint}
        onPick={() => S.play('click')}
      />
    );
  } else if (screen === 'flag') {
    body = (
      <FlagScreen
        {...common}
        setView={(i) => patchUi({ view: i, screen: 'stage' })}
        onSubmit={submitFlag}
        onSkip={skipFlag}
        onFinish={finish}
      />
    );
  } else {
    body = (
      <DebriefScreen
        {...common}
        debrief={debrief}
        elapsed={elapsed}
        leaderboard={leaderboard}
        onPlayAgain={() => setResetOpen(true)}
      />
    );
  }

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      {showHeader && (
        <header className="topbar">
          <div className="topbar__brand">
            <span className="logo" aria-hidden="true" />
            <span className="topbar__title">BLACK BOX <span className="topbar__sub">Northstar Incident</span></span>
          </div>
          <dl className="hud">
            <div className="hud__item"><dt>Team</dt><dd>{data.team.name}</dd></div>
            <div className="hud__item"><dt>Round</dt><dd>{roundLabel}</dd></div>
            <div className={timerCls}><dt>{timerLabel}</dt><dd>{timerText}</dd></div>
            <div className="hud__item"><dt>Score</dt><dd>{p.overall.total}</dd></div>
          </dl>
          <div className="topbar__actions">
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => { setDialogScene(0); setBriefOpen(true); }}>Briefing</button>
            <button type="button" className="btn btn--ghost btn--sm" aria-pressed={sound} onClick={() => { const v = !sound; setSound(v); S.setEnabled(v); if (v) S.play('click'); }}>
              {sound ? 'Sound on' : 'Sound off'}
            </button>
            <button type="button" className="btn btn--ghost btn--sm btn--danger-text" onClick={() => setResetOpen(true)}>Reset</button>
          </div>
        </header>
      )}

      {inRounds && <RoundBar content={content} data={data} round={round} onRound={(r) => patchUi({ round: r })} />}

      {data && (settings.announcement || !settings.submissionsOpen) && (
        <div className="banners">
          {!settings.submissionsOpen && (
            <p className="banner banner--pause" role="status"><Icon name="pause" /> The organisers have paused the challenge. Answers can’t be submitted until they resume it.</p>
          )}
          {settings.announcement && (
            <p className="banner" role="status"><Icon name="megaphone" /><span><strong>Organisers: </strong>{settings.announcement}</span></p>
          )}
        </div>
      )}

      {notice && (
        <div className="toast" role="alert">
          <span>{notice}</span>
          <button type="button" className="toast__close" aria-label="Dismiss" onClick={() => setNotice(null)}>×</button>
        </div>
      )}

      <main id="main" className={'main' + (flash ? ' flag-flash' : '')} tabIndex={-1}>
        <div key={screenKey} className="enter">{body}</div>
      </main>

      <div className="sr-only" aria-live="polite">{live}</div>

      <Dialog open={resetOpen} onClose={() => setResetOpen(false)} labelledBy="dlg-reset-title">
        <h2 id="dlg-reset-title">{screen === 'debrief' ? 'Play again?' : 'Reset the game?'}</h2>
        {settings.allowTeamReset ? (
          <p>This erases team <strong>{data && data.team.name}</strong>’s answers, hints, score and timer on the server. It cannot be undone.</p>
        ) : (
          <p>The organisers keep your progress on the server, so only they can reset it. You can leave this team on this device and register a new team instead. Your current team stays on the scoreboard and you won’t be able to return to it.</p>
        )}
        <div className="modal__actions">
          <button type="button" className="btn btn--ghost" onClick={() => setResetOpen(false)} autoFocus>Keep playing</button>
          {settings.allowTeamReset
            ? <button type="button" className="btn btn--danger" onClick={resetProgress} disabled={busy}>Erase and restart</button>
            : <button type="button" className="btn btn--danger" onClick={leaveDevice}>Leave team and start over</button>}
        </div>
      </Dialog>

      <Dialog open={briefOpen} onClose={() => setBriefOpen(false)} labelledBy="dlg-briefing-title" wide>
        <BriefingScene
          content={content}
          idx={dialogScene}
          mode="dialog"
          onBack={() => setDialogScene((i) => Math.max(0, i - 1))}
          onNext={() => {
            if (dialogScene >= content.briefing.length - 1) setBriefOpen(false);
            else { S.play('click'); setDialogScene((i) => i + 1); }
          }}
          onClose={() => setBriefOpen(false)}
        />
      </Dialog>
    </>
  );
}
