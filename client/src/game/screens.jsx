import { useEffect, useRef, useState } from 'react';
import Icon from '../icons.jsx';
import { duration } from '../api.js';

/* ------------------------------------------------------------------ */
/* Team name                                                          */
/* ------------------------------------------------------------------ */

export function TeamScreen({ content, busy, onSubmit }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const submit = (e) => {
    e.preventDefault();
    const n = name.trim().replace(/\s+/g, ' ');
    if (!n) {
      setError('Enter a team name to begin.');
      e.currentTarget.elements.team.focus();
      return;
    }
    setError('');
    onSubmit(n);
  };
  return (
    <section className="screen screen--center">
      <div className="hero">
        <span className="logo logo--lg" aria-hidden="true" />
        <p className="eyebrow">Incident response training game</p>
        <h1 id="screen-title" tabIndex={-1} className="hero__title">BLACK BOX<span>The Northstar Incident</span></h1>
        <p className="lede">
          Some patient appointments at Northstar Health have been altered overnight. Your team has {content.timeLimitMinutes} minutes to find out how, and what to do about it.
        </p>
        {content.registrationOpen ? (
          <form className="panel form-team" onSubmit={submit} noValidate>
            <label htmlFor="team-name" className="field-label">Team name</label>
            <input
              id="team-name" name="team" className="input" type="text" maxLength={40} autoComplete="off"
              value={name} onChange={(e) => setName(e.target.value)} aria-invalid={error ? 'true' : undefined} aria-describedby="team-error"
            />
            <p className="field-error" id="team-error" role="alert">{error}</p>
            <button type="submit" className="btn btn--primary btn--block" disabled={busy}>Begin</button>
          </form>
        ) : (
          <div className="panel"><p className="notice">Registration is closed right now. Ask the organisers for help.</p></div>
        )}
        <p className="fineprint">A fictional scenario. No real systems, people or patient data are involved.</p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Briefing (used as a screen and inside the re-open dialog)          */
/* ------------------------------------------------------------------ */

export function BriefingScene({ content, idx, mode, onBack, onNext, onSkip, onClose }) {
  const scene = content.briefing[idx];
  const last = idx === content.briefing.length - 1;
  const headingId = mode === 'dialog' ? 'dlg-briefing-title' : 'screen-title';
  const h = useRef(null);
  useEffect(() => {
    if (mode === 'dialog' && h.current) h.current.focus();
  }, [idx, mode]);
  return (
    <article className={'scene scene--' + scene.id}>
      <ol className="dots" aria-label="Briefing progress">
        {content.briefing.map((s, i) => (
          <li key={s.id} className={'dots__dot' + (i === idx ? ' is-active' : i < idx ? ' is-done' : '')}>
            <span className="sr-only">{(i === idx ? 'Current scene: ' : 'Scene ') + s.title}</span>
          </li>
        ))}
      </ol>
      <div className="scene__icon"><Icon name={scene.icon} /></div>
      <p className="eyebrow">{scene.kicker}</p>
      <h1 id={headingId} ref={h} tabIndex={-1} className="scene__title">{scene.title}</h1>
      {scene.text.map((t, i) => <p key={i} className="scene__text">{t}</p>)}
      <div className="scene__actions">
        {idx > 0 ? <button type="button" className="btn btn--ghost" onClick={onBack}>Back</button> : <span />}
        <div className="scene__actions-right">
          {!last && mode === 'dialog' && <button type="button" className="btn btn--ghost" onClick={onClose}>Close</button>}
          {!last && mode === 'screen' && <button type="button" className="btn btn--ghost" onClick={onSkip}>Skip briefing</button>}
          <button type="button" className="btn btn--primary" onClick={onNext}>
            {last ? (mode === 'dialog' ? 'Close briefing' : 'To the mission') : 'Continue'}
          </button>
        </div>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Mission                                                            */
/* ------------------------------------------------------------------ */

export function MissionScreen({ content, data, busy, onStart, onReplay }) {
  const sc = content.scoring;
  const minutes = Math.round(data.timeLimitMs / 60000);
  return (
    <section className="screen screen--center">
      <div className="panel panel--mission">
        <p className="eyebrow">Mission brief · Team {data.team.name}</p>
        <h1 id="screen-title" tabIndex={-1}>Your mission</h1>
        <p className="lede">{content.mission.objective}</p>
        <ul className="facts">
          <li><strong>Time limit</strong><span>{minutes} minutes. The clock creates urgency, but you can still finish after it runs out.</span></li>
          <li><strong>Six stages</strong><span>Each unlocks after a correct answer. Then submit the final flag.</span></li>
          <li><strong>Scoring</strong><span>100 points. Each hint costs {sc.hintPenalty} points, up to {sc.maxHintPenalty} in total.</span></li>
        </ul>
        <p className="notice"><strong>Simulated evidence.</strong> {content.mission.reminder}</p>
        <div className="actions">
          <button type="button" className="btn btn--ghost" onClick={onReplay}>Replay briefing</button>
          <button type="button" className="btn btn--primary btn--lg" onClick={onStart} disabled={busy || !data.settings.submissionsOpen}>
            Start Investigation
          </button>
        </div>
        {!data.settings.submissionsOpen && <p className="muted small">Waiting for the organisers to open the challenge.</p>}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Progress rail                                                      */
/* ------------------------------------------------------------------ */

export function Rail({ content, progress, current, onView, onFlag }) {
  const n = content.stages.length;
  const flagOpen = progress.stages[n - 1].solved;
  return (
    <nav className="rail" aria-label="Investigation progress">
      <ol>
        {content.stages.map((stage, i) => {
          const st = progress.stages[i];
          const locked = i > progress.current;
          const cls = st.solved ? 'is-done' : i === progress.current ? 'is-active' : 'is-locked';
          const viewing = current === i;
          return (
            <li key={stage.id} className={`rail__item ${cls}${viewing ? ' is-viewing' : ''}`}>
              <button type="button" className="rail__btn" disabled={locked} aria-current={viewing ? 'step' : undefined} onClick={() => onView(i)}>
                <span className="rail__num">{st.solved ? <Icon name="check" /> : locked ? <Icon name="lock" /> : i + 1}</span>
                <span className="rail__label">{stage.short}</span>
                <span className="sr-only">{`Stage ${i + 1}, ${st.solved ? 'completed' : locked ? 'locked' : 'in progress'}`}</span>
              </button>
            </li>
          );
        })}
        <li className={`rail__item rail__item--flag ${progress.flag.solved ? 'is-done' : flagOpen ? 'is-active' : 'is-locked'}${current === 'flag' ? ' is-viewing' : ''}`}>
          <button type="button" className="rail__btn" disabled={!flagOpen} aria-current={current === 'flag' ? 'step' : undefined} onClick={onFlag}>
            <span className="rail__num"><Icon name={progress.flag.solved ? 'check' : flagOpen ? 'flag' : 'lock'} /></span>
            <span className="rail__label">Flag</span>
          </button>
        </li>
      </ol>
    </nav>
  );
}

export function Feedback({ fb }) {
  return (
    <div className={'feedback' + (fb ? ' feedback--' + fb.type : '')} role="status" aria-live="polite">
      {fb && <><Icon name={fb.type === 'ok' ? 'check' : 'cross'} /><p>{fb.text}</p></>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Flag                                                               */
/* ------------------------------------------------------------------ */

export function FlagScreen({ content, data, busy, setView, onSubmit, onSkip, onFinish }) {
  const f = data.progress.flag;
  const [value, setValue] = useState('');
  const input = useRef(null);
  const state = f.solved ? 'is-correct' : f.feedback && f.feedback.type === 'bad' ? 'is-incorrect' : 'is-active';
  const submit = async (e) => {
    e.preventDefault();
    const ok = await onSubmit(value);
    if (!ok && input.current) input.current.focus();
  };
  return (
    <section className="screen screen--stage">
      <Rail content={content} progress={data.progress} current="flag" onView={setView} onFlag={() => {}} />
      <header className="stage-head">
        <p className="eyebrow">Final step</p>
        <h1 id="screen-title" tabIndex={-1}>Capture the flag</h1>
        <p className="lede">Your report is filed. One last proof: state the confirmed impact as a flag.</p>
      </header>
      <div className="flag-wrap">
        <section className={'card card--task card--flag ' + state}>
          {f.solved ? (
            <>
              <div className="flag-win" role="status">
                <div className="flag-win__glyph" aria-hidden="true"><Icon name="flag" /></div>
                <h2>Flag captured</h2>
                <p>The black box is open. Your team has confirmed what happened at Northstar.</p>
              </div>
              <button type="button" className="btn btn--amber btn--block btn--lg" onClick={onFinish} disabled={busy}>View the debrief</button>
            </>
          ) : f.skipped ? (
            <>
              <p className="notice">You continued without the flag.</p>
              <button type="button" className="btn btn--amber btn--block" onClick={onFinish} disabled={busy}>View the debrief</button>
            </>
          ) : (
            <>
              <p>{content.flag.guidance}</p>
              <p className="flag-format">Format: <code>{content.flag.format}</code></p>
              <form onSubmit={submit} noValidate>
                <label className="field-label" htmlFor="flag-input">Submit final flag</label>
                <input
                  ref={input} className="input input--mono" id="flag-input" type="text" autoComplete="off" spellCheck={false} autoCapitalize="off"
                  value={value} onChange={(e) => setValue(e.target.value)}
                />
                <button type="submit" className="btn btn--primary btn--block" disabled={busy || !data.settings.submissionsOpen}>Submit flag</button>
              </form>
              <Feedback fb={f.feedback} />
              {f.attempts > 0 && <p className="muted small">Attempts: {f.attempts}</p>}
              {f.attempts >= content.flag.attemptsBeforeSkip && (
                <button type="button" className="btn btn--ghost btn--block" onClick={onSkip} disabled={busy}>Continue without the flag</button>
              )}
            </>
          )}
        </section>
        {!f.solved && !f.skipped && <p className="muted small center">Need to look again? Completed stages stay open in the progress bar above.</p>}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Debrief                                                            */
/* ------------------------------------------------------------------ */

const STATUS = { confirmed: 'Confirmed', likely: 'Likely', unknown: 'Unknown' };
const Badge = ({ s }) => <span className={'badge badge--' + s}>{STATUS[s]}</span>;

export function DebriefScreen({ content, data, debrief: d, elapsed, leaderboard, onPlayAgain }) {
  const score = data.progress.score;
  const sc = content.scoring;
  const o = data.progress.overall;
  return (
    <section className="screen screen--debrief">
      <header className="debrief-hero">
        <p className="eyebrow">Results · Combined score across every round</p>
        <h1 id="screen-title" tabIndex={-1}>Team {data.team.name}</h1>
        <div className="scoreline"><span className="scoreline__num">{o.total}</span><span className="scoreline__of">/ {o.maxTotal}</span></div>
        <dl className="stats">
          <div><dt>Investigation</dt><dd>{o.rounds.investigation.points} / 100</dd></div>
          <div><dt>Bank heist</dt><dd>{o.rounds.banks.cleared} / {o.rounds.banks.max} vaults{o.heistDone && <span className="badge badge--confirmed"> all cleared</span>}</dd></div>
          <div><dt>Brain teasers</dt><dd>{o.rounds.teasers.solved} / {o.rounds.teasers.max}</dd></div>
          <div><dt>Time taken</dt><dd>{duration(elapsed)} {elapsed > data.timeLimitMs && <Badge s="unknown" />}</dd></div>
        </dl>
      </header>

      <div className="debrief-grid">
        <section className="card">
          <h2 className="card__title">Score breakdown</h2>
          <table className="data">
            <thead><tr><th scope="col">Item</th><th scope="col" className="num">Points</th></tr></thead>
            <tbody>
              {score.parts.map((x) => <tr key={x.label}><td>{x.label}</td><td className="num">{x.pts} / {x.max}</td></tr>)}
              <tr><td>Hints ({score.hints} × −{sc.hintPenalty}, max −{sc.maxHintPenalty})</td><td className="num">−{score.penalty}</td></tr>
            </tbody>
            <tfoot>
              <tr><th scope="row">Investigation</th><td className="num">{score.total} / 100</td></tr>
              <tr><td>Bank heist ({o.rounds.banks.cleared}/{o.rounds.banks.max} vaults)</td><td className="num">{o.rounds.banks.points} / {o.rounds.banks.maxPoints}</td></tr>
              <tr><td>Brain teasers ({o.rounds.teasers.solved}/{o.rounds.teasers.max})</td><td className="num">{o.rounds.teasers.points} / {o.rounds.teasers.maxPoints}</td></tr>
              <tr><th scope="row">Combined total</th><td className="num"><strong>{o.total} / {o.maxTotal}</strong></td></tr>
            </tfoot>
          </table>
        </section>
        <section className="card">
          <h2 className="card__title">What happened</h2>
          {d ? <p>{d.summary}</p> : <p className="muted">Loading…</p>}
          {d && <p className="muted small">The flag was <code>{d.flag}</code>.</p>}
          {o.heistDone && <p className="muted small">Your team emptied all {o.rounds.banks.max} bank vaults.</p>}
        </section>
      </div>

      {leaderboard && leaderboard.length > 0 && (
        <section className="card">
          <h2 className="card__title">Leaderboard</h2>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Leaderboard (scrollable)">
            <table className="data">
              <thead><tr><th scope="col">#</th><th scope="col">Team</th><th scope="col" className="num">Score</th><th scope="col">Investigation</th><th scope="col">Banks</th><th scope="col">Teasers</th></tr></thead>
              <tbody>
                {leaderboard.map((r, i) => (
                  <tr key={r.name} className={r.name === data.team.name ? 'is-me' : undefined}>
                    <td>{i + 1}</td>
                    <td>{r.name}{r.heistDone && <span className="badge badge--likely"> heist</span>}</td>
                    <td className="num"><strong>{r.score}</strong></td>
                    <td>{r.flag ? 'flag ✓' : `${r.stages} / ${content.stages.length}`}</td>
                    <td>{r.banks} / {content.banks.branches.length}</td>
                    <td>{r.teasers} / {content.teasers.items.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {d && (
        <>
          <section className="card">
            <h2 className="card__title">Incident timeline</h2>
            <ol className="timeline">
              {d.timeline.map((e) => (
                <li key={e.time} className={'timeline__item timeline__item--' + e.status}>
                  <time>{e.time}</time><p>{e.text} <Badge s={e.status} /></p>
                </li>
              ))}
            </ol>
          </section>

          <section className="card">
            <h2 className="card__title">Evidence behind each conclusion</h2>
            <dl className="claims">{d.evidenceMap.map((e) => <div key={e.claim}><dt>{e.claim}</dt><dd>{e.support}</dd></div>)}</dl>
          </section>

          <div className="cku">
            {[['confirmed', d.confirmed], ['likely', d.likely], ['unknown', d.unknown]].map(([k, list]) => (
              <section key={k} className={'card cku__col cku__col--' + k}>
                <h2 className="card__title">{STATUS[k]}</h2>
                <ul>{list.map((x) => <li key={x}>{x}</li>)}</ul>
              </section>
            ))}
          </div>

          <section className="card">
            <h2 className="card__title">Why the response actions matter</h2>
            <dl className="claims">{d.actions.map((a) => <div key={a.action}><dt>{a.action}</dt><dd>{a.why}</dd></div>)}</dl>
            <h3 className="card__sub">Next steps for Northstar</h3>
            <ul>{d.nextSteps.map((x) => <li key={x}>{x}</li>)}</ul>
          </section>

          <section className="card">
            <h2 className="card__title">Your report vs. the intended answer</h2>
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Report comparison (scrollable)">
              <table className="data">
                <thead><tr><th scope="col">Field</th><th scope="col">Your answer</th><th scope="col">Result</th><th scope="col">Intended</th></tr></thead>
                <tbody>
                  {d.report.map((r) => (
                    <tr key={r.label}>
                      <th scope="row">{r.label}</th><td>{r.chosen || '—'}</td>
                      <td className={r.match ? 'cell-ok' : 'cell-fail'}>{r.match ? 'Match' : 'No match'}</td>
                      <td>{r.intended.join(' / ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <div className="actions actions--center">
        <button type="button" className="btn btn--primary btn--lg" onClick={onPlayAgain}>Play again</button>
      </div>
    </section>
  );
}
