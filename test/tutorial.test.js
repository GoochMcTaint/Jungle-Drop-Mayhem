import test from 'node:test';
import assert from 'node:assert/strict';
import { Lesson, STEPS, PARTS } from '../src/shared/lessons.js';
import { BTN, BTN_MASK, ABILITY_COST, RIGHT, UP, drag } from '../src/core/config.js';

// Does what each step asks, one touch every few ticks, like a careful player.
function hand(L, t) {
  const s = L.step, g = s.target; L.looking = s.show === 'eye';
  if (s.allow & BTN.RAISE) return BTN.RAISE;
  if (t % 6 || s.type !== 'do') return 0;
  return g ? drag(L.me, g.x, g.y, g.v ? UP : RIGHT) : s.allow & (BTN.POWER | BTN.SPECIAL);
}

test('tutorial: can be finished by following the instructions, and never stalls', () => {
  const L = new Lesson(), seen = new Set(); let t = 0;
  while (!L.over) {
    seen.add(L.index);
    if (L.paused) { const tick = L.match.tick; L.tick(BTN_MASK); assert.equal(L.match.tick, tick, 'time stands still while the coach talks'); L.next(); continue; }
    const at = L.index; let n = 0;
    while (L.index === at) { L.tick(hand(L, t++)); assert.ok(++n < 900, `step ${at} stalled: ${STEPS[at].say || 'watch'}`); assert.equal(L.match.winner, null); }
  }
  assert.equal(seen.size, STEPS.length); assert.equal(L.part, PARTS.length);
});

test('tutorial: touching everything cannot break it', () => {
  const L = new Lesson(); let r = 7, t = 0;
  while (!L.over) {
    if (L.paused) { L.next(); continue; }
    const at = L.index; let n = 0;
    while (L.index === at) {
      r = (r * 16807) % 2147483647;
      L.tick(n < 300 ? r & BTN_MASK : hand(L, t++)); // mash, then follow the instructions
      assert.ok(++n < 1500, `step ${at} stuck after mashing`); assert.equal(L.match.winner, null);
    }
  }
});

test('tutorial: teaches a real match, combo, chain, stone, power-up and special', () => {
  const L = new Lesson(); let t = 0; const best = { size: 0, chain: 0 }, kinds = new Set();
  while (!L.over) { if (L.paused) { L.next(); continue; } L.tick(hand(L, t++)); for (const [i, b] of L.match.boards.entries()) for (const e of b.events) { kinds.add(i + e.type); if (!i && e.type === 'clear') { best.size = Math.max(best.size, e.size); best.chain = Math.max(best.chain, e.chain); } } }
  assert.ok(best.size >= 4 && best.chain >= 2);
  for (const k of ['0swap', '0clear', '0break', '0bomb', '0collect', '0ability', '1struck', '1land']) assert.ok(kinds.has(k), k);
});

test('tutorial: short, with nothing to read before playing', () => {
  assert.equal(STEPS[0].type, 'do'); assert.deepEqual(STEPS.filter((s) => s.type === 'read').map((s) => !!s.last), [true]); assert.ok(STEPS.filter((s) => s.type !== 'watch').length <= 11);
});

test('tutorial: the arrow raises the stack when asked, and the eye is only taught where there is one', () => {
  for (const phone of [true, false]) {
    const L = new Lesson('nap', phone), shown = []; let t = 0;
    while (!L.over) { if (L.paused) { L.next(); continue; } if (L.step.show && !shown.includes(L.step.show)) shown.push(L.step.show); const at = L.me.rowsRisen, { show } = L.step; L.tick(hand(L, t++)); if (L.me.rowsRisen > at) assert.ok(['raise', 'eye'].includes(show)); } // a row already on its way still arrives
    assert.equal(shown.includes('raise'), true); assert.equal(shown.includes('eye'), phone);
  }
});

test('tutorial: every character learns to use their own special', () => {
  for (const name of Object.keys(ABILITY_COST)) {
    const L = new Lesson(name); let t = 0, used = null;
    while (!L.over) { if (L.paused) { L.next(); continue; } L.tick(hand(L, t++)); assert.ok(t < 20000, name); const e = L.me.events.find((k) => k.type === 'ability'); if (e) { used = e.name; assert.ok(L.step.allow & BTN.SPECIAL); } }
    assert.equal(used, name);
  }
});

test('tutorial: a drag in the wrong place is refused, and says so', () => {
  const L = new Lesson(); while (L.step.part !== 'Swap') L.next(); const { x, y } = L.step.target, k = L.me.grid[y][x + 2];
  L.tick(drag(L.me, x + 2, y, RIGHT)); assert.ok(L.nudge); assert.equal(L.me.grid[y][x + 2], k); L.tick(0); assert.ok(!L.nudge);
  L.tick(drag(L.me, x, y, RIGHT)); assert.ok(L.saw('swap') && !L.nudge);
});
