import Icon from '../icons.jsx';
import { Rail, Feedback } from './screens.jsx';

/* ------------------------------------------------------------------ */
/* Evidence                                                           */
/* ------------------------------------------------------------------ */

function cellClass(text) {
  if (/^Failed/.test(text)) return 'cell-fail';
  if (/^Success$/.test(text)) return 'cell-ok';
  if (/^Unfamiliar/.test(text) || text === 'New' || text === 'Unknown') return 'cell-odd';
  return undefined;
}

const Lines = ({ text }) => text.split('\n').flatMap((l, i) => (i ? [<br key={i} />, l] : [l]));

function Email({ ev, linkOpen, onToggle }) {
  return (
    <section className="card card--email" aria-label={ev.label}>
      <h3 className="card__label">{ev.label}</h3>
      <dl className="email-head">
        <div><dt>From</dt><dd>{ev.from}</dd></div>
        <div><dt>Reply-To</dt><dd>{ev.replyTo}</dd></div>
        <div><dt>To</dt><dd>{ev.to}</dd></div>
        <div><dt>Date</dt><dd>{ev.date}</dd></div>
        <div><dt>Subject</dt><dd className="email-subject">{ev.subject}</dd></div>
      </dl>
      <div className="email-body">
        {ev.body.map((t, i) => <p key={i}><Lines text={t} /></p>)}
        <p>
          <button type="button" className="fake-link" aria-expanded={linkOpen} aria-controls="link-dest" onClick={onToggle}>{ev.link.text}</button>
        </p>
        <div id="link-dest" className="link-dest" hidden={!linkOpen}>
          <span className="link-dest__label">Link inspector · real destination</span>
          <code>{ev.link.href}</code>
        </div>
        <p className="email-tip">Select the link to inspect where it really goes. Nothing will open.</p>
        {ev.bodyAfter.map((t, i) => <p key={i}><Lines text={t} /></p>)}
      </div>
    </section>
  );
}

function Evidence({ ev, linkOpen, onToggleLink }) {
  if (ev.type === 'email') return <Email ev={ev} linkOpen={linkOpen} onToggle={onToggleLink} />;
  if (ev.type === 'note') {
    return <section className="card card--note"><h3 className="card__label">{ev.label}</h3><p>{ev.text}</p></section>;
  }
  if (ev.type === 'table') {
    return (
      <section className="card">
        <h3 className="card__label">{ev.label}</h3>
        <div className="table-wrap" tabIndex={0} role="region" aria-label={ev.label + ' (scrollable)'}>
          <table className={'data' + (ev.mono ? ' data--mono' : '')}>
            <thead><tr>{ev.columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
            <tbody>
              {ev.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={cellClass(c)}>{c}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      </section>
    );
  }
  if (ev.type === 'chat') {
    return (
      <section className="card card--chat">
        <h3 className="card__label">{ev.label}</h3>
        <ol className="chat">
          {ev.messages.map((m, i) => (
            <li key={i} className="chat__msg">
              <div className="chat__meta"><strong>{m.who}</strong><time>{m.time}</time></div>
              <p>{m.text}</p>
            </li>
          ))}
        </ol>
      </section>
    );
  }
  return null;
}

function SystemMap({ map, selected, disabled, onPick }) {
  return (
    <section className="card card--map">
      <h3 className="card__label">{map.label}</h3>
      <div className="sysmap">
        <div className="sysmap__hub"><span className="sysmap__name">{map.hub.name}</span><code>{map.hub.svc}</code></div>
        <div className="sysmap__bus" aria-hidden="true" />
        <div className="sysmap__nodes" role="group" aria-label="Systems. Select one to answer.">
          {map.nodes.map((n) => (
            <button
              key={n.id} type="button" disabled={disabled}
              className={'sysmap__node' + (selected === n.id ? ' is-selected' : '')}
              aria-pressed={selected === n.id} onClick={() => onPick(n.id)}
            >
              <span className="sysmap__name">{n.name}</span><code>{n.svc}</code>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function CaseNotes({ progress, count }) {
  return (
    <section className="card card--notes">
      <h3 className="card__label">Your case notes</h3>
      <ol className="case-notes">
        {progress.stages.slice(0, count - 1).map((st, i) => st.solved && (
          <li key={i}><span className="case-notes__n">Stage {i + 1}</span>{st.success.replace(/^Correct\.\s*/, '')}</li>
        ))}
      </ol>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Answer controls                                                    */
/* ------------------------------------------------------------------ */

function TaskControl({ stage, idx, st, draft, setDraft, prefill, busy, open, onAnswer }) {
  const t = stage.task;
  const solved = st.solved;
  const submitBtn = (label) => !solved && (
    <button type="submit" className="btn btn--primary btn--block" disabled={busy || !open}>{label}</button>
  );
  const submit = (value) => (e) => {
    e.preventDefault();
    onAnswer(idx, value);
  };

  if (t.type === 'text') {
    const value = solved ? st.answer : draft ?? '';
    return (
      <form onSubmit={submit(value)} noValidate>
        <label className="field-label" htmlFor={'ans-' + idx}>{t.label}</label>
        <input
          className="input" id={'ans-' + idx} type="text" autoComplete="off" placeholder={t.placeholder}
          value={value} disabled={solved} onChange={(e) => setDraft(e.target.value)}
        />
        {submitBtn('Check answer')}
      </form>
    );
  }
  if (t.type === 'map') {
    const sel = solved ? st.answer : draft;
    const node = stage.map.nodes.find((n) => n.id === sel);
    return (
      <form onSubmit={submit(sel)} noValidate>
        <p className="selection">Selected system: <strong>{node ? node.name : 'none yet'}</strong></p>
        {submitBtn('Submit selection')}
      </form>
    );
  }
  if (t.type === 'choice') {
    const cur = solved ? st.answer : draft;
    return (
      <form onSubmit={submit(cur)} noValidate>
        <fieldset className="options">
          <legend className="sr-only">{t.prompt}</legend>
          {t.options.map((o) => (
            <label key={o.id} className="option">
              <input type="radio" name={'ans-' + idx} value={o.id} checked={cur === o.id} disabled={solved} onChange={() => setDraft(o.id)} />
              <span>{o.label}</span>
            </label>
          ))}
        </fieldset>
        {submitBtn('Check answer')}
      </form>
    );
  }
  if (t.type === 'multi') {
    const picked = (solved ? st.answer : draft) || [];
    const explain = solved && st.explanations ? Object.fromEntries(st.explanations.map((x) => [x.id, x])) : null;
    const toggle = (id) => setDraft(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
    return (
      <form onSubmit={submit(picked)} noValidate>
        <fieldset className="options">
          <legend className="sr-only">{t.prompt}</legend>
          {t.options.map((o) => {
            const ex = explain && explain[o.id];
            return (
              <label key={o.id} className={'option' + (ex ? (ex.correct ? ' option--good' : ' option--bad') : '')}>
                <input type="checkbox" value={o.id} checked={picked.includes(o.id)} disabled={solved} onChange={() => toggle(o.id)} />
                <span>
                  {o.label}
                  {ex && <span className={'option__explain ' + (ex.correct ? 'is-good' : 'is-bad')}><Icon name={ex.correct ? 'check' : 'cross'} />{ex.explain}</span>}
                </span>
              </label>
            );
          })}
        </fieldset>
        <p className="counter" aria-live="polite">{picked.length} of {t.pick} selected</p>
        {submitBtn('Submit actions')}
      </form>
    );
  }
  if (t.type === 'report') {
    const values = solved ? st.answer : { ...prefill, ...(draft || {}) };
    return (
      <form onSubmit={submit(values)} noValidate className="report">
        {t.fields.map((f) => (
          <fieldset key={f.id} className="report__field options">
            <legend className="field-label">{f.label}</legend>
            {f.options.map((o) => (
              <label key={o.id} className="option option--compact">
                <input
                  type="radio" name={'rep-' + f.id} value={o.id} checked={values[f.id] === o.id} disabled={solved}
                  onChange={() => setDraft({ ...values, [f.id]: o.id })}
                />
                <span>{o.label}</span>
              </label>
            ))}
            {solved && st.results && (
              <span className={'report__mark ' + (st.results[f.id] ? 'is-good' : 'is-bad')}>
                <Icon name={st.results[f.id] ? 'check' : 'cross'} />
                {st.results[f.id] ? 'Matches the evidence' : 'Does not match the evidence'}
              </span>
            )}
          </fieldset>
        ))}
        {submitBtn('File report')}
      </form>
    );
  }
  return null;
}

function Hints({ content, stage, idx, st, progress, busy, open, onHint }) {
  const sc = content.scoring;
  const capped = progress.score.hints * sc.hintPenalty >= sc.maxHintPenalty;
  const more = st.hints.length < stage.hintCount && !st.solved;
  return (
    <section className="card card--hints" aria-label="Hints">
      <h3 className="card__label">Hints <span className="muted">({st.hints.length} of {stage.hintCount} used)</span></h3>
      {st.hints.length ? (
        <ol className="hints">
          {st.hints.map((h, i) => <li key={i}><span className="hint__n">Hint {i + 1}</span>{h}</li>)}
        </ol>
      ) : (
        <p className="muted">Stuck? Hints are optional.</p>
      )}
      {more && (
        <button type="button" className="btn btn--ghost btn--block" disabled={busy || !open} onClick={() => onHint(idx)}>
          Reveal hint {st.hints.length + 1} {capped ? '(no further deduction)' : `(−${sc.hintPenalty} points)`}
        </button>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Stage screen                                                       */
/* ------------------------------------------------------------------ */

export default function StageScreen({ content, data, busy, ui, patchUi, view, setView, toFlag, setDraft, onAnswer, onHint, onPick }) {
  const progress = data.progress;
  const count = content.stages.length;
  const idx = view;
  const stage = content.stages[idx];
  const st = { ...progress.stages[idx] };
  if (stage.task.type === 'report') st.results = progress.report.results;
  const open = data.settings.submissionsOpen;
  const t = stage.task;
  const taskState = st.solved ? 'is-correct' : st.feedback && st.feedback.type === 'bad' ? 'is-incorrect' : 'is-active';
  const draft = ui.drafts[idx];
  const flagDone = progress.flag.solved || progress.flag.skipped;

  let after = null;
  if (st.solved) {
    if (idx === count - 1) {
      after = <button type="button" className="btn btn--amber btn--block" onClick={toFlag}>{flagDone ? 'Go to the flag' : 'Continue to the final flag'}</button>;
    } else if (idx === progress.current - 1) {
      after = <button type="button" className="btn btn--amber btn--block" onClick={() => setView(idx + 1)}>Continue to Stage {idx + 2}</button>;
    } else {
      after = (
        <button
          type="button" className="btn btn--ghost btn--block"
          onClick={() => (progress.stages[count - 1].solved ? toFlag() : setView(progress.current))}
        >
          Return to current stage
        </button>
      );
    }
  }

  return (
    <section className="screen screen--stage">
      <Rail content={content} progress={progress} current={idx} onView={setView} onFlag={toFlag} />
      <header className="stage-head">
        <p className="eyebrow">Stage {idx + 1} of {count}{st.solved ? ' · Completed' : ''}</p>
        <h1 id="screen-title" tabIndex={-1}>{stage.title}</h1>
        <p className="lede">{stage.intro}</p>
      </header>
      <div className={'stage-grid' + (t.type === 'report' ? ' stage-grid--report' : '')}>
        <div className="stage-grid__evidence">
          {t.type === 'report' && <CaseNotes progress={progress} count={count} />}
          {stage.map && (
            <SystemMap
              map={stage.map} selected={st.solved ? st.answer : draft} disabled={st.solved}
              onPick={(id) => { onPick(); setDraft(idx, id); }}
            />
          )}
          {stage.evidence.map((ev, i) => (
            <Evidence key={i} ev={ev} linkOpen={!!ui.linkOpen} onToggleLink={() => patchUi((u) => ({ linkOpen: !u.linkOpen }))} />
          ))}
        </div>
        <div className="stage-grid__task">
          <section className={'card card--task ' + taskState} aria-labelledby="task-q">
            <div className="task__status">
              {st.solved ? <><Icon name="check" /> Solved</> : taskState === 'is-incorrect' ? <><Icon name="cross" /> Try again</> : 'Your task'}
            </div>
            <h2 className="task__q" id="task-q">{t.prompt}</h2>
            <TaskControl
              stage={stage} idx={idx} st={st} draft={draft} setDraft={(v) => setDraft(idx, v)}
              prefill={progress.prefill} busy={busy} open={open} onAnswer={onAnswer}
            />
            <Feedback fb={st.feedback} />
            {st.attempts > 0 && !st.solved && <p className="muted small">Attempts: {st.attempts}</p>}
            {after}
          </section>
          <Hints content={content} stage={stage} idx={idx} st={st} progress={progress} busy={busy} open={open} onHint={onHint} />
        </div>
      </div>
    </section>
  );
}
