import { Board } from './board.js';
import { POWERS, POWER_FLIGHT_TICKS, COUNTDOWN_TICKS, PETRIFY_MAX, PETRIFY_GAP, TICKS_PER_SECOND, BLITZ_STEP } from './config.js';

export const AHEAD = POWER_FLIGHT_TICKS; // the shortest flight of all
export const HASH_START = 2166136261;

// A two-player match. Same seed + same inputs = same result everywhere, which is what
// makes headless runs, replays, lockstep multiplayer and server verification work.
export class Match {
  constructor(seed, { level = 1, mods = null, petrify = false, blitz = null, abilities = null } = {}) {
    this.seed = seed | 0;
    this.tick = 0;
    this.at = [0, 0]; // how far each board is, when they advance one at a time
    this.boards = [new Board(this.seed, level), new Board(this.seed, level)]; // same blocks for both: fair
    if (petrify) { this.boards[1].petrify = PETRIFY_MAX; this.boards[1].petrifyAt = COUNTDOWN_TICKS + PETRIFY_GAP; }
    if (mods) this.boards[0].setMods(mods); // Adventure perks, for the player only
    if (abilities) this.boards.forEach((b, i) => { b.ability = abilities[i] || null; }); // one for each side, see ABILITY_* in config.js
    this.blitz = blitz; // { seconds, lives }: a timed round, or 0 seconds and play until your lives run out
    if (blitz) { this.boards[0].lives = blitz.lives || Infinity; this.boards[1].lives = Infinity; }
    this.winner = null; // null while playing, then 0, 1 or 'draw'
  }

  step(bits0, bits1) {
    if (this.winner !== null) return;
    this.tick++;
    const [a, b] = this.boards;
    if (this.tick <= COUNTDOWN_TICKS) { a.stepFrozen(); b.stepFrozen(); return; }
    a.frozen = b.frozen = false;
    const fromA = a.step(bits0), fromB = b.step(bits1);
    deliver(a, b, fromA); deliver(b, a, fromB);
    if (this.blitz) {
      if (a.dead || (this.blitz.seconds && this.left === 0)) { this.winner = 0; return; } // over. Nobody is compared with anybody
      if (this.clock % BLITZ_STEP === 0) for (const k of this.boards) { k.baseLevel++; if (this.clock % (BLITZ_STEP * 5) === 0) k.events.push({ type: 'faster' }); } // said once a minute
    }
    if (a.dead || b.dead) this.winner = a.dead && b.dead ? 'draw' : a.dead ? 1 : 0;
  }

  get left() { return Math.max(0, this.blitz.seconds * TICKS_PER_SECOND - this.clock); } // ticks to go in a timed round
  get clock() { return Math.max(0, this.tick - COUNTDOWN_TICKS); } // play time

  // One board alone, for playing online: it can run ahead of the other one by less than AHEAD ticks, because nothing that
  // crosses over lands sooner than that. The result is the same as with step().
  advance(i, bits) {
    const b = this.boards[i], t = ++this.at[i];
    if (t <= COUNTDOWN_TICKS) return b.stepFrozen();
    b.frozen = false; deliver(b, this.boards[1 - i], b.step(bits));
  }

  hash() { return Match.mix(...this.boards.map((b) => b.hash(HASH_START)), this.tick); }
  static mix(h0, h1, tick) { return (Math.imul(h0 ^ tick, 16777619) ^ h1) >>> 0; }
}

// What a board just sent goes on its way to the other.
function deliver(from, to, stone) {
  const { tick, fooled } = from;
  if (stone) to.receive(stone.w, stone.h, tick);
  if (from.pushOut) to.shove(from.pushOut, tick);
  if (from.launch !== null) to.hitWith(from.launch, tick);
  if (from.cast) to.strikeWith(from.cast, tick);
  if (fooled === null) return;
  // Zuzu tricked `from` into using a power-up for the other side: attacks turn around, and help goes over there.
  if (['bomb', 'pinball'].includes(POWERS[fooled])) to.hitWith(fooled, tick, { gift: true }); else from.hitWith(fooled, tick, { own: true });
}
