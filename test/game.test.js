import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalise, matchesText, flagMatches, newProgress, submitAnswer, useHint, submitFlag, computeScore, publicContent, teamView
} from '../server/game.js';

test('text answers tolerate case, spacing, possessives and e-mail addresses', () => {
  const accept = ['mina patel', 'mpatel'];
  for (const a of ['  MINA   patel ', "Mina Patel's account", 'mpatel@northstarhealth.example', 'the account mpatel']) {
    assert.equal(matchesText(a, accept), true, a);
  }
  assert.equal(matchesText('James Lee', accept), false);
  assert.equal(matchesText('', accept), false);
  assert.equal(normalise("Mina Patel’s Account"), 'mina patel');
});

test('flag ignores case and surrounding whitespace but not the text', () => {
  assert.equal(flagMatches('  blackbox{APPOINTMENTS_WERE_ALTERED}  '), true);
  assert.equal(flagMatches('BLACKBOX{appointments_altered}'), false);
  assert.equal(flagMatches('BLACKBOX{ appointments_were_altered }'), false);
});

test('stages unlock in order and a full run scores as specified', () => {
  const p = newProgress();
  assert.ok(submitAnswer(p, 1, 'mina').error, 'stage 2 is locked at first');
  assert.equal(submitAnswer(p, 0, 'James Lee').ok, false);
  assert.ok(useHint(p, 0).hint);
  assert.equal(submitAnswer(p, 0, 'Mina Patel').ok, true);
  assert.equal(submitAnswer(p, 1, "mina patel's account").ok, true);
  assert.equal(submitAnswer(p, 2, 'records').ok, false);
  assert.equal(submitAnswer(p, 2, 'appointments').ok, true);
  assert.equal(submitAnswer(p, 3, 'appointments').ok, true);
  const tooFew = submitAnswer(p, 4, ['disable']);
  assert.equal(tooFew.ok, false);
  assert.equal(p.stages[4].attempts, 0, 'an incomplete selection is not counted as an attempt');
  assert.equal(submitAnswer(p, 4, ['disable', 'preserve', 'delete']).ok, false);
  assert.equal(submitAnswer(p, 4, ['disable', 'preserve', 'restore']).ok, true);
  assert.ok(submitFlag(p, 'x').error, 'flag is locked until the report is filed');
  const r = submitAnswer(p, 5, { entry: 'phish', account: 'mpatel', affected: 'appointments', evidence: 'ehr', response: 'disable' });
  assert.equal(r.ok, true);
  assert.equal(r.perfect, false);
  assert.equal(submitFlag(p, 'BLACKBOX{nope}').ok, false);
  assert.equal(submitFlag(p, 'blackbox{appointments_were_altered}').ok, true);
  const score = computeScore(p);
  // 10+15+15+15+20 + 12 (4/5 report) + 10 flag − 2 (one hint)
  assert.equal(score.total, 95);
});

test('hint penalty is capped at 12 and score never goes below zero', () => {
  const p = newProgress();
  p.current = 5;
  for (let i = 0; i < 6; i++) { useHint(p, i); useHint(p, i); }
  const s = computeScore(p);
  assert.equal(s.hints, 12);
  assert.equal(s.penalty, 12);
  assert.equal(s.total, 0);
});

test('public content and team view never expose answers, hints or the flag', () => {
  const json = JSON.stringify(publicContent()) + JSON.stringify(teamView(newProgress()));
  for (const secret of ['appointments_were_altered', '"accept"', '"correct"', 'Check who received', 'Intended solution']) {
    assert.equal(json.includes(secret), false, secret);
  }
});
