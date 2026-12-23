// Which string is this? The expected one, unless the note is clearly another. A slack
// string can sound close to its lower neighbour, and calling it that would tell the
// player to loosen it further.
export function nearString(
  pitch: number,
  targets: number[],
  expected: number,
  tuned: number[],
) {
  const away = (i: number) => Math.abs(pitch - targets[i]);
  const best = targets.reduce((b, _, i) => (away(i) < away(b) ? i : b), 0);
  return away(best) < (tuned.includes(best) ? 0.5 : 1.5) ? best : expected;
}
