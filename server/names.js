// Names are the only thing players write that strangers get to see. A name that breaks the rules becomes "Player".
// Look-alikes are undone first: "5H1T" and "s.h.i.t" are caught, while "Scunthorpe" and "Dickens" are not.
const ANYWHERE = ['fuck', 'shit', 'nigg', 'fagg', 'cunt', 'bitch', 'whore', 'slut', 'porn', 'penis', 'vagina', 'pussy', 'dildo', 'hitler', 'nazi', 'kkk', 'rapist', 'pedo', 'paedo', 'retard', 'tranny', 'chink', 'wetback', 'jizz', 'wank', 'killyourself'];
const WHOLE = ['ass', 'arse', 'asshole', 'dick', 'cock', 'cum', 'tit', 'tits', 'fag', 'rape', 'sex', 'spic', 'kike', 'coon', 'gook', 'kys', 'anal', 'anus', 'twat', 'dyke', 'homo'];
const FINE = /scunthorpe|shitake|yoshit|ashita|ignazi|torpedo|pedometer|swank/g;
const LOOKS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '!': 'i' };

export function cleanName(v) {
  const name = typeof v === 'string' ? v.normalize('NFKC').replace(/[^\p{L}\p{N} _.'!-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim() : '';
  if (!name) return 'Player';
  const plain = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[0134578!]/g, (c) => LOOKS[c]);
  const run = plain.replace(/[^\p{L}]/gu, '').replace(FINE, ''), words = plain.split(/[^\p{L}]+/u);
  const said = [run, run.replace(/(.)\1+/gu, '$1'), run.replace(/(.)\1{2,}/gu, '$1$1')]; // stretched letters, as in "shiiit"
  const bad = ANYWHERE.some((w) => said.some((r) => r.includes(w))) || WHOLE.some((w) => words.includes(w) || run === w);
  return bad ? 'Player' : name;
}
