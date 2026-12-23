const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

global.element = () => null;
for (const name of ["music", "coach", "charts"]) {
  vm.runInThisContext(
    fs.readFileSync(path.join(__dirname, "..", "web", `${name}.js`), "utf8"),
  );
}

const { catalog, timeline, ticks } = require("../engine.ts");
const { learningPath, rhythmLessons } = require("../learn.ts");
const { compile } = require("../performance.ts");

const stages = [
  ["open-strings", 5],
  ["two-chord-changes", 4],
  ["steady-strumming", 8],
  ["first-song", 11],
  ["offbeat-strumming", 8],
  ["barre-chords", 8],
  ["pick-a-riff", 5],
  ["play-independently", 48],
];
const rhythmIds = [
  "steady-down",
  "even-eighths",
  "chord-switch",
  "first-strum",
  "offbeats",
  "backbeat-chuck",
  "turnaround",
  "upbeat-pickup",
  "sixteenth-control",
  "funk-pocket",
  "chord-relay",
];

test("the curriculum has stable, unique lesson and score IDs", () => {
  assert.deepEqual(
    learningPath.map(({ id }) => id),
    stages.map(([id]) => id),
  );
  assert.deepEqual(
    rhythmLessons.map(({ id }) => id),
    rhythmIds.map((id) => `rhythm-${id}`),
  );
  const lessons = [...learningPath, ...rhythmLessons];
  assert.equal(new Set(lessons.map(({ id }) => id)).size, lessons.length);
  assert.equal(
    new Set(lessons.map(({ song }) => song.id)).size,
    lessons.length,
  );
  for (const { title, description, focus, goal, minutes, song } of lessons) {
    assert.ok(
      [title, description, focus, goal, song.id].every((field) => field.trim()),
    );
    assert.ok(Number.isInteger(minutes) && minutes > 0);
  }
});

test("every lesson compiles at its authored tempo and fills its bars", () => {
  const lengths = [
    ...stages.map(([, bars]) => bars),
    ...Music.presets.map(({ bars }) => bars.length),
  ];
  for (const [index, { id, song }] of [
    ...learningPath,
    ...rhythmLessons,
  ].entries()) {
    const { events, total } = timeline(song);
    const score = compile(song, events);
    const beats = lengths[index] * 4;
    assert.equal(total, beats * ticks, id);
    assert.equal(score.to, total, id);
    assert.equal(score.clicks.length, beats, id);
    assert.ok(Math.abs(score.span - (beats * 60) / song.speed) < 1e-8, id);
    assert.ok(score.strokes.length > 0, id);
    if (song.patterns) assert.equal(song.patterns.length, events.length, id);
    assert.ok(
      score.strokes.every(
        ({ hits, tick, end }) =>
          hits.length && tick >= 0 && end > tick && end <= total,
      ),
      id,
    );
  }
});

test("the curriculum keeps the authored picking, rests, offbeats and barre shapes", () => {
  const [open, changes, , , offbeats, barre, riff] = learningPath;
  const scoreFor = ({ song }) => compile(song, timeline(song).events);
  const strings = scoreFor(open).strokes;
  assert.ok(
    strings.every(
      ({ dir, hits }) => dir === "p" && hits.length === 1 && hits[0].f === 0,
    ),
  );
  assert.deepEqual(
    strings.slice(0, 6).map(({ hits }) => hits[0].s),
    [0, 1, 2, 3, 4, 5],
  );
  assert.ok(strings.every(({ tick }) => tick !== 11 * ticks));
  assert.deepEqual(
    scoreFor(changes)
      .strokes.slice(0, 4)
      .map(({ tick }) => tick / ticks),
    [0, 1, 2, 4],
  );

  const offbeatBar = scoreFor(offbeats).strokes.filter(
    ({ tick }) => tick >= 8 * ticks && tick < 12 * ticks,
  );
  assert.deepEqual(
    offbeatBar.map(({ tick, dir }) => [tick / ticks, dir]),
    [
      [8.5, "u"],
      [9.5, "u"],
      [10.5, "u"],
      [11.5, "u"],
    ],
  );
  const [smallBarre, , fullBarre] = timeline(barre.song).events;
  const barred = ({ name, notes }) =>
    notes
      .filter(({ s, f }) => Music.chords[name].fingers[s] === 1 && f === 1)
      .map(({ s }) => s);
  assert.deepEqual(barred(smallBarre), [4, 5]);
  assert.deepEqual(barred(fullBarre), [0, 4, 5]);
  assert.ok(
    scoreFor(riff).strokes.every(
      ({ dir, hits }) => dir === "p" && hits.length === 1,
    ),
  );
});

test("rhythm exercises reproduce each preset action at its original subdivision", () => {
  const directions = { down: "d", up: "u", chuck: "x" };
  for (const [index, chart] of Music.presets.entries()) {
    const lesson = rhythmLessons[index];
    const { song } = lesson;
    const { events } = timeline(song);
    const { strokes } = compile(song, events);
    assert.equal(lesson.id, `rhythm-${chart.id}`);
    assert.equal(lesson.loop, true);
    assert.equal(song.speed, chart.bpm);
    assert.deepEqual(
      events.map(({ name }) => name),
      chart.bars.map(({ chord }) => chord),
    );
    const expected = chart.bars.flatMap(({ pattern }, bar) =>
      pattern.flatMap((action, slot) =>
        action === "air"
          ? []
          : [[(bar * 4 + slot / chart.division) * ticks, directions[action]]],
      ),
    );
    assert.deepEqual(
      strokes.map(({ tick, dir }) => [tick, dir]),
      expected,
      lesson.id,
    );
  }
});

test("the last lesson launches a full built-in song in Play Along without looping", () => {
  const lesson = learningPath.at(-1);
  assert.equal(lesson.mode, "Play along");
  assert.equal(lesson.loop, false);
  assert.equal(lesson.song.id, "study-golden");
  assert.equal(
    lesson.song,
    catalog.find(({ id }) => id === lesson.song.id),
  );
  assert.ok(
    learningPath.slice(0, -1).every(({ mode }) => mode !== "Play along"),
  );
});
