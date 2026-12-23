import type { Event, Song } from "./engine.ts";

export function normalizeSongText(value: string) {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function oneEditAway(left: string, right: string) {
  if (Math.abs(left.length - right.length) > 1) return false;
  const a = left.length <= right.length ? left : right;
  const b = left.length <= right.length ? right : left;
  let index = 0;
  while (index < a.length && a[index] === b[index]) index++;
  if (a.length !== b.length) return a.slice(index) === b.slice(index + 1);
  return (
    a.slice(index + 1) === b.slice(index + 1) ||
    (a[index] === b[index + 1] &&
      b[index] === a[index + 1] &&
      a.slice(index + 2) === b.slice(index + 2))
  );
}

function tokenScore(token: string, word: string) {
  if (word === token) return 6;
  if (word.startsWith(token)) return 4;
  if (token.length >= 4 && word.includes(token)) return 3;
  return token.length >= 4 && oneEditAway(token, word) ? 2 : 0;
}

export function rankBySearch<T>(
  items: T[],
  query: string,
  read: (item: T) => { name: string; artist: string },
) {
  const normalized = normalizeSongText(query);
  if (!normalized) return query.trim() ? [] : items;
  const tokens = normalized.split(" ");
  return items
    .map((item) => {
      const { name, artist } = read(item);
      const words = (name + " " + artist).trim().split(" ");
      const scores = tokens.map((token) =>
        Math.max(...words.map((word) => tokenScore(token, word))),
      );
      const exact = name === normalized ? 30 : artist === normalized ? 20 : 0;
      const phrase = (name + " " + artist).includes(normalized) ? 8 : 0;
      const start = name.startsWith(normalized) ? 6 : 0;
      return {
        item,
        score: scores.every(Boolean)
          ? exact + phrase + start + scores.reduce((sum, v) => sum + v, 0)
          : 0,
      };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
}

export function matchingRecording(
  songs: Song[],
  title: string,
  artist: string,
) {
  const recordingTitle = normalizeSongText(title);
  const artistKey = (value: string) =>
    normalizeSongText(value).replace(/^the /, "");
  const recordingArtist = artistKey(artist);
  return songs.filter(
    (song) =>
      recordingArtist &&
      normalizeSongText(song.name.split(" · ")[0]) === recordingTitle &&
      artistKey(song.by.split(" · ")[0]) === recordingArtist,
  );
}

function musicalProfile(events: Event[]) {
  const notes = events.filter((event) => event.notes.length);
  const chords = new Set(
    notes
      .filter((event) => event.notes.length >= 3)
      .map((event) => event.chord || event.name)
      .filter((name) => name !== "Stack"),
  );
  return { chords, hasChords: chords.size > 0 };
}

export function recommendSongs(
  songs: Song[],
  current: Song,
  identity: (song: Song) => string,
  getEvents: (song: Song) => Event[],
) {
  const profile = musicalProfile(getEvents(current));
  return songs
    .flatMap((song) => {
      if (identity(song) === identity(current)) return [];
      try {
        const candidate = musicalProfile(getEvents(song));
        const shared = [...candidate.chords].filter((chord) =>
          profile.chords.has(chord),
        );
        const matchingStyle = profile.hasChords === candidate.hasChords;
        const score =
          shared.length * 20 +
          (matchingStyle ? 12 : 0) -
          Math.abs(song.speed - current.speed) / 12;
        const reason = shared.length
          ? `Shares ${shared.join(", ")}`
          : matchingStyle
            ? profile.hasChords
              ? "Chord practice"
              : "Note-by-note practice"
            : `${song.speed} BPM`;
        return [{ song, score, reason }];
      } catch {
        return [];
      }
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}
