import type { Event } from "./engine";

// Group neighbouring events while their frets stay inside one span. Each group is
// one hand position (or one camera position), so nothing jumps note by note.
function spans(events: Event[], width: number) {
  const groups: { from: number; to: number; low: number; high: number }[] = [];
  let group = { from: 0, to: 0, low: Infinity, high: -Infinity };
  events.forEach((event, i) => {
    const frets = event.notes.filter((n) => n.f > 0).map((n) => n.f);
    const low = Math.min(group.low, ...frets),
      high = Math.max(group.high, ...frets);
    if (frets.length && high - low > width && Number.isFinite(group.low)) {
      groups.push(group);
      group = {
        from: i,
        to: i,
        low: Math.min(...frets),
        high: Math.max(...frets),
      };
    } else group = { ...group, to: i, low, high };
  });
  groups.push(group);
  return groups;
}

// One finger per fret inside each position; written fingerings always win.
export function placeHands(events: Event[]) {
  for (const { from, to, low, high } of spans(events, 3)) {
    if (!Number.isFinite(low)) continue;
    // A lone low fret still leaves the hand in open position.
    const hand = high <= 4 ? 1 : low;
    for (let i = from; i <= to; i++) {
      const event = events[i];
      event.hand = hand;
      if (event.notes.length === 1 && event.notes[0].f > 0)
        event.notes[0].finger = Math.min(
          4,
          Math.max(1, event.notes[0].f - hand + 1),
        );
    }
  }
  for (const { from, to, low, high } of spans(events, 6)) {
    const frame: [number, number] = Number.isFinite(low)
      ? high <= 6
        ? [0, 6]
        : [Math.max(0, low - 2), Math.min(24, Math.max(low + 4, high + 1))]
      : [0, 6];
    for (let i = from; i <= to; i++) events[i].frame = frame;
  }
}
