import test from 'node:test';
import assert from 'node:assert/strict';
import { StandIn } from '../src/net/standin.js';
import { canPlay } from '../src/shared/roster.js';

test('quick match stand-in: finds somebody else, starts, and ends the match once', async () => {
  const seen = []; let info, session;
  const c = new StandIn({ on: { status: (t) => seen.push(t), start: (s, m) => { session = s; info = m; }, end: (m) => seen.push(m) } }); c.later = (ms, f) => f();
  c.queue({ char: 'pip', wear: [], rank: 1200 });
  assert.match(seen[0], /^Found .+, (Bronze|Iron|Silver) \d$/); assert.ok(canPlay(info.chars[1])); assert.notEqual(info.chars[1], 'pip'); assert.ok(info.opponent.length <= 16);
  while (session.match.winner === null) session.step(0); session.step(0);
  assert.equal(seen.length, 2); assert.equal(seen[1].winner, 1); assert.equal(seen[1].rated, false);
});
test('quick match stand-in: leaving calls it off', async () => {
  let n = 0; const c = new StandIn({ on: { status: () => n++, start: () => n++ } }), later = c.later.bind(c); c.later = (ms, f) => later(5, f); c.queue({ char: 'pip', wear: [], rank: 0 }); c.leave(); await new Promise((r) => setTimeout(r, 40)); assert.equal(n, 0);
});
