import type { Song } from "./engine";

// Metadata only: empty text is never passed to the player. The marker makes
// every open resolve the full arrangement before validation or editing.
export type PublicEntry = Song & { shard: string; publicCatalog: true };

const safeShard = /^[a-zA-Z0-9_-]+\.json\.gz$/;
let indexRequest: Promise<PublicEntry[]> | undefined;
const shards = new Map<string, Promise<Song[]>>();
export function isPublicEntry(song: Song | PublicEntry): song is PublicEntry {
  return "publicCatalog" in song && song.publicCatalog === true;
}
async function readJSON(response: Response) {
  if (!response.ok)
    throw Error(
      "The public collection could not load. Check your connection and try again.",
    );
  const bytes = await response.arrayBuffer();
  const head = new Uint8Array(bytes);
  if (head[0] !== 0x1f || head[1] !== 0x8b)
    return JSON.parse(new TextDecoder().decode(bytes));
  if (typeof DecompressionStream === "undefined")
    throw Error(
      "This browser cannot open compressed arrangements. Use a current browser.",
    );
  return JSON.parse(
    await new Response(
      new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")),
    ).text(),
  );
}
export function loadPublicIndex(): Promise<PublicEntry[]> {
  if (location.protocol === "file:")
    return Promise.reject(
      Error(
        "Open Strum Lab through a web server to browse the public collection.",
      ),
    );
  return (indexRequest ||= fetch("catalog/index.json.gz", { cache: "no-cache" })
    .then(async (response) => {
      if (!response.ok)
        throw Error(
          "The public collection could not load. Refresh to try again.",
        );
      const data = await readJSON(response);
      if (
        data.format !== "strum-public-catalog-v1" ||
        !Array.isArray(data.songs) ||
        data.count !== data.songs.length
      )
        throw Error("The public collection index is unavailable.");
      return data.songs.map((row: any): PublicEntry => {
        if (
          typeof row.id !== "string" ||
          typeof row.title !== "string" ||
          typeof row.artist !== "string" ||
          !safeShard.test(row.shard)
        )
          throw Error("The public collection index is invalid.");
        return {
          id: row.id,
          name: row.title,
          by: row.artist,
          speed: row.speed,
          text: "",
          unit: 4,
          quality: row.quality,
          capo: row.capo,
          group: row.group,
          part: row.part,
          kind: row.kind,
          tuning: row.tuning,
          level: row.level,
          bars: row.bars,
          timed: row.timed,
          shard: row.shard,
          publicCatalog: true,
        };
      });
    })
    .catch((error) => {
      indexRequest = undefined;
      throw error;
    }));
}
export async function loadPublicSong(entry: PublicEntry): Promise<Song> {
  if (!safeShard.test(entry.shard))
    throw Error("Invalid arrangement location.");
  let request = shards.get(entry.shard);
  if (!request) {
    request = fetch(`catalog/${entry.shard}`, { cache: "no-cache" })
      .then(async (response) => {
        const data = await readJSON(response);
        if (!Array.isArray(data))
          throw Error("This arrangement download is invalid.");
        return data as Song[];
      })
      .catch((error) => {
        shards.delete(entry.shard);
        throw error;
      });
    shards.set(entry.shard, request);
    if (shards.size > 3) shards.delete(shards.keys().next().value);
  }
  const song = (await request).find((song) => song.id === entry.id);
  if (
    !song ||
    typeof song.text !== "string" ||
    typeof song.name !== "string" ||
    typeof song.by !== "string" ||
    !Number.isFinite(song.speed)
  )
    throw Error("This arrangement is unavailable. Choose another version.");
  return song;
}
