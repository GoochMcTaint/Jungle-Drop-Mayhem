// Raise this whenever game rules or messages change: both sides must simulate identically.
export const PROTOCOL = 109;

// Buttons travel a few ticks at a time, because the envelope around a message is far bigger than what is in it.
// With nothing pressed, which is most of the time, a message is just the number of ticks. Otherwise it lists each tick's buttons.
export const BATCH = 3, BATCH_MAX = 32;
export const pack = (list) => (list.some(Boolean) ? list : list.length);
export function unpack(m) {
  if (Number.isInteger(m) && m > 0 && m <= BATCH_MAX) return Array(m).fill(0);
  return Array.isArray(m) && m.length && m.length <= BATCH_MAX ? m : null;
}
