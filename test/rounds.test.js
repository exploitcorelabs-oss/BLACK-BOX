import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newProgress, overall, submitBank, useBankHint, submitTeaser, useTeaserHint, publicContent, teamView, content
} from '../server/game.js';

const bankFlags = content.banks.branches.map((b) => b.flag);

test('bank flags clear branches; the fifth sets the heist time; combined score adds up', () => {
  const p = newProgress();
  assert.equal(submitBank(p, 'BLACKBOX-BANK{nope}').ok, false);
  assert.equal(submitBank(p, '  ' + bankFlags[0].toUpperCase() + '  ').ok, true, 'case/space tolerant');
  assert.equal(submitBank(p, bankFlags[0]).already, true);
  assert.equal(overall(p).rounds.banks.cleared, 1);
  assert.equal(overall(p).rounds.banks.points, 50);
  assert.equal(overall(p).heistDone, false);
  for (let i = 1; i < bankFlags.length; i++) assert.equal(submitBank(p, bankFlags[i]).ok, true);
  const o = overall(p);
  assert.equal(o.heistDone, true);
  assert.ok(o.heistAt > 0);
  assert.equal(o.rounds.banks.points, bankFlags.length * 50);
  assert.equal(o.total, 0 + bankFlags.length * 50); // no investigation, no teasers yet
});

test('bank hints deduct from the bank round only', () => {
  const p = newProgress();
  useBankHint(p, 0);
  assert.ok(useBankHint(p, 0).hint);
  assert.equal(useBankHint(p, 0).error, 'No more hints for this branch.');
  submitBank(p, bankFlags[0]);
  assert.equal(overall(p).rounds.banks.points, 50 - 4); // two hints at -2
  assert.equal(overall(p).total, 46);
});

test('teasers check tolerant answers and award points', () => {
  const p = newProgress();
  assert.equal(submitTeaser(p, 0, 'wrong').ok, false);
  assert.ok(useTeaserHint(p, 0).hint);
  assert.equal(submitTeaser(p, 0, ' SHADOW_PROTOCOL ').ok, true);
  assert.equal(submitTeaser(p, 1, 'midnight').ok, true);
  assert.equal(submitTeaser(p, 2, 'rkelly').ok, true);
  assert.equal(submitTeaser(p, 3, 'meridianbank.com.account-verify.co').ok, true);
  const o = overall(p);
  assert.equal(o.rounds.teasers.solved, 4);
  assert.equal(o.rounds.teasers.points, 4 * 25 - 2); // one hint
});

test('public content and team view never leak bank flags, teaser answers or hints', () => {
  const json = JSON.stringify(publicContent()) + JSON.stringify(teamView(newProgress()));
  // The non-obvious answers and the server-only "accept" lists must not appear.
  // (rkelly and the phishing domain are shown to players by design, so they are not secret.)
  for (const secret of bankFlags.concat(['shadow_protocol', 'midnight', '"accept"', 'Base64-decode it first'])) {
    assert.equal(json.includes(secret), false, 'leaked: ' + secret);
  }
});
