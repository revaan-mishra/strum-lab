import { blobDB, read, write } from "./storage.ts";
import { normalizeSongText } from "./discovery.ts";
import type { Song } from "./engine.ts";

// One converted library (thousands of arrangements) kept apart from saved songs.
// Desktop: the local server hands it over. Website: the reader chooses the file
// or fetches it from their own private GitHub repository, and it stays in this
// browser. Every path ends in the same list.
export type Entry = {
  id: string;
  song: Song;
  parts: Song[];
  source: "Collection" | "Public collection" | "Saved" | "Built-in";
  name: string;
  artist: string;
};
const KEY = "collection";
const MAX = 200 * 1024 * 1024;

export async function unpack(file: Blob): Promise<Song[]> {
  if (file.size > MAX) throw Error("Choose a library file under 200 MB.");
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  const text =
    head[0] === 0x1f && head[1] === 0x8b
      ? await new Response(
          file.stream().pipeThrough(new DecompressionStream("gzip")),
        ).text()
      : await file.text();
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw Error("This file is not a Strum Lab library.");
  }
  if (data?.format !== "SL2" || !Array.isArray(data.songs))
    throw Error("This file is not a Strum Lab library.");
  return data.songs.filter(
    (s: any) =>
      typeof s?.id === "string" &&
      typeof s.name === "string" &&
      typeof s.by === "string" &&
      typeof s.text === "string",
  );
}

export async function loadCollection(): Promise<Song[]> {
  if (location.hostname === "127.0.0.1")
    try {
      const response = await fetch("/collection", {
        headers: { "X-Strum": "local" },
      });
      if (
        response.ok &&
        response.headers.get("content-type")?.includes("gzip")
      ) {
        const songs = await unpack(await response.blob());
        if (songs.length) return songs;
      }
    } catch {}
  try {
    const saved = await blobDB(KEY);
    return saved ? await unpack(saved) : [];
  } catch {
    return [];
  }
}

export async function saveCollection(file: Blob) {
  const songs = await unpack(file);
  if (!songs.length) throw Error("This library has no songs in it.");
  await blobDB(KEY, file);
  // Ask the browser not to clear it when space runs low.
  await navigator.storage?.persist?.().catch(() => false);
  return songs;
}

// The public site has no login, so a private library lives in the reader's own
// private repository and GitHub decides who may read it. After the first connection
// this browser remembers the read-only key, so every later visit loads by itself.
// The key is sent to api.github.com only and is left out of backups.
type Link = { repo: string; key: string; tag?: string };
const LINK = "sl-library-link";
export const libraryLink = (): Link | null => read(LINK, null);
export const forgetLibrary = () => localStorage.removeItem(LINK);
// On <owner>.github.io the owner's repository is the likely one.
export const LIBRARY_FILE = "Strum-Lab-Library.json.gz";
// Returns null when the copy in this browser is already the latest.
export async function fetchCollection(
  repo: string,
  key: string,
  tag = "",
): Promise<Song[] | null> {
  const before = localStorage.getItem(LINK);
  repo = repo
    .trim()
    .replace(/^https:\/\/github\.com\//i, "")
    .replace(/(\.git)?\/*$/, "");
  key = key.trim();
  if (!/^[\w-]+\/(?!\.+$)[\w.-]+$/.test(repo))
    throw Error("Enter the repository as owner/name.");
  if (!/^[\x21-\x7e]+$/.test(key)) throw Error("Enter your access key.");
  const get = async (path: string, accept: string, match = "") => {
    let response: Response;
    try {
      response = await fetch("https://api.github.com/repos/" + repo + path, {
        headers: {
          Accept: accept,
          Authorization: "Bearer " + key,
          ...(match && { "If-None-Match": match }),
        },
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
    } catch {
      throw Error("Could not reach GitHub. Check your connection.");
    }
    if (response.status === 401)
      throw Error("GitHub did not accept this key. It may have expired.");
    if (response.status === 403 || response.status === 429)
      throw Error(
        "GitHub refused the request. Check that the key can read Contents, or try again later.",
      );
    if (response.status === 404)
      throw Error(
        "Library not found. Check the repository name, that it holds " +
          LIBRARY_FILE +
          ", and that the key can read it.",
      );
    if (!response.ok && response.status !== 304)
      throw Error("GitHub is unavailable. Try again later.");
    return response;
  };
  const file = await get(
    "/contents/" + LIBRARY_FILE,
    "application/vnd.github.raw+json",
    tag,
  );
  if (file.status === 304) return null;
  const blob = await file.blob();
  // Removed or replaced while this was downloading: keep the newer choice.
  if (localStorage.getItem(LINK) !== before) return null;
  const songs = await saveCollection(blob);
  write(LINK, { repo, key, tag: file.headers.get("etag") || "" });
  return songs;
}
export const removeCollection = () => {
  forgetLibrary();
  return blobDB(KEY, null);
};

export function kindOf(song: Song): string {
  if (song.kind) return song.kind;
  if (song.quality === "Chord sketch") return "Chords";
  if (song.patterns) return "Rhythm";
  if (song.quality === "Rhythm study") return "Rhythm";
  return /\b[1-6]:\d/.test(song.text) || song.parts || /\|-/.test(song.text)
    ? "Tab"
    : "Chords";
}
export function levelOf(song: Song): string {
  if (["Easier", "Intermediate", "Advanced"].includes(song.level || ""))
    return song.level!;
  return song.speed > 125 ? "Intermediate" : "Easier";
}
export const tuningOf = (song: Song) => song.tuning || "Standard";

const entry = (parts: Song[], source: Entry["source"]): Entry => ({
  id: source + "/" + (parts[0].id || parts[0].name + parts[0].by),
  song: parts[0],
  parts,
  source,
  name: normalizeSongText(parts[0].name),
  artist: normalizeSongText(parts[0].by),
});

export function buildEntries(
  collection: Song[],
  saved: Song[],
  built: Song[],
  publicSongs: Song[] = [],
) {
  const grouped = (songs: Song[], source: Entry["source"]) => {
    const groups = new Map<string, Song[]>();
    for (const song of songs) {
      const key = song.group || song.id!;
      const list = groups.get(key);
      if (list) list.push(song);
      else groups.set(key, [song]);
    }
    const order = (song: Song) =>
      song.id === song.group ? 0 : song.kind === "Rhythm" ? 1 : 2;
    return [...groups.values()].map((parts) =>
      entry(
        parts.sort((a, b) => order(a) - order(b)),
        source,
      ),
    );
  };
  const privateIds = new Set([...collection, ...saved].map((s) => s.id));
  return [
    ...saved.map((song) => entry([song], "Saved")),
    ...grouped(collection, "Collection"),
    ...grouped(
      publicSongs.filter((s) => !privateIds.has(s.id)),
      "Public collection",
    ),
    ...built.map((song) => entry([song], "Built-in")),
  ];
}

export type Filters = {
  kind: string;
  level: string;
  tuning: string;
  source: string;
  sort: string;
};
export const noFilters: Filters = {
  kind: "",
  level: "",
  tuning: "",
  source: "",
  sort: "",
};
const tunings: Record<string, (song: Song) => boolean> = {
  Standard: (s) => tuningOf(s) === "Standard" && !s.capo,
  "With capo": (s) => !!s.capo,
  "Drop D": (s) => tuningOf(s) === "Drop D",
  "Other tunings": (s) => !["Standard", "Drop D"].includes(tuningOf(s)),
};
export const choices = {
  kind: ["Tab", "Chords", "Rhythm", "Bass"],
  level: ["Easier", "Intermediate", "Advanced"],
  tuning: Object.keys(tunings),
  source: ["Public collection", "Collection", "Saved", "Built-in"],
};
const fits = {
  kind: (e: Entry, v: string) => e.parts.some((s) => kindOf(s) === v),
  level: (e: Entry, v: string) => levelOf(e.song) === v,
  tuning: (e: Entry, v: string) => tunings[v](e.song),
  source: (e: Entry, v: string) => e.source === v,
};
type Facet = keyof typeof fits;
const passes = (e: Entry, filters: Filters, skip?: Facet) =>
  (Object.keys(fits) as Facet[]).every(
    (k) => k === skip || !filters[k] || fits[k](e, filters[k]),
  );

// How many songs each choice would leave, given every other choice.
export function countChoices(entries: Entry[], filters: Filters) {
  const counts: Record<string, number> = {};
  for (const facet of Object.keys(fits) as Facet[]) {
    const pool = entries.filter((e) => passes(e, filters, facet));
    counts[facet] = pool.length;
    for (const value of choices[facet])
      counts[facet + "/" + value] = pool.filter((e) =>
        fits[facet](e, value),
      ).length;
  }
  return counts;
}

const levels = ["Easier", "Intermediate", "Advanced"];
const byName = (a: Entry, b: Entry) => a.name.localeCompare(b.name);
const artist = (e: Entry) => e.artist.replace(/^the /, "");
// Someone looking around, not searching, sees songs they can probably play first.
const suggested = (e: Entry) =>
  e.source === "Saved"
    ? -1
    : levels.indexOf(levelOf(e.song)) * 2 + (e.source === "Built-in" ? 0 : 1);
export function applyFilters(
  entries: Entry[],
  filters: Filters,
  searching = false,
) {
  const kept = entries.filter((e) => passes(e, filters));
  if (!filters.sort && !searching)
    return kept.sort((a, b) => suggested(a) - suggested(b));
  if (filters.sort === "Title") return kept.sort(byName);
  if (filters.sort === "Artist")
    return kept.sort(
      (a, b) => artist(a).localeCompare(artist(b)) || byName(a, b),
    );
  if (filters.sort === "Easiest first")
    return kept.sort(
      (a, b) =>
        levels.indexOf(levelOf(a.song)) - levels.indexOf(levelOf(b.song)) ||
        a.song.speed - b.song.speed,
    );
  return kept;
}
// "easy songs" is a search for a level as much as for a title.
export function levelWord(query: string) {
  const word = normalizeSongText(query)
    .replace(/\b(songs?|tabs?|chords?|guitar|for|level)\b/g, "")
    .trim();
  return /^(beginners?|easy|easier|easiest|simple|starter)$/.test(word)
    ? "Easier"
    : /^(intermediate|medium)$/.test(word)
      ? "Intermediate"
      : /^(advanced|hard|difficult)$/.test(word)
        ? "Advanced"
        : "";
}
export function levelSearch(entries: Entry[], query: string) {
  const level = levelWord(query);
  return level ? entries.filter((e) => levelOf(e.song) === level) : [];
}
export const placeName = (source: string) =>
  ({
    "Public collection": "Song library",
    Collection: "My collection",
    Saved: "Saved by me",
  })[source] || source;
// Open the part that matches the chosen type, not always the first guitar.
export const partFor = (e: Entry, filters: Filters) =>
  (filters.kind && e.parts.find((s) => kindOf(s) === filters.kind)) || e.song;

// Practice history repeats the song it was played from. Collection songs are kept
// by id only, because browser storage for text is about 5 MB.
export const slim = (song: Song) =>
  song.group || (song as any).publicCatalog
    ? { id: song.id, name: song.name, by: song.by, part: song.part, ref: true }
    : song;
export const partName = (song: Song) =>
  song.part || (song.kind === "Rhythm" ? "Rhythm guitar" : song.kind || "Tab");
