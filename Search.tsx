import React, { useState, useEffect, useRef } from "react";
import { Search, ArrowUpRight, Play, ChevronRight } from "lucide-react";
import { Song, identity, timeline } from "./engine";
import { matchingRecording, normalizeSongText } from "./discovery";
import { scoreLinkURL } from "./scoreLink";
type SongMatch = { trackId: number; trackName: string; artistName: string };
const localServer = ["127.0.0.1", "localhost", "[::1]"].includes(
  location.hostname,
);

type OnlineProps = {
  query: string;
  search: (value: string) => void;
  open: (song: Song) => void;
  edit: (song: Song & { importURL?: string }) => void;
  playable: Song[];
  children: React.ReactNode;
};
export function Online({
  query,
  search,
  open,
  edit,
  playable,
  children,
}: OnlineProps) {
  const [rows, set] = useState<any[]>([]),
    [status, msg] = useState(""),
    [hit, choose] = useState<any>(),
    [busy, wait] = useState(false),
    [submitted, setSubmitted] = useState(query.trim()),
    [songMatches, setSongMatches] = useState<SongMatch[]>([]),
    [match, setMatch] = useState<SongMatch>(),
    [findingSongs, setFindingSongs] = useState(false),
    [quick, setQuick] = useState("");
  useEffect(() => {
    setSongMatches([]);
    setMatch(undefined);
    if (localServer || submitted.length < 2) {
      setFindingSongs(false);
      return;
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setFindingSongs(false);
    }, 5000);
    const url = new URL("https://itunes.apple.com/search");
    url.search = new URLSearchParams({
      term: submitted,
      entity: "song",
      limit: "12",
    }).toString();
    setFindingSongs(true);
    fetch(url, { signal: controller.signal, referrerPolicy: "no-referrer" })
      .then(async (res) => {
        if (!res.ok) return;
        const { results } = await res.json();
        if (!Array.isArray(results) || controller.signal.aborted) return;
        const names = new Set<string>();
        const unique = results.filter((item: SongMatch) => {
          if (
            typeof item.trackName !== "string" ||
            typeof item.artistName !== "string"
          )
            return false;
          const name = [item.trackName, item.artistName]
            .map(normalizeSongText)
            .join("|");
          if (names.has(name)) return false;
          names.add(name);
          return true;
        });
        setSongMatches(unique.slice(0, 5));
      })
      .catch(() => {})
      .finally(() => {
        window.clearTimeout(timeout);
        if (!controller.signal.aborted) setFindingSongs(false);
      });
    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [submitted]);
  const pending = useRef<AbortController>();
  useEffect(() => {
    if (localServer && query.trim().length >= 2) void load();
    return () => pending.current?.abort();
  }, []);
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
      if (!res.headers.get("content-type")?.includes("application/json")) {
        throw Error("In-app charts are unavailable. Try a chart site below.");
      }
      const data = await res.json();
      if (data.error) throw Error(data.error);
      if (!res.ok)
        throw Error("In-app charts are unavailable. Try a chart site below.");
      if (!item) {
        set(data);
        msg(data.length ? "" : "No matching charts. Try just the song title.");
        if (data.length === 1) void load(data[0]);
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
  function quickImport() {
    const value = quick.trim();
    if (!value || busy) return;
    const base = {
      name: match?.trackName || submitted || query.trim() || "Imported chart",
      by: match?.artistName || "",
      speed: 80,
      unit: 4,
      meter: 4,
      text: "",
    };
    if (/^https?:\/\//i.test(value)) {
      try {
        scoreLinkURL(value);
        edit({ ...base, importURL: value });
      } catch (error) {
        msg(
          error.message +
            " For a chart webpage, copy its visible chords or tab into this box, or download its score file.",
        );
      }
      return;
    }
    if (value.length > 100000)
      return msg("Paste a chart under 100,000 characters.");
    const song = { ...base, text: value, unit: value.includes("|") ? 0.5 : 4 };
    let warning = "";
    try {
      timeline(song);
    } catch (error) {
      warning = error.message;
    }
    choose({ s: song, warning });
    msg("");
  }
  const chartQuery = match
    ? `${match.trackName} ${match.artistName}`
    : submitted;
  const terms = encodeURIComponent(chartQuery);
  return (
    <>
      <section className="panel songLookup" aria-label="Find guitar charts">
        <h2>Find guitar chords and tabs</h2>
        <form
          className="find online"
          onSubmit={(e) => {
            e.preventDefault();
            if (busy || query.trim().length < 2) return;
            setSubmitted(query.trim());
            if (localServer) void load();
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
              setSubmitted("");
              choose(null);
              msg("");
              search(e.target.value);
            }}
            placeholder="Song title or artist"
          />
          <button
            className="primary"
            disabled={busy || query.trim().length < 2}
          >
            {busy ? "Searching…" : "Search online"}
          </button>
        </form>
        <details open={!submitted}>
          <summary>Quick import · paste a chart or score link</summary>
          <label>
            Chords, text tab, ChordPro, or a direct HTTPS score file link
            <textarea
              rows={3}
              value={quick}
              onChange={(event) => setQuick(event.target.value)}
              placeholder={"G D Em C\nOr https://publisher.com/song.musicxml"}
              aria-label="Quick chart import"
            />
          </label>
          <div className="tools wrap">
            <button
              className="primary"
              disabled={busy || !quick.trim()}
              onClick={quickImport}
            >
              Prepare chart
            </button>
            <button
              onClick={() =>
                edit({
                  name: match?.trackName || query.trim(),
                  by: match?.artistName || "",
                  text: "",
                  speed: 80,
                  unit: 4,
                  meter: 4,
                })
              }
            >
              Choose a score file
            </button>
          </div>
          <p>
            Use your own charts or material you have permission to import. Links
            need a direct, publicly downloadable file; some providers require
            downloading it first.
          </p>
        </details>
      </section>
      {children}
      <section
        className="panel songLookup"
        aria-label="Online chart sources and import"
      >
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
                "Practice preview · estimated rhythm at 80 BPM. Check notes, capo and ornaments against your source."}
            </p>
            {!hit.warning && (
              <button className="primary" onClick={() => open(hit.s)}>
                <Play size={16} />
                Play now
              </button>
            )}
            <button onClick={() => edit(hit.s)}>Edit & save</button>
            {hit.s.link && (
              <a target="_blank" rel="noreferrer" href={hit.s.link}>
                Source <ArrowUpRight size={14} />
              </a>
            )}
          </section>
        )}
        {rows.length > 0 && (
          <>
            <h3>Online versions · preview before playing</h3>
            <p>
              Imported chord order and simplified tab use estimated timing. The
              source may include techniques this preview cannot reproduce.
            </p>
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
        {findingSongs && (
          <p role="status">Looking up song titles and artists…</p>
        )}
        {songMatches.length > 0 && (
          <div className="songSources">
            <h3>iTunes song matches</h3>
            <div className="versions">
              {songMatches.map((item) => {
                const arrangements = matchingRecording(
                  playable,
                  item.trackName,
                  item.artistName,
                );
                return (
                  <div className="recordingMatch" key={item.trackId}>
                    <button
                      aria-pressed={match?.trackId === item.trackId}
                      title="Use this title and artist on chart sites"
                      onClick={() => setMatch(item)}
                    >
                      {item.trackName} · {item.artistName}
                    </button>
                    {arrangements.map((song, index) => (
                      <button
                        className="primary"
                        key={identity(song)}
                        onClick={() => open(song)}
                      >
                        <Play size={15} />
                        Play {song.name}
                        {arrangements.length > 1 &&
                          ` · ${song.speed} BPM${song.capo ? ` · Capo ${song.capo}` : ""} · Version ${index + 1}`}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {submitted.length >= 2 && (
          <div className="songSources">
            <p>Find “{chartQuery}” on a chart site</p>
            <div className="tools wrap">
              <a
                target="_blank"
                rel="noreferrer"
                href={`https://www.songsterr.com/?pattern=${terms}`}
              >
                Songsterr <ArrowUpRight size={15} />
              </a>
              <a
                target="_blank"
                rel="noreferrer"
                href={`https://www.ultimate-guitar.com/search.php?search_type=title&value=${terms}`}
              >
                Ultimate Guitar <ArrowUpRight size={15} />
              </a>
              <a
                target="_blank"
                rel="noreferrer"
                href={`https://www.google.com/search?q=${encodeURIComponent(chartQuery + " guitar chords tabs")}`}
              >
                More chart sites <ArrowUpRight size={15} />
              </a>
            </div>
          </div>
        )}
        <p className="songLookupImport">
          Paste chords or text tab, or import Guitar Pro or MusicXML to practice
          in Studio. Audio is optional.
        </p>
        <div className="tools wrap">
          <button
            onClick={() =>
              edit({
                name: match?.trackName || submitted || query.trim(),
                by: match?.artistName || "",
                text: "",
                speed: 80,
                unit: 4,
                meter: 4,
              })
            }
          >
            Paste or import a chart
          </button>
          <a
            target="_blank"
            rel="noreferrer"
            href="https://guitarnotation.com/formats/musicxml"
          >
            Free public-domain scores (MusicXML) <ArrowUpRight size={15} />
          </a>
        </div>
      </section>
    </>
  );
}

// Search the optional loopback corpus by metadata; load only the selected score.
export function LocalCorpus({
  query,
  open,
  saved,
  browse = false,
}: {
  query: string;
  open: (song: Song) => void;
  saved: Song[];
  browse?: boolean;
}) {
  const [result, setResult] = useState<{ total: number; songs: any[] }>({
    total: 0,
    songs: [],
  });
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState("");
  const request = useRef<AbortController>();
  useEffect(() => {
    if (location.hostname !== "127.0.0.1" || (!browse && !query.trim())) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/corpus?q=${encodeURIComponent(query.trim())}`,
          { headers: { "X-Strum": "local" }, signal: controller.signal },
        );
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!Array.isArray(data.songs) || !Number.isInteger(data.total))
          throw Error();
        if (!controller.signal.aborted) {
          setResult(data);
          setStatus("");
        }
      } catch {
        if (!controller.signal.aborted) {
          setResult({ total: 0, songs: [] });
          setStatus("");
        }
      }
    }, 250);
    return () => {
      controller.abort();
      clearTimeout(timer);
      setResult({ total: 0, songs: [] });
    };
  }, [query, browse]);
  useEffect(() => () => request.current?.abort(), []);
  if (
    location.hostname !== "127.0.0.1" ||
    (!browse && !query.trim()) ||
    (!result.total && !status)
  )
    return null;
  const ids = new Set(saved.map((song) => song.id).filter(Boolean));
  const rows = result.songs.filter((song) => !ids.has(song.id));
  async function load(id: string) {
    request.current?.abort();
    const controller = (request.current = new AbortController());
    setLoading(id);
    setStatus("Opening local arrangement…");
    try {
      const response = await fetch(
        `/corpus-song?id=${encodeURIComponent(id)}`,
        { headers: { "X-Strum": "local" }, signal: controller.signal },
      );
      const song = await response.json();
      if (!response.ok || song.error)
        throw Error(song.error || "Could not open this local arrangement.");
      timeline(song);
      if (!controller.signal.aborted) {
        setStatus("");
        open(song);
      }
    } catch (error) {
      if (!controller.signal.aborted) setStatus(error.message);
    } finally {
      if (!controller.signal.aborted) setLoading("");
    }
  }
  return (
    <section className="panel" aria-label="Local chart corpus">
      <h3>
        Local chart corpus <small>{result.total} matches</small>
      </h3>
      <p>
        Searches your prepared collection on this computer. PDF sketches need
        checking against the source; timing may be estimated.
      </p>
      {status && <p role="status">{status}</p>}
      {rows.map((song) => (
        <div className="row line" key={song.id}>
          <button
            className="entry grow"
            disabled={Boolean(loading)}
            onClick={() => load(song.id)}
          >
            <span className="grow">
              {song.name}
              <em>
                {song.by || "Unknown artist"} · Local ·{" "}
                {song.quality || "Practice arrangement"}
                {song.speed ? ` · ${song.speed} BPM` : ""}
              </em>
            </span>
            <Play size={17} />
          </button>
        </div>
      ))}
      {result.total > result.songs.length && (
        <p>
          Showing {result.songs.length} metadata matches. Add a title or artist
          to narrow the collection.
        </p>
      )}
      {!rows.length && (
        <p>These matches are already in your saved arrangements.</p>
      )}
    </section>
  );
}
