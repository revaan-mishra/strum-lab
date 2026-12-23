import type { Event, Note, Song } from "./engine";
import { fingerSteps, letRing, type Picking } from "./fingerstyle.ts";
export const PPQ = 960;
export type Stroke = {
  tick: number;
  end: number;
  dir: "p" | "d" | "u" | "x";
  hits: Note[];
  index: number;
  accent: boolean;
  spread: number;
  /** A picked note the hand plays on its way back up. */
  up?: boolean;
  /** Played with the thumb and fingers instead of a pick. */
  fingers?: boolean;
  /** The hand holds no pick here, even when it brushes a chord. */
  bare?: boolean;
  /** When each hit stops sounding, if that differs from the written length. */
  ends?: number[];
  /** Strings sounded by a hammer-on, pull-off or slide. */
  slurs?: number[];
};
type Click = { tick: number; accent: boolean; sub: boolean };
export type Move = { start: number; end: number; index: number };
const clamp = (x: number, l: number, h: number) => Math.max(l, Math.min(h, x));
export function clockFor(song: Song, rate = 1) {
  if (!Number.isFinite(rate) || rate <= 0)
    throw Error("Check the playback speed.");
  const marks = [{ tick: 0, bpm: song.speed, sec: 0 }];
  for (const p of song.tempos || []) {
    const last = marks.at(-1)!;
    const sec =
      last.sec + ((p.tick - last.tick) * 60) / (last.bpm * PPQ * rate);
    marks.push({ ...p, sec });
  }
  function secondsAt(tick: number) {
    const p = marks.findLast((q) => q.tick <= tick) || marks[0];
    return p.sec + ((tick - p.tick) * 60) / (p.bpm * PPQ * rate);
  }
  function tickAt(seconds: number) {
    const p = marks.findLast((q) => q.sec <= seconds) || marks[0];
    return p.tick + ((seconds - p.sec) * p.bpm * PPQ * rate) / 60;
  }
  return { secondsAt, tickAt };
}
export function beatAt(song: Song, tick: number) {
  const meter = song.signatures?.findLast((m) => m.tick <= tick);
  const count = meter?.meter || song.meter || 4,
    unit = 3840 / (meter?.denominator || song.denominator || 4);
  const pos = tick - (meter?.tick ?? song.pickup ?? 0);
  const size = unit * count,
    phase = ((pos % size) + size) % size;
  return {
    count,
    unit,
    phase,
    beat: Math.floor(phase / unit),
    bar: 1 + Math.floor(pos / size),
  };
}
// The beats to count before playing from here: at least a bar, and never too short to
// get a hand on the guitar. Starting inside a bar, the numbers lead up to that beat.
export function countIn(song: Song, tick: number, gap: number, least = 1.6) {
  const { count, unit, phase, beat } = beatAt(song, tick),
    inside = (phase % unit) / unit;
  let beats = count;
  while (beats * gap < least) beats += count;
  return Array.from({ length: beats }, (_, i) => {
    const back = beats - i - (inside ? 1 : 0),
      at = (((beat - back) % count) + count) % count;
    // Seconds before the first note, and the number to say.
    return { before: (back + inside) * gap, say: at + 1 };
  });
}
// Tick of every bar line, following pickups and meter changes.
export function barStarts(song: Song, total: number) {
  const out: number[] = [];
  for (let t = 0; t < total; ) {
    const { unit, count, phase } = beatAt(song, t);
    if (phase === 0) out.push(t);
    const next = t + unit * count - phase;
    t = Math.min(next, song.signatures?.find((m) => m.tick > t)?.tick ?? next);
  }
  return out;
}
export function compile(
  song: Song,
  events: Event[],
  pattern = "Score",
  from = 0,
  to = events.at(-1)!.tick + events.at(-1)!.duration,
  rate = 1,
  picking: Picking = "Auto",
) {
  const { secondsAt, tickAt } = clockFor(song, rate);
  const fingers =
    pattern === "Score"
      ? fingerSteps(events, picking)
      : events.map(() => false);
  const strokes: Stroke[] = [],
    clicks: Click[] = [],
    moves: Move[] = [],
    byEvent: Stroke[][] = events.map(() => []);
  const lastRelease = new Map<number, Stroke>();
  let prevAttack = -Infinity;
  for (let index = 0; index < events.length; index++) {
    const e = events[index],
      end = e.tick + e.duration,
      sorted = [...e.notes].sort((a, b) => a.s - b.s);
    if (e.tick >= to) break;
    if (end <= from) continue;
    const before = events[index - 1];
    if (
      before &&
      e.tick > from &&
      sorted.length &&
      (e.name !== before.name ||
        e.notes.length !== before.notes.length ||
        e.notes.some(
          (n, j) => n.s !== before.notes[j]?.s || n.f !== before.notes[j]?.f,
        ))
    ) {
      const deadline = secondsAt(e.tick);
      const window = Math.min(
        0.32,
        (deadline - secondsAt(before.tick)) * 0.42,
        Math.max(0, deadline - prevAttack - 0.019),
      );
      moves.push({
        start: Math.max(from, tickAt(deadline - window)),
        end: e.tick,
        index,
      });
    }
    if (!sorted.length) continue;
    const push = (
      tick: number,
      dir: Stroke["dir"],
      hits: Note[],
      accent = false,
      until = end,
    ) => {
      if (tick < from || tick >= Math.min(end, to) || !hits.length) return;
      const bare = fingers[index] && dir === "p";
      // Four or more strings under bare fingers are rolled from the thumb up.
      const spread =
        dir === "u"
          ? 0.008
          : dir === "d" || (bare && hits.length > 3)
            ? 0.012
            : 0;
      const span = Math.abs(hits[0].s - hits.at(-1)!.s);
      const a: Stroke = {
        tick,
        dir,
        hits,
        index,
        accent,
        end: Math.min(to, until),
        spread: Math.min(
          spread,
          ((secondsAt(Math.min(end, to)) - secondsAt(tick)) * 0.72) /
            Math.max(1, span),
        ),
      };
      if (fingers[index]) a.bare = true;
      if (bare) {
        a.fingers = true;
        const last = events[index - 1];
        if (last && /\b(legato|slide)\b/.test(last.tech || ""))
          a.slurs = hits
            .filter((n) => last.notes.some((m) => m.s === n.s && m.f !== n.f))
            .map((n) => n.s);
      }
      for (const n of hits) {
        const prior = lastRelease.get(n.s);
        if (prior && prior.end > tick && prior.hits.length === 1)
          prior.end = tick;
        lastRelease.set(n.s, a);
      }
      strokes.push(a);
      byEvent[index].push(a);
      prevAttack = secondsAt(tick) + a.spread * span;
    };
    const authored = song.parts?.[index];
    if (pattern === "Score" && authored) {
      for (const note of authored) {
        const hits = note.strings
          .map((s) => sorted.find((n) => n.s === s))
          .filter(Boolean) as Note[];
        push(
          e.tick + note.at,
          note.dir,
          hits,
          !!note.accent,
          e.tick + note.at + note.length,
        );
      }
      continue;
    }
    const seq =
      pattern === "Score"
        ? song.patterns?.[index]
        : pattern === "Groove"
          ? "d-du-udu"
          : undefined;
    if (!seq || sorted.length === 1) {
      const marks = e.tech?.split(" ") || [];
      const dir: Stroke["dir"] = marks.includes("mute")
        ? "x"
        : marks.includes("u")
          ? "u"
          : marks.includes("d")
            ? "d"
            : sorted.length === 1 || e.name === "Stack"
              ? "p"
              : "d";
      let until = end;
      if (marks.includes("ring")) {
        // Ring on until the string is played again, for at most four beats.
        until = e.tick + Math.max(e.duration, 3840);
        for (let j = index + 1; events[j]?.tick < until; j++)
          if (events[j].notes.some((n) => sorted.some((m) => m.s === n.s)))
            until = events[j].tick;
      } else if (marks.includes("pm"))
        until = Math.min(end, e.tick + Math.max(120, e.duration * 0.6));
      push(
        e.tick,
        dir,
        dir === "u" ? sorted.slice().reverse() : sorted,
        !marks.includes("legato") && !(marks.includes("u") && seq == null),
        until,
      );
      continue;
    }
    const unit =
      pattern === "Score" && song.fitPattern
        ? e.duration / seq.length
        : 3840 / seq.length;
    const offset = pattern === "Score" ? 0 : beatAt(song, e.tick).phase % 3840;
    for (
      let j = Math.ceil(offset / unit);
      j * unit < e.duration + offset;
      j++
    ) {
      const dir = seq[j % seq.length];
      if (dir === "-") continue;
      const tick = e.tick + Math.round(j * unit - offset);
      push(
        tick,
        dir as Stroke["dir"],
        dir === "u" ? sorted.slice().reverse() : sorted,
        beatAt(song, tick).phase === 0,
      );
    }
    const line = byEvent[index];
    for (let k = 1; k < line.length; k++) line[k - 1].end = line[k].tick;
  }
  letRing(
    strokes,
    events,
    (i) => fingers[i] || /\bring\b/.test(events[i].tech || ""),
    to,
  );
  // Fast single notes alternate, as a player's wrist would; the beat is down.
  strokes.forEach((a, i) => {
    const last = strokes[i - 1];
    if (!last || a.fingers || a.dir !== "p" || last.dir !== "p") return;
    const { phase, unit } = beatAt(song, a.tick);
    if (
      phase % unit &&
      !last.up &&
      secondsAt(a.tick) - secondsAt(last.tick) < 0.3
    )
      a.up = true;
  });
  for (let t = from; t < to; ) {
    const { unit, phase, count } = beatAt(song, t);
    if (phase % unit === 0)
      clicks.push({
        tick: t,
        accent: phase === 0,
        sub: unit === 480 && count % 3 === 0 && phase % (3 * unit) !== 0,
      });
    const next = t + unit - (phase % unit);
    t = Math.min(next, song.signatures?.find((m) => m.tick > t)?.tick ?? next);
  }
  return {
    strokes,
    byEvent,
    clicks,
    moves,
    secondsAt,
    tickAt,
    from,
    to,
    span: secondsAt(to) - secondsAt(from),
  };
}
export type Score = ReturnType<typeof compile>;
export function moveInto(
  score: Score,
  from: number,
  to: number,
  index: number,
): Move | undefined {
  const last = score.strokes.at(-1);
  if (!last) return;
  const endSec = score.secondsAt(to);
  const available =
    endSec -
    score.secondsAt(last.tick) -
    0.02 -
    last.spread * Math.abs(last.hits[0].s - last.hits.at(-1)!.s);
  return {
    start: Math.max(from, score.tickAt(endSec - clamp(available, 0, 0.3))),
    end: to,
    index,
  };
}
export function symbol(a: Stroke) {
  return a.dir === "p"
    ? a.hits.map((n) => 6 - n.s).join("+")
    : a.dir === "u"
      ? "↑"
      : a.dir === "d"
        ? "↓"
        : "×";
}
export function targets(score: Score, events: Event[]) {
  const onsets: Stroke[] = [];
  for (const a of score.strokes) {
    if (a.dir === "x") continue;
    const last = onsets.at(-1);
    if (last?.tick === a.tick) {
      last.hits.push(...a.hits);
      last.end = Math.max(last.end, a.end);
    } else onsets.push({ ...a, hits: a.hits.slice() });
  }
  return onsets.map((a, i, list) => {
    const e = events[a.index],
      end = Math.min(a.end, list[i + 1]?.tick ?? score.to);
    return {
      ...e,
      name: a.hits.length === 1 ? Music.noteName(a.hits[0].m) : e.name,
      notes: a.hits,
      tick: a.tick,
      duration: end - a.tick,
      beats: (end - a.tick) / PPQ,
      index: a.index,
      atSec: score.secondsAt(a.tick) - score.secondsAt(score.from),
      spanSec: score.secondsAt(end) - score.secondsAt(a.tick),
    };
  });
}
// Each pass starts from the same absolute origin. Never reset the audio cursor from a paint callback.
export function scheduler(
  score: Score,
  origin: number,
  loop: boolean,
  onHit: (a: Stroke, t: number, until: number, ends?: number[]) => void,
  onClick: (a: Click, t: number) => void,
) {
  if (!(score.span > 0)) throw Error("Choose a longer passage.");
  let pass = 0,
    hit = 0,
    click = 0;
  const base = score.secondsAt(score.from);
  return (now: number) => {
    const horizon = now + 0.13;
    if (loop && now > origin + (pass + 1) * score.span) {
      pass = Math.floor((now - origin) / score.span);
      hit = click = 0;
    }
    while (loop || pass === 0) {
      const start = origin + pass * score.span,
        when = (tick: number) => start + score.secondsAt(tick) - base;
      if (start > horizon) return;
      while (
        hit < score.strokes.length &&
        when(score.strokes[hit].tick) <= horizon
      ) {
        const a = score.strokes[hit++],
          t = when(a.tick);
        if (t >= now - 0.035)
          onHit(a, Math.max(now, t), when(a.end), a.ends?.map(when));
      }
      while (
        click < score.clicks.length &&
        when(score.clicks[click].tick) <= horizon
      ) {
        const a = score.clicks[click++],
          t = when(a.tick);
        if (t >= now - 0.035) onClick(a, Math.max(now, t));
      }
      if (!loop || start + score.span > horizon) return;
      pass++;
      hit = click = 0;
    }
  };
}
// The strings being played at a tick, and the ones the picking hand goes to next.
// When both are the same string, it turns from now to next halfway through the note.
export type Cue = {
  now: number[];
  next: number[];
  key: string;
  ahead?: number; // When the next stroke starts.
  skip: number[]; // Strings a strum leaves out.
};
export function cueAt(
  score: Pick<Score, "strokes">,
  tick: number,
  last = Infinity,
  first?: number,
): Cue {
  const { strokes } = score;
  let a = 0,
    b = strokes.length;
  while (a < b) {
    const mid = (a + b) >> 1;
    if (strokes[mid].tick <= tick) a = mid + 1;
    else b = mid;
  }
  const playing = strokes[a - 1],
    ahead =
      strokes[a] && strokes[a].tick < last
        ? strokes[a]
        : first === undefined
          ? undefined
          : strokes.find((s) => s.tick >= first);
  const sounding = playing && tick < playing.end ? playing : undefined;
  // A full strum needs no aiming, so only plucked strings are announced.
  const next = ahead && ahead.hits.length < 4 ? ahead.hits.map((n) => n.s) : [];
  const until = ahead && ahead.tick > tick ? ahead.tick : playing?.end;
  const late = sounding && tick - sounding.tick > (until! - sounding.tick) / 2;
  // A strum lights no strings: what matters is which ones it leaves out.
  const strum = sounding && sounding.hits.length > 3 && sounding.dir !== "p";
  const skip = strum
    ? [0, 1, 2, 3, 4, 5].filter((s) => !sounding.hits.some((n) => n.s === s))
    : [];
  const now =
    sounding && !strum
      ? sounding.hits.map((n) => n.s).filter((s) => !late || !next.includes(s))
      : [];
  const then = next.filter((s) => !now.includes(s));
  return {
    now,
    next: then,
    key: [now, then, skip].join("|"),
    ahead: ahead?.tick,
    skip,
  };
}
