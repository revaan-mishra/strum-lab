import { placeHands } from "./fingering.ts";
export type Note = { s: number; f: number; m: number; finger?: number };
export type Event = {
  name: string;
  notes: Note[];
  beats: number;
  tick: number;
  duration: number;
  tech?: string;
  stringNames?: string[];
  // Chord printed above this note, and the chord still sounding under it.
  chord?: string;
  over?: string;
  // Fret under the index finger, and the frets the camera keeps in view.
  hand?: number;
  frame?: [number, number];
};
export type Part = {
  at: number;
  length: number;
  strings: number[];
  dir: "d" | "u" | "x" | "p";
  accent?: boolean;
};
export type Song = {
  id?: string;
  denominator?: number;
  pickup?: number;
  tempos?: { tick: number; bpm: number }[];
  signatures?: { tick: number; meter: number; denominator: number }[];
  parts?: Part[][];
  fitPattern?: boolean;
  quality?: "Timed score" | "Chord sketch" | "Rhythm study";
  sourceName?: string;
  sourceKey?: string;
  importNotes?: string;
  patterns?: string[];
  tip?: string;
  name: string;
  by: string;
  speed: number;
  text: string;
  unit: number;
  capo?: number;
  meter?: number;
  tuning?: string;
  link?: string;
  level?: string;
  version?: number;
  track?: string;
  offset?: number;
  // Semitones each open string differs from standard, low to high.
  offsets?: number[];
  // Collection details used by search and filters.
  kind?: string;
  bars?: number;
  timed?: number;
  chords?: string[];
  techs?: string[];
  part?: string;
  group?: string;
};
export const starter: Song = {
  id: "study-golden",
  quality: "Rhythm study",
  patterns: Array.from({ length: 48 }, (_, i) =>
    i === 47 || i < 4 ? "d-------" : i % 4 === 2 ? "d-dud-du" : "d-du-udu",
  ),
  name: "Golden Hour",
  by: "Strum Lab · Open chords",
  speed: 84,
  text: `[Intro]
G D Em C
[Verse 1]
G D Em C G D C C
[Chorus]
C G D Em C G D D
[Verse 2]
G D Em C G D C C
[Chorus 2]
C G D Em C G D D
[Bridge]
Em C G D
[Last chorus]
C G D Em C G D G`,
  unit: 4,
  meter: 4,
};
export const warm = {
  ...starter,
  id: "warmup",
  patterns: undefined,
  name: "One fret at a time",
  by: "Strum Lab · Warm-up",
  unit: 1,
  text: "1:1 1:2 1:3 1:4 2:1 2:2 2:3 2:4 2:4 2:3 2:2 2:1 1:4 1:3 1:2 1:1",
};
function arrangement(b: Song, i: number): Song {
  const song: Song = {
    unit: 1,
    meter: b.unit === 3 ? 3 : 4,
    id: "library-" + i,
    quality: "Timed score",
    ...b,
  };
  const tokens = song.text
    .replace(/\[.*?\]/g, "")
    .split(/[\s|]+/)
    .filter(Boolean);
  if (b.name === "House of the Rising Sun") {
    song.by = "Traditional · Picked study";
    song.meter = 6;
    song.denominator = 8;
    const verse = (n: number, last: string) =>
      `[Verse ${n}, line 1]\nAm C D F\n[Line 2]\nAm C E E\n[Line 3]\nAm C D F\n[Line 4]\nAm E ${last}`;
    song.text = `[Intro]\nAm C D F Am E Am E\n${verse(1, "Am E")}\n${verse(2, "Am E")}\n${verse(3, "Am Am")}`;
    song.parts = song.text
      .replace(/\[.*?\]/g, "")
      .trim()
      .split(/\s+/)
      .map((chord, i, all) => {
        const ns = Songs.parse(chord)[0].notes.map((n: Note) => n.s);
        if (i === all.length - 1)
          return [{ at: 0, length: 2880, strings: ns, dir: "d", accent: true }];
        const [bass] = ns;
        const order = [bass, 3, 4, 5, 4, 3];
        return order.map((string, j) => {
          const next = order.indexOf(string, j + 1);
          return {
            at: j * 480,
            length: ((next < 0 ? 6 : next) - j) * 480,
            strings: [string],
            dir: "p",
            accent: j === 0 || j === 3,
          };
        });
      });
  } else if (b.unit >= 2 && !b.patterns && !b.parts) {
    song.quality = "Rhythm study";
    song.fitPattern = true;
    song.patterns = tokens.map((_, j) =>
      j === tokens.length - 1
        ? "d-------"
        : b.unit === 3
          ? "d-dudu"
          : b.unit === 2
            ? "d-du"
            : j % 4 === 3
              ? "d-xu-udu"
              : "d-du-udu",
    );
  }
  return song;
}
export const catalog: Song[] = [
  starter,
  warm,
  ...Songs.built.map(arrangement),
  {
    id: "syncopated",
    name: "Syncopated pickups",
    by: "Strum Lab · Rhythm study",
    quality: "Rhythm study",
    unit: 4,
    speed: 80,
    meter: 4,
    text: `[Pickups]
D A Em G
[Verse]
D A Em G D A G G
[Lift]
Em G D A Em G A A
[Verse again]
D A Em G D A G G
[Ending]
Em G A D`,
    patterns: [...Array(31).fill("d--ud--u"), "d-------"],
  },
];
export function identity(s: Song) {
  return (
    s.id ||
    JSON.stringify([
      s.name,
      s.by,
      s.text,
      s.capo,
      s.tuning,
      s.speed,
      s.patterns,
      s.parts,
    ])
  );
}
export function quality(s: Song) {
  return s.quality || (s.patterns ? "Rhythm study" : "Chord sketch");
}
// What a player needs to know about a chart before trusting its rhythm.
export const caution = (s: Song) =>
  quality(s) === "Chord sketch" ? "Rhythm is approximate" : "";
export const ticks = 960;
// Semitone offsets are ordered thickest to thinnest, matching note.s.
const tuningDeltas: Record<string, number[]> = {
  Standard: [0, 0, 0, 0, 0, 0],
  "Drop D": [-2, 0, 0, 0, 0, 0],
  "Half-step down": [-1, -1, -1, -1, -1, -1],
  "Whole step down": [-2, -2, -2, -2, -2, -2],
  "Half-step up": [1, 1, 1, 1, 1, 1],
  "Whole step up": [2, 2, 2, 2, 2, 2],
  "Two steps down": [-4, -4, -4, -4, -4, -4],
  "Drop D, whole step down": [-4, -2, -2, -2, -2, -2],
  "Drop D, half-step down": [-3, -1, -1, -1, -1, -1],
};
export function tuningOffsets(
  song: Pick<Song, "tuning" | "offsets">,
): number[] {
  const offsets = song.offsets ?? tuningDeltas[song.tuning || "Standard"];
  if (
    !Array.isArray(offsets) ||
    offsets.length !== 6 ||
    offsets.some((v) => !Number.isInteger(v) || Math.abs(v) > 12)
  )
    throw Error(
      "This tuning needs six supported string offsets, thickest first.",
    );
  const known = song.tuning ? tuningDeltas[song.tuning] : undefined;
  if (song.offsets && known && known.some((v, i) => v !== offsets[i]))
    throw Error("The tuning label and string offsets disagree.");
  return offsets.slice();
}
export function songStringNames(song: Song) {
  return tuningOffsets(song).map((offset, i) =>
    Music.noteName(Music.tunedMidi[i] + offset),
  );
}
export function libraryCompatibility(song: Song): string | null {
  if (song.part?.trim().toLowerCase() === "bass")
    return "Bass part: the six-string guitar renderer cannot preserve this instrument’s tuning and register.";
  try {
    timeline(song);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "Unsupported arrangement.";
  }
}
export function timeline(song: Song) {
  let at = 0,
    section = "Start",
    over: string | undefined,
    events: Event[] = [],
    sections: any[] = [];
  if (
    (song.id != null && typeof song.id !== "string") ||
    (song.quality != null &&
      !["Timed score", "Rhythm study", "Chord sketch"].includes(
        song.quality,
      )) ||
    (song.offset != null &&
      (!Number.isFinite(song.offset) || song.offset < 0)) ||
    typeof song.by !== "string" ||
    typeof song.name !== "string" ||
    typeof song.text !== "string" ||
    (song.meter != null &&
      (!Number.isInteger(song.meter) || song.meter < 1 || song.meter > 16)) ||
    (song.patterns &&
      (!Array.isArray(song.patterns) ||
        song.patterns.some(
          (p) => typeof p !== "string" || !/^[dux-]{1,32}$/.test(p),
        ))) ||
    !Number.isFinite(song.speed) ||
    !Number.isFinite(song.unit)
  )
    throw Error("Check the arrangement and beats per bar.");
  if (
    !song.name.trim() ||
    !song.text.trim() ||
    song.text.length > 100000 ||
    !(song.speed >= 30 && song.speed <= 260) ||
    !(song.unit >= 0.125 && song.unit <= 16) ||
    !Number.isInteger(song.capo ?? 0) ||
    (song.capo ?? 0) < 0 ||
    (song.capo ?? 0) > 12 ||
    (song.offsets != null &&
      (!Array.isArray(song.offsets) ||
        song.offsets.length !== 6 ||
        song.offsets.some((n) => !Number.isInteger(n) || Math.abs(n) > 12)))
  )
    throw Error("Check the title, chart, tempo and capo.");
  const offsets = tuningOffsets(song);
  const stringNames = offsets.some(Boolean) ? songStringNames(song) : undefined;
  const chart = song.text
    .replace(
      /\{(?:start_of_|s)(verse|chorus|bridge|intro|outro)\}/gi,
      "\n[$1]\n",
    )
    .replace(/\{end_of_[^}]+\}/gi, "");
  for (const chunk of chart.split(/^(\[[^\]\n]+\])\s*$/gm)) {
    if (
      /^\[[^\]\n]+\]$/.test(chunk) &&
      !Object.hasOwn(Songs.shapes, chunk.slice(1, -1)) &&
      !/\/\d/.test(chunk)
    ) {
      // Some tabs carry the time of the recording in the name of a section.
      section = chunk.slice(1, -1).replace(/ \(\d+:\d\d\)$/, "") || section;
      continue;
    }
    if (!chunk.trim()) continue;
    let part: any[] = [],
      label: string | undefined;
    if (/^[eBGDAE]?\|/m.test(chunk) || chunk.includes("["))
      part = Songs.parse(chunk, song.unit);
    else
      for (let t of chunk.match(/\{[^}]*\}|[^\s|,{]+/g) || []) {
        if (t.startsWith("{")) {
          label = t.match(/^\{c:([^}]+)\}$/)?.[1].trim() || label;
          continue;
        }
        let [body, ...marks] = t.split("~"),
          tech = marks.join(" ") || undefined,
          [key, d] = body.match(/\/[\d.]+$/)
            ? [
                body.slice(0, body.lastIndexOf("/")),
                Number(body.split("/").pop()),
              ]
            : [body, song.unit];
        if (!(d >= 0.03125 && d <= 64)) throw Error("Check beat lengths.");
        const group = key.split("+").map((k: string) => Songs.parse(k, 1)[0]);
        const notes = group.flatMap((g: any) => g.notes);
        if (new Set(notes.map((n: any) => n.s)).size !== notes.length)
          throw Error("Use one note per string.");
        part.push({
          name: group.length === 1 ? group[0].name : "Stack",
          notes,
          beats: d,
          tech,
          chord: label,
        });
        label = undefined;
      }
    sections.push({
      name: section,
      start: events.length,
      end: events.length + part.length - 1,
    });
    for (const e of part) {
      const duration = Math.round(e.beats * ticks);
      if (!(duration > 0)) throw Error("Invalid timing.");
      const notes = e.notes.map((n: Note) => ({
        ...n,
        m: n.m + (song.capo || 0) + offsets[n.s],
      }));
      if (e.chord) over = e.chord;
      events.push({
        ...e,
        stringNames,
        name: notes.length === 1 ? Music.noteName(notes[0].m) : e.name,
        notes,
        over,
        tick: at,
        duration,
      });
      at += duration;
    }
  }
  if (
    offsets.some((v) => v !== offsets[0]) &&
    events.some((e) => Object.hasOwn(Songs.shapes, e.name))
  )
    throw Error(
      "Use string and fret positions for chords in alternate tuning.",
    );
  if (!events.length || events.length > 6000)
    throw Error("Use 1 to 6,000 playable events.");
  const denom = (n: number) => [1, 2, 4, 8, 16, 32].includes(n);
  if (
    !denom(song.denominator ?? 4) ||
    !Number.isInteger(song.pickup ?? 0) ||
    (song.pickup ?? 0) < 0 ||
    (song.pickup ?? 0) > at
  )
    throw Error("Check meter and pickup.");
  for (const list of [song.tempos, song.signatures]) {
    if (
      list != null &&
      (!Array.isArray(list) ||
        list.length > 6000 ||
        list.some(
          (m, i) =>
            !Number.isInteger(m.tick) ||
            m.tick < 0 ||
            m.tick >= at ||
            (i && list[i - 1].tick >= m.tick),
        ))
    )
      throw Error("Check score markers.");
  }
  if (
    song.tempos?.some(
      (m) => !Number.isFinite(m.bpm) || m.bpm < 20 || m.bpm > 400,
    ) ||
    song.signatures?.some(
      (m) =>
        !denom(m.denominator) ||
        !Number.isInteger(m.meter) ||
        m.meter < 1 ||
        m.meter > 16,
    )
  )
    throw Error("Check score timing.");
  if (
    song.parts &&
    (!Array.isArray(song.parts) ||
      song.parts.length !== events.length ||
      song.parts.some(
        (line, i) =>
          !Array.isArray(line) ||
          line.length > 128 ||
          line.some(
            (a, j) =>
              !Number.isInteger(a.at) ||
              a.at < 0 ||
              a.at >= events[i].duration ||
              (j > 0 && a.at < line[j - 1].at) ||
              !Number.isInteger(a.length) ||
              a.length < 1 ||
              events[i].tick + a.at + a.length > at ||
              !["p", "d", "x", "u"].includes(a.dir) ||
              !Array.isArray(a.strings) ||
              !a.strings.length ||
              a.strings.length > 6 ||
              a.strings.some((s) => !events[i].notes.some((n) => n.s === s)),
          ),
      ))
  )
    throw Error(
      "The picked part no longer fits. Check the chart or replace its rhythm.",
    );
  placeHands(events);
  return { events, sections, total: at };
}
export async function scoreFile(f: File) {
  if (!(window as any).alphaTab)
    await new Promise<void>((ok, no) => {
      let s = document.createElement("script");
      s.src = "alphaTab.min.js";
      s.onload = () => ok();
      s.onerror = no;
      document.head.append(s);
    });
  const score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(
    new Uint8Array(await f.arrayBuffer()),
    new alphaTab.Settings(),
  );
  const staff =
    score.tracks
      .flatMap((t: any) => t.staves)
      .find((s: any) => s.tuning.length === 6) ?? score.tracks[0].staves[0];
  const bars = score.masterBars,
    first = bars[0];
  const tuning = staff.tuning.join();
  if (
    tuning &&
    tuning !== "64,59,55,50,45,40" &&
    tuning !== "64,59,55,50,45,38"
  )
    throw Error("This part needs standard or Drop D tuning.");
  const lines: string[] = [],
    parts: Part[][] = [],
    tempos: Song["tempos"] = [],
    signatures: Song["signatures"] = [];
  let at = 0,
    repeat = 0,
    speed = score.tempo || 80,
    meter = first.timeSignatureNumerator,
    denominator = first.timeSignatureDenominator;
  const order: number[] = [];
  bars.forEach((bar: any, i: number) => {
    if (bar.alternateEndings || bar.directions?.size)
      throw Error(
        "Expand alternate endings and navigation marks before importing this score.",
      );
    if (bar.isRepeatStart) repeat = i;
    order.push(i);
    for (let n = 1; n < bar.repeatCount; n++) {
      if (order.length + i - repeat > 6000)
        throw Error("This score has too many repeats.");
      for (let j = repeat; j <= i; j++) order.push(j);
    }
    if (bar.repeatCount) repeat = i + 1;
  });
  const sustain = new Map<
    number,
    { part: Part; fret: number; start: number }
  >();
  for (const [position, i] of order.entries()) {
    const bar = bars[i],
      duration = bar.calculateDuration();
    if (
      position &&
      i <= order[position - 1] &&
      !bar.tempoAutomations?.some((m: any) => m.ratioPosition === 0)
    ) {
      const original =
        bars
          .slice(0, i)
          .flatMap((m: any) => m.tempoAutomations || [])
          .at(-1)?.value || speed;
      tempos.push({ tick: at, bpm: original });
    }
    if (
      meter !== bar.timeSignatureNumerator ||
      denominator !== bar.timeSignatureDenominator
    ) {
      meter = bar.timeSignatureNumerator;
      denominator = bar.timeSignatureDenominator;
      signatures.push({ tick: at, meter, denominator });
    }
    for (const mark of bar.tempoAutomations || []) {
      const tick = at + Math.round(duration * mark.ratioPosition);
      if (!tick) speed = mark.value;
      else if (tempos.at(-1)?.tick === tick) tempos.at(-1)!.bpm = mark.value;
      else tempos.push({ tick, bpm: mark.value });
    }
    const groups = new Map<number, any[]>([[0, []]]);
    for (const voice of staff.bars[i].voices) {
      for (const v of voice.beats) {
        if (v.isEmpty || v.playbackStart >= duration) continue;
        const t = Math.round(v.playbackStart);
        if (!groups.has(t)) groups.set(t, []);
        for (const n of v.notes) groups.get(t)!.push({ n, v });
      }
    }
    const times = Array.from(groups.keys()).sort((a, b) => a - b),
      words: string[] = [];
    for (const [j, t] of times.entries()) {
      const used = new Map<number, number>(),
        attacks: Part[] = [];
      let tech = "";
      for (const { n, v } of groups.get(t)!) {
        const midi = n.realValue || n.octave * 12 + n.tone;
        let s = n.string - 1,
          fret = n.fret;
        if (s < 0 || s > 5 || fret < 0) {
          s = Music.tunedMidi.findLastIndex(
            (x: number, k: number) =>
              !used.has(k) && x <= midi && midi - x <= 24,
          );
          fret = midi - Music.tunedMidi[s];
        }
        if (s < 0 || fret > 24 || used.has(s))
          throw Error(
            "The voices overlap on one string. Select a single guitar part.",
          );
        used.set(s, fret);
        const previous = sustain.get(s),
          length = Math.round(v.playbackDuration);
        if (n.isTieDestination && previous?.fret === fret) {
          previous.part.length = at + t + length - previous.start;
        } else {
          const part: Part = {
            at: 0,
            length,
            strings: [s],
            dir: n.isDead ? "x" : "p",
            accent: !!n.accentuated,
          };
          attacks.push(part);
          sustain.set(s, { part, fret, start: at + t });
        }
        if (n.isHammerPullOrigin) tech = "~legato";
        if (n.slideOutType) tech = "~slide";
      }
      for (const [s, last] of sustain)
        if (
          last.start < at + t &&
          last.start + last.part.length > at + t &&
          !used.has(s)
        )
          used.set(s, last.fret);
      const beats = ((times[j + 1] ?? duration) - t) / 960;
      words.push(
        (Array.from(used, ([s, f]) => 6 - s + ":" + f).join("+") || "-") +
          "/" +
          beats +
          tech,
      );
      // Keep distinct release times but treat a simultaneous stack as one onset.
      const line: Part[] = [];
      for (const hit of attacks) {
        const matching = line.find(
          (h) =>
            h.length === hit.length &&
            h.accent === hit.accent &&
            h.dir === hit.dir,
        );
        if (matching && hit.dir === "x") matching.strings.push(...hit.strings);
        else line.push(hit);
      }
      parts.push(line);
    }
    lines.push(
      (position % 8 === 0 ? "[Bar " + (position + 1) + "]\n" : "") +
        words.join(" "),
    );
    at += duration;
  }
  const song: Song = {
    text: lines.join("\n"),
    speed,
    parts,
    tempos,
    signatures,
    meter: first.timeSignatureNumerator,
    denominator: first.timeSignatureDenominator,
    pickup: first.isAnacrusis ? first.calculateDuration() : 0,
    unit: 1,
    capo: staff.capo || 0,
    tuning: tuning.endsWith(",38") ? "Drop D" : "Standard",
    name: score.title || f.name,
    by: score.artist || "Imported score",
    sourceName: f.name,
    quality: "Timed score",
    importNotes:
      "First supported staff only. Check string assignments, repeat boundaries and ornaments. Picking direction, brushes, bends, slides and legato playback are approximate.",
  };
  timeline(song);
  return song;
}
export function analyzeTempo(data: AudioBuffer) {
  const sr = data.sampleRate,
    x = data.getChannelData(0),
    step = Math.round(sr * 0.01),
    flux: number[] = [];
  let last = 0;
  for (let i = 0; i < Math.min(sr * 90, x.length) - step; i += step) {
    let en = 0;
    for (let j = i; j < i + step; j += 3) en += x[j] * x[j];
    en = Math.sqrt(en / step);
    flux.push(Math.max(0, en - last));
    last = en;
  }
  let top = 0,
    period = 0;
  for (let k = 31; k <= 110; k++) {
    let sum = 0;
    for (let j = k; j < flux.length; j++) sum += flux[j] * flux[j - k];
    if (sum > top) {
      top = sum;
      period = k;
    }
  }
  if (!period) throw Error("No clear pulse. Enter the tempo manually.");
  return {
    speed: Math.round(6000 / period),
    offset: Math.max(
      0,
      flux.findIndex((f) => f > Math.max(...flux) * 0.16) / 100,
    ),
  };
}
export function draft(data: AudioBuffer, melody: boolean) {
  const { speed, offset } = analyzeTempo(data),
    unit = melody ? 1 : 4,
    x = data.getChannelData(0),
    out = [];
  for (
    let t = offset;
    t < Math.min(90, data.duration);
    t += (60 / speed) * unit
  ) {
    const start = Math.floor((t + 0.06) * data.sampleRate);
    if (out.length % 9 === 0)
      out.push("[Part " + (1 + Math.floor(out.length / 9)) + "]\n");
    out.push(
      Songs.estimate(
        x.subarray(start, start + 8192),
        data.sampleRate,
        melody ? "melody" : "chord",
      ),
    );
  }
  return { text: out.join(" ").replace(/ \[/g, "\n["), speed, offset, unit };
}
export function review(
  data: AudioBuffer,
  events: Event[],
  bpm: number,
  delay: number | null,
) {
  const sr = data.sampleRate,
    x = data.getChannelData(0),
    hop = Math.round(sr * 0.01),
    peaks: number[] = [];
  for (let i = 0; i < x.length - hop; i += hop) {
    let a = 0;
    for (let j = i; j < i + hop; j += 4) a += x[j] ** 2;
    peaks.push(Math.sqrt((a * 4) / hop));
  }
  const level = Math.max(
    0.006,
    peaks.reduce((a, b) => Math.max(a, b), 0) * 0.09,
  );
  const first = delay ?? peaks.findIndex((p) => p >= level) * 0.01;
  return events.map((e, i) => {
    const expected =
        first +
        ((e as any).atSec != null
          ? (e as any).atSec - (delay == null ? (events[0] as any).atSec : 0)
          : (((e.tick - events[0].tick) / 960) * 60) / bpm),
      span = (e as any).spanSec ?? (e.beats * 60) / bpm;
    let attack = -1,
      best = 0;
    for (
      let j = Math.max(
        0,
        Math.round((expected - Math.min(0.22, span * 0.4)) * 100),
      );
      j <
      Math.min(peaks.length, (expected + Math.min(0.28, span * 0.45)) * 100);
      j++
    ) {
      const diff = peaks[j] - (peaks[j - 2] || 0);
      if (peaks[j] >= level && diff > best && diff > peaks[j] * 0.32) {
        best = diff;
        attack = j;
      }
    }
    const when = attack < 0 ? expected : attack * 0.01,
      start = Math.max(0, Math.round((when + 0.045) * sr));
    const y = x.subarray(
      start,
      start + Math.min(8192, Math.round(span * sr * 0.75)),
    );
    let ok = PitchLab.judge(y, sr, e).ok;
    if (e.notes.length > 1 && !ok && Songs.estimate(y, sr, "chord") === "-")
      ok = undefined;
    return {
      name: e.name,
      index: (e as any).index ?? i,
      ok: attack < 0 || y.some((v) => Math.abs(v) > 0.985) ? undefined : ok,
      ms: attack < 0 ? null : Math.round((when - expected) * 1000),
      at: when,
    };
  });
}
export function fromLesson(v: any): Song {
  const c = v.chart;
  if (!Music.validChart(c))
    throw Error("This lesson has an unsupported rhythm.");
  return {
    name: v.name || c.name || "My exercise",
    by: "Strum Lab · " + (c.level || "Practice"),
    text: c.bars.map((b: any) => b.chord).join(" "),
    speed: v.speed || c.bpm || 70,
    unit: 4,
    capo: v.capo || 0,
    link: v.url || "",
    tip: v.note || c.tip || "",
    patterns: c.bars.map((b: any) =>
      b.pattern
        .map((k: string) => ({ down: "d", up: "u", air: "-", chuck: "x" })[k])
        .join(""),
    ),
  };
}
export function getLegacy(d: any) {
  const list = (d["strum-lab.practice.v2"]?.list || []).slice();
  if (d["strum-lab-studio.1"]?.custom)
    list.push({ chart: d["strum-lab-studio.1"].custom });
  return [
    ...(d["strum.playalong.1"]?.songs || []),
    ...list.filter((x: any) => Music.validChart(x.chart)).map(fromLesson),
  ];
}

// Tab with a capo often prints the chord you hear, not the shape you hold. Returns
// a function that turns such names into the shape, or leaves names alone.
const roots = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const pitchOf = (name: string) => {
  const m = /^([A-G])([#♯b♭]?)/.exec(name);
  if (!m) return null;
  const step = /[#♯]/.test(m[2]) ? 1 : m[2] ? -1 : 0;
  return (
    ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]]! + step + 12) % 12
  );
};
export function shapeNames(song: Song, events: Event[]) {
  const capo = song.capo || 0,
    same = (name: string) => name;
  if (!capo) return same;
  let heard = 0,
    held = 0;
  for (const e of events) {
    const root = e.chord && e.notes.length > 2 ? pitchOf(e.chord) : null;
    if (root === null) continue;
    const has = (shift: number) => {
      const tones = new Set(
        e.notes.map((n) => (((n.m - shift) % 12) + 12) % 12),
      );
      return (tones.has(root) ? 2 : 0) + (tones.has((root + 7) % 12) ? 1 : 0);
    };
    heard += has(0);
    held += has(capo);
  }
  if (heard <= held) return same;
  const lower = (part: string) =>
    part.replace(
      /^[A-G][#♯b♭]?/,
      (root) => roots[(pitchOf(root)! - capo + 12) % 12],
    );
  return (name: string) => name.split("/").map(lower).join("/");
}
