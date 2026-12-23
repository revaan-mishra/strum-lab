import { fromLesson, starter, type Song } from "./engine.ts";

export type Lesson = {
  id: string;
  title: string;
  description: string;
  focus: string;
  goal: string;
  minutes: number;
  song: Song;
  mode?: string;
  loop?: boolean;
};

function study(
  id: string,
  name: string,
  speed: number,
  text: string,
  unit: number,
  patterns?: string[],
): Song {
  return {
    id: `study-${id}`,
    name,
    by: "Strum Lab",
    quality: patterns ? "Rhythm study" : "Timed score",
    speed,
    text,
    unit,
    meter: 4,
    patterns,
  };
}

const quarterNotes = "d-d-d-d-";
const preparationBeat = "d-d-d---";

export const learningPath: Lesson[] = [
  {
    id: "open-strings",
    title: "Find the open strings",
    description:
      "Pick from low E to high E and back, then use the rests to stop the strings cleanly.",
    focus: "String accuracy",
    goal: "Play two passes in time, sounding one string at a time and leaving each rest silent.",
    minutes: 4,
    loop: true,
    song: study(
      "open-strings",
      "Open-string walk",
      56,
      `[Across the strings]
6:0 5:0 4:0 3:0 | 2:0 1:0 2:0 3:0 | 4:0 5:0 6:0 -
[Pick and stop]
3:0 - 2:0 - | 1:0 - 6:0 -`,
      1,
    ),
  },
  {
    id: "two-chord-changes",
    title: "Change between two chords",
    description:
      "Strum Em and G three times per bar, then use beat four to move your fretting hand.",
    focus: "Open chord changes",
    goal: "Land on beat one in both directions for two loops at the chart tempo.",
    minutes: 5,
    loop: true,
    song: study("two-chord-changes", "Em to G", 56, "Em G Em G", 4, [
      preparationBeat,
      preparationBeat,
      preparationBeat,
      preparationBeat,
    ]),
  },
  {
    id: "steady-strumming",
    title: "Keep the strum steady",
    description:
      "Play four downstrokes per bar and bring your strumming hand back up through the air.",
    focus: "Quarter-note pulse",
    goal: "Keep all four downs on the click for two loops, including the G and Em changes.",
    minutes: 5,
    loop: true,
    song: study(
      "steady-strumming",
      "Four to a bar",
      62,
      "Em Em G G Em G Em G",
      4,
      Array(8).fill(quarterNotes),
    ),
  },
  {
    id: "first-song",
    title: "Play your first song",
    description:
      "Use the same downstroke pulse through two sections, then let the final G chord ring.",
    focus: "Song sections",
    goal: "Play both sections and the ending in one pass, even if a chord change comes out late.",
    minutes: 7,
    loop: false,
    song: study(
      "first-song",
      "First Light",
      60,
      `[Verse]
G Em G Em
[Chorus]
C G C G
[Ending]
Em C G`,
      4,
      [...Array(10).fill(quarterNotes), "d-------"],
    ),
  },
  {
    id: "offbeat-strumming",
    title: "Strum on the offbeat",
    description:
      "Count ‘one and two and’ through each bar. Keep your hand moving when a stroke is silent.",
    focus: "Upstrokes and offbeats",
    goal: "In the Offbeats only section, sound only the ‘and’ between clicks.",
    minutes: 7,
    loop: true,
    song: study(
      "offbeat-strumming",
      "The space between beats",
      58,
      `[Even eighths]
Em Em
[Offbeats only]
Em Em
[Add a chord change]
Em G Em G`,
      4,
      [
        "dudududu",
        "dudududu",
        "-u-u-u-u",
        "-u-u-u-u",
        "d-du-udu",
        "d-du-udu",
        "d-du-udu",
        "d-du-udu",
      ],
    ),
  },
  {
    id: "barre-chords",
    title: "Build a barre chord",
    description:
      "Start with a two-string barre in Dm7, then use the full first-fret barre for F.",
    focus: "Index-finger barre",
    goal: "Check each string of Dm7 and F individually, then play one pass with a clear first strum of each shape.",
    minutes: 8,
    loop: true,
    song: study(
      "barre-chords",
      "From Dm7 to F",
      52,
      `[Two-string barre]
Dm7 Dm7
[Full barre]
F F
[Release between shapes]
Dm7 F Dm7 F`,
      4,
      Array(8).fill("d-------"),
    ),
  },
  {
    id: "pick-a-riff",
    title: "Pick a scale and riff",
    description:
      "Pick through the A minor pentatonic scale at the fifth fret, then use those notes in a short riff.",
    focus: "Single-string picking",
    goal: "Play the scale and riff in time at a comfortable speed, keeping each pick stroke to one string.",
    minutes: 8,
    loop: true,
    song: study(
      "pick-a-riff",
      "A minor pentatonic riff",
      68,
      `[Scale]
6:5 6:8 5:5 5:7 4:5 4:7 3:5 3:7 |
2:5 2:8 1:5 1:8 1:8 1:5 2:8 2:5 |
3:7 3:5 4:7 4:5 5:7 5:5 6:8 6:5
[Riff]
6:5 6:5 6:8 5:5 5:7/1 5:5 6:8 |
6:5/1 4:5 4:7 5:7 5:5 6:5/1`,
      0.5,
    ),
  },
  {
    id: "play-independently",
    title: "Play a full song independently",
    description:
      "Take Golden Hour from the intro to the last chorus in one pass.",
    focus: "Independent performance",
    goal: "Keep counting through the changes. If you lose your place, rejoin on the next downbeat and finish the song.",
    minutes: 12,
    mode: "Play along",
    loop: false,
    song: starter,
  },
];

const rhythmSkills: Record<string, { focus: string; goal: string }> = {
  "steady-down": {
    focus: "Quarter-note pulse",
    goal: "Play two loops with exactly one downstroke on each click.",
  },
  "even-eighths": {
    focus: "Even subdivisions",
    goal: "Place each upstroke halfway between clicks for two loops.",
  },
  "chord-switch": {
    focus: "Chord preparation",
    goal: "Change between Em and G during beat four and hit the next beat one cleanly.",
  },
  "first-strum": {
    focus: "Silent downstroke",
    goal: "Pass over the strings silently on beat three and sound the upstroke immediately after it.",
  },
  offbeats: {
    focus: "Offbeat accents",
    goal: "Keep every numbered beat silent while sounding each offbeat across the Am and C changes.",
  },
  "backbeat-chuck": {
    focus: "Muted backbeat",
    goal: "Make both chucks short and percussive while keeping the other strokes clear.",
  },
  turnaround: {
    focus: "Four chord changes",
    goal: "Play two complete C, Am, Em and G6 turns without breaking the strum pattern.",
  },
  "upbeat-pickup": {
    focus: "Anticipated downbeats",
    goal: "Keep the old chord through the upstroke after beat four and land the new chord on beat one.",
  },
  "sixteenth-control": {
    focus: "Sixteenth-note count",
    goal: "Count all four subdivisions of each beat while keeping the marked air strokes silent.",
  },
  "funk-pocket": {
    focus: "Sixteenth-note muting",
    goal: "Keep the chucks short and the air strokes silent while changing between Am and Dm.",
  },
  "chord-relay": {
    focus: "Syncopated chord changes",
    goal: "Play all four bars at a steady sixteenth-note pulse, with each chord ready for beat one.",
  },
};

export const rhythmLessons: Lesson[] = Music.presets.map(
  (chart: { id: string; name: string; level: string; tip: string }) => {
    const id = `rhythm-${chart.id}`;
    return {
      id,
      title: chart.name,
      description: chart.tip,
      ...rhythmSkills[chart.id],
      minutes: 4,
      loop: true,
      song: {
        ...fromLesson({ chart }),
        id,
        level: chart.level,
        meter: 4,
        quality: "Rhythm study",
      },
    };
  },
);
