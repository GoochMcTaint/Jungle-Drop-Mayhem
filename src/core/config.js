// Every gameplay number lives here. The engine runs at a fixed 60 ticks/second.
export const TICKS_PER_SECOND = 60;
// Six wide, so that a tile on a phone is about as big as a fingertip, and as tall as the screen allows at that size.
export const COLS = 6;
export const ROWS = 13;
export const HIDDEN_ROWS = 4; // space above the visible board where garbage enters
export const START_ROWS = 4;
export const MATCH_MIN = 3; // blocks in a line needed to clear

export const COLORS = ['red', 'blue', 'yellow', 'green']; // gorilla, bird, snake, frog

export const SWAP_TICKS = 4;
export const FALL_TICKS = 2; // per row
export const GARBAGE_FALL_TICKS = 2; // per row

// What happens between a match and the fall, in ticks.
//   flash: matched blocks blink.  face: they hold a surprised face.  pop: gap between blocks
//   popping one by one.  hover: blocks above hang in the air before dropping.
//   stonePop: the same gap for stone turning into blocks (stoneMax caps the total).
// 'classic' follows the rhythm of the SNES game and leaves time to build chains by hand.
// 'quick' is the original Stack Clash rule: everything vanishes in 0.083 s.
export const TIMINGS = {
  classic: { flash: 28, face: 9, pop: 7, hover: 9, stonePop: 4, stoneMax: 96 },
  quick: { flash: 5, face: 0, pop: 0, hover: 0, stonePop: 0, stoneMax: 0 },
};
export const RULES = { timing: 'classic' }; // <- change to 'quick' to go back

export const COUNTDOWN_TICKS = 150; // 3, 2, 1: nothing moves yet

// Stop time: combos and chains hold the stack still. Raising by hand cancels it.
export const DANGER_ROWS = 3; // this close to the top counts as danger
export const DANGER_STOP = 2; // stops last this many times longer in danger
export const comboStop = (n) => (n <= 3 ? 0 : Math.min(120, 30 + (n - 4) * 15));
export const chainStop = (links) => Math.min(200, 40 + links * 25);

// Stack rise: ticks per row, one entry per LEVEL_TICKS of match time.
export const LEVEL_TICKS = 15 * TICKS_PER_SECOND;
export const BLITZ_STEP = 12 * TICKS_PER_SECOND; // Blitz gets a level faster this often instead, and goes on past TOP_LEVEL
export const RISE_PERIODS = [588, 511, 441, 381, 329, 284, 246, 214, 186, 162, 141, 123, 106, 92, 80, 70, 62, 56];
export const TOP_LEVEL = 11; // as fast as a battle gets. Levels count from 0
export const RISE_UNITS = 100000; // integer sub-row units, so there is no float drift
export const RAISE_STEP = Math.ceil(RISE_UNITS / 12); // manual raise: one press lifts one full row in 12 ticks
export const TOP_GRACE_TICKS = 180; // time to recover once the stack touches the top, or stone lands above it

// Attacks. Points from one combo/chain are added up, then shaped into ONE garbage block.
export const GARBAGE_MAX_W = COLS;
export const GARBAGE_MAX_H = 2;
export const GARBAGE_MIN_W = 3;
export const GARBAGE_DELAY_TICKS = 60;
export const comboPoints = (n) => (n <= MATCH_MIN ? 0 : Math.min(8, n - 1)); // 4 blocks -> 3, 5 -> 4 ...
export const CHAIN_POINTS = 4; // for each link after the first

// Score: 100 for 3 blocks, 200 for 4, 300 for 5 ... times a multiplier that takes off as a chain grows.
// Links past the end of the list double each time. It never affects play.
const CHAIN_MULT = [1, 4, 12, 32, 80, 200, 500, 1000, 2000, 4000];
export const chainMult = (chain) => (chain <= CHAIN_MULT.length ? CHAIN_MULT[Math.max(1, chain) - 1] : CHAIN_MULT.at(-1) * 2 ** (chain - CHAIN_MULT.length));
export const matchScore = (n, chain = 1) => (n - MATCH_MIN + 1) * 100 * chainMult(chain);

// Shoves: big combos and long chains also push the rival's stack up, whole rows at a time.
export const comboPush = (n) => (n < 5 ? 0 : n < 7 ? 1 : n < 9 ? 2 : 3); // 5 or 6 blocks -> 1 row, 7 or 8 -> 2, 9 or more -> 3
export const chainPush = (link) => (link >= 4 && link % 3 === 1 ? 1 : 0); // a row at 4, 7, 10 links ...
export const PUSH_MAX = 3; // from one combo or chain
export const PUSH_DELAY_TICKS = 90; // warning time
export const PUSH_ROW_TICKS = 24;

// A short stack refills fast, so nobody can empty the board and coast.
export const LOW_ROWS = 4; // refill whenever the stack is shorter than this
export const LOW_ROW_TICKS = 40;

// What Adventure perks can change, on one board. These are the plain rules; see src/shared/perks.js.
// bombW, bombH: how far a blast reaches from its middle.  links: extra links when scoring a chain.
// ward: stones blocked.  heavy: extra attack points.  double: attacks count twice.  rise, score: percent.
// luck: 1 or 2 for more power-ups.  encore: percent chance to keep one.  eater: stone blocks broken for a free one.
// bond: a color; every bondEvery-th match with it adds BOND_STONE attack points.  stand: extra attack points in danger.
// patience: ticks without raising for each extra attack point on the next chain.
export const MODS = { bombW: 1, bombH: 1, links: 0, ward: 0, heavy: 0, double: false, rise: 100, score: 100, luck: 0, encore: 0, ballTicks: 300, ballBlocks: 10, eater: 0, bond: -1, bondEvery: 0, stand: 0, patience: 0 };
export const BOND_STONE = 3;
export const PATIENCE_MAX = 8; // most points it can store

// Power-ups arrive as special blocks in the rising rows. A match beside one collects it.
// In the grid their color is POWER_BASE + their place in this list; they never match each other.
export const POWERS = ['freeze', 'bomb', 'scramble', 'surge', 'vine', 'colorblind', 'pinball', 'petrify'];
export const COMMON_POWERS = 7; // the ones anybody can find. Petrify belongs to the boss.
export const PETRIFY_MAX = 3, PETRIFY_GAP = 480; // at most this many in a battle, and never closer together than 8 seconds
export const POWER_BASE = 10;
export const POWER_ROWS = [2, 4]; // a power-up arrives every 1 to 3 new rows
export const POWER_FLIGHT_TICKS = 30; // from pressing the button to hitting the rival: a warning
export const FREEZE_TICKS = 60; // 1 second without swapping
export const SCRAMBLE_TICKS = 42; // blocks are locked while they spin
export const SURGE_TICKS = 300; // 5 seconds
// A surge rises one row per SURGE_ROW_TICKS, or SURGE_SPEED times the normal speed if that is
// faster, and does not stop for clears, falls or stop time: about 3 rows in 5 seconds.
export const SURGE_SPEED = 1.2;
export const SURGE_ROW_TICKS = 97;
export const BOMB_FUSE_TICKS = 42;
export const COLORBLIND_TICKS = 360; // 6 seconds
// Pinball: whichever runs out first, then it fades. Positions are whole numbers, BALL_UNIT to a block.
export const PINBALL_TICKS = MODS.ballTicks; // 5 seconds
export const PINBALL_BLOCKS = MODS.ballBlocks;
export const PINBALL_FADE = 48;
export const BALL_UNIT = 1024;
export const BALL_RADIUS = 370;

// Character abilities. Matches fill a meter, bigger ones much faster, and a full meter lets the player set the ability off.
// None of them use up a power-up. Which character has which is in the cast file of the theme.
// The stronger an ability, the more it takes to fill its meter. Tuned with thousands of simulated battles.
export const ABILITY_COST = { nap: 82, sticky: 235, tricky: 285, flap: 200, stomp: 142, chameleon: 250, roll: 126, roar: 82 };
export const abilityCharge = (size, link) => size + (size - MATCH_MIN) * 3 + (link - 1) * 4;
export const ABILITY_DRIP_TICKS = 90; // one point also comes with time, so slow players see theirs too
export const ABILITY_REST_TICKS = 1800; // the meter cannot be full again for 30 seconds after it was used
export const ABILITY_FLIGHT_TICKS = 48; // warning time
export const NAP_TICKS = 120; // asleep: nothing works at all
export const GOO_TILES = 8; // each takes one try to pull free, and a second to move
export const FLAP_TICKS = 120; // a long scramble
export const STOMPS = 2, STOMP_WINDUP = 40, STOMP_GAP = 150; // rows forced up one at a time, ticks before the first, and between one row settling and the next stomp
export const SHIFT_TICKS = 300, SHIFT_EVERY = 30; // colors change every half second
export const ROLL_FLIP = 90, ROLL_REST = 30, ROLL_TICKS = ROLL_FLIP * 2 + ROLL_REST; // the board flips over, rests upside down and flips back. Only how it looks and is touched changes
export const ROAR_TICKS = 180, ROAR_GAP = 60; // shaking hands: only one swap a second

// Input is one number per tick: small, replayable and network friendly. RAISE, POWER and SPECIAL are bits. A swap is a
// bit plus the tile that is dragged and where to. The row is counted from the first row ever raised, not from the
// floor, so a drag still means the same tile if the stack rises before it arrives (online play adds a short delay).
export const BTN = { SWAP: 1, RAISE: 2, POWER: 4, SPECIAL: 8 };
export const LEFT = 0, RIGHT = 1, UP = 2, DOWN = 3; // dir ^ 1 is the opposite way
export const BTN_MASK = (1 << 13) - 1;
export const drag = (board, x, y, dir) => BTN.SWAP | x << 4 | (y - board.rowsRisen & 15) << 7 | dir << 11;
export const dragged = (board, bits) => ({ x: bits >> 4 & 7, y: (bits >> 7) + board.rowsRisen & 15, dir: bits >> 11 & 3 });
