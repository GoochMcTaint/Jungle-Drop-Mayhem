// One to three stars for the score of a battle you win. They buy nothing: they say how well it went.
const TWO = { easy: 3800, medium: 4900, hard: 6300 }, THREE = { easy: 6700, medium: 8400, hard: 11200 };
// step: how far into a Story or Adventure, 0 to 7. perks: Adventure scores grow faster, so its targets do too.
export function starGoals(level, step = 0, perks = false) {
  const up = (perks ? 1.07 : 1.05) ** step, round = (n) => Math.round(n * up / 100) * 100;
  return [round(TWO[level]), round(THREE[level])];
}
export const starsFor = (goals, score) => 1 + goals.filter((g) => score >= g).length;
// A quick win multiplies the battle's score: 3 times up to QUICK seconds, then less and less until there is no bonus at SLOW.
const QUICK = 45, SLOW = 180, MOST = 3;
export const speedBonus = (seconds) => Math.max(1, Math.min(MOST, Math.floor((1 + (MOST - 1) * (SLOW - seconds) / (SLOW - QUICK)) * 10 + 1e-6) / 10));
