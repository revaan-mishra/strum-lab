import { useCallback, useEffect, useRef, useState } from "react";
import { audio } from "./shared";

export const stepsPerBeat = 12;

export class PracticeSound {
  private context?: AudioContext;
  private noiseBuffer?: AudioBuffer;
  private voices = new Set<AudioScheduledSourceNode>();

  async ready() {
    audio.session();
    const context = (this.context ??= new AudioContext());
    if (context.state !== "running") await context.resume();
    return context === this.context ? context : undefined;
  }

  private voice(
    source: AudioScheduledSourceNode,
    at: number,
    duration: number,
    volume: number,
  ) {
    const gain = this.context!.createGain();
    gain.gain.setValueAtTime(0.001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
    source.connect(gain).connect(this.context!.destination);
    this.voices.add(source);
    source.onended = () => {
      this.voices.delete(source);
      source.disconnect();
      gain.disconnect();
    };
    source.start(at);
    source.stop(at + duration + 0.005);
  }

  private tone(
    frequency: number,
    at: number,
    duration: number,
    volume: number,
    type: OscillatorType,
    endFrequency = frequency,
  ) {
    const oscillator = this.context!.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, at);
    oscillator.frequency.exponentialRampToValueAtTime(
      endFrequency,
      at + duration,
    );
    this.voice(oscillator, at, duration, volume);
  }

  note(midi: number, at: number, duration = 0.45, volume = 0.13) {
    this.tone(440 * 2 ** ((midi - 69) / 12), at, duration, volume, "triangle");
  }

  click(at: number, accent: boolean, strong: boolean) {
    this.tone(
      accent ? 1550 : strong ? 990 : 680,
      at,
      0.045,
      strong ? 0.18 : 0.075,
      "sine",
    );
  }

  drum(kind: "kick" | "snare" | "hat", at: number) {
    if (kind === "kick") {
      this.tone(135, at, 0.18, 0.35, "sine", 45);
      return;
    }
    const context = this.context!;
    if (!this.noiseBuffer) {
      const buffer = context.createBuffer(
        1,
        context.sampleRate / 4,
        context.sampleRate,
      );
      const pcm = buffer.getChannelData(0);
      for (let i = 0; i < pcm.length; i++) pcm[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buffer;
    }
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer;
    this.voice(
      source,
      at,
      kind === "snare" ? 0.12 : 0.028,
      kind === "snare" ? 0.16 : 0.055,
    );
  }

  stop() {
    for (const source of this.voices) source.stop();
    this.voices.clear();
  }

  close() {
    this.stop();
    const context = this.context;
    this.context = undefined;
    this.noiseBuffer = undefined;
    void context?.close().catch(() => {});
  }
}

export function usePracticeSound() {
  const [sound] = useState(() => new PracticeSound());
  useEffect(() => () => sound.close(), [sound]);
  return sound;
}

type ScheduleStep = (sound: PracticeSound, at: number, step: number) => void;

export function usePracticeLoop(bpm: number, schedule: ScheduleStep) {
  const sound = usePracticeSound();
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const session = useRef<AbortController>();
  const settings = useRef({ bpm, schedule });
  settings.current = { bpm, schedule };

  const stop = useCallback(() => {
    session.current?.abort();
    session.current = undefined;
    sound.stop();
    setPlaying(false);
    setStep(0);
  }, [sound]);

  useEffect(() => {
    function pauseInBackground() {
      if (document.hidden) stop();
    }
    document.addEventListener("visibilitychange", pauseInBackground);
    return () => {
      session.current?.abort();
      document.removeEventListener("visibilitychange", pauseInBackground);
    };
  }, [stop]);

  async function start() {
    if (session.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    session.current = controller;
    setError("");
    setPlaying(true);

    try {
      const context = await sound.ready();
      if (signal.aborted || !context) return;

      let nextTime = context.currentTime + 0.06;
      let nextStep = 0;
      let frame = 0;
      const pending: { step: number; at: number }[] = [];

      function fill() {
        const now = context!.currentTime;
        const current = settings.current;
        // Restart the clock cleanly after a throttled timer.
        if (nextTime < now) nextTime = now + 0.02;
        while (nextTime < now + 0.13) {
          current.schedule(sound, nextTime, nextStep);
          pending.push({ at: nextTime, step: nextStep });
          nextStep++;
          nextTime += 60 / current.bpm / stepsPerBeat;
        }
      }

      function draw() {
        while (pending.length > 1 && pending[1].at <= context!.currentTime)
          pending.shift();
        if (pending[0]?.at <= context!.currentTime) setStep(pending[0].step);
        frame = requestAnimationFrame(draw);
      }

      fill();
      const timer = window.setInterval(fill, 25);
      frame = requestAnimationFrame(draw);
      signal.addEventListener(
        "abort",
        () => {
          window.clearInterval(timer);
          cancelAnimationFrame(frame);
        },
        { once: true },
      );
    } catch {
      if (signal.aborted) return;
      stop();
      setError("Audio couldn’t start. Try Play again.");
    }
  }

  return { playing, step, error, start, stop };
}
