"use strict";
const Songs = (() => {
  const $ = element;
  const shapes = {
    C: "x32010",
    G: "320003",
    Em: "022000",
    Am: "x02210",
    F: "133211",
    D: "xx0232",
    Dm: "xx0231",
    A: "x02220",
    E: "022100",
    B: "x24442",
    Bm: "x24432",
    G6: "320000",
    C7: "x32310",
    G7: "320001",
    A7: "x02020",
    B7: "x21202",
    E7: "020100",
    D7: "xx0212",
    Am7: "x02010",
    Dm7: "xx0211",
    Em7: "020030",
    Cmaj7: "x32000",
    Fmaj7: "xx3210",
    Gmaj7: "320002",
    Dmaj7: "xx0222",
    Amaj7: "x02120",
    Asus2: "x02200",
    Asus4: "x02230",
    Dsus2: "xx0230",
    Dsus4: "xx0233",
    Cadd9: "x32033",
    Gm: "355333",
    Cm: "x35543",
    Fm: "133111",
    "F#": "244322",
    "F#m": "244222",
    "C#m": "x46654",
    Bb: "x13331",
    Eb: "x65343",
    Ab: "466544",
    "G/F#": "2x0003",
    "F#m7": "242222",
    Bm7: "x24232",
    B7sus4: "x24252",
    "C/B": "x22010",
    "D/A": "x00232",
    "C/E": "032010",
    Dadd9: "xx0230",
    "A/C#": "x42220",
    "Am/E": "002210",
    "Em/B": "x22000",
    "E/G#": "4x2100",
    "F/C": "x33211",
    "F/A": "x03211",
    "G/B": "x20033",
    "D/F#": "2x0232",
    "C/G": "332010",
    "Am/G": "302210",
  };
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
        if (beats < 0.25 || beats > 16)
          throw Error("Durations must be between 0.25 and 16 beats.");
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
  const built = [
    {
      name: "Ode to Joy",
      by: "Beethoven · melody",
      speed: 84,
      text: "1:0 1:0 1:1 1:3 1:3 1:1 1:0 2:3 2:1 2:1 2:3 1:0 1:0/1.5 2:3/0.5 2:3/2 1:0 1:0 1:1 1:3 1:3 1:1 1:0 2:3 2:1 2:1 2:3 1:0 2:3/1.5 2:1/0.5 2:1/2",
    },
    {
      name: "House of the Rising Sun",
      by: "Traditional · chord study",
      speed: 92,
      text: "Am C D F Am C E E Am C D F Am E Am E",
      unit: 3,
    },
    {
      name: "Amazing Grace",
      by: "Traditional · chord study",
      speed: 78,
      text: "G G C G G G D D G G C G Em D G G",
      unit: 3,
    },
    {
      name: "Twinkle, Twinkle, Little Star",
      by: folk,
      speed: 82,
      text: "2:1 2:1 1:3 1:3 1:5 1:5 1:3/2 1:1 1:1 1:0 1:0 2:3 2:3 2:1/2 1:3 1:3 1:1 1:1 1:0 1:0 2:3/2 1:3 1:3 1:1 1:1 1:0 1:0 2:3/2 2:1 2:1 1:3 1:3 1:5 1:5 1:3/2 1:1 1:1 1:0 1:0 2:3 2:3 2:1/2",
    },
    {
      name: "Frère Jacques",
      by: folk,
      speed: 92,
      text: "2:1 2:3 1:0 2:1 2:1 2:3 1:0 2:1 1:0 1:1 1:3/2 1:0 1:1 1:3/2 1:3/0.5 1:5/0.5 1:3/0.5 1:1/0.5 1:0 2:1 1:3/0.5 1:5/0.5 1:3/0.5 1:1/0.5 1:0 2:1 2:1 3:0 2:1/2 2:1 3:0 2:1/2",
    },
    {
      name: "After the Rain",
      by: original + " · chords",
      speed: 72,
      text: "Em7 Cadd9 G Dsus4 Em7 Cadd9 G D",
      unit: 2,
    },
    {
      name: "Westbound",
      by: original + " · riff",
      speed: 96,
      text: "6:0 6:3 5:0 5:2 4:0 5:2 5:0 6:3 6:0 6:3 5:0 5:2 4:0 4:2 4:0 5:2",
      unit: 0.5,
    },
    {
      name: "Twelve-bar blues in A",
      by: "Blues · chord changes",
      speed: 100,
      text: "A7 A7 A7 A7 D7 D7 A7 A7 E7 D7 A7 E7",
      unit: 4,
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
