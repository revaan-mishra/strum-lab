import React, {
  useState as state,
  useEffect as effect,
  useRef as ref,
  useMemo as memo,
} from "react";

import {
  ChevronRight,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat2,
  ArrowUpRight,
  SlidersHorizontal,
  X,
  RotateCcw,
  Volume2,
  Timer,
  ArrowDown,
  ArrowUp,
  VolumeX,
  Waves,
  Minus,
} from "lucide-react";

import { soundStroke } from "./preview";
import { timeline, type Event } from "./engine";

import { ScoreBar, instruction, actionAt } from "./ScoreBar";

import { write, blobDB } from "./storage";

import { quality, identity } from "./engine";

import { compile, scheduler, beatAt, moveInto, clockFor } from "./performance";

import { Clip } from "./Clip";
import { audio, bank, $, fmt, useSaved, tempoOf } from "./shared";

export function Studio({
  song,
  initial,
  append,
  say,
  library,
  back,
  setBack,
  edit,
}: any) {
  const { events: E, sections, total } = memo(() => timeline(song), [song]),
    end = E.length - 1;
  const [lo, L] = state(initial.lo ?? 0),
    [hi, H] = state(initial.hi ?? end),
    [loop, Loop] = state(!!initial.loop),
    [idx, I] = state(initial.index ?? initial.lo ?? 0),
    [mode, M] = state(initial.mode === "Play along" ? "Play Along" : "Learn"),
    [speed, S] = state(initial.speed || (initial.mode === "Follow" ? 50 : 100)),
    [pattern, P] = state(initial.pattern || "Score"),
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
    [elapsed, clock] = state(0),
    [laps, round] = state(0),
    [meter, level] = state(0),
    [offset, align] = state(back?.offset ?? song.offset ?? 0),
    [trackBpm, setTrackBpm] = state(
      Math.min(300, Math.max(30, tempoOf(back) || song.speed)),
    ),
    [guide, G] = state(mode === "Learn"),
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
    bpm = (song.speed * speed) / 100,
    seconds = 60 / bpm,
    hide = false;
  const score = memo(() => {
    const full = compile(song, E, pattern, 0, total, speed / 100);
    if (trimA || trimB) {
      const selected = compile(
        song,
        E,
        pattern,
        E[lo].tick + trimA,
        E[hi].tick + E[hi].duration - trimB,
        speed / 100,
      );
      for (let i = lo; i <= hi; i++) full.byEvent[i] = selected.byEvent[i];
    }
    return full;
  }, [song, E, pattern, speed, lo, hi, trimA, trimB]);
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
    n.still = still;
    n.hands = hands;
    n.cues = cues && !hide;
    if (!n.transport || n.last !== ev) n.set(ev, next);
    else n.dirty = true;
  }, [idx, zoom, hands, flat, still, mode, laps, hi, loop, cues, hide]);
  React.useLayoutEffect(() => {
    const bar = $("tab" + idx),
      rail = bar?.parentElement;
    if (!rail) return;
    const pos =
      bar.offsetLeft +
      bar.offsetWidth *
        Math.min(1, Math.max(0, (tick - ev.tick) / ev.duration));
    rail.scrollLeft = pos - rail.clientWidth * 0.25;
  }, [tick, idx, ev, playing]);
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
  }
  async function connect() {
    if (r.stream) return true;
    const request = ++r.inputId;
    try {
      await audio.ready();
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
  async function start(capture = false, previewIndex?: number) {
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
      const lead =
        !listenStep && r.lead && loop && !capture && resumeTick === from;
      let origin =
          audio.now() +
          (capture ? seconds * 4 + 0.09 : lead ? seconds + 0.085 : 0.085),
        pass = 0;
      if (lead) {
        audio.click(origin - seconds, true, bank);
        r.lead = false;
      }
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
        for (let k = 4; k > 0; k--)
          audio.click(origin - k * seconds, k === 4, bank);
      }
      r.running = true;
      r.preview = listenStep;

      r.capture = capture;
      r.last = audio.now();
      run(true);
      round(0);
      if (!listenStep) result(null);
      const score = compile(song, E, pattern, from, to, speed / 100);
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
        (a, t, until) => {
          if (!guide || capture || r.stream) return;
          soundStroke(bank, rhythm ? { ...a, dir: "x" } : a, t, until);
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
        r.played += now - r.last;
        r.elapsed += now - r.last;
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
            if (capture || lead)
              hint("Count in · " + Math.ceil(-time / seconds));
          } else {
            if ((lead || capture) && which === -1) hint("");
            const lap = Math.floor(time / score.span);
            const t = Math.min(
              to - 0.0001,
              tickAt(base + time - lap * score.span),
            );
            if (lap !== pass) {
              pass = lap;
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
              if (n.last !== E[i]) {
                n.set(
                  E[i],
                  i === hi ? (repeat ? E[first] : null) : E[i + 1],
                  true,
                );
                n.rig.phase = 1;
                n.rig.player.move(1);
              }
              if (a) {
                n.dir = a.dir;
                n.hitRange = [a.hits[0].s, a.hits.at(-1)!.s];
                n.hitStrings = a.hits.map((note) => note.s);
                n.strikeSpacing = a.spread;
                n.stride =
                  secondsAt(strokes[which + 1]?.tick ?? to) -
                  secondsAt(a.tick) +
                  (!strokes[which + 1] && following
                    ? secondsAt(following.tick) - secondsAt(from)
                    : 0);
                n.nextDir = following?.dir;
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
  const drag = ref<any>({}).current;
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
  const inChange = loop && hi - lo === 1;
  function changeLoop() {
    if (!inChange) {
      r.lead = true;
      selectBar(Math.min(end, idx + 1), idx);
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
            {quality(song)} · {song.by} · {song.tuning || "Standard"}{" "}
            {song.capo ? "· Capo " + song.capo : ""}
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
          <button title="Fullscreen (F)" onClick={fullscreen}>
            ⛶
          </button>
          <button
            aria-pressed={record}
            className={"outline " + (record ? "rec" : "")}
            onClick={() => {
              if (record) stop();
              else {
                stop();
                start(true);
              }
            }}
          >
            <span className="red" />
            {record ? "Stop take" : "Record"}
          </button>
          <button
            className="gear"
            title="Studio settings"
            aria-label="Studio settings"
            onClick={() => {
              stop();
              off();
              $("options").showModal();
            }}
          >
            <SlidersHorizontal size={20} />
          </button>
        </div>
      </div>
      <div className="practiceRow">
        <div className="tools">
          <button
            aria-pressed={guide}
            onClick={() => {
              stop();
              if (!guide && mic) off();
              G(!guide);
            }}
          >
            <Volume2 size={15} /> Guide guitar
          </button>
          {mode === "Learn" && (
            <button
              aria-pressed={rhythm}
              onClick={() => {
                stop();
                off();
                G(true);
                setRhythm(!rhythm);
              }}
            >
              Rhythm only
            </button>
          )}
        </div>
        {E.some((e) => e.notes.length > 1) && (
          <div className="tools">
            <span>
              {pattern === "Score"
                ? song.parts
                  ? "Written part"
                  : song.patterns
                    ? "Study rhythm"
                    : "Estimated timing"
                : pattern === "Once"
                  ? "One stroke per change"
                  : "Practice groove"}
            </span>
            <button
              onClick={() => {
                stop();
                P(pattern === "Score" ? "Once" : "Score");
              }}
            >
              {pattern === "Score" ? "Simplify" : "Restore original"}
            </button>
            {pattern === "Once" && (
              <button
                onClick={() => {
                  stop();
                  P("Groove");
                }}
              >
                Try groove
              </button>
            )}
          </div>
        )}
      </div>
      <div className="stage">
        <div className="studioStrip">
          <span className="count srOnly">
            Count {beat + 1} / {count}
          </span>
          {!hide && <ActionCue text={actionAt(score.byEvent[idx], tick, ev)} />}
          <div className="rail">
            <i style={{ width: (100 * tick) / total + "%" }} />
          </div>
          <span>
            {sections.find((s) => s.start <= idx && s.end >= idx)?.name}
          </span>
        </div>
        <div className="row necktop">
          <div className="tools">
            <strong>{hide ? "•" : ev.name}</strong>
            <ChevronRight size={16} />
            <div>
              <small>{hide ? "Playing" : "Up next"}</small>
              <b>{hide ? fmt(elapsed) : next?.name || "Finish"}</b>
            </div>
          </div>
          <div className="upcoming">
            {E.slice(idx + 2, Math.min(idx + 4, hi + 1)).map((item, i) => (
              <span key={i}> ›　{item.name}</span>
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
              <ChordChart event={ev} left={left} />
            )}
          </div>
        )}
        <div id="stringGuide" className="srOnly" role="group" />
        {!hide && (
          <div className="moveLine" hidden={mode === "Play Along" && !inChange}>
            <div className="changeDetails">
              {ev.notes.some((n) => n.f) &&
                !GuitarMotion.guide(ev).some((g) => g.finger) && (
                  <strong>Diagram only</strong>
                )}
              {next && cues && ev.name !== next.name && next.notes.length ? (
                <ChordChange current={ev} destination={next} left={left} />
              ) : (
                <span>{instruction(ev, next)}</span>
              )}
            </div>
            {inChange && (
              <button
                onClick={() => {
                  stop();
                  S(Math.max(50, speed - 10));
                }}
              >
                Slower
              </button>
            )}
            {(idx < end || inChange) && (
              <button onClick={changeLoop}>
                <Repeat2 size={16} />
                {inChange ? "Back to song" : "Loop this change"}
              </button>
            )}
          </div>
        )}
        {!hide && ev.tech && <div className="legend">{ev.tech}</div>}
        {!hide && (
          <div className="lane">
            {(score.byEvent[idx].some((a) => a.dir === "p") ||
              ev.notes.length < 2 ||
              song.parts) && (
              <div className="strings">
                {[..."eBGDAE"].map((v, i) => (
                  <span key={i}>{v}</span>
                ))}
              </div>
            )}
            <div className="tabs">
              {E.map((e, i) => (
                <ScoreBar
                  key={i}
                  score={score}
                  event={e}
                  song={song}
                  active={idx === i}
                  tick={idx === i ? tick : 0}
                  index={i}
                  dim={i < lo || i > hi}
                  select={selectBar}
                  drag={drag}
                />
              ))}
            </div>
          </div>
        )}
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
            <select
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
            </select>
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
              {hide ? "Count" : ev.name + (next ? " → " + next.name : "")} ·{" "}
              {beat + 1}/{count}
            </aside>
            <span className="muted">
              {Math.round(
                ((song.tempos?.findLast((m) => m.tick <= tick)?.bpm ||
                  song.speed) *
                  speed) /
                  100,
              )}{" "}
              BPM
            </span>
            <select
              value={speed}
              aria-label="Speed"
              onChange={(e) => {
                stop();
                S(+e.target.value);
              }}
            >
              {[50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 110, 125].map(
                (v) => (
                  <option key={v} value={v}>
                    {v}%
                  </option>
                ),
              )}
            </select>
          </div>
        </div>
      </div>
      <div className="row wrap foot">
        <p aria-live="polite">
          {mic && <meter max="1" value={meter} />}{" "}
          {msg ||
            song.tip ||
            "Tap a step to hear it · Shift-click another to loop · Space to play"}
        </p>
        <div className="tools">
          {/^https:\/\//i.test(song.link || "") && (
            <a target="_blank" rel="noreferrer" href={song.link}>
              Tutorial <ArrowUpRight size={15} />
            </a>
          )}
          <button
            onClick={() => {
              stop();
              off();
              edit();
            }}
          >
            Edit chart
          </button>
          <button
            className="outline"
            onClick={() => {
              stop();
              off();
              $("range").showModal();
            }}
          >
            Loop & backing
          </button>
        </div>
      </div>
      {take && <Clip id={take} />}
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
            First event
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
            Last event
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
            <select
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
                    {i + 1} of first event
                  </option>
                ),
              )}
            </select>
          </label>
          <label>
            End after beat
            <select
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
                    {i + 1} of last event
                  </option>
                ))}
            </select>
          </label>
        </div>{" "}
        <label>
          Backing track
          <select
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
          </select>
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
          Microphone or interface
          <select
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
          </select>
        </label>
        <div className="tools wrap">
          <button className="outline" onClick={() => (mic ? off() : connect())}>
            {mic ? "Stop input check" : "Check input & tuning"}
          </button>
          {mic && (
            <>
              <meter low={0.006} high={0.9} optimum={0.4} value={meter} />
              <span>{meter > 0.95 ? "Lower the gain" : tune}</span>
            </>
          )}
        </div>
        <p>
          Standard tuning, thickest first · E2 A2 D3 G3 B3 E4. Mute the strings
          to check for background noise, then pick one at a time.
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

function ChordChange({
  current,
  destination,
  left,
}: {
  current: Event;
  destination: Event;
  left: boolean;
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
  const stringNames = ["Low E", "A", "D", "G", "B", "High E"];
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
  const heldFingers = new Set(
    movements.filter((move) => move.kind === "keep").map((move) => move.finger),
  );
  // Do not prescribe a release or movement when the destination has no known fingering.
  const steps = (unassigned.length ? [] : [...movements]).sort(
    (a, b) => order(a.kind) - order(b.kind) || a.finger - b.finger,
  );
  return (
    <div className="changePreview">
      <div className="changeCues">
        <span className="changeName" aria-hidden>
          {destination.name}
        </span>
        <p className="srOnly">
          <strong>Next · {destination.name}</strong>
          {current.notes.length
            ? `Hold ${current.name} through its last attack, then change.`
            : "Set your fingers during the rest."}
        </p>
        <ul className="changeFingers" aria-label="Next chord fingering">
          {steps.map((move) => {
            const [action, location] = describe(move);
            return (
              <li
                key={move.finger}
                data-keep={move.kind === "keep" || undefined}
                data-release={move.kind === "release" || undefined}
              >
                <i className="fingerDot" data-finger={move.finger} aria-hidden>
                  {move.finger}
                </i>
                <span aria-hidden className="changeMark">
                  {action.split(" ")[0]}
                </span>
                <span className="srOnly">
                  {action}
                  {location && ` ${location}`}
                </span>
              </li>
            );
          })}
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
      <ChordChart
        event={destination}
        from={current}
        left={left}
        heldFingers={heldFingers}
      />
    </div>
  );
}

const FINGER_COLOR: Record<number, string> = {
  1: "#8fd3ff",
  2: "#ffd27a",
  3: "#ff9fbd",
  4: "#b9f0a0",
};

function ActionCue({ text }: { text: string }) {
  const kind = text.startsWith("↓")
    ? "down"
    : text.startsWith("↑")
      ? "up"
      : text.startsWith("Pick")
        ? "pick"
        : text === "Mute"
          ? "mute"
          : text === "Let ring"
            ? "ring"
            : text === "Rest"
              ? "rest"
              : "hold";
  const letters =
    kind === "pick"
      ? text
          .slice(5)
          .split(" + ")
          .map((n) => (n === "low E" ? "E" : n === "high E" ? "e" : n))
      : [];
  return (
    <span className="action cue" data-cue={kind} role="img" aria-label={text}>
      {kind === "down" && <ArrowDown size={22} strokeWidth={3} />}
      {kind === "up" && <ArrowUp size={22} strokeWidth={3} />}
      {kind === "mute" && <VolumeX size={20} />}
      {kind === "ring" && <Waves size={20} />}
      {kind === "rest" && <Minus size={20} />}
      {kind === "hold" && <Pause size={18} />}
      {letters.map((l, i) => (
        <b key={i}>{l}</b>
      ))}
    </span>
  );
}

function ChordChart({
  event,
  from,
  left,
  heldFingers,
}: {
  event: Event;
  from?: Event;
  left: boolean;
  heldFingers?: Set<number>;
}) {
  const notes = event.notes.filter((n: any) => n.f > 0).map((n: any) => n.f);
  const base = Math.max(
    1,
    Math.min(1e3, ...notes) > 4 && notes.length ? Math.min(...notes) : 1,
  );
  const rows = Math.max(4, ...notes.map((n: number) => n - base + 1));
  const guide = GuitarMotion.guide(event);
  // Where each finger is now, so moves can be drawn as arrows.
  const origin = new Map<number, { x: number; y: number }>();
  if (from) {
    const now = GuitarMotion.guide(from);
    from.notes.forEach((n: any) => {
      const finger = Number(now[n.s]?.finger) || 0;
      if (n.f > 0 && finger)
        origin.set(finger, {
          x: 45 + (left ? 5 - n.s : n.s) * 40,
          y: 65 + 36 * Math.min(rows - 1, Math.max(0, n.f - base)),
        });
    });
  }
  const xFor = (s: number) => 45 + (left ? 5 - s : s) * 40;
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
      aria-label={`${heldFingers ? "Next chord" : "Chord"} diagram for ${event.name}. Empty circles are open strings, crosses are skipped strings.`}
      role="img"
    >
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
      {barres.map(({ finger, fret, from, to }) => {
        const y = 65 + 36 * (fret - base);
        return (
          <path
            key={finger}
            data-barre={finger}
            d={`M${from} ${y}H${to}`}
            stroke={heldFingers?.has(finger) ? "#b6e7cf" : FINGER_COLOR[finger]}
            strokeWidth="14"
            strokeLinecap="round"
            opacity=".72"
          >
            <title>
              Finger {finger} barre, fret {fret}
            </title>
          </path>
        );
      })}
      {guide.map((g: any, i: number) => {
        const f = Number(g.finger) || 0,
          n = event.notes.find((n: any) => n.s === i),
          a = origin.get(f);
        if (
          !from ||
          !f ||
          !n ||
          n.f <= 0 ||
          !a ||
          heldFingers?.has(f) ||
          barres.some((bar) => bar.finger === f)
        )
          return null;
        const x = 45 + (left ? 5 - i : i) * 40,
          y = 65 + 36 * (n.f - base),
          dx = x - a.x,
          dy = y - a.y,
          len = Math.hypot(dx, dy);
        if (len < 4) return null;
        const ux = dx / len,
          uy = dy / len;
        return (
          <g key={"move" + i} stroke={FINGER_COLOR[f]} fill="none">
            <circle
              cx={a.x}
              cy={a.y}
              r="11"
              strokeDasharray="3 3"
              strokeWidth="2"
              opacity=".7"
            />
            <path
              d={`M${a.x + ux * 12} ${a.y + uy * 12}L${x - ux * 20} ${y - uy * 20}`}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <path
              d={`M${x - ux * 16} ${y - uy * 16}l${-ux * 9 - uy * 6} ${-uy * 9 + ux * 6}l${uy * 12} ${-ux * 12}z`}
              fill={FINGER_COLOR[f]}
              strokeWidth="1"
              strokeLinejoin="round"
            />
          </g>
        );
      })}
      {guide.map((g: any, i: number) => {
        const x = 45 + (left ? 5 - i : i) * 40,
          n = event.notes.find((n: any) => n.s === i),
          y = 65 + 36 * ((n?.f || base) - base);
        return (
          <g key={i}>
            <title>
              {g.string} · {g.action} {g.detail}
            </title>
            <path
              stroke="#ccc6bc"
              strokeWidth={3 - i * 0.4}
              d={`M${x} 47v${rows * 36}`}
            />
            <text x={x} y={32}>
              {n?.f ? "" : n ? "○" : "×"}
            </text>
            {n && n.f > 0 && (
              <>
                <circle
                  cx={x}
                  cy={y}
                  r="14"
                  fill={
                    heldFingers?.has(Number(g.finger))
                      ? "#b6e7cf"
                      : heldFingers
                        ? FINGER_COLOR[Number(g.finger)] || "#ffcf90"
                        : "#ffcf90"
                  }
                />
                <text x={x} y={y + 5} fill="#191815">
                  {g.finger || ""}
                </text>
              </>
            )}
            <text x={x} y={73 + rows * 36}>
              {Music.strings[i]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
