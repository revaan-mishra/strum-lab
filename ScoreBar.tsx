import React from "react";
import type { Event, Song } from "./engine";
import { beatAt, Score, symbol } from "./performance";

export function instruction(now: Event, next?: Event) {
  if (!now.notes.length) return "Rest. Let the strings go quiet.";
  if (!next) return "Let the last notes ring, then release.";
  if (now.name === "Am" && next.name === "C")
    return "Keep index on B1 and middle on D2. Move ring from G2 to A3.";
  if (now.name === "D" && next.name === "A")
    return "Hold D through the last stroke. Line up index, middle and ring on D2, G2 and B2. Start on open A.";
  if (next.name === now.name) return "Keep your grip and follow the count.";
  if (next.name === "D") return "Start on open D. Skip low E and A.";
  if (next.name === "Em")
    return "Index on A2, middle on D2. Start on low E and play all six strings.";
  if (next.name === "C")
    return "Ring on A3, middle on D2, index on B1. Skip low E.";
  if (next.name === "F")
    return "Lay index across fret 1. Ring on A3, pinky on D3, middle on G2.";
  if (!next.notes.length) return "Release pressure for the rest.";

  const guide = GuitarMotion.guide(next);
  const n = next.notes[0],
    g = guide[n.s];
  const tip = n.f
    ? (g.detail ? g.detail + " on " : "") + g.string + ", fret " + n.f
    : "open " + g.string;
  return (
    "Start " +
    next.name +
    " on " +
    tip +
    (n.s > 0
      ? ". Skip " + n.s + (n.s === 1 ? " bass string." : " bass strings.")
      : ".")
  );
}
export const ScoreBar = React.memo(function ScoreBar({
  song,
  event: e,
  score,
  index: i,
  active,
  tick,
  dim,
  select,
  drag,
}: {
  song: Song;
  event: Event;
  score: Score;
  index: number;
  active: boolean;
  tick: number;
  dim: boolean;
  select: (i: number, range?: number) => void;
  drag: { start?: number; ignore?: boolean };
}) {
  const line = score.byEvent[i],
    { unit, phase } = beatAt(song, e.tick);
  const step = unit >= 960 ? unit / 2 : unit;
  const position = (t: number) => ({
    left: (100 * (t - e.tick)) / e.duration + "%",
  });
  const rhythm =
    e.notes.length > 1 &&
    e.name !== "Stack" &&
    !line.some((a) => a.dir === "p") &&
    (!song.parts ||
      !song.parts.some((bar) => bar.some((a) => a.dir === "p")) ||
      line.length > 1);
  const counts = [],
    ghosts = [];
  const activeTicks = new Set(line.map((a) => a.tick));
  for (let j = (step - (phase % step)) % step; j < e.duration; j += step) {
    const b = beatAt(song, e.tick + j);
    if (rhythm && !activeTicks.has(e.tick + j) && line.length > 1)
      ghosts.push(
        <span className="air" key={j} style={position(e.tick + j)}>
          {b.phase % unit ? "↑" : "↓"}
        </span>,
      );
    counts.push(
      <span key={j} style={position(e.tick + j)}>
        {b.phase % unit ? "&" : b.beat + 1}
      </span>,
    );
  }
  const slots = new Map(line.map((a) => [a.tick, a]));
  const label = Array.from(slots.values()).map((a) =>
    a.dir === "p"
      ? "pick string " + symbol(a)
      : a.dir === "u"
        ? "up"
        : a.dir === "x"
          ? "mute"
          : "down",
  );
  return (
    <button
      id={"tab" + i}
      aria-current={active ? "step" : undefined}
      aria-label={
        e.name +
        ", step " +
        (i + 1) +
        ", " +
        (label.join(", ") || (e.notes.length ? "hold" : "rest"))
      }
      className={
        "tab scoreBar " + (active ? "selected " : "") + (dim ? "dim" : "")
      }
      style={{
        minWidth: Math.max(76, e.beats * 104, 34 * slots.size),
      }}
      onPointerDown={(ev) => {
        drag.start = i;
        drag.ignore = false;
        if (ev.currentTarget.hasPointerCapture(ev.pointerId))
          ev.currentTarget.releasePointerCapture(ev.pointerId);
      }}
      onPointerUp={() => {
        if (drag.start != null && drag.start !== i) {
          select(i, drag.start);
          drag.ignore = true;
        }
        drag.start = undefined;
      }}
      onClick={(ev) => {
        if (!drag.ignore) select(i, ev.shiftKey ? -1 : undefined);
        drag.ignore = false;
      }}
    >
      <b>{e.name}</b>
      {rhythm ? (
        <section className="rhythmSlots">
          <em>
            {ghosts}
            {line.map((a) => (
              <span
                className={
                  (a.accent ? "accent " : "") +
                  (active && tick >= a.tick && tick - a.tick < 240 ? "hit" : "")
                }
                key={a.tick}
                style={position(a.tick)}
              >
                {symbol(a)}
              </span>
            ))}
          </em>
          <em className="counts">{counts}</em>
        </section>
      ) : (
        <section className="gridNotes">
          {[5, 4, 3, 2, 1, 0].map((s) => (
            <div key={s}>
              {line.map((a, k) => {
                const hit = a.hits.find((n) => n.s === s);
                return hit ? (
                  <span key={k} style={position(a.tick)}>
                    {a.dir === "x" ? "×" : hit.f}
                  </span>
                ) : null;
              })}
            </div>
          ))}
          {!slots.size && <small>{e.notes.length ? "Hold" : "Rest"}</small>}
          <em className="counts">{counts}</em>
        </section>
      )}
    </button>
  );
});
export function actionAt(line: Score["strokes"], tick: number, event: Event) {
  if (!event.notes.length) return "Rest";
  const a = line.findLast((a) => a.tick <= tick);
  if (!a || a.end <= tick) return "Hold";
  if (tick - a.tick > 320) return "Let ring";
  return a.dir === "p"
    ? "Pick " +
        a.hits
          .map((n) => ["low E", "A", "D", "G", "B", "high E"][n.s])
          .join(" + ")
    : a.dir === "u"
      ? "↑ Up"
      : a.dir === "x"
        ? "Mute"
        : "↓ Down";
}
