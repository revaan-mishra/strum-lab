import { Online } from "./Search";
import React, {
  useState as state,
  useEffect as effect,
  useRef as ref,
  useMemo as memo,
} from "react";
import { createRoot } from "react-dom/client";
import {
  AudioLines,
  ChevronRight,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat2,
  Mic,
  Settings2,
  Plus,
  Music2,
  BookOpen,
  Disc3,
  Activity,
  Users,
  Sun,
  ArrowUpRight,
  ArrowRight,
  SlidersHorizontal,
  Check,
  Bookmark,
  Headphones,
  X,
  RotateCcw,
  Search,
  Download,
  Upload,
  Clock3,
  Guitar,
  Volume2,
  ChevronDown,
  Circle,
  Ellipsis,
  Library,
  Radio,
  Timer,
  Menu,
} from "lucide-react";
import {
  Song,
  Event,
  catalog,
  starter,
  warm,
  timeline,
  read,
  write,
  blobDB,
  scoreFile,
  draft,
  review,
  analyzeTempo,
  getLegacy,
  fromLesson,
} from "./engine";
import Community from "./community";
const audio = new StudioAudio(),
  bank = new Map(),
  $ = (id: string) => document.getElementById(id) as any;
const pages = [
    "Today",
    "Songs",
    "Studio",
    "Learn",
    "Jam",
    "Progress",
    "Community",
  ],
  icons = [Sun, Music2, Guitar, BookOpen, Disc3, Activity, Users];
const modes = [
  "Watch",
  "Follow",
  "Wait for me",
  "Play along",
  "Perform",
  "Challenge",
];
const fmt = (s: number) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
function saveFile(name: string, obj: any) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(
    obj instanceof Blob ? obj : new Blob([JSON.stringify(obj, null, 2)]),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function useSaved(k: string, d: any) {
  const [v, set] = state(() => read(k, d));
  effect(() => {
    try {
      write(k, v);
    } catch {
      alert("Storage full. Export your work before closing.");
    }
  }, [v]);
  return [v, set] as const;
}
const legacy = [
  "strum-lab-studio.1",
  "strum-lab.practice.v2",
  "strum.playalong.1",
];
try {
  if (!read("sl-backup", null))
    write(
      "sl-backup",
      Object.fromEntries(legacy.map((k) => [k, read(k, null)])),
    );
} catch {}
const valid = (s: any) => {
  try {
    timeline(s);
    return true;
  } catch {
    return false;
  }
};
const art = (i: number) => (
  <div className={"cover c" + (i % 5)}>
    <Disc3 size={25} />
  </div>
);
function App() {
  const [more, showMore] = state(false);
  const [page, go] = state("Today"),
    [songs, setSongs] = useSaved(
      "sl-songs",
      getLegacy(read("sl-backup", {})).filter(valid),
    ),
    [current, select] = useSaved("sl-current", starter),
    [history, log] = useSaved("sl-history", []),
    [book, mark] = useSaved("sl-marks", []),
    [used, setUsed] = useSaved("sl-used", {}),
    [days, setDays] = useSaved("sl-minutes", 15);
  const [library, setLib] = state<any[]>([]),
    [info, setInfo] = state("Reading your Guitar folder…"),
    [edit, setEdit] = state<Song | null>(null),
    [query, search] = state(""),
    [initial, setInitial] = state<any>({}),
    [drawer, toggle] = state(false),
    [back, setBack] = state<any>(null),
    [notice, say] = state(""),
    [session, setSession] = state<any>(null);
  const all: Song[] = [...songs, ...catalog],
    song =
      page === "Studio" && session
        ? session.plan[session.i][2]
        : valid(current)
          ? current
          : starter;
  function scan() {
    if (location.hostname !== "127.0.0.1") {
      setInfo("Use the Mac app to connect your Guitar folder.");
      return;
    }
    setInfo("Reading your Guitar folder…");
    fetch("/library")
      .then((r) => r.json())
      .then((l) => {
        setLib(l);
        setInfo(
          l.length
            ? new Set(l.map((a: any) => a.course)).size +
                " collections · " +
                l.length +
                " resources"
            : "No files found in Downloads/Guitar.",
        );
      })
      .catch(() => setInfo("Open the Mac app to connect your Guitar folder."));
  }
  effect(scan, []);
  effect(() => {
    const dismiss = (e: any) => {
      if (e.type === "keydown" && e.key !== "Escape") return;
      if (e.type === "keydown" || !e.target.closest(".extras")) showMore(false);
      if (e.type === "keydown" || !e.target.closest("header")) toggle(false);
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", dismiss);
    };
  }, []);
  effect(() => {
    if (notice) {
      const t = setTimeout(() => say(""), 5500);
      return () => clearTimeout(t);
    }
  }, [notice]);
  function nav(p: string) {
    showMore(false);
    if (p !== "Studio") {
      setSession(null);
      setInitial({});
      setBack(null);
    }
    toggle(false);
    search("");
    go(p);
    window.scrollTo(0, 0);
  }
  function open(s: Song, opts: any = {}) {
    if (!valid(s))
      return say("This arrangement needs editing before playback.");
    if (!opts.limit) {
      setSession(null);
      select(s);
    }
    setInitial({ ...opts, id: Date.now() });
    setBack(opts.back || null);
    nav("Studio");
  }
  function store(s: Song) {
    timeline(s);
    const item = { ...s, version: Date.now() };
    setSongs([item, ...songs.filter((v: Song) => v.name !== item.name)]);
    setEdit(null);
    open(item);
  }
  function append(entry: any) {
    log((prev: any[]) => [entry, ...prev]);
    if (entry.weak)
      setUsed((v: any) => ({ ...v, [entry.song.name]: entry.weak }));
  }
  const latest = history.find(
    (h: any) => h.song.name === song.name && h.rows?.length,
  );
  const events = timeline(song).events;
  const evidence = history
    .filter(
      (h: any) =>
        h.rows && h.song.text === song.text && h.song.name === song.name,
    )
    .slice(0, 6);
  const weights = events.map(() => 0);
  evidence.forEach((h: any, n: number) =>
    h.rows.forEach((x: any, j: number) => {
      const at = h.lo + j;
      if (at < weights.length && x.ok != null)
        weights[at] +=
          (x.ok === false ? 2 : Math.abs(x.ms || 0) > 95 ? 1 : -1) / (1 + n);
    }),
  );
  const max = Math.max(...weights),
    weak = max > 0 ? { index: weights.indexOf(max) } : null;
  const b = Math.min(events.length - 1, Math.max(1, weak?.index || 1)),
    a = Math.max(0, b - 1),
    pair = events[a].name + " → " + events[b].name;

  const drums = library
    .filter((l) => l.kind === "Drums")
    .sort(
      (x, y) =>
        Math.abs(tempoOf(x) - song.speed) - Math.abs(tempoOf(y) - song.speed),
    );
  const steps = [
    [
      "Warm up your fingers",
      "One fret at a time",
      warm,
      { mode: "Follow", loop: true },
      Guitar,
    ],
    [
      "Smooth out " + pair,
      weak ? "From your last take" : "Two chords on repeat",
      song,
      { lo: a, hi: b, loop: true, mode: "Follow" },
      Repeat2,
    ],
    [
      "Play " + song.name,
      "Follow the moving tab",
      song,
      { mode: "Play along" },
      Music2,
    ],
    [
      "Find the groove",
      drums.length ? "With your drum library" : "With a metronome",
      song,
      { mode: "Play along", back: drums[0], click: !drums.length, loop: true },
      Headphones,
    ],
    [
      "Record a take",
      "Hear how far you’ve come",
      song,
      { mode: "Perform", prompt: true },
      Mic,
    ],
  ] as any[];
  const minutes =
    days === 5 ? [1, 1, 1, 1, 1] : [2, 3, 5, 3, 2].map((n) => (n * days) / 15);
  function step(i: number) {
    if (i >= steps.length) {
      setSession(null);
      select(steps[2][2]);
      nav("Progress");
      return;
    }
    const plan = session?.plan || steps;
    setSession({ i, plan });
    open(plan[i][2], { ...plan[i][3], limit: minutes[i] * 60 });
  }
  const plans = session?.plan || steps;
  const matches = all.filter((s) =>
    (s.name + " " + s.by + " " + s.text)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const add = () => setEdit({ ...starter, name: "", by: "", text: "" });
  async function restore(file: File) {
    try {
      const d = JSON.parse(await file.text()),
        arr = Array.isArray(d)
          ? d
          : d.version === 2 && Array.isArray(d.list)
            ? d.list.map(fromLesson)
            : d.songs;
      if (!Array.isArray(arr) || !arr.every(valid))
        throw Error("Choose a Strum Lab chart export.");
      setSongs([
        ...songs,
        ...arr.filter((s: Song) => !songs.some((v: Song) => s.name === v.name)),
      ]);
      if (
        d.format === "SL2" &&
        Array.isArray(d.history) &&
        d.history.every((h: any) => valid(h.song))
      )
        log([
          ...history,
          ...d.history.filter(
            (h: any) => !history.some((v: any) => v.id === h.id),
          ),
        ]);
      if (d.format === "SL2" && Array.isArray(d.marks))
        mark([
          ...book,
          ...d.marks.filter((h: any) => !book.some((v: any) => v.id === h.id)),
        ]);
      say("Backup merged. Existing songs kept.");
    } catch (e) {
      say(e.message);
    }
  }
  return (
    <>
      <header>
        <div className="top">
          <button className="brand" onClick={() => nav("Today")}>
            <AudioLines size={31} strokeWidth={2.4} />
            Strum Lab
          </button>
          <nav aria-label="Main" className={drawer ? "shown" : ""}>
            {pages.slice(0, 5).map((p, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={p}
                  aria-current={page === p ? "page" : undefined}
                  className={page === p ? "active" : ""}
                  onClick={() => {
                    if (p !== "Studio") setSession(null);
                    nav(p);
                  }}
                >
                  <Icon size={17} />
                  {p}
                </button>
              );
            })}
            <div className="extras">
              <button
                className={
                  ["Community", "Progress"].includes(page) ? "active" : ""
                }
                aria-expanded={more}
                onClick={() => showMore(!more)}
              >
                {page === "Progress" || page === "Community" ? page : "More"}{" "}
                <ChevronDown size={14} />
              </button>
              {more && (
                <div className="pop">
                  <button onClick={() => nav("Progress")}>Progress</button>
                  <button onClick={() => nav("Community")}>Community</button>
                </div>
              )}
            </div>
          </nav>
          <button
            className="mobile"
            aria-label="Menu"
            aria-expanded={drawer}
            onClick={() => toggle(!drawer)}
          >
            <Menu />
          </button>
          <button
            title="Local data and backups"
            aria-label="Settings"
            onClick={() => $("settings").showModal()}
          >
            <Settings2 size={21} />
          </button>
        </div>
      </header>
      <main className={page === "Studio" ? "wide" : ""}>
        {page === "Today" && (
          <>
            <div className="heading">
              <div>
                <small>
                  {new Date().toLocaleDateString("en-US", {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
                </small>
                <h1>{history.length ? "Welcome back." : "Let’s play."}</h1>
              </div>
              <button
                className="outline"
                onClick={() => open(song, { mode: "Play along" })}
              >
                <Guitar size={18} /> Free practice
              </button>
            </div>
            <div className="hero">
              <div className="eyebrow">
                <span className="dot" />{" "}
                {history.length
                  ? "Pick up where you left off"
                  : "Your first session"}
              </div>
              <h2>{song.name}</h2>
              <p>
                {song.by} <i /> {song.speed} BPM
              </p>
              <div className="chords">
                {events
                  .filter((e, i) => !i || events[i - 1].name !== e.name)
                  .slice(0, 4)
                  .map((e, i) => (
                    <b key={i}>{e.name}</b>
                  ))}
              </div>
              <button className="primary" onClick={() => open(song)}>
                <Play size={16} fill="currentColor" /> Open song
              </button>
              <button className="plain" onClick={() => nav("Songs")}>
                <Search size={16} /> Find a song
              </button>
            </div>
            <div className="columns">
              <section>
                <div className="row">
                  <h3>Practice plan</h3>
                  <button className="link" onClick={() => step(0)}>
                    Start session <ArrowRight size={16} />
                  </button>
                  <select
                    aria-label="Session duration"
                    value={days}
                    onChange={(e) => setDays(+e.target.value)}
                  >
                    {[5, 15, 30, 60].map((n) => (
                      <option key={n} value={n}>
                        {n} min
                      </option>
                    ))}
                  </select>
                </div>
                {steps.map(([label, n, s, o, Icon], i) => (
                  <button key={i} className="entry" onClick={() => step(i)}>
                    <span className="num">0{i + 1}</span>
                    <Icon size={20} />
                    <span className="grow">
                      {label}
                      <em>{n}</em>
                    </span>
                    <span className="muted">{minutes[i]} min</span>
                    <ChevronRight size={16} />
                  </button>
                ))}
              </section>
              <aside>
                <div className="row">
                  <h3>On your shelf</h3>
                  <button className="link" onClick={() => nav("Songs")}>
                    All songs <ArrowRight size={16} />
                  </button>
                </div>
                {all
                  .filter((s) => s.name !== song.name)
                  .slice(0, 3)
                  .map((s, i) => (
                    <button className="entry" key={i} onClick={() => open(s)}>
                      {art(i + 1)}
                      <span className="grow">
                        {s.name}
                        <em>{s.by}</em>
                      </span>
                      <Play size={15} />
                    </button>
                  ))}
                <button className="entry link" onClick={add}>
                  <Plus size={19} /> Add your own song
                </button>
              </aside>
            </div>
          </>
        )}
        {page === "Songs" && (
          <>
            <div className="heading">
              <h1>Songs</h1>
              <button className="primary" onClick={add}>
                <Plus /> Add song
              </button>
            </div>
            <Online query={query} search={search} open={open} edit={setEdit} />
            <div className="row wrap">
              <p>My library · {matches.length}</p>
              <div className="tools" hidden={!query.trim()}>
                {["Songsterr", "Ultimate Guitar"].map((n, i) => (
                  <a
                    key={n}
                    target="_blank"
                    rel="noreferrer"
                    href={
                      (i
                        ? "https://www.ultimate-guitar.com/search.php?search_type=title&value="
                        : "https://www.songsterr.com/?pattern=") +
                      encodeURIComponent(query)
                    }
                  >
                    {n} <ArrowUpRight size={15} />
                  </a>
                ))}
              </div>
            </div>
            {!matches.length && (
              <div className="emptyState">
                No saved songs match “{query}”.{" "}
                <button onClick={() => search("")}>Show all songs</button>
              </div>
            )}
            {matches.map((s, i) => (
              <div className="row line" key={i}>
                <button className="entry grow" onClick={() => open(s)}>
                  {art(i)}
                  <span className="grow">
                    {s.name}
                    <em>
                      {s.by} · {s.speed} BPM · {s.level || "Practice"}
                    </em>
                  </span>
                  <Play size={17} />
                </button>
                <button onClick={() => setEdit({ ...s })}>
                  {songs.includes(s) ? "Edit" : "Adapt"}
                </button>
                {songs.includes(s) && (
                  <button
                    aria-label={"Remove " + s.name}
                    onClick={() => {
                      if (confirm("Remove " + s.name + " from your shelf?")) {
                        setSongs(songs.filter((v: Song) => v !== s));
                        if (s.name === song.name) select(starter);
                      }
                    }}
                  >
                    <X size={17} />
                  </button>
                )}
              </div>
            ))}
          </>
        )}
        {page === "Studio" && (
          <Studio
            key={initial.id}
            {...{ song, initial, open, append, say, library, back, setBack }}
            edit={() => setEdit({ ...song })}
            finish={session ? () => step(session.i + 1) : null}
            stage={
              session
                ? "Step " + (session.i + 1) + " of 5 · " + plans[session.i][0]
                : ""
            }
            progress={() => nav("Progress")}
          />
        )}
        {["Learn", "Jam"].includes(page) && (
          <LibraryView
            key={page}
            {...{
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
            }}
            jam={page === "Jam"}
          />
        )}
        {page === "Progress" && <Progress {...{ history, log, open, say }} />}
        {page === "Community" && (
          <Community {...{ songs, history, open, store, say }} />
        )}
      </main>
      {edit && <Editor item={edit} close={() => setEdit(null)} save={store} />}
      <dialog id="settings" aria-label="Your data">
        <div className="row">
          <h3>Your data</h3>
          <button
            aria-label="Close settings"
            onClick={() => $("settings").close()}
          >
            <X />
          </button>
        </div>
        <p>
          Songs, takes and progress stay in this browser. Backups include
          charts, bookmarks and practice results. Download recordings
          individually in Progress.
        </p>
        <details>
          <summary>Credits</summary>
          <p>
            Hand scan by aduke, CC BY 4.0. Guitar samples by Frank Wen, FluidR3
            GM via MIDI.js Soundfonts, CC BY 3.0. Wood by Poly Haven, CC0.
          </p>
        </details>
        <div className="tools wrap">
          <button
            className="outline"
            onClick={() =>
              saveFile("Strum-Lab.json", {
                format: "SL2",
                songs,
                history,
                marks: book,
                legacy: read("sl-backup", {}),
              })
            }
          >
            <Download /> Export backup
          </button>
          <label className="btn">
            <Upload /> Merge backup
            <input
              hidden
              type="file"
              accept=".json"
              onChange={(e) => {
                if (e.target.files[0]) restore(e.target.files[0]);
                $("settings").close();
              }}
            />
          </label>
        </div>
        <p>
          Using an earlier version? Export its charts and merge the JSON here.
          Your original studio remains available separately.
        </p>
      </dialog>
      {notice && (
        <button aria-live="polite" className="toast" onClick={() => say("")}>
          {notice} <X size={15} />
        </button>
      )}
    </>
  );
}
function Find({ q, set, text }: any) {
  return (
    <label className="find">
      <Search size={19} />
      <input
        type="search"
        aria-label={text}
        placeholder={text}
        value={q}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
const tempoOf = (r: any) =>
  r?.override || Number(r?.name.match(/(\d+)\s*bpm/i)?.[1] || 0);
function Studio({
  song,
  initial,
  open,
  append,
  say,
  library,
  back,
  setBack,
  edit,
  finish,
  stage,
  progress,
}: any) {
  const { events: E, sections, total } = memo(() => timeline(song), [song]),
    end = E.length - 1;
  const [lo, L] = state(initial.lo ?? 0),
    [hi, H] = state(initial.hi ?? end),
    [loop, Loop] = state(!!initial.loop),
    [idx, I] = state(initial.lo ?? 0),
    [mode, M] = state(initial.mode || "Watch"),
    [speed, S] = state(initial.speed || (initial.mode === "Follow" ? 50 : 100)),
    [pattern, P] = state(song.patterns ? "Saved rhythm" : "Once"),
    [click, C] = state(!!initial.click),
    [playing, run] = state(false),
    [zoom, Z] = state(1),
    [left, flip] = useSaved("sl-left", false),
    [sound, setSound] = useSaved("sl-sound", "Steel"),
    [hands, hand] = useSaved("sl-hand", true),
    [flat, F] = state(false),
    [still, reduce] = useSaved(
      "sl-motion",
      matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
    [tick, T] = state(E[idx].tick),
    [mic, listen] = state(false),
    [record, R] = state(false),
    [msg, hint] = state(
      initial.prompt ? "Press Record when you’re ready. Use headphones." : "",
    ),
    [inputs, devices] = state<any[]>([]),
    [device, D] = useSaved("sl-device", ""),
    [take, result] = state<any>(),
    [elapsed, clock] = state(0),
    [laps, round] = state(0),
    [meter, level] = state(0),
    [lag, setLag] = useSaved("sl-lag", 0),
    [offset, align] = state(song.offset || 0),
    [trackBpm, setTrackBpm] = state(tempoOf(back) || song.speed),
    [guide, G] = state(!["Perform", "Wait for me"].includes(mode)),
    [volume, mix] = state(0.55);
  const [cues, setCues] = useSaved("sl-cues", true);
  const [trimA, trimStart] = state(0),
    [trimB, trimEnd] = state(0),
    [tune, setTune] = state(""),
    [test, calibrate] = state("");
  const rt = ref<any>({ idx, live: true, elapsed: 0, played: 0 }),
    r = rt.current,
    ev = E[idx],
    next = E[idx === hi && loop ? lo : idx + 1],
    bpm = (song.speed * speed) / 100,
    seconds = 60 / bpm,
    hide = mode === "Perform" || (mode === "Challenge" && laps >= 2);
  React.useLayoutEffect(() => {
    if (!hide) GuitarMotion.drawGuide($("stringGuide"), ev);
  }, [ev, hide]);
  const pick = (i: number) => {
    r.idx = i;
    I(i);
    T(E[i].tick);
  };
  effect(() => {
    r.live = true;
    try {
      r.neck = new LiveNeck();
      r.neck.onTap = async (i: number) => {
        await audio.ready();
        await audio.prepareNotes(E[r.idx].notes.map((n) => n.m));
        const n = E[r.idx].notes.find((n: any) => n.s === i);
        if (n)
          audio.playBuffer(
            audio.pluck(n.m),
            audio.now() + 0.01,
            0.6,
            0,
            1,
            bank,
          );
      };
    } catch {
      F(true);
    }
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((a) => devices(a.filter((d) => d.kind === "audioinput")));
    return () => {
      r.live = false;
      stop(true);
      off();
      r.neck?.observer.disconnect();
      if (r.neck) {
        r.neck.rig.repaint = null;
        cancelAnimationFrame(r.neck.raf);
        r.neck.scene.traverse((x: any) => {
          x.geometry?.dispose();
          x.material?.map?.dispose();
          x.material?.dispose();
        });
        r.neck.rig.pickScene.traverse((x: any) => {
          x.geometry?.dispose();
          x.material?.dispose();
        });
        r.neck.renderer.dispose();
      }
    };
  }, []);
  effect(() => {
    const n = r.neck;
    if (!n || flat) return;
    audio.timbre = sound;
    n.zoom = zoom;
    n.still = still;
    n.hands = hands;
    n.cues = cues && !hide;
    n.set(ev, mode === "Challenge" && laps ? null : next);
  }, [idx, zoom, hands, flat, still, mode, laps, hi, loop, cues, hide]);
  effect(() => {
    const t = $("tab" + idx),
      p = t?.parentElement;
    if (p)
      p.scrollTo({
        left: t.offsetLeft - (p.clientWidth - t.clientWidth) / 2,
        behavior: still ? "instant" : "smooth",
      });
  }, [idx, hide]);
  effect(() => {
    let url = "",
      gone = false;
    const el = $("backing");
    if (back) el.src = "/media/" + back.id;
    else if (song.track)
      blobDB(song.track).then((v) => {
        if (!gone && v) el.src = url = URL.createObjectURL(v);
      });
    else el.removeAttribute("src");
    return () => {
      gone = true;
      el.pause();
      if (url) URL.revokeObjectURL(url);
    };
  }, [back, song.track]);
  function off() {
    r.training = null;
    setTune("");
    clearInterval(r.timer);
    r.stream?.getTracks().forEach((t: any) => t.stop());
    r.stream = null;
    r.source?.disconnect();
    listen(false);
    level(0);
  }
  async function connect() {
    if (r.stream) return true;
    try {
      await audio.ready();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: device ? { exact: device } : undefined,
          echoCancellation: false,
          autoGainControl: false,
          noiseSuppression: false,
        },
      });
      if (!r.live) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      r.stream = stream;
      listen(true);
      devices(
        (await navigator.mediaDevices.enumerateDevices()).filter(
          (d) => d.kind === "audioinput",
        ),
      );
      const ctx = audio.context,
        an = ctx.createAnalyser();
      an.fftSize = 8192;
      r.source = ctx.createMediaStreamSource(stream);
      r.source.connect(an);
      const x = new Float32Array(8192);
      let count = 0,
        held = "",
        last = 0;
      r.timer = setInterval(() => {
        an.getFloatTimeDomainData(x);
        const e = E[r.idx],
          peak = x.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
        level(peak);
        if (r.training) {
          if (peak > 0.01 && peak < 0.97)
            r.training.frames.push(PitchLab.chroma(x, ctx.sampleRate));
          if (performance.now() > r.training.end) {
            const success = PitchLab.train(r.training.event, r.training.frames);
            calibrate(
              success
                ? "Saved your " + r.training.event.name + " sound locally."
                : "No clean match. Strum again with the other strings muted.",
            );
            r.training = null;
          }
        }
        if (peak < 0.007) {
          setTune("Pick one string.");
          held = "";
          count = 0;
          hint("Listening · play " + e.name);
          return;
        }
        const j = PitchLab.judge(x, ctx.sampleRate, e),
          pitch = PitchLab.pitch(x, ctx.sampleRate);
        if (pitch != null) {
          const cents = Math.round((pitch - Math.round(pitch)) * 100);
          setTune(
            Music.noteName(Math.round(pitch)) +
              " · " +
              (Math.abs(cents) <= 5
                ? "In tune"
                : Math.abs(cents) + " cents " + (cents < 0 ? "flat" : "sharp")),
          );
        } else setTune("Pick one open string.");
        hint(
          peak > 0.98
            ? "Input too loud. Lower the gain."
            : j.ok
              ? "Sounds like " + e.name + " · keep going"
              : pitch != null
                ? Music.noteName(Math.round(pitch)) +
                  " · " +
                  Math.round((pitch - Math.round(pitch)) * 100) +
                  " cents · Target " +
                  e.name
                : "Let " + e.name + " ring clearly.",
        );
        if (!r.wait) return;
        count = j.ok ? count + 1 : 0;
        if (
          ((count >= 3 && held !== e.name) || !e.notes.length) &&
          Date.now() - last > 350
        ) {
          last = Date.now();
          held = e.name;
          count = 0;
          if (r.idx === hi) {
            if (loop) pick(lo);
            else {
              r.ended = true;
              stop();
              off();
            }
          } else pick(r.idx + 1);
        }
      }, 90);
      return true;
    } catch (e) {
      off();
      say(
        "Check microphone access and choose an available input. " + e.message,
      );
      return false;
    }
  }
  function stop(save = true) {
    cancelAnimationFrame(r.frame);
    if (r.neck) {
      r.neck.hitRange = null;
      r.neck.strokeTime = 0;
      r.neck.returnZ = null;
      r.neck.cueEvent = null;
      r.neck.dirty = true;
      r.neck.render();
    }
    if (r.neck?.prepared) {
      r.neck.prepared = null;
      r.neck.rig.pose(r.neck, E[r.idx]);
      r.neck.dirty = true;
      r.neck.render();
    }
    clearInterval(r.scheduler);
    clearTimeout(r.backTimer);
    r.wait = false;
    run(false);
    audio.stop(bank);
    $("backing")?.pause();
    if (r.rec?.state === "recording") {
      r.rec.stop();
      R(false);
      off();
    }
    if (r.running && save && !r.capture && r.played > 1)
      append({
        id: Date.now(),
        song,
        bpm,
        seconds: Math.round(r.played),
        mode,
        lo,
        hi,
      });
    r.running = false;
    r.capture = false;
    r.played = 0;
  }
  function seek(i: number) {
    stop();
    r.ended = false;
    pick(Math.max(lo, Math.min(hi, i)));
  }
  function accompany(at: number, delay: number) {
    const el = $("backing");
    if (!el.src) return;
    el.volume = volume;
    el.preservesPitch = true;
    el.playbackRate = Math.min(4, Math.max(0.25, bpm / trackBpm));
    el.currentTime = offset + ((at / 960) * 60) / trackBpm;
    clearTimeout(r.backTimer);
    r.backTimer = setTimeout(
      () =>
        el
          .play()
          .catch(() =>
            say("Backing unavailable. Check the file or choose another."),
          ),
      Math.max(0, delay * 1000),
    );
  }
  async function start(capture = false) {
    if (r.running) return;
    try {
      await audio.ready();
      audio.timbre = sound;
      if (guide && !capture)
        await audio.prepareNotes(
          E.slice(lo, hi + 1).flatMap((e) => e.notes.map((n) => n.m)),
        );
      const waiting = mode === "Wait for me" && !capture;
      if (waiting && r.stream) off();
      if ((capture || waiting) && !(await connect())) return;
      if (!r.live || r.running) return;
      if (capture || r.ended || r.idx > hi || r.idx < lo) {
        pick(lo);
        r.ended = false;
      }
      if (loop || capture) pick(lo);
      const first = r.idx,
        from = E[first].tick + (first === lo ? trimA : 0),
        to = E[hi].tick + E[hi].duration - trimB,
        span = to - from,
        period = seconds / 960;
      if (span < 30) throw Error("Choose a longer passage.");
      let origin = audio.now() + (capture ? seconds * 4 + 0.09 : 0.085),
        pass = 0;
      if (capture) {
        const rec = (r.rec = new MediaRecorder(r.stream)),
          chunks: Blob[] = [];
        rec.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data);
        };
        const delay = origin - audio.now() + lag / 1000;
        rec.onstop = () => {
          const blob = new Blob(chunks, { type: rec.mimeType });
          if (blob.size) analyze(blob, delay);
        };
        rec.start();
        R(true);
        for (let k = 4; k > 0; k--)
          audio.click(origin - k * seconds, k === 4, bank);
      }
      r.running = true;
      r.wait = waiting;
      r.capture = capture;
      r.last = audio.now();
      run(true);
      round(0);
      result(null);
      const strokes: any[] = [];
      for (let i = first; i <= hi; i++) {
        const e = E[i],
          seq =
            pattern === "Saved rhythm" && song.patterns?.[i]
              ? song.patterns[i]
              : pattern === "Once" || e.notes.length <= 1
                ? "d"
                : pattern === "Downbeats"
                  ? "d-d-d-d-"
                  : "d-du-udu";
        for (
          let j = 0;
          j < (seq.length === 1 ? 1 : (e.beats * seq.length) / 4);
          j++
        ) {
          const dir = seq[j % seq.length];
          const time = e.tick + (j * 3840) / seq.length;
          if (
            dir !== "-" &&
            time < to &&
            (time >= from || (!j && i === first))
          ) {
            const strings = [...e.notes].sort((a, b) => a.s - b.s);
            const hits = dir === "u" ? strings.slice(-3).reverse() : strings;
            if (hits.length)
              strokes.push({ tick: Math.max(from, time), dir, e, hits });
          }
        }
      }
      let cursor = 0,
        beat = from;
      function schedule() {
        if (waiting) return;
        const horizon = audio.now() + 0.115;
        while (
          cursor < strokes.length &&
          origin + (strokes[cursor].tick - from) * period <= horizon
        ) {
          const { tick, dir, e, hits } = strokes[cursor++],
            t = origin + (tick - from) * period;
          if (
            guide &&
            !capture &&
            !r.stream &&
            t > audio.now() - 0.03 &&
            dir === "x"
          )
            audio.playBuffer(audio.mutedSound(), t, 0.57, 0, 0.13, bank);
          else if (guide && !capture && !r.stream && t > audio.now() - 0.03)
            hits.forEach((n: any, j: number) =>
              audio.playBuffer(
                audio.pluck(n.m),
                Math.max(
                  audio.now(),
                  t + Math.abs(n.s - hits[0].s) * (dir === "u" ? 0.008 : 0.012),
                ),
                e.notes.length === 1
                  ? 0.54
                  : (dir === "u" ? 0.21 : 0.29) * (1 - j * 0.042),
                0,
                Math.min(1.58, e.beats * seconds),
                bank,
              ),
            );
        }
        while (beat < to && origin + (beat - from) * period <= horizon) {
          if (click)
            audio.click(
              origin + (beat - from) * period,
              beat % (960 * (song.meter || 4)) === 0,
              bank,
            );
          beat += 960;
        }
      }
      if (!waiting) {
        schedule();
        r.scheduler = setInterval(schedule, 25);
        accompany(from, origin - audio.now());
      }
      let which = -1;
      function frame() {
        if (!r.running) return;
        const now = audio.now();
        r.played += now - r.last;
        r.elapsed += now - r.last;
        r.last = now;
        clock(Math.floor(r.elapsed));
        if (initial.limit && r.elapsed >= initial.limit) {
          stop();
          off();
          hint("Step complete. Continue when ready.");
          return;
        }
        if (!waiting) {
          let t = (audio.audibleAt() - origin) / period + from;
          if (t >= to) {
            if (!loop || capture) {
              r.ended = true;
              stop();
              return;
            }
            origin += span * period;
            t = from;
            cursor = 0;
            beat = from;
            which = -1;
            r.stroke = null;
            round(++pass);
            accompany(from, 0);
            schedule();
          }
          if (t < from) {
            if (capture) hint("Count in · " + Math.ceil((from - t) / 960));
          } else {
            while (which + 1 < strokes.length && strokes[which + 1].tick <= t)
              which++;
            const target = strokes[which];
            if (r.neck && target && r.stroke !== target) {
              r.stroke = target;
              r.neck.dir = target.dir;
              r.neck.hitRange = [target.hits[0].s, target.hits.at(-1).s];
              const following =
                strokes[which + 1] || (loop && !capture ? strokes[0] : null);
              r.neck.stride =
                ((strokes[which + 1]?.tick ?? to) - target.tick) * period;
              r.neck.nextDir = following?.dir;
              r.neck.returnZ = following ? r.neck.z(following.hits[0].s) : null;
              r.neck.strokeTime =
                performance.now() -
                Math.max(0, (t - target.tick) * period * 1000);
              r.neck.dirty = true;
              r.neck.render();
            }
            let i = r.idx;
            if (t < E[i].tick) i = first;
            while (i < hi && E[i + 1].tick <= t) i++;
            if (i !== r.idx) pick(i);
            else if (
              r.neck &&
              hands &&
              !still &&
              !flat &&
              E[i].notes.length > 0
            ) {
              const nextEvent =
                i < hi ? E[i + 1] : loop && !capture ? E[first] : null;
              const remaining =
                ((i < hi ? E[i + 1].tick : to) - t) * period * 1000;
              if (
                nextEvent &&
                nextEvent.name !== E[i].name &&
                (Music.chords[nextEvent.name] ||
                  (nextEvent.notes.length === 1 &&
                    nextEvent.notes[0].f > 0 &&
                    nextEvent.notes[0].f <= 6)) &&
                nextEvent.name !== "F" &&
                remaining <
                  Math.min(
                    355,
                    E[i].duration * period * 440,
                    Math.max(
                      50,
                      ((i < hi ? E[i + 1].tick : to) -
                        (target?.tick ?? E[i].tick)) *
                        period *
                        1000 -
                        82,
                    ),
                  ) &&
                !r.neck.prepared
              ) {
                const n = r.neck;
                n.prepared = nextEvent;
                n.rig.pose(n, nextEvent);
                n.rig.duration = Math.max(24, remaining - 12);
                n.dirty = true;
                n.render();
              }
            }
            if (!r.stamp || performance.now() - r.stamp > 35) {
              T(Math.floor(t));
              r.stamp = performance.now();
            }
          }
        }
        r.frame = requestAnimationFrame(frame);
      }
      frame();
    } catch (e) {
      stop(false);
      off();
      say(e.message);
    }
  }
  async function analyze(blob: Blob, delay: number | null) {
    try {
      await audio.ready();
      hint("Checking the take…");
      const data = await audio.context.decodeAudioData(
          await blob.arrayBuffer(),
        ),
        rows = review(
          data,
          E.slice(lo, hi + 1).map((e, i) =>
            i
              ? e
              : { ...e, tick: e.tick + trimA, beats: e.beats - trimA / 960 },
          ),
          bpm,
          delay,
        );
      const issue =
        rows.find((x) => x.ok === false) ||
        rows.find((x) => x.ms !== null && Math.abs(x.ms) > 95 && x.ok);
      const weak = issue ? { index: lo + issue.index } : null;
      const advice = issue
        ? issue.ok === false
          ? "Let " + issue.name + " ring slowly and check each string."
          : "Try " +
            issue.name +
            " a little " +
            (issue.ms > 0 ? "earlier." : "later.")
        : rows.some((x) => x.ok)
          ? "Keep that pulse. Try again with fewer cues."
          : "No clear match. Try a quieter room or a direct input.";
      const id = Date.now(),
        entry = {
          id,
          song,
          mode,
          bpm,
          lo,
          hi,
          trimA,
          trimB,
          seconds: Math.round(data.duration),
          rows,
          weak,
          advice,
          key: "take" + id,
        };
      await blobDB(entry.key, blob);
      append(entry);
      result(entry);
      hint(advice);
      say(advice);
    } catch (e) {
      say("Could not review the recording. " + e.message);
    }
  }
  function change(v: string) {
    stop();
    r.ended = false;
    off();
    M(v);
    S(v === "Follow" ? 50 : 100);
    G(!["Perform", "Wait for me"].includes(v));
    pick(lo);
  }
  effect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.code === "Space" &&
        !e.repeat &&
        !/INPUT|SELECT|BUTTON|TEXTAREA/.test(
          (e.target as HTMLElement).tagName,
        ) &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        playing ? stop() : start();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const beat = Math.floor(tick / 960) % (song.meter || 4);
  return (
    <>
      <audio id="backing" preload="metadata" />
      {finish && (
        <div className="row strip">
          <span>
            {stage} · {fmt(Math.max(0, initial.limit - elapsed))}
          </span>
          <button
            className="link"
            onClick={() => {
              stop();
              finish();
            }}
          >
            Next step <ArrowRight size={16} />
          </button>
        </div>
      )}
      <div className="row wrap studiohead">
        <div>
          <small>
            {song.by} · {song.tuning || "Standard"}{" "}
            {song.capo ? "· Capo " + song.capo : ""}
          </small>
          <h2>{song.name}</h2>
        </div>
        <div className="tools wrap">
          <select
            aria-label="Playing mode"
            value={mode}
            onChange={(e) => change(e.target.value)}
          >
            {modes.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <button
            aria-pressed={mic}
            className={mic ? "on" : "outline"}
            onClick={() => {
              stop();
              mic ? off() : connect();
            }}
          >
            <Mic size={17} />
            {mic ? "Listening" : "Listen"}
          </button>
          <button
            aria-pressed={record}
            className={"outline " + (record ? "rec" : "")}
            onClick={() => {
              if (record) stop();
              else {
                stop();
                start(true);
              }
            }}
          >
            <span className="red" />
            {record ? "Stop take" : "Record"}
          </button>
          <button
            title="Studio settings"
            aria-label="Studio settings"
            onClick={() => {
              stop();
              off();
              $("options").showModal();
            }}
          >
            <SlidersHorizontal size={20} />
          </button>
        </div>
      </div>
      <div className="stage">
        <div className="studioStrip">
          <select
            aria-label="Guitar sound"
            value={sound}
            onChange={(e) => {
              stop();
              setSound(e.target.value);
              audio.timbre = e.target.value;
            }}
          >
            <option value="Steel">Steel string</option>
            <option value="Nylon">Nylon string</option>
            <option value="Synth">Synth</option>
          </select>
          <span>
            {idx + 1} / {E.length}
          </span>
          <div className="rail">
            <i style={{ width: (100 * tick) / total + "%" }} />
          </div>
          <span>
            {sections.find((s) => s.start <= idx && s.end >= idx)?.name}
          </span>
        </div>
        <div className="row necktop">
          <div className="tools">
            <strong>{hide ? "•" : ev.name}</strong>
            <ChevronRight size={16} />
            <div>
              <small>{hide ? "Playing" : "Up next"}</small>
              <b>{hide ? fmt(elapsed) : next?.name || "Finish"}</b>
            </div>
          </div>
          <div className="pulse">
            {Array.from({ length: song.meter || 4 }, (_, i) => (
              <i className={beat === i ? "lit" : ""} key={i} />
            ))}
          </div>
          <div className="tools viewTools" hidden={hide}>
            {Object.keys((globalThis as any).lessonMotion || {}).length > 0 && (
              <button
                onClick={() => {
                  if (r.running) stop();
                  (globalThis as any).showChanges(ev.name + "-" + next?.name);
                }}
              >
                Recorded changes
              </button>
            )}
            {!flat && !hide && (
              <button
                aria-pressed={cues}
                className={cues ? "on" : ""}
                onClick={() => setCues(!cues)}
              >
                Notes
              </button>
            )}
            <button hidden={flat} id="perspective">
              Front view
            </button>
            <button hidden={flat} id="whole">
              Full guitar
            </button>
            <button hidden={flat} id="camera">
              Top view
            </button>
            <button
              hidden={flat}
              aria-pressed={hands}
              className={hands ? "on" : ""}
              onClick={() => hand(!hands)}
            >
              Hands
            </button>
            <button disabled={!r.neck && flat} onClick={() => F(!flat)}>
              {flat ? "3D" : "2D"}
            </button>
          </div>
        </div>
        <div
          className={
            "neck " +
            (left ? "reverse " : "") +
            (hide || flat ? "invisible" : "")
          }
        >
          <canvas
            id="neck"
            aria-label="Guitar fretboard. Drag to rotate. String positions are listed below."
          />
          <div id="floating" />
        </div>
        {(hide || flat) && (
          <div className="simple">
            {hide ? (
              <h2>Trust your rhythm.</h2>
            ) : (
              Music.strings.map((s: string, i: number) => (
                <div key={i}>
                  {s}
                  <strong>
                    {ev.notes.some((n) => n.s === i)
                      ? ev.notes
                          .filter((n) => n.s === i)
                          .map((n) => n.f + " · " + Music.noteName(n.m))
                      : "×"}
                  </strong>
                </div>
              ))
            )}
          </div>
        )}
        {!hide && <div id="stringGuide" className="stringGuide" role="group" />}
        {!hide && ev.tech && <div className="legend">{ev.tech}</div>}
        {!hide && (
          <div className="tabs">
            <div className="tabnames">
              {[..."eBGDAE"].map((s, i) => (
                <div key={i}>{s}</div>
              ))}
            </div>
            {E.map((e, i) => (
              <button
                key={i}
                id={"tab" + i}
                aria-current={idx === i ? "step" : undefined}
                aria-label={e.name + ", step " + (i + 1) + " of " + E.length}
                className={
                  "tab " +
                  (idx === i ? "selected " : "") +
                  (i < lo || i > hi ? "dim" : "")
                }
                style={{ minWidth: Math.min(205, Math.max(61, e.beats * 43)) }}
                onClick={() => seek(i)}
              >
                <b>{e.name}</b>
                {[5, 4, 3, 2, 1, 0].map((j) => (
                  <div key={j}>
                    <span>{e.notes.find((n) => n.s === j)?.f ?? ""}</span>
                  </div>
                ))}
                <em>
                  {e.tech ||
                    (e.notes.length === 1
                      ? "↓"
                      : pattern === "Saved rhythm"
                        ? song.patterns?.[i]
                            ?.replaceAll("d", "↓")
                            .replaceAll("u", "↑")
                            .replaceAll("-", "·")
                        : pattern === "Once"
                          ? "↓"
                          : pattern === "Downbeats"
                            ? "↓ ↓ ↓ ↓"
                            : "↓  ↓↑  ↑↓↑")}
                </em>
                {idx === i && (
                  <i
                    style={{
                      left:
                        Math.min(100, ((tick - e.tick) / e.duration) * 100) +
                        "%",
                    }}
                  />
                )}
              </button>
            ))}
          </div>
        )}
        <div className="row transport">
          <div className="tools">
            <button
              className={loop ? "on" : ""}
              aria-pressed={loop}
              title="Loop passage"
              onClick={() => {
                stop();
                Loop(!loop);
                pick(lo);
              }}
            >
              <Repeat2 size={20} />
            </button>
            <select
              aria-label="Passage"
              value={lo + "-" + hi}
              onChange={(e) => {
                stop();
                const [x, y] = e.target.value.split("-").map(Number);
                trimStart(0);
                trimEnd(0);
                L(x);
                H(y);
                pick(x);
              }}
            >
              <option value={"0-" + end}>Full song</option>
              {sections.map((s, i) => (
                <option key={i} value={s.start + "-" + s.end}>
                  {s.name}
                </option>
              ))}
              <option hidden value={lo + "-" + hi}>
                {lo + 1} – {hi + 1}
              </option>
            </select>
          </div>
          <div className="tools">
            <button title="Restart" onClick={() => seek(lo)}>
              <RotateCcw size={17} />
            </button>
            <button title="Previous" onClick={() => seek(idx - 1)}>
              <SkipBack size={19} />
            </button>
            <button
              className="play"
              aria-label={playing ? "Pause" : "Play"}
              onClick={() => (playing ? stop() : start())}
            >
              {playing ? (
                <Pause fill="currentColor" />
              ) : (
                <Play fill="currentColor" />
              )}
            </button>
            <button title="Next" onClick={() => seek(idx + 1)}>
              <SkipForward size={19} />
            </button>
            <button
              aria-pressed={click}
              title="Metronome"
              className={click ? "on" : ""}
              onClick={() => {
                stop();
                C(!click);
              }}
            >
              <Timer size={19} />
            </button>
          </div>
          <div className="tools">
            <span className="muted">{Math.round(bpm)} BPM</span>
            <select
              value={speed}
              aria-label="Speed"
              onChange={(e) => {
                stop();
                S(+e.target.value);
              }}
            >
              {[
                35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 110,
                125, 150,
              ].map((v) => (
                <option key={v} value={v}>
                  {v}%
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
      <div className="row wrap foot">
        <p aria-live="polite">
          {mic && <meter max="1" value={meter} />}{" "}
          {msg ||
            song.tip ||
            (mode === "Wait for me"
              ? "Press Play, then strum each shape. Mute between repeated chords."
              : "Drag to rotate · Tap a string to hear it · Space to play")}
        </p>
        <div className="tools">
          {/^https:\/\//i.test(song.link || "") && (
            <a target="_blank" rel="noreferrer" href={song.link}>
              Tutorial <ArrowUpRight size={15} />
            </a>
          )}
          <button
            onClick={() => {
              stop();
              off();
              edit();
            }}
          >
            Edit chart
          </button>
          <button
            className="outline"
            onClick={() => {
              stop();
              off();
              $("options").showModal();
            }}
          >
            Loop & backing
          </button>
        </div>
      </div>
      {take && (
        <>
          <Review h={take} open={open} />
          <button className="link" onClick={progress}>
            Compare recordings <ArrowRight />
          </button>
        </>
      )}
      <dialog id="options" aria-label="Studio settings">
        <div className="row">
          <h3>Studio settings</h3>
          <button
            aria-label="Close Studio settings"
            onClick={() => $("options").close()}
          >
            <X />
          </button>
        </div>
        <div className="formgrid">
          <label>
            First event
            <input
              type="number"
              min="1"
              max={hi + 1}
              value={lo + 1}
              onChange={(e) => {
                const v = Math.min(hi, Math.max(0, +e.target.value - 1));
                trimStart(0);
                trimEnd(0);
                L(v);
                pick(v);
                Loop(true);
              }}
            />
          </label>
          <label>
            Last event
            <input
              type="number"
              min={lo + 1}
              max={end + 1}
              value={hi + 1}
              onChange={(e) => {
                trimStart(0);
                trimEnd(0);
                H(Math.min(end, Math.max(lo, +e.target.value - 1)));
                pick(lo);
                Loop(true);
              }}
            />
          </label>
          <label>
            Start on beat
            <select
              value={trimA}
              onChange={(e) => {
                trimStart(+e.target.value);
                Loop(true);
                pick(lo);
              }}
            >
              {Array.from(
                {
                  length: Math.ceil(
                    (E[lo].duration - (lo === hi ? trimB : 0)) / 960,
                  ),
                },
                (_, i) => (
                  <option key={i} value={i * 960}>
                    {i + 1} of first event
                  </option>
                ),
              )}
            </select>
          </label>
          <label>
            End after beat
            <select
              value={trimB}
              onChange={(e) => {
                trimEnd(+e.target.value);
                Loop(true);
                pick(lo);
              }}
            >
              {Array.from({ length: Math.ceil(E[hi].beats) }, (_, i) => ({
                i,
                v: Math.max(0, E[hi].duration - (i + 1) * 960),
              }))
                .filter((o) => lo !== hi || o.v + trimA < E[hi].duration)
                .map(({ i, v }) => (
                  <option key={i} value={v}>
                    {i + 1} of last event
                  </option>
                ))}
            </select>
          </label>
          <label>
            Strumming
            <select value={pattern} onChange={(e) => P(e.target.value)}>
              {song.patterns && <option>Saved rhythm</option>}
              <option>Once</option>
              <option>Downbeats</option>
              <option>Down down-up up-down-up</option>
            </select>
          </label>
          <label>
            Zoom
            <input
              type="range"
              min=".75"
              max="1.35"
              step=".05"
              value={zoom}
              onChange={(e) => Z(+e.target.value)}
            />
          </label>
        </div>
        <div className="tools wrap">
          {[
            [guide, G, "Guide guitar"],
            [left, flip, "Left-handed"],
            [still, reduce, "Reduce motion"],
          ].map(([v, set, label]: any) => (
            <label key={label}>
              <input type="checkbox" checked={v} onChange={() => set(!v)} />{" "}
              {label}
            </label>
          ))}
        </div>
        <label>
          Backing track
          <select
            value={back?.id || ""}
            onChange={(e) => {
              const t = library.find((a: any) => a.id === e.target.value);
              setBack(t);
              setTrackBpm(tempoOf(t) || song.speed);
              align(t ? 0 : song.offset || 0);
            }}
          >
            <option value="">{song.track ? "Attached audio" : "None"}</option>
            {library
              .filter((x: any) => ["Jam", "Drums", "Workout"].includes(x.kind))
              .map((x: any) => (
                <option value={x.id} key={x.id}>
                  {x.name}
                </option>
              ))}
          </select>
        </label>
        <div className="formgrid">
          <label>
            Track BPM
            <input
              type="number"
              min="30"
              max="300"
              value={trackBpm}
              onChange={(e) => setTrackBpm(Math.max(1, +e.target.value))}
            />
          </label>
          <label>
            First beat (seconds)
            <input
              type="number"
              min="0"
              step=".01"
              value={offset}
              onChange={(e) => align(Math.max(0, +e.target.value))}
            />
          </label>
        </div>
        <label>
          Backing volume
          <input
            type="range"
            min="0"
            max="1"
            step=".05"
            value={volume}
            onChange={(e) => mix(+e.target.value)}
          />
        </label>
        <label>
          Microphone or interface
          <select
            value={device}
            onChange={(e) => {
              off();
              D(e.target.value);
            }}
          >
            <option value="">System default</option>
            {inputs
              .filter((d) => d.deviceId)
              .map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || "Input"}
                </option>
              ))}
          </select>
        </label>
        <div className="tools wrap">
          <button className="outline" onClick={() => (mic ? off() : connect())}>
            {mic ? "Stop input check" : "Check input & tuning"}
          </button>
          {mic && (
            <>
              <meter low={0.006} high={0.9} optimum={0.4} value={meter} />
              <span>{meter > 0.95 ? "Lower the gain" : tune}</span>
            </>
          )}
        </div>
        <p>
          Standard tuning, thickest first · E2 A2 D3 G3 B3 E4. Mute the strings
          to check for background noise, then pick one at a time.
        </p>
        <button
          className="outline"
          onClick={async () => {
            await audio.ready();
            const ctx = audio.context;
            calibrate(
              "Estimated output delay · " +
                Math.round(
                  1000 * ((ctx.outputLatency || 0) + (ctx.baseLatency || 0)),
                ) +
                " ms. Input delay depends on your device.",
            );
          }}
        >
          Check playback delay
        </button>{" "}
        {mic && ev.notes.length > 1 && (
          <div className="tools wrap">
            <button
              className="outline"
              onClick={() => {
                r.training = {
                  event: ev,
                  frames: [],
                  end: performance.now() + 3500,
                };
                calibrate("Strum " + ev.name + " twice now. Keep it ringing.");
              }}
            >
              Learn my {ev.name}
            </button>
            <button
              onClick={() => {
                r.training = null;
                localStorage.removeItem(PitchLab.profileKey(ev));
                calibrate("Personal reference cleared.");
              }}
            >
              Reset reference
            </button>
          </div>
        )}
        <p role="status">{test}</p>
        <label>
          Input delay correction (ms)
          <input
            type="number"
            value={lag}
            onChange={(e) => setLag(+e.target.value)}
          />
        </label>
        <p>
          Use headphones. Listen once to reveal input names. A positive delay
          shifts the expected attack later. Record gives four clicks, then one
          pass without guide guitar.
        </p>
        <label className="btn">
          <Upload /> Review an existing take
          <input
            type="file"
            hidden
            accept="audio/*"
            onChange={(e) => {
              if (e.target.files[0]) analyze(e.target.files[0], null);
              $("options").close();
            }}
          />
        </label>
        <p>
          Imported takes start on the first clear sound at the selected speed.
          Chord and timing estimates can be affected by noise.
        </p>
        <button
          className="primary"
          onClick={() => {
            off();
            $("options").close();
          }}
        >
          Done
        </button>
      </dialog>
    </>
  );
}
async function recognize(f: Blob) {
  if (location.hostname !== "127.0.0.1")
    throw Error("Sheet recognition is available in the Mac app.");
  const res = await fetch("/ocr", {
    method: "POST",
    headers: { "X-Strum": "local" },
    body: f,
  });
  if (!res.ok)
    throw Error("Could not read this page. Try a smaller, clearer crop.");
  return await res.text();
}
function chordsFrom(s: string) {
  return s
    .split(/\s+|[|,]/)
    .filter((k) => Object.hasOwn(Songs.shapes, k))
    .join(" ");
}
function Editor({ item, close, save }: any) {
  const [s, set] = state(item),
    [error, err] = state(""),
    [raw, text] = state(""),
    [mel, melody] = state(false),
    [busy, b] = state(false);
  const change = (v: any) => set((s: any) => ({ ...s, ...v }));
  effect(() => {
    $("editor").showModal();
  }, []);
  async function load(f: File) {
    if (!f) return;
    b(true);
    err("");
    try {
      const name = s.name || f.name.replace(/\.[^.]+$/, "");
      if (/\.(gp[x345]?|musicxml|xml|mxl)$/i.test(f.name)) {
        change(await scoreFile(f));
        err(
          "Review the first guitar staff and voice. Repeats and tempo changes may need editing.",
        );
      } else if (f.type.startsWith("image/") || /\.pdf$/i.test(f.name)) {
        const v = await recognize(f);
        text(v);
        change({ name, text: chordsFrom(v) || s.text });
        err(
          "Check the recognised chords against your sheet. Up to eight PDF pages.",
        );
      } else if (
        f.type.startsWith("audio/") ||
        /\.(mp3|m4a|wav|flac|ogg)$/i.test(f.name)
      ) {
        await audio.ready();
        const data = await audio.context.decodeAudioData(await f.arrayBuffer()),
          track = "audio" + Date.now();
        await blobDB(track, f);
        change({ name, track });
        const v = draft(data, mel);
        change(s.text.trim() ? { offset: v.offset } : v);
        err(
          "Audio attached. Check the pulse, first beat and draft before saving. A dash is a rest or unclear sound. Analysis uses up to 90 seconds.",
        );
      } else change({ name, text: await f.text() });
    } catch (e) {
      err(e.message);
    } finally {
      b(false);
    }
  }
  const field = (label: string, k: string, type = "text", step = 1) => (
    <label>
      {label}
      <input
        type={type}
        step={step}
        value={s[k] ?? ""}
        onChange={(e) =>
          change({ [k]: type === "number" ? +e.target.value : e.target.value })
        }
      />
    </label>
  );
  return (
    <dialog aria-label="Song arrangement" id="editor" onCancel={close}>
      <div className="row">
        <h3>{item.name ? "Edit arrangement" : "Add a song"}</h3>
        <button aria-label="Close arrangement" onClick={close}>
          <X />
        </button>
      </div>
      <p>
        Bring a recording, Guitar Pro file, MusicXML, chord sheet, photo or
        plain text tab. Your files stay on this Mac.
      </p>
      <div className="tools wrap">
        <label className="btn">
          <Upload />
          {busy ? "Reading…" : "Choose a file"}
          <input
            type="file"
            hidden
            disabled={busy}
            onChange={(e) => load(e.target.files[0])}
          />
        </label>
        <label>
          <input type="checkbox" checked={mel} onChange={() => melody(!mel)} />{" "}
          Detect melody instead of chords
        </label>
      </div>
      <div className="formgrid">
        {field("Song title", "name")}
        {field("Artist", "by")}
        {field("Tempo (BPM)", "speed", "number")}
        {field("Beats per chord", "unit", "number", 0.125)}
      </div>
      <label>
        Chart
        <textarea
          aria-label="Chart"
          rows={6}
          placeholder={"[Verse]\nG D Em C\n[Chorus]\nEm C G D"}
          value={s.text}
          onChange={(e) => change({ text: e.target.value })}
        />
      </label>
      <details>
        <summary>Chart help & supported chords</summary>
        <p>
          Use G/2 for two beats, 1:3 for high e at fret 3, 1:3+2:3 for
          simultaneous notes, or paste six plain tab lines, high e first. ASCII
          tab uses one step per attack. Put section titles on separate lines.
          Use ~slide, ~hammer or ~pull after a note.
        </p>
        <p>{Object.keys(Songs.shapes).join(" · ")}</p>
      </details>
      {raw && <textarea readOnly value={raw} rows={5} />}
      <div className="formgrid">
        {field("Capo", "capo", "number")}
        {field("Beats per bar", "meter", "number")}
        <label>
          Tuning
          <select
            value={s.tuning || "Standard"}
            onChange={(e) => change({ tuning: e.target.value })}
          >
            <option>Standard</option>
            <option>Drop D</option>
          </select>
        </label>
        {field("Difficulty", "level")}
        {field("Tutorial URL", "link", "url")}
        {field("First beat (sec)", "offset", "number", 0.01)}
      </div>
      {s.track && (
        <button onClick={() => change({ track: undefined })}>
          Detach audio
        </button>
      )}
      {error && <p className="gold">{error}</p>}
      <button
        className="primary"
        disabled={busy}
        onClick={() => {
          try {
            save({ ...s, by: s.by || "My arrangements" });
          } catch (e) {
            err(e.message);
          }
        }}
      >
        Save & play <ArrowRight size={16} />
      </button>
    </dialog>
  );
}
function LibraryView({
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
  const hit = memo(
    () =>
      library.flatMap((x: any) => {
        if (
          (course && x.course !== course) ||
          (filter !== "All" && filter !== x.kind)
        )
          return [];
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
    [library, filter, course, q, raw],
  );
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
        ...song,
        name: variant === "Lead" ? key + " " + scale + " · lead" : song.name,
        text,
        unit: variant === "Lead" ? 1 : song.unit,
        speed: t.override || tempo[t.id] || tempoOf(t) || speed,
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
              className={item.ext === "mp3" ? "audio" : ""}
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
            <button onClick={bookmark}>
              <Bookmark size={16} /> Bookmark
            </button>
            <button
              onClick={() =>
                setEdit({
                  ...starter,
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
                    { ...starter, name: "Build a barre", text: "Am F C G" },
                    {
                      ...starter,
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
              onClick={() => K(x)}
            >
              {x}
            </button>
          ))}
        </div>
        <select
          aria-label="Collection"
          value={course}
          onChange={(e) => B(e.target.value)}
        >
          <option value="">All collections</option>
          {Array.from(new Set<string>(library.map((x: any) => x.course))).map(
            (c) => (
              <option key={c}>{c}</option>
            ),
          )}
        </select>
      </div>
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
      {hit.slice(0, count).map(row)}
      {hit.length > count && (
        <button onClick={() => more(count + 45)}>Show more</button>
      )}
    </>
  );
}
function Review({ h, open }: any) {
  const pace = Math.round((h.bpm / h.song.speed) * 100),
    canRaise =
      h.rows.length > 0 &&
      h.rows.every(
        (x: any) => x.ok === true && x.ms != null && Math.abs(x.ms) < 95,
      ) &&
      pace < 100;
  return (
    <div className="panel">
      <div className="row wrap">
        <span>{h.advice}</span>
        {canRaise && (
          <button
            className="primary"
            onClick={() =>
              open(h.song, {
                lo: h.lo,
                hi: h.hi,
                mode: "Play along",
                speed: Math.min(100, pace + 5),
                loop: true,
              })
            }
          >
            Try {Math.min(100, pace + 5)}% speed
          </button>
        )}
        {h.weak && (
          <button
            className="primary"
            onClick={() =>
              open(h.song, {
                lo: Math.max(0, h.weak.index - 1),
                hi: h.weak.index,
                mode: "Follow",
                loop: true,
              })
            }
          >
            Practise this part
          </button>
        )}
      </div>
      <div className="results">
        {h.rows.map((x: any, i: number) => (
          <button
            key={i}
            className={x.ok === true ? "yes" : x.ok === false ? "gold" : ""}
            onClick={() =>
              open(h.song, { lo: h.lo + i, hi: h.lo + i, loop: true })
            }
          >
            {x.name}
            <em>
              {x.ok == null ? "Unclear" : x.ok ? "Likely match" : "Check"}{" "}
              {x.ms != null && x.ok != null
                ? Math.abs(x.ms) + " ms " + (x.ms < 0 ? "early" : "late")
                : ""}
            </em>
          </button>
        ))}
      </div>
    </div>
  );
}
function Clip({ id }: any) {
  const [url, set] = state("");
  effect(() => {
    let u = "",
      live = true;
    blobDB(id).then((v) => {
      if (v && live) set((u = URL.createObjectURL(v)));
    });
    return () => {
      live = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [id]);
  return url ? (
    <audio controls src={url} />
  ) : (
    <p>Audio is stored in the original browser.</p>
  );
}
function Progress({ history, log, open, say }: any) {
  const week = history.filter((h: any) => Date.now() - h.id < 604800000),
    takes = history.filter((h: any) => h.key),
    [q, Q] = state(""),
    [done, set] = useSaved("sl-mastered", []);
  const filtered = history.filter((h: any) =>
    h.song.name.toLowerCase().includes(q.toLowerCase()),
  );
  const compareSong = filtered.find((v: any) => v.key && v.rows?.length)?.song
    .name;
  const scores = filtered
    .filter((h: any) => h.rows?.length && h.key && h.song.name === compareSong)
    .map((h: any) => {
      const clear = h.rows.filter((r: any) => r.ok != null),
        pulse = clear.filter((r: any) => r.ms != null);
      return {
        ...h,
        accuracy: clear.length
          ? Math.round(
              (100 * clear.filter((r: any) => r.ok).length) / clear.length,
            )
          : null,
        coverage: clear.length / Math.max(1, h.rows.length),
        timing: pulse.length
          ? Math.round(
              pulse.reduce((s: number, r: any) => s + Math.abs(r.ms), 0) /
                pulse.length,
            )
          : null,
      };
    });
  const best = scores
    .filter(
      (h: any) =>
        h.accuracy >= 80 &&
        h.coverage >= 0.75 &&
        h.timing !== null &&
        h.timing <= 100,
    )
    .sort((a: any, b: any) => b.bpm - a.bpm)[0];
  return (
    <>
      <div className="heading">
        <div>
          <small>Last seven days</small>
          <h1>Your progress</h1>
        </div>
      </div>
      <div className="panel">
        <h3>
          {fmt(week.reduce((a: number, h: any) => a + h.seconds, 0))} practised
          · {week.filter((h: any) => h.key).length} takes
        </h3>
        <p>
          {takes[0]?.advice ||
            "Record a take in Studio to see your first review."}
        </p>
        <p>Played independently · {done.join(", ") || "No songs marked yet"}</p>
      </div>
      {history.length > 0 && (
        <Find q={q} set={Q} text="Filter sessions by song" />
      )}
      {!history.length && (
        <button className="primary" onClick={() => open(starter)}>
          Start your first session
        </button>
      )}
      {q && !filtered.length && (
        <div className="emptyState">
          No sessions found. <button onClick={() => Q("")}>Clear search</button>
        </div>
      )}
      {scores.length > 0 && (
        <div className="panel">
          <h3>
            {scores.length > 1 ? "Compare takes" : "Your take"} · {compareSong}
          </h3>
          <p>
            {best
              ? "Fastest reviewed take · " +
                Math.round(best.bpm) +
                " BPM on " +
                best.song.name
              : "Record a clear pass to establish your comfortable pace."}
          </p>
          {[scores.at(-1), ...(scores.length > 1 ? [scores[0]] : [])].map(
            (h, i) => (
              <div key={i} className="row wrap line">
                <span>
                  {i ? "Latest" : "First"} · {h.song.name}
                  <em>
                    {h.accuracy == null
                      ? "Not enough signal"
                      : h.accuracy + "% likely matches on readable sounds"}{" "}
                    ·{" "}
                    {h.timing == null
                      ? "Timing unclear"
                      : h.timing + " ms average offset"}{" "}
                    · {Math.round(h.coverage * 100)}% readable
                  </em>
                </span>
                <Clip id={h.key} />
              </div>
            ),
          )}
        </div>
      )}
      {filtered.map((h: any) => (
        <section key={h.id} className="line">
          <div className="row wrap">
            <button onClick={() => open(h.song)}>
              <Play size={16} />
              {h.song.name}
            </button>
            <em>
              {new Date(h.id).toLocaleString()} · {h.mode} · {Math.round(h.bpm)}{" "}
              BPM · {fmt(h.seconds)}
            </em>
            <button
              onClick={() =>
                set(
                  done.includes(h.song.name)
                    ? done.filter((n: string) => n !== h.song.name)
                    : [...done, h.song.name],
                )
              }
            >
              {done.includes(h.song.name)
                ? "✓ Independent"
                : "Mark independent"}
            </button>
          </div>
          {h.key && (
            <>
              <div className="tools wrap">
                <Clip id={h.key} />
                <button
                  onClick={async () => {
                    const b = await blobDB(h.key);
                    if (b)
                      saveFile(
                        h.song.name +
                          (b.type.includes("mp4") ? ".m4a" : ".webm"),
                        b,
                      );
                  }}
                >
                  <Download size={17} /> Save audio
                </button>
                <button
                  onClick={() => {
                    if (confirm("Delete this recording and its review?")) {
                      blobDB(h.key, null);
                      log(history.filter((x: any) => x.id !== h.id));
                    }
                  }}
                >
                  Delete
                </button>
              </div>
              <Review h={h} open={open} />
            </>
          )}
        </section>
      ))}
    </>
  );
}
createRoot($("root")).render(<App />);
