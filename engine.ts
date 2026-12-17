export type Note = { s: number; f: number; m: number };
export type Event = {
  name: string;
  notes: Note[];
  beats: number;
  tick: number;
  duration: number;
  tech?: string;
};
export type Song = {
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
};
export const starter: Song = {
  name: "Golden Hour",
  by: "Strum Lab · Open chords",
  speed: 84,
  text: "[Verse]\nG D Em C\n[Chorus]\nG D Em C",
  unit: 4,
  meter: 4,
};
export const warm = {
  ...starter,
  name: "One fret at a time",
  by: "Strum Lab · Warm-up",
  unit: 1,
  text: "1:1 1:2 1:3 1:4 2:1 2:2 2:3 2:4 2:4 2:3 2:2 2:1 1:4 1:3 1:2 1:1",
};
export const catalog: Song[] = [
  starter,
  warm,
  ...Songs.built.map((b: any) => ({
    unit: 1,
    meter: b.unit === 3 ? 3 : 4,
    ...b,
  })),
];
export const ticks = 960;
export function timeline(song: Song) {
  let at = 0,
    section = "Start",
    events: Event[] = [],
    sections: any[] = [];
  if (
    typeof song.by !== "string" ||
    typeof song.name !== "string" ||
    typeof song.text !== "string" ||
    (song.meter != null &&
      (!Number.isInteger(song.meter) || song.meter < 1 || song.meter > 16)) ||
    (song.patterns &&
      (!Array.isArray(song.patterns) ||
        song.patterns.some(
          (p) => typeof p !== "string" || !/^([dux-]{8}|[dux-]{16})$/.test(p),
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
    (song.capo ?? 0) > 12
  )
    throw Error("Check the title, chart, tempo and capo.");
  for (const chunk of song.text.split(/^(\[[^\]\n]+\])\s*$/gm)) {
    if (
      /^\[[^\]\n]+\]$/.test(chunk) &&
      !Object.hasOwn(Songs.shapes, chunk.slice(1, -1))
    ) {
      section = chunk.slice(1, -1);
      continue;
    }
    if (!chunk.trim()) continue;
    let part: any[] = [];
    if (/^[eBGDAE]?\|/m.test(chunk) || chunk.includes("["))
      part = Songs.parse(chunk, song.unit);
    else
      for (let t of chunk
        .replace(/\{[^}]*\}/g, "")
        .split(/[\s|,]+/)
        .filter(Boolean)) {
        let [body, tech] = t.split("~"),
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
        });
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
        m: n.m + (song.capo || 0) - (song.tuning === "Drop D" && !n.s ? 2 : 0),
      }));
      events.push({ ...e, notes, tick: at, duration });
      at += duration;
    }
  }
  if (
    song.tuning === "Drop D" &&
    events.some(
      (e) => e.notes.some((n) => !n.s) && Object.hasOwn(Songs.shapes, e.name),
    )
  )
    throw Error(
      "Use string and fret positions for Drop D chords that include the low string.",
    );
  if (!events.length || events.length > 6000)
    throw Error("Use 1 to 6,000 playable events.");
  return { events, sections, total: at };
}
export const read = (k: string, d: any) => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? "null") ?? d;
  } catch {
    return d;
  }
};
export const write = (k: string, v: any) =>
  localStorage.setItem(k, JSON.stringify(v));
export function blobDB(key: string, value?: Blob | null): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("StrumLab2", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("media");
    r.onerror = () => reject(r.error);
    r.onsuccess = () => {
      const db = r.result,
        t = db.transaction(
          "media",
          value === undefined ? "readonly" : "readwrite",
        ),
        s = t.objectStore("media"),
        q =
          value === undefined
            ? s.get(key)
            : value
              ? s.put(value, key)
              : s.delete(key);
      t.oncomplete = () => {
        db.close();
        resolve(q.result as Blob);
      };
      t.onabort = () => reject(t.error);
    };
  });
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
  const lines = staff.bars.map((b: any, i: number) => {
    const beats = b.voices[0].beats.map((v: any) => {
      const used = new Set();
      const keys = v.notes.map((n: any) => {
        const midi = n.realValue || n.octave * 12 + n.tone;
        let s = n.string - 1,
          fret = n.fret;
        if (s < 0 || s > 5 || fret < 0) {
          s = Music.tunedMidi.findLastIndex(
            (x: number, j: number) =>
              !used.has(j) && x <= midi && midi - x <= 24,
          );
          fret = midi - Music.tunedMidi[s];
        }
        if (s < 0 || fret > 24 || used.has(s))
          throw Error("This score needs a different guitar arrangement.");
        used.add(s);
        return 6 - s + ":" + fret;
      });
      const first = v.notes[0];
      return (
        (keys.join("+") || "-") +
        "/" +
        Math.max(0.03125, v.playbackDuration / 960) +
        (first?.isHammerPullOrigin
          ? "~legato"
          : first?.slideOutType
            ? "~slide"
            : "")
      );
    });
    return (i % 8 === 0 ? "[Bar " + (i + 1) + "]\n" : "") + beats.join(" ");
  });
  return {
    text: lines.join("\n"),
    speed: score.tempo || 80,
    meter: score.masterBars[0].timeSignatureNumerator,
    unit: 1,
    capo: staff.capo || 0,
    by: score.artist || "Imported score",
    name: score.title || f.name,
  };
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
    const expected = first + (((e.tick - events[0].tick) / 960) * 60) / bpm,
      span = (e.beats * 60) / bpm;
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
      index: i,
      ok,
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
