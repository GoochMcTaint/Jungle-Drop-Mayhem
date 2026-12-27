// What each character's ability is called and does. Plain data; the rules are in src/core/board.js.
import { NAP_TICKS, GOO_TILES, FLAP_TICKS, SHIFT_TICKS, ROAR_TICKS } from '../core/config.js';
import { who } from './roster.js';

const sec = (ticks) => ticks / 60;
// against: the same, told to the player who has to face it.
// hit: shouted across the board it lands on.  bar: the label while it lasts.
export const ABILITIES = {
  nap: { name: 'Nap Time', about: `Puts your rival to sleep for ${sec(NAP_TICKS)} seconds.`, against: `Puts you to sleep for ${sec(NAP_TICKS)} seconds.`, hit: 'Nap Time!', bar: 'Asleep', color: '#c9b8ff', deep: '#3a2c6e' },
  sticky: { name: 'Sticky', about: `Covers ${GOO_TILES} of your rival’s tiles in goo. Each takes 2 tries to move.`, against: `Covers ${GOO_TILES} of your tiles in goo. Each takes 2 tries to move.`, hit: 'Sticky!', color: '#b6ff5a', deep: '#3a7a12' },
  tricky: { name: 'Tricky', about: 'Your rival’s next power-up works for you instead.', against: 'Your next power-up works for Zuzu instead.', hit: 'Tricky!', color: '#ffe14a', deep: '#8a4a00' },
  flap: { name: 'Flap Flap', about: `A gale tosses your rival’s blocks around for ${sec(FLAP_TICKS)} seconds.`, against: `A gale tosses your blocks around for ${sec(FLAP_TICKS)} seconds.`, hit: 'Flap Flap!', bar: 'Gale', color: '#ffffff', deep: '#1f78b8' },
  stomp: { name: 'Stomp', about: 'Stomps twice. Each one shoves your rival’s stack up a row.', against: 'Stomps twice. Each one shoves your stack up a row.', hit: 'Stomp!', bar: 'Next stomp', color: '#cfe6ff', deep: '#2a4a7a' },
  chameleon: { name: 'Chameleon', about: `Your rival’s blocks keep changing color for ${sec(SHIFT_TICKS)} seconds.`, against: `Your blocks keep changing color for ${sec(SHIFT_TICKS)} seconds.`, hit: 'Chameleon!', bar: 'Changing', color: '#ff9ae8', deep: '#7a1f8c' },
  roll: { name: 'Roll', about: 'Flips your rival’s whole board upside down, then back.', against: 'Flips your whole board upside down, then back.', hit: 'Roll!', bar: 'Rolling', color: '#e2ff7a', deep: '#3f5a12' },
  roar: { name: 'ROAR', about: `Your rival’s hands shake. Only one swap a second for ${sec(ROAR_TICKS)} seconds.`, against: `Your hands shake. Only one swap a second for ${sec(ROAR_TICKS)} seconds.`, hit: 'ROAR!', bar: 'Terrified', color: '#ffb02e', deep: '#8c1a1a' },
};
export const abilityOf = (id) => ABILITIES[who(id).ability] || null;
// For a Match: what the characters on boards 0 and 1 can do.
export const abilitiesOf = (ids) => ids.map((id) => who(id).ability || null);

