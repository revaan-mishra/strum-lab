import { Pick } from "./Controls";
import React, { useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  AudioLines,
  Drum,
  Guitar,
  Play,
  Square,
  Volume2,
} from "lucide-react";
import { stepsPerBeat, usePracticeLoop, usePracticeSound } from "./labAudio";
import {
  guitarStrings,
  intervalChoices,
  jamChords,
  jamGrooves,
  jamKeys,
  noteNames,
  octaveAbove,
  octaveChallenges,
  stringNames,
} from "./labMusic";

function Tempo({
  bpm,
  setBpm,
}: {
  bpm: number;
  setBpm: (bpm: number) => void;
}) {
  return (
    <label className="labTempo">
      <span>
        Tempo <strong>{bpm} BPM</strong>
      </span>
      <input
        type="range"
        min="45"
        max="180"
        value={bpm}
        aria-label="Tempo"
        aria-valuetext={bpm + " BPM"}
        onChange={(event) => setBpm(Number(event.target.value))}
      />
    </label>
  );
}

function Transport({
  name,
  loop,
}: {
  name: string;
  loop: ReturnType<typeof usePracticeLoop>;
}) {
  return (
    <div className="labTransport">
      <button
        type="button"
        className="primary"
        onClick={loop.playing ? loop.stop : loop.start}
      >
        {loop.playing ? (
          <Square size={16} aria-hidden="true" />
        ) : (
          <Play size={16} aria-hidden="true" />
        )}
        {loop.playing ? "Stop " : "Play "}
        {name}
      </button>
      {loop.error && <p role="status">{loop.error}</p>}
    </div>
  );
}

function Subdivisions() {
  const [bpm, setBpm] = useState(68);
  const [pattern, setPattern] = useState("switch");
  const counts = [1, 2, 3, 4];
  const cycle = [2, 3, 4, 1];
  function divisions(beat: number) {
    return pattern === "switch"
      ? cycle[Math.floor(beat / 4) % cycle.length]
      : Number(pattern);
  }

  const loop = usePracticeLoop(bpm, (sound, at, step) => {
    const beat = Math.floor(step / stepsPerBeat);
    const pulse = step % stepsPerBeat;
    if (pulse % (stepsPerBeat / divisions(beat)) === 0)
      sound.click(at, beat % 4 === 0 && pulse === 0, pulse === 0);
  });

  const beat = Math.floor(loop.step / stepsPerBeat);
  const division = divisions(beat);
  const currentPulse = Math.floor(
    (loop.step % stepsPerBeat) / (stepsPerBeat / division),
  );
  const divisionNames = ["", "Quarters", "Eighths", "Triplets", "Sixteenths"];

  return (
    <>
      <div className="labPanelHeading">
        <h3>Subdivision mixer</h3>
        <p>
          Play one note per dot. The large dots keep the beat while the smaller
          ones divide it.
        </p>
      </div>
      <div className="labControlRow">
        <label className="labSelect">
          <span>Subdivision</span>
          <Pick
            value={pattern}
            onChange={(event) => {
              loop.stop();
              setPattern(event.target.value);
            }}
          >
            <option value="switch">Switch every bar</option>
            {counts.map((count) => (
              <option key={count} value={count}>
                {divisionNames[count]}
              </option>
            ))}
          </Pick>
        </label>
        <Tempo bpm={bpm} setBpm={setBpm} />
        <Transport name="click" loop={loop} />
      </div>
      <div
        className="labPulse"
        aria-label={divisionNames[division] + " over four beats"}
      >
        {Array.from({ length: 4 }, (_, index) => (
          <div className="labBeat" key={index}>
            <span>{index + 1}</span>
            <div className="labDots" aria-hidden="true">
              {Array.from({ length: division }, (_, slot) => (
                <i
                  key={slot}
                  className={
                    loop.playing && beat % 4 === index && currentPulse === slot
                      ? "active"
                      : ""
                  }
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Fretboard() {
  const [challenge, setChallenge] = useState(false);
  const [round, setRound] = useState(0);
  const [active, setActive] = useState({ string: 5, fret: 0 });
  const [picked, setPicked] = useState<{ string: number; fret: number }>();
  const [message, setMessage] = useState("");
  const sound = usePracticeSound();
  const origin = octaveChallenges[round % octaveChallenges.length];
  const target = octaveAbove(origin.string, origin.fret);
  const solved =
    challenge &&
    picked?.string === target.string &&
    picked?.fret === target.fret;
  const board = useRef<HTMLDivElement>(null);
  const frets = Array.from({ length: 13 }, (_, index) => index);

  async function hear(string: number, fret: number) {
    try {
      const context = await sound.ready();
      if (context) {
        sound.stop();
        sound.note(guitarStrings[string] + fret, context.currentTime + 0.015);
      }
    } catch {
      setMessage("Audio couldn’t start. Try selecting the note again.");
    }
  }

  function select(string: number, fret: number) {
    setActive({ string, fret });
    setPicked({ string, fret });
    if (!challenge) {
      setMessage(
        noteNames[(guitarStrings[string] + fret) % 12] +
          " · " +
          stringNames[string] +
          ", fret " +
          fret,
      );
    } else if (string === target.string && fret === target.fret) {
      setMessage("Correct. The two notes are an octave apart.");
    } else if (string !== target.string) {
      setMessage("Try the " + stringNames[target.string] + " string.");
    } else {
      setMessage(
        fret < target.fret ? "Try a higher fret." : "Try a lower fret.",
      );
    }
    void hear(string, fret);
  }

  function move(event: React.KeyboardEvent, string: number, fret: number) {
    const position = {
      ArrowLeft: [string, fret - 1],
      ArrowRight: [string, fret + 1],
      ArrowUp: [string - 1, fret],
      ArrowDown: [string + 1, fret],
    }[event.key];
    if (!position) return;
    event.preventDefault();
    const next = {
      string: Math.min(5, Math.max(0, position[0])),
      fret: Math.min(12, Math.max(0, position[1])),
    };
    setActive(next);
    board.current
      ?.querySelector<HTMLButtonElement>(
        `[data-string="${next.string}"][data-fret="${next.fret}"]`,
      )
      ?.focus();
  }

  function setup(value: boolean, index: number, focusStartingNote = false) {
    const start = octaveChallenges[index % octaveChallenges.length];
    setChallenge(value);
    setRound(index);
    setActive(value ? start : { string: 5, fret: 0 });
    setPicked(undefined);
    setMessage("");
    if (focusStartingNote) {
      board.current
        ?.querySelector<HTMLButtonElement>(
          `[data-string="${start.string}"][data-fret="${start.fret}"]`,
        )
        ?.focus();
    }
  }

  return (
    <>
      <div className="labPanelHeading">
        <h3>Fretboard explorer</h3>
        <p>
          {challenge
            ? `Find the same note an octave higher on the ${stringNames[target.string]} string.`
            : "Choose a fret to hear its pitch. Use the arrow keys to move between positions."}
        </p>
      </div>
      <div
        className="labControlRow labChoices"
        aria-label="Fretboard mode"
        role="group"
      >
        <button
          type="button"
          className="outline"
          aria-pressed={!challenge}
          onClick={() => setup(false, 0)}
        >
          Explore notes
        </button>
        <button
          type="button"
          className="outline"
          aria-pressed={challenge}
          onClick={() => setup(true, 0)}
        >
          Find the octave
        </button>
      </div>
      <div className="labFretScroll" ref={board}>
        <div
          className="labFretboard"
          role="group"
          aria-label="Six-string fretboard, frets zero to twelve"
        >
          <span />
          {frets.map((fret) => (
            <span key={fret} className="labFretNumber" aria-hidden="true">
              {fret}
            </span>
          ))}
          {stringNames.map((name, string) => (
            <React.Fragment key={name}>
              <span className="labString" aria-hidden="true">
                {name}
              </span>
              {frets.map((fret) => {
                const isOrigin =
                  challenge && string === origin.string && fret === origin.fret;
                const isPicked =
                  picked?.string === string && picked?.fret === fret;
                const note = noteNames[(guitarStrings[string] + fret) % 12];
                return (
                  <button
                    type="button"
                    key={fret}
                    data-string={string}
                    data-fret={fret}
                    className={`labFret${isOrigin ? " origin" : ""}${isPicked ? " picked" : ""}`}
                    tabIndex={
                      active.string === string && active.fret === fret ? 0 : -1
                    }
                    aria-label={`${name} string, fret ${fret}${isOrigin ? ", starting note " + note : challenge ? "" : ", " + note}`}
                    onClick={() => select(string, fret)}
                    onKeyDown={(event) => move(event, string, fret)}
                  >
                    {!challenge || isOrigin || isPicked ? note : "·"}
                  </button>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
      <div className="labFoot">
        <p className="labFeedback" role="status">
          {message}
        </p>
        {challenge && (
          <div className="labChoices">
            <button
              type="button"
              className="outline"
              onClick={() => hear(origin.string, origin.fret)}
            >
              <Volume2 size={16} aria-hidden="true" /> Hear starting note
            </button>
            {solved && (
              <button
                type="button"
                className="primary"
                onClick={() => setup(true, round + 1, true)}
              >
                Next octave
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}

function earRound(previous?: number) {
  const pool = intervalChoices.filter(
    ({ semitones }) => semitones !== previous,
  );
  return {
    root: 52 + Math.floor(Math.random() * 12),
    answer: pool[Math.floor(Math.random() * pool.length)],
  };
}

function EarTraining() {
  const [round, setRound] = useState(() => earRound());
  const [answer, setAnswer] = useState<number>();
  const [heard, setHeard] = useState(false);
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [error, setError] = useState("");
  const listening = useRef(false);
  const sound = usePracticeSound();

  async function play() {
    if (listening.current) return;
    listening.current = true;
    setError("");
    try {
      const context = await sound.ready();
      if (!context) return;
      sound.stop();
      const at = context.currentTime + 0.04;
      sound.note(round.root, at);
      sound.note(round.root + round.answer.semitones, at + 0.49, 0.62);
      setHeard(true);
    } catch {
      setError("Audio couldn’t start. Try playing the notes again.");
    } finally {
      listening.current = false;
    }
  }

  function check(choice: number) {
    setAnswer(choice);
    setScore(({ correct, total }) => ({
      correct: correct + Number(choice === round.answer.semitones),
      total: total + 1,
    }));
  }

  const feedback =
    answer === undefined
      ? ""
      : `${answer === round.answer.semitones ? "Correct." : "That was a " + round.answer.name.toLowerCase() + "."} ${round.answer.semitones} semitones separate the notes.`;

  return (
    <>
      <div className="labPanelHeading">
        <h3>Interval trainer</h3>
        <p>
          Listen to two rising notes and choose the distance you heard. The
          starting pitch changes each round.
        </p>
      </div>
      <div className="labControlRow">
        <button type="button" className="primary" onClick={play}>
          <Volume2 size={17} aria-hidden="true" />{" "}
          {heard ? "Replay both notes" : "Play two notes"}
        </button>
        {score.total > 0 && (
          <span className="labScore">
            {score.correct} / {score.total} correct
          </span>
        )}
      </div>
      <div className="labAnswers" aria-label="Choose an interval" role="group">
        {intervalChoices.map(({ name, semitones }) => (
          <button
            type="button"
            key={semitones}
            className={`outline${answer !== undefined && semitones === round.answer.semitones ? " correct" : ""}`}
            aria-pressed={answer === semitones}
            disabled={!heard || answer !== undefined}
            onClick={() => check(semitones)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="labFoot">
        <p className="labFeedback" role="status">
          {error || feedback}
        </p>
        {answer !== undefined && (
          <button
            type="button"
            className="outline"
            onClick={() => {
              sound.stop();
              setRound(earRound(round.answer.semitones));
              setAnswer(undefined);
              setHeard(false);
            }}
          >
            Next interval <ArrowRight size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </>
  );
}

function JamRoom() {
  const [bpm, setBpm] = useState(82);
  const [key, setKey] = useState(7);
  const [grooveId, setGrooveId] = useState(jamGrooves[0].id);
  const groove = jamGrooves.find(({ id }) => id === grooveId)!;
  const chords = jamChords(groove, key);

  const loop = usePracticeLoop(bpm, (sound, at, step) => {
    const absoluteBeat = Math.floor(step / stepsPerBeat);
    const bar = Math.floor(absoluteBeat / groove.beats) % chords.length;
    const beat = absoluteBeat % groove.beats;
    const sub = step % stepsPerBeat;
    const chord = chords[bar];
    const pace = 60 / bpm;
    if (sub === 0) {
      if (beat === 0 || (groove.beats === 4 && beat === 2)) {
        sound.drum("kick", at);
        sound.note(
          36 + ((chord.root + (beat === 2 ? 7 : 0)) % 12),
          at,
          pace * 0.77,
          0.2,
        );
      } else sound.drum("snare", at);
      if (beat === 0 || (groove.beats === 3 ? beat > 0 : beat === 2)) {
        const base = 55 + ((chord.root + 5) % 12);
        chord.voicing.forEach((offset, index) =>
          sound.note(base + offset, at + index * 0.011, pace * 0.81, 0.045),
        );
      }
    }
    if (sub === 0 || sub === (groove.shuffle ? 8 : 6)) sound.drum("hat", at);
  });

  const beat = Math.floor(loop.step / stepsPerBeat);
  const bar = Math.floor(beat / groove.beats) % chords.length;

  return (
    <>
      <div className="labPanelHeading">
        <h3>Jam room</h3>
        <p>{groove.cue}</p>
      </div>
      <div className="labControlRow">
        <label className="labSelect">
          <span>Groove</span>
          <Pick
            value={grooveId}
            onChange={(event) => {
              loop.stop();
              setGrooveId(event.target.value);
            }}
          >
            {jamGrooves.map(({ id, title }) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </Pick>
        </label>
        <label className="labSelect">
          <span>Key</span>
          <Pick
            value={key}
            onChange={(event) => {
              loop.stop();
              setKey(Number(event.target.value));
            }}
          >
            {jamKeys.map((value) => (
              <option key={value} value={value}>
                {noteNames[value]}
              </option>
            ))}
          </Pick>
        </label>
        <Tempo bpm={bpm} setBpm={setBpm} />
        <Transport name="groove" loop={loop} />
      </div>
      <ol className="labChords" aria-label="Chord progression">
        {chords.map(({ name }, index) => (
          <li
            key={index}
            aria-current={loop.playing && index === bar ? "step" : undefined}
          >
            <span>Bar {index + 1}</span>
            <strong>{name}</strong>
            <div className="labJamDots" aria-hidden="true">
              {Array.from({ length: groove.beats }, (_, slot) => (
                <i
                  key={slot}
                  className={
                    loop.playing &&
                    index === bar &&
                    beat % groove.beats === slot
                      ? "active"
                      : ""
                  }
                />
              ))}
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

const experiments = [
  {
    id: "subdivisions",
    title: "Rhythm",
    icon: Activity,
    Panel: Subdivisions,
    drill: "subdivision-switch",
    action: "Practise subdivisions in Studio",
  },
  {
    id: "fretboard",
    title: "Fretboard",
    icon: Guitar,
    Panel: Fretboard,
    drill: "octave-finder",
    action: "Practise octaves in Studio",
  },
  {
    id: "ear",
    title: "Ear training",
    icon: AudioLines,
    Panel: EarTraining,
    drill: "chord-tone-targets",
    action: "Play chord tones in Studio",
  },
  {
    id: "jam",
    title: "Jam room",
    icon: Drum,
    Panel: JamRoom,
    drill: "blues-answer",
    action: "Try a blues response in Studio",
  },
];

export function PracticeLab({ onStudio }: { onStudio: (id: string) => void }) {
  const [active, setActive] = useState(0);
  const tabs = useRef<HTMLDivElement>(null);
  const { id, Panel } = experiments[active];

  function handleKeys(event: React.KeyboardEvent) {
    const last = experiments.length - 1;
    const positions = {
      ArrowLeft: active === 0 ? last : active - 1,
      ArrowRight: active === last ? 0 : active + 1,
      Home: 0,
      End: last,
    };
    const next = positions[event.key as keyof typeof positions];
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
    tabs.current?.querySelectorAll("button")[next].focus();
  }

  return (
    <section className="learningSection" aria-labelledby="practice-lab">
      <h2 id="practice-lab" tabIndex={-1}>
        Practice lab
      </h2>
      <div className="labWorkbench">
        <div
          className="labTabs"
          ref={tabs}
          aria-label="Practice experiments"
          role="tablist"
          onKeyDown={handleKeys}
        >
          {experiments.map(({ id: item, title, icon: Icon }, index) => (
            <button
              type="button"
              key={item}
              role="tab"
              id={`experiment-${item}`}
              aria-selected={index === active}
              aria-controls={`experiment-panel-${item}`}
              tabIndex={index === active ? 0 : -1}
              onClick={() => setActive(index)}
            >
              <Icon size={18} aria-hidden="true" /> {title}
            </button>
          ))}
        </div>
        {experiments.map(({ id: item, drill, action }) => (
          <div
            key={item}
            className="labPanel"
            role="tabpanel"
            id={`experiment-panel-${item}`}
            aria-labelledby={`experiment-${item}`}
            hidden={id !== item}
          >
            {id === item && (
              <>
                <Panel />
                <button
                  type="button"
                  className="labStudioLink"
                  onClick={() => onStudio(drill)}
                >
                  {action} <ArrowRight size={15} aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
