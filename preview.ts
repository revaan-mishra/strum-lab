import { audio } from "./shared";
import { scheduler, compile, Stroke } from "./performance";
import type { Song, Event } from "./engine";

export function soundStroke(
  bank: Map<any, any>,
  a: Stroke,
  t: number,
  until: number,
) {
  if (a.dir === "x") {
    audio.playBuffer(
      audio.mutedSound(),
      t,
      0.57,
      0,
      Math.min(0.13, until - t),
      bank,
    );
    return;
  }
  a.hits.forEach((n, j) => {
    const when = t + Math.abs(n.s - a.hits[0].s) * a.spread;
    const gain =
      (a.hits.length === 1 ? 0.5 : a.dir === "u" ? 0.22 : 0.28) *
      (a.accent ? 1 : 0.85) *
      (1 - j * 0.042);
    if (when < until)
      audio.playBuffer(audio.pluck(n.m), when, gain, 0, until - when, bank);
  });
}

export class Preview {
  private nodes = new Map();
  private timer: number;
  private generation = 0;
  stop() {
    this.generation++;
    clearInterval(this.timer);
    audio.stop(this.nodes);
  }
  async play(
    song: Song,
    events: Event[],
    index: number,
    pattern = "Score",
    rate = 1,
  ) {
    this.stop();
    const id = this.generation,
      e = events[index];
    const score = compile(
      song,
      events,
      pattern,
      e.tick,
      e.tick + e.duration,
      rate,
    );
    await audio.ready();
    await audio.prepareNotes(e.notes.map((n) => n.m));
    if (id !== this.generation) return;
    const start = audio.now() + 0.04;
    const schedule = scheduler(
      score,
      start,
      false,
      (a, t, end) => soundStroke(this.nodes, a, t, end),
      () => {},
    );
    schedule(audio.now());
    this.timer = window.setInterval(() => {
      if (audio.now() > start + score.span) {
        clearInterval(this.timer);
        return;
      }
      schedule(audio.now());
    }, 25);
  }
}
