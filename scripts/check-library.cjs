// Read a converted library with the app's own parser and report anything it rejects.
const fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm"),
  zlib = require("node:zlib");
global.element = () => null;
for (const name of ["music", "coach", "charts"])
  vm.runInThisContext(
    fs.readFileSync(path.join(__dirname, "../web", name + ".js"), "utf8"),
  );
const { timeline } = require("../engine.ts");
const { compile } = require("../performance.ts");
const file = process.argv[2];
const raw = fs.readFileSync(file);
const { songs } = JSON.parse(raw[0] === 31 ? zlib.gunzipSync(raw) : raw);
let bad = 0,
  most = 0;
for (const song of songs) {
  try {
    const { events, total } = timeline(song);
    most = Math.max(most, events.length);
    const score = compile(song, events);
    if (!(score.span > 0) || !(total > 0)) throw Error("Nothing to play.");
    if (!score.strokes.length) throw Error("Only rests.");
  } catch (error) {
    bad++;
    if (bad <= 25) console.log(song.name, "|", song.part, "|", error.message);
  }
}
console.log(
  `${songs.length - bad} of ${songs.length} arrangements play; longest has ${most} steps.`,
);
process.exitCode = bad ? 1 : 0;
