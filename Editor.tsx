import { Pick } from "./Controls";
import React, { useState as state, useEffect as effect, useRef } from "react";

import { ArrowRight, Link, X, Upload } from "lucide-react";

import { timeline, scoreFile, draft } from "./engine";

import { blobDB } from "./storage";

import { RhythmEditor } from "./RhythmEditor";

import { audio, $, saveFile } from "./shared";
import { fetchScoreFile } from "./scoreLink";

export async function recognize(f: Blob) {
  if (location.hostname !== "127.0.0.1")
    throw Error(
      "This browser player cannot read a PDF or image directly. Paste the chords or tab into Chart, or choose a Guitar Pro, MusicXML or text file.",
    );
  const res = await fetch("/ocr", {
    method: "POST",
    headers: { "X-Strum": "local" },
    body: f,
  });
  if (!res.ok)
    throw Error("Could not read this page. Try a smaller, clearer crop.");
  return await res.text();
}
export function chordsFrom(s: string) {
  return s
    .split(/\s+|[|,]/)
    .filter((k) => Object.hasOwn(Songs.shapes, k))
    .join(" ");
}
export function Editor({ item, close, save }: any) {
  const [s, set] = state(item),
    [error, err] = state(""),
    [raw, text] = state(""),
    [mel, melody] = state(false),
    [busy, b] = state(false),
    [showScoreLink, setShowScoreLink] = state(Boolean(item.importURL)),
    [scoreLink, setScoreLink] = state(item.importURL || "");
  const linkRequest = useRef<AbortController | null>(null);
  const change = (v: any) => set((s: any) => ({ ...s, ...v }));
  effect(() => {
    $("editor").showModal();
    if (item.importURL) void openScoreLink();
    return () => linkRequest.current?.abort();
  }, []);
  async function load(f: File, sourceURL = "") {
    if (!f) return;
    b(true);
    err("");
    try {
      const name = s.name || f.name.replace(/\.[^.]+$/, "");
      if (/\.(gp[x345]?|musicxml|xml|mxl)$/i.test(f.name)) {
        const imported = await scoreFile(f);
        const sourceKey = "score-" + crypto.randomUUID();
        await blobDB(sourceKey, f);
        set({ ...imported, sourceKey, link: sourceURL || imported.link || "" });
        err(imported.importNotes);
      } else if (f.type.startsWith("image/") || /\.pdf$/i.test(f.name)) {
        const v = await recognize(f);
        text(v);
        set({
          name,
          text: chordsFrom(v) || "",
          speed: 80,
          unit: 4,
          by: "",
          meter: 4,
        });
        err(
          "Check the recognised chords against your sheet. Up to eight PDF pages.",
        );
      } else if (
        f.type.startsWith("audio/") ||
        /\.(mp3|m4a|wav|flac|ogg)$/i.test(f.name)
      ) {
        await audio.ready();
        const data = await audio.context.decodeAudioData(await f.arrayBuffer()),
          track = "audio" + Date.now();
        await blobDB(track, f);
        change({ name, track });
        const v = draft(data, mel);
        change(s.text.trim() ? { offset: v.offset } : v);
        err(
          "Audio attached. Check the pulse, first beat and draft before saving. A dash is a rest or unclear sound. Analysis uses up to 90 seconds.",
        );
      } else
        set({
          name,
          text: await f.text(),
          link: sourceURL,
          speed: 80,
          unit: 4,
          by: "",
          meter: 4,
        });
    } catch (e) {
      err(e.message);
    } finally {
      b(false);
    }
  }
  async function openScoreLink(event?: React.FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (busy || linkRequest.current) return;
    const request = new AbortController();
    linkRequest.current = request;
    b(true);
    err("");
    try {
      const file = await fetchScoreFile(scoreLink, request.signal);
      if (request.signal.aborted) return;
      setShowScoreLink(false);
      setScoreLink("");
      await load(file, scoreLink);
    } catch (e) {
      if (!request.signal.aborted) err(e.message);
    } finally {
      linkRequest.current = null;
      if (!request.signal.aborted) b(false);
    }
  }
  const field = (label: string, k: string, type = "text", step = 1) => (
    <label>
      {label}
      <input
        type={type}
        step={step}
        value={s[k] ?? ""}
        onChange={(e) =>
          change({ [k]: type === "number" ? +e.target.value : e.target.value })
        }
      />
    </label>
  );
  return (
    <dialog aria-label="Song arrangement" id="editor" onCancel={close}>
      <div className="row">
        <h3>{item.text ? "Edit arrangement" : "Add a song"}</h3>
        <button aria-label="Close arrangement" onClick={close}>
          <X />
        </button>
      </div>
      <p>
        Paste chords or tab below, or choose a Guitar Pro, MusicXML or text
        file. You can practice without an audio file.
      </p>
      <div className="tools wrap">
        <label className="btn">
          <Upload />
          {busy ? "Reading…" : "Choose a file"}
          <input
            type="file"
            accept={
              ".gp,.gp3,.gp4,.gp5,.gpx,.musicxml,.xml,.mxl,.txt,.cho,.chordpro,.tab,.crd,.pro,audio/*,.flac" +
              (location.hostname === "127.0.0.1" ? ",.pdf,image/*" : "")
            }
            hidden
            disabled={busy}
            onChange={(e) => load(e.target.files[0])}
          />
        </label>
        <button
          type="button"
          aria-expanded={showScoreLink}
          aria-controls="score-link-form"
          disabled={busy}
          onClick={() => setShowScoreLink(!showScoreLink)}
        >
          <Link size={16} /> Open score link
        </button>
        <label>
          <input type="checkbox" checked={mel} onChange={() => melody(!mel)} />{" "}
          Detect melody instead of chords
        </label>
      </div>
      <form
        id="score-link-form"
        hidden={!showScoreLink}
        onSubmit={openScoreLink}
      >
        {showScoreLink && (
          <>
            <label>
              Direct HTTPS file URL
              <input
                autoFocus
                type="url"
                placeholder="https://publisher.com/song.musicxml"
                required
                disabled={busy}
                value={scoreLink}
                onChange={(event) => setScoreLink(event.target.value)}
              />
            </label>
            <button type="submit" disabled={busy}>
              {busy ? "Opening…" : "Open link"}
            </button>
          </>
        )}
      </form>
      <div className="formgrid">
        {field("Song title", "name")}
        {field("Artist", "by")}
        {field("Tempo (BPM)", "speed", "number")}
        {field("Beats per chord", "unit", "number", 0.125)}
      </div>
      <label>
        Chart
        <textarea
          aria-label="Chart"
          rows={6}
          placeholder={"[Verse]\nG D Em C\n[Chorus]\nEm C G D"}
          value={s.text}
          onChange={(e) => {
            change({
              text: e.target.value,
              quality: undefined,
              parts: undefined,
              patterns: undefined,
              tempos: undefined,
              signatures: undefined,
              pickup: 0,
            });
            if (s.parts || s.patterns)
              err(
                "Text changes reset the arranged rhythm. Close without saving to keep it.",
              );
          }}
        />
      </label>
      <details>
        <summary>Chart help & supported chords</summary>
        <p>
          Use G/2 for two beats, 1:3 for high e at fret 3, 1:3+2:3 for
          simultaneous notes, or paste six plain tab lines, high e first. ASCII
          tab uses one step per attack. Put section titles on separate lines.
          Use ~slide, ~hammer or ~pull after a note.
        </p>
        <p>{Object.keys(Songs.shapes).join(" · ")}</p>
      </details>
      {raw && <textarea readOnly value={raw} rows={5} />}
      <div className="formgrid">
        {field("Capo", "capo", "number")}
        <label>
          Beat unit
          <Pick
            value={s.denominator || 4}
            onChange={(e) => change({ denominator: +e.target.value })}
          >
            {[1, 2, 4, 8, 16, 32].map((n) => (
              <option key={n} value={n}>
                1/{n}
              </option>
            ))}
          </Pick>
        </label>
        {field("Pickup (ticks)", "pickup", "number")}
        {field("Beats per bar", "meter", "number")}
        <label>
          Tuning
          <Pick
            value={s.tuning || "Standard"}
            onChange={(e) =>
              change({ tuning: e.target.value, offsets: undefined })
            }
          >
            {s.tuning && !["Standard", "Drop D"].includes(s.tuning) && (
              <option>{s.tuning}</option>
            )}
            <option>Standard</option>
            <option>Drop D</option>
          </Pick>
        </label>
        {field("Difficulty", "level")}
        {field("Tutorial URL", "link", "url")}
        {field("First beat (sec)", "offset", "number", 0.01)}
      </div>
      <RhythmEditor song={s} change={change} err={err} />
      {!s.parts && (
        <label>
          Rhythm per chord
          <input
            placeholder="d-du-udu d--ud--u"
            value={s.patterns?.join(" ") || ""}
            onChange={(e) =>
              change({
                patterns: e.target.value
                  ? e.target.value.toLowerCase().split(" ")
                  : undefined,
                fitPattern: true,
                quality: e.target.value ? "Rhythm study" : "Chord sketch",
              })
            }
          />
          <small>
            One group per chord. d down · u up · x mute · – silent. Use a hyphen
            for silence. One quarter note is 960 ticks.
          </small>
        </label>
      )}
      {s.sourceKey && (
        <button
          onClick={async () => {
            const f = await blobDB(s.sourceKey);
            if (f) saveFile(s.sourceName || "original", f);
            else err("Original file unavailable in this browser.");
          }}
        >
          Download original score
        </button>
      )}
      {s.track && (
        <button onClick={() => change({ track: undefined })}>
          Detach audio
        </button>
      )}
      {error && (
        <p className="gold" role="status">
          {error}
        </p>
      )}
      <button
        className="primary"
        disabled={busy}
        onClick={() => {
          try {
            const cleaned = {
              ...s,
              by: s.by || "My arrangements",
              patterns: s.patterns?.filter(Boolean),
            };
            if (
              cleaned.patterns &&
              cleaned.patterns.length !== timeline(cleaned).events.length
            )
              throw Error("Enter a rhythm group for each step.");
            save(cleaned);
          } catch (e) {
            err(e.message);
          }
        }}
      >
        Save & play <ArrowRight size={16} />
      </button>
    </dialog>
  );
}
