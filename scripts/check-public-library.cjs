// Check the published metadata and every chart shard with the real score engine.
// Report counts only; the underlying files are the source of each arrangement.
const fs = require("node:fs"), path = require("node:path"),
  vm = require("node:vm"), zlib = require("node:zlib"),
  crypto = require("node:crypto"), assert = require("node:assert/strict");
const dir = path.join(__dirname, "../web/catalog");
const read = name => fs.readFileSync(path.join(dir, name));
const unpack = name => JSON.parse(zlib.gunzipSync(read(name), {maxOutputLength: 20 * 1024 * 1024}));
const manifest = JSON.parse(read("manifest.json"));
const index = unpack("index.json.gz");
assert.equal(index.format, manifest.format);
assert.equal(index.count, manifest.count);
assert.equal(index.songs.length, manifest.count);
const metadata = new Map(index.songs.map(row => [row.id, row]));
assert.equal(metadata.size, manifest.count);
const publicFields = new Set(["id","name","by","text","quality","tuning","group","part","kind","level","speed","unit","meter","denominator","pickup","capo","bars","timed","patterns","chords","techs","tempos","signatures","offsets","parts"]);
const privatePattern = /(?:[A-Za-z]:[\\/]|\/(?:Users|home|workspace|mnt|Volumes)\/|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|github_pat_[\w]+|ghp_[\w]+|(?:api[_-]?key|password|secret|access[_-]?token)\s*[:=])/i;
global.element = () => null;
for (const name of ["music","coach","charts"]) vm.runInThisContext(fs.readFileSync(path.join(__dirname, "../web", name + ".js"), "utf8"));
const { timeline, libraryCompatibility } = require("../engine.ts");
const { compile } = require("../performance.ts");
let count = 0, playable = 0, bass = 0, ticks = 0, noteEvents = 0;
const seen = new Set();
for (const shard of manifest.shards) {
  assert.match(shard.file, /^\d{2,3}\.json\.gz$/);
  const raw = read(shard.file);
  assert.equal(raw.length, shard.bytes);
  assert.equal(crypto.createHash("sha256").update(raw).digest("hex"), shard.sha256);
  const songs = unpack(shard.file);
  assert.equal(songs.length, shard.count);
  for (const song of songs) {
    const id = song.id; // IDs in errors are opaque, never print a chart.
    assert(!seen.has(id), "Duplicate catalog ID"); seen.add(id);
    const row = metadata.get(id);
    assert(row && row.shard === shard.file && row.title === song.name && row.artist === song.by, "Index/chart mismatch");
    assert(Object.keys(song).every(key => publicFields.has(key)), "Unapproved exported field");
    assert(!privatePattern.test(JSON.stringify(song)), "Potential private detail in public data");
    try {
      const score = timeline(song);
      const sequence = compile(song, score.events);
      assert(score.total > 0 && sequence.span > 0 && sequence.strokes.length > 0);
      ticks += score.total; noteEvents += score.events.length;
      const incompatibility = libraryCompatibility(song);
      if (incompatibility && song.part === "Bass") bass++;
      else { assert(!incompatibility, "Unsupported guitar arrangement"); playable++; }
    } catch { throw Error("Catalog timeline or playback validation failed for ID " + id); }
    count++;
  }
}
assert.equal(count, manifest.count);
assert.equal(playable + bass, count);
console.log(`${count} arrangements indexed; ${playable} guitar parts playable, ${bass} bass parts identified; ${noteEvents} events and ${ticks} ticks parsed; shard hashes and privacy verified.`);
