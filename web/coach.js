"use strict";
const PitchLab = (() => {
  // Difference function with a normalized running mean, then a parabolic lag estimate.
  function pitch(x, sr, lowest = 65) {
    const skip = sr > 64000 ? 4 : sr > 30000 ? 2 : 1,
      rate = sr / skip;
    const max = Math.min(
      Math.floor(rate / lowest),
      Math.floor(x.length / skip / 2) - 1,
    );
    const n = Math.min(Math.floor(x.length / skip) - max, 1600);
    let power = 0;
    for (let j = 0; j < n; j++) power += x[j * skip] ** 2;
    if (n < 200 || power / n < 0.000012) return null;
    const terms = new Float64Array(max + 1);
    let sum = 0;
    for (let k = 1; k <= max; k++) {
      let d = 0;
      for (let j = 0; j < n; j++) {
        const delta = x[j * skip] - x[(j + k) * skip];
        d += delta * delta;
      }
      sum += d;
      terms[k] = (d * k) / (sum || 1);
    }
    for (let k = Math.max(3, Math.floor(rate / 1450)); k < max - 1; k++) {
      if (terms[k] > 0.16) continue;
      while (k < max - 1 && terms[k + 1] < terms[k]) k++;
      const a = terms[k - 1],
        b = terms[k],
        c = terms[k + 1];
      return (
        69 +
        12 *
          Math.log2(rate / (k + (0.5 * (a - c)) / (a - 2 * b + c || 1)) / 440)
      );
    }
    return null;
  }
  function chroma(x, sr) {
    const counts = new Float64Array(12),
      n = Math.min(x.length, 8192);
    let energy = 0;
    const windowed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      energy += x[i] * x[i];
      windowed[i] = x[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
    }
    if (n < 1000 || energy / n < 0.000012) return null;
    let max = 0;
    for (let m = 39; m <= 81; m++) {
      let a = 0,
        b = 0,
        c = 2 * Math.cos((2 * Math.PI * Music.frequency(m)) / sr);
      for (let j = 0; j < n; j++) {
        let v = windowed[j] + c * a - b;
        b = a;
        a = v;
      }
      let v = Math.sqrt(Math.max(0, a * a + b * b - c * a * b));
      counts[m % 12] = Math.max(counts[m % 12], v);
      max = Math.max(v, max);
    }
    if (!max) return null;
    return counts.map((v) => v / max);
  }
  const profileKey = (e) => "strum.voice." + e.notes.map((n) => n.m).join("-");
  function train(e, frames) {
    const pcs = [...new Set(e.notes.map((n) => n.m % 12))];
    const usable = frames.filter(
      (f) =>
        f &&
        pcs.every((i) => f[i] > 0.09) &&
        Math.max(...f.filter((v, i) => !pcs.includes(i))) < 0.8,
    );
    if (usable.length < 4) return false;
    const mean = Array.from(
      { length: 12 },
      (_, i) => usable.reduce((a, b) => a + b[i], 0) / usable.length,
    );
    localStorage.setItem(profileKey(e), JSON.stringify(mean));
    return true;
  }
  function judge(x, sr, ev) {
    if (!ev.notes.length)
      return { title: "Rest", hint: "Let the strings go quiet." };
    if (ev.notes.length === 1) {
      const midi = pitch(x, sr);
      if (midi == null)
        return { title: "Listening…", hint: "Pick one string cleanly." };
      const cents = Math.round((midi - ev.notes[0].m) * 100),
        label = Music.noteName(Math.round(midi));
      return {
        cents,
        ok: Math.abs(cents) <= 35,
        title:
          label +
          (Math.abs(cents) <= 35
            ? " · On pitch"
            : cents < 0
              ? " · Low"
              : " · High"),
        hint:
          "Target " +
          ev.name +
          " · " +
          Math.abs(cents) +
          " cents " +
          (cents < 0 ? "flat" : cents > 0 ? "sharp" : "off"),
      };
    }
    const spectrum = chroma(x, sr);
    if (!spectrum)
      return { title: "Listening…", hint: "Strum once and let it ring." };
    const pcs = [...new Set(ev.notes.map((n) => n.m % 12))];
    const heard = pcs.filter((i) => spectrum[i] > 0.17),
      alien = Math.max(
        0,
        ...Array.from(spectrum).filter((v, i) => !pcs.includes(i)),
      );
    let ok = heard.length === pcs.length && alien < 0.72;
    if (!ok && alien < 0.68 && pcs.every((i) => spectrum[i] > 0.075)) {
      try {
        const ref = JSON.parse(localStorage.getItem(profileKey(ev)));
        if (ref?.length === 12) {
          const dot = ref.reduce((v, x, i) => v + x * spectrum[i], 0);
          ok = dot / (Math.hypot(...ref) * Math.hypot(...spectrum)) > 0.975;
        }
      } catch {}
    }
    if (!ok && Math.min(...spectrum) > 0.42)
      return { title: "Unclear", hint: "Reduce background sound." };

    return {
      ok,
      title: ok ? "Likely match · " + ev.name : "Check " + ev.name,
      hint:
        heard.length +
        " of " +
        pcs.length +
        " expected pitch classes detected. " +
        (alien >= 0.72 ? "Another pitch stands out." : "Chord estimate only."),
    };
  }
  return { pitch, chroma, judge, train, profileKey };
})();
