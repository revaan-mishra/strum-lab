import React, { useEffect } from "react";
import { X } from "lucide-react";
import { useSaved, $ } from "./shared";

type Tip = { id: string; text: React.ReactNode; tune?: boolean };

// One short line the first time something appears. Never a tour.
export function Tips({
  numbers,
  strums,
  capo,
  cues,
  tune,
  quiet,
  point,
}: {
  numbers: boolean;
  strums: boolean;
  capo: number;
  cues: boolean;
  tune: () => void;
  quiet: boolean;
  point: (id: string) => void;
}) {
  const [seen, setSeen] = useSaved("sl-tips", [] as string[]);
  const tips: Tip[] = [
    {
      id: "tune",
      tune: true,
      text: (
        <>
          <b>Tune up first.</b> Even the right notes sound wrong on a guitar
          that is out of tune.
        </>
      ),
    },
    ...(capo
      ? [
          {
            id: "capo",
            text: (
              <>
                <b>This song uses a capo.</b> Clamp it just behind fret {capo}.
                Every fret number is then counted from the capo.
              </>
            ),
          },
        ]
      : []),
    ...(cues
      ? [
          {
            id: "fingers",
            text: (
              <>
                <b>Numbers on the neck are your fingers:</b> 1 index, 2 middle,
                3 ring, 4 little. Gold is now, green is next.
              </>
            ),
          },
        ]
      : []),
    ...(numbers
      ? [
          {
            id: "tab",
            text: (
              <>
                <b>Each line below is a string,</b> with the thinnest on top.
                The number is the fret to press. 0 means don’t press anything.
              </>
            ),
          },
        ]
      : []),
    ...(strums
      ? [
          {
            id: "strum",
            text: (
              <>
                <b>↓ strum toward the floor, ↑ strum back up.</b> On a faded
                arrow, move your hand but miss the strings.
              </>
            ),
          },
        ]
      : []),
  ];
  const tip = tips.find((t) => !seen.includes(t.id));
  // The part of the screen this is about gets an outline.
  useEffect(() => {
    point(tip?.id || "");
    return () => point("");
  }, [tip?.id]);
  if (!tip) return null;
  const done = () => setSeen([...seen, tip.id]);
  return (
    <div className={"tip" + (quiet ? " quiet" : "")} role="note">
      <p>{tip.text}</p>
      {tip.tune && (
        <button
          className="outline"
          onClick={() => {
            done();
            tune();
          }}
        >
          Open tuner
        </button>
      )}
      <button onClick={done}>{tip.tune ? "It’s in tune" : "Got it"}</button>
    </div>
  );
}

const rows: [React.ReactNode, string, string][] = [
  [
    <i className="now" />,
    "Gold",
    "Play this now. The string to pick is gold too.",
  ],
  [
    <i className="next" />,
    "Green ring",
    "This comes next, so get ready for it.",
  ],
  [
    <b className="finger">2</b>,
    "Number on the neck",
    "The finger to use: 1 index, 2 middle, 3 ring, 4 little.",
  ],
  [
    <b className="open">○</b>,
    "Small circle at the end of the neck",
    "An open string. Play it without pressing a fret.",
  ],
  [
    <span className="miniTab">
      <s>e</s>
      <s>
        B<u>3</u>
      </s>
      <s>G</s>
    </span>,
    "Tab lines",
    "Each line is a string. The top line is the thinnest string, the bottom line the thickest.",
  ],
  [
    <b className="fret">3</b>,
    "Number in the tab",
    "The fret to press on that string. 0 means open.",
  ],
  [
    <b>×</b>,
    "Cross",
    "A muted hit. Touch the strings so they click instead of ring.",
  ],
  [<b>↓ ↑</b>, "Arrows", "Strum down toward the floor, or back up."],
  [
    <b className="faded">↑</b>,
    "Faded arrow",
    "Keep your hand moving, but miss the strings.",
  ],
  [
    <b>1 &amp; 2 &amp;</b>,
    "Counting",
    "Numbers are the beats. Say “and” halfway between them.",
  ],
  [
    <b>⌒ / ↗</b>,
    "Marks above the tab",
    "⌒ hammer-on or pull-off, / slide, ↗ bend, ∿ vibrato, PM palm mute.",
  ],
];

export function Guide() {
  return (
    <dialog id="guide" aria-label="How to read this screen">
      <div className="row">
        <h3>How to read this screen</h3>
        <button aria-label="Close guide" onClick={() => $("guide").close()}>
          <X />
        </button>
      </div>
      <dl className="guideList">
        {rows.map(([mark, name, text]) => (
          <div key={name}>
            <span aria-hidden>{mark}</span>
            <dt>{name}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      <p>
        Tap any step in the tab to hear it. Shift-click another step to loop
        everything in between. Space plays and pauses.
      </p>
    </dialog>
  );
}
