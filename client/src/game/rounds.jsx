import { useState } from 'react';
import Icon from '../icons.jsx';
import { Feedback } from './screens.jsx';

/* Round switcher shown once the investigation has started. */
export function RoundBar({ content, data, round, onRound }) {
  const o = data.progress.overall;
  const flagDone = data.progress.flag.solved || data.progress.flag.skipped;
  const tabs = [
    { id: 'investigation', label: 'Investigation', note: `${o.rounds.investigation.points} / 100` },
    { id: 'banks', label: 'Bank heist', note: `${o.rounds.banks.cleared} / ${o.rounds.banks.max} vaults` },
    { id: 'teasers', label: 'Brain teasers', note: `${o.rounds.teasers.solved} / ${o.rounds.teasers.max}` }
  ];
  return (
    <nav className="roundbar" aria-label="Rounds">
      {tabs.map((t) => (
        <button key={t.id} type="button" className={'roundbar__tab' + (round === t.id ? ' is-active' : '')} aria-current={round === t.id ? 'page' : undefined} onClick={() => onRound(t.id)}>
          <span className="roundbar__label">{t.label}</span>
          <span className="roundbar__note">{t.note}</span>
        </button>
      ))}
      <div className="roundbar__total">
        <span className="roundbar__note">Total score</span>
        <span className="roundbar__score">{o.total}</span>
      </div>
      {flagDone && round === 'investigation' && null}
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/* Bank heist                                                         */
/* ------------------------------------------------------------------ */

function BranchCard({ branch, state, host, busy, open, onHint }) {
  const url = `http://${host}:${branch.port}/`;
  return (
    <section className={'card branch' + (state.solved ? ' branch--done' : '')}>
      <div className="branch__head">
        <h3>{branch.name}</h3>
        {state.solved ? <span className="badge badge--confirmed">Vault emptied</span> : <span className="badge badge--unknown">Open</span>}
      </div>
      <p className="muted small">{branch.blurb}</p>
      <p className="branch__url"><a href={url} target="_blank" rel="noreferrer">Open branch ↗</a> <span className="muted small">{host}:{branch.port}</span></p>
      {state.hints.length > 0 && (
        <ol className="hints">{state.hints.map((h, i) => <li key={i}><span className="hint__n">Hint {i + 1}</span>{h}</li>)}</ol>
      )}
      {!state.solved && state.hints.length < branch.hintCount && (
        <button type="button" className="btn btn--ghost btn--sm" disabled={busy || !open} onClick={onHint}>
          Reveal hint {state.hints.length + 1} (−2 points)
        </button>
      )}
    </section>
  );
}

export function BanksScreen({ content, data, busy, onSubmit, onHint }) {
  const banks = content.banks;
  const prog = data.progress.banks;
  const o = data.progress.overall;
  const host = window.location.hostname || 'localhost';
  const open = data.settings.submissionsOpen;
  const [value, setValue] = useState('');
  const [result, setResult] = useState(null);
  const cleared = o.rounds.banks.cleared;

  const submit = async (e) => {
    e.preventDefault();
    const r = await onSubmit(value);
    if (r) {
      setResult(r);
      if (r.ok && !r.already) setValue('');
    }
  };

  return (
    <section className="screen">
      <header className="stage-head">
        <p className="eyebrow">Bank heist · {cleared} of {banks.branches.length} vaults emptied · {banks.pointsPerBranch} pts each</p>
        <h1 id="screen-title" tabIndex={-1}>Empty the vaults</h1>
        <p className="lede">{banks.intro}</p>
        <p className="muted small">{banks.safety}</p>
      </header>

      {o.heistDone && (
        <div className="card heist-done"><h2>Heist complete</h2><p>Your team emptied all {banks.branches.length} vaults. If you were first, you win the heist.</p></div>
      )}

      <section className="card card--task card--flag is-active">
        <h2 className="task__q">Submit a branch proof</h2>
        <p className="muted small">When you empty a branch’s vault it shows a proof string that starts with <code>BLACKBOX-BANK&#123;…&#125;</code>. Paste it here.</p>
        <form onSubmit={submit} noValidate>
          <label className="field-label" htmlFor="bank-flag">Branch proof string</label>
          <input className="input input--mono" id="bank-flag" type="text" autoComplete="off" spellCheck={false} value={value} onChange={(e) => setValue(e.target.value)} />
          <button type="submit" className="btn btn--primary btn--block" disabled={busy || !open}>Submit proof</button>
        </form>
        {result && (
          <div className={'feedback feedback--' + (result.ok ? 'ok' : 'bad')} role="status">
            <Icon name={result.ok ? 'check' : 'cross'} /><p>{result.message}</p>
          </div>
        )}
      </section>

      <div className="branch-grid">
        {banks.branches.map((b, i) => (
          <BranchCard key={b.id} branch={b} state={prog[i]} host={host} busy={busy} open={open} onHint={() => onHint(i)} />
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Brain teasers                                                      */
/* ------------------------------------------------------------------ */

function TeaserCard({ item, state, busy, open, onSubmit, onHint }) {
  const [value, setValue] = useState('');
  const submit = (e) => { e.preventDefault(); onSubmit(value); };
  return (
    <section className={'card teaser' + (state.solved ? ' teaser--done' : '')}>
      <div className="branch__head">
        <h3>{item.title}</h3>
        {state.solved && <span className="badge badge--confirmed">Solved</span>}
      </div>
      <p>{item.prompt}</p>
      <pre className="teaser__data">{item.data}</pre>
      {state.solved ? (
        <div className="feedback feedback--ok" role="status"><Icon name="check" /><p>{state.explain}</p></div>
      ) : (
        <form onSubmit={submit} noValidate>
          <label className="field-label" htmlFor={'teaser-' + item.id}>Your answer</label>
          <input className="input" id={'teaser-' + item.id} type="text" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} />
          <button type="submit" className="btn btn--primary btn--block" disabled={busy || !open}>Submit answer</button>
          <Feedback fb={state.feedback} />
        </form>
      )}
      {state.hints.length > 0 && (
        <ol className="hints">{state.hints.map((h, i) => <li key={i}><span className="hint__n">Hint {i + 1}</span>{h}</li>)}</ol>
      )}
      {!state.solved && state.hints.length < item.hintCount && (
        <button type="button" className="btn btn--ghost btn--sm" disabled={busy || !open} onClick={onHint}>
          Reveal hint {state.hints.length + 1} (−2 points)
        </button>
      )}
    </section>
  );
}

export function TeasersScreen({ content, data, busy, onAnswer, onHint }) {
  const items = content.teasers.items;
  const prog = data.progress.teasers;
  const o = data.progress.overall;
  const open = data.settings.submissionsOpen;
  return (
    <section className="screen">
      <header className="stage-head">
        <p className="eyebrow">Brain teasers · {o.rounds.teasers.solved} of {items.length} solved · {content.teasers.pointsPer} pts each</p>
        <h1 id="screen-title" tabIndex={-1}>Brain teasers</h1>
        <p className="lede">{content.teasers.intro}</p>
      </header>
      <div className="teaser-grid">
        {items.map((item, i) => (
          <TeaserCard key={item.id} item={item} state={prog[i]} busy={busy} open={open} onSubmit={(v) => onAnswer(i, v)} onHint={() => onHint(i)} />
        ))}
      </div>
    </section>
  );
}
