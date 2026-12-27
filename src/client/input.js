import { BTN, drag } from '../core/config.js';
import { Keys, Cursor } from './keys.js';

// Touch controls. A mouse works the same way.
//   drag a tile        trades it with the neighbor on that side. One drag, one swap
//   double tap         uses the power-up, anywhere on the screen
// The buttons (special, raise, peek) are wired up in main.js.
const PULL = 0.42, FLICK = 0.2; // tiles a finger travels before the swap, and how little will do once it lifts
const FINISH = 18; // ticks a drag has left after the finger lifts, if it is waiting for a tile to land
const TAP_MS = 260, TAP_PX = 14, TWICE_MS = 330, TWICE_PX = 90; // what counts as a tap, and as two that belong together

export class Input {
  // view: the Renderer. board: gives the player's board while there is one.
  constructor(view, board) {
    this.view = view; this.board = board; this.keys = new Keys(); this.cursor = view.cursor = new Cursor(); this.keys.enabled = () => this.enabled();
    this.enabled = () => false; // the game turns this on during a match
    this.clear();
    const el = view.canvas, on = (type, f) => el.addEventListener(type, f);
    on('pointerdown', (e) => { if (!this.enabled() || this.keys.seats || e.button || (e.pointerType === 'mouse' && this.keys.fakeMouse())) return; this.cursor.on = false; try { el.setPointerCapture(e.pointerId); } catch { /* already gone */ } this.down(e.pointerId, e.clientX, e.clientY); });
    on('pointermove', (e) => { for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) this.move(e.pointerId, q.clientX, q.clientY); });
    on('pointerup', (e) => this.up(e.pointerId, e.clientX, e.clientY));
    on('pointercancel', (e) => { const f = this.fingers.get(e.pointerId); if (f) this.lift(e.pointerId, f); });
    on('contextmenu', (e) => e.preventDefault());
    for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, (e) => e.preventDefault()); // no zooming the page
    addEventListener('blur', () => this.clear());
  }
  clear() { this.fingers = new Map(); this.lifted = new Set(); this.latch = 0; this.raising = false; this.tapped = null; this.keys.clear(); }
  special() { if (this.enabled()) this.latch |= BTN.SPECIAL; }

  down(id, x, y, now = performance.now()) {
    const b = this.board(), f = { x, y, x0: x, y0: y, at: now, k: null, moved: false }; this.fingers.set(id, f);
    if (b && !this.view.peeking && !this.view.peek) this.grab(f, b);
  }
  // Takes hold of the tile under the finger, or the nearest one if it just missed.
  grab(f, b) {
    const { view } = this, tile = (X, Y) => { const c = view.cellAt(X, Y, b), k = c && b.grid[c.y]?.[c.x]; return k && !k.g ? k : null; }, near = view.s * 0.3;
    f.k = tile(f.x, f.y) || tile(f.x, f.y + near) || tile(f.x - near, f.y) || tile(f.x + near, f.y) || tile(f.x, f.y - near);
  }
  move(id, x, y) {
    const f = this.fingers.get(id); if (!f) return;
    f.x = x; f.y = y; if (Math.hypot(x - f.x0, y - f.y0) > TAP_PX) f.moved = true;
  }
  up(id, x, y, now = performance.now()) {
    const f = this.fingers.get(id); if (!f) return; this.move(id, x, y); this.lift(id, f);
    if (f.moved || now - f.at > TAP_MS) return;
    const t = this.tapped; this.tapped = { x, y, now };
    if (t && now - t.now < TWICE_MS && Math.hypot(x - t.x, y - t.y) < TWICE_PX) { this.latch |= BTN.POWER; this.tapped = null; }
  }

  // The finger is gone, but what it was doing is still finished: a flick can be over between two ticks, or be waiting for a tile to land.
  lift(id, f) { this.fingers.delete(id); const b = this.board(); if (b && f.k && f.moved) { f.until = b.tick + FINISH; this.lifted.add(f); } }
  letGo() { for (const f of this.fingers.values()) f.k = null; this.lifted.clear(); }

  // The same for one of two players sharing the screen. They play with keys and controllers only.
  seat(i, board) { const { cursor } = this.keys.seats[i]; return cursor.play(this.keys.seatBits(i), board, this.view.flipped(board)); }

  // Once per tick: what the player does now.
  bits() {
    let out = this.latch | (this.raising ? BTN.RAISE : 0); this.latch = 0;
    const b = this.board(), s = this.view.s; if (!b) return out;
    const over = this.view.flipped(b) ? -1 : 1; // upside down, up on the screen is down on the board
    const cells = new Map(); b.grid.forEach((r, y) => r.forEach((k, x) => { if (k && !k.g) cells.set(k, { x, y }); }));
    for (const f of this.lifted) if (!f.k || b.tick > f.until) this.lifted.delete(f);
    for (const f of [...this.lifted, ...this.fingers.values()]) {
      if (!f.k) continue;
      const c = cells.get(f.k); if (!c) { f.k = null; continue; } // it popped
      const dx = (f.x - f.x0) / s, dy = (f.y - f.y0) / s * over, far = [-dx, dx, -dy, dy], ways = [0, 1, 2, 3].filter((d) => far[d] >= (f.until ? FLICK : PULL)).sort((p, q) => far[q] - far[p]); // LEFT, RIGHT, UP, DOWN
      f.dx = Math.abs(dx) > Math.abs(dy) ? dx : 0; f.dy = f.dx ? 0 : dy;
      if (f.until && !ways.length) { f.k = null; continue; }
      const dir = ways.find((d) => b.canSwap(c.x, c.y, d));
      if (dir === undefined || out & BTN.SWAP) continue; // slanted: the way that works
      if (b.locked) { this.view.slip(f.k); continue; } // it goes as soon as it can
      out |= drag(b, c.x, c.y, dir); f.moved = true; f.k = null; // done: lift the finger to grab another
    }
    this.view.held = [...this.lifted, ...this.fingers.values()].filter((f) => f.k).map((f) => ({ k: f.k, dx: f.dx || 0, dy: f.dy || 0 }));
    const keyed = this.cursor.play(this.keys.bits(), b, this.view.flipped(b));
    return out & BTN.SWAP ? out | (keyed & (BTN.RAISE | BTN.POWER | BTN.SPECIAL)) : out | keyed; // one swap a tick
  }
}
