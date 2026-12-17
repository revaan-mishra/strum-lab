"use strict";

const Music = (() => {
  const strings = ["E", "A", "D", "G", "B", "e"];
  const tunedMidi = [40, 45, 50, 55, 59, 64];
  const namedPitches = [
    "C",
    "C♯",
    "D",
    "E♭",
    "E",
    "F",
    "F♯",
    "G",
    "A♭",
    "A",
    "B♭",
    "B",
  ];
  const chord = (name, frets, fingers, suffix = "") => ({
    name,
    frets: Array.from(frets, (fret) => (fret === "x" ? null : Number(fret))),
    fingers: Array.from(fingers, Number),
    suffix,
  });
  const chords = {
    C: chord("C major", "x32010", "032010"),
    Am: chord("A minor", "x02210", "002310", "m"),
    Em: chord("E minor", "022000", "012000", "m"),
    G: chord("G major", "320003", "210003"),
    G6: chord("G major sixth", "320000", "210000", "6"),
    D: chord("D major", "xx0232", "000132"),
    Dm: chord("D minor", "xx0231", "000231", "m"),
    A: chord("A major", "x02220", "001230"),
    E: chord("E major", "022100", "023100"),
    F: chord("F major", "133211", "134211"),
  };
  const chordIds = Object.keys(chords);
  const levels = ["Beginner", "Intermediate", "Advanced", "Pro"];
  const actions = { d: "down", u: "up", "-": "air", x: "chuck" };
  const marks = { down: "D", up: "U", air: "·", chuck: "×" };
  const names = {
    down: "Downstroke",
    up: "Upstroke",
    air: "Air stroke",
    chuck: "Muted chuck",
  };

  function preset(id, level, name, bpm, chordIds, pattern, tip) {
    return {
      id,
      level,
      name,
      bpm,
      division: pattern.length / 4,
      tip,
      bars: chordIds.map((chord) => ({
        chord,
        pattern: [...pattern].map((symbol) => actions[symbol]),
      })),
    };
  }

  const presets = [
    preset(
      "steady-down",
      "Beginner",
      "Steady downstrokes",
      58,
      ["C"],
      "d-d-d-d-",
      "Sound the four beats and return through the air.",
    ),
    preset(
      "even-eighths",
      "Beginner",
      "Even eighths",
      56,
      ["Em"],
      "dudududu",
      "Keep the upstrokes evenly spaced between the downstrokes.",
    ),
    preset(
      "chord-switch",
      "Beginner",
      "First chord change",
      62,
      ["Em", "G"],
      "d-d-d---",
      "Use beat 4 to prepare the next chord shape.",
    ),
    preset(
      "first-strum",
      "Intermediate",
      "The missing downstroke",
      60,
      ["C"],
      "d-du-udu",
      "Float down on 3, then hit the strings on the & after 3.",
    ),
    preset(
      "offbeats",
      "Intermediate",
      "Offbeat upstrokes",
      65,
      ["Am", "C"],
      "-u-u-u-u",
      "Feel the click on the numbers and sound only the upstrokes.",
    ),
    preset(
      "backbeat-chuck",
      "Intermediate",
      "Backbeat chuck",
      70,
      ["Em", "G"],
      "d-xu-uxu",
      "Use a relaxed muted sweep on beats 2 and 4.",
    ),
    preset(
      "turnaround",
      "Intermediate",
      "Four-chord turnaround",
      66,
      ["C", "Am", "Em", "G6"],
      "d-du-udu",
      "Carry the same picking motion through all four chord shapes.",
    ),
    preset(
      "upbeat-pickup",
      "Advanced",
      "Syncopated pickups",
      80,
      ["D", "A", "Em", "G"],
      "d--ud--u",
      "Place the upstroke pickups just before the next downbeat.",
    ),
    preset(
      "sixteenth-control",
      "Advanced",
      "Sixteenth-note control",
      60,
      ["Am", "G6"],
      "d--udu-ud--udu-u",
      "Count 1 e & a. Here the numbers and & go down, and e and a go up.",
    ),
    preset(
      "funk-pocket",
      "Pro",
      "Sixteenth-note funk",
      82,
      ["Am", "Dm"],
      "d-xu-udxd-xu-udx",
      "Keep the hand moving through clean hits, chucks, and air strokes.",
    ),
    preset(
      "chord-relay",
      "Pro",
      "Syncopated chord relay",
      92,
      ["C", "Am", "Em", "G6"],
      "d--uxud-dud--u-u",
      "Change shapes on each new bar while keeping the sixteenth-note pulse.",
    ),
  ];
  const opening = presets.find((chart) => chart.id === "first-strum");
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const direction = (slot) => (slot % 2 ? "up" : "down");
  const noteName = (midi) =>
    namedPitches[midi % 12] + (Math.floor(midi / 12) - 1);
  const frequency = (midi) => 440 * 2 ** ((midi - 69) / 12);
  const countLabel = (index, division) =>
    index % division === 0
      ? String(1 + Math.floor(index / division))
      : division === 2
        ? "&"
        : ["", "e", "&", "a"][index % division];
  const describeCount = (index, division) => {
    const beat = 1 + Math.floor(index / division);
    return index % division === 0
      ? "Beat " + beat
      : "The " + countLabel(index, division) + " after " + beat;
  };

  function voicing(id, capo = 0) {
    return chords[id].frets.map((fret, string) => ({
      string,
      fret,
      finger: chords[id].fingers[string],
      midi: fret === null ? null : tunedMidi[string] + fret + capo,
    }));
  }

  function soundingShape(id, capo) {
    if (!capo) return id;
    const root = voicing(id, capo).find((note) => note.midi !== null);
    return namedPitches[root.midi % 12] + chords[id].suffix;
  }

  function strokeNotes(id, capo, dir, trebleOnly) {
    const notes = voicing(id, capo).filter((note) => note.midi !== null);
    if (dir === "down") return notes;
    return (trebleOnly ? notes.slice(-4) : notes).reverse();
  }

  function range(chart, how, selectedBar) {
    const begin = how === "34" ? 2 * chart.division : 0;
    const end = how === "12" ? 2 * chart.division : 4 * chart.division;
    const barIds =
      how === "all" ? chart.bars.map((_, index) => index) : [selectedBar];
    return barIds.flatMap((barIndex) => {
      const bar = chart.bars[barIndex];
      return bar.pattern.slice(begin, end).map((action, offset) => ({
        action,
        chord: bar.chord,
        bar: barIndex,
        slot: begin + offset,
        dir: direction(begin + offset),
      }));
    });
  }

  function compareStroke(target, action, chord) {
    if (target.action !== action) return "stroke";
    if ((action === "down" || action === "up") && target.chord !== chord)
      return "chord";
    return "match";
  }

  function nextAction(action, slot) {
    if (action === "air") return "chuck";
    if (action === "chuck") return direction(slot);
    return "air";
  }

  function respace(pattern, oldDivision, newDivision) {
    return Array.from({ length: newDivision * 4 }, (_, index) => {
      const former = (index * oldDivision) / newDivision;
      if (!Number.isInteger(former)) return "air";
      const action = pattern[former];
      return action === "up" || action === "down" ? direction(index) : action;
    });
  }

  function validChart(chart) {
    return (
      chart &&
      [2, 4].includes(chart.division) &&
      Array.isArray(chart.bars) &&
      chart.bars.length > 0 &&
      chart.bars.length <= 8 &&
      chart.bars.every(
        (bar) =>
          bar &&
          Object.hasOwn(chords, bar.chord) &&
          Array.isArray(bar.pattern) &&
          bar.pattern.length === chart.division * 4 &&
          bar.pattern.every(
            (action, index) =>
              action === "air" ||
              action === "chuck" ||
              action === direction(index),
          ),
      )
    );
  }

  return {
    strings,
    tunedMidi,
    chords,
    chordIds,
    levels,
    marks,
    names,
    presets,
    opening,
    clamp,
    direction,
    countLabel,
    describeCount,
    noteName,
    frequency,
    voicing,
    soundingShape,
    strokeNotes,
    range,
    compareStroke,
    nextAction,
    respace,
    validChart,
  };
})();

class StudioAudio {
  constructor() {
    this.context = null;
    this.voices = new Map();
    this.timbre = "Steel";
    this.sampleVoices = new Map();
    this.sampleLoads = new Map();
    this.custom = new Map();
    this.recorded = new Map();
    this.packFiles = new Map();
    this.packVoices = new Map();
    this.usePack = false;
    this.sound = "synth";
    this.config = { capo: 0, treble: false, clickVolume: 65, guitarVolume: 82 };
  }

  async ready() {
    if (!this.context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) throw new Error("This browser does not have Web Audio.");
      this.context = new Audio();
      const limiter = this.context.createDynamicsCompressor();
      limiter.threshold.value = -17;
      limiter.ratio.value = 4;
      limiter.connect(this.context.destination);
      this.clickBus = this.context.createGain();
      this.guitarBus = this.context.createGain();
      this.clickBus.connect(limiter);
      this.guitarBus.connect(limiter);
      this.mix(this.config);
    }
    if (this.context.state !== "running") await this.context.resume();
  }

  now() {
    return this.context?.currentTime ?? 0;
  }

  audibleAt(stamp = performance.now()) {
    const when = this.context?.getOutputTimestamp?.();
    if (when?.performanceTime > 0)
      return when.contextTime + (stamp - when.performanceTime) / 1000;
    return (
      this.now() -
      (this.context?.baseLatency ?? 0) +
      (stamp - performance.now()) / 1000
    );
  }

  mix(update) {
    Object.assign(this.config, update);
    if (!this.context) return;
    this.clickBus.gain.setTargetAtTime(
      (this.config.clickVolume / 100) ** 1.35,
      this.now(),
      0.022,
    );
    this.guitarBus.gain.setTargetAtTime(
      (this.config.guitarVolume / 100) ** 1.35,
      this.now(),
      0.022,
    );
  }

  async prepareNotes(midiArray) {
    await this.ready();
    const timbre = this.timbre;
    if (
      timbre === "Synth" ||
      typeof GuitarSamples === "undefined" ||
      !GuitarSamples[timbre]
    )
      return;
    await Promise.all(
      Array.from(new Set(midiArray)).map(async (midi) => {
        const key = timbre + ":" + midi;
        const encoded = GuitarSamples[timbre][midi];
        if (!encoded || this.sampleVoices.has(key)) return;
        if (!this.sampleLoads.has(key)) {
          const load = (async () => {
            try {
              const bytes = Uint8Array.from(atob(encoded), (char) =>
                char.charCodeAt(0),
              );
              const full = await this.context.decodeAudioData(bytes.buffer);
              let peak = 0;
              for (
                let channel = 0;
                channel < full.numberOfChannels;
                channel++
              ) {
                for (const value of full.getChannelData(channel))
                  peak = Math.max(peak, Math.abs(value));
              }
              if (peak < 0.001) return;
              const firstChannel = full.getChannelData(0);
              let first = 0;
              while (
                first < firstChannel.length &&
                Math.abs(firstChannel[first]) < peak * 0.015
              )
                first++;
              first = Math.max(0, first - Math.floor(full.sampleRate * 0.003));
              const length = Math.min(
                full.length - first,
                Math.floor(full.sampleRate * 1.6),
              );
              if (length <= 0) return;
              const trimmed = this.context.createBuffer(
                full.numberOfChannels,
                length,
                full.sampleRate,
              );
              const scale = Math.min(4, 0.7 / peak);
              for (
                let channel = 0;
                channel < full.numberOfChannels;
                channel++
              ) {
                const input = full.getChannelData(channel),
                  output = trimmed.getChannelData(channel);
                for (let i = 0; i < length; i++) {
                  output[i] =
                    input[first + i] *
                    scale *
                    Math.min(
                      1,
                      i / (full.sampleRate * 0.002),
                      (length - i) / (full.sampleRate * 0.025),
                    );
                }
              }
              this.sampleVoices.set(key, trimmed);
            } catch {
              /* A missing or undecodable sample falls back to the synth. */
            }
          })();
          this.sampleLoads.set(key, load);
          load.finally(() => this.sampleLoads.delete(key));
        }
        await this.sampleLoads.get(key);
      }),
    );
  }

  pluck(midi) {
    const sampled = this.sampleVoices.get(this.timbre + ":" + midi);
    if (sampled) return sampled;
    if (this.voices.has(midi)) return this.voices.get(midi);
    const rate = this.context.sampleRate;
    const frequency = Music.frequency(midi);
    const waveform = this.context.createBuffer(1, Math.floor(rate * 1.6), rate);
    const pcm = waveform.getChannelData(0);
    // Use the equal-tempered fundamental directly. Upper harmonics shape the attack and decay.
    for (
      let harmonic = 1;
      harmonic <= 14 && harmonic * frequency < rate / 2;
      harmonic++
    ) {
      const angular = (harmonic * frequency * 2 * Math.PI) / rate;
      const sinStep = Math.sin(angular);
      const cosStep = Math.cos(angular);
      const damp = Math.exp(-(2.25 + (harmonic - 1) * 1.55) / rate);
      let amplitude =
        harmonic === 1
          ? 0.54
          : (Math.sin(harmonic * 0.77) * 0.32) / harmonic ** 0.63;
      let sine = 0;
      let cosine = 1;
      for (let i = 0; i < pcm.length; i++) {
        pcm[i] += sine * amplitude;
        const previousSine = sine;
        sine = sine * cosStep + cosine * sinStep;
        cosine = cosine * cosStep - previousSine * sinStep;
        amplitude *= damp;
      }
    }
    for (let i = 0; i < pcm.length; i++) {
      const t = i / rate;
      pcm[i] =
        (pcm[i] + (Math.random() * 2 - 1) * 0.055 * Math.exp(-260 * t)) *
        Math.min(1, t * 580);
    }
    this.voices.set(midi, waveform);
    return waveform;
  }

  warm(chords) {
    for (const chord of new Set(chords)) {
      for (const note of Music.voicing(chord, this.config.capo)) {
        if (note.midi !== null) this.pluck(note.midi);
      }
    }
  }

  mutedSound() {
    if (this.chuckBuffer) return this.chuckBuffer;
    const rate = this.context.sampleRate;
    const buffer = this.context.createBuffer(1, Math.floor(rate * 0.14), rate);
    const pcm = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < pcm.length; i++) {
      const next = Math.random() * 2 - 1;
      const t = i / rate;
      pcm[i] =
        ((next - last * 0.65) * 0.28 + Math.sin(t * 2 * Math.PI * 148) * 0.17) *
        Math.exp(-38 * t);
      last = next;
    }
    this.chuckBuffer = buffer;
    return buffer;
  }

  addSource(source, when, nodes) {
    if (!nodes) return;
    nodes.set(source, when);
    source.addEventListener("ended", () => nodes.delete(source), {
      once: true,
    });
  }

  playBuffer(buffer, when, amplitude, offset, duration, nodes) {
    const length = Math.min(duration, buffer.duration - offset);
    if (length <= 0) return;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer;
    gain.gain.value = amplitude;
    gain.gain.setValueAtTime(amplitude, when + Math.max(0, length - 0.035));
    gain.gain.linearRampToValueAtTime(0, when + length);
    source.connect(gain).connect(this.guitarBus);
    this.addSource(source, when, nodes);
    source.start(when, offset, length);
  }

  selectionKey(chord, direction, capo = this.config.capo) {
    return [chord, capo, direction].join(":");
  }

  stroke(action, chord, direction, time, step, nodes, exactShape = false) {
    const sweep = Math.min(0.108, step * 0.57);
    if (action === "air")
      return { time, sweep, kind: action, direction, strings: [], offsets: [] };
    if (action === "chuck") {
      this.playBuffer(this.mutedSound(), time, 0.57, 0, 0.13, nodes);
      return {
        time,
        sweep: sweep * 0.82,
        kind: action,
        direction,
        strings: [0, 1, 2, 3, 4, 5],
        offsets: [],
      };
    }
    const notes = Music.strokeNotes(
      chord,
      this.config.capo,
      direction,
      this.config.treble,
    );
    const offsets = notes.map(
      (_, i) => (i / Math.max(notes.length - 1, 1)) * sweep,
    );
    const user = exactShape
      ? null
      : this.custom.get(this.selectionKey(chord, direction));
    const pack =
      this.usePack && !exactShape
        ? this.packVoices.get(this.packKey(chord, this.config.capo, direction))
        : null;
    if (pack && !user) {
      this.playBuffer(
        pack.buffer,
        time,
        0.78,
        0,
        Math.min(1.5, step * 3),
        nodes,
      );
      return { time, sweep, kind: action, direction, strings: [], offsets: [] };
    }
    if (user) {
      this.playBuffer(
        user.buffer,
        time,
        0.88,
        user.offset,
        Math.min(1.3, step * 3),
        nodes,
      );
    } else {
      notes.forEach((note, i) => {
        const sample =
          this.sound === "recorded"
            ? this.recorded.get(note.string + ":" + note.midi)
            : null;
        this.playBuffer(
          sample?.buffer ?? this.pluck(note.midi),
          time + offsets[i],
          (sample ? 0.43 : 0.32) * (direction === "up" ? 0.79 : 1) * 0.91 ** i,
          sample?.offset ?? 0,
          Math.min(1.17, step * 3),
          nodes,
        );
      });
    }
    return {
      time,
      sweep,
      kind: action,
      direction,
      strings: notes.map((note) => note.string),
      offsets,
    };
  }

  note(chord, string, time, nodes) {
    const note = Music.voicing(chord, this.config.capo)[string];
    if (!note || note.midi === null) return;
    const sample =
      this.sound === "recorded"
        ? this.recorded.get(note.string + ":" + note.midi)
        : null;
    this.playBuffer(
      sample?.buffer ?? this.pluck(note.midi),
      time,
      sample ? 0.49 : 0.54,
      sample?.offset ?? 0,
      1.2,
      nodes,
    );
  }

  click(time, accent, nodes) {
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = accent ? 1420 : 980;
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.exponentialRampToValueAtTime(accent ? 0.24 : 0.18, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.036);
    oscillator.connect(gain).connect(this.clickBus);
    this.addSource(oscillator, time, nodes);
    oscillator.start(time);
    oscillator.stop(time + 0.04);
  }

  attack(buffer) {
    const pcm = buffer.getChannelData(0);
    const scan = Math.min(pcm.length, buffer.sampleRate * 6);
    let peak = 0;
    for (let i = 0; i < scan; i++) peak = Math.max(peak, Math.abs(pcm[i]));
    if (peak < 0.003)
      throw new Error("No clear attack found. Try a clean, closer recording.");
    const threshold = Math.max(0.002, peak * 0.075);
    let frame = 0;
    while (frame < scan && Math.abs(pcm[frame]) < threshold) frame++;
    return Math.max(0, frame / buffer.sampleRate - 0.001);
  }

  async importChord(file, chord, direction, trim) {
    if (file.size > 14 * 1024 * 1024)
      throw new Error("Choose a clip under 14 MB.");
    const key = this.selectionKey(chord, direction);
    await this.ready();
    const buffer = await this.context.decodeAudioData(await file.arrayBuffer());
    this.custom.set(key, { buffer, offset: trim ? this.attack(buffer) : 0 });
  }

  packKey(chord, capo, direction) {
    const def = Music.chords[chord];
    if (def.suffix !== "" && def.suffix !== "m") return "";
    const root =
      Music.voicing(chord, capo).find((note) => note.midi !== null).midi % 12;
    return def.suffix + ":" + root + ":" + direction;
  }

  async importPack(fileList) {
    const files = new Map(
      Array.from(fileList, (file) => [file.name.toLowerCase(), file]),
    );
    const sfz = files.get("epiphonesteelchords.sfz");
    if (!sfz || sfz.size > 64000)
      throw new Error(
        "Choose the OderionsGuitarSteelChords folder containing EpiphoneSteelChords.sfz.",
      );
    const code = (await sfz.text()).replace(/\/\/[^\r\n]*/g, "");
    const regions = new Map();
    for (const section of code.split(/<region>/i).slice(1)) {
      const fields = Object.fromEntries(
        Array.from(
          section.matchAll(
            /(sample|pitch_keycenter|lovel|hivel|tune)\s*=\s*([^\s<>]+)/gi,
          ),
          ([, key, value]) => [key.toLowerCase(), value],
        ),
      );
      const midi = Number(fields.pitch_keycenter);
      const file = files.get((fields.sample || "").toLowerCase());
      const layer =
        fields.lovel === "100" && fields.hivel === "127"
          ? "down"
          : fields.lovel === "0" && fields.hivel === "99"
            ? "up"
            : null;
      if (
        !file ||
        !layer ||
        midi < 36 ||
        midi > 59 ||
        !Number.isInteger(midi) ||
        !/\.wav$/i.test(file.name) ||
        file.size > 8 * 1024 * 1024 ||
        Number(fields.tune || 0) !== 0
      )
        continue;
      regions.set(
        (midi >= 48 ? "m" : "") + ":" + (midi % 12) + ":" + layer,
        file,
      );
    }
    if (regions.size < 12)
      throw new Error("This folder is missing the expected chord recordings.");
    this.packFiles = regions;
    this.packVoices.clear();
    this.usePack = true;
    return regions.size;
  }

  async warmPack(chords, capo) {
    if (!this.usePack) return 0;
    const bank = this.packFiles;
    const keys = new Set(
      chords.flatMap((chord) =>
        ["down", "up"].map((direction) => this.packKey(chord, capo, direction)),
      ),
    );
    const toLoad = Array.from(keys).filter(
      (key) => bank.has(key) && !this.packVoices.has(key),
    );
    for (let index = 0; index < toLoad.length; index += 4) {
      await Promise.allSettled(
        toLoad.slice(index, index + 4).map(async (key) => {
          const full = await this.context.decodeAudioData(
            await bank.get(key).arrayBuffer(),
          );
          const peakOffset = this.attack(full);
          const first = Math.floor(peakOffset * full.sampleRate);
          const length = Math.min(
            full.length - first,
            Math.floor(full.sampleRate * 1.53),
          );
          if (length <= 0 || bank !== this.packFiles) return;
          const buffer = this.context.createBuffer(
            full.numberOfChannels,
            length,
            full.sampleRate,
          );
          for (let channel = 0; channel < full.numberOfChannels; channel++) {
            buffer.copyToChannel(
              full.getChannelData(channel).subarray(first, first + length),
              channel,
            );
          }
          this.packVoices.set(key, { buffer });
        }),
      );
      if (bank !== this.packFiles) return 0;
    }
    return Array.from(keys).filter((key) => this.packVoices.has(key)).length;
  }

  async recordedCatalog() {
    if (this.catalog) return this.catalog;
    const root =
      "https://raw.githubusercontent.com/facebookincubator/Meta-open-sound/main/systems/instruments/meta-steel-guitar/";
    const response = await fetch(root + "manifest.json", {
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("Could not reach the sample catalog.");
    const manifest = await response.json();
    if (!Array.isArray(manifest.samples) || manifest.license !== "CC0-1.0")
      throw new Error("Sample catalog or license unavailable.");
    const stringIds = ["LowE", "A", "D", "G", "B", "HighE"];
    const stems = {};
    for (const sample of manifest.samples) {
      const parsed =
        /^INSGuitarSteel_String(LowE|A|D|G|B|HighE)_Vel0([123])_([A-G]s?)(\d)_\d+\.wav$/i.exec(
          sample.file,
        );
      if (!parsed) continue;
      const [, string, layer, pitch, octave] = parsed;
      const index = stringIds.findIndex(
        (id) => id.toLowerCase() === string.toLowerCase(),
      );
      const chroma = {
        C: 0,
        Cs: 1,
        D: 2,
        Ds: 3,
        E: 4,
        F: 5,
        Fs: 6,
        G: 7,
        Gs: 8,
        A: 9,
        As: 10,
        B: 11,
      }[pitch];
      const key = index + ":" + ((Number(octave) + 1) * 12 + chroma);
      const priority = { 2: 3, 1: 2, 3: 1 }[layer];
      if (!stems[key] || priority > stems[key].priority) {
        stems[key] = {
          priority,
          url: root + "ogg/" + sample.file.replace(/\.wav$/i, ".ogg"),
        };
      }
    }
    if (!Object.keys(stems).length)
      throw new Error("No matching note samples in the catalog.");
    this.catalog = stems;
    return stems;
  }

  async loadRecorded(chords, capo) {
    await this.ready();
    const catalog = await this.recordedCatalog();
    const wanted = new Set(
      chords.flatMap((chord) =>
        Music.voicing(chord, capo)
          .filter((note) => note.midi !== null)
          .map((note) => note.string + ":" + note.midi),
      ),
    );
    const missing = Array.from(wanted).filter(
      (key) => !this.recorded.has(key) && catalog[key],
    );
    for (let cursor = 0; cursor < missing.length; cursor += 6) {
      await Promise.allSettled(
        missing.slice(cursor, cursor + 6).map(async (key) => {
          const response = await fetch(catalog[key].url, {
            signal: AbortSignal.timeout(10000),
          });
          if (!response.ok) return;
          const buffer = await this.context.decodeAudioData(
            await response.arrayBuffer(),
          );
          this.recorded.set(key, { buffer, offset: this.attack(buffer) });
        }),
      );
    }
    const loaded = Array.from(wanted).filter((key) =>
      this.recorded.has(key),
    ).length;
    if (!loaded)
      throw new Error(
        "These recordings could not be loaded. Synth guitar is ready.",
      );
    this.sound = "recorded";
    return { loaded, wanted: wanted.size };
  }

  stop(nodes) {
    for (const source of nodes.keys()) {
      try {
        source.stop();
      } catch {
        /* An already-ended voice needs no further work. */
      }
    }
    nodes.clear();
  }
}
