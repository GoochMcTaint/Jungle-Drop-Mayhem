// Blitz: get the highest score you can. A random rival keeps the pressure on, but theirs is never compared with yours:
// the only one to beat is your own best. Either the clock ends it or, in Survival, your third
// overflow. Overflowing never ends a timed round: the board is cleared and play goes on. Rules only, no graphics.
import { PLAYABLE } from './roster.js';

export const WAYS = { 3: { name: '3 Minutes', minutes: 3 }, 5: { name: '5 Minutes', minutes: 5 }, survival: { name: 'Survival', lives: 3 } };
const CPU = { easy: { skill: 0, level: 0 }, medium: { skill: 0.5, level: 3 }, hard: { skill: 1.2, level: 7 } };

// random: a number from 0 up to 1.
export function blitzBattle(hero, way, difficulty, random) {
  const pool = PLAYABLE.filter((c) => c.id !== hero), { minutes = 0, lives = 0 } = WAYS[way];
  return { rival: pool[Math.floor(random * pool.length)].id, ...CPU[difficulty], difficulty, way, blitz: { seconds: minutes * 60, lives } };
}
// Points for the second and third star.
const GOALS = {
  3: { easy: [3500, 6400], medium: [5600, 9100], hard: [11200, 19200] },
  5: { easy: [12000, 20000], medium: [15500, 25000], hard: [26500, 44500] },
  survival: { easy: [11000, 18500], medium: [12300, 21000], hard: [17300, 30000] },
};
export const blitzGoals = (way, difficulty) => GOALS[way][difficulty];
