import { Match } from '../core/match.js';
import { Bot } from '../ai/bot.js';
import { abilitiesOf } from '../shared/abilities.js';
import { PLAYABLE } from '../shared/roster.js';
import { ITEMS, cleanWear } from '../shared/items.js';
import { rankOf, STEP } from '../shared/rank.js';

// PLACEHOLDER. Until online play is up, quick match finds a CPU that passes for a player: a name, a rank near yours, an
// outfit. Take this out before other people play: nobody should believe they beat a person when they did not.
const NAMES = ['Kiwi77', 'mossy', 'TileFiend', 'Nana Jo', 'zephyr', 'BananaSplit', 'quietstorm', 'Rook', 'PixelPat', 'dewdrop', 'Hopscotch', 'Marlo', 'stackrat', 'Juniper', 'OhNoNotAgain', 'Bex', 'lagoon', 'Toucan Dan', 'maple_', 'Ziggy'];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// The same calls as OnlineClient, for as much of it as a quick match needs.
export class StandIn {
  constructor({ on }) { this.on = on; this.timers = []; }
  later(ms, f) { this.timers.push(setTimeout(f, ms)); }
  queue({ char, wear, rank }) {
    const points = Math.max(0, rank + Math.round((Math.random() * 6 - 3) * STEP)), them = { name: pick(NAMES), char: pick(PLAYABLE.filter((c) => c.id !== char)).id, wear: cleanWear(ITEMS.filter(() => Math.random() < 0.08).map((k) => k.id)), rank: rankOf(points) };
    this.later(2500 + Math.random() * 4500, () => { this.on.status(`Found ${them.name}, ${them.rank.name}`); this.later(1600, () => this.start(char, wear, them)); });
  }
  start(char, wear, them) {
    const chars = [char, them.char], match = new Match((Math.random() * 2 ** 31) | 0, { abilities: abilitiesOf(chars) }), bot = new Bot(Math.min(1.15, 0.05 + them.rank.index / 26), match.seed + 1); // Wood plays like the Easy CPU, Diamond a little better than Hard
    let over = false;
    this.session = { match, step: (bits) => {
      if (match.winner === null) match.step(bits, bot.update(match.boards[1]));
      if (match.winner !== null && !over) { over = true; this.on.end({ winner: match.winner, reason: 'topout', rated: false }); }
    } };
    this.on.start(this.session, { side: 0, rated: false, chars, wear: [wear, them.wear], opponent: them.name });
  }
  leave() { for (const t of this.timers) clearTimeout(t); this.timers = []; }
  close() { this.leave(); this.on = {}; }
}
