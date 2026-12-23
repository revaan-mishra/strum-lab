import {
  loadPublicIndex,
  loadPublicSong,
  isPublicEntry,
  PublicEntry,
} from "./publicCatalog";
import React, { useState as state, useEffect as effect } from "react";

import {
  AudioLines,
  Play,
  Repeat2,
  Settings2,
  Plus,
  Music2,
  BookOpen,
  Disc3,
  Sun,
  X,
  Download,
  Upload,
  Guitar,
  Menu,
} from "lucide-react";

import {
  Song,
  catalog,
  starter,
  warm,
  timeline,
  libraryCompatibility,
  shapeNames,
  getLegacy,
  fromLesson,
} from "./engine";

import { read, write, writeBatch } from "./storage";

import { caution, identity } from "./engine";

import { createRoot } from "react-dom/client";

import { learningPath, type Lesson } from "./learn";
import { Online } from "./Search";
import { rankBySearch, recommendSongs } from "./discovery";
import {
  Entry,
  fetchCollection,
  forgetLibrary,
  libraryLink,
  applyFilters,
  buildEntries,
  countChoices,
  kindOf,
  levelOf,
  levelSearch,
  levelWord,
  loadCollection,
  noFilters,
  partFor,
  partName,
  placeName,
  removeCollection,
  saveCollection,
  slim,
} from "./collection";
import { SongFilters } from "./SongFilters";
import { PrivateLibrary } from "./PrivateLibrary";

import { Studio } from "./Studio";

import { LibraryView } from "./LibraryView";
import {
  LearningLibrary,
  lessonFor,
  lessonOptions,
  markPracticed,
  nextLesson,
  practiceKey,
  readPractice,
  normalizePractice,
} from "./LearningLibrary";

import { Tuner } from "./Tuner";
import { Editor } from "./Editor";

import { Clip } from "./Clip";
import { $, saveFile, useSaved, Find } from "./shared";

const pages = ["Home", "Songs", "Studio", "Library"],
  icons = [Sun, Music2, Guitar, BookOpen];
const legacy = [
  "strum-lab-studio.1",
  "strum-lab.practice.v2",
  "strum.playalong.1",
];
try {
  if (!read("sl-before-score", null) && localStorage.getItem("sl-current"))
    write("sl-before-score", {
      current: read("sl-current", null),
      songs: read("sl-songs", []),
    });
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
  const [page, go] = state(() =>
      new URLSearchParams(window.location.search).get("view") === "library"
        ? "Library"
        : "Home",
    ),
    [songs, setSongs] = useSaved(
      "sl-songs",
      getLegacy(read("sl-backup", {})).filter(valid),
    ),
    [current, select] = useSaved("sl-current", starter),
    [history, log] = useSaved("sl-history", []),
    [book, mark] = useSaved("sl-marks", []),
    [plays, setPlays] = useSaved("sl-plays", false),
    [tuning, setTuning] = state(false);
  const [library, setLib] = state<any[]>([]),
    [info, setInfo] = state(""),
    [edit, setEdit] = state<Song | null>(null),
    [query, search] = state(""),
    [initial, setInitial] = state<any>({}),
    [drawer, toggle] = state(false),
    [back, setBack] = state<any>(null),
    [notice, say] = state(""),
    [visibleSongs, setVisibleSongs] = state(40),
    [collection, setCollection] = state<Song[]>([]),
    [filters, setFilters] = state(noFilters);
  const [publicSongs, setPublicSongs] = state<PublicEntry[]>([]);
  const [publicStatus, setPublicStatus] = state("Loading public collection…");
  const [openingPublic, setOpeningPublic] = state("");
  effect(() => {
    let live = true;
    loadPublicIndex()
      .then((rows) => {
        if (live) {
          setPublicSongs(rows);
          setPublicStatus("");
        }
      })
      .catch((error) => {
        if (live) setPublicStatus(error.message);
      });
    return () => {
      live = false;
    };
  }, []);
  effect(() => {
    let live = true;
    loadCollection().then(async (list) => {
      if (live && list.length) setCollection(list);
      const link = libraryLink();
      if (!live || !link || location.hostname === "127.0.0.1") return;
      // Show the copy in this browser at once, then pick up any newer upload.
      try {
        const latest = await fetchCollection(
          link.repo,
          link.key,
          list.length ? link.tag : "",
        );
        if (live && latest) setCollection(latest);
      } catch (e) {
        if (live && navigator.onLine)
          say("Song library was not updated. " + e.message);
      }
    });
    return () => {
      live = false;
    };
  }, []);
  const byId = React.useMemo(
    () => new Map([...publicSongs, ...collection].map((s) => [s.id, s])),
    [collection, publicSongs],
  );
  const playableSaved: Song[] = React.useMemo(
    () => songs.filter(valid),
    [songs],
  );
  const all: Song[] = React.useMemo(
      () => [...playableSaved, ...catalog],
      [playableSaved],
    ),
    song: Song = React.useMemo(
      () =>
        valid(current)
          ? (!current.id &&
              !current.version &&
              !current.patterns &&
              catalog.find(
                (c) =>
                  c.text === current.text &&
                  c.name === current.name &&
                  c.speed === current.speed &&
                  c.by === current.by &&
                  !current.track &&
                  !current.capo,
              )) ||
            // Built-in songs always open in their latest version.
            (!current.version && catalog.find((c) => c.id === current.id)) ||
            current
          : starter,
      [current],
    );
  // Every place that lists songs reads from this one list.
  const entries = React.useMemo(
    () => buildEntries(collection, playableSaved, catalog, publicSongs),
    [collection, playableSaved, publicSongs],
  );
  function scan() {
    // Personal media is an optional loopback-server enhancement, never a
    // prerequisite for the public learning library.
    if (location.hostname !== "127.0.0.1") return;
    setInfo("Reading personal media…");
    fetch("/library", { headers: { "X-Strum": "local" } })
      .then((r) => {
        if (!r.ok) throw Error("Personal media unavailable");
        return r.json();
      })
      .then((l) => {
        if (!Array.isArray(l)) throw Error("Invalid personal media list");
        setLib(l);
        setInfo(
          l.length
            ? new Set(l.map((a: any) => a.course)).size +
                " collections · " +
                l.length +
                " resources"
            : "No personal media found.",
        );
      })
      .catch(() => setInfo("Personal media unavailable."));
  }
  effect(scan, []);
  effect(() => {
    const dismiss = (e: any) => {
      if (e.type === "keydown" && e.key !== "Escape") return;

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
    if (p !== "Studio") {
      // Coming back to Studio, a lesson is still that lesson.
      setInitial(({ lesson }: any) => (lesson ? { lesson } : {}));
      setBack(null);
    }
    toggle(false);
    search("");
    go(p);
    window.scrollTo(0, 0);
  }
  function open(s: Song, opts: any = {}) {
    if (isPublicEntry(s)) {
      if (openingPublic) return;
      setOpeningPublic(s.id!);
      setPublicStatus("Opening " + s.name + "…");
      loadPublicSong(s)
        .then((loaded) => {
          const issue = libraryCompatibility(loaded);
          if (issue) throw Error(issue);
          setPublicStatus("");
          open(loaded, opts);
        })
        .catch((error) => {
          setPublicStatus(
            error.message || "This arrangement cannot be played.",
          );
          say(error.message || "This arrangement cannot be played.");
        })
        .finally(() => setOpeningPublic(""));
      return;
    }
    if (!valid(s))
      return say("This arrangement needs editing before playback.");
    if (!opts.limit) {
      select(s);
    }
    setInitial({ ...opts, id: Date.now() });
    setBack(opts.back || null);
    nav("Studio");
  }
  function store(s: Song) {
    timeline(s);
    const previous = songs.find(
      (v: Song) => identity(v) === identity(edit || s),
    );
    const item = {
      ...s,
      id: previous?.id || crypto.randomUUID(),
      version: Date.now(),
    };
    setSongs([item, ...songs.filter((v: Song) => v !== previous)]);
    setEdit(null);
    open(item);
  }
  function append(entry: any) {
    log((prev: any[]) => [{ ...entry, song: slim(entry.song) }, ...prev]);
  }
  const { events, sections } = React.useMemo(() => timeline(song), [song]);
  const played = React.useMemo(
    () =>
      history
        .map((h) => ({
          ...h,
          song: h.song?.ref ? byId.get(h.song.id) : h.song,
        }))
        .filter((h) => h.song),
    [history, byId],
  );
  const recent = React.useMemo(() => {
    const seen = new Map<string, Song>();
    for (const h of played) {
      if (seen.size === 4) break;
      if (!seen.has(identity(h.song)) && valid(h.song))
        seen.set(identity(h.song), h.song);
    }
    return [...seen.values()];
  }, [played]);
  const changeAt = events.findIndex(
    (e, i) => i >= 1 && events[i - 1].name !== e.name,
  );
  const resume = read("sl-resume", {}),
    saved =
      resume.id === identity(song) &&
      resume.version === song.version &&
      events[resume.index]
        ? resume.index
        : 0;
  const practiced = readPractice(),
    firstLesson = nextLesson(practiced),
    lesson = lessonFor(song, initial.lesson);
  const lessonNumber = firstLesson && learningPath.indexOf(firstLesson) + 1;
  // Someone working through the lessons sees where they are, then the next one.
  const course = lesson && learningPath.includes(lesson) ? lesson : undefined,
    upNext = course && practiced.includes(course.id) ? firstLesson : course;
  function finish(done: Lesson) {
    if (!markPracticed(done.id))
      return say("Your progress could not be saved in this browser.");
    const next = nextLesson(readPractice());
    if (!next) {
      say("You’ve practiced every lesson. Pick a song to play next.");
      return nav("Songs");
    }
    open(next.song, lessonOptions(next));
  }
  const newcomer = !history.length && !plays && !practiced.length;
  const lastSection = sections.find(
    (s) => s.start <= saved && s.end >= saved,
  )?.name;
  const typed = React.useDeferredValue(query);
  const found = React.useMemo(() => {
    const titles = rankBySearch(entries, typed, (e) => e);
    return [...new Set([...titles, ...levelSearch(entries, typed)])];
  }, [entries, typed]);
  // Two arrangements with the same title and artist need a way to tell them apart.
  const versions = React.useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const e of entries) {
      const key = e.name + "|" + e.artist;
      groups.set(key, [...(groups.get(key) || []), e.id]);
    }
    const numbers = new Map<string, number>();
    for (const ids of groups.values())
      if (ids.length > 1) ids.forEach((id, i) => numbers.set(id, i + 1));
    return numbers;
  }, [entries]);
  // “easy” lists a level, so say so.
  const levelNamed = levelWord(typed);
  const counts = React.useMemo(
    () => countChoices(found, filters),
    [found, filters],
  );
  const matches = React.useMemo(
    () => applyFilters(found, filters, !!typed.trim()),
    [found, filters, typed],
  );
  effect(() => setVisibleSongs(40), [query, filters]);
  // First chord changes of the song on Home. Unlabelled tabs show their notes.
  const opening = React.useMemo(() => {
    const shape = shapeNames(song, events);
    const named = events
      .map((e) =>
        e.chord
          ? shape(e.chord)
          : e.notes.length > 1
            ? e.name
            : shape(e.over || ""),
      )
      .filter((name) => name && name !== "Stack");
    const names = named.length
      ? named
      : events.filter((e) => e.notes.length === 1).map((e) => e.name);
    return names.filter((name, i) => name !== names[i - 1]).slice(0, 4);
  }, [song, events]);
  const recommendations = React.useMemo(() => {
    // Reading every chart is slow, so the collection is narrowed by its listed chords.
    const chords = new Set(events.map((e) => e.chord || e.over || e.name));
    const near = collection
      .filter((s) => s.id === s.group && s.chords?.length)
      .map((s) => ({
        s,
        score:
          s.chords!.filter((c) => chords.has(c)).length / s.chords!.length +
          (s.by === song.by ? 1 : 0) -
          (levelOf(s) === "Advanced" ? 0.5 : 0),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 24)
      .map(({ s }) => s);
    return recommendSongs(
      [...catalog, ...playableSaved.slice(0, 150), ...near],
      song,
      identity,
      (item) => timeline(item).events,
    );
  }, [playableSaved, collection, song, events]);
  async function importCollection(file: File) {
    try {
      say("Reading the song library…");
      const list = await saveCollection(file);
      forgetLibrary();
      setCollection(list);
      say(
        `${new Set(list.map((s) => s.group || s.id)).size} songs are ready in this browser.`,
      );
    } catch (e) {
      say(e.message);
    }
  }
  const connectLibrary = (
    <PrivateLibrary
      ready={(list: Song[]) => {
        setCollection(list);
        say(`Library ready: ${list.length} parts.`);
        $("settings").close();
      }}
    />
  );
  const libraryInput = (label: string, cls = "btn") => (
    <label className={cls}>
      <Upload size={16} /> {label}
      <input
        hidden
        type="file"
        aria-label={label}
        accept=".gz,.json,application/gzip"
        onChange={(e) => {
          if (e.target.files[0]) importCollection(e.target.files[0]);
          e.target.value = "";
          $("settings").close();
        }}
      />
    </label>
  );
  const publicBass = publicSongs.filter(
    (s) => s.part?.trim().toLowerCase() === "bass",
  ).length;
  const publicSummary = `${(publicSongs.length - publicBass).toLocaleString()} guitar parts ready to play`;
  function songLine(entry: Entry, i: number) {
    const s = partFor(entry, filters),
      unsupported = isPublicEntry(s) && s.part?.trim().toLowerCase() === "bass",
      isSaved = entry.source === "Saved";
    return (
      <div className="songLine line" key={entry.id}>
        <div className="row">
          <button
            className="entry grow"
            disabled={Boolean(openingPublic) || unsupported}
            onClick={() => open(s)}
          >
            {art(i)}
            <span className="grow">
              {s.name}{" "}
              <em>
                {s.by || "Unknown artist"}
                {entry.source !== "Public collection" &&
                  " · " + placeName(entry.source)}
              </em>
              <em className="facts">
                <i data-level={levelOf(s)}>{levelOf(s)}</i>
                <i>{kindOf(s)}</i>
                {s.tuning && s.tuning !== "Standard" && <i>{s.tuning}</i>}
                {!!s.capo && <i>Capo {s.capo}</i>}
                {versions.has(entry.id) && (
                  <i>Version {versions.get(entry.id)}</i>
                )}
                {caution(s) && <i>{caution(s)}</i>}
                {unsupported && <i>Unavailable for guitar</i>}
                {isPublicEntry(s) && s.timed !== undefined && s.timed < 100 && (
                  <i>Rhythm is approximate</i>
                )}
              </em>
            </span>
            <Play size={17} />
          </button>
          {page === "Songs" && !isPublicEntry(s) && (
            <button onClick={() => setEdit({ ...s })}>
              {isSaved ? "Edit" : "Adapt"}
            </button>
          )}
          {page === "Songs" && isSaved && (
            <button
              aria-label={"Remove " + s.name}
              onClick={() => {
                if (confirm("Remove " + s.name + " from your shelf?")) {
                  setSongs(songs.filter((v: Song) => v !== s));
                  if (identity(s) === identity(song)) select(starter);
                }
              }}
            >
              <X size={17} />
            </button>
          )}
        </div>
        {entry.parts.length > 1 && (
          <div
            className="partList"
            role="group"
            aria-label={"Parts of " + s.name}
          >
            {entry.parts.map((part) => (
              <button
                key={part.id}
                disabled={
                  Boolean(openingPublic) ||
                  (isPublicEntry(part) &&
                    part.part?.trim().toLowerCase() === "bass")
                }
                onClick={() => open(part)}
              >
                {partName(part)}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
  function playableEntry(s: Song, i: number, reason?: string) {
    return (
      <button
        className="entry grow"
        disabled={Boolean(openingPublic)}
        onClick={() => open(s)}
      >
        {art(i)}
        <span className="grow">
          {s.name}
          <em>
            {s.by || "Unknown artist"} ·{" "}
            {playableSaved.includes(s)
              ? "Saved"
              : s.group
                ? "Collection"
                : "Built-in"}
            {" · " + (reason || s.speed + " BPM")}
            {s.capo ? " · Capo " + s.capo : ""}
          </em>
        </span>
        <Play size={17} />
      </button>
    );
  }
  function recommendedSection() {
    return (
      <section
        className="songRecommendations"
        aria-label="Recommended practice"
      >
        <h3>Practise next</h3>
        {recommendations.map(({ song: next, reason }, i) => (
          <div className="row line" key={identity(next)}>
            {playableEntry(next, i, reason)}
          </div>
        ))}
      </section>
    );
  }
  const add = () =>
    setEdit({ name: "", by: "", text: "", speed: 80, meter: 4, unit: 4 });
  async function restore(file: File) {
    try {
      if (file.size > 20 * 1024 * 1024)
        throw Error("Choose a backup smaller than 20 MB.");
      const d = JSON.parse(await file.text()),
        arr = Array.isArray(d)
          ? d
          : d?.version === 2 && Array.isArray(d.list)
            ? d.list.map(fromLesson)
            : d?.songs;
      if (!Array.isArray(arr) || !arr.every(valid))
        throw Error("Choose a Strum Lab chart export. No songs were changed.");
      const seen = new Set(songs.map(identity));
      const added = arr.filter((s: Song) => {
        const key = identity(s);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      const nextSongs = [...songs, ...added];
      const nextHistory =
        d?.format === "SL2" &&
        Array.isArray(d.history) &&
        d.history.every((h: any) => valid(h.song))
          ? [
              ...history,
              ...d.history.filter(
                (h: any) => !history.some((v: any) => v.id === h.id),
              ),
            ]
          : history;
      const nextMarks =
        d?.format === "SL2" && Array.isArray(d.marks)
          ? [
              ...book,
              ...d.marks.filter(
                (h: any) => h && !book.some((v: any) => v.id === h.id),
              ),
            ]
          : book;
      const nextPractice = normalizePractice([
        ...readPractice(),
        ...(d?.format === "SL2" ? normalizePractice(d.learningPractice) : []),
      ]);
      writeBatch({
        "sl-songs": nextSongs,
        "sl-history": nextHistory,
        "sl-marks": nextMarks,
        [practiceKey]: nextPractice,
      });
      setSongs(nextSongs);
      log(nextHistory);
      mark(nextMarks);
      window.dispatchEvent(new StorageEvent("storage", { key: practiceKey }));
      say(
        `Backup merged: ${added.length} new songs saved. Existing songs kept.`,
      );
    } catch (e) {
      say(e.message);
    }
  }
  return (
    <>
      <header>
        <div className="top">
          <button className="brand" onClick={() => nav("Home")}>
            <AudioLines size={31} strokeWidth={2.4} />
            Strum Lab
          </button>
          <nav aria-label="Main" className={drawer ? "shown" : ""}>
            {pages.map((p, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={p}
                  aria-current={page === p ? "page" : undefined}
                  className={page === p ? "active" : ""}
                  onClick={() => {
                    nav(p);
                  }}
                >
                  <Icon size={17} />
                  {p}
                </button>
              );
            })}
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
        {page === "Home" && (
          <>
            <form
              className="homeSearch"
              onSubmit={(e) => {
                e.preventDefault();
                nav("Songs");
                search(query);
              }}
            >
              <Find q={query} set={search} text="Song or artist" />
              <button className="primary">Find songs</button>
            </form>
            <p role="status">{publicStatus || publicSummary}</p>
            {query.trim() && (
              <section className="homeMatches" aria-label="Playable matches">
                <h3>Songs you can play</h3>
                {found.slice(0, 6).map(songLine)}
                {found.length > 6 && (
                  <button
                    className="link"
                    onClick={() => {
                      nav("Songs");
                      search(query);
                    }}
                  >
                    See all {found.length} →
                  </button>
                )}
                {!found.length && (
                  <p>
                    Nothing here yet. Press Find songs to look on chart sites.
                  </p>
                )}
              </section>
            )}

            {upNext ? (
              <div className="hero welcome">
                <div className="eyebrow">
                  <span className="dot" /> Lesson{" "}
                  {learningPath.indexOf(upNext) + 1} of {learningPath.length}
                </div>
                <h2>{upNext.title}</h2>
                <p>{upNext.description}</p>
                <button
                  className="primary"
                  onClick={() => open(upNext.song, lessonOptions(upNext))}
                >
                  <Play size={16} fill="currentColor" /> Start lesson
                </button>
                <button className="plain" onClick={() => nav("Library")}>
                  All lessons
                </button>
              </div>
            ) : newcomer && firstLesson ? (
              <div className="hero welcome">
                <h2>New to guitar?</h2>
                <p>
                  Tune up, then play your first notes. Lesson 1 takes about{" "}
                  {firstLesson.minutes} minutes and uses no chords.
                </p>
                <button className="primary" onClick={() => setTuning(true)}>
                  <Play size={16} fill="currentColor" /> Tune up and start
                </button>
                <button className="plain" onClick={() => setPlays(true)}>
                  I already play
                </button>
              </div>
            ) : (
              <div className="hero">
                <div className="eyebrow">
                  <span className="dot" />{" "}
                  {history.length
                    ? "Pick up where you left off"
                    : "A song to start with"}
                </div>
                <h2>{song.name}</h2>
                <p>
                  {song.by} <i /> {levelOf(song)} <i /> {song.speed} BPM
                  {saved ? " · " + lastSection : ""}
                </p>
                <div className="chords">
                  {opening.map((name, i) => (
                    <b key={i}>{name}</b>
                  ))}
                </div>
                <button
                  className="primary"
                  onClick={() =>
                    open(song, {
                      index: saved,
                      // A first try at a new song starts slowly.
                      speed: saved ? resume.speed : history.length ? 100 : 70,
                    })
                  }
                >
                  <Play size={16} fill="currentColor" />{" "}
                  {saved ? "Resume · " + lastSection : "Open song"}
                </button>
                {saved > 0 && (
                  <button className="plain" onClick={() => open(song)}>
                    Start over
                  </button>
                )}
              </div>
            )}
            <div className="drills">
              <button
                onClick={() =>
                  open(song, {
                    lo: Math.max(0, changeAt - 1),
                    hi: changeAt < 1 ? events.length - 1 : changeAt,
                    speed: 65,
                    loop: true,
                  })
                }
              >
                <Repeat2 />
                Practise a change
              </button>
              <button
                onClick={() =>
                  open(song, {
                    rhythm: true,
                    click: true,
                    speed: 75,
                    loop: true,
                  })
                }
              >
                <AudioLines />
                Focus on rhythm
              </button>
              <button onClick={() => open(warm, { speed: 75, loop: true })}>
                <Guitar />
                Warm up
              </button>
              <button
                onClick={() =>
                  firstLesson
                    ? open(firstLesson.song, lessonOptions(firstLesson))
                    : nav("Library")
                }
              >
                <BookOpen />
                {lessonNumber ? "Lesson " + lessonNumber : "All lessons"}
              </button>
            </div>
            <div className="columns">
              <section>
                {recent.length > 0 && <h3>Recently played</h3>}
                {recent.map((s, i) => (
                  <button
                    className="entry line"
                    key={identity(s)}
                    onClick={() => open(s)}
                  >
                    {art(i)}
                    <span className="grow">
                      {s.name}
                      <em>
                        {s.by} · {levelOf(s)}
                      </em>
                    </span>
                    <Play size={16} />
                  </button>
                ))}
                {recommendedSection()}
              </section>
              <aside>
                <h3>Practice history</h3>
                {!history.length && (
                  <p>
                    Play a passage to start your history. Your progress stays in
                    this browser.
                  </p>
                )}
                {played.slice(0, 5).map((h) => (
                  <div key={h.id} className="line">
                    <button className="entry" onClick={() => open(h.song)}>
                      {h.song.name}
                      <em>
                        {Math.round(h.bpm)} BPM · {Math.round(h.seconds)}s ·{" "}
                        {new Date(h.id).toLocaleDateString()}
                      </em>
                    </button>
                    {h.key && <Clip id={h.key} />}
                  </div>
                ))}
                <button className="link" onClick={() => nav("Library")}>
                  Open library →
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
            <Online
              query={query}
              search={search}
              open={open}
              edit={setEdit}
              playable={all}
            >
              <section
                className="playableSongs"
                aria-label="Playable arrangements"
              >
                <p role="status">
                  {publicStatus ||
                    `${publicSummary}. Try “easy”, a title or an artist.`}
                </p>
                <SongFilters
                  filters={filters}
                  set={setFilters}
                  counts={counts}
                />
                <h3>
                  {levelNamed ? levelNamed + " songs" : "Ready to play"}{" "}
                  <small>{matches.length}</small>
                </h3>
                {!matches.length && (
                  <p role="status">
                    {found.length
                      ? "No song fits all of these filters."
                      : `Nothing here matches “${query}” yet. Try Search online.`}
                  </p>
                )}
                {matches.slice(0, visibleSongs).map(songLine)}
                {matches.length > visibleSongs && (
                  <button
                    onClick={() => setVisibleSongs((count) => count + 40)}
                  >
                    Show more · {visibleSongs} of {matches.length} shown
                  </button>
                )}
              </section>
              {!query.trim() && recommendedSection()}
            </Online>
          </>
        )}
        {page === "Studio" && (
          <Studio
            key={initial.id}
            {...{ song, initial, open, append, say, library, back, setBack }}
            lesson={lesson}
            place={
              course &&
              `Lesson ${learningPath.indexOf(course) + 1} of ${learningPath.length} · ${course.title}`
            }
            finish={course && (() => finish(course))}
            edit={() => setEdit({ ...song })}
          />
        )}
        {page === "Library" && (
          <>
            <LearningLibrary
              open={open}
              onSongs={() => nav("Songs")}
              media={
                library.length > 0 &&
                location.hostname === "127.0.0.1" && (
                  <section aria-label="Personal media on this computer">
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
                      jam={false}
                    />
                  </section>
                )
              }
            />
          </>
        )}
      </main>
      {tuning && firstLesson && (
        <Tuner
          done={() => open(firstLesson.song, lessonOptions(firstLesson))}
          close={() => setTuning(false)}
        />
      )}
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
          individually from Home.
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
                learningPractice: readPractice(),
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
        <h3>Personal song collection (optional)</h3>
        <p>
          {collection.length
            ? `${entries.filter((e) => e.source === "Collection").length} songs, ${collection.length} parts. The library stays on this device and is not part of the backup.`
            : "The public songs and lessons are already included. Only choose a library if you want to add your own converted song collection. It stays in this browser."}
        </p>
        <div className="tools wrap">
          {libraryInput(
            collection.length ? "Replace library" : "Choose library",
          )}
          {collection.length > 0 && location.hostname !== "127.0.0.1" && (
            <button
              onClick={() => {
                if (!confirm("Remove the song library from this browser?"))
                  return;
                removeCollection().then(() => setCollection([]));
              }}
            >
              Remove library
            </button>
          )}
        </div>
        {location.hostname !== "127.0.0.1" && (
          <details>
            <summary>Connect a private GitHub library (optional)</summary>
            {connectLibrary}
          </details>
        )}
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
createRoot($("root")).render(<App />);
