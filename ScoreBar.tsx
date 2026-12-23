import React from "react";
import type { Event, Song } from "./engine";
import { beatAt, Score, symbol } from "./performance";

type Line = Score["byEvent"][number];
const PIXELS_PER_BEAT = 104;

// A strummed chord shows arrows. Everything else shows numbers on six lines.
export const isStrummed = (song: Song, e: Event, line: Line) =>
  e.notes.length > 1 &&
  (e.name !== "Stack" || (!!e.chord && line.length > 1)) &&
  !line.some((a) => a.dir === "p") &&
  (!song.parts ||
    !song.parts.some((bar) => bar.some((a) => a.dir === "p")) ||
    line.length > 1);
export const barWidth = (song: Song, e: Event, line: Line) =>
  Math.round(
    isStrummed(song, e, line)
      ? Math.max(76, e.beats * PIXELS_PER_BEAT, 34 * line.length)
      : Math.max(30, e.beats * PIXELS_PER_BEAT, 26 * line.length),
  );

const marks: [RegExp, string, string][] = [
  [/bend/, "bend", "↗"],
  [/slide/, "slide", "/"],
  [/legato|hammer|pull/, "hammer-on or pull-off", "⌒"],
  [/vibrato/, "vibrato", "∿"],
  [/\bpm\b|palm/, "palm mute", "PM"],
];

export const ScoreBar = React.memo(function ScoreBar({
  song,
  event: e,
  line,
  index: i,
  active,
  next,
  ahead,
  tick,
  dim,
  label,
  bars,
  width,
  select,
  drag,
}: {
  song: Song;
  event: Event;
  line: Line;
  index: number;
  active: boolean;
  next: boolean;
  ahead: number;
  tick: number;
  dim: boolean;
  label: string;
  bars?: { at: number; number: number }[];
  width: number;
  select: (i: number, range?: number) => void;
  drag: { start?: number; ignore?: boolean };
}) {
  const { unit, phase } = beatAt(song, e.tick);
  const step = unit >= 960 ? unit / 2 : unit;
  const position = (t: number) => ({
    left: (100 * (t - e.tick)) / e.duration + "%",
  });
  const rhythm = isStrummed(song, e, line);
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
      <span
        key={j}
        className={b.phase % unit ? "" : "beat"}
        style={position(e.tick + j)}
      >
        {b.phase % unit ? "&" : b.beat + 1}
      </span>,
    );
  }
  // Only the note being played and the very next one are marked.
  const current = active
    ? line.findLastIndex((a) => a.tick <= tick && tick < a.end)
    : -1;
  const techniques = marks.filter(([find]) => find.test(e.tech || ""));
  const spoken = line.map((a) =>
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
      aria-label={[
        label || e.name,
        "step " + (i + 1),
        spoken.join(", ") || (e.notes.length ? "hold" : "rest"),
        ...techniques.map(([, name]) => name),
      ].join(", ")}
      className={
        "tab scoreBar " +
        (active ? "selected " : "") +
        (next ? "upNext " : "") +
        (dim ? "dim" : "")
      }
      style={{ width }}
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
      {bars?.map((bar) => (
        <i className="barLine" key={bar.number} style={position(bar.at)}>
          <small>{bar.number}</small>
        </i>
      ))}
      {label && <b>{label}</b>}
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
                  <span
                    key={k}
                    className={
                      k === current
                        ? "sounding"
                        : a.tick === ahead
                          ? "ahead"
                          : ""
                    }
                    style={position(a.tick)}
                  >
                    {a.dir === "x" ? "×" : hit.f}
                  </span>
                ) : null;
              })}
            </div>
          ))}
          {techniques.length > 0 && (
            <small className="technique" aria-hidden>
              {techniques.map(([, , mark]) => mark).join(" ")}
            </small>
          )}
          <em className="counts">{counts}</em>
        </section>
      )}
    </button>
  );
});
