import React, { useEffect, useRef, useState } from "react";
import { Check, Mic, Volume2, X } from "lucide-react";
import { songStringNames, tuningOffsets, type Song } from "./engine";
import { audio, bank } from "./shared";
import { read, write } from "./storage";
import { nearString } from "./tuning";

const places = [
  "thickest string",
  "second thickest",
  "third thickest",
  "third thinnest",
  "second thinnest",
  "thinnest string",
];
const CLOSE = 6; // Cents. Closer than most ears can tell.

// Listens through the microphone when allowed, and always offers the notes by ear.
export function Tuner({
  song,
  done,
  close,
}: {
  song?: Song;
  done?: () => void;
  close: () => void;
}) {
  const names = song
    ? songStringNames(song)
    : ["E2", "A2", "D3", "G3", "B3", "E4"];
  const targets = Music.tunedMidi.map(
    (m: number, i: number) => m + (song ? tuningOffsets(song)[i] : 0),
  );
  const box = useRef<HTMLDialogElement>(null);
  const [string, setString] = useState(0),
    [tuned, setTuned] = useState<number[]>([]),
    [cents, setCents] = useState<number | null>(null),
    [auto, setAuto] = useState(true),
    [listening, setListening] = useState(false),
    [problem, setProblem] = useState("");
  const live = useRef<any>({
    string: 0,
    steady: 0,
    open: true,
    heard: [],
    tuned: [],
  }).current;
  live.string = string;
  live.auto = auto;
  const stop = () => {
    clearInterval(live.timer);
    live.source?.disconnect();
    live.stream?.getTracks().forEach((t: MediaStreamTrack) => t.stop());
    live.stream = live.source = null;
    audio.session();
  };
  useEffect(() => {
    live.open = true;
    box.current!.showModal();
    // Whoever opens the tuner no longer needs the hint about it.
    write("sl-tips", [...new Set([...read("sl-tips", []), "tune"])]);
    // Allowed before: no need to ask again.
    navigator.permissions
      ?.query({ name: "microphone" as PermissionName })
      .then((p) => p.state === "granted" && live.open && listen())
      .catch(() => {});
    return () => {
      live.open = false;
      stop();
      audio.stop(bank);
    };
  }, []);
  const choose = (i: number) => {
    live.steady = live.slipped = 0;
    live.quietUntil = 0;
    live.heard = [];
    live.string = i;
    setString(i);
    setCents(null);
  };
  async function sound(i: number) {
    choose(i);
    setAuto(false);
    await audio.ready();
    await audio.prepareNotes([targets[i]]);
    if (!live.open) return;
    audio.stop(bank);
    // The microphone would hear this note and call it in tune.
    live.quietUntil = performance.now() + 2600;
    audio.playBuffer(
      audio.pluck(targets[i]),
      audio.now() + 0.02,
      0.6,
      0,
      2.4,
      bank,
    );
  }
  async function listen() {
    if (live.asking || live.stream) return;
    live.asking = true;
    try {
      await audio.ready();
      const device = read("sl-device", "");
      audio.session(true);
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          // The chosen input may be unplugged. Any other beats none.
          deviceId: device ? { ideal: device } : undefined,
          echoCancellation: false,
          autoGainControl: false,
          noiseSuppression: false,
        },
      });
      if (!live.open) return stream.getTracks().forEach((t) => t.stop());
      live.stream = stream;
      setListening(true);
      setProblem("");
      const meter = audio.context.createAnalyser();
      meter.fftSize = 8192;
      live.source = audio.context.createMediaStreamSource(stream);
      live.source.connect(meter);
      const wave = new Float32Array(8192);
      live.timer = setInterval(() => {
        if (performance.now() < (live.quietUntil || 0)) return;
        meter.getFloatTimeDomainData(wave);
        const loud = wave.reduce((a, v) => Math.max(a, Math.abs(v)), 0) > 0.007;
        const pitch = loud
          ? PitchLab.pitch(wave, audio.context.sampleRate, 45)
          : null;
        if (pitch == null) {
          live.heard = [];
          return;
        }
        // The middle of a few readings: one odd reading must not move the needle.
        live.heard = [...live.heard, pitch].slice(-5);
        if (live.heard.length < 3) return;
        let steady = [...live.heard].sort((a: number, b: number) => a - b)[
          live.heard.length >> 1
        ];
        // A strong overtone can read as the same note an octave up.
        if (Math.abs(steady - 12 - targets[live.string]) < 0.6) steady -= 12;
        if (live.auto) {
          const other = nearString(steady, targets, live.string, live.tuned);
          if (other !== live.string) {
            // The string just tuned rings on for a while.
            if (other === live.last && performance.now() < live.ringing) return;
            const heard = live.heard;
            choose(other);
            live.heard = heard;
          }
        }
        const off = Math.round((steady - targets[live.string]) * 100);
        const i = live.string,
          done = live.tuned.includes(i);
        // Nothing to say about a stray sound once this string is right.
        if (done && Math.abs(off) > 150) return;
        setCents(off);
        // A tuned string that has slipped needs another turn.
        live.slipped = Math.abs(off) > 15 ? (live.slipped || 0) + 1 : 0;
        if (live.slipped > 5 && done) {
          live.tuned = live.tuned.filter((s: number) => s !== i);
          setTuned(live.tuned);
        }
        live.steady = Math.abs(off) <= CLOSE ? live.steady + 1 : 0;
        if (live.steady < 6) return;
        if (!done) live.tuned = [...live.tuned, i];
        setTuned(live.tuned);
        const left = [1, 2, 3, 4, 5]
          .map((step) => (i + step) % 6)
          .find((s) => !live.tuned.includes(s));
        live.last = i;
        live.ringing = performance.now() + 4000;
        if (left !== undefined) choose(left);
        else live.steady = 0;
      }, 90);
    } catch {
      audio.session();
      setProblem(
        "The microphone isn’t available. Play each note below and match your string to it by ear.",
      );
    } finally {
      live.asking = false;
    }
  }
  const all = tuned.length === 6;
  const near = cents !== null && Math.abs(cents) <= CLOSE;
  const advice = all
    ? "All six strings are in tune."
    : cents === null
      ? listening
        ? tuned.length
          ? `Good. Now pick the ${places[string]}.`
          : auto
            ? "Start with the thickest string and let it ring."
            : `Pick the ${places[string]} and let it ring.`
        : "Listen to the note, then turn the tuning peg until your string matches."
      : near
        ? "In tune. Let it ring…"
        : Math.abs(cents) > 350
          ? `Far too ${cents < 0 ? "low" : "high"}. Check you’re on the ${places[string]}, then ${cents < 0 ? "tighten" : "loosen"} it slowly.`
          : cents < 0
            ? "Too low. Tighten the string a little."
            : "Too high. Loosen the string a little.";
  return (
    <dialog ref={box} className="tuner" aria-label="Tuner" onClose={close}>
      <div className="row">
        <h3>Tune your guitar</h3>
        <button aria-label="Close tuner" onClick={() => box.current!.close()}>
          <X />
        </button>
      </div>
      <div className={"tunerDial " + (near || all ? "good" : "")}>
        <strong>{names[string].replace(/\d/, "")}</strong>
        <span>{places[string]}</span>
        <div className="tunerScale" aria-hidden>
          <i />
          <small>low</small>
          <small>high</small>
          {cents !== null && (
            <b
              style={{
                left: 50 + Math.max(-50, Math.min(50, cents)) * 0.96 + "%",
              }}
            />
          )}
        </div>
        <p aria-live="polite">{advice}</p>
      </div>
      <div className="tunerStrings" role="group" aria-label="Strings">
        {names.map((name, i) => (
          <button
            key={i}
            aria-pressed={i === string}
            aria-label={`${name.replace(/\d/, "")}, ${places[i]}${tuned.includes(i) ? ", in tune" : ""}`}
            onClick={() => sound(i)}
          >
            {tuned.includes(i) ? <Check size={16} /> : <Volume2 size={16} />}
            {name.replace(/\d/, "")}
          </button>
        ))}
      </div>
      {problem && <p role="status">{problem}</p>}
      {!!song?.capo && <p>Tune without the capo, then put it on.</p>}
      {listening && !auto && (
        <button className="link" onClick={() => setAuto(true)}>
          Find the string by itself
        </button>
      )}
      <div className="tunerActions">
        {!listening && !problem && (
          <button className="primary" onClick={listen}>
            <Mic size={16} /> Tune with the microphone
          </button>
        )}
        <button
          className={listening || problem ? "primary" : "outline"}
          onClick={() => {
            box.current!.close();
            done?.();
          }}
        >
          {done
            ? all
              ? "Start lesson 1"
              : "It’s in tune, start lesson 1"
            : "Done"}
        </button>
      </div>
    </dialog>
  );
}
