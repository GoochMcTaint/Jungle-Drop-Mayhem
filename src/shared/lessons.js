// The tutorial: a script played on a real match. No graphics here, so tests can play it through.
import { Match } from '../core/match.js';
import { IDLE, SWAP, HOVER } from '../core/board.js';
import { BTN, COLS, POWERS, ABILITY_COST, POWER_BASE, COUNTDOWN_TICKS, dragged } from '../core/config.js';

const power = (n) => POWERS.indexOf(n);
const tile = (ch) => { const c = 'RBYG'.indexOf(ch); return c >= 0 ? c : POWER_BASE + power(ch === 'b' ? 'bomb' : 'freeze'); };

// Boards, top row first. R B Y G are blocks, b a bomb, f a freeze, # a full-width stone.
const PLAIN = ['BYGRBY', 'GRBYGR', 'YBRGYB', 'RGYBRG', 'BYGRBY', 'GRBYGR'];
const UNDER = ['GBRGYB', 'BYGBRG', 'YGRYBY'];

// read:  the game is paused until the player presses Next.
// do:    the game runs; `target` is marked and is the only place a swap counts; `done` ends the step.
// watch: the game runs with no input until `done`. look: the view goes to the coach's board meanwhile.
// keys, wide: other words for whoever plays with keys or a controller, or with a mouse beside both boards. {swap} is the button for it.
// show: what the player should reach for: 'tap' plays a double tap, 'special' lights up its bar, 'raise' the arrow, 'eye' the eye.
// phone: only where one board fills the screen, because the eye is what shows the other.
const settled = (L) => L.since > 4 && !L.me.busy && !L.me.chain && !L.me.grid.flat().some((k) => k?.s === SWAP);
const made = (L) => L.saw('clear') && settled(L); // the match is over and everything has come to rest

export const STEPS = [
  { part: 'Swap', type: 'do', board: PLAIN, allow: BTN.SWAP, target: { x: 1, y: 4 }, done: (L) => L.saw('swap') && settled(L), say: 'Drag a tile to swap it with its neighbor.', todo: 'Drag one bright tile onto the other.', keys: { say: 'The selector swaps the two tiles it is on.', todo: 'Move to the bright tiles with {move}, then press {swap}.' } },
  { part: 'Match', type: 'do', board: ['RRYRBG', ...UNDER], allow: BTN.SWAP, target: { x: 2, y: 3 }, done: made, say: 'Line up three of the same color to clear them.', todo: 'Bring the gorillas together.' },

  { part: 'Combo', type: 'do', board: ['..R...', 'RRYRBG', ...UNDER], allow: BTN.SWAP, target: { x: 2, y: 3, v: true }, done: made, say: 'Clear four or more at once to drop stone on your rival.', todo: 'Drag the top gorilla down.', keys: { todo: 'Press {rotate} to turn the selector, then swap the bright tiles with {swap}.' } },
  { type: 'watch', look: true, done: (L) => L.since > 100 && L.rival.pieces.length > 0 && L.rival.pieces.every((p) => p.s === IDLE) },

  { part: 'Chain', type: 'do', board: ['GBY...', 'YYRRBR', 'GBGYGY'], allow: BTN.SWAP, target: { x: 4, y: 1 }, done: (L) => L.me.stats.bestChain > 1 && settled(L), say: 'When falling tiles make another match, that is a chain. Chains send even more stone.', todo: 'Clear the gorillas and watch the snake drop.' },

  { part: 'Stone', type: 'do', board: ['######', 'RRYRBG', ...UNDER], allow: BTN.SWAP, target: { x: 2, y: 3 }, done: (L) => L.saw('break') && settled(L), say: 'Your rival sends stone, too. Match next to it to break it.', todo: 'Make a match right under the stone.' },

  { part: 'Powers', type: 'do', board: ['RRYRBG', 'GbRGYB', 'BYGBRG', 'YGRYBY'], allow: BTN.SWAP, target: { x: 2, y: 3 }, done: (L) => L.me.held === power('bomb') && settled(L), say: 'Match beside a black and white tile to grab its power-up.', todo: 'Make a match next to the bomb.' },
  { type: 'do', show: 'tap', allow: BTN.POWER, done: (L) => L.saw('bomb') && L.after('bomb') > 60 && settled(L), say: 'The bomb clears a big square of your own tiles.', todo: 'Double tap anywhere to use it.', keys: { todo: 'Press {power} to use it.' }, wide: { todo: 'Double click anywhere to use it.' } },
  { type: 'do', show: 'special', board: ['BYGRBY', ...UNDER], enter: (L) => { L.me.ability = L.ability; L.me.charge = ABILITY_COST[L.ability]; }, allow: BTN.SPECIAL, done: (L) => L.saw('ability') && L.after('ability') > 60, say: 'Matches also fill your special. This one is {ability}. {about}', todo: 'Tap the glowing bar to use it.', keys: { todo: 'Press {special} to use it.' }, wide: { todo: 'Click the glowing bar to use it.' } },
  { type: 'watch', look: true, done: (L) => L.since > 100 },

  { part: 'Ready', type: 'do', show: 'raise', board: UNDER, allow: BTN.RAISE, done: (L) => L.me.rowsRisen - L.risen > 1, say: 'Running low on tiles? Raise more. Just never let your stack go over the top!', todo: 'Hold the arrow button.', keys: { todo: 'Hold {raise}.' } },
  { type: 'do', phone: true, show: 'eye', allow: 0, done: (L) => L.looked > 40, say: 'You can peek at your rival, too.', todo: 'Hold the eye button.' },
  { type: 'read', say: 'That is everything. Go get them!', last: true },
];
const LINGER = 24; // ticks the result of a step stays up before the next one
export const PARTS = STEPS.filter((s) => s.part).map((s) => s.part);

export class Lesson {
  // ability: the special to teach. phone: whether the rival's board is a peek away.
  constructor(ability = 'nap', phone = true) {
    this.ability = ability; this.phone = phone; this.looking = false; // looking: the player is peeking
    this.match = new Match(11, { level: 0 });
    this.match.tick = COUNTDOWN_TICKS + 60; // no countdown
    [this.me, this.rival] = this.match.boards;
    for (const b of this.match.boards) { b.training = true; b.lowRows = 0; b.powerIn = 1e9; b.nextRow = b.nextRow.map((c) => (c >= POWER_BASE ? 0 : c)); }
    this.fill(this.rival, PLAIN.slice(2));
    this.index = -1; this.part = 0; this.over = false;
    this.next();
  }
  get step() { return STEPS[this.index]; }
  get paused() { return this.over || this.step.type === 'read'; }

  fill(b, rows) {
    for (const r of b.grid) r.fill(null);
    b.pieces = []; b.riseAcc = 0; b.raising = false; b.topTimer = 0; b.stop = 0; b.chain = 0; b.points = 0; b.push = 0; b.incoming = []; b.shoves = []; b.pushing = 0;
    [...rows].reverse().forEach((r, y) => {
      if (r[0] === '#') { const p = { g: b.nextId++, x: 0, y, w: COLS, h: 1, s: IDLE, t: 0 }; b.pieces.push(p); b.grid[y].fill(p, 0, COLS); return; }
      [...r].forEach((ch, x) => { if (ch === '.') return; b.grid[y][x] = b.block(tile(ch)); });
    });
  }

  // Move on to the next step. Returns false after the last.
  next() {
    if (this.index + 1 >= STEPS.length) { this.over = true; return false; }
    const s = STEPS[++this.index]; if (s.phone && !this.phone) return this.next();
    if (s.part) this.part = PARTS.indexOf(s.part) + 1;
    if (s.board) { this.fill(this.me, s.board); this.me.held = null; }
    s.enter?.(this);
    this.since = this.looked = this.rest = 0; this.risen = this.me.rowsRisen; this.mine = new Map(); this.theirs = new Map();
    return true;
  }

  saw(type) { return this.mine.has(type); }
  sawRival(type) { return this.theirs.has(type); }
  after(type) { return this.since - this.mine.get(type); }

  // Run one tick. bits: the player's input; anything this step does not teach is ignored.
  tick(bits) {
    if (this.paused) return;
    const s = this.step, t = s.target, fresh = !this.saw('swap'); this.nudge = false;
    let out = bits & (s.allow || 0) & ~BTN.SWAP;
    if (bits & BTN.SWAP && s.allow & BTN.SWAP) { // a swap only counts on the bright tiles, so the lesson cannot be broken
      const d = dragged(this.me, bits), p = this.me.pair(d.x, d.y, d.dir);
      if (fresh && p && p.x === t.x && p.y === t.y && p.vertical === !!t.v) out = bits & ~(BTN.RAISE | BTN.POWER | BTN.SPECIAL); else this.nudge = fresh;
    }
    this.match.step(out, 0);
    this.since++; if (this.looking) this.looked++;
    for (const [b, log] of [[this.me, this.mine], [this.rival, this.theirs]]) for (const e of b.events) log.set(e.type, this.since);
    if ((this.rest || s.done(this)) && ++this.rest > LINGER) this.next();
  }
}
