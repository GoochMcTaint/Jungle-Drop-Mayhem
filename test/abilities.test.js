import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/core/match.js';
import { Bot } from '../src/ai/bot.js';
import * as C from '../src/core/config.js';
import { ABILITIES, abilitiesOf } from '../src/shared/abilities.js';
import { PLAYABLE, BOSS } from '../src/shared/roster.js';

const { BTN, POWERS } = C, power = (n) => POWERS.indexOf(n);
const run = (m, n, a = 0, b = 0) => { for (let i = 0; i < n; i++) m.step(a, b); };
// Board 1 is hit by the ability of board 0, which has just landed.
function hit(name) {
  const m = new Match(6, { abilities: [name, null] }); run(m, C.COUNTDOWN_TICKS); m.boards[0].charge = C.ABILITY_COST[name]; run(m, 1, BTN.SPECIAL);
  assert.equal(m.boards[0].charge, 0); run(m, C.ABILITY_FLIGHT_TICKS + 1); return [m, m.boards[1], m.boards[0]];
}
const colors = (b) => b.grid.flat().filter((k) => k && !k.g).map((k) => k.c).join();

test('every playable character has an ability of their own, and the boss has none', () => {
  const all = abilitiesOf(PLAYABLE.map((c) => c.id));
  assert.equal(new Set(all).size, PLAYABLE.length); assert.ok(all.every((a) => ABILITIES[a])); assert.deepEqual(abilitiesOf([BOSS.id]), [null]);
});
test('matches fill the meter, bigger ones faster; the button sets it off, uses no power-up, and then it rests', () => {
  assert.ok(C.abilityCharge(5, 1) > 2 * C.abilityCharge(3, 1)); assert.ok(C.abilityCharge(3, 3) > 2 * C.abilityCharge(3, 1));
  const m = new Match(2, { abilities: ['nap', 'roar'] }), bots = [new Bot(1, 3), new Bot(1, 4)], at = [[], []];
  while (m.winner === null && m.tick < 9000) { m.step(...bots.map((b, i) => b.update(m.boards[i]))); m.boards.forEach((b, i) => b.events.some((e) => e.type === 'ability') && at[i].push(m.tick)); }
  assert.ok(at[0].length + at[1].length > 1);
  for (const t of at) t.forEach((x, i) => assert.ok(!i || x - t[i - 1] >= C.ABILITY_REST_TICKS));
  const [n, , me] = (() => { const q = new Match(6, { abilities: ['nap', null] }); run(q, C.COUNTDOWN_TICKS); q.boards[0].held = 0; q.boards[0].charge = C.ABILITY_COST.nap; run(q, 1, BTN.SPECIAL); return [q, q.boards[1], q.boards[0]]; })();
  assert.equal(me.held, 0); assert.equal(n.boards[0].stats.used, 0);
});
const try_ = (m, b, x = 2, y = 1, dir = C.RIGHT) => { m.step(0, C.drag(b, x, y, dir)); return b.events.map((e) => e.type); };
test('Nap Time: nothing works for 2 seconds', () => {
  const [m, b] = hit('nap'); assert.ok(b.nap > 0); assert.ok(b.locked); assert.ok(!try_(m, b).includes('swap'));
  run(m, C.NAP_TICKS); assert.equal(b.nap, 0); assert.ok(try_(m, b).includes('swap'));
});
test('Sticky: tiles in goo take one try to free and another to move', () => {
  const [, b] = hit('sticky'), goo = b.grid.flat().filter((k) => k?.goo); assert.equal(goo.length, C.GOO_TILES);
  for (let y = 0; y < 4; y++) for (let x = 0; x < C.COLS - 1; x++) if (b.grid[y][x]?.goo && b.grid[y][x + 1]) {
    const [k, n] = [b.grid[y][x], b.grid[y][x + 1]];
    b.swap(x, y, C.RIGHT); assert.equal(b.grid[y][x], k); assert.ok(!k.goo && !n.goo); b.swap(x, y, C.RIGHT); assert.equal(b.grid[y][x + 1], k); return;
  }
  assert.fail('no gooey pair found');
});
test('Tricky: an attack comes back at its owner, and a helpful power-up helps the other side', () => {
  let [m, b, me] = hit('tricky'); assert.ok(b.tricked);
  b.held = power('freeze'); run(m, 1, 0, BTN.POWER); run(m, C.POWER_FLIGHT_TICKS + 1); assert.ok(b.freeze > 0); assert.equal(me.freeze, 0); assert.ok(!b.tricked); assert.equal(b.held, null);
  b.held = power('freeze'); run(m, 1, 0, BTN.POWER); run(m, C.POWER_FLIGHT_TICKS + 1); assert.ok(me.freeze > 0); // only once
  [m, b, me] = hit('tricky'); b.held = power('pinball'); run(m, 1, 0, BTN.POWER); run(m, C.POWER_FLIGHT_TICKS + 1); assert.ok(me.ball && !b.ball);
});
test('Flap Flap: blocks are blown about for 2 seconds, then settle without a match', () => {
  const [m, b] = hit('flap'), n = b.grid.flat().filter(Boolean).length; assert.ok(b.grid.flat().filter((k) => k?.wind && k.mix).length > 15);
  run(m, C.FLAP_TICKS - 5); assert.ok(b.grid.flat().some((k) => k?.mix)); run(m, 10); assert.ok(!b.grid.flat().some((k) => k?.mix)); assert.ok(b.grid.flat().filter(Boolean).length >= n);
});
test('a shuffle leaves few easy matches behind', () => {
  let pairs = 0, cells = 0;
  for (let s = 1; s < 30; s++) { const m = new Match(s), [b] = m.boards; run(m, C.COUNTDOWN_TICKS + 900); b.shuffle(); b.grid.forEach((r, y) => r.forEach((k, x) => { if (!k || k.g || k.c >= C.POWER_BASE) return; cells++; for (const [a, c] of [[1, 0], [0, 1]]) if (b.colorAt(x + a, y + c) === k.c) pairs++; })); }
  assert.ok(pairs / cells < 0.12, `${pairs} pairs in ${cells} blocks`); // about 0.45 for a plain shuffle
});
test('Stomp: the rival’s stack goes up two rows, one at a time, at least 2 seconds apart, and never as an ordinary shove', () => {
  const m = new Match(6, { abilities: ['stomp', null] }), [a, b] = m.boards; run(m, C.COUNTDOWN_TICKS); a.charge = C.ABILITY_COST.stomp; run(m, 1, BTN.SPECIAL); assert.equal(a.charge, 0);
  const rose = [], stomps = [], tiles = b.grid.map((r) => r.map((k) => k?.c)).flat().filter((c) => c !== undefined).length; let last = b.rowsRisen; b.stop = a.stop = 1e6; b.lowRows = 0; // hold both still, so that only the stomps move anything
  for (let i = 0; i < 600; i++) { run(m, 1); if (b.rowsRisen !== last) { last = b.rowsRisen; rose.push(m.tick); } for (const e of b.events) { assert.notEqual(e.type, 'shoved'); if (e.type === 'stomp') stomps.push(m.tick); } }
  assert.equal(stomps.length, 2); assert.equal(rose.length, 2); assert.ok(rose[1] - rose[0] >= 120, `${rose[1] - rose[0]} ticks apart`); assert.ok(stomps[1] - stomps[0] >= 120); assert.equal(b.grid.flat().filter(Boolean).length, tiles + 2 * C.COLS); assert.equal(a.rowsRisen, 0);
});
test('Stomp: a shove landing in between does not bring the second one closer', () => {
  const m = new Match(6, { abilities: ['stomp', null] }), [a, b] = m.boards, at = []; run(m, C.COUNTDOWN_TICKS); a.charge = C.ABILITY_COST.stomp; run(m, 1, BTN.SPECIAL); b.stop = 1e6; b.lowRows = 0;
  for (let i = 0; i < 700; i++) { if (at.length === 1 && b.stompWait === 60) b.shove(2); run(m, 1); if (b.events.some((e) => e.type === 'stomp')) at.push(m.tick); } assert.equal(at.length, 2); assert.ok(at[1] - at[0] > C.STOMP_GAP);
});
test('Chameleon: colors change every half second for 5 seconds', () => {
  const [m, b] = hit('chameleon'); let was = colors(b), changes = b.shift < C.SHIFT_TICKS ? 1 : 0; // the first may have come as it landed
  for (let i = 0; i < C.SHIFT_TICKS + 60; i++) { m.step(0, 0); if (b.events.some((e) => e.type === 'shift')) { changes++; const now = colors(b); assert.notEqual(now, was); was = now; } }
  assert.equal(changes, C.SHIFT_TICKS / C.SHIFT_EVERY);
});
test('Roll: 3.5 seconds, and a swap is still a swap', () => {
  const [m, b] = hit('roll'), n = b.grid[1][2]; assert.ok(try_(m, b).includes('swap')); assert.equal(b.grid[1][3], n);
  assert.equal(C.ROLL_TICKS, 210); run(m, C.ROLL_TICKS); assert.equal(b.roll, 0);
});
test('ROAR: only one swap a second for 3 seconds', () => {
  const [m, b] = hit('roar'), at = []; for (let i = 0; b.roar > 0; i++) if (try_(m, b).includes('swap')) at.push(i);
  assert.ok(at.length >= 1 && at.length <= 2, `${at.length} swaps`); at.forEach((t, i) => i && assert.ok(t - at[i - 1] >= C.ROAR_GAP));
  run(m, C.SWAP_TICKS); assert.ok(try_(m, b).includes('swap'));
});
test('the same seed, characters and buttons give the same match', () => {
  for (const [i, a] of Object.keys(ABILITIES).entries()) {
    const play = () => { const m = new Match(i + 20, { abilities: [a, Object.keys(ABILITIES)[7 - i]] }), p = new Bot(0.8, 1), q = new Bot(0.8, 2); while (m.tick < 5000 && m.winner === null) m.step(p.update(m.boards[0]), q.update(m.boards[1])); return m.hash(); };
    assert.equal(play(), play());
  }
});

test('a full meter waits for the button, and the button does nothing before that', () => {
  const m = new Match(6, { abilities: ['nap', null] }), [me, foe] = m.boards; run(m, C.COUNTDOWN_TICKS);
  me.charge = 3; run(m, 1, BTN.SPECIAL); assert.ok(me.charge >= 3); run(m, C.ABILITY_FLIGHT_TICKS + 2); assert.equal(foe.nap, 0);
  me.charge = C.ABILITY_COST.nap - 1; me.gain(1); assert.ok(me.ready); run(m, 200); assert.ok(me.ready); assert.equal(foe.nap, 0);
  run(m, 1, BTN.SPECIAL); assert.ok(!me.ready); me.gain(999); assert.ok(!me.ready, 'not while it rests');
  let told = 0; for (let i = 0; i <= C.ABILITY_REST_TICKS; i++) { run(m, 1); told += me.events.filter((e) => e.type === 'ready').length; } assert.ok(me.ready); assert.equal(told, 1);
});
