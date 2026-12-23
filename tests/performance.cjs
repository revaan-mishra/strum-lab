const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..");
global.element = () => null;
for (const name of ["music", "coach", "charts"]) {
  vm.runInThisContext(
    fs.readFileSync(path.join(root, "web", name + ".js"), "utf8"),
  );
}

const {
  catalog,
  fromLesson,
  scoreFile,
  timeline,
  ticks,
} = require("../engine.ts");
const { compile, countIn, cueAt, scheduler } = require("../performance.ts");
const { nearString } = require("../tuning.ts");

const beat = ticks;
const arrangement = (text, fields = {}) => ({
  name: "Timing fixture",
  by: "Strum Lab tests",
  patterns: undefined,
  text,
  unit: 1,
  meter: 4,
  speed: 120,
  ...fields,
});
const closeTo = (actual, expected) => {
  assert.ok(
    Math.abs(actual - expected) < 1e-8,
    `Expected ${expected}, got ${actual}`,
  );
};
const attacks = ({ strokes }) =>
  strokes.map(({ tick, dir, hits, end, index }) => [
    tick,
    dir,
    hits.map(({ s, f }) => [s, f]),
    end,
    index,
  ]);

test("the third beat stays silent and the click keeps its score phase when trimmed", () => {
  const song = arrangement("G/4 D/4", { patterns: ["d-du-udu", "d-du-udu"] });
  const { events } = timeline(song);
  const from = 2 * beat;
  const to = 4 * beat;
  const score = compile(song, events, "Score", from, to);

  assert.deepEqual(
    score.strokes.map(({ tick, dir }) => [tick, dir]),
    [
      [2.5 * beat, "u"],
      [3 * beat, "d"],
      [3.5 * beat, "u"],
    ],
  );
  assert.deepEqual(
    score.clicks.map(({ tick, accent }) => [tick, Boolean(accent)]),
    [
      [2 * beat, false],
      [3 * beat, false],
    ],
  );

  const offbeat = compile(song, events, "Score", 2.5 * beat, to);
  assert.deepEqual(
    offbeat.clicks.map(({ tick }) => tick),
    [3 * beat],
  );
});

test("the scheduler emits 100 loops with stable attacks, releases, and clicks at three rates", () => {
  const song = arrangement("G/4 D/4", { patterns: ["d-du-udu", "d-du-udu"] });
  const { events } = timeline(song);
  const from = 2 * beat;
  const to = 4 * beat;
  const baseline = compile(song, events, "Score", from, to);
  const loops = 100;
  const origin = 0.5;

  for (const rate of [0.5, 0.75, 1]) {
    const score = compile(song, events, "Score", from, to, rate);
    assert.deepEqual(attacks(score), attacks(baseline));
    assert.deepEqual(score.clicks, baseline.clicks);
    const secondsPerBeat = 60 / (song.speed * rate);
    closeTo(score.span, 2 * secondsPerBeat);
    const hits = [];
    const clicks = [];
    const advance = scheduler(
      score,
      origin,
      true,
      (stroke, time, until) => hits.push({ stroke, time, until }),
      (click, time) => clicks.push({ click, time }),
    );

    // The scheduler looks ahead 130 ms. Stop polling before it can queue pass 101.
    for (let now = 0; now < origin + loops * score.span - 0.135; now += 0.023) {
      advance(now);
    }

    assert.equal(hits.length, loops * 3);
    assert.equal(clicks.length, loops * 2);
    for (let loop = 0; loop < loops; loop++) {
      const start = origin + loop * 2 * secondsPerBeat;
      for (const [index, offset] of [0.5, 1, 1.5].entries()) {
        const { stroke, time, until } = hits[loop * 3 + index];
        assert.equal(stroke.tick, from + offset * beat);
        assert.equal(stroke.dir, ["u", "d", "u"][index]);
        closeTo(time, start + offset * secondsPerBeat);
        closeTo(until, start + (offset + 0.5) * secondsPerBeat);
      }
      for (const offset of [0, 1]) {
        const { click, time } = clicks[loop * 2 + offset];
        assert.equal(click.tick, from + offset * beat);
        assert.equal(click.accent, false);
        closeTo(time, start + offset * secondsPerBeat);
      }
    }
  }
});

test("the D grip is held through the last pickup before moving to A", () => {
  const chart = Music.presets.find(({ id }) => id === "upbeat-pickup");
  const song = fromLesson({ chart });
  const { events } = timeline(song);
  const score = compile(song, events);
  const pickup = score.strokes.find(({ tick }) => tick === 3.5 * beat);
  const downbeat = score.strokes.find(({ tick }) => tick === 4 * beat);
  const move = score.moves.find(({ index }) => index === 1);

  assert.equal(pickup.dir, "u");
  assert.equal(pickup.index, 0);
  assert.deepEqual(
    pickup.hits.map(({ s }) => s),
    [5, 4, 3, 2],
  );
  assert.equal(downbeat.index, 1);
  assert.equal(downbeat.dir, "d");
  assert.ok(move.start > pickup.tick);
  assert.ok(move.end > move.start);
  assert.ok(move.end <= downbeat.tick);
});

test("a held note keeps its written duration and a rest stays silent", () => {
  const song = arrangement("-/0.5 1:0/0.5 G/3 -/1 D/1");
  const { events } = timeline(song);
  const score = compile(song, events);

  assert.deepEqual(
    score.strokes.map(({ tick, end, index }) => [tick, end, index]),
    [
      [0.5 * beat, beat, 1],
      [beat, 4 * beat, 2],
      [5 * beat, 6 * beat, 4],
    ],
  );
  assert.deepEqual(
    score.strokes[0].hits.map(({ s, f }) => [s, f]),
    [[5, 0]],
  );
});

test("House of the Rising Sun gets a picked 6/8 part on Score", () => {
  const song = catalog.find(({ name }) => name === "House of the Rising Sun");
  const { events } = timeline(song);
  const score = compile(song, events);
  const firstBar = score.strokes.filter(({ tick }) => tick < 3 * beat);

  assert.equal(song.meter, 6);
  assert.equal(song.denominator, 8);
  assert.deepEqual(
    firstBar.map(({ tick }) => tick),
    [0, 0.5, 1, 1.5, 2, 2.5].map((n) => n * beat),
  );
  assert.ok(
    firstBar.every(({ dir, hits }) => dir === "p" && hits.length === 1),
  );
  assert.ok(new Set(firstBar.map(({ hits }) => hits[0].s)).size >= 3);
  assert.deepEqual(
    score.clicks
      .filter(({ tick }) => tick <= 3 * beat)
      .map(({ tick, accent }) => [tick, Boolean(accent)]),
    [
      [0, true],
      [0.5 * beat, false],
      [beat, false],
      [1.5 * beat, false],
      [2 * beat, false],
      [2.5 * beat, false],
      [3 * beat, true],
    ],
  );
});

test("MusicXML preserves a 6/8 pickup, rest, and written tempo change", async () => {
  global.alphaTab = require("../web/alphaTab.min.js");
  global.window = { alphaTab };
  const xml = fs.readFileSync(
    path.join(__dirname, "fixtures", "pickup-6-8.musicxml"),
  );
  const song = await scoreFile(new File([xml], "pickup-6-8.musicxml"));
  const { events, total } = timeline(song);
  const score = compile(song, events);

  assert.equal(song.meter, 6);
  assert.equal(song.denominator, 8);
  assert.equal(song.pickup, beat / 2);
  assert.deepEqual(
    score.clicks.map(({ tick }) => tick),
    [0, 0.5, 1, 1.5, 2, 2.5, 3].map((n) => n * beat),
  );
  assert.deepEqual(
    score.clicks.filter(({ accent }) => accent).map(({ tick }) => tick),
    [beat / 2],
  );
  assert.deepEqual(
    attacks(score).map(([tick, , hits, end]) => [tick, hits, end]),
    [
      [0, [[5, 0]], beat / 2],
      [1.5 * beat, [[5, 3]], 3.5 * beat],
    ],
  );
  closeTo(score.secondsAt(beat / 2) - score.secondsAt(0), 1 / 3);
  closeTo(score.secondsAt(total) - score.secondsAt(beat / 2), 1.5);
  closeTo(score.tickAt(score.secondsAt(1.5 * beat)), 1.5 * beat);
});

test("the complete syncopated pickup study keeps a pickup in every bar up to the ending chord", () => {
  const song = catalog.find(({ name }) => name === "Syncopated pickups");
  const { events, total } = timeline(song);
  const score = compile(song, events);

  assert.deepEqual(
    events.map(({ name }) => name),
    (
      "D A Em G " +
      "D A Em G D A G G " +
      "Em G D A Em G A A " +
      "D A Em G D A G G " +
      "Em G A D"
    ).split(" "),
  );
  assert.equal(total, 128 * beat);
  for (const [bar, event] of events.entries()) {
    const expectedBeats = bar === 31 ? [0] : [0, 1.5, 2, 3.5];
    const strokes = score.strokes.filter(({ index }) => index === bar);
    assert.deepEqual(
      strokes.map(({ tick }) => tick),
      expectedBeats.map((offset) => event.tick + offset * beat),
    );
    assert.deepEqual(
      strokes.map(({ dir }) => dir),
      bar === 31 ? ["d"] : ["d", "u", "d", "u"],
    );
    for (const { dir, hits } of strokes) {
      const strings = event.notes.map(({ s }) => s);
      assert.deepEqual(
        hits.map(({ s }) => s),
        dir === "u" ? strings.reverse() : strings,
      );
    }
  }
  assert.equal(score.strokes.at(-1).end, total);
  assert.deepEqual(
    score.clicks.filter(({ accent }) => accent).map(({ tick }) => tick),
    events.map(({ tick }) => tick),
  );
});

test("Ode to Joy schedules every written pluck and release at 50%, 75%, and 100% speed", () => {
  const song = catalog.find(({ name }) => name === "Ode to Joy");
  const { events, total } = timeline(song);
  // Six four-bar phrases: A A' B A' B A'.
  assert.equal(events.length, 15 + 15 + 17 + 15 + 17 + 15);
  assert.equal(total, 96 * beat);
  for (const rate of [0.5, 0.75, 1]) {
    const score = compile(song, events, "Score", 0, total, rate);
    const origin = 0.5;
    const secondsPerBeat = 60 / (song.speed * rate);
    const hits = [];
    const clicks = [];
    const advance = scheduler(
      score,
      origin,
      false,
      (stroke, time, until) => hits.push({ stroke, time, until }),
      (click, time) => clicks.push({ click, time }),
    );
    for (let now = 0; now < origin + score.span + 0.5; now += 0.023) {
      advance(now);
    }

    assert.equal(hits.length, events.length);
    for (const [index, event] of events.entries()) {
      const { stroke, time, until } = hits[index];
      assert.equal(stroke.dir, "p");
      assert.deepEqual(stroke.hits, event.notes);
      closeTo(time, origin + (event.tick / beat) * secondsPerBeat);
      closeTo(until, time + (event.duration / beat) * secondsPerBeat);
    }
    assert.equal(clicks.length, 96);
    for (const [index, { click, time }] of clicks.entries()) {
      assert.equal(click.tick, index * beat);
      assert.equal(click.accent, index % 4 === 0);
      closeTo(time, origin + index * secondsPerBeat);
    }
  }
});

test("plain 3/4 accents the first of three quarter-note beats and keeps chord holds", () => {
  const song = arrangement("G D", { meter: 3, unit: 3 });
  const { events } = timeline(song);
  const score = compile(song, events);
  assert.deepEqual(
    score.clicks.map(({ tick, accent }) => [tick, accent]),
    [
      [0, true],
      [beat, false],
      [2 * beat, false],
      [3 * beat, true],
      [4 * beat, false],
      [5 * beat, false],
    ],
  );
  assert.deepEqual(
    score.strokes.map(({ tick, end, dir }) => [tick, end, dir]),
    [
      [0, 3 * beat, "d"],
      [3 * beat, 6 * beat, "d"],
    ],
  );
});

test("a tie across a MusicXML barline extends its release without a second attack", async () => {
  global.alphaTab = require("../web/alphaTab.min.js");
  global.window = { alphaTab };
  const fixture = fs.readFileSync(
    path.join(__dirname, "fixtures", "pickup-6-8.musicxml"),
    "utf8",
  );
  const tied = fixture
    .replace(
      "<duration>1</duration>",
      '<duration>1</duration><tie type="start"/>',
    )
    .replace("<notations>", '<notations><tied type="start"/>')
    .replace("<rest/>", "<pitch><step>E</step><octave>4</octave></pitch>")
    .replace(
      "<duration>2</duration>",
      '<duration>2</duration><tie type="stop"/>',
    )
    .replace(
      "<type>quarter</type>",
      '<type>quarter</type><notations><tied type="stop"/><technical><string>1</string><fret>0</fret></technical></notations>',
    );
  const song = await scoreFile(new File([tied], "tied-pickup.musicxml"));
  const { events } = timeline(song);
  const score = compile(song, events);

  assert.deepEqual(
    attacks(score).map(([tick, , hits, end]) => [tick, hits, end]),
    [
      [0, [[5, 0]], 1.5 * beat],
      [1.5 * beat, [[5, 3]], 3.5 * beat],
    ],
  );
});

test("traditional practice arrangements keep phrase timing through the full ending at three speeds", () => {
  const studies = [
    {
      name: "Amazing Grace — melody",
      totalBeats: 96,
      pickup: 1,
      bar: 3,
      clickUnit: 1,
      restBeats: [23, 47, 71, 95],
      strokes: 64,
      ending: [91, 95, "p", 55],
    },
    {
      name: "Greensleeves",
      totalBeats: 96,
      pickup: 0,
      bar: 3,
      clickUnit: 0.5,
      restBeats: [11.5, 23.5, 59.5, 71.5],
      // The first time through ends with six picked notes, the last with a strum.
      strokes: 94 + 89,
      ending: [93, 96, "d", 45],
    },
    {
      name: "When the Saints Go Marching In",
      totalBeats: 127,
      pickup: 3,
      bar: 4,
      clickUnit: 1,
      restBeats: [7, 15, 31, 47, 63, 71, 79, 95, 111],
      strokes: 66,
      ending: [123, 127, "p", 60],
    },
  ];
  for (const study of studies) {
    const song = catalog.find(({ name }) => name === study.name);
    assert.match(song.by, /practice arrangement/);
    const { events, total } = timeline(song);
    assert.equal(total, study.totalBeats * beat);
    const baseline = compile(song, events);
    assert.deepEqual(
      events
        .filter(({ notes }) => !notes.length)
        .map(({ tick }) => tick / beat),
      study.restBeats,
    );
    for (const rest of events.filter(({ notes }) => !notes.length)) {
      assert.ok(
        baseline.strokes.every(
          ({ tick, end }) =>
            end <= rest.tick || tick >= rest.tick + rest.duration,
        ),
        study.name,
      );
    }
    const last = baseline.strokes.at(-1);
    assert.deepEqual(
      [last.tick / beat, last.end / beat, last.dir, last.hits[0].m],
      study.ending,
    );

    for (const rate of [0.5, 0.75, 1]) {
      const score = compile(song, events, "Score", 0, total, rate);
      const secondsPerBeat = 60 / (song.speed * rate);
      const origin = 0.5;
      const hits = [];
      const clicks = [];
      const advance = scheduler(
        score,
        origin,
        false,
        (stroke, time, until) => hits.push({ stroke, time, until }),
        (click, time) => clicks.push({ click, time }),
      );
      for (let now = 0; now < origin + score.span + 0.5; now += 0.023)
        advance(now);
      closeTo(score.span, study.totalBeats * secondsPerBeat);
      assert.equal(hits.length, study.strokes);
      assert.deepEqual(
        hits.map(({ stroke }) => stroke),
        baseline.strokes,
      );
      for (const { stroke, time, until } of hits) {
        closeTo(time, origin + (stroke.tick / beat) * secondsPerBeat);
        closeTo(until, origin + (stroke.end / beat) * secondsPerBeat);
      }
      assert.equal(clicks.length, study.totalBeats / study.clickUnit);
      for (const [index, { click, time }] of clicks.entries()) {
        const offset = index * study.clickUnit;
        assert.equal(click.tick, offset * beat);
        assert.equal(click.accent, (offset - study.pickup) % study.bar === 0);
        closeTo(time, origin + offset * secondsPerBeat);
      }
    }
  }
});

test("Apocalypse opens as a capo-five chord loop with a suggested strum", () => {
  const song = catalog.find(({ name }) => name === "Apocalypse");
  assert.equal(song.capo, 5);
  assert.equal(song.quality, "Chord sketch");
  assert.match(song.by, /Cigarettes After Sex.*chord loop.*suggested rhythm/);
  const { events, total } = timeline(song);
  assert.deepEqual(
    events.map(({ name }) => name),
    Array(8).fill(["C", "Am", "Em", "G6"]).flat(),
  );
  assert.deepEqual(
    events.at(-1).notes.map(({ m }) => m),
    [48, 52, 55, 60, 64, 69],
  );
  assert.equal(total, 128 * beat);
  const score = compile(song, events);
  assert.deepEqual(
    score.strokes
      .filter(({ index }) => index === 7)
      .map(({ tick, dir }) => [tick / beat - 28, dir]),
    [
      [0, "d"],
      [1, "d"],
      [1.5, "u"],
      [2.5, "u"],
      [3, "d"],
      [3.5, "u"],
    ],
  );
});

test("collection charts keep printed chords, techniques and string tunings", () => {
  const song = arrangement(
    "[Riff]\n{c:Am}5:0/1~ring {artist: ignored}4:2/1~slide~pm 3:2+2:1/1~u -/1 | {c:G/B}5:2/1~mute 5:0/3",
    { offsets: [-1, -1, -1, -1, -1, -1] },
  );
  const { events } = timeline(song);
  assert.deepEqual(
    events.map(({ chord }) => chord),
    ["Am", undefined, undefined, undefined, "G/B", undefined],
  );
  assert.deepEqual(
    events.map(({ over }) => over),
    ["Am", "Am", "Am", "Am", "G/B", "G/B"],
  );
  assert.equal(events[0].notes[0].m, 44);
  assert.equal(events[1].tech, "slide pm");
  const { strokes } = compile(song, events);
  assert.deepEqual(
    strokes.map(({ dir }) => dir),
    ["p", "p", "u", "x", "p"],
  );
  // The open A rings until the A string is used again; the muted note is short.
  assert.equal(strokes[0].end, 4 * beat);
  assert.ok(strokes[1].end < 2 * beat);
  assert.throws(() => timeline({ ...song, offsets: [0, 0] }));
});

test("fingers, hand position and camera stay put while a phrase fits one position", () => {
  const { events } = timeline(
    arrangement("1:5 1:8 2:5 2:7 1:5 1:0 6:1 1:12 1:15"),
  );
  assert.deepEqual(
    events.map(({ notes }) => notes[0].finger),
    [1, 4, 1, 3, 1, undefined, 1, 1, 4],
  );
  assert.deepEqual(
    events.map(({ hand }) => hand),
    [5, 5, 5, 5, 5, 5, 1, 12, 12],
  );
  assert.equal(new Set(events.slice(0, 6).map((e) => e.frame.join())).size, 1);
});

// ---------------------------------------------------------------- fingerstyle
const { digits, fingerSteps } = require("../fingerstyle.ts");
const travis = Array(4)
  .fill("2:1+5:3/0.5 4:2/0.5 3:0/0.5 5:3/0.5 2:1/0.5 4:2/0.5 3:0/0.5 1:0/0.5")
  .join(" ");

test("fingerpicked strings ring until they are played again", () => {
  const song = arrangement(travis);
  const { events } = timeline(song);
  const { strokes } = compile(song, events);
  assert.ok(strokes.every((a) => a.fingers));
  // The first bass note lasts to its next pluck, and the melody outlives it.
  assert.deepEqual(strokes[0].ends, [1.5 * beat, 2 * beat]);
  assert.deepEqual(
    strokes[0].hits.map(({ s }) => s),
    [1, 4],
  );
  // The written length still drives the tab and the microphone checks.
  assert.equal(strokes[0].end, 0.5 * beat);
  for (const [i, a] of strokes.entries())
    a.hits.forEach((n, j) => {
      const again = strokes
        .slice(i + 1)
        .find((b) => b.hits.some((m) => m.s === n.s));
      assert.ok(!again || a.ends[j] <= again.tick, "one string, one note");
    });
});

test("riffs, strums and solos keep the pick and their written lengths", () => {
  for (const text of [
    "6:0/0.5~pm 6:0/0.5~pm 5:2+4:2/0.5 6:0/0.5~pm ".repeat(6),
    "1:5 1:8 2:5 2:8 3:5 3:7 4:5 4:7 ".repeat(3),
    "G/1 D/1 Em/1 C/1 ".repeat(4),
  ]) {
    const song = arrangement(text),
      { events } = timeline(song);
    const { strokes } = compile(song, events);
    assert.ok(strokes.every((a) => !a.fingers && !a.ends));
  }
});

test("the picking hand can be set by hand", () => {
  const { events } = timeline(arrangement(travis));
  assert.ok(fingerSteps(events, "Pick").every((v) => !v));
  assert.ok(fingerSteps(events, "Fingers").every(Boolean));
});

test("a note ends when the hand must shift or the chord changes", () => {
  const ends = (text) => {
    const song = arrangement(text);
    const { events } = timeline(song);
    return compile(song, events, "Score", 0, undefined, 1, "Fingers").strokes[0]
      .ends;
  };
  assert.deepEqual(ends("5:3/1 3:0/1 2:12/1 1:0/1 1:0/1"), [2 * beat]);
  assert.deepEqual(ends("{c:C}5:3/1 3:0/1 {c:G}4:0/1 2:0/1 1:0/1"), [2 * beat]);
  assert.deepEqual(ends("5:3/1 3:0/1 2:1/1 1:0/1 1:0/1"), [4 * beat]);
});

test("the thumb takes the bass strings and each finger one treble string", () => {
  const song = arrangement(travis);
  const { events } = timeline(song);
  const score = compile(song, events);
  const at = digits(score.strokes, score.secondsAt);
  // 120 BPM: a step every quarter second.
  assert.deepEqual(
    at(0).map(({ s, since }) => [s, since === 0]),
    [
      [1, true],
      [3, false],
      [4, true],
      [5, false],
    ],
  );
  const later = at(0.3);
  assert.equal(later[0].s, 2);
  closeTo(later[0].since, 0.05);
  closeTo(later[1].until, 0.2);
});

test("a chord brushed inside a fingerstyle passage keeps the bare hand", () => {
  const song = arrangement(`${travis} G/2~d ${travis}`),
    { events } = timeline(song),
    { strokes, secondsAt, span } = compile(song, events);
  const brushed = strokes.find((a) => a.dir === "d");
  assert.ok(brushed && !brushed.fingers);
  assert.ok(strokes.every((a) => a.bare));
  const at = secondsAt(brushed.tick);
  assert.ok(digits(strokes, secondsAt)(at + 0.1).every((d) => d.since < 0.11));
  // A loop carries the last pluck of one lap into the first of the next.
  const looped = digits(strokes, secondsAt, span);
  assert.ok(looped(span - 0.01)[0].until < 0.02);
  assert.ok(Number.isFinite(looped(0.01, true)[1].since));
});

test("string cues name the plucked string and the next one", () => {
  const stroke = (tick, end, ...strings) => ({
    tick,
    end,
    hits: strings.map((s) => ({ s, f: 0 })),
  });
  const score = {
    strokes: [
      stroke(0, 480, 1, 4),
      stroke(480, 960, 3),
      stroke(960, 1920, 3),
      stroke(2400, 3360, 0, 1, 2, 3, 4, 5),
    ],
  };
  const at = (...args) => {
    const { now, next } = cueAt(score, ...args);
    return [now, next];
  };
  assert.deepEqual(at(0), [[1, 4], [3]]);
  // A repeated string is shown as playing first, then as the next one.
  assert.deepEqual(at(500), [[3], []]);
  assert.deepEqual(at(900), [[], [3]]);
  // Nothing rings during a rest. Lighting every string of a strum says nothing.
  assert.deepEqual(at(2000), [[], []]);
  assert.deepEqual(at(2400), [[], []]);
  assert.deepEqual(cueAt(score, 2400).skip, []);
  // A strum that leaves strings out marks those instead.
  const partial = { strokes: [{ ...stroke(0, 960, 2, 3, 4, 5), dir: "d" }] };
  assert.deepEqual(cueAt(partial, 0).skip, [0, 1]);
  assert.deepEqual(cueAt(partial, 0).now, []);
  // At the end of a loop, the first string of the loop comes next.
  assert.deepEqual(at(1000, 1920, 0), [[3], [1, 4]]);
  assert.deepEqual(at(1000, 1920), [[3], []]);
});

test("the count-in leads up to the beat where the music starts", () => {
  const song = { speed: 60, meter: 4, denominator: 4 };
  const says = (tick, gap = 1) => countIn(song, tick, gap).map((c) => c.say);
  assert.deepEqual(says(0), [1, 2, 3, 4]);
  // Starting on beat 3, the last number is 2.
  assert.deepEqual(says(1920), [3, 4, 1, 2]);
  // Halfway through beat 3, that beat is counted too.
  const inside = countIn(song, 2400, 1);
  assert.deepEqual(
    inside.map((c) => c.say),
    [4, 1, 2, 3],
  );
  assert.equal(inside.at(-1).before, 0.5);
  assert.equal(countIn(song, 0, 1).at(-1).before, 1);
  // A quick bar is counted twice, so there is time to get ready.
  assert.equal(says(0, 0.3).length, 8);
  // An upbeat before bar one is counted into, not from.
  assert.deepEqual(
    countIn({ ...song, pickup: 960 }, 0, 1).map((c) => c.say),
    [4, 1, 2, 3],
  );
});

test("the tuner never mistakes a slack string for the one below it", () => {
  const strings = [40, 45, 50, 55, 59, 64];
  // E is tuned and A comes next, but it is more than three semitones slack.
  assert.equal(nearString(41.6, strings, 1, [0]), 1);
  // A clearly different string wins over the expected one.
  assert.equal(nearString(55.3, strings, 1, [0]), 3);
  // Going back to a string that is already tuned.
  assert.equal(nearString(40.2, strings, 1, [0]), 0);
});

test("the tuner hears the lowest strings in the song collection", () => {
  const rate = 48000;
  for (const midi of [33, 35, 36, 38, 40, 64]) {
    const hz = 440 * 2 ** ((midi - 69) / 12);
    // A quiet fundamental, as a small microphone hears it.
    const wave = new Float32Array(8192).map((_, i) =>
      [0.35, 1, 0.7, 0.5, 0.3].reduce(
        (sum, size, h) =>
          sum + 0.1 * size * Math.sin((2 * Math.PI * hz * (h + 1) * i) / rate),
        0,
      ),
    );
    assert.ok(Math.abs(PitchLab.pitch(wave, rate, 45) - midi) < 0.05);
  }
});
