const fs = require("fs"),
  assert = require("node:assert/strict"),
  vm = require("vm");
global.element = () => null;
for (const f of ["music", "coach", "charts"])
  vm.runInThisContext(fs.readFileSync("web/" + f + ".js", "utf8"));
const { timeline, catalog, fromLesson, review } = require("./engine.ts");
for (const song of catalog) {
  const t = timeline(song);
  assert(t.total > 0);
  assert(
    t.events.every(
      (e, i, a) => i === 0 || e.tick === a[i - 1].tick + a[i - 1].duration,
    ),
  );
}
for (const chart of Music.presets)
  assert.equal(timeline(fromLesson({ chart })).total, chart.bars.length * 3840);
const song = catalog[0],
  chart = timeline(song);
assert.deepEqual(
  chart.sections.map((s) => [s.start, s.end]),
  [
    [0, 3],
    [4, 11],
    [12, 19],
    [20, 27],
    [28, 35],
    [36, 39],
    [40, 47],
  ],
);
assert.deepEqual(
  timeline({ ...song, text: "[G]abc [D]xyz" }).events.map((e) => e.name),
  ["G", "D"],
);
assert.equal(
  timeline({ ...song, text: "1:2/0.333333 1:3/0.333333 1:4/0.333333" }).total,
  960,
);
assert.throws(() => timeline({ ...song, text: "1:25" }));
const sr = 44100,
  wave = (e, length = 8192, cents = 0) =>
    Float32Array.from({ length }, (_, i) =>
      e.notes.reduce(
        (a, n) =>
          a +
          0.09 *
            Math.sin(
              (2 * Math.PI * i * Music.frequency(n.m + cents / 100)) / sr,
            ),
        0,
      ),
    );
for (const ev of chart.events)
  assert(PitchLab.judge(wave(ev), sr, ev).ok, ev.name);
let target = Songs.parse("1:0")[0];
assert.equal(PitchLab.judge(wave(target), sr, target).ok, true);
assert.equal(PitchLab.judge(wave(target, 8192, 55), sr, target).ok, false);
assert.equal(PitchLab.judge(new Float32Array(8192), sr, target).ok, undefined);
let x = new Float32Array(sr * 16);
chart.events
  .slice(0, 4)
  .forEach((ev, i) =>
    x.set(wave(ev, sr), i * sr * 4 + (i === 2 ? sr * 0.15 : 0)),
  );
const reviewed = review(
  { sampleRate: sr, getChannelData: () => x },
  chart.events.slice(0, 4),
  60,
  0,
);
assert(reviewed.every((x) => x.ok));
assert(Math.abs(reviewed[2].ms - 150) <= 10);
console.log(
  catalog.length+" charts, "+Music.presets.length+" rhythms, ChordPro, triplets, range checks, silence, pitch, detuning and delayed Em passed.",
);
global.localStorage = {
  map: new Map(),
  setItem(k, v) {
    this.map.set(k, v);
  },
  getItem(k) {
    return this.map.get(k);
  },
};
const calibration = chart.events[0],
  profile = PitchLab.chroma(wave(calibration), sr);
assert.equal(PitchLab.train(calibration, [null, null, null, null]), false);
assert.equal(
  PitchLab.train(calibration, [profile, profile, profile, profile]),
  true,
);
assert.equal(PitchLab.judge(wave(chart.events[1]), sr, calibration).ok, false);
console.log("Personal reference rejects empty samples and a different chord.");
