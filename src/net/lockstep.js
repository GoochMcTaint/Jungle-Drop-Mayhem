import { Match, AHEAD, HASH_START } from '../core/match.js';
import { BTN } from '../core/config.js';
import { abilitiesOf } from '../shared/abilities.js';

export const HASH_EVERY = 60;
const CALM = 300, SYNC = 120; // calls of step()

// Only buttons cross the network: both sides (and the server) play the same match from them.
//
// Your own board never waits for the network, so it answers at once. That works because everything one board sends the other is
// in the air for at least AHEAD ticks: what the rival did in the last moment cannot matter yet. The rival's board is shown as far
// as their buttons have come in, a little in the past. Only when they are AHEAD ticks behind does your board have to wait.
export class LockstepSession {
  constructor({ seed, side, send, chars = [] }) {
    this.match = new Match(seed, { abilities: abilitiesOf(chars) });
    this.side = side;
    this.send = send;
    this.inputs = [[], []]; // index = tick - 1
    this.hashes = [new Map(), new Map()];
    this.kept = 0; // a swap made while the board had to wait
    this.reserve = 3; this.filling = true; this.since = this.calm = 0; // the rival's buttons arrive unevenly: some are kept back
    this.best = this.seen = -Infinity; // how far ahead of us the rival looked at best, lately and in the stretch before: a hiccup in the connection must not count
    this.calls = 0; this.slip = this.settled = 0; // ticks to let pass, because this side is ahead of the other
  }

  // Call 60 times a second with the local buttons. Returns how many ticks were played, on either board.
  step(bits) {
    const m = this.match, me = this.side, them = 1 - me, theirs = this.inputs[them];
    if (m.winner !== null) return 0;
    this.best = Math.max(this.best, theirs.length - m.at[me]);
    if (++this.calls % SYNC === 0) { this.seen = this.best; this.best = -Infinity; this.send({ t: 'lag', n: this.seen }); }
    let ran = 0;
    if (!(bits & ~BTN.RAISE)) bits |= this.kept; else this.kept = 0;
    const wait = this.slip > 0 && this.calls % 20 === 0;
    if (wait) this.slip--;
    if (!wait && !m.boards[me].dead && m.at[me] - m.at[them] < AHEAD) {
      this.kept = 0; this.inputs[me].push(bits); this.send({ t: 'in', f: this.inputs[me].length, b: bits });
      this.play(me, bits); m.tick = m.at[me]; ran++;
    } else this.kept = bits & ~BTN.RAISE;

    const lag = m.at[me] - m.at[them], more = Math.min(theirs.length, m.at[me]) - m.at[them], late = lag > AHEAD - 8;
    this.since++; this.calm++;
    if (more < 1 && lag > 0 && !this.filling) { this.filling = true; this.reserve = Math.min(8, this.reserve + 1); this.calm = 0; }
    if (more > this.reserve || late || m.boards[me].dead) this.filling = false; // over: nothing to save up for
    if (this.calm > CALM) { this.calm = 0; this.reserve = Math.max(2, this.reserve - 1); }
    let n = this.filling || more < 1 ? 0 : late ? Math.min(more, 3) : more > this.reserve + 2 && this.since > 6 ? 2 : 1;
    if (n > 1) this.since = 0;
    for (; n > 0 && !m.boards[them].dead; n--) {
      const before = m.boards[them].events; this.play(them, theirs[m.at[them]]); ran++;
      if (this.twice) m.boards[them].events.unshift(...before); this.twice = true; // so none is missed by the picture
    }
    this.twice = false;
    this.judge();
    return ran;
  }

  play(i, bits) {
    const m = this.match; m.advance(i, bits); const t = m.at[i];
    if (t % HASH_EVERY) return;
    this.hashes[i].set(t, m.boards[i].hash(HASH_START)); const [a, b] = this.hashes.map((h) => h.get(t));
    if (a !== undefined && b !== undefined) { this.send({ t: 'hash', f: t, h: Match.mix(a, b, t) }); for (const h of this.hashes) h.delete(t); }
  }

  // Whoever goes over the top on an earlier tick has lost, however late the other side hears of it.
  judge() {
    const m = this.match, [a, b] = m.boards, [s, t] = m.at;
    if (a.dead && b.dead) m.winner = s === t ? 'draw' : s < t ? 1 : 0;
    else if (a.dead && t >= s) m.winner = 1; else if (b.dead && s >= t) m.winner = 0;
    if (a.dead || b.dead) this.done?.();
  }

  remoteInput(f, b) {
    const theirs = this.inputs[1 - this.side];
    if (f === theirs.length + 1) theirs.push(b);
  }
  // n: how far ahead of them we looked from over there. The trip takes equally long both ways, so the difference is who is ahead.
  remoteLag(n) {
    const lead = (n - this.seen) / 2;
    if (this.calls < this.settled || !(lead > 2 && lead < Infinity)) return;
    this.slip = Math.min(12, Math.floor(lead)); this.settled = this.calls + this.slip * 20 + 2 * SYNC; // measured again once this has had its effect
  }
}
