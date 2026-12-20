import React, { useState, useEffect, useRef } from "react";
import { Search, ArrowUpRight, Play, ChevronRight } from "lucide-react";
import { timeline } from "./engine";
export function Online({ query, search, open, edit }: any) {
  const [rows, set] = useState<any[]>([]),
    [status, msg] = useState(""),
    [hit, choose] = useState<any>(),
    [busy, wait] = useState(false);
  const pending = useRef<AbortController>();
  useEffect(() => () => pending.current?.abort(), []);
  async function load(item?: any) {
    const q = query.trim();
    if (q.length < 2) return msg("Enter a song or artist first.");
    pending.current?.abort();
    const req = (pending.current = new AbortController());
    wait(true);
    choose(null);
    msg(item ? "Reading this arrangement…" : "Looking for tabs and chords…");
    if (!item) set([]);
    try {
      const res = await fetch(
        (item ? "/chart?q=" : "/search?q=") +
          encodeURIComponent(item?.slug || q),
        { signal: req.signal, headers: { "X-Strum": "local" } },
      );
      const data = await res.json();
      if (data.error) throw Error(data.error);
      if (!item) {
        set(data);
        msg(data.length ? "" : "No matching charts. Try just the song title.");
        return;
      }
      const tokens = data.chords.map((v: string) =>
        v.replaceAll("♯", "#").replaceAll("♭", "b"),
      );
      const text =
        (item.kind !== "chords" && data.tab) || tokens.join(" ") || data.tab;
      if (!text)
        throw Error(
          "This version needs the original notation. Open the source or choose another version.",
        );
      const s = {
        name: item.title + " · " + item.version,
        by: "Chords & Tabs",
        text,
        unit: text.includes("|") ? 0.5 : 4,
        speed: 80,
        link: item.url,
        capo: data.capo,
      };
      let warning = "";
      try {
        timeline(s);
      } catch (e) {
        warning = e.message;
      }
      choose({ s, warning });
      msg("");
    } catch (e) {
      if (!req.signal.aborted) msg(e.message);
    } finally {
      if (!req.signal.aborted) wait(false);
    }
  }
  const desktop = location.hostname === "127.0.0.1";
  return (
    <>
      <form
        className="find online"
        onSubmit={(e) => {
          e.preventDefault();
          if (desktop && !busy) load();
        }}
      >
        <Search size={19} />
        <input
          type="search"
          aria-label="Song or artist"
          value={query}
          onChange={(e) => {
            pending.current?.abort();
            wait(false);
            set([]);
            choose(null);
            msg("");
            search(e.target.value);
          }}
          placeholder={desktop ? "Song title or artist" : "Filter your library"}
        />
        {desktop && (
          <button
            className="primary"
            disabled={busy || query.trim().length < 2}
          >
            {busy ? "Searching…" : "Search online"}
          </button>
        )}
      </form>
      {status && <p role="status">{status}</p>}
      {hit && (
        <section className="panel">
          <h3>{hit.s.name}</h3>
          <p>
            {hit.s.text.slice(0, 95)}
            {hit.s.text.length > 95 ? "…" : ""}
          </p>
          <p>
            {hit.warning ||
              "Estimated rhythm · 80 BPM. Check the capo and any ornaments in the original."}
          </p>
          {!hit.warning && (
            <button className="primary" onClick={() => open(hit.s)}>
              <Play size={16} />
              Play now
            </button>
          )}
          <button onClick={() => edit(hit.s)}>Edit & save</button>
          <a target="_blank" rel="noreferrer" href={hit.s.link}>
            Source <ArrowUpRight size={14} />
          </a>
        </section>
      )}
      {rows.length > 0 && (
        <>
          <h3>Online versions</h3>
          <div className="versions">
            {rows.map((x) => (
              <div className="row" key={x.slug}>
                <button className="entry grow" onClick={() => load(x)}>
                  <span className="grow">
                    {x.title}
                    <em>
                      {x.kind} · {x.version} · Chords & Tabs
                    </em>
                  </span>
                  <ChevronRight size={16} />
                </button>
                <a
                  href={x.url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Original chart"
                >
                  <ArrowUpRight size={17} />
                </a>
              </div>
            ))}
          </div>
        </>
      )}
      {query && (
        <a
          target="_blank"
          rel="noreferrer"
          href={
            "https://www.google.com/search?q=" +
            encodeURIComponent(query + " guitar chords tabs blog")
          }
        >
          Search blogs & other sites <ArrowUpRight size={15} />
        </a>
      )}
    </>
  );
}
