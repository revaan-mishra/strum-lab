import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Event, Song } from "./engine";
import { barStarts, type Cue, type Score } from "./performance";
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
  cue,
  paged,
  glide,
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
  cue?: Cue;
  // The tab stands still while the line moves across, then turns like a page.
  paged: boolean;
  glide: boolean;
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
  const [size, resize] = useState(0);
  useLayoutEffect(() => {
    const watch = new ResizeObserver(() => resize(rail.current!.clientWidth));
    resize(rail.current!.clientWidth);
    watch.observe(rail.current!);
    return () => watch.disconnect();
  }, []);
  // Pages start on bar lines. What follows a page stays visible at its right edge.
  const pages = useMemo(() => {
    const room = Math.max(120, size * 0.7),
      lines = [...bars].flatMap(([i, found]) =>
        found.map(
          ({ at }) =>
            starts[i] +
            (widths[i] * (at - events[i].tick)) / events[i].duration,
        ),
      ),
      list = [0];
    while (length - list[list.length - 1] > room) {
      const start = list[list.length - 1];
      // A bar wider than the screen is split.
      list.push(
        lines.findLast((x) => x > start + 1 && x <= start + room) ??
          start + room,
      );
    }
    return list;
  }, [bars, starts, widths, events, length, size]);
  const turn = useRef({ from: 0, to: 0, at: -1e9 }).current;
  const view = () => {
    if (!paged) return place;
    // The page begins a little in from the left, clear of the string names.
    const inset = Math.min(size * 0.15, size * 0.25 - 40);
    const target = pages.findLast((x) => x <= place + 0.5)! + inset;
    const now = performance.now();
    if (target !== turn.to) {
      turn.from = glide ? turn.to : target;
      turn.to = target;
      turn.at = now;
    }
    const k = glide ? Math.min(1, (now - turn.at) / 240) : 1;
    return turn.from + (turn.to - turn.from) * (1 - (1 - k) ** 3);
  };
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
    const x = view();
    follow(x);
    if (rail.current) rail.current.scrollLeft = x;
  }, [place, from, to, paged, pages, glide]);
  const last = Math.min(to, events.length - 1);
  return (
    <div
      className={
        "lane " + (numbers ? "" : "strumLane ") + (paged ? "paged" : "")
      }
    >
      {numbers && (
        <div className="strings" aria-hidden>
          {(events[0]?.stringNames?.slice().reverse() || [..."eBGDAE"]).map(
            (v, i) => (
              <span
                key={i}
                className={
                  cue?.now.includes(5 - i)
                    ? "now"
                    : cue?.next.includes(5 - i)
                      ? "next"
                      : cue?.skip.includes(5 - i)
                        ? "skip"
                        : ""
                }
              >
                {v}
              </span>
            ),
          )}
        </div>
      )}
      <div
        className="tabs"
        ref={rail}
        onScroll={(e) => follow(e.currentTarget.scrollLeft)}
      >
        {paged && (
          <i
            className="playhead"
            style={{ left: `calc(25% + ${place.toFixed(1)}px)` }}
          />
        )}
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
              ahead={
                cue?.ahead !== undefined &&
                cue.ahead >= e.tick &&
                cue.ahead < e.tick + e.duration
                  ? cue.ahead
                  : -1
              }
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
