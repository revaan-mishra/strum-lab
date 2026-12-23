import type { Event, Note } from "./engine";
import type { Stroke } from "./performance";

export type Picking = "Auto" | "Fingers" | "Pick";
const BEAT = 960;

// Two or more strings plucked together with untouched strings between them. A
// pick would hit the strings in the middle, so this needs a thumb and a finger.
const pinched = (e: Event) => {
  const s = e.notes.map((n) => n.s).sort((a, b) => a - b);
  return s[0] <= 2 && s.some((v, i) => i > 0 && v - s[i - 1] > 2);
};
const marked = (e: Event, tech: RegExp) => tech.test(e.tech || "");

/** Which steps are played with the bare fingers. Decided section by section. */
export function fingerSteps(
  events: Event[],
  picking: Picking = "Auto",
): boolean[] {
  if (picking !== "Auto") return events.map(() => picking === "Fingers");
  const judge = (list: Event[]) => {
    const sounded = list.filter((e) => e.notes.length);
    if (sounded.length < 8) return null;
    let pinches = 0,
      crossings = 0,
      struck = 0;
    sounded.forEach((e, i) => {
      if (pinched(e)) pinches++;
      if (
        marked(e, /\b(d|u|pm|mute)\b/) ||
        (e.notes.length > 1 && e.name !== "Stack")
      )
        struck++;
      const last = sounded[i - 1];
      if (!last) return;
      const from = last.notes.map((n) => n.s),
        to = e.notes.map((n) => n.s);
      // The part keeps moving between the bass strings and the treble strings.
      if (
        (Math.min(...from) <= 2 && Math.max(...to) >= 3) ||
        (Math.max(...from) >= 3 && Math.min(...to) <= 2)
      )
        crossings++;
    });
    const n = sounded.length;
    return (
      struck / n < 0.3 &&
      ((pinches / n >= 0.05 && crossings / n >= 0.35) || pinches / n >= 0.25)
    );
  };
  const whole = judge(events);
  const blocks: { size: number; bare: boolean }[] = [];
  // Blocks of about eight bars, so a picked solo in a fingerstyle song stays picked.
  for (let i = 0; i < events.length; ) {
    let j = i;
    while (j < events.length && events[j].tick < events[i].tick + 32 * BEAT)
      j++;
    const here = judge(events.slice(i, j)) ?? whole ?? false;
    blocks.push({ size: j - i, bare: here });
    i = j;
  }
  // One short block that disagrees with both neighbours is noise.
  const out = blocks.flatMap(({ size, bare }, i) => {
    const before = blocks[i - 1]?.bare,
      after = blocks[i + 1]?.bare;
    const value = before !== undefined && before === after ? before : bare;
    return Array<boolean>(size).fill(value);
  });
  const share = out.filter(Boolean).length / Math.max(1, out.length);
  return share > 0.6
    ? out.map(() => true)
    : share < 0.12
      ? out.map(() => false)
      : out;
}

/**
 * Tab gives one length per step, but a fingerpicked string keeps sounding while
 * others are played. Give every string its own release: when it is played
 * again, when the fretting finger has to leave, or when the harmony moves on.
 */
export function letRing(
  strokes: Stroke[],
  events: Event[],
  rings: (index: number) => boolean,
  limit: number,
) {
  strokes.forEach((a, i) => {
    if (a.dir === "x" || !rings(a.index)) return;
    const e = events[a.index],
      printed = marked(e, /\bring\b/);
    if (marked(e, /\bpm\b/)) return;
    a.ends = a.hits.map((n) => {
      let until = Math.max(a.end, a.tick + 4 * BEAT);
      for (let j = i + 1; j < strokes.length && strokes[j].tick < until; j++) {
        const b = strokes[j];
        if (b.tick === a.tick) continue;
        if (
          b.dir === "x" ||
          b.hits.some((m) => m.s === n.s) ||
          mustLift(n, b)
        ) {
          until = b.tick;
          break;
        }
        // Printed "let ring" overrides these two musical guesses.
        if (printed || b.tick < a.end) continue;
        const next = events[b.index];
        if (
          (e.over && next.over && next.over !== e.over) ||
          (a.hits.length === 1 && b.hits.length === 1 && steps(n, b.hits[0]))
        ) {
          until = b.tick;
          break;
        }
      }
      return Math.min(until, limit);
    });
  });
}
/** The hand cannot reach the new note and keep holding this one. */
const mustLift = (n: Note, b: Stroke) =>
  n.f > 0 && b.hits.some((m) => m.f > 0 && Math.abs(m.f - n.f) > 4);
/** A tune moving by step across two strings: let one note go before the next. */
const steps = (n: Note, m: Note) =>
  n.m !== m.m && Math.abs(n.m - m.m) <= 2 && n.s > 2 && m.s > 2;

export type Pluck = { at: number; s: number };
/** One entry per digit: where it last plucked, and what it plucks next. */
export type Digit = { s: number; since: number; next: number; until: number };
const HOME = [1, 3, 4, 5];

/**
 * Share the strings out as a fingerstyle player does: the thumb takes the three
 * bass strings; index, middle and ring take one treble string each.
 */
export function digits(
  strokes: Stroke[],
  secondsAt: (tick: number) => number,
  /** Length of one lap in seconds when the passage repeats. */
  lap = 0,
) {
  const lines: Pluck[][] = [[], [], [], []];
  for (const a of strokes) {
    if (!a.bare) continue;
    const used = new Set<number>(),
      sorted = [...a.hits].sort((x, y) => x.s - y.s);
    for (const n of sorted) {
      let digit = n.s < 3 ? 0 : n.s - 2;
      // A second bass string at the same moment goes to a free finger.
      if (used.has(digit) && n.s < 3)
        digit =
          [1, 2, 3].find(
            (d) => !used.has(d) && !sorted.some((m) => m.s === d + 2),
          ) ?? 0;
      if (used.has(digit)) continue;
      used.add(digit);
      if (a.slurs?.includes(n.s)) continue;
      lines[digit].push({
        at: secondsAt(a.tick) + Math.abs(n.s - a.hits[0].s) * a.spread,
        s: n.s,
      });
    }
  }
  return (sec: number, again = false): Digit[] =>
    lines.map((line, d) => {
      let lo = 0,
        hi = line.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (line[mid].at <= sec) lo = mid + 1;
        else hi = mid;
      }
      // Around a loop, the last pluck leads straight into the first.
      const shift = (p: Pluck | undefined, by: number) =>
        p && { s: p.s, at: p.at + by };
      const last =
          line[lo - 1] || (lap && again ? shift(line.at(-1), -lap) : undefined),
        next = line[lo] || (lap ? shift(line[0], lap) : undefined);
      return {
        s: last?.s ?? next?.s ?? HOME[d],
        since: last ? sec - last.at : Infinity,
        next: next?.s ?? last?.s ?? HOME[d],
        until: next ? next.at - sec : Infinity,
      };
    });
}
