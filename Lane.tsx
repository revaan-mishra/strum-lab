import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Event, Song } from "./engine";
import { barStarts, type Score } from "./performance";
import { ScoreBar, barWidth, isStrummed } from "./ScoreBar";

const SPARE = 900; // Pixels kept ready on each side of the visible part.

// The scrolling score. Long songs have thousands of steps, so only the part near
// the playhead exists on the page.
export const Lane = React.memo(function Lane({
  song,
  events,
  total,
  score,
  labels,
  index,
  goal,
  tick,
  lo,
  hi,
  select,
}: {
  song: Song;
  events: Event[];
  total: number;
  score: Score;
  labels: string[];
  index: number;
  goal: number;
  tick: number;
  lo: number;
  hi: number;
  select: (i: number, range?: number) => void;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const drag = useRef<{ start?: number; ignore?: boolean }>({}).current;
  const { widths, starts, length } = useMemo(() => {
    let at = 0;
    const widths = events.map((e, i) => barWidth(song, e, score.byEvent[i]));
    const starts = widths.map((w) => (at += w) - w);
    return { widths, starts, length: at };
  }, [song, events, score]);
  const bars = useMemo(() => {
    const map = new Map<number, { at: number; number: number }[]>();
    let i = 0;
    barStarts(song, total).forEach((at, n) => {
      while (i + 1 < events.length && events[i + 1].tick <= at) i++;
      map.set(i, [...(map.get(i) || []), { at, number: n + 1 }]);
    });
    return map;
  }, [song, events, total]);
  const numbers = useMemo(
    () => events.some((e, i) => !isStrummed(song, e, score.byEvent[i])),
    [song, events, score],
  );
  const around = (x: number, size: number): [number, number] => {
    let from = 0,
      to = events.length - 1;
    while (from < to && starts[from + 1] < x - SPARE) from++;
    while (to > from && starts[to] > x + size + SPARE) to--;
    return [from, to];
  };
  const [[from, to], show] = useState(() => around(starts[index], 1400));
  const event = events[index];
  const place =
    starts[index] +
    widths[index] *
      Math.min(1, Math.max(0, (tick - event.tick) / event.duration));
  const follow = (x: number) => {
    const size = rail.current?.clientWidth || 1400;
    const edge = SPARE / 3;
    // Keep the list steady until the view nears the end of what is ready.
    if (
      (from > 0 && x - size * 0.25 - starts[from] < edge) ||
      (to < events.length - 1 && starts[to] - (x + size * 0.75) < edge) ||
      to >= events.length ||
      x > starts[to] + widths[to] + size
    ) {
      const range = around(x - size * 0.25, size);
      if (range[0] !== from || range[1] !== to) show(range);
    }
  };
  useLayoutEffect(() => {
    follow(place);
    if (rail.current) rail.current.scrollLeft = place;
  }, [place, from, to]);
  const last = Math.min(to, events.length - 1);
  return (
    <div className={"lane " + (numbers ? "" : "strumLane")}>
      {numbers && (
        <div className="strings" aria-hidden>
          {(events[0]?.stringNames?.slice().reverse() || [..."eBGDAE"]).map(
            (v, i) => (
              <span key={i}>{v}</span>
            ),
          )}
        </div>
      )}
      <div
        className="tabs"
        ref={rail}
        onScroll={(e) => follow(e.currentTarget.scrollLeft)}
      >
        <i className="spacer" style={{ width: starts[from] }} />
        {events.slice(from, last + 1).map((e, k) => {
          const i = from + k;
          return (
            <ScoreBar
              key={i}
              song={song}
              event={e}
              line={score.byEvent[i]}
              index={i}
              active={index === i}
              next={goal === i}
              tick={index === i ? tick : 0}
              dim={i < lo || i > hi}
              label={labels[i] && labels[i] !== labels[i - 1] ? labels[i] : ""}
              bars={bars.get(i)}
              width={widths[i]}
              select={select}
              drag={drag}
            />
          );
        })}
        <i
          className="spacer"
          style={{ width: length - starts[last] - widths[last] }}
        />
      </div>
    </div>
  );
});
