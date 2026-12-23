// Synthetic records only: no imported chart material is embedded in tests.
const fs = require("node:fs");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");
global.element = () => null;
for (const name of ["music", "coach", "charts"])
  vm.runInThisContext(fs.readFileSync(`web/${name}.js`, "utf8"));
const {
  timeline,
  tuningOffsets,
  libraryCompatibility,
} = require("../engine.ts");
const base = {
  name: "Synthetic compatibility",
  by: "Test",
  speed: 100,
  unit: 1,
  text: "6:0/0.5~slide 1:2/1.5 -/2",
  quality: "Timed score",
};
test("offsets preserve pitch, duration, tempo, markers and technique", () => {
  const song = {
    ...base,
    tuning: "Whole step down",
    offsets: [-2, -2, -2, -2, -2, -2],
    capo: 1,
    tempos: [{ tick: 480, bpm: 120 }],
    signatures: [{ tick: 480, meter: 3, denominator: 4 }],
  };
  const score = timeline(song);
  assert.deepEqual(
    score.events.map((e) => e.duration),
    [480, 1440, 1920],
  );
  assert.deepEqual(
    score.events.map((e) => e.tick),
    [0, 480, 1920],
  );
  assert.equal(score.total, 3840);
  assert.equal(score.events[0].notes[0].m, 39);
  assert.equal(score.events[1].notes[0].m, 65);
  assert.equal(score.events[0].tech, "slide");
  assert.equal(score.events[0].stringNames[0], "D2");
  assert.equal(song.tempos[0].bpm, 120);
});
test("alternate offsets are low to high and do not apply Drop D twice", () => {
  assert.equal(
    timeline({ ...base, tuning: "Drop D", offsets: [-2, 0, 0, 0, 0, 0] })
      .events[0].notes[0].m,
    38,
  );
  assert.equal(
    timeline({ ...base, offsets: [-1, -1, -1, -1, -1, -1] }).events[0].notes[0]
      .m,
    39,
  );
  assert.equal(
    timeline({ ...base, tuning: "Custom", offsets: [-4, 0, -2, 0, 1, 0] })
      .events[0].notes[0].m,
    36,
  );
  assert.deepEqual(
    tuningOffsets({ ...base, tuning: "Half-step down" }),
    [-1, -1, -1, -1, -1, -1],
  );
});
test("unknown, malformed and contradictory tunings are unavailable", () => {
  for (const extra of [
    { tuning: "Unknown" },
    { offsets: [0, 0] },
    { offsets: [0, 0, 0, 0, 0, NaN] },
    { tuning: "Drop D", offsets: [0, 0, 0, 0, 0, 0] },
  ])
    assert.throws(() => timeline({ ...base, ...extra }));
  assert.match(libraryCompatibility({ ...base, part: "Bass" }), /Bass part/);
  assert.equal(libraryCompatibility(base), null);
  assert.equal(timeline(base).events[0].stringNames, undefined);
});
test("alternate-tuning chord shapes require explicit string positions", () => {
  assert.throws(
    () => timeline({ ...base, text: "G", tuning: "Drop D" }),
    /string and fret/,
  );
});
test("all technique tags survive parsing and Score honors attack direction", () => {
  const { compile } = require("../performance.ts");
  const song = { ...base, text: "6:0/1~pm~ring~u 5:2/1~mute~d" };
  const events = timeline(song).events;
  assert.equal(events[0].tech, "pm ring u");
  assert.equal(events[1].tech, "mute d");
  const score = compile(song, events, "Score");
  assert.equal(score.byEvent[0][0].dir, "u");
  assert.equal(score.byEvent[1][0].dir, "x");
});

test("a capo song names the shapes the hand makes, not the chords it sounds", () => {
  const { shapeNames } = require("../engine.ts");
  const names = (text) => {
    const song = {
      name: "Capo",
      by: "Test",
      text,
      speed: 80,
      unit: 1,
      meter: 4,
      capo: 2,
    };
    return shapeNames(song, timeline(song).events);
  };
  // An open E minor shape at capo 2 sounds F# minor.
  const sounding = names("{c:F#m}6:0+5:2+4:2+3:0+2:0+1:0/4");
  assert.equal(sounding("F#m7"), "Em7");
  assert.equal(sounding("E/G#"), "D/F#");
  // This tab already prints the shape, so it is left alone.
  assert.equal(names("{c:Em}6:0+5:2+4:2+3:0+2:0+1:0/4")("Em"), "Em");
});

test("looking around shows easier songs first, and level words find a level", () => {
  const {
    applyFilters,
    buildEntries,
    levelSearch,
    noFilters,
  } = require("../collection.ts");
  const songs = ["Advanced", "Easier", "Intermediate"].map((level) => ({
    id: level,
    name: level + " tune",
    by: "Test",
    text: "G",
    speed: 90,
    level,
  }));
  const entries = buildEntries([], [], [], songs);
  const levels = (list) => list.map((e) => e.song.level);
  assert.deepEqual(levels(applyFilters(entries, noFilters)), [
    "Easier",
    "Intermediate",
    "Advanced",
  ]);
  assert.deepEqual(levels(applyFilters(entries, noFilters, true)), [
    "Advanced",
    "Easier",
    "Intermediate",
  ]);
  assert.deepEqual(levels(levelSearch(entries, "easy songs")), ["Easier"]);
  assert.deepEqual(levelSearch(entries, "easy rider blues"), []);
});
