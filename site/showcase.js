"use strict";
/* The showcase page. Chord shapes come from the player's own chord book (play/music.js). */
const $ = (id) => document.getElementById(id);
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const touch = matchMedia("(hover: none)").matches;
const make = (tag, attrs = {}, parent) => {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  parent?.append(el);
  return el;
};
const notesOf = (chord) =>
  Music.chords[chord].frets
    .map((fret, string) => ({ string, fret }))
    .filter((n) => n.fret !== null);

/* ---------- Sound: one context, one output, one voice per string ---------- */
const Sound = {
  ctx: null,
  muted: false,
  voices: [],
  buffers: new Map(),
  data: null,
  fetchSamples() {
    this.data ||= fetch("steel.json").then((r) => {
      if (!r.ok) throw Error("No samples");
      return r.json();
    });
    this.data.catch(() => {});
    return this.data;
  },
  // Must be called from a click, tap or key press: browsers keep audio locked until then.
  unlock() {
    if (!this.ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return Promise.resolve();
      this.ctx = new Audio();
      this.out = this.ctx.createGain();
      this.out.gain.value = this.muted ? 0 : 0.9;
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -15;
      this.out.connect(limiter).connect(this.ctx.destination);
      this.loading = this.fetchSamples()
        .then((set) => Promise.all(Object.entries(set).map((x) => this.decode(...x))))
        .catch(() => {});
    }
    if (this.ctx.state !== "running") this.ctx.resume();
    paintSound();
    // A slow connection should not hold up the first note for long: the synth covers for it.
    return Promise.race([this.loading, new Promise((r) => setTimeout(r, 1500))]);
  },
  async decode(midi, text) {
    const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
    const buffer = await this.ctx.decodeAudioData(bytes.buffer);
    const pcm = buffer.getChannelData(0);
    let peak = 0, start = 0;
    for (const v of pcm) peak = Math.max(peak, Math.abs(v));
    while (start < pcm.length && Math.abs(pcm[start]) < peak * 0.015) start++;
    this.buffers.set(+midi, { buffer, start: Math.max(0, start / buffer.sampleRate - 0.003), gain: Math.min(4, 0.7 / peak) });
  },
  now() {
    return this.ctx ? this.ctx.currentTime : performance.now() / 1000;
  },
  latency() {
    return this.ctx?.outputLatency || this.ctx?.baseLatency || 0;
  },
  pluck(string, fret, when = this.now(), strength = 0.8) {
    if (!this.ctx) return;
    when = Math.max(when, this.ctx.currentTime);
    const midi = Music.tunedMidi[string] + fret;
    this.voices[string]?.hush(when);
    const gain = this.ctx.createGain();
    gain.connect(this.out);
    let source;
    const nearest = [...this.buffers.keys()].sort((a, b) => Math.abs(a - midi) - Math.abs(b - midi))[0];
    if (nearest) {
      const s = this.buffers.get(nearest);
      source = this.ctx.createBufferSource();
      source.buffer = s.buffer;
      source.playbackRate.value = 2 ** ((midi - nearest) / 12);
      gain.gain.value = s.gain * strength;
      source.start(when, s.start);
    } else {
      source = this.ctx.createOscillator();
      source.type = "triangle";
      source.frequency.value = Music.frequency(midi);
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(strength * 0.4, when + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + 1.6);
      source.start(when);
      source.stop(when + 1.7);
    }
    source.connect(gain);
    this.voices[string] = {
      hush: (at) => {
        gain.gain.setTargetAtTime(0, at, 0.02);
        try { source.stop(at + 0.2); } catch { /* already ended */ }
      },
    };
  },
  click(when, accent) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.frequency.value = accent ? 1420 : 980;
    g.gain.setValueAtTime(0.16, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.04);
    o.connect(g).connect(this.out);
    o.start(when);
    o.stop(when + 0.05);
  },
  hush() {
    this.voices.forEach((v) => v?.hush(this.now()));
    this.voices = [];
  },
};
function paintSound() {
  const on = !!Sound.ctx && !Sound.muted;
  $("sound").setAttribute("aria-pressed", on);
  $("sound").textContent = on ? "Sound is on" : "Turn sound on";
}
$("sound").onclick = async () => {
  if (Sound.ctx && !Sound.muted) Sound.muted = true;
  else Sound.muted = false;
  const first = !Sound.ctx;
  const ready = Sound.unlock();
  if (Sound.out) Sound.out.gain.value = Sound.muted ? 0 : 0.9;
  paintSound();
  if (first) {
    await ready;
    strum(chord);
  }
};

/* ---------- Things that play by themselves share one slot ---------- */
let current = null;
function halt() {
  const was = current;
  current = null;
  if (!was) return;
  clearInterval(was.timer);
  was.later.forEach(clearTimeout);
  Sound.hush();
  was.done?.();
}
// events: [{ at: seconds, hits: [[string, fret, delay, strength]], cue }]
function perform(events, length, cue, done) {
  halt();
  const run = (current = { later: [], done });
  const t0 = Sound.now() + 0.12;
  let i = 0;
  const tick = () => {
    const now = Sound.now() - t0;
    while (i < events.length && events[i].at < now + 0.15) {
      const e = events[i++];
      for (const [s, f, d = 0, v] of e.hits) Sound.pluck(s, f, t0 + e.at + d, v);
      run.later.push(setTimeout(() => cue?.(e), Math.max(0, e.at - now + Sound.latency()) * 1000));
    }
    if (now > length) halt();
  };
  run.timer = setInterval(tick, 40);
  tick();
}
const stroke = (name, dir = "d", strength = 0.7) => {
  const ns = notesOf(name);
  const order = dir === "u" ? ns.slice(-4).reverse() : ns;
  return order.map((n, i) => [n.string, n.fret, i * (dir === "u" ? 0.009 : 0.013), strength * (dir === "u" ? 0.75 : 1)]);
};
const rhythm = (chords, pattern, bpm) =>
  chords.flatMap((name, bar) =>
    [...pattern].flatMap((d, i) =>
      d === "-" ? [] : [{ at: ((bar * pattern.length + i) * 30) / bpm, hits: stroke(name, d, i ? 0.6 : 0.8), name, bar }],
    ),
  );

/* ---------- The poster ---------- */
let chord = "Am";
const strings = Array.from({ length: 6 }, (_, i) => {
  const s = {
    pin: [795 - 2 * i, 596 + 27 * i],
    right: [2024, 165 + 20.7 * i],
    neck: [1252, 446 + 22.4 * i],
    amp: 0,
    at: 0,
    width: 4.6 - i * 0.5,
  };
  s.slope = (s.right[1] - s.neck[1]) / (s.right[0] - s.neck[0]);
  s.y = (x) => s.neck[1] + (x - s.neck[0]) * s.slope;
  s.left = [1000, s.y(1000)];
  s.ghost = make("path", { fill: "none", stroke: "#ffc166", "stroke-width": s.width, opacity: 0 }, $("strings"));
  s.path = make("path", { fill: "none", stroke: i < 3 ? "#e9bd72" : "#f7e2b4", "stroke-width": s.width }, $("strings"));
  return s;
});
function drawString(s, bend) {
  const [x0, y0] = s.left, [x1, y1] = s.right;
  const d = (b) => `M${s.pin}L${x0} ${y0}Q${(x0 + x1) / 2} ${(y0 + y1) / 2 + b * 2} ${x1} ${y1}`;
  s.path.setAttribute("d", d(bend));
  s.ghost.setAttribute("d", d(-bend));
}
strings.forEach((s) => drawString(s, 0));
let shaking = 0;
function shake(i, strength = 1) {
  strings[i].amp = (calm.matches ? 3 : 11) * strength;
  strings[i].at = performance.now();
  shaking ||= requestAnimationFrame(wobble);
}
function wobble(t) {
  shaking = 0;
  for (const s of strings) {
    if (!s.amp) continue;
    const age = Math.max(0, t - s.at) / 1000;
    const a = s.amp * Math.exp(-age * 3.2);
    if (a < 0.25) s.amp = 0;
    drawString(s, s.amp ? a * Math.cos(age * 95) : 0);
    s.ghost.setAttribute("opacity", s.amp ? Math.min(0.75, a / 8) : 0);
    if (s.amp) shaking ||= requestAnimationFrame(wobble);
  }
}
let played = 0;
function pluckPoster(i, strength = 0.8) {
  const fret = Music.chords[chord].frets[i];
  if (fret === null) return shake(i, 0.25); // a muted string in this chord
  Sound.pluck(i, fret, undefined, strength);
  shake(i, strength);
  if (Sound.ctx && ++played === 14)
    $("hint").textContent = touch ? "That’s it. Change chords and keep going." : "That’s it. Keys 1 to 6 change the chord.";
}
function strum(name) {
  stroke(name).forEach(([s, f, d, v], i) => {
    Sound.pluck(s, f, Sound.now() + i * 0.028, v);
    setTimeout(() => shake(s, 0.9), i * 28);
  });
}
const guitar = $("guitar");
const local = (e) => new DOMPoint(e.clientX, e.clientY).matrixTransform(guitar.getScreenCTM().inverse());
let last = null;
guitar.addEventListener("pointermove", (e) => {
  const p = local(e);
  if (last && p.x > 1000 && last.x > 1000) {
    const speed = Math.min(1, Math.hypot(p.x - last.x, p.y - last.y) / 70);
    const crossed = strings.map((s, i) => i).filter((i) => last.y - strings[i].y(last.x) > 0 !== p.y - strings[i].y(p.x) > 0);
    if (crossed.length && current) halt();
    crossed.forEach((i) => pluckPoster(i, 0.45 + speed * 0.45));
  }
  last = p;
});
guitar.addEventListener("pointerleave", () => (last = null));
guitar.addEventListener("pointerdown", async (e) => {
  const p = (last = local(e));
  if (e.target.hasPointerCapture?.(e.pointerId)) e.target.releasePointerCapture(e.pointerId);
  const near = strings.map((s, i) => [Math.abs(p.y - s.y(p.x)), i]).sort((a, b) => a[0] - b[0])[0];
  const first = !Sound.ctx;
  await Sound.unlock();
  if (first) greet();
  if (p.x > 1000 && near[0] < 14) pluckPoster(near[1]);
});
// A swipe that starts on the strings strums; one that starts anywhere else still scrolls the page.
$("strumzone").addEventListener("touchmove", (e) => e.cancelable && e.preventDefault(), { passive: false });
// Touch browsers only release audio when the finger lifts.
guitar.addEventListener("pointerup", () => Sound.unlock());
const narrow = matchMedia("(max-width: 820px)");
const crop = () => guitar.setAttribute("preserveAspectRatio", narrow.matches ? "xMaxYMid slice" : "xMidYMid slice");
narrow.addEventListener("change", crop);
crop();
function greet() {
  $("hint").textContent = touch ? "Sound’s on. Swipe across the strings." : "Sound’s on. Run your cursor across the strings.";
}
if (touch) $("hint").textContent = "Tap a chord, then swipe across the strings.";
const posterChords = ["Am", "C", "D", "F", "G", "Em"];
posterChords.forEach((name) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "pick";
  b.innerHTML = `<svg viewBox="0 0 26 30" aria-hidden="true"><path d="M13 30C9 27 .4 14 .1 7 0 1 8 0 13 0s13 1 12.900 7C25.600 14 17 27 13 30Z"/></svg><span>${name}</span>`;
  b.setAttribute("aria-label", "Strum " + name);
  b.onclick = () => choose(name);
  $("picks").append(b);
});
function paintPicks() {
  [...$("picks").children].forEach((b, i) => b.setAttribute("aria-pressed", posterChords[i] === chord));
}
paintPicks();
async function choose(name) {
  chord = name;
  paintPicks();
  halt();
  const first = !Sound.ctx;
  await Sound.unlock();
  if (first) greet();
  strum(name);
}
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.("input")) return;
  const i = "123456".indexOf(e.key);
  if (i >= 0 && !e.repeat && !game) choose(posterChords[i]);
});
// A link such as #C opens the poster with that chord already chosen.
function readHash() {
  const name = location.hash.slice(1);
  if (!posterChords.includes(name)) return;
  chord = name;
  paintPicks();
  $("hint").textContent = `${name} is ready. ${touch ? "Tap the guitar, then swipe across the strings." : "Click the guitar, then run your cursor across the strings."}`;
}
readHash();
addEventListener("hashchange", readHash);
// One silent run across the strings on arrival, to show they move.
if (!calm.matches) strings.forEach((_, i) => setTimeout(() => shake(i, 0.8), 700 + i * 90));

/* ---------- One change ---------- */
const FRAMES = 24;
const changes = [["Am", "C"], ["Em", "G"], ["G", "D"]];
const fingerNames = ["", "Index", "Middle", "Ring", "Little"];
const stringNames = ["low E", "A", "D", "G", "B", "high E"];
let change = changes[0], loadedChange, sweep = 0;
const frameUrl = (i, [a, b] = change) => `hands/${a}-${b}-${i}.webp`.toLowerCase();
const cache = {};
function loadFrames(pair) {
  return (cache[pair] ||= Promise.all(
    Array.from({ length: FRAMES }, (_, i) => {
      const im = new Image();
      im.src = frameUrl(i, pair);
      return im.decode().catch(() => {}).then(() => im);
    }),
  ));
}
const place = (name, finger) => {
  const { fingers, frets } = Music.chords[name], s = fingers.indexOf(finger);
  return s < 0 ? null : { s, f: frets[s], text: `${stringNames[s]} string, fret ${frets[s]}` };
};
function showFrame(i) {
  $("hand").src = frameUrl(i);
  $("scrub").value = i;
  $("scrub").setAttribute("aria-valuetext", i < 3 ? change[0] : i > 20 ? change[1] : `Between ${change[0]} and ${change[1]}`);
}
function pickChange(pair) {
  cancelAnimationFrame(sweep);
  change = pair;
  const [a, b] = pair;
  $("from").textContent = a;
  $("to").textContent = b;
  $("hand").alt = `3D hand on a guitar neck, moving from ${a} to ${b}`;
  [...$("changes").children].forEach((el, i) => el.setAttribute("aria-pressed", changes[i] === pair));
  $("fingers").replaceChildren(
    ...[1, 2, 3, 4].flatMap((n) => {
      const p = place(a, n), q = place(b, n);
      if (!p && !q) return [];
      const li = document.createElement("li"), name = document.createElement("strong");
      name.textContent = fingerNames[n];
      const what = !q ? "lifts off" : !p ? `lands on the ${q.text}` : p.s === q.s && p.f === q.f ? "stays where it is" : `moves to the ${q.text}`;
      li.append(name, what);
      return [li];
    }),
  );
  showFrame(0);
}
function demo() {
  const pair = change;
  loadFrames(pair).then(() => {
    if (change !== pair) return;
    if (calm.matches) return;
    const t0 = performance.now();
    const step = (t) => {
      const u = Math.min(1, Math.max(0, (t - t0) / 1500));
      showFrame(Math.round(u * (FRAMES - 1)));
      if (u < 1) sweep = requestAnimationFrame(step);
      else if (Sound.ctx && loadedChange) strum(pair[1]);
    };
    sweep = requestAnimationFrame(step);
  });
}
changes.forEach((pair) => {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = `${pair[0]} to ${pair[1]}`;
  b.onclick = async () => {
    loadedChange = pair;
    pickChange(pair);
    halt();
    await Sound.unlock();
    strum(pair[0]);
    demo();
  };
  $("changes").append(b);
});
pickChange(change);
let end = 0;
$("scrub").addEventListener("input", (e) => {
  cancelAnimationFrame(sweep);
  const i = +e.target.value;
  showFrame(i);
  const side = i === 0 ? 0 : i === FRAMES - 1 ? 1 : null;
  if (side !== null && side !== end) {
    halt();
    strum(change[side]);
  }
  end = side ?? end;
});
$("scrub").addEventListener("pointerdown", () => {
  cancelAnimationFrame(sweep);
  end = +$("scrub").value === FRAMES - 1 ? 1 : 0;
  Sound.unlock();
});
new IntersectionObserver((entries, watch) => {
  if (!entries.some((e) => e.isIntersecting)) return;
  watch.disconnect();
  Sound.fetchSamples();
  demo();
}, { threshold: 0.6 }).observe($("hand"));

/* ---------- Pick the opening ---------- */
const EIGHTH = 60 / 92 / 2; // the player's own tempo for this study
const song = ["Am", "C", "D", "F"];
const speeds = [50, 70, 100];
let speed = 70, bars = song, game = null, marks = [];
const canvas = $("lane"), ink = canvas.getContext("2d");
const written = (list) =>
  list.flatMap((name, bar) => {
    const { frets } = Music.chords[name];
    const bass = frets.findIndex((f) => f !== null);
    return [bass, 3, 4, 5, 4, 3].map((s, i) => ({ s, f: frets[s], name, bar, i, n: bar * 6 + i }));
  });
let notes = written(bars);
const step = () => (EIGHTH * 100) / speed;
const clock = () => (game ? Sound.now() - Sound.latency() - game.t0 : -1.4 * step());
function drawLane() {
  const r = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) {
    canvas.width = Math.round(w * r);
    canvas.height = Math.round(h * r);
  }
  ink.setTransform(r, 0, 0, r, 0, 0);
  ink.clearRect(0, 0, w, h);
  const now = clock(), e = step(), hit = Math.max(70, w * 0.2), gap = Math.max(52, Math.min(92, w / 13));
  const top = 58, row = (h - top - 52) / 5, y = (s) => top + (5 - s) * row, x = (n) => hit + ((n * e - now) / e) * gap;
  ink.lineWidth = 1.5;
  ink.strokeStyle = "#f6dfae66";
  for (let s = 0; s < 6; s++) {
    ink.beginPath();
    ink.moveTo(0, y(s));
    ink.lineTo(w, y(s));
    ink.stroke();
  }
  bars.forEach((name, b) => {
    const at = x(b * 6);
    ink.fillStyle = "#f6dfae55";
    ink.fillRect(at - gap / 2, top - 8, 2, row * 5 + 16);
    ink.fillStyle = "#f6dfae";
    ink.font = "26px Caprasimo, Georgia, serif";
    ink.textAlign = "left";
    ink.fillText(name, at - 9, 34);
  });
  ink.fillStyle = "#e8972a";
  ink.fillRect(hit - 2, top - 16, 4, row * 5 + 32);
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  const size = Math.min(17, row * 0.62);
  for (const n of notes) {
    const px = x(n.n);
    if (px < -30 || px > w + 30) continue;
    const m = marks[n.n];
    const good = m !== undefined && m !== null && Math.abs(m) <= 0.07;
    ink.beginPath();
    ink.arc(px, y(n.s), size, 0, 7);
    ink.fillStyle = m === undefined ? "#e8972a" : good ? "#f6dfae" : "#12342e";
    ink.fill();
    ink.lineWidth = 2.5;
    ink.strokeStyle = m === undefined ? "#e8972a" : "#f6dfae";
    if (m === null) ink.setLineDash([4, 4]);
    ink.stroke();
    ink.setLineDash([]);
    ink.fillStyle = m === undefined || good ? "#1c1b17" : "#f6dfae";
    ink.font = `600 ${Math.round(size * 1.15)}px Jost, sans-serif`;
    ink.fillText(n.f, px, y(n.s) + 1);
    ink.fillStyle = n.i % 3 ? "#f6dfae99" : "#f6dfae";
    ink.font = `${n.i % 3 ? 400 : 600} 16px Jost, sans-serif`;
    ink.fillText(m && !good ? (m < 0 ? "early" : "late") : n.i + 1, px, h - 13);
  }
  if (game && now < -0.4 * e) {
    const count = 7 + Math.floor(now / e + 0.4);
    if (count >= 1) {
      ink.fillStyle = "#f6dfae";
      ink.font = `${Math.min(96, hit)}px Caprasimo, Georgia, serif`;
      ink.fillText(Math.min(6, count), hit / 2, h / 2);
    }
  }
  ink.textBaseline = "alphabetic";
}
async function startGame(auto) {
  halt();
  if (game) game = null;
  await Sound.unlock();
  marks = [];
  notes = written(bars);
  const e = step(), t0 = Sound.now() + 0.2 + e * 6;
  const run = (game = { t0, auto, next: 0 });
  for (let i = 0; i < 6; i++) Sound.click(t0 - e * (6 - i), i % 3 === 0);
  $("pluck").textContent = auto ? "Stop" : "Pluck";
  $("listen").hidden = true;
  $("result").innerHTML = auto ? "<p>Listen for the bass on one and the high E on four.</p>" : "<p>Pluck as each number reaches the line.</p>";
  const box = canvas.parentElement.getBoundingClientRect(), foot = $("pluck").getBoundingClientRect().bottom;
  if (box.top < 0 || foot > innerHeight - 20)
    scrollBy({ top: box.top - Math.max(0, (innerHeight - (foot - box.top)) / 2), behavior: calm.matches ? "auto" : "smooth" });
  const frame = () => {
    if (game !== run) return;
    const now = clock();
    if (auto) {
      while (run.next < notes.length && notes[run.next].n * e < now + Sound.latency() + 0.05) {
        const n = notes[run.next++];
        Sound.pluck(n.s, n.f, t0 + n.n * e, n.i % 3 ? 0.6 : 0.85);
      }
      notes.forEach((n) => n.n * e <= now && (marks[n.n] ??= 0));
    } else for (const n of notes) if (marks[n.n] === undefined && now > (n.n + 0.5) * e) marks[n.n] = null;
    drawLane();
    if (now > notes.length * e) return finish(run);
    requestAnimationFrame(frame);
  };
  frame();
}
function pluckGame() {
  if (!game || game.auto) return;
  const now = clock(), e = step();
  let best = null;
  for (const n of notes) {
    if (marks[n.n] !== undefined) continue;
    const off = now - n.n * e;
    if (Math.abs(off) <= e / 2 && (!best || Math.abs(off) < Math.abs(best.off))) best = { n, off };
  }
  if (!best) return;
  marks[best.n.n] = best.off;
  Sound.pluck(best.n.s, best.n.f, undefined, best.n.i % 3 ? 0.7 : 0.95);
}
function stopGame() {
  game = null;
  $("pluck").textContent = "Start";
  $("listen").hidden = false;
}
function finish(run) {
  stopGame();
  drawLane();
  const out = $("result");
  out.replaceChildren();
  const say = (tag, text) => {
    const el = document.createElement(tag);
    el.textContent = text;
    out.append(el);
    return el;
  };
  const offer = (text, action) => {
    const b = say("button", text);
    b.type = "button";
    b.className = "plain";
    b.onclick = action;
  };
  if (run.auto) {
    strum("Am");
    say("p", "Your turn. Press Start.");
    return;
  }
  const looping = bars !== song;
  const good = marks.filter((m) => m !== null && Math.abs(m) <= 0.07).length;
  const hits = marks.filter((m) => m !== null);
  if (hits.length) strum(bars[0]);
  say("strong", `${good} of ${notes.length} on time`);
  if (!hits.length) return void say("p", "No plucks landed. Use the button or the space bar as each number reaches the line.");
  const lean = hits.reduce((a, b) => a + b, 0) / hits.length;
  const drift = Math.abs(lean) < 0.02 ? "" : lean < 0 ? "You’re a little ahead of the beat. " : "You’re a little behind the beat. ";
  if (good >= notes.length * 0.9) {
    const faster = speeds[speeds.indexOf(speed) + 1];
    say("p", drift || "Steady all the way through.");
    if (looping) offer("Back to the song", () => { bars = song; startGame(); });
    else if (faster) offer(`Try it at ${faster}%`, () => { setSpeed(faster); startGame(); });
    return;
  }
  if (looping) {
    say("p", drift + "Go round again, or take it back to the song.");
    offer("Back to the song", () => { bars = song; startGame(); });
    return;
  }
  const cost = song.map((_, b) => marks.slice(b * 6, b * 6 + 6).reduce((a, m) => a + (m === null ? step() / 2 : Math.abs(m)), 0));
  const worst = cost.indexOf(Math.max(...cost)), a = worst ? worst - 1 : 0;
  const pair = [song[a], song[a + 1]];
  say("p", `${drift}${pair[0]} to ${pair[1]} gave you the most trouble. This is where Strum Lab would have you loop it.`);
  offer(`Loop ${pair[0]} to ${pair[1]}`, () => {
    bars = [...pair, ...pair];
    setSpeed(speeds[Math.max(0, speeds.indexOf(speed) - 1)]);
    startGame();
  });
}
function setSpeed(v) {
  speed = v;
  [...$("speed").children].forEach((b, i) => b.setAttribute("aria-pressed", speeds[i] === v));
}
speeds.forEach((v) => {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = v + "%";
  b.setAttribute("aria-label", v + "% speed");
  b.onclick = () => {
    if (game) stopGame();
    setSpeed(v);
    marks = [];
    drawLane();
  };
  $("speed").append(b);
});
setSpeed(70);
const pluckButton = $("pluck");
const press = () => {
  pluckButton.classList.add("down");
  setTimeout(() => pluckButton.classList.remove("down"), 90);
  pluckGame();
};
pluckButton.addEventListener("pointerdown", (e) => {
  if (game && !game.auto) { e.preventDefault(); press(); }
});
pluckButton.addEventListener("click", () => {
  if (!game) { bars = song; startGame(); }
  else if (game.auto) { stopGame(); marks = []; Sound.hush(); drawLane(); }
});
addEventListener("keydown", (e) => {
  if (!game || game.auto) return;
  if (e.key === "Escape") { stopGame(); marks = []; drawLane(); }
  if (e.key !== " " && e.key !== "Enter") return;
  e.preventDefault();
  if (!e.repeat) press();
});
addEventListener("keyup", (e) => {
  if (game && e.key === " ") e.preventDefault();
});
$("listen").onclick = () => { bars = song; startGame(true); };
new ResizeObserver(() => game || drawLane()).observe(canvas);
document.fonts?.ready.then(() => game || drawLane());
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) return;
  halt();
  if (game) { stopGame(); marks = []; drawLane(); }
});

/* ---------- The bill ---------- */
const melody = (list, bpm) => {
  let at = 0;
  return list.map(([s, f, beats]) => {
    const e = { at, hits: [[s, f, 0, 0.9]] };
    at += (beats * 60) / bpm;
    return e;
  });
};
const E = [5, 0], F = [5, 1], G = [5, 3], D = [4, 3], C = [4, 1];
const bill = [
  { name: "Golden Hour", size: "11vw", why: "For open chords: a steady pulse through G, D, Em and C.", events: () => rhythm(["G", "D", "Em", "C"], "d-du-udu", 84) },
  { name: "House of the Rising Sun", size: "8.4vw", why: "For picking: the bass on one and the high E on four.", events: () => written(song).map((n) => ({ at: n.n * EIGHTH, hits: [[n.s, n.f, 0, n.i % 3 ? 0.6 : 0.85]] })) },
  { name: "Ode to Joy", size: "11vw", why: "For single notes: two distinct attacks on the opening E.", events: () => melody([[...E, 1], [...E, 1], [...F, 1], [...G, 1], [...G, 1], [...F, 1], [...E, 1], [...D, 1], [...C, 1], [...C, 1], [...D, 1], [...E, 1], [...E, 1.5], [...D, 0.5], [...D, 2]], 112) },
  { name: "Syncopated pickups", size: "8.4vw", why: "For upstrokes: the last one before the chord changes.", events: () => rhythm(["D", "A", "Em", "G"], "d--ud--u", 80) },
];
const flat = "M0 13Q300 13 600 13";
bill.forEach((s) => {
  const li = document.createElement("li"), b = document.createElement("button"), p = document.createElement("p");
  li.style.setProperty("--size", s.size);
  b.type = "button";
  b.textContent = s.name;
  b.setAttribute("aria-label", "Play a few bars of " + s.name);
  p.textContent = s.why;
  const svg = make("svg", { viewBox: "0 0 600 26", preserveAspectRatio: "none", "aria-hidden": "true" });
  const line = make("path", { d: flat }, svg);
  li.append(b, svg, p);
  $("bill").append(li);
  let kick = 0;
  b.onclick = async () => {
    const again = li.classList.contains("on");
    halt();
    if (again) return;
    if (game) { stopGame(); marks = []; drawLane(); }
    await Sound.unlock();
    li.classList.add("on");
    b.setAttribute("aria-label", "Stop " + s.name);
    const wave = (t) => {
      if (!li.classList.contains("on")) return line.setAttribute("d", flat);
      const age = Math.max(0, t - kick) / 1000;
      line.setAttribute("d", `M0 13Q300 ${13 + (calm.matches ? 0 : 34) * Math.exp(-age * 3) * Math.cos(age * 80)} 600 13`);
      requestAnimationFrame(wave);
    };
    requestAnimationFrame(wave);
    const events = s.events();
    perform(events, events.at(-1).at + 1.8, () => (kick = performance.now()), () => {
      li.classList.remove("on");
      b.setAttribute("aria-label", "Play a few bars of " + s.name);
    });
  };
});

/* ---------- Your chords ---------- */
function diagram(name) {
  const { frets, fingers } = Music.chords[name];
  const low = Math.min(...frets.filter((f) => f)), base = Math.max(...frets) > 4 ? low : 1;
  const fig = document.createElement("figure"), cap = document.createElement("figcaption");
  const svg = make("svg", { viewBox: "0 0 120 130", role: "img", "aria-label": `${name}: frets ${frets.map((f) => f ?? "x").join(" ")}, low to high` });
  const X = (s) => 15 + s * 18, Y = (f) => 24 + f * 24, line = { stroke: "#f6dfae", "stroke-width": 2 };
  for (let s = 0; s < 6; s++) make("line", { x1: X(s), x2: X(s), y1: Y(0), y2: Y(4), ...line }, svg);
  for (let f = 0; f < 5; f++) make("line", { x1: X(0) - 1, x2: X(5) + 1, y1: Y(f), y2: Y(f), ...line, "stroke-width": f || base > 1 ? 2 : 6 }, svg);
  const text = (x, y, t, more = {}) => (make("text", { x, y, "text-anchor": "middle", "font-size": 14, "font-weight": 600, fill: "#f6dfae", ...more }, svg).textContent = t);
  if (base > 1) text(6, Y(0) + 17, base, { "font-size": 13 });
  frets.forEach((f, s) => {
    if (!f) return text(X(s), 15, f === null ? "×" : "○");
    make("circle", { cx: X(s), cy: Y(f - base) + 12, r: 8.5, fill: "#f6dfae", class: "dot" }, svg);
    text(X(s), Y(f - base) + 16.5, fingers[s] || "", { fill: "#1c1b17", "font-size": 12.5 });
  });
  cap.textContent = name;
  fig.append(cap, svg);
  return fig;
}
function readChart() {
  const words = $("chords").value.trim().split(/[\s,|]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1));
  const missing = words.find((w) => !Object.hasOwn(Music.chords, w));
  const known = words.filter((w) => Object.hasOwn(Music.chords, w)).slice(0, 8);
  $("chartmsg").textContent = missing
    ? `${missing} isn’t in the chord book. Try something like G, Em7 or F#m.`
    : words.length > 8 ? "Playing the first eight. The app takes whole songs." : words.length ? "" : "Type a chord or two first, like G D Em C.";
  $("diagrams").replaceChildren(...known.map(diagram));
  return missing ? [] : known;
}
readChart();
$("chords").addEventListener("input", () => {
  halt();
  readChart();
});
$("chart").addEventListener("submit", async (e) => {
  e.preventDefault();
  if ($("strumit").textContent === "Stop") return halt();
  const list = readChart();
  if (!list.length) return;
  if (game) { stopGame(); marks = []; drawLane(); }
  await Sound.unlock();
  const figs = [...$("diagrams").children], events = rhythm(list, "d-du-udu", 84);
  perform(events, (list.length * 240) / 84 + 0.3, (ev) => figs.forEach((f, i) => f.classList.toggle("on", i === ev.bar)), () => {
    figs.forEach((f) => f.classList.remove("on"));
    $("strumit").textContent = "Strum it";
  });
  $("strumit").textContent = "Stop";
});

// Fetch the recordings once the page has settled, so the first strum is a real guitar.
addEventListener("load", () => setTimeout(() => Sound.fetchSamples(), 400));
