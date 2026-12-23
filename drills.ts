import type { Part, Song } from "./engine.ts";
import type { Lesson } from "./learn.ts";

export const drillTopics = [
  "Rhythm",
  "Technique",
  "Fretboard",
  "Improvisation",
] as const;
export type DrillTopic = (typeof drillTopics)[number];
export type Drill = Lesson & { topic: DrillTopic; bars: number };

function drill(
  id: string,
  topic: DrillTopic,
  title: string,
  description: string,
  goal: string,
  bars: number,
  score: Pick<Song, "text" | "speed"> & Partial<Song>,
): Drill {
  return {
    id,
    topic,
    title,
    description,
    goal,
    bars,
    loop: true,
    focus: topic,
    minutes: 4,
    song: {
      id: "drill-" + id,
      name: title,
      by: "Strum Lab",
      quality: "Timed score",
      meter: 4,
      unit: 1,
      ...score,
    },
  };
}

function repeatedNote(count: number, beats: number) {
  return Array(count)
    .fill("4:2/" + beats)
    .join(" ");
}

function alternatingBass(root: number, fifth: number): Part[] {
  return [
    { at: 0, length: 960, strings: [root], dir: "p", accent: true },
    { at: 960, length: 960, strings: [3, 4, 5], dir: "d" },
    { at: 1920, length: 960, strings: [fifth], dir: "p" },
    { at: 2880, length: 480, strings: [3, 4, 5], dir: "d" },
    { at: 3360, length: 480, strings: [5, 4, 3], dir: "u" },
  ];
}

export const studioDrills: Drill[] = [
  drill(
    "subdivision-switch",
    "Rhythm",
    "Switch subdivisions",
    "Play on one string as each bar moves through eighths, triplets and sixteenths.",
    "Keep the quarter-note pulse through the final bar, where the subdivision changes every beat.",
    4,
    {
      speed: 60,
      text: `[Eighth notes]
${repeatedNote(8, 0.5)}
[Triplets]
${repeatedNote(12, 0.333333)}
[Sixteenths]
${repeatedNote(16, 0.25)}
[Switch every beat]
4:2 ${repeatedNote(2, 0.5)} ${repeatedNote(3, 0.333333)} ${repeatedNote(4, 0.25)}`,
    },
  ),
  drill(
    "waltz",
    "Rhythm",
    "Play a waltz in 3/4",
    "Pick the bass on one, then brush the top three strings on two and three.",
    "Give beat one a clear accent and keep beats two and three even.",
    4,
    {
      speed: 76,
      meter: 3,
      text: `[Bass, brush, brush]
5:3~d 3:0+2:1+1:0~d 3:0+2:1+1:0~u |
6:3~d 3:0+2:0+1:3~d 3:0+2:0+1:3~u |
5:0~d 3:2+2:1+1:0~d 3:2+2:1+1:0~u |
5:3~d 3:0+2:1+1:0~d 3:0+2:1+1:0~u`,
    },
  ),
  drill(
    "compound-picking",
    "Rhythm",
    "Pick in groups of three",
    "Roll through two groups of three eighth notes in each bar of 6/8.",
    "Make the first note of each group stand out while the other two stay light.",
    4,
    {
      speed: 57,
      meter: 6,
      denominator: 8,
      unit: 0.5,
      text: `[ONE two three, FOUR five six]
5:0 3:2~u 2:1~u 4:2 3:2~u 2:1~u |
5:3 3:0~u 1:0~u 4:2 3:0~u 2:1~u |
6:3 3:0~u 2:0~u 4:0 3:0~u 1:3~u |
5:0 3:2~u 1:0~u 4:2 3:2~u 2:1~u`,
    },
  ),
  drill(
    "bass-brush",
    "Technique",
    "Bass note, then strum",
    "Hold G and C while alternating root and fifth bass notes with treble strokes.",
    "Sound only the target bass string on beats one and three.",
    2,
    {
      speed: 64,
      unit: 4,
      text: "[Alternate bass on G and C]\nG C",
      parts: [alternatingBass(0, 2), alternatingBass(1, 3)],
    },
  ),
  drill(
    "four-fret-coordination",
    "Technique",
    "Four-fret coordination",
    "Assign one finger to each of frets five through eight. Reverse the order on the next string.",
    "Keep one note sounding at a time and use a small, even pick motion.",
    4,
    {
      speed: 54,
      unit: 0.5,
      text: `[Four fingers, two directions]
6:5 6:6 6:7 6:8 5:8 5:7 5:6 5:5 |
4:5 4:6 4:7 4:8 3:8 3:7 3:6 3:5 |
2:5 2:6 2:7 2:8 1:8 1:7 1:6 1:5 |
1:5 1:6 1:7 1:8 2:8 2:7 2:6 2:5`,
    },
  ),
  drill(
    "power-chord-moves",
    "Technique",
    "Move a power-chord shape",
    "Move a two-string root-and-fifth shape between G, A, C and D.",
    "Mute the other strings and use the rest at the end of each bar to prepare the next shape.",
    4,
    {
      speed: 67,
      text: `[Change on the rest]
6:3+5:5~d 6:3+5:5~d 6:3+5:5~d - |
6:5+5:7~d 6:5+5:7~d 6:5+5:7~d - |
5:3+4:5~d 5:3+4:5~d 5:3+4:5~d - |
5:5+4:7~d 5:5+4:7~d 5:5+4:7~d -`,
    },
  ),
  drill(
    "octave-finder",
    "Fretboard",
    "Find the octave",
    "Play octave pairs across E–D, A–G, D–B and G–high E.",
    "Find the upper note before looking at the guide. Feel the extra fret in the last two pairs.",
    4,
    {
      speed: 60,
      text: `[Two frets across]
6:3 - 4:5 - | 5:3 - 3:5 -
[Three frets across]
4:2 - 2:5 - | 3:2 - 1:5 -`,
    },
  ),
  drill(
    "unison-positions",
    "Fretboard",
    "One pitch, three positions",
    "Find E and G on the top three strings and compare their tone.",
    "Match the guide pitch in every position and hear how the string changes the sound.",
    4,
    {
      speed: 58,
      text: `[Three places to play E]
1:0 2:5 3:9 -
[Three places to play G]
1:3 2:8 3:12 -
[Alternate strings]
3:9 2:8 2:5 1:3 | 3:12 1:0 2:8 -`,
    },
  ),
  drill(
    "chord-tone-targets",
    "Improvisation",
    "Land on a chord tone",
    "Pick root, third and fifth over C, Am, F and G. Each bar names the chord above the tab.",
    "Change the order of the notes on the second pass and land on each new root on beat one.",
    4,
    {
      speed: 65,
      text: `[Root, third, fifth]
{c:C} 5:3 4:2 3:0 - |
{c:Am} 5:0 5:3 4:2 - |
{c:F} 4:3 3:2 2:1 - |
{c:G} 6:3 5:2 4:0 -`,
    },
  ),
  drill(
    "blues-answer",
    "Improvisation",
    "Answer a blues phrase",
    "Hear a short A minor blues phrase, then play your response in the two empty bars.",
    "Make the answer rhythm distinct and leave space at the end of the fourth bar.",
    4,
    {
      speed: 70,
      text: `[Call]
4:7 3:5/0.5 3:7/0.5 3:8/0.5 3:7/0.5 - |
3:5/0.5 4:7/0.5 4:5 4:7/2
[Your answer]
-/4 | -/4`,
    },
  ),
];
