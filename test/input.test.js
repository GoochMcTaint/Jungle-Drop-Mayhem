import test from 'node:test';
import assert from 'node:assert/strict';
import { Board } from '../src/core/board.js';
import { BTN, ROWS, SWAP_TICKS } from '../src/core/config.js';

globalThis.document ??= { addEventListener() {} }; globalThis.addEventListener ??= () => {};
const { Input } = await import('../src/client/input.js');
const S = 60, at = (x, y) => [(x + 0.5) * S, (ROWS - 0.5 - y) * S];
// A board without a screen: tiles of 60 pixels, the bottom row at the bottom.
function setup() {
  const b = new Board(3); b.training = true;
  const view = { s: S, peek: 0, peeking: false, held: [], slip() {}, flipped: () => false, canvas: { addEventListener() {} }, cellAt: (X, Y) => ({ x: Math.floor(X / S), y: ROWS - 1 - Math.floor(Y / S) }) };
  const input = new Input(view, () => b), run = (n) => { for (let i = 0; i < n; i++) b.step(input.bits()); };
  return { b, input, run, view, where: (k) => b.grid[1].indexOf(k) };
}
const flick = (input, x, y, dx, dy = 0, now = 0) => { const [X, Y] = at(x, y); input.down(1, X, Y, now); input.move(1, X + dx, Y + dy); input.up(1, X + dx, Y + dy, now + 40); };

test('a flick that ends before the next tick still swaps', () => {
  const { b, input, run, where } = setup(), k = b.grid[1][2]; flick(input, 2, 1, S); run(8); assert.equal(where(k), 3);
});
test('a short pull counts once the finger lifts, but a wobbly tap does not', () => {
  const { b, input, run, where } = setup(), k = b.grid[1][2]; flick(input, 2, 1, S * 0.3); run(8); assert.equal(where(k), 3);
  flick(input, 3, 1, 10, 0, 1000); run(8); assert.equal(where(k), 3);
});
test('a drag onto a tile that is still moving waits for it, even after the finger lifts', () => {
  const { b, input, run, where } = setup(), k = b.grid[1][2], n = b.grid[1][3]; n.s = 1; n.t = SWAP_TICKS + 4; n.dx = n.dy = 0; flick(input, 2, 1, S); run(3); assert.equal(where(k), 2); run(16); assert.equal(where(k), 3);
});
test('one drag is one swap, however far it goes, until the finger lifts', () => {
  const { b, input, run } = setup(); b.matches = () => {}; const k = b.grid[1][0], [X, Y] = at(0, 1); flick(input, 0, 1, S * 3); run(40); assert.equal(b.grid[1].indexOf(k), 1);
  input.down(1, ...at(1, 1), 900); for (const n of [1, 2, 3, 0, -1]) { input.move(1, X + S * (1 + n), Y); run(12); assert.equal(b.grid[1].indexOf(k), 2); }
  input.up(1, X, Y, 2000); run(12); assert.equal(b.grid[1].indexOf(k), 2); flick(input, 2, 1, S, 0, 3000); run(12); assert.equal(b.grid[1].indexOf(k), 3, 'a new drag moves it on');
});
test('a slanted drag goes the way that is possible', () => {
  const { b, input, run } = setup(), k = b.grid[3][2]; flick(input, 2, 3, S * 0.7, -S * 0.8); run(8); assert.equal(b.grid[3].indexOf(k), 3); // nothing above it
});
test('two thumbs can each drag a tile, with a special ready too', () => {
  const { b, input, run } = setup(); b.matches = () => {}; b.ability = 'nap'; b.charge = 1e3; const k = b.grid[1][1], n = b.grid[2][4];
  input.down(1, ...at(1, 1), 0); input.down(2, ...at(4, 2), 60); const [X, Y] = at(1, 1), [P, Q] = at(4, 2); input.move(1, X + S, Y); input.move(2, P + S, Q); run(8);
  assert.equal(b.grid[1].indexOf(k), 2); assert.equal(b.grid[2].indexOf(n), 5); assert.ok(b.ready, 'moving two fingers apart is not a special');
  input.enabled = () => true; input.special(); assert.equal(input.bits(), BTN.SPECIAL); assert.equal(input.bits(), 0);
});
test('on an upside-down board a tile still goes where the finger does', () => {
  const { b, input, run, where, view } = setup(); b.matches = () => {}; view.flipped = () => true; const k = b.grid[1][2];
  flick(input, 2, 1, S); run(8); assert.equal(where(k), 3); flick(input, 3, 1, 0, S, 1000); run(8); assert.equal(b.grid[2][3], k, 'pulled down the screen, up the board');
});
