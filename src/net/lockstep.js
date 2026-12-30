import { Match } from '../core/match.js';
import { BTN } from '../core/config.js';
import { abilitiesOf } from '../shared/abilities.js';

export const INPUT_DELAY = 4; // ticks between pressing and acting, hides about 67 ms of latency
export const HASH_EVERY = 60;
const DELAY_MAX = 30, CALM = 300; // ticks

// Deterministic lockstep: only inputs cross the network. Both sides (and the server)
// run the same Match and advance a tick once both players' inputs for it are known.
export class LockstepSession {
  constructor({ seed, side, send, delay = INPUT_DELAY, chars = [] }) {
    this.match = new Match(seed, { abilities: abilitiesOf(chars) });
    this.side = side;
    this.send = send;
    this.delay = this.start = delay;
    this.reserve = 3; this.since = this.lost = 0; this.look();
    this.inputs = [Array(delay).fill(0), Array(delay).fill(0)]; // index = tick - 1
  }

  // Call 60 times a second with the local buttons. Returns the number of ticks simulated.
  //
  // The other side's buttons arrive unevenly, so a few ticks of them are kept in reserve; using them up at once would make
  // the board stop and start. Time lost waiting is won back a tick now and then, once there is enough in reserve.
  // When the reserve runs dry anyway, the connection is slower than thought: the delay grows. It shrinks again when all is calm.
  step(bits) {
    const mine = this.inputs[this.side], theirs = this.inputs[1 - this.side], m = this.match;
    if (m.winner !== null) return 0;
    // More than one is due when the delay has grown or a tick was gained. A swap must not happen twice, holding the raise button may.
    for (let b = bits; mine.length <= m.tick + this.delay; b = bits & BTN.RAISE) { mine.push(b); this.send({ t: 'in', f: mine.length, b }); }
    const spare = theirs.length - m.tick; this.calls++; this.least = Math.min(this.least, spare); this.since++;
    if (spare < 1) this.dry++;
    let ran = 0;
    const gain = this.lost > 0 && spare > this.reserve + 2 && this.since > 6 || spare > 30; // far behind, as after a pause: hurry
    while (ran < (gain ? 2 : 1) && m.winner === null && m.tick < Math.min(mine.length, theirs.length)) {
      m.step(this.inputs[0][m.tick], this.inputs[1][m.tick]);
      ran++;
      if (m.tick % HASH_EVERY === 0) this.send({ t: 'hash', f: m.tick, h: m.hash() });
    }
    if (!ran) this.lost++; else if (ran > 1) { this.since = 0; if (this.lost) this.lost--; }
    if (this.dry > 2) { this.delay = Math.min(DELAY_MAX, this.delay + 2); this.reserve = Math.min(6, this.reserve + 1); this.look(); } else if (this.calls >= CALM) {
      if (!this.dry && this.least > 3 && this.delay > this.start) this.delay--; this.look();
    }
    if (m.winner !== null) this.done?.();
    return ran;
  }
  look() { this.calls = this.dry = 0; this.least = Infinity; }

  remoteInput(f, b) {
    const theirs = this.inputs[1 - this.side];
    if (f === theirs.length + 1) theirs.push(b);
  }
}
