import { Pick } from "./Controls";
import React, { useState, useRef, useEffect } from "react";
import { Song, timeline } from "./engine";
import { Preview } from "./preview";
import { beatAt } from "./performance";
const labels: Record<string, string> = { d: "↓", u: "↑", x: "×", "-": "·" };
const cycle: Record<string, string> = { d: "u", u: "x", x: "-", "-": "d" };
export function RhythmEditor({
  song,
  change,
  err,
}: {
  song: Song;
  change: (value: Partial<Song>) => void;
  err: (s: string) => void;
}) {
  const [index, select] = useState(0),
    preview = useRef(new Preview()),
    taps = useRef<number[]>([]);
  useEffect(() => () => preview.current.stop(), []);
  let events;
  try {
    events = timeline({ ...song, name: song.name || "Untitled" }).events;
  } catch {
    return null;
  }
  const at = Math.min(index, events.length - 1),
    current = events[at];
  const hear = (s: Song) =>
    preview.current.play(s, events, at).catch((e) => err(e.message));
  const grid = events.map(
    (e, i) =>
      song.patterns?.[i] ||
      "d" + "-".repeat(Math.max(0, Math.min(31, Math.round(e.beats * 2) - 1))),
  );
  const previewSong = { ...song, name: song.name || "Untitled" };
  const editable = !song.parts && current.notes.length > 1;
  function tap() {
    const now = performance.now(),
      a = taps.current;
    if (a.length && now - a.at(-1)! > 2100) a.length = 0;
    a.push(now);
    if (a.length > 8) a.shift();
    if (a.length >= 2)
      change({
        speed: Math.max(
          30,
          Math.min(260, Math.round((60000 * (a.length - 1)) / (now - a[0]))),
        ),
      });
  }
  return (
    <div className="rhythmEdit">
      <div className="tools wrap">
        <Pick
          aria-label="Preview step"
          value={at}
          onChange={(e) => {
            preview.current.stop();
            select(+e.target.value);
          }}
        >
          {events.map((e, i) => (
            <option key={i} value={i}>
              {i + 1} · {e.name}
            </option>
          ))}
        </Pick>
        <button className="outline" onClick={() => hear(previewSong)}>
          Hear step
        </button>
        <button className="outline" onClick={tap}>
          Tap tempo · {song.speed}
        </button>
      </div>
      {editable && (
        <>
          <div className="hitGrid">
            {[...grid[at]].map((dir, j) => {
              const t = current.tick + (current.duration * j) / grid[at].length;
              const b = beatAt(song, t);
              return (
                <button
                  key={j}
                  aria-label={
                    "Slot " +
                    (j + 1) +
                    " " +
                    { d: "down", u: "up", x: "mute", "-": "silent" }[dir]
                  }
                  onClick={() => {
                    const patterns = grid.slice();
                    patterns[at] =
                      grid[at].slice(0, j) + cycle[dir] + grid[at].slice(j + 1);
                    const update = {
                      patterns,
                      fitPattern: true,
                      quality: "Rhythm study" as const,
                    };
                    change(update);
                    hear({ ...previewSong, ...update });
                  }}
                >
                  <small>
                    {b.phase % b.unit === 0
                      ? b.beat + 1
                      : b.phase % b.unit === b.unit / 2
                        ? "&"
                        : "·"}
                  </small>
                  {labels[dir]}
                </button>
              );
            })}
          </div>
          <p>Tap a slot to cycle through down, up, mute and silence.</p>
        </>
      )}
    </div>
  );
}
