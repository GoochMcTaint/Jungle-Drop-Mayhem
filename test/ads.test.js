import test from 'node:test';
import assert from 'node:assert/strict';
import { adDue } from '../src/client/ads.js';

const M = 60000, at = (mode, minutes, o = {}) => adDue({ mode, won: false, boss: false, last: 1e12, now: 1e12 + minutes * M, ...o });

test('ads: after losses and before the boss in Story and Adventure, after every Blitz and Versus game', () => {
  for (const mode of ['campaign', 'run']) { assert.ok(at(mode, 9)); assert.ok(!at(mode, 9, { won: true })); assert.ok(at(mode, 9, { won: true, boss: true })); }
  for (const mode of ['blitz', 'versus']) { assert.ok(at(mode, 9)); assert.ok(at(mode, 9, { won: true })); }
  assert.ok(!at('local', 9), 'two players on one screen');
});

test('ads: at most one in 3 minutes, and one in 5 in Versus', () => {
  for (const [mode, gap] of [['campaign', 3], ['run', 3], ['blitz', 3], ['versus', 5]]) { assert.ok(!at(mode, gap - 0.1)); assert.ok(at(mode, gap)); }
  assert.ok(at('versus', 0, { last: 0 }), 'none yet'); assert.ok(at('blitz', -60), 'the clock was set back');
});
