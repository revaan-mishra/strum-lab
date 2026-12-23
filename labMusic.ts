export const noteNames = [
  "C",
  "C♯",
  "D",
  "E♭",
  "E",
  "F",
  "F♯",
  "G",
  "A♭",
  "A",
  "B♭",
  "B",
];
export const guitarStrings = [64, 59, 55, 50, 45, 40];
export const stringNames = ["High E", "B", "G", "D", "A", "Low E"];

export const intervalChoices = [
  { semitones: 3, name: "Minor third" },
  { semitones: 4, name: "Major third" },
  { semitones: 7, name: "Perfect fifth" },
  { semitones: 12, name: "Octave" },
];

export const jamKeys = [0, 2, 4, 5, 7, 9, 10];

type ChordQuality = "major" | "minor" | "dominant";
type JamChord = [offset: number, quality: ChordQuality];
export type JamGroove = {
  id: string;
  title: string;
  beats: number;
  shuffle?: boolean;
  chords: JamChord[];
  cue: string;
};

export const jamGrooves: JamGroove[] = [
  {
    id: "four-chord",
    title: "Four-chord groove",
    beats: 4,
    chords: [
      [0, "major"],
      [7, "major"],
      [9, "minor"],
      [5, "major"],
    ],
    cue: "Try one downstroke per beat. When the changes feel easy, play only the offbeats.",
  },
  {
    id: "minor-vamp",
    title: "Minor vamp",
    beats: 4,
    chords: [
      [0, "minor"],
      [0, "minor"],
      [5, "minor"],
      [7, "minor"],
    ],
    cue: "Try the minor pentatonic. Play a short phrase, leave a bar of space, then answer it.",
  },
  {
    id: "waltz",
    title: "Waltz in 3/4",
    beats: 3,
    chords: [
      [0, "major"],
      [5, "major"],
      [7, "major"],
      [0, "major"],
    ],
    cue: "Play the bass note on beat one and brush the chord on beats two and three.",
  },
  {
    id: "blues",
    title: "12-bar blues shuffle",
    beats: 4,
    shuffle: true,
    chords: [0, 0, 0, 0, 5, 5, 0, 0, 7, 5, 0, 7].map((offset) => [
      offset,
      "dominant",
    ]),
    cue: "Play a two-bar phrase and leave two bars for an answer. Listen for the move to IV in bar five.",
  },
];

export function jamChords(groove: JamGroove, key: number) {
  return groove.chords.map(([offset, quality]) => {
    const root = (key + offset) % 12;
    const suffix =
      quality === "minor" ? "m" : quality === "dominant" ? "7" : "";
    const keys: Record<number, string[]> = {
      0: ["C", "D", "E", "F", "G", "A", "B"],
      2: ["D", "E", "F♯", "G", "A", "B", "C♯"],
      4: ["E", "F♯", "G♯", "A", "B", "C♯", "D♯"],
      5: ["F", "G", "A", "B♭", "C", "D", "E"],
      7: ["G", "A", "B", "C", "D", "E", "F♯"],
      9: ["A", "B", "C♯", "D", "E", "F♯", "G♯"],
      10: ["B♭", "C", "D", "E♭", "F", "G", "A"],
    };
    // The progressions use only scale degrees I, IV, V, and vi.
    const degree = [0, 5, 7, 9].indexOf(offset);
    const name = keys[key][[0, 3, 4, 5][degree]] + suffix;
    return {
      root,
      name,
      voicing:
        quality === "dominant"
          ? [0, 4, 7, 10]
          : [0, quality === "minor" ? 3 : 4, 7],
    };
  });
}

export const octaveChallenges = [
  { string: 5, fret: 3 },
  { string: 4, fret: 3 },
  { string: 3, fret: 2 },
  { string: 2, fret: 2 },
  { string: 5, fret: 7 },
  { string: 4, fret: 5 },
  { string: 3, fret: 7 },
  { string: 2, fret: 5 },
];

export function octaveAbove(string: number, fret: number) {
  const target = string - 2;
  return {
    string: target,
    fret: guitarStrings[string] + fret + 12 - guitarStrings[target],
  };
}
