"use strict";
const Songs = (() => {
  const $ = element;
  const shapes = Music.shapes;
  const note = (s, f) => ({ s, f, m: Music.tunedMidi[s] + f });
  const build = (name, notes, beats) => ({
    name: name || (notes.length === 1 ? Music.noteName(notes[0].m) : "Stack"),
    notes,
    beats,
  });
  function parse(text, unit = 1) {
    let events = [],
      lines = text
        .trim()
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
    const tabs = lines.filter((l) => /^[eBGDAE]?\|[-0-9 |]+$/.test(l));
    if (tabs.length) {
      if (tabs.length % 6 || tabs.length !== lines.length)
        throw Error("Paste groups of six plain tab lines only, high e first.");
      for (let n = 0; n < tabs.length; n += 6) {
        const block = tabs.slice(n, n + 6).map((l, i) => {
          if (l[0] !== "|" && l[0].toUpperCase() !== "EBGDAE"[i])
            throw Error("Use high e, B, G, D, A, low E in that order.");
          return l.slice(l.indexOf("|") + 1).replace(/\s/g, "");
        });
        const slots = new Map();
        block.forEach((l, i) => {
          for (const hit of l.matchAll(/\d+/g)) {
            if (+hit[0] > 24) throw Error("The highest supported fret is 24.");
            if (!slots.has(hit.index)) slots.set(hit.index, []);
            slots.get(hit.index).push(note(5 - i, +hit[0]));
          }
        });
        for (const [, ns] of [...slots].sort((a, b) => a[0] - b[0]))
          events.push(build("", ns.reverse(), unit));
      }
    } else {
      const clean = text.replace(/\{[^}]*\}/g, "");
      const labels = [...clean.matchAll(/\[([^\]]+)\]/g)]
        .map((x) => x[1].trim())
        .filter(
          (x) =>
            !/^(verse|chorus|intro|bridge|outro|solo|pre-chorus)(\s+\d+)?$/i.test(
              x,
            ),
        );
      const words = labels.length
        ? labels
        : clean
            .replace(/\[[^\]]+\]/g, "")
            .split(/[\s|,]+/)
            .filter(Boolean);
      for (let token of words) {
        let beats = unit;
        const timed = token.match(/\/(\d+(?:\.\d+)?)$/);
        if (timed) {
          beats = Number(timed[1]);
          token = token.slice(0, -timed[0].length);
        }
        if (beats < 0.03125 || beats > 64)
          throw Error("Durations must be between 0.03125 and 64 beats.");
        const pos = token.match(/^([1-6]):(\d{1,2})$/);
        if (pos && +pos[2] <= 24)
          events.push(
            build("", [note(6 - Number(pos[1]), Number(pos[2]))], beats),
          );
        else if (token === "-") events.push(build("Rest", [], beats));
        else if (Object.hasOwn(shapes, token))
          events.push(
            build(
              token,
              [...shapes[token]].flatMap((v, s) =>
                v === "x" ? [] : [note(s, +v)],
              ),
              beats,
            ),
          );
        else
          throw Error(
            "Can’t read “" +
              token.slice(0, 25) +
              "”. Use supported chords or a string:fret pair.",
          );
      }
    }
    if (!events.length || events.length > 6000)
      throw Error("Use 1 to 6000 events.");
    return events;
  }
  const folk = "Traditional · melody",
    original = "Strum Lab · original";
  function greensleeves() {
    // Verse and refrain, played twice.
    const again = (all) =>
      all.map(([name, line]) => [name + " · second time", line]);
    // Each line covers four bars. Durations count quarter notes in 6/8.
    const phrases = [
      ["Opening", "Am/1.5 C/1.5 G/1.5 Em/1.5 F/3 Am/1.5 E/1 -/0.5"],
      ["Answer", "Am/1.5 C/1.5 G/1.5 Em/1.5 F/1.5 E/1.5 Am/2.5 -/0.5"],
      ["High strain", "C/3 G/1.5 Em/1.5 Am/1.5 F/1.5 E/3"],
      ["Final cadence", "C/3 G/1.5 Em/1.5 F/1.5 E/1.5 Am/3"],
    ].flatMap((line, i, all) => (i < 3 ? [line] : [line, ...again(all)]));
    const text = phrases
      .map(([section, line]) => "[" + section + "]\n" + line)
      .join("\n");
    const chords = phrases.flatMap(([, line]) => parse(line));
    const parts = chords.map(({ notes, beats }, index) => {
      if (!notes.length) return [];
      const strings = notes.map(({ s }) => s);
      const length = beats * 960;
      if (index === chords.length - 1)
        return [{ at: 0, length, strings, dir: "d", accent: true }];
      const bass = strings[0];
      const order = [bass, 3, 4, bass, 5, 4].slice(0, beats * 2);
      return order.map((string, slot) => {
        const next = order.indexOf(string, slot + 1);
        const at = slot * 480;
        return {
          at,
          length: (next === -1 ? length : next * 480) - at,
          strings: [string],
          dir: "p",
          accent: slot === 0 || slot === 3,
        };
      });
    });
    return {
      name: "Greensleeves",
      by: "Traditional · picked accompaniment practice arrangement",
      tip: "Alternate bass and treble strings in two groups of three eighth notes.",
      speed: 108,
      meter: 6,
      denominator: 8,
      unit: 1,
      text,
      parts,
    };
  }
  // Full traditional songs. Four or three quarter-note beats fill each bar.
  const ode = {
    main: "1:0 1:0 1:1 1:3 | 1:3 1:1 1:0 2:3 | 2:1 2:1 2:3 1:0 | 1:0/1.5 2:3/0.5 2:3/2",
    close:
      "1:0 1:0 1:1 1:3 | 1:3 1:1 1:0 2:3 | 2:1 2:1 2:3 1:0 | 2:3/1.5 2:1/0.5 2:1/2",
    middle:
      "2:3 2:3 1:0 2:1 | 2:3 1:0/0.5 1:1/0.5 1:0 2:1 | 2:3 1:0/0.5 1:1/0.5 1:0 2:3 | 2:1 2:3 3:0/2",
  };
  const rising = "Am C D F | Am C E E | Am C D F | Am E Am E";
  const grace = "G G C G | G G D D | G G C G | Em D G G";
  const blues = "A7 A7 A7 A7 D7 D7 A7 A7 E7 D7 A7 E7";
  const jacques = [
    "2:1 2:3 1:0 2:1 | 2:1 2:3 1:0 2:1",
    "1:0 1:1 1:3/2 | 1:0 1:1 1:3/2",
    "1:3/0.5 1:5/0.5 1:3/0.5 1:1/0.5 1:0 2:1 | 1:3/0.5 1:5/0.5 1:3/0.5 1:1/0.5 1:0 2:1",
    "2:1 3:0 2:1/2 | 2:1 3:0 2:1/2",
  ];
  const round = (names) =>
    jacques.map((line, i) => `[${names[i]}]\n${line}`).join("\n");
  const star = {
    a: "2:1 2:1 1:3 1:3 | 1:5 1:5 1:3/2 | 1:1 1:1 1:0 1:0 | 2:3 2:3 2:1/2",
    b: "1:3 1:3 1:1 1:1 | 1:0 1:0 2:3/2 | 1:3 1:3 1:1 1:1 | 1:0 1:0 2:3/2",
  };
  const graceMelody = [
    "3:0/2 2:0/0.5 3:0/0.5 | 2:0/2 3:2 | 3:0/2 4:2 | 4:0/2 4:0",
    "3:0/2 2:0/0.5 3:0/0.5 | 2:0/2 3:2 | 2:3/4 | -/1 2:0",
    "2:3/2 2:0/0.5 3:0/0.5 | 2:0/2 3:2 | 3:0/2 4:2 | 4:0/2 4:0",
  ];
  const graceEnd = (last) =>
    `3:0/2 2:0/0.5 3:0/0.5 | 2:0/2 3:2 | 3:0/4 ${last}`;
  const graceVerse = (n, last) =>
    `[Verse ${n}, line 1]\n${n === 1 ? "4:0 | " : ""}${graceMelody[0]}\n[Line 2]\n${graceMelody[1]}\n[Line 3]\n${graceMelody[2]}\n[Line 4]\n${graceEnd(last)}`;
  const saints = (n, last) => `[Chorus ${n}]
${n === 1 ? "" : "- "}2:1 1:0 1:1 | 1:3/4 | - 2:1 1:0 1:1 | 1:3/4
- 2:1 1:0 1:1 | 1:3/2 1:0/2 | 2:1/2 1:0/2 | 2:3/4
[Middle ${n}]
- 1:0 1:0 2:3 | 2:1/3 2:1 | 1:0/2 1:3 1:3 | 1:3 1:1/3
[Ending ${n}]
-/2 1:0 1:1 | 1:3/2 1:0/2 | 2:1/2 2:3/2 | 2:1/${last}`;
  const riff = {
    e: "6:0 6:3 5:0 5:2 4:0 5:2 5:0 6:3",
    turn: "6:0 6:3 5:0 5:2 4:0 4:2 4:0 5:2",
    a: "5:0 5:3 4:0 4:2 3:0 4:2 4:0 5:3",
    b: "5:2 5:2 4:4 4:4 5:0 5:0 4:2 4:2",
    stop: "6:0/1 -/1 6:0/1 -/1",
  };
  const built = [
    {
      name: "Ode to Joy",
      by: "Beethoven · melody",
      speed: 84,
      text: `[First phrase]\n${ode.main}\n[Answer]\n${ode.close}\n[Middle]\n${ode.middle}\n[Return]\n${ode.close}\n[Middle again]\n${ode.middle}\n[Ending]\n${ode.close}`,
    },
    {
      name: "House of the Rising Sun",
      by: "Traditional · chord study",
      speed: 92,
      text: rising,
      unit: 3,
    },
    {
      name: "Amazing Grace",
      by: "Traditional · chord study",
      speed: 78,
      text: `[Verse 1]\n${grace}\n[Verse 2]\n${grace}\n[Verse 3]\n${grace}`,
      unit: 3,
    },
    {
      name: "Twinkle, Twinkle, Little Star",
      by: folk,
      speed: 82,
      text: `[Verse 1]\n${star.a}\n[Middle]\n${star.b}\n[Return]\n${star.a}\n[Verse 2]\n${star.a}\n[Middle 2]\n${star.b}\n[Ending]\n${star.a}`,
    },
    {
      name: "Frère Jacques",
      by: folk,
      speed: 92,
      text: `${round(["Frère Jacques", "Dormez-vous", "Sonnez les matines", "Din, dan, don"])}\n${round(["Second time", "Dormez-vous 2", "Sonnez les matines 2", "Ending"])}`,
    },
    {
      name: "After the Rain",
      by: original + " · chords",
      speed: 72,
      text: `[Intro]
Em7 Cadd9 G Dsus4
[Verse 1]
Em7 Cadd9 G Dsus4 Em7 Cadd9 G D
[Chorus]
C G D Em C G D D
[Verse 2]
Em7 Cadd9 G Dsus4 Em7 Cadd9 G D
[Chorus 2]
C G D Em C G D D
[Bridge]
Am7 C G D Am7 C Dsus4 D
[Last chorus]
C G D Em C G D D
[Outro]
Em7 Cadd9 G Dsus4 Em7 Cadd9 G/4`,
      unit: 2,
    },
    {
      name: "Westbound",
      by: original + " · riff",
      speed: 96,
      text: `[Main riff]
${riff.e}\n${riff.turn}\n${riff.e}\n${riff.turn}
[Up a string]
${riff.a}\n${riff.a}\n${riff.e}\n${riff.turn}
[Climb]
${riff.b}\n${riff.b}\n${riff.e}\n${riff.stop}
[Main riff again]
${riff.e}\n${riff.turn}\n${riff.e}\n${riff.turn}
[Up a string again]
${riff.a}\n${riff.a}\n${riff.e}\n${riff.turn}
[Ending]
${riff.b}\n${riff.e}\n${riff.turn}\n6:0/4`,
      unit: 0.5,
    },
    {
      name: "Twelve-bar blues in A",
      by: "Blues · chord changes",
      speed: 100,
      text: `[First chorus]\n${blues}\n[Second chorus]\n${blues}\n[Last chorus]\nA7 D7 A7 A7 D7 D7 A7 A7 E7 D7 A7 A7`,
      unit: 4,
    },
    {
      name: "Amazing Grace — melody",
      by: "Traditional · melody practice arrangement",
      tip: "Play the one-beat pickup, sustain the long notes and leave space after the second phrase.",
      speed: 84,
      meter: 3,
      pickup: 960,
      unit: 1,
      text: `${graceVerse(1, "-/1 4:0")}\n${graceVerse(2, "-/1")}`,
    },
    greensleeves(),
    {
      name: "When the Saints Go Marching In",
      by: "Traditional · melody practice arrangement",
      tip: "Pick the three-beat pickup lightly and let the long notes ring before each answer.",
      speed: 106,
      meter: 4,
      pickup: 2880,
      unit: 1,
      text: `${saints(1, 4)}\n${saints(2, 4)}`,
    },
    {
      name: "Apocalypse",
      by: "Cigarettes After Sex · chord loop with suggested rhythm",
      quality: "Chord sketch",
      tip: "The song keeps the C → Am → Em → G6 loop going from start to end, with capo 5. The strumming is a suggestion.",
      capo: 5,
      speed: 80,
      meter: 4,
      unit: 1,
      text: [
        "Loop 1 · one strum each",
        "Loop 2 · full strum",
        "Loop 3",
        "Loop 4",
        "Loop 5 · lighter",
        "Loop 6",
        "Loop 7",
        "Loop 8 · one strum each",
      ]
        .map((name) => `[${name}]\nC/4 Am/4 Em/4 G6/4`)
        .join("\n"),
      patterns: Array.from({ length: 32 }, (_, i) =>
        i < 4 || i > 27
          ? "d-------"
          : i > 15 && i < 20
            ? "d---d---"
            : "d-du-udu",
      ),
    },
  ];
  function estimate(x, rate, kind) {
    if (kind === "melody") {
      const pitch = PitchLab.pitch(x, rate);
      if (pitch === null || Math.abs(pitch - Math.round(pitch)) > 0.44)
        return "-";
      const midi = Math.round(pitch);
      for (let i = 5; i >= 0; i--) {
        const fret = midi - Music.tunedMidi[i];
        if (fret >= 0 && fret <= 24) return 6 - i + ":" + fret;
      }
      return "-";
    }
    const c = PitchLab.chroma(x, rate);
    if (!c) return "-";
    const choices = [];
    for (const name of Object.keys(shapes).filter((k) =>
      /^[A-G][#b]?m?$/.test(k),
    )) {
      const pcs = new Set(parse(name)[0].notes.map((n) => n.m % 12));
      if (pcs.size !== 3) continue;
      const weights = [...pcs].map((i) => c[i]);
      if (Math.min(...weights) < 0.12) continue;
      const score =
        weights.reduce((s, a) => s + a, 0) /
        Math.sqrt(3 * c.reduce((s, a) => s + a * a, 0));
      choices.push({ name, score });
    }
    choices.sort((a, b) => b.score - a.score);
    if (
      !choices.length ||
      choices[0].score < 0.69 ||
      choices[0].score - (choices[1]?.score || 0) < 0.035
    )
      return "-";
    return choices[0].name;
  }
  return { built, parse, estimate, shapes };
})();
