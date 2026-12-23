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
  // Frets and finger numbers in low-E to high-E order. A repeated number is a barre.
  const positions = {
    C: ["x32010", "032010"],
    G: ["320003", "210003"],
    Em: ["022000", "012000"],
    Am: ["x02210", "002310"],
    F: ["133211", "134211"],
    D: ["xx0232", "000132"],
    Dm: ["xx0231", "000231"],
    A: ["x02220", "001230"],
    E: ["022100", "023100"],
    B: ["x24442", "012341"],
    Bm: ["x24432", "013421"],
    G6: ["320000", "210000"],
    C7: ["x32310", "032410"],
    G7: ["320001", "320001"],
    A7: ["x02020", "001020"],
    B7: ["x21202", "021304"],
    E7: ["020100", "020100"],
    D7: ["xx0212", "000213"],
    Am7: ["x02010", "002010"],
    Dm7: ["xx0211", "000211"],
    Em7: ["020030", "010030"],
    Cmaj7: ["x32000", "032000"],
    Fmaj7: ["xx3210", "003210"],
    Gmaj7: ["320002", "320001"],
    Dmaj7: ["xx0222", "000123"],
    Amaj7: ["x02120", "002130"],
    Asus2: ["x02200", "002300"],
    Asus4: ["x02230", "001240"],
    Dsus2: ["xx0230", "000130"],
    Dsus4: ["xx0233", "000134"],
    Cadd9: ["x32033", "032034"],
    Gm: ["355333", "134111"],
    Cm: ["x35543", "013421"],
    Fm: ["133111", "134111"],
    "F#": ["244322", "134211"],
    "F#m": ["244222", "134111"],
    "C#m": ["x46654", "013421"],
    Bb: ["x13331", "012341"],
    Eb: ["x65343", "043121"],
    Ab: ["466544", "134211"],
    "G/F#": ["2x0003", "200003"],
    "F#m7": ["242222", "131111"],
    Bm7: ["x24232", "013121"],
    B7sus4: ["x24252", "013141"],
    "C/B": ["x22010", "032010"],
    "D/A": ["x00232", "000132"],
    "C/E": ["032010", "032010"],
    Dadd9: ["xx0230", "000130"],
    "A/C#": ["x42220", "041230"],
    "Am/E": ["002210", "002310"],
    "Em/B": ["x22000", "032000"],
    "E/G#": ["4x2100", "403100"],
    "F/C": ["x33211", "034211"],
    "F/A": ["x03211", "003211"],
    "G/B": ["x20033", "020034"],
    "D/F#": ["2x0232", "200143"],
    "C/G": ["332010", "432010"],
    "Am/G": ["302210", "402310"],
  };
  const shapes = Object.fromEntries(
    Object.entries(positions).map(([name, [frets]]) => [name, frets]),
  );
  const chords = Object.fromEntries(
    Object.entries(positions).map(([name, [frets, fingers]]) => [
      name,
      chord(
        name,
        frets,
        fingers,
        name.replace(/^[A-G][#b]?/, "").split("/")[0],
      ),
    ]),
  );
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
    shapes,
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
    this.config = { capo: 0, treble: false, clickVolume: 65, guitarVolume: 82 };
  }

  // On an iPhone, web sound obeys the silent switch unless the page says it is music.
  session(microphone = false) {
    try {
      if (navigator.audioSession)
        navigator.audioSession.type = microphone
          ? "play-and-record"
          : "playback";
    } catch {}
  }

  async ready() {
    if (!this.context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) throw new Error("This browser does not have Web Audio.");
      this.session();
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
        if (this.sampleVoices.has(key)) return;
        if (!encoded) return this.stretchSample(timbre, midi);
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
                Math.floor(full.sampleRate * 6),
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

  // Lowered tunings go below the recorded notes. Slow the nearest real string
  // down instead of switching to the synth in the middle of a phrase.
  async stretchSample(timbre, midi) {
    const recorded = Object.keys(GuitarSamples[timbre]).map(Number);
    const near = Math.max(
      Math.min(...recorded),
      Math.min(Math.max(...recorded), midi),
    );
    if (near === midi || Math.abs(near - midi) > 12) return;
    await this.prepareNotes([near]);
    const from = this.sampleVoices.get(timbre + ":" + near);
    if (!from) return;
    const rate = 2 ** ((midi - near) / 12),
      length = Math.floor((from.length - 1) / rate);
    const out = this.context.createBuffer(
      from.numberOfChannels,
      length,
      from.sampleRate,
    );
    for (let channel = 0; channel < from.numberOfChannels; channel++) {
      const input = from.getChannelData(channel),
        output = out.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        const at = i * rate,
          k = Math.floor(at);
        output[i] = input[k] + (input[k + 1] - input[k]) * (at - k);
      }
    }
    this.sampleVoices.set(timbre + ":" + midi, out);
  }

  pluck(midi) {
    const sampled = this.sampleVoices.get(this.timbre + ":" + midi);
    if (sampled) return sampled;
    if (this.voices.has(midi)) return this.voices.get(midi);
    const rate = this.context.sampleRate;
    const frequency = Music.frequency(midi);
    const waveform = this.context.createBuffer(1, Math.floor(rate * 5), rate);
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

  playBuffer(
    buffer,
    when,
    amplitude,
    offset,
    duration,
    nodes,
    { attack = 0, release = 0.035, tone = 0 } = {},
  ) {
    const length = Math.min(duration, buffer.duration - offset);
    if (length <= 0) return;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer;
    gain.gain.value = amplitude;
    if (attack) {
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(
        amplitude,
        when + Math.min(attack, length / 2),
      );
    }
    gain.gain.setValueAtTime(
      amplitude,
      when + Math.max(length / 2, length - release),
    );
    gain.gain.linearRampToValueAtTime(0, when + length);
    if (tone) {
      const filter = this.context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = tone;
      filter.Q.value = 0.5;
      source.connect(filter).connect(gain).connect(this.guitarBus);
    } else source.connect(gain).connect(this.guitarBus);
    this.addSource(source, when, nodes);
    source.start(when, offset, length);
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
