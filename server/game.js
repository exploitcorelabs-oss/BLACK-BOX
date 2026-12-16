/*
 * Game rules: answer checking, scoring, and what each player may see.
 * Pure functions with no I/O, so they are easy to test.
 */
import content from './content.js';

export const STAGE_COUNT = content.stages.length;

const STOPWORDS = new Set(['the', 'a', 'an', 'account', 'acct', 'user', 'username', 'employee', 'staff', 'member',
  'ms', 'mrs', 'mr', 'miss', 'dr', 'of', 's', 'is', 'it', 'was', 'named', 'called']);

/** Lowercase, drop accents, e-mail domains, possessives, punctuation and filler words. */
export function normalise(input) {
  let s = String(input ?? '').toLowerCase().slice(0, 200);
  s = s.normalize('NFKD').replace(/[̀-ͯ]/g, '');
  s = s.replace(/@\S*/g, ' ');
  s = s.replace(/['’]s\b/g, ' ');
  s = s.replace(/[^a-z0-9]+/g, ' ');
  return s.trim().split(/\s+/).filter((w) => w && !STOPWORDS.has(w)).join(' ');
}

export function matchesText(input, accept) {
  const n = normalise(input);
  return !!n && accept.some((a) => normalise(a) === n);
}

export function flagMatches(input) {
  return String(input ?? '').trim().toLowerCase() === content.flag.answer.trim().toLowerCase();
}

export function newProgress() {
  return {
    startTime: null,
    endTime: null,
    current: 0,
    stages: content.stages.map(() => ({ solved: false, answer: null, attempts: 0, hints: 0, feedback: null })),
    report: { values: {}, results: null },
    flag: { solved: false, skipped: false, attempts: 0, feedback: null, solvedAt: null },
    banks: content.banks.branches.map(() => ({ solved: false, at: null, attempts: 0, hints: 0, feedback: null })),
    heistAt: null,
    teasers: content.teasers.items.map(() => ({ solved: false, at: null, attempts: 0, hints: 0, feedback: null }))
  };
}

// Older saved progress may predate the bank/teaser rounds.
export function ensureRounds(p) {
  if (!Array.isArray(p.banks)) p.banks = content.banks.branches.map(() => ({ solved: false, at: null, attempts: 0, hints: 0, feedback: null }));
  if (!Array.isArray(p.teasers)) p.teasers = content.teasers.items.map(() => ({ solved: false, at: null, attempts: 0, hints: 0, feedback: null }));
  if (p.heistAt === undefined) p.heistAt = null;
  return p;
}

const flagEq = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
const teaserNorm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

export function totalHints(p) {
  return p.stages.reduce((n, s) => n + s.hints, 0);
}

export function computeScore(p) {
  const sc = content.scoring;
  const parts = content.stages.map((stage, i) => {
    let pts = 0;
    if (stage.task.type === 'report') {
      const r = p.report.results;
      if (r) {
        const correct = Object.values(r).filter(Boolean).length;
        pts = Math.round((sc.stagePoints[i] * correct) / stage.task.fields.length);
      }
    } else if (p.stages[i].solved) {
      pts = sc.stagePoints[i];
    }
    return { label: `Stage ${i + 1} · ${stage.title}`, pts, max: sc.stagePoints[i] };
  });
  const flagPts = p.flag.solved ? sc.flagPoints : 0;
  parts.push({ label: 'Final flag', pts: flagPts, max: sc.flagPoints });
  const gross = parts.reduce((n, x) => n + x.pts, 0);
  const hints = totalHints(p);
  const penalty = Math.min(sc.maxHintPenalty, hints * sc.hintPenalty);
  return { parts, gross, hints, penalty, total: Math.max(0, gross - penalty) };
}

/**
 * Combined score across every round: investigation + bank heist + brain
 * teasers. This is the figure the unified leaderboard and admin dashboard use.
 * Each round's hints only deduct from that round, and no round goes below zero.
 */
export function overall(p) {
  ensureRounds(p);
  const sc = content.scoring;
  const inv = computeScore(p); // investigation, out of 100

  const bankMax = content.banks.branches.length;
  const bankCleared = p.banks.filter((b) => b.solved).length;
  const bankHints = p.banks.reduce((n, b) => n + b.hints, 0);
  const bankPoints = Math.max(0, bankCleared * sc.bankPoints - bankHints * sc.hintPenalty);

  const teaserMax = content.teasers.items.length;
  const teaserSolved = p.teasers.filter((t) => t.solved).length;
  const teaserHints = p.teasers.reduce((n, t) => n + t.hints, 0);
  const teaserPoints = Math.max(0, teaserSolved * sc.teaserPoints - teaserHints * sc.hintPenalty);

  return {
    rounds: {
      investigation: { points: inv.total, max: 100 },
      banks: { cleared: bankCleared, max: bankMax, points: bankPoints, maxPoints: bankMax * sc.bankPoints, hints: bankHints },
      teasers: { solved: teaserSolved, max: teaserMax, points: teaserPoints, maxPoints: teaserMax * sc.teaserPoints, hints: teaserHints }
    },
    hints: inv.hints + bankHints + teaserHints,
    total: inv.total + bankPoints + teaserPoints,
    maxTotal: 100 + bankMax * sc.bankPoints + teaserMax * sc.teaserPoints,
    heistDone: bankCleared === bankMax && bankMax > 0,
    heistAt: p.heistAt || null
  };
}

/* ------------------------------------------------------------------ */
/* Bank heist round                                                   */
/* ------------------------------------------------------------------ */

export function submitBank(p, flagString) {
  ensureRounds(p);
  const value = String(flagString ?? '').slice(0, 200);
  if (!value.trim()) return { ok: false, message: 'Paste a branch proof string first.', event: null };
  const idx = content.banks.branches.findIndex((b) => flagEq(b.flag, value));
  if (idx === -1) {
    // Count the attempt against the first unsolved branch for the admin view.
    const firstUnsolved = p.banks.findIndex((b) => !b.solved);
    if (firstUnsolved !== -1) p.banks[firstUnsolved].attempts++;
    return { ok: false, message: 'That proof string does not match any branch. Check you copied the whole thing.', event: 'wrong bank proof' };
  }
  const bank = p.banks[idx];
  const branch = content.banks.branches[idx];
  bank.attempts++;
  if (bank.solved) return { ok: true, already: true, branch: branch.name, message: `${branch.name} is already cleared.`, event: null };
  bank.solved = true;
  bank.at = Date.now();
  bank.feedback = { type: 'ok', text: `${branch.name} vault emptied.` };
  const cleared = p.banks.filter((b) => b.solved).length;
  let event = `cleared ${branch.name} (${cleared}/${content.banks.branches.length} banks)`;
  if (cleared === content.banks.branches.length && !p.heistAt) {
    p.heistAt = Date.now();
    event = `CLEARED ALL ${content.banks.branches.length} BANKS`;
  }
  return { ok: true, branch: branch.name, index: idx, message: bank.feedback.text, event, heistComplete: !!p.heistAt };
}

export function useBankHint(p, idx) {
  ensureRounds(p);
  const branch = content.banks.branches[idx];
  if (!branch) return { error: 'Unknown branch.' };
  const bank = p.banks[idx];
  if (bank.solved) return { error: 'This branch is already cleared.' };
  if (bank.hints >= branch.hints.length) return { error: 'No more hints for this branch.' };
  bank.hints++;
  return { hint: branch.hints[bank.hints - 1], event: `used bank hint ${bank.hints} on ${branch.name}` };
}

/* ------------------------------------------------------------------ */
/* Brain-teaser round                                                 */
/* ------------------------------------------------------------------ */

export function submitTeaser(p, idx, answer) {
  ensureRounds(p);
  const item = content.teasers.items[idx];
  if (!item) return { error: 'Unknown teaser.' };
  const t = p.teasers[idx];
  if (t.solved) return { ok: true, already: true, message: 'Already solved.', event: null };
  const value = String(answer ?? '').slice(0, 200);
  if (!value.trim()) { t.feedback = { type: 'bad', text: 'Type an answer first.' }; return { ok: false, message: t.feedback.text, event: null }; }
  t.attempts++;
  const ok = item.accept.some((a) => teaserNorm(a) === teaserNorm(value));
  if (ok) {
    t.solved = true;
    t.at = Date.now();
    t.feedback = { type: 'ok', text: 'Correct.' };
    return { ok: true, message: 'Correct.', event: `solved teaser “${item.title}”` };
  }
  t.feedback = { type: 'bad', text: 'Not right. Look again' + (t.hints < item.hints.length ? ', or take a hint.' : '.') };
  return { ok: false, message: t.feedback.text, event: `wrong teaser answer on “${item.title}”` };
}

export function useTeaserHint(p, idx) {
  ensureRounds(p);
  const item = content.teasers.items[idx];
  if (!item) return { error: 'Unknown teaser.' };
  const t = p.teasers[idx];
  if (t.solved) return { error: 'This teaser is already solved.' };
  if (t.hints >= item.hints.length) return { error: 'No more hints for this teaser.' };
  t.hints++;
  return { hint: item.hints[t.hints - 1], event: `used teaser hint ${t.hints} on “${item.title}”` };
}

/**
 * Check one answer. Mutates the progress record and returns
 * { ok, message, event } where event is a short line for the admin feed (or null).
 */
export function submitAnswer(p, idx, answer) {
  const stage = content.stages[idx];
  if (!stage) return { error: 'Unknown stage.' };
  const st = p.stages[idx];
  const t = stage.task;
  if (idx > p.current) return { error: 'This stage is still locked.' };
  if (st.solved) return { error: 'This stage is already solved.' };

  const fail = (message, countAttempt = true) => {
    if (countAttempt) st.attempts++;
    st.feedback = { type: 'bad', text: message };
    return { ok: false, message, event: countAttempt ? `wrong answer on stage ${idx + 1}` : null };
  };
  const pass = (value, message) => {
    st.attempts++;
    st.solved = true;
    st.answer = value;
    st.feedback = { type: 'ok', text: message };
    p.current = Math.max(p.current, idx + 1);
    return { ok: true, message, event: `solved stage ${idx + 1}` };
  };
  const notQuite = () => 'Not quite. Look at the evidence again' + (st.hints < stage.hints.length ? ', or reveal a hint.' : '.');

  if (t.type === 'text') {
    const value = String(answer ?? '').slice(0, 200);
    if (!value.trim()) return fail('Type an answer first.', false);
    return matchesText(value, t.accept) ? pass(value, stage.success) : fail(notQuite());
  }
  if (t.type === 'map' || t.type === 'choice') {
    const value = String(answer ?? '');
    const valid = t.type === 'map' ? stage.map.nodes.some((n) => n.id === value) : t.options.some((o) => o.id === value);
    if (!valid) return fail(t.type === 'map' ? 'Select a system on the map first.' : 'Choose an option first.', false);
    return value === t.correct ? pass(value, stage.success) : fail(notQuite());
  }
  if (t.type === 'multi') {
    const picked = Array.isArray(answer) ? [...new Set(answer.map(String))].filter((id) => t.options.some((o) => o.id === id)) : [];
    if (picked.length !== t.pick) return fail(`Select exactly ${t.pick} actions. You have selected ${picked.length}.`, false);
    const right = picked.filter((id) => t.options.find((o) => o.id === id).correct).length;
    if (right === t.pick) return pass(picked, stage.success);
    return fail(`${right} of your ${t.pick} choices are among the best immediate steps. Rethink the others: which actions help, and which make things worse?`);
  }
  if (t.type === 'report') {
    const values = {};
    const missing = [];
    for (const f of t.fields) {
      const v = answer && typeof answer === 'object' ? String(answer[f.id] ?? '') : '';
      values[f.id] = f.options.some((o) => o.id === v) ? v : '';
      if (!values[f.id]) missing.push(f.label);
    }
    p.report.values = values;
    if (missing.length) return fail(`Complete every field before filing. Missing: ${missing.join(', ')}.`, false);
    const results = {};
    let count = 0;
    for (const f of t.fields) {
      results[f.id] = f.correct.includes(values[f.id]);
      if (results[f.id]) count++;
    }
    p.report.results = results;
    st.attempts++;
    st.solved = true;
    st.answer = values;
    const message = `Report filed. ${count} of ${t.fields.length} findings match the evidence.`;
    st.feedback = { type: 'ok', text: message };
    p.current = STAGE_COUNT;
    return { ok: true, message, perfect: count === t.fields.length, event: `filed the report (${count}/${t.fields.length} correct)` };
  }
  return { error: 'Unknown task type.' };
}

export function useHint(p, idx) {
  const stage = content.stages[idx];
  if (!stage || idx > p.current) return { error: 'This stage is still locked.' };
  const st = p.stages[idx];
  if (st.solved) return { error: 'This stage is already solved.' };
  if (st.hints >= stage.hints.length) return { error: 'No more hints for this stage.' };
  st.hints++;
  return { hint: stage.hints[st.hints - 1], event: `used hint ${st.hints} on stage ${idx + 1}` };
}

export function submitFlag(p, value) {
  if (!p.stages[STAGE_COUNT - 1].solved) return { error: 'File the report first.' };
  if (p.flag.solved) return { error: 'Flag already captured.' };
  const v = String(value ?? '').slice(0, 200);
  if (!v.trim()) {
    p.flag.feedback = { type: 'bad', text: 'Enter a flag first.' };
    return { ok: false, message: p.flag.feedback.text, event: null };
  }
  p.flag.attempts++;
  if (flagMatches(v)) {
    p.flag.solved = true;
    p.flag.solvedAt = Date.now();
    p.flag.feedback = null;
    return { ok: true, message: 'Flag captured.', event: 'CAPTURED THE FLAG' };
  }
  const looksRight = /^\s*blackbox\{.*\}\s*$/i.test(v);
  p.flag.feedback = {
    type: 'bad',
    text: looksRight
      ? 'Incorrect flag. The format is right, but the words inside the braces are not.'
      : `Incorrect flag. Flags use the format ${content.flag.format}.`
  };
  return { ok: false, message: p.flag.feedback.text, event: `wrong flag attempt #${p.flag.attempts}` };
}

/* ------------------------------------------------------------------ */
/* What the browser is allowed to see                                 */
/* ------------------------------------------------------------------ */

/** Content with every answer, hint, explanation, success text, flag and debrief removed. */
export function publicContent() {
  return {
    title: content.title,
    subtitle: content.subtitle,
    scoring: content.scoring,
    briefing: content.briefing,
    mission: content.mission,
    flag: { format: content.flag.format, guidance: content.flag.guidance, attemptsBeforeSkip: content.flag.attemptsBeforeSkip },
    stages: content.stages.map((s) => {
      const t = s.task;
      const task = { type: t.type, prompt: t.prompt };
      if (t.type === 'text') Object.assign(task, { label: t.label, placeholder: t.placeholder });
      if (t.type === 'choice') task.options = t.options.map(({ id, label }) => ({ id, label }));
      if (t.type === 'multi') Object.assign(task, { pick: t.pick, options: t.options.map(({ id, label }) => ({ id, label })) });
      if (t.type === 'report') {
        task.fields = t.fields.map((f) => ({ id: f.id, label: f.label, options: f.options.map(({ id, label }) => ({ id, label })) }));
      }
      return { id: s.id, short: s.short, title: s.title, intro: s.intro, evidence: s.evidence, map: s.map, hintCount: s.hints.length, task };
    }),
    banks: {
      intro: content.banks.intro,
      safety: content.banks.safety,
      pointsPerBranch: content.banks.pointsPerBranch,
      branches: content.banks.branches.map((b) => ({ id: b.id, name: b.name, port: b.port, blurb: b.blurb, hintCount: b.hints.length }))
    },
    teasers: {
      intro: content.teasers.intro,
      pointsPer: content.teasers.pointsPer,
      items: content.teasers.items.map((t) => ({ id: t.id, title: t.title, prompt: t.prompt, data: t.data, hintCount: t.hints.length }))
    }
  };
}

/** The progress a team may see about itself: only hints it paid for and explanations for stages it solved. */
export function teamView(p) {
  const stages = content.stages.map((stage, i) => {
    const st = p.stages[i];
    const out = {
      solved: st.solved,
      answer: st.answer,
      attempts: st.attempts,
      hints: stage.hints.slice(0, st.hints),
      feedback: st.feedback,
      success: st.solved ? stage.success : null
    };
    if (st.solved && stage.task.type === 'multi') {
      out.explanations = stage.task.options.map(({ id, correct, explain }) => ({ id, correct, explain }));
    }
    return out;
  });
  // Pre-fill report fields that earlier, already-confirmed stages answered.
  const prefill = {};
  for (const f of content.stages[STAGE_COUNT - 1].task.fields) {
    if (f.prefillFrom !== undefined && p.stages[f.prefillFrom]?.solved) prefill[f.id] = f.correct[0];
  }
  ensureRounds(p);
  const banks = content.banks.branches.map((b, i) => {
    const st = p.banks[i];
    return { solved: st.solved, at: st.at, attempts: st.attempts, hints: b.hints.slice(0, st.hints), feedback: st.feedback };
  });
  const teasers = content.teasers.items.map((t, i) => {
    const st = p.teasers[i];
    return { solved: st.solved, at: st.at, attempts: st.attempts, hints: t.hints.slice(0, st.hints), feedback: st.feedback, explain: st.solved ? t.explain : null };
  });
  return {
    startTime: p.startTime,
    endTime: p.endTime,
    current: p.current,
    stages,
    prefill,
    report: p.report,
    flag: { solved: p.flag.solved, skipped: p.flag.skipped, attempts: p.flag.attempts, feedback: p.flag.feedback },
    banks,
    teasers,
    score: computeScore(p),
    overall: overall(p)
  };
}

/** Full solution, only served once a team has finished. */
export function debriefView(p) {
  const field = (f) => {
    const chosen = f.options.find((o) => o.id === p.report.values[f.id]);
    return {
      label: f.label,
      chosen: chosen ? chosen.label : null,
      match: !!(p.report.results && p.report.results[f.id]),
      intended: f.options.filter((o) => f.correct.includes(o.id)).map((o) => o.label)
    };
  };
  return { ...content.debrief, report: content.stages[STAGE_COUNT - 1].task.fields.map(field), flag: content.flag.answer };
}

export { content };
