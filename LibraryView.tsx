import React, {
  useState as state,
  useRef as ref,
  useMemo as memo,
  useEffect as effect,
} from "react";

import {
  ChevronRight,
  Play,
  BookOpen,
  ArrowRight,
  Bookmark,
  X,
  RotateCcw,
} from "lucide-react";

import { starter, warm, analyzeTempo, fromLesson } from "./engine";

import { read, write } from "./storage";

import { recognize, chordsFrom } from "./Editor";
import { audio, $, fmt, useSaved, Find, tempoOf } from "./shared";

export function LibraryView({
  library,
  info,
  scan,
  mark,
  book,
  open,
  song,
  say,
  add,
  setEdit,
  jam,
}: any) {
  const [q, Q] = state(""),
    [filter, K] = state(jam ? "Jam" : "All"),
    [course, B] = state(""),
    [item, A] = state<any>(),
    [page, N] = state(1),
    [pos, J] = state(0),
    [key, Key] = state("G"),
    [scale, Scale] = state("Major"),
    [raw, O] = useSaved("sl-ocr", {}),
    [region, crop] = state<any>(),
    [tempo, tmp] = useSaved("sl-tempos", {}),
    [speed, V] = state(84),
    [count, more] = state(45),
    [variant, style] = state("Rhythm");
  const taps = ref<number[]>([]),
    start = ref<any>();
  function choose(x: any, p = 1, t?: number) {
    A(x);
    N(p);
    J(t ?? read("time" + x.id, 0));
    crop(null);
    V(tempo[x.id] || tempoOf(x) || song.speed);
    taps.current = [];
    window.scrollTo(0, 0);
  }
  const id = item?.id + "-" + page;
  const results = memo(
    () =>
      library.flatMap((x: any) => {
        if (course && x.course !== course) return [];
        const v = q.toLowerCase().trim(),
          c = x.cues.find((z: any) => z[1].toLowerCase().includes(v)),
          p = x.pages.findIndex((z: string, i: number) =>
            (z + " " + (raw[x.id + "-" + (i + 1)] || ""))
              .toLowerCase()
              .includes(v),
          );
        return !v || x.path.toLowerCase().includes(v) || c || p >= 0
          ? [{ x, c: v ? c : null, p: v ? p + 1 : 1 }]
          : [];
      }),
    [library, course, q, raw],
  );
  const hit = memo(() => {
    const groups = new Map();
    for (const result of results) {
      if (filter !== "All" && filter !== result.x.kind) continue;
      const key = result.x.content || result.x.id;
      if (!groups.has(key)) groups.set(key, { ...result, copies: [] });
      else groups.get(key).copies.push(result);
    }
    return Array.from(groups.values());
  }, [results, filter]);
  // Counts follow the search and the chosen collection.
  const tally = memo(() => {
    const seen: Record<string, Set<string>> = { All: new Set() };
    for (const { x } of results) {
      (seen[x.kind] ||= new Set()).add(x.content || x.id);
      seen.All.add(x.content || x.id);
    }
    return (kind: string) => seen[kind]?.size || 0;
  }, [results]);
  effect(() => more(45), [q, filter, course]);
  const vid = item && item.kind !== "Sheet" && item.kind !== "Disc",
    src = "/media/" + item?.id;
  function bookmark() {
    const t = Math.floor($("player")?.currentTime || 0);
    const m = {
      id: id + "-" + t + "-" + JSON.stringify(region),
      file: item.id,
      page,
      t,
      region,
      name: item.name,
    };
    mark([m, ...book.filter((v: any) => v.id !== m.id)]);
    say("Bookmark saved.");
  }
  async function scanPage() {
    try {
      let img = $("sheet"),
        c = document.createElement("canvas"),
        [x, y, w, h] = region || [0, 0, 1, 1];
      c.width = img.naturalWidth * w;
      c.height = img.naturalHeight * h;
      c.getContext("2d").drawImage(
        img,
        x * img.naturalWidth,
        y * img.naturalHeight,
        c.width,
        c.height,
        0,
        0,
        c.width,
        c.height,
      );
      const v = await recognize(await new Promise<Blob>((ok) => c.toBlob(ok)));
      O({ ...raw, [id]: v });
      say(
        v
          ? "Text ready. Review it before playing."
          : "No clear text. Try a larger area.",
      );
    } catch (e) {
      say(e.message);
    }
  }
  const roots = [
    "C",
    "C#",
    "D",
    "Eb",
    "E",
    "F",
    "F#",
    "G",
    "Ab",
    "A",
    "Bb",
    "B",
  ];
  function playJam(t: any, transfer = false) {
    const root = roots.indexOf(key),
      intervals = scale === "Major" ? [0, 2, 4, 5, 7, 9, 11] : [0, 3, 5, 7, 10];
    const notes = Array.from({ length: 13 }, (_, f) => f)
      .filter((f) => intervals.includes((64 + f - root + 12) % 12))
      .map((f) => "1:" + f);
    const text =
      variant === "Lead"
        ? [...notes, ...notes.slice(1, -1).reverse()].join(" ")
        : song.text;
    open(
      {
        ...(variant === "Lead"
          ? { by: "Strum Lab · Lead", meter: 4, quality: "Rhythm study" }
          : song),
        name: variant === "Lead" ? key + " " + scale + " · lead" : song.name,
        text,
        unit: variant === "Lead" ? 1 : song.unit,
        speed: Math.max(
          30,
          Math.min(260, t.override || tempo[t.id] || tempoOf(t) || speed),
        ),
        track: undefined,
        offset: 0,
      },
      { mode: transfer ? "Challenge" : "Play along", back: t, loop: true },
    );
  }
  const row = ({ x, c, p }: any) => (
    <button
      className="entry"
      key={x.id}
      onClick={() => choose(x, p || 1, c?.[0])}
    >
      {x.kind === "Sheet" ? <BookOpen /> : <Play size={17} />}
      <span className="grow">
        {x.name}
        <em>
          {c
            ? fmt(c[0]) + " · " + c[1]
            : x.path.split("/").slice(0, -1).join(" / ") +
              (x.kind === "Sheet" && p ? " · p. " + p : "")}
        </em>
      </span>
      <small>{x.kind}</small>
      <ChevronRight size={16} />
    </button>
  );
  return (
    <>
      <div className="heading">
        <div>
          <small>
            {jam
              ? "Backing tracks"
              : library.length
                ? info
                : "Lessons and exercises"}
          </small>
          <h1>{jam ? "Jam room" : "Guitar library"}</h1>
        </div>
        <button
          className="outline"
          disabled={
            info.startsWith("Reading") || location.hostname !== "127.0.0.1"
          }
          onClick={scan}
        >
          <RotateCcw size={16} />{" "}
          {info.startsWith("Reading") ? "Scanning…" : "Rescan"}
        </button>
      </div>
      {jam && (
        <div className="tools wrap panel">
          <select
            aria-label="Part"
            value={variant}
            onChange={(e) => style(e.target.value)}
          >
            <option>Rhythm</option>
            <option>Lead</option>
          </select>
          {variant === "Lead" ? (
            <>
              <select
                aria-label="Jam key"
                value={key}
                onChange={(e) => Key(e.target.value)}
              >
                {roots.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <select
                aria-label="Jam scale"
                value={scale}
                onChange={(e) => Scale(e.target.value)}
              >
                <option>Major</option>
                <option>Minor pentatonic</option>
              </select>
            </>
          ) : (
            <span>{song.name} · current progression</span>
          )}
          <button
            disabled={
              !library.some((x: any) => x.kind === "Drums" && x.id !== item?.id)
            }
            title="Practise on another drum track"
            className="outline"
            onClick={() => {
              const d = library
                .filter((x: any) => x.kind === "Drums" && x.id !== item?.id)
                .sort(
                  (x: any, y: any) =>
                    Math.abs(tempoOf(x) - song.speed) -
                    Math.abs(tempoOf(y) - song.speed),
                );
              if (d.length)
                playJam(
                  d[Math.floor(Math.random() * Math.min(3, d.length))],
                  true,
                );
              else say("Connect a drum track first.");
            }}
          >
            Transfer challenge <ArrowRight size={16} />
          </button>
        </div>
      )}
      {item && (
        <section className="panel">
          <div className="row">
            <h3>{item.name}</h3>
            <button aria-label="Close resource" onClick={() => A(null)}>
              <X />
            </button>
          </div>
          {vid && (
            <video
              controls
              key={src + pos}
              className={
                ["mp3", "wav", "flac", "ogg", "m4a", "aac"].includes(item.ext)
                  ? "audio"
                  : ""
              }
              id="player"
              src={src}
              onLoadedMetadata={(e) => (e.currentTarget.currentTime = pos)}
              onTimeUpdate={(e) =>
                write("time" + item.id, e.currentTarget.currentTime)
              }
            />
          )}
          {item.kind === "Disc" && (
            <p>
              Open externally from Downloads/Guitar/{item.path}. Disc images are
              never mounted automatically.
            </p>
          )}
          {item.kind === "Sheet" && (
            <>
              <div className="tools wrap">
                <button
                  disabled={page === 1}
                  onClick={() => {
                    N(page - 1);
                    crop(null);
                  }}
                >
                  Previous
                </button>
                <span>
                  {page} / {item.pages.length}
                </span>
                <button
                  disabled={page >= item.pages.length}
                  onClick={() => {
                    N(page + 1);
                    crop(null);
                  }}
                >
                  Next
                </button>
                <button className="link" onClick={scanPage}>
                  Read selection
                </button>
                <span className="muted">
                  Drag across a diagram to select it.
                </span>
              </div>
              <div
                className="sheet"
                onPointerDown={(e) => {
                  const z = e.currentTarget.getBoundingClientRect();
                  start.current = [
                    (e.clientX - z.left) / z.width,
                    (e.clientY - z.top) / z.height,
                  ];
                  e.currentTarget.setPointerCapture(e.pointerId);
                  crop(null);
                }}
                onPointerMove={(e) => {
                  if (!start.current) return;
                  const z = e.currentTarget.getBoundingClientRect(),
                    [a, b] = start.current,
                    x = Math.max(
                      0,
                      Math.min(1, (e.clientX - z.left) / z.width),
                    ),
                    y = Math.max(
                      0,
                      Math.min(1, (e.clientY - z.top) / z.height),
                    );
                  crop([
                    Math.min(x, a),
                    Math.min(y, b),
                    Math.abs(a - x),
                    Math.abs(b - y),
                  ]);
                }}
                onPointerUp={() => (start.current = null)}
              >
                <img
                  draggable={false}
                  id="sheet"
                  src={"/page/" + item.id + "?n=" + page}
                />
                {region && (
                  <div
                    style={{
                      left: region[0] * 100 + "%",
                      top: region[1] * 100 + "%",
                      width: region[2] * 100 + "%",
                      height: region[3] * 100 + "%",
                    }}
                  />
                )}
              </div>
              {raw[id] && <textarea readOnly value={raw[id]} />}
            </>
          )}
          <div className="tools wrap">
            {item.kind === "Lesson" && (
              <button
                className="outline"
                onClick={() => {
                  const t = $("player")?.currentTime || 0;
                  bookmark();
                  open(song, {
                    back: { ...item, offset: t, override: song.speed },
                    mode: "Follow",
                  });
                }}
              >
                Practise from here
              </button>
            )}
            <button onClick={bookmark}>
              <Bookmark size={16} /> Bookmark
            </button>
            <button
              onClick={() =>
                setEdit({
                  ...starter,
                  id: undefined,
                  patterns: undefined,
                  quality: undefined,
                  name: item.name,
                  text: chordsFrom(raw[id] || item.pages[page - 1] || ""),
                  by: "Private lesson",
                })
              }
            >
              Create exercise
            </button>
            {["Drums", "Jam", "Workout"].includes(item.kind) && (
              <>
                <label>
                  BPM{" "}
                  <input
                    className="short"
                    type="number"
                    value={speed}
                    onChange={(e) => V(+e.target.value)}
                  />
                </label>
                <button
                  onClick={() => {
                    let a = taps.current,
                      t = performance.now();
                    if (t - a.at(-1) > 2000) a.length = 0;
                    a.push(t);
                    if (a.length > 1)
                      V(Math.round((60000 * (a.length - 1)) / (t - a[0])));
                    else say("Keep tapping the beat.");
                  }}
                >
                  Tap tempo
                </button>
                <button
                  onClick={async () => {
                    try {
                      await audio.ready();
                      V(
                        analyzeTempo(
                          await audio.context.decodeAudioData(
                            await (await fetch(src)).arrayBuffer(),
                          ),
                        ).speed,
                      );
                      say("Estimated pulse. Check with Tap tempo.");
                    } catch (e) {
                      say("Use Tap tempo for this track.");
                    }
                  }}
                >
                  Estimate
                </button>
                <button
                  className="primary"
                  onClick={() => {
                    if (speed < 30 || speed > 260)
                      return say("Choose 30–260 BPM.");
                    tmp({ ...tempo, [item.id]: speed });
                    playJam({
                      ...item,
                      id: item.id,
                      name: item.name.replace(/\d+\s*bpm/i, speed + " bpm"),
                      override: speed,
                    });
                  }}
                >
                  Play along
                </button>
              </>
            )}
          </div>
          {library
            .filter((x: any) => x.group === item.group && x.id !== item.id)
            .map((x: any) => row({ x }))}
        </section>
      )}
      {!jam && !item && (
        <details>
          <summary>
            Learning path · 8 stages and {Music.presets.length} rhythm exercises
          </summary>
          {[
            "Open strings and finger control",
            "Two-chord changes",
            "Steady strumming",
            "A complete song",
            "Offbeats and muting",
            "Barre chords and riffs",
            "Scales and improvisation",
            "Independent performance",
          ].map((title, i) => (
            <button
              key={i}
              className="entry"
              onClick={() =>
                open(
                  [
                    warm,
                    fromLesson({ chart: Music.presets[2] }),
                    fromLesson({ chart: Music.presets[0] }),
                    starter,
                    fromLesson({ chart: Music.presets[5] }),
                    {
                      ...starter,
                      id: undefined,
                      patterns: undefined,
                      quality: undefined,
                      name: "Build a barre",
                      text: "Am F C G",
                    },
                    {
                      ...starter,
                      id: undefined,
                      patterns: undefined,
                      quality: undefined,
                      name: "A minor pentatonic",
                      unit: 1,
                      text: "6:5 6:8 5:5 5:7 4:5 4:7 3:5 3:7 2:5 2:8 1:5 1:8",
                    },
                    song,
                  ][i],
                  { mode: i === 7 ? "Perform" : "Follow" },
                )
              }
            >
              {i + 1} · {title}
            </button>
          ))}
          <h3>Rhythm exercises</h3>
          {Music.presets.map((c: any) => (
            <button
              className="entry"
              key={c.id}
              onClick={() => open(fromLesson({ chart: c }), { loop: true })}
            >
              <span>
                {c.name}
                <em>{c.tip}</em>
              </span>
            </button>
          ))}
        </details>
      )}
      {!jam && book.length > 0 && (
        <details>
          <summary>Bookmarks · {book.length}</summary>
          {book.map((m: any) => (
            <div className="row" key={m.id}>
              <button
                onClick={() => {
                  let x = library.find((v: any) => v.id === m.file);
                  if (x) {
                    choose(x, m.page, m.t);
                    crop(m.region);
                  }
                }}
              >
                {m.name} · {m.t ? fmt(m.t) : "Page " + m.page}
              </button>
              <button
                onClick={() => mark(book.filter((z: any) => z.id !== m.id))}
              >
                <X />
              </button>
            </div>
          ))}
        </details>
      )}
      {library.length > 0 && (
        <>
          <Find
            q={q}
            set={Q}
            text={
              jam
                ? "Search tracks, keys and styles"
                : "Search lessons, spoken phrases or sheet text"
            }
          />
          <div className="row wrap foot">
            <div className="tools wrap">
              {(jam
                ? ["Jam", "Drums", "Workout"]
                : ["All", "Lesson", "Sheet", "Workout", "Drums", "Jam", "Disc"]
              ).map((x) => (
                <button
                  key={x}
                  aria-pressed={x === filter}
                  className={x === filter ? "on" : ""}
                  disabled={!tally(x) && x !== filter}
                  onClick={() => K(x)}
                >
                  {x} <small>{tally(x)}</small>
                </button>
              ))}
            </div>
            <select
              aria-label="Collection"
              value={course}
              onChange={(e) => B(e.target.value)}
            >
              <option value="">All collections</option>
              {Array.from(
                new Set<string>(library.map((x: any) => x.course)),
              ).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </>
      )}
      {hit.length ? (
        <p role="status">
          {hit.length} {hit.length === 1 ? "result" : "results"}
        </p>
      ) : (
        <div className="emptyState" role="status">
          {!library.length
            ? info
            : "No matching " + (jam ? "tracks" : "resources") + "."}
          {library.length > 0 && (
            <button
              onClick={() => {
                Q("");
                B("");
                K(jam ? "Jam" : "All");
              }}
            >
              Reset filters
            </button>
          )}
          {jam && !library.length && (
            <button onClick={() => open(song, { mode: "Play along" })}>
              Practise without a track
            </button>
          )}
        </div>
      )}
      {hit.slice(0, count).map((group) => (
        <React.Fragment key={group.x.id}>
          {row(group)}
          {group.copies.length > 0 && (
            <details>
              <summary>{group.copies.length} other copies</summary>
              {group.copies.map(row)}
            </details>
          )}
        </React.Fragment>
      ))}
      {hit.length > count && (
        <button onClick={() => more(count + 45)}>Show more</button>
      )}
    </>
  );
}
