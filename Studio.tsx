import { digits, type Picking } from "./fingerstyle";
import { Flyout, Pick, Speed, Switch } from "./Controls";
import { Guide, Tips } from "./Guide";
import { Tuner } from "./Tuner";
import React, {
  useState as state,
  useEffect as effect,
  useRef as ref,
  useMemo as memo,
} from "react";

import {
  Check,
  ChevronRight,
  CircleHelp,
  Gauge,
  Maximize,
  Music2,
  Pencil,
  Settings2,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat2,
  ArrowUpRight,
  SlidersHorizontal,
  X,
  RotateCcw,
  Timer,
} from "lucide-react";

import { soundStroke } from "./preview";
import {
  caution,
  shapeNames,
  timeline,
  songStringNames,
  type Event,
} from "./engine";

import { Lane } from "./Lane";

import { write, blobDB } from "./storage";

import { quality, identity } from "./engine";

import {
  compile,
  scheduler,
  beatAt,
  barStarts,
  moveInto,
  clockFor,
  countIn,
  cueAt,
  type Cue,
  type Stroke,
} from "./performance";

const FAST = 130; // Beats per minute at which the tab stops scrolling by itself.

import { Clip } from "./Clip";
import { audio, bank, $, useSaved, tempoOf } from "./shared";

// Bare fingers or a pick at this moment: whatever the sounding stroke uses.
const handFor = (strokes: Stroke[], tick: number) =>
  !!(strokes.findLast((a) => a.tick <= tick) || strokes[0])?.bare;

// Tell the picking hand what it is swinging toward.
function aimPick(neck: any, stroke?: Stroke | null) {
  neck.nextDir = stroke?.dir;
  neck.nextPickUp = !!stroke?.up;
  neck.nextRange = stroke && [stroke.hits[0].s, stroke.hits.at(-1)!.s];
  neck.nextSpacing = stroke?.spread;
}

export function Studio({
  song,
  initial,
  append,
  say,
  library,
  back,
  setBack,
  edit,
  lesson,
  place,
  finish,
}: any) {
  const { events: E, sections, total } = memo(() => timeline(song), [song]),
    end = E.length - 1;
  // The chord a player would name at each step, and where the hand changes next.
  const { labels, turns, phrases, barOf } = memo(() => {
    const grip = E.map((e) => e.notes.map((n) => n.s + ":" + n.f).join());
    // With a capo, name the shape the hand makes, which is what the neck shows.
    const shape = shapeNames(song, E);
    const labels = E.map((e) =>
      e.chord
        ? shape(e.chord)
        : e.notes.length > 1 && e.name !== "Stack"
          ? e.name
          : shape(e.over || ""),
    );
    // turns[i]: the next step with different notes. Rests are passed over.
    const turns: number[] = Array(E.length).fill(-1);
    let ahead = -1;
    for (let i = E.length - 1; i >= 0; i--) {
      turns[i] =
        ahead < 0 ? -1 : grip[ahead] === grip[i] ? turns[ahead] : ahead;
      if (E[i].notes.length) ahead = i;
    }
    const starts = barStarts(song, total);
    let bar = 0;
    const barOf = E.map((e) => {
      while (bar + 1 < starts.length && starts[bar + 1] <= e.tick) bar++;
      return bar + 1;
    });
    const byBar = new Map<number, Event[]>();
    E.forEach((e, i) => {
      if (e.notes.length === 1)
        byBar.set(barOf[i], [...(byBar.get(barOf[i]) || []), e]);
    });
    return {
      labels,
      turns,
      barOf,
      phrases: E.map((e, i) =>
        e.notes.length === 1 ? byBar.get(barOf[i]) : undefined,
      ),
    };
  }, [song, E, total]);
  const [lo, L] = state(initial.lo ?? 0),
    [hi, H] = state(initial.hi ?? end),
    [loop, Loop] = state(!!initial.loop),
    [idx, I] = state(initial.index ?? initial.lo ?? 0),
    [mode, M] = state(initial.mode === "Play along" ? "Play Along" : "Learn"),
    [speed, S] = state(initial.speed || (initial.mode === "Follow" ? 50 : 100)),
    [pattern, P] = state(initial.pattern || "Score"),
    [pickings, setPickings] = useSaved("sl-picking", {}),
    picking: Picking = pickings[identity(song)] || "Auto",
    [click, C] = state(!!initial.click),
    [playing, run] = state(false),
    [zoom, Z] = state(1),
    [left, flip] = useSaved("sl-left", false),
    sound = "Steel",
    [hands, hand] = useSaved("sl-hand", true),
    [flat, F] = state(false),
    [still, reduce] = useSaved(
      "sl-motion",
      matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
    [tick, T] = state(E[idx].tick),
    [mic, listen] = state(false),
    [record, R] = state(false),
    [msg, hint] = state(
      initial.prompt ? "Press Record when you’re ready. Use headphones." : "",
    ),
    [inputs, devices] = state<any[]>([]),
    [device, D] = useSaved("sl-device", ""),
    [take, result] = state<any>(),
    [, clock] = state(0),
    [laps, round] = state(0),
    [meter, level] = state(0),
    [offset, align] = state(back?.offset ?? song.offset ?? 0),
    [trackBpm, setTrackBpm] = state(
      Math.min(300, Math.max(30, tempoOf(back) || song.speed)),
    ),
    [guide, G] = state(mode === "Learn"),
    [climb, setClimb] = state(false),
    [paged, setPaged] = useSaved("sl-paged", null),
    [countInOn, setCountIn] = useSaved("sl-count-in", true),
    [ready, setReady] = state(0),
    [tuner, setTuner] = state(false),
    [pointed, setPointed] = state(""),
    [volume, mix] = state(0.55);
  const [rhythm, setRhythm] = state(!!initial.rhythm);
  const cues = mode === "Learn" && !rhythm;
  const [trimA, trimStart] = state(initial.trimA || 0),
    [trimB, trimEnd] = state(initial.trimB || 0),
    [tune, setTune] = state("");

  const rt = ref<any>({
      generation: 0,
      inputId: 0,
      idx,
      live: true,
      elapsed: 0,
      played: 0,
    }),
    r = rt.current,
    ev = E[idx],
    next = idx === hi ? (loop ? E[lo] : undefined) : E[idx + 1],
    goalOf = (i: number) =>
      turns[i] >= 0 && turns[i] <= hi ? turns[i] : loop && lo < i ? lo : -1,
    goal = goalOf(idx),
    destination = E[goal],
    bpm = (song.speed * speed) / 100,
    seconds = 60 / bpm,
    hide = false;
  const score = memo(() => {
    const full = compile(song, E, pattern, 0, total, speed / 100, picking);
    if (trimA || trimB) {
      const selected = compile(
        song,
        E,
        pattern,
        E[lo].tick + trimA,
        E[hi].tick + E[hi].duration - trimB,
        speed / 100,
        picking,
      );
      for (let i = lo; i <= hi; i++) full.byEvent[i] = selected.byEvent[i];
    }
    return full;
  }, [song, E, pattern, picking, speed, lo, hi, trimA, trimB]);
  r.flat = flat;
  r.hidden = hide;
  React.useLayoutEffect(() => {
    if (!hide) GuitarMotion.drawGuide($("stringGuide"), ev);
  }, [ev, hide]);
  const pick = (i: number) => {
    r.cursor = null;
    r.idx = i;
    if (!initial.limit && r.live)
      try {
        write("sl-resume", {
          speed,
          id: identity(song),
          version: song.version,
          index: i,
        });
      } catch {}
    I(i);
    T(E[i].tick);
  };
  effect(() => {
    r.live = true;
    audio.timbre = sound;
    try {
      r.neck = new LiveNeck();
      r.neck.setCapo(song.capo || 0);
      r.neck.onTap = async (i: number) => {
        await audio.ready();
        await audio.prepareNotes(E[r.idx].notes.map((n) => n.m));
        const n = E[r.idx].notes.find((n: any) => n.s === i);
        if (n && r.live)
          audio.playBuffer(
            audio.pluck(n.m),
            audio.now() + 0.01,
            0.6,
            0,
            1,
            bank,
          );
      };
    } catch (error) {
      console.warn("WebGL unavailable", error);
      F(true);
    }
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((a) => devices(a.filter((d) => d.kind === "audioinput")));
    return () => {
      r.live = false;
      stop(true);
      off();
      r.neck?.observer.disconnect();
      if (r.neck) {
        r.neck.rig.repaint = null;
        cancelAnimationFrame(r.neck.raf);
        r.neck.scene.traverse((x: any) => {
          x.geometry?.dispose();
          x.material?.map?.dispose();
          x.material?.dispose();
        });
        r.neck.renderer.dispose();
      }
    };
  }, []);
  effect(() => {
    const n = r.neck;
    if (!n || flat) return;
    audio.timbre = sound;
    n.zoom = zoom;
    if (!n.transport) {
      n.fingers = handFor(score.strokes, ev.tick);
      n.digits = null;
      // The same moment and range as the tab below.
      n.cue = cues
        ? cueAt(
            score,
            tick,
            E[hi].tick + E[hi].duration - trimB,
            loop ? E[lo].tick + trimA : undefined,
          )
        : null;
    }
    n.still = still;
    n.hands = hands;
    n.cues = cues && !hide;
    n.aim(destination, phrases[idx]);
    if (!n.transport || n.last !== ev) n.set(ev, next);
    else {
      n.dirty = true;
      if (!n.transport) n.render();
    }
  }, [
    idx,
    // While paused, going back within one step changes the strings to pick.
    playing ? -1 : tick,
    zoom,
    hands,
    flat,
    still,
    mode,
    laps,
    lo,
    hi,
    loop,
    cues,
    hide,
    score,
  ]);
  effect(() => {
    let url = "",
      gone = false;
    const el = $("backing");
    if (back) el.src = "/media/" + back.id;
    else if (song.track)
      blobDB(song.track).then((v) => {
        if (!gone && v) el.src = url = URL.createObjectURL(v);
      });
    else el.removeAttribute("src");
    return () => {
      gone = true;
      el.pause();
      if (url) URL.revokeObjectURL(url);
    };
  }, [back, song.track]);
  function off() {
    r.inputId++;
    r.training = null;
    setTune("");
    clearInterval(r.timer);
    r.stream?.getTracks().forEach((t: any) => t.stop());
    r.stream = null;
    r.source?.disconnect();
    listen(false);
    level(0);
    audio.session();
  }
  async function connect() {
    if (r.stream) return true;
    const request = ++r.inputId;
    try {
      await audio.ready();
      audio.session(true);
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: device ? { exact: device } : undefined,
          echoCancellation: false,
          autoGainControl: false,
          noiseSuppression: false,
        },
      });
      if (!r.live || request !== r.inputId) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      r.stream = stream;
      listen(true);
      devices(
        (await navigator.mediaDevices.enumerateDevices()).filter(
          (d) => d.kind === "audioinput",
        ),
      );
      if (!r.live || request !== r.inputId) return false;
      const ctx = audio.context,
        an = ctx.createAnalyser();
      an.fftSize = 8192;
      r.source = ctx.createMediaStreamSource(stream);
      r.source.connect(an);
      const x = new Float32Array(8192);

      r.timer = setInterval(() => {
        an.getFloatTimeDomainData(x);
        const peak = x.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
        level(peak);
        const pitch = peak > 0.007 ? PitchLab.pitch(x, ctx.sampleRate) : null;
        setTune(
          pitch == null
            ? "Pick one string"
            : Music.noteName(Math.round(pitch)) +
                " · " +
                Math.round((pitch - Math.round(pitch)) * 100) +
                " cents",
        );
      }, 90);
      return true;
    } catch (e) {
      if (request !== r.inputId) return false;
      off();
      say(
        "Check microphone access and choose an available input. " + e.message,
      );
      return false;
    }
  }
  // The number to say out loud before the music starts. 0 hides it.
  function showCount(n: number) {
    if (r.counting === n) return;
    r.counting = n;
    setReady(n);
  }
  function openTuner() {
    stop();
    off();
    setTuner(true);
  }
  function stop(save = true) {
    r.generation++;
    r.pending = false;
    if (!r.stream) r.inputId++;
    if (r.wait) off();
    cancelAnimationFrame(r.frame);
    if (r.neck) {
      r.neck.transport = false;
      r.neck.rig.phase = null;
    }
    if (r.neck) {
      r.neck.hitRange = null;
      r.neck.strokeTime = 0;
      r.neck.returnZ = null;
      r.neck.approach(0);
      r.neck.cueEvent = null;
      r.neck.dirty = true;
      r.neck.render();
    }
    if (r.neck?.prepared) {
      r.neck.prepared = null;
      r.neck.rig.pose(r.neck, E[r.idx]);
      r.neck.dirty = true;
      r.neck.render();
    }
    showCount(0);
    clearInterval(r.scheduler);
    clearTimeout(r.backTimer);
    r.wait = false;
    run(false);
    audio.stop(bank);
    $("backing")?.pause();
    if (r.rec?.state === "recording") {
      r.rec.stop();
      R(false);
      off();
    }
    if (r.preview) {
      r.cursor = null;
      T(E[r.idx].tick);
      r.preview = false;
    } else if (r.running && save && !r.capture && r.played > 1)
      append({
        id: Date.now(),
        song,
        bpm,
        seconds: Math.round(r.played),
        mode,
        lo,
        hi,
      });
    r.running = false;
    r.capture = false;
    r.played = 0;
  }
  function seek(i: number) {
    stop();
    r.ended = false;
    pick(Math.max(lo, Math.min(hi, i)));
  }
  function accompany(at: number, delay: number) {
    const el = $("backing");
    if (!el.src) return;
    el.volume = volume;
    el.preservesPitch = true;
    el.playbackRate = Math.min(4, Math.max(0.25, bpm / trackBpm));
    el.currentTime = Math.max(
      0,
      offset + (clockFor(song).secondsAt(at) * song.speed) / trackBpm,
    );
    clearTimeout(r.backTimer);
    r.backTimer = setTimeout(
      () =>
        el
          .play()
          .catch(() =>
            say("Backing unavailable. Check the file or choose another."),
          ),
      Math.max(0, delay * 1000),
    );
  }
  async function start(capture = false, previewIndex?: number, carry = false) {
    const listenStep = previewIndex !== undefined;
    if (r.preview) stop(false);
    if (r.running || r.pending) return;
    const generation = ++r.generation;
    r.pending = true;
    try {
      await audio.ready();
      audio.timbre = sound;
      if (guide && !capture)
        await audio.prepareNotes(
          (listenStep ? [E[previewIndex]] : E.slice(lo, hi + 1)).flatMap((e) =>
            e.notes.map((n) => n.m),
          ),
        );
      if (generation !== r.generation || !r.live) return;
      if (capture && !(await connect())) return;
      if (!r.live || r.running || generation !== r.generation) return;
      if (capture || r.ended || r.idx > hi || r.idx < lo) {
        pick(lo);
        r.ended = false;
      }
      if (!listenStep && ((loop && r.cursor == null) || capture)) pick(lo);
      const first = listenStep ? previewIndex : loop ? lo : r.idx,
        from = E[first].tick + (first === lo ? trimA : 0),
        resumeTick =
          !capture && r.cursor != null ? Math.max(from, r.cursor) : from,
        to =
          listenStep && first !== hi
            ? E[first].tick + E[first].duration
            : E[hi].tick + E[hi].duration - trimB,
        span = to - from;
      if (span <= 0) throw Error("Choose a longer passage.");
      // Time to get a hand on the guitar: a full bar, or one beat between rounds.
      const lead = r.lead && loop && resumeTick === from,
        at = beatAt(song, resumeTick),
        clockAt = clockFor(song).secondsAt,
        gap =
          (clockAt(resumeTick + at.unit) - clockAt(resumeTick)) /
            (speed / 100) || seconds;
      let counts: { before: number; say: number }[] = [];
      if (capture || (!listenStep && countInOn && !carry))
        counts = countIn(song, resumeTick, gap);
      else if (!listenStep && lead) counts = [{ before: gap, say: 0 }];
      if (lead) r.lead = false;
      let origin = audio.now() + (counts[0]?.before || 0) + 0.085,
        pass = 0;
      for (const { before, say } of counts)
        audio.click(origin - before, say < 2, bank);
      if (capture) {
        const rec = (r.rec = new MediaRecorder(r.stream)),
          chunks: Blob[] = [];
        rec.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data);
        };

        rec.onstop = () => {
          const blob = new Blob(chunks, { type: rec.mimeType });
          if (blob.size) saveTake(blob);
        };
        r.captureStart = Date.now();
        rec.start();
        R(true);
      }
      r.running = true;
      r.preview = listenStep;

      r.capture = capture;
      r.last = audio.now();
      run(true);
      round(0);
      if (!listenStep) result(null);
      const score = compile(song, E, pattern, from, to, speed / 100, picking);
      const plucking = digits(
        score.strokes,
        score.secondsAt,
        loop && !capture && !listenStep ? score.span : 0,
      );
      const { secondsAt, tickAt, strokes } = score,
        base = secondsAt(from),
        repeat = loop && !capture && !listenStep;
      if (resumeTick > from) origin -= secondsAt(resumeTick) - base;
      const moves = [...score.moves];
      const wrap =
        repeat && E[first] !== E[hi]
          ? moveInto(score, from, to, first)
          : undefined;
      if (wrap) moves.push(wrap);
      const schedule = scheduler(
        score,
        origin,
        repeat,
        (a, t, until, ends) => {
          if (!guide || capture || r.stream) return;
          soundStroke(bank, rhythm ? { ...a, dir: "x" } : a, t, until, ends);
        },
        (a, t) => {
          if (click) audio.click(t, a.accent, bank);
        },
      );
      {
        schedule(audio.now());
        r.scheduler = setInterval(() => schedule(audio.now()), 25);
        if (!listenStep)
          accompany(
            resumeTick,
            origin + secondsAt(resumeTick) - base - audio.now(),
          );
        if (r.neck) r.neck.transport = true;
      }
      let which = -1,
        move = 0;
      function frame() {
        if (!r.running || generation !== r.generation) return;
        const now = audio.now();
        // Counting in is not practice time.
        if (capture || now > origin) {
          r.played += now - r.last;
          r.elapsed += now - r.last;
        }
        r.last = now;
        clock(Math.floor(r.elapsed));
        if (initial.limit && r.elapsed >= initial.limit) {
          stop();
          off();
          hint("Step complete. Continue when ready.");
          return;
        }
        {
          const time = audio.audibleAt() - origin;
          if (time >= score.span && !repeat) {
            r.ended = !listenStep;
            stop();
            return;
          }
          if (time < 0) {
            showCount(counts.findLast((c) => c.before >= -time)?.say || 0);
            // The picking hand swings in, so the first strum has a wind-up.
            const n = r.neck;
            if (n && !r.flat && !r.hidden && !n.still && strokes[0]) {
              n.strokeTime = 0;
              n.countIn = -time;
              n.fingers = !!strokes[0].bare;
              n.digits = plucking(base + time);
              aimPick(n, strokes[0]);
              n.dirty = true;
              n.render();
            }
          } else {
            showCount(0);
            const lap = Math.floor(time / score.span);
            const t = Math.min(
              to - 0.0001,
              tickAt(base + time - lap * score.span),
            );
            if (lap !== pass) {
              pass = lap;
              if (r.climb && !capture) {
                // One click leads into the faster round.
                r.climb();
                r.climb = 0;
                pick(first);
                r.lead = true;
                return;
              }
              round(pass);
              which = -1;
              move = 0;
              accompany(t, 0);
            }
            while (which + 1 < strokes.length && strokes[which + 1].tick <= t)
              which++;
            while (move < moves.length && moves[move].end <= t) move++;
            const a = strokes[which],
              following = strokes[which + 1] || (repeat ? strokes[0] : null);
            let i = r.idx;
            if (t < E[i].tick) i = first;
            while (i < hi && E[i + 1].tick <= t) i++;
            if (i !== r.idx) pick(i);
            r.cursor = t;
            const n = r.neck;
            if (n && !r.flat && !r.hidden) {
              const aim = goalOf(i);
              if (n.last !== E[i]) {
                n.aim(E[aim], phrases[i]);
                n.set(
                  E[i],
                  i === hi ? (repeat ? E[first] : null) : E[i + 1],
                  true,
                );
                n.rig.phase = 1;
                n.rig.player.move(1);
              }
              // Rings close on the next notes during the last beat before them.
              if (n.cues && aim > i)
                n.approach(1 - (E[aim].tick - t) / beatAt(song, t).unit);
              n.fingers = handFor(strokes, t);
              n.digits = plucking(secondsAt(t), lap > 0);
              const cue = n.cues
                ? cueAt(score, t, to, repeat ? from : undefined)
                : null;
              if (cue?.key !== n.cue?.key) {
                n.cue = cue;
                n.dirty = true;
              }
              if (a) {
                n.dir = a.dir;
                n.pickUp = !!a.up;
                n.hitRange = [a.hits[0].s, a.hits.at(-1)!.s];
                n.hitStrings = a.hits.map((note) => note.s);
                n.strikeSpacing = a.spread;
                n.stride =
                  secondsAt(strokes[which + 1]?.tick ?? to) -
                  secondsAt(a.tick) +
                  (!strokes[which + 1] && following
                    ? secondsAt(following.tick) - secondsAt(from)
                    : 0);
                aimPick(n, following);
                n.returnZ = following ? n.z(following.hits[0].s) : null;
                n.strokeTime =
                  performance.now() - (secondsAt(t) - secondsAt(a.tick)) * 1000;
              } else {
                n.strokeTime = 0;
                n.hitRange = null;
              }
              const transition = moves[move];
              if (transition && transition.start <= t && !n.still) {
                if (n.prepared !== E[transition.index]) {
                  n.prepared = E[transition.index];
                  n.rig.pose(n, n.prepared);
                }
                n.rig.phase =
                  (secondsAt(t) - secondsAt(transition.start)) /
                  (secondsAt(transition.end) - secondsAt(transition.start));
              }
              if (
                (!n.still &&
                  (n.stroke !== a ||
                    n.prepared ||
                    (n.strokeTime &&
                      performance.now() - n.strokeTime <
                        Math.max(750, n.stride * 1000)))) ||
                n.dirty
              ) {
                n.stroke = a;
                n.dirty = true;
                n.render();
              }
            }
            if (!r.stamp || performance.now() - r.stamp > 30) {
              T(Math.floor(t));
              r.stamp = performance.now();
            }
          }
        }
        r.frame = requestAnimationFrame(frame);
      }
      frame();
    } catch (e) {
      if (generation === r.generation) {
        stop(false);
        off();
        say(e.message);
      }
    } finally {
      if (generation === r.generation) r.pending = false;
    }
  }
  async function saveTake(blob: Blob) {
    const id = Date.now(),
      key = "take" + id;
    try {
      await blobDB(key, blob);
      append({
        id,
        key,
        song,
        mode,
        bpm,
        lo,
        hi,
        seconds: Math.round((Date.now() - r.captureStart) / 1000),
      });
      result(key);
      hint("Saved in this browser.");
    } catch {
      say("Could not save this recording. Check available storage.");
    }
  }

  // A new speed takes over from the same spot, without stopping the music.
  function setSpeed(v: number) {
    if (v === speed) return;
    if (r.running && !r.capture && !r.preview) r.carryOn = true;
    else stop();
    S(v);
  }
  effect(() => {
    if (!r.carryOn) return;
    r.carryOn = false;
    const played = r.played,
      counting = !!r.counting;
    stop(false);
    // Still counting in? Count again at the new speed.
    start(false, undefined, !counting).then(() => (r.played += played));
  }, [speed]);
  r.climb = climb && speed < 100 ? () => setSpeed(Math.min(100, speed + 5)) : 0;
  function toggleClimb(on: boolean) {
    setClimb(on);
    if (!on) return;
    if (!loop) {
      stop();
      Loop(true);
      pick(lo);
    }
    if (speed >= 100) setSpeed(70);
  }
  function change(v: string) {
    stop();
    r.ended = false;
    off();
    M(v);
    G(v === "Learn");
    setRhythm(false);
    round(0);
    pick(idx);
  }
  effect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        [
          "Space",
          "ArrowLeft",
          "ArrowRight",
          "KeyL",
          "KeyR",
          "KeyM",
          "KeyF",
        ].includes(e.code) &&
        !e.repeat &&
        !/INPUT|SELECT|BUTTON|TEXTAREA/.test(
          (e.target as HTMLElement).tagName,
        ) &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        if (e.code === "ArrowLeft") return seek(idx - 1);
        if (e.code === "ArrowRight") return seek(idx + 1);
        if (e.code === "KeyR") return seek(lo);
        if (e.code === "KeyL") {
          stop();
          Loop(!loop);
          return;
        }
        if (e.code === "KeyM") {
          stop();
          C(!click);
          return;
        }
        if (e.code === "KeyF") return fullscreen();
        playing ? stop() : start();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const { beat, count } = beatAt(song, tick);
  const tempo = song.tempos?.findLast((m) => m.tick <= tick)?.bpm || song.speed;
  // Above this pace, notes sliding past are hard to read, so the tab stays put.
  const fast = (song.speed * speed) / 100 >= FAST;
  const pages = paged ?? fast;
  const cue = cues
    ? cueAt(
        score,
        tick,
        E[hi].tick + E[hi].duration - trimB,
        loop ? E[lo].tick + trimA : undefined,
      )
    : undefined;
  const [camera, view] = state({ front: false, full: false, top: false });
  effect(() => {
    const n = r.neck;
    if (!n) return;
    n.front = camera.front;
    n.full = camera.full;
    n.tilt = camera.top ? 0 : 0.32;
    n.yaw = camera.top ? 0 : -0.045;
    n.dirty = true;
    n.render();
    n.onRotate = () => view((c) => (c.top ? { ...c, top: false } : c));
  }, [camera]);
  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else
      document.documentElement
        .requestFullscreen?.()
        .catch(() => say("Fullscreen unavailable in this browser."));
  }
  const selectBar = React.useCallback(
    (i: number, other?: number) => {
      if (other === undefined && i >= lo && i <= hi) {
        seek(i);
        if (guide && !r.stream && !record) start(false, i);
        return;
      }
      stop();
      trimStart(0);
      trimEnd(0);
      if (other === undefined) {
        L(0);
        H(end);
        Loop(false);
        pick(i);
        return;
      }
      const a = other === -1 ? r.idx : other;
      L(Math.min(a, i));
      H(Math.max(a, i));
      Loop(true);
      pick(Math.min(a, i));
    },
    [
      lo,
      hi,
      loop,
      playing,
      mode,
      speed,
      trimA,
      trimB,
      pattern,
      guide,
      rhythm,
      record,
    ],
  );
  // A chord change is two grips. For single notes it is this bar and the next.
  const changeRange = (i: number): [number, number] => {
    if (E[i].notes.length > 1)
      return [i, turns[i] > i ? turns[i] : Math.min(end, i + 1)];
    const last = barOf.findLastIndex((b) => b <= barOf[i] + 1);
    return [barOf.indexOf(barOf[i]), Math.max(i, last)];
  };
  const inChange =
    loop &&
    hi > lo &&
    String(changeRange(lo)) === String([lo, hi]) &&
    !(lo === 0 && hi === end);
  const section = sections.find((s) => s.start <= idx && s.end >= idx)?.name;
  // Chord names ahead, one per change, never one per note.
  const ahead: string[] = [];
  for (let i = idx + 1, last = labels[idx]; i <= hi && ahead.length < 3; i++) {
    if (!labels[i] || labels[i] === last) continue;
    ahead.push((last = labels[i]));
  }
  function changeLoop() {
    if (!inChange) {
      r.lead = true;
      const [from, to] = changeRange(idx);
      selectBar(to, from);
      return;
    }
    stop();
    trimStart(0);
    trimEnd(0);
    L(0);
    H(end);
    Loop(false);
    pick(idx);
  }
  return (
    <>
      <audio id="backing" preload="metadata" />

      <div className="row wrap studiohead">
        <div>
          <small>
            {[
              place || song.by,
              song.tuning && song.tuning !== "Standard" && song.tuning,
              caution(song),
            ]
              .filter(Boolean)
              .join(" · ")}
            {!!song.capo && (
              <b className="capoChip">Capo on fret {song.capo}</b>
            )}
          </small>
          <h2>{song.name}</h2>
        </div>
        <div className="tools wrap">
          <div className="modeSwitch" role="group" aria-label="Playing mode">
            {["Learn", "Play Along"].map((m) => (
              <button
                key={m}
                aria-pressed={mode === m}
                onClick={() => change(m)}
              >
                {m}
              </button>
            ))}
          </div>
          {record && (
            <button className="outline rec" aria-pressed onClick={() => stop()}>
              <span className="red" /> Stop recording
            </button>
          )}
          <button onClick={openTuner}>
            <Gauge size={17} /> Tune
          </button>
          <button
            aria-label="How to read this screen"
            title="How to read this screen"
            onClick={() => $("guide").showModal()}
          >
            <CircleHelp size={20} />
          </button>
          <Flyout label="More" icon={<SlidersHorizontal size={17} />}>
            <Switch
              label="Count me in"
              help="Clicks one bar before the music starts"
              on={countInOn}
              set={setCountIn}
            />
            <Switch
              label="Hear the guitar"
              help="Turn it off to play that part yourself"
              on={guide}
              set={(on) => {
                stop();
                if (on && mic) off();
                G(on);
              }}
            />
            <Switch
              label="Still tab"
              help="The tab turns like a page instead of sliding"
              on={pages}
              set={setPaged}
            />
            {mode === "Learn" && (
              <Switch
                label="Rhythm only"
                help="Muted strums, so you can work on your strumming hand"
                on={rhythm}
                set={(on) => {
                  stop();
                  off();
                  G(true);
                  setRhythm(on);
                }}
              />
            )}
            {E.some((e) => e.notes.length > 1) && (
              <label>
                Strumming
                <Pick
                  value={pattern}
                  onChange={(e) => {
                    stop();
                    P(e.target.value);
                  }}
                >
                  <option value="Score">
                    {quality(song) === "Chord sketch"
                      ? "Simple beat"
                      : "As written"}
                  </option>
                  <option value="Once">One strum per chord</option>
                  <option value="Groove">Easy strumming pattern</option>
                </Pick>
              </label>
            )}
            <div className="flyoutActions">
              <button
                data-close
                onClick={() => {
                  stop();
                  start(true);
                }}
              >
                <span className="red" /> Record
              </button>
              <button
                data-close
                onClick={() => {
                  stop();
                  off();
                  $("range").showModal();
                }}
              >
                <Music2 size={17} /> Loop & backing
              </button>
              <button
                data-close
                onClick={() => {
                  stop();
                  off();
                  edit();
                }}
              >
                <Pencil size={17} /> Edit chart
              </button>
              <button data-close title="Fullscreen (F)" onClick={fullscreen}>
                <Maximize size={17} /> Full screen
              </button>
              <button
                data-close
                onClick={() => {
                  stop();
                  off();
                  $("options").showModal();
                }}
              >
                <Settings2 size={17} /> Studio settings
              </button>
            </div>
          </Flyout>
        </div>
      </div>
      <Tips
        key={String(tuner)}
        quiet={playing}
        numbers={E.some((e) => e.notes.length > 0 && e.notes.length < 4)}
        strums={score.strokes.some((a) => a.hits.length > 3 && !a.bare)}
        capo={song.capo || 0}
        cues={cues}
        tune={openTuner}
        point={setPointed}
      />
      <div className="stage" data-hint={playing ? "" : pointed}>
        <div className="studioStrip">
          <span className="count srOnly">
            Count {beat + 1} / {count}
          </span>
          {cues && (
            <span className="cueKey">
              <span>
                <i className="now" /> Play now
              </span>
              <span>
                <i className="next" /> Next
              </span>
              <span className="fingers">Number on the neck = finger</span>
            </span>
          )}
          <div className="rail">
            <i style={{ width: (100 * tick) / total + "%" }} />
          </div>
          <span>
            {section} · Bar {barOf[idx]} of {barOf[end]}
          </span>
        </div>
        <div className="row necktop">
          <div className="chordNow">
            {labels[idx] ? (
              <strong>{labels[idx]}</strong>
            ) : (
              <strong className="sectionNow">{section}</strong>
            )}
            {ahead.map((name, i) => (
              <React.Fragment key={i}>
                <ChevronRight size={17} aria-hidden />
                <b className={i ? "" : "first"}>{name}</b>
              </React.Fragment>
            ))}
          </div>
          <div className="pulse">
            {Array.from({ length: count }, (_, i) => (
              <i className={beat === i ? "lit" : ""} key={i} />
            ))}
          </div>
          <div className="tools viewTools">
            <button
              hidden={flat}
              id="whole"
              onClick={() =>
                view({ front: false, full: !camera.full, top: !camera.full })
              }
            >
              {camera.full ? "Player view" : "Demonstration"}
            </button>
            <button
              hidden={flat}
              aria-pressed={hands}
              className={hands ? "on" : ""}
              onClick={() => hand(!hands)}
            >
              Hands
            </button>
            <button disabled={!r.neck && flat} onClick={() => F(!flat)}>
              {flat ? "3D" : "2D"}
            </button>
          </div>
        </div>
        <div className="countSpot" aria-hidden>
          {ready > 0 && (
            <b className="countIn" key={ready}>
              {ready}
            </b>
          )}
        </div>
        <div
          className={
            "neck " +
            (camera.full ? "overview " : "") +
            (left ? "reverse " : "") +
            (hide || flat ? "invisible" : "")
          }
        >
          <canvas
            id="neck"
            aria-label="Guitar fretboard. Drag to rotate. Finger numbers appear beside the strings."
          />
          <div id="floating" />
        </div>
        {(hide || flat) && (
          <div className="simple">
            {hide ? (
              <h2>Trust your rhythm.</h2>
            ) : (
              <ChordChart
                event={ev}
                next={cues ? destination : undefined}
                cue={cue}
                left={left}
                capo={song.capo}
              />
            )}
          </div>
        )}
        <div id="stringGuide" className="srOnly" role="group" />
        {destination && <ChordChange current={ev} destination={destination} />}
        <Lane
          song={song}
          events={E}
          total={total}
          score={score}
          labels={labels}
          index={idx}
          goal={cues ? goal : -1}
          tick={tick}
          lo={lo}
          hi={hi}
          select={selectBar}
          cue={cue}
          paged={pages}
          glide={playing && !still}
        />
        <div className="row transport">
          <div className="tools">
            <button
              className={loop ? "on" : ""}
              aria-pressed={loop}
              title="Loop passage"
              onClick={() => {
                stop();
                Loop(!loop);
                pick(lo);
              }}
            >
              <Repeat2 size={20} />
            </button>
            <Pick
              aria-label="Passage"
              value={lo + "-" + hi}
              onChange={(e) => {
                stop();
                const [x, y] = e.target.value.split("-").map(Number);
                trimStart(0);
                trimEnd(0);
                L(x);
                H(y);
                pick(x);
              }}
            >
              <option value={"0-" + end}>Full song</option>
              {sections.map((s, i) => (
                <option key={i} value={s.start + "-" + s.end}>
                  {s.name}
                </option>
              ))}
              <option hidden value={lo + "-" + hi}>
                {lo + 1} – {hi + 1}
              </option>
            </Pick>
          </div>
          <div className="tools">
            <button title="Restart" onClick={() => seek(lo)}>
              <RotateCcw size={17} />
            </button>
            <button title="Previous" onClick={() => seek(idx - 1)}>
              <SkipBack size={19} />
            </button>
            <button
              className="play"
              aria-label={playing ? "Pause" : "Play"}
              onClick={() => (playing ? stop() : start())}
            >
              {playing ? (
                <Pause fill="currentColor" />
              ) : (
                <Play fill="currentColor" />
              )}
            </button>
            <button title="Next" onClick={() => seek(idx + 1)}>
              <SkipForward size={19} />
            </button>
            <button
              aria-pressed={click}
              title="Metronome"
              className={click ? "on" : ""}
              onClick={() => {
                stop();
                C(!click);
              }}
            >
              <Timer size={19} />
            </button>
          </div>
          <div className="tools">
            <aside className="mobileCue">
              {labels[idx]}
              {ahead[0] ? " → " + ahead[0] : ""} {beat + 1}/{count}
            </aside>
            <Speed
              speed={speed}
              bpm={tempo}
              climb={climb}
              change={setSpeed}
              setClimb={toggleClimb}
            />
          </div>
        </div>
      </div>
      <div className="row wrap foot">
        <p aria-live="polite">
          {mic && <meter max="1" value={meter} />}{" "}
          {msg ||
            (lesson && (
              <>
                <b>Goal</b> {lesson.goal}
              </>
            )) ||
            song.tip ||
            "Tap a step in the tab to hear it."}
        </p>
        <div className="tools">
          {/^https:\/\//i.test(song.link || "") && (
            <a target="_blank" rel="noreferrer" href={song.link}>
              Tutorial <ArrowUpRight size={15} />
            </a>
          )}
          {(goal >= 0 || inChange) && (
            <button
              className="outline"
              aria-pressed={inChange}
              onClick={changeLoop}
            >
              <Repeat2 size={16} />
              {inChange ? "Back to song" : "Loop this change"}
            </button>
          )}
          {finish && (
            <button
              className="outline"
              onClick={() => {
                stop();
                off();
                finish();
              }}
            >
              <Check size={16} /> Mark practiced
            </button>
          )}
        </div>
      </div>
      {take && <Clip id={take} />}
      <Guide />
      {tuner && <Tuner song={song} close={() => setTuner(false)} />}
      <dialog id="range" aria-label="Loop and backing">
        <div className="row">
          <h3>Loop &amp; backing</h3>
          <button aria-label="Close loop" onClick={() => $("range").close()}>
            <X />
          </button>
        </div>
        <div className="formgrid">
          {" "}
          <label>
            From step
            <input
              type="number"
              min="1"
              max={hi + 1}
              value={lo + 1}
              onChange={(e) => {
                const v = Math.min(
                  hi,
                  Math.max(0, Math.floor(+e.target.value) - 1),
                );
                trimStart(0);
                trimEnd(0);
                L(v);
                pick(v);
                Loop(true);
              }}
            />
          </label>
          <label>
            To step
            <input
              type="number"
              min={lo + 1}
              max={end + 1}
              value={hi + 1}
              onChange={(e) => {
                trimStart(0);
                trimEnd(0);
                H(Math.min(end, Math.max(lo, Math.floor(+e.target.value) - 1)));
                pick(lo);
                Loop(true);
              }}
            />
          </label>
          <label>
            Start on beat
            <Pick
              value={trimA}
              onChange={(e) => {
                trimStart(+e.target.value);
                Loop(true);
                pick(lo);
              }}
            >
              {Array.from(
                {
                  length: Math.ceil(
                    (E[lo].duration - (lo === hi ? trimB : 0)) /
                      beatAt(song, E[lo].tick).unit,
                  ),
                },
                (_, i) => (
                  <option key={i} value={i * beatAt(song, E[lo].tick).unit}>
                    Beat {i + 1} of the first step
                  </option>
                ),
              )}
            </Pick>
          </label>
          <label>
            End after beat
            <Pick
              value={trimB}
              onChange={(e) => {
                trimEnd(+e.target.value);
                Loop(true);
                pick(lo);
              }}
            >
              {Array.from(
                {
                  length: Math.ceil(
                    E[hi].duration / beatAt(song, E[hi].tick).unit,
                  ),
                },
                (_, i) => ({
                  i,
                  v: Math.max(
                    0,
                    E[hi].duration - (i + 1) * beatAt(song, E[hi].tick).unit,
                  ),
                }),
              )
                .filter((o) => lo !== hi || o.v + trimA < E[hi].duration)
                .map(({ i, v }) => (
                  <option key={i} value={v}>
                    Beat {i + 1} of the last step
                  </option>
                ))}
            </Pick>
          </label>
        </div>{" "}
        <label>
          Backing track
          <Pick
            value={back?.id || ""}
            onChange={(e) => {
              const t = library.find((a: any) => a.id === e.target.value);
              setBack(t);
              setTrackBpm(
                Math.min(300, Math.max(30, tempoOf(t) || song.speed)),
              );
              align(t ? 0 : song.offset || 0);
            }}
          >
            <option value="">{song.track ? "Attached audio" : "None"}</option>
            {library
              .filter((x: any) =>
                ["Jam", "Drums", "Workout", "Lesson"].includes(x.kind),
              )
              .map((x: any) => (
                <option value={x.id} key={x.id}>
                  {x.name}
                </option>
              ))}
          </Pick>
        </label>
        <div className="formgrid">
          <label>
            Track BPM
            <input
              type="number"
              min="30"
              max="300"
              key={trackBpm}
              defaultValue={trackBpm}
              onBlur={(e) => {
                const value = Math.min(
                  300,
                  Math.max(30, +e.target.value || song.speed),
                );
                setTrackBpm(value);
                e.target.value = String(value);
              }}
            />
          </label>
          <label>
            First beat (seconds)
            <input
              type="number"
              min="0"
              step=".01"
              value={offset}
              onChange={(e) => align(Math.max(0, +e.target.value))}
            />
          </label>
        </div>
        <label>
          Backing volume
          <input
            type="range"
            min="0"
            max="1"
            step=".05"
            value={volume}
            onChange={(e) => mix(+e.target.value)}
          />
        </label>
        <button className="primary" onClick={() => $("range").close()}>
          Done
        </button>
      </dialog>
      <dialog id="options" onClose={off} aria-label="Studio settings">
        <div className="row">
          <h3>Studio settings</h3>
          <button
            aria-label="Close Studio settings"
            onClick={() => $("options").close()}
          >
            <X />
          </button>
        </div>
        <div className="formgrid">
          <label>
            Zoom
            <input
              type="range"
              min=".75"
              max="1.35"
              step=".05"
              value={zoom}
              onChange={(e) => Z(+e.target.value)}
            />
          </label>
        </div>
        <div className="tools wrap">
          {[
            [left, flip, "Left-handed"],
            [still, reduce, "Reduce motion"],
          ].map(([v, set, label]: any) => (
            <label key={label}>
              <input type="checkbox" checked={v} onChange={() => set(!v)} />{" "}
              {label}
            </label>
          ))}
        </div>
        <label>
          Picking hand for this song
          <Pick
            value={picking}
            onChange={(e) => {
              stop();
              setPickings({ ...pickings, [identity(song)]: e.target.value });
            }}
          >
            <option value="Auto">Auto</option>
            <option value="Fingers">Fingers</option>
            <option value="Pick">Pick</option>
          </Pick>
        </label>
        <label>
          Microphone or interface
          <Pick
            value={device}
            onChange={(e) => {
              off();
              D(e.target.value);
            }}
          >
            <option value="">System default</option>
            {inputs
              .filter((d) => d.deviceId)
              .map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || "Input"}
                </option>
              ))}
          </Pick>
        </label>
        <div className="tools wrap">
          <button className="outline" onClick={() => (mic ? off() : connect())}>
            {mic ? "Stop" : "Check microphone"}
          </button>
          {mic && (
            <>
              <meter low={0.006} high={0.9} optimum={0.4} value={meter} />
              <span>{meter > 0.95 ? "Lower the gain" : tune}</span>
            </>
          )}
        </div>
        <p>
          Tuning for this song, thickest string first:{" "}
          {songStringNames(song).join(" ")}.
        </p>

        <button
          className="primary"
          onClick={() => {
            off();
            $("options").close();
          }}
        >
          Done
        </button>
      </dialog>
    </>
  );
}

// The neck shows the change with rings. This says the same to screen readers.
const ChordChange = React.memo(function ChordChange({
  current,
  destination,
}: {
  current: Event;
  destination: Event;
}) {
  type Contact = { s: number; f: number };
  type Movement = {
    finger: number;
    kind: "keep" | "move" | "place" | "release" | "barre" | "unbarre" | "roll";
    from: Contact[];
    to: Contact[];
    shared: Contact[];
  };
  const guide = GuitarMotion.guide(destination);
  const unassigned = destination.notes.filter(
    (note) => note.f > 0 && !guide[note.s].finger,
  );
  const movements: Movement[] = GuitarMotion.transitionPlan(
    current,
    destination,
  );
  const order = (kind: Movement["kind"]) =>
    kind === "keep" ? 0 : kind === "release" ? 1 : 2;
  const stringNames = destination.stringNames || [
    "Low E",
    "A",
    "D",
    "G",
    "B",
    "High E",
  ];
  const fingers = ["", "index", "middle", "ring", "pinky"];
  const label = (contacts: Contact[]) =>
    contacts.map(({ s, f }) => `${stringNames[s]}, fret ${f}`).join(" · ");
  const barreLabel = (contacts: Contact[]) => {
    const sorted = [...contacts].sort((a, b) => a.s - b.s);
    const first = sorted[0],
      last = sorted[sorted.length - 1];
    return first && last && first.f === last.f
      ? `${stringNames[first.s]}–${stringNames[last.s]}, fret ${first.f}`
      : label(contacts);
  };
  const describe = ({ finger, kind, from, to, shared }: Movement) => {
    const name = fingers[finger];
    switch (kind) {
      case "keep":
        return [
          `Keep ${name}`,
          to.length > 1 ? `barre across ${barreLabel(to)}` : `on ${label(to)}`,
        ];
      case "release":
        return [from.length > 1 ? `Release ${name} barre` : `Lift ${name}`, ""];
      case "barre":
        return [
          shared.length ? `Roll ${name} into barre` : `Barre with ${name}`,
          `across ${barreLabel(to)}`,
        ];
      case "unbarre":
        return [
          shared.length ? `Roll ${name} off barre` : `Release ${name} barre`,
          `to ${label(to)}`,
        ];
      case "roll":
        return [`Adjust ${name} barre`, `across ${barreLabel(to)}`];
      case "move":
        return [`Move ${name}`, `to ${label(to)}`];
      case "place":
        return [`Place ${name}`, `on ${label(to)}`];
    }
  };
  // Do not prescribe a release or movement when the destination has no known fingering.
  const steps = (unassigned.length ? [] : [...movements]).sort(
    (a, b) => order(a.kind) - order(b.kind) || a.finger - b.finger,
  );
  return (
    <div className="srOnly">
      <p>
        <strong>Next · {destination.name}</strong>
      </p>
      <ul aria-label="Next chord fingering">
        {steps.map((move) => (
          <li key={move.finger}>{describe(move).filter(Boolean).join(" ")}</li>
        ))}
        {unassigned.map((note) => (
          <li key={note.s}>
            {stringNames[note.s]}, fret {note.f}
          </li>
        ))}
        {!destination.notes.some((note) => note.f) && !steps.length && (
          <li>Leave the strings open.</li>
        )}
      </ul>
    </div>
  );
});

function ChordChart({
  event,
  next,
  left,
  cue,
  capo,
}: {
  event: Event;
  next?: Event;
  left: boolean;
  cue?: Cue;
  capo?: number;
}) {
  const frets = (e?: Event) =>
    e ? e.notes.filter((n) => n.f > 0).map((n) => n.f) : [];
  const now = frets(event),
    both = [...now, ...frets(next)];
  const fits = both.length && Math.max(...both) - Math.min(...both) < 7;
  const shown = fits || !now.length ? both : now;
  const base = Math.max(...shown, 0) > 5 ? Math.min(...shown) : 1;
  const rows = Math.max(4, ...shown.map((f) => f - base + 1));
  const guide = GuitarMotion.guide(event),
    ahead = next && GuitarMotion.guide(next);
  const xFor = (s: number) => 45 + (left ? 5 - s : s) * 40,
    yFor = (f: number) => 65 + 36 * (f - base);
  const barres = [1, 2, 3, 4].flatMap((finger) => {
    const contacts = event.notes.filter(
      (note) => note.f > 0 && Number(guide[note.s].finger) === finger,
    );
    if (contacts.length < 2 || !contacts.every((n) => n.f === contacts[0].f))
      return [];
    const xs = contacts.map((note) => xFor(note.s));
    return [
      {
        finger,
        fret: contacts[0].f,
        from: Math.min(...xs),
        to: Math.max(...xs),
      },
    ];
  });
  return (
    <svg
      viewBox={`0 0 290 ${88 + rows * 36}`}
      aria-label={`Chord diagram for ${event.name}${next ? `, with ${next.name} outlined next` : ""}. Empty circles are open strings, crosses are skipped strings.`}
      role="img"
    >
      {!!capo && base === 1 && (
        <text x={145} y={13}>
          Capo {capo}
        </text>
      )}
      {Array.from({ length: rows + 1 }, (_, j) => (
        <g key={j}>
          <path
            d={`M45 ${47 + j * 36}h200`}
            stroke="#aba393"
            strokeWidth={!j && base === 1 ? 5 : 1}
          />
          {j < rows && (
            <text x={19} y={70 + j * 36}>
              {base + j}
            </text>
          )}
        </g>
      ))}
      {guide.map((g: any, s: number) => {
        const n = event.notes.find((n) => n.s === s);
        return (
          <g key={s}>
            <title>
              {g.string} · {g.action} {g.detail}
            </title>
            <path
              stroke={
                cue?.now.includes(s)
                  ? "#ffc45e"
                  : cue?.next.includes(s)
                    ? "#7ee2b1"
                    : "#ccc6bc"
              }
              strokeWidth={3 - s * 0.4 + (cue?.now.includes(s) ? 2.5 : 0)}
              d={`M${xFor(s)} 47v${rows * 36}`}
            />
            <text x={xFor(s)} y={32}>
              {n?.f ? "" : n ? "○" : "×"}
            </text>
            <text x={xFor(s)} y={73 + rows * 36}>
              {event.stringNames?.[s] || Music.strings[s]}
            </text>
          </g>
        );
      })}
      {barres.map(({ finger, fret, from, to }) => (
        <path
          key={finger}
          data-barre={finger}
          d={`M${from} ${yFor(fret)}H${to}`}
          stroke="#ffc45e"
          strokeWidth="14"
          strokeLinecap="round"
          opacity=".6"
        />
      ))}
      {next?.notes
        .filter((n) => n.f >= base && n.f < base + rows)
        .map((n) => {
          const held = event.notes.some((m) => m.s === n.s && m.f === n.f);
          return (
            <g key={"next" + n.s} data-next={held ? "held" : "move"}>
              <circle
                cx={xFor(n.s)}
                cy={yFor(n.f)}
                r={held ? 18 : 13}
                fill={held ? "none" : "#14251cd9"}
                stroke="#7ee2b1"
                strokeWidth="3"
              />
              {!held && (
                <text x={xFor(n.s)} y={yFor(n.f) + 5} fill="#a5f0cb">
                  {ahead?.[n.s].finger || ""}
                </text>
              )}
            </g>
          );
        })}
      {event.notes
        .filter((n) => n.f > 0)
        .map((n) => (
          <g key={"now" + n.s}>
            <circle cx={xFor(n.s)} cy={yFor(n.f)} r="14" fill="#ffc45e" />
            <text x={xFor(n.s)} y={yFor(n.f) + 5} fill="#191815">
              {guide[n.s].finger || ""}
            </text>
          </g>
        ))}
    </svg>
  );
}
