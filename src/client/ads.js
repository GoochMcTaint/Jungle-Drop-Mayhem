// When an ad may play. Only the Google Play app has any: DroidAds is android/play/java/game/droprumble/Extras.java.
// An ad comes on the way out of the results screen, never before or during a match:
//   Story and Adventure: after a lost battle, and after the win that leads to the final boss
//   Blitz and Versus: after any game
const MINUTE = 60000;
export const GAP = { campaign: 3 * MINUTE, run: 3 * MINUTE, blitz: 3 * MINUTE, versus: 5 * MINUTE };

// mode: a key of GAP. won: whether the battle was. boss: the final boss is next. last: when an ad last played, 0 for never.
export function adDue({ mode, won, boss, last, now }) {
  if (!GAP[mode] || ((mode === 'campaign' || mode === 'run') && won && !boss)) return false;
  return Math.abs(now - last) >= GAP[mode]; // abs: a clock that was set back does not stop them for good
}
