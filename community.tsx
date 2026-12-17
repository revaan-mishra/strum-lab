import React, { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";
import { timeline, blobDB, catalog } from "./engine";
import { ArrowRight, LockKeyhole, Play } from "lucide-react";
const config = (window as any).STRUM_COMMUNITY;
const db =
  config?.url && config?.anon ? createClient(config.url, config.anon) : null;
// Only a reviewed chart and the explicitly selected take can leave the browser.
function chart(s: any) {
  return {
    name: s.name,
    by: "Community",
    text: s.text,
    unit: s.unit,
    speed: s.speed,
    meter: s.meter || 4,
    capo: s.capo || 0,
    tuning: s.tuning || "Standard",
    version: s.version || 1,
  };
}
export default function Community({ songs, history, open, store, say }: any) {
  const [uid, U] = useState(""),
    [email, E] = useState(""),
    [password, P] = useState(""),
    [items, A] = useState<any[]>([]),
    [posts, B] = useState<any[]>([]),
    [notes, N] = useState<any[]>([]),
    [sel, S] = useState(0),
    [idx, I] = useState(0),
    [friend, F] = useState(""),
    [ok, K] = useState(false),
    [busy, Y] = useState(false),
    [clip, V] = useState<any>(null),
    [beat, H] = useState(1),
    [comment, C] = useState("");
  const takes = history.filter((h: any) => h.key);
  async function guard(fn: any) {
    if (busy) return;
    try {
      Y(true);
      await fn();
    } catch (e) {
      say(e.message || "Could not connect.");
    } finally {
      Y(false);
    }
  }
  async function call(q: any) {
    const { data, error } = await q;
    if (error) throw error;
    return data;
  }
  async function refresh() {
    const user = (await call(db.auth.getSession())).session?.user;
    U(user?.id || "");
    if (!user) {
      A([]);
      B([]);
      N([]);
      return;
    }
    A(
      await call(
        db.from("sl_takes").select("*").order("created", { ascending: false }),
      ),
    );
    B(
      await call(
        db.from("sl_posts").select("*").order("created", { ascending: false }),
      ),
    );
    N(await call(db.from("sl_comments").select("*").order("created")));
  }
  useEffect(() => {
    if (db) guard(refresh);
  }, []);
  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip.url);
    },
    [clip],
  );
  const shared = songs[sel],
    take = takes[idx];
  async function invite() {
    if (!ok || !take || friend === uid)
      throw Error("Select your own original take and another member.");
    const audio = await blobDB(take.key);
    if (!audio || audio.size > 15000000)
      throw Error("Choose a local recording under 15 MB.");
    const id = crypto.randomUUID(),
      path = uid + "/" + id;
    await call(
      db.storage
        .from("sl-private")
        .upload(path, audio, { contentType: audio.type.split(";")[0] }),
    );
    try {
      await call(
        db.from("sl_takes").insert({
          id,
          recipient: friend.trim(),
          chart: chart(take.song),
          bpm: take.bpm,
          first_event: take.lo,
          last_event: take.hi,
        }),
      );
    } catch (e) {
      await db.storage.from("sl-private").remove([path]);
      throw e;
    }
    K(false);
    await refresh();
    say("Shared with this member only.");
  }
  function practice(t: any, b: number) {
    const events = timeline(t.chart).events;
    const at = events[t.first_event].tick + (b - 1) * 960;
    const i = events.findLastIndex((e) => e.tick <= at);
    open(t.chart, {
      mode: "Follow",
      lo: Math.max(t.first_event, i - 1),
      hi: Math.min(i, t.last_event),
      loop: true,
    });
  }
  return (
    <>
      <div className="heading">
        <h1>Community</h1>
      </div>
      <Exchange history={history} open={open} say={say} />
      {!db && (
        <>
          <div className="panel">
            <h3>
              <LockKeyhole size={19} /> Private on this Mac
            </h3>
            <p>
              Online sharing is off. You can still exchange files privately or
              play an original exercise.
            </p>
          </div>
          <h3>Original exercises</h3>
          {catalog
            .filter((s) => s.by.startsWith("Strum Lab"))
            .map((s) => (
              <button className="entry" key={s.name} onClick={() => open(s)}>
                <Play size={16} />
                {s.name}
                <ArrowRight size={17} />
              </button>
            ))}
        </>
      )}
      {db && !uid && (
        <section className="panel">
          <h3>Member sign in</h3>
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => E(e.target.value)}
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => P(e.target.value)}
            />
          </label>
          <button
            className="primary"
            onClick={() =>
              guard(async () => {
                await call(db.auth.signInWithPassword({ email, password }));
                await refresh();
              })
            }
          >
            Sign in
          </button>
          <button
            onClick={() =>
              guard(async () => {
                await call(db.auth.signUp({ email, password }));
                say("Check your inbox for confirmation.");
                await refresh();
              })
            }
          >
            Join pilot
          </button>
        </section>
      )}
      {uid && (
        <>
          <div className="row wrap">
            <p>My member ID · {uid}</p>
            <button onClick={() => guard(refresh)}>Refresh</button>
            <button
              onClick={() =>
                guard(async () => {
                  await db.auth.signOut();
                  V(null);
                  await refresh();
                })
              }
            >
              Sign out
            </button>
          </div>
          <section className="panel">
            <h3>Share your own work</h3>
            <p>
              Public posts include the title and chart. Private invitations
              include the chart and microphone audio. Any background sound
              captured by your microphone will be included.
            </p>
            <label>
              <input type="checkbox" checked={ok} onChange={() => K(!ok)} /> I
              created this material and have the right to share it.
            </label>
            {shared && (
              <>
                <select
                  value={sel}
                  onChange={(e) => {
                    S(+e.target.value);
                    K(false);
                  }}
                >
                  {songs.map((x: any, i: number) => (
                    <option key={i} value={i}>
                      {x.name}
                    </option>
                  ))}
                </select>
                <button
                  disabled={!ok || busy}
                  onClick={() =>
                    guard(async () => {
                      await call(
                        db.from("sl_posts").insert({ chart: chart(shared) }),
                      );
                      K(false);
                      say("Submitted for moderator review.");
                      await refresh();
                    })
                  }
                >
                  Submit exercise
                </button>
              </>
            )}
            {take && (
              <>
                <label>
                  Private take
                  <select
                    value={idx}
                    onChange={(e) => {
                      I(+e.target.value);
                      K(false);
                    }}
                  >
                    {takes.map((t: any, i: number) => (
                      <option key={i} value={i}>
                        {t.song.name} · {new Date(t.id).toLocaleString()}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Recipient member ID
                  <input value={friend} onChange={(e) => F(e.target.value)} />
                </label>
                <button
                  className="primary"
                  disabled={!ok || busy}
                  onClick={() => guard(invite)}
                >
                  Share privately
                </button>
              </>
            )}
          </section>
          <h3>Private feedback</h3>
          {items.map((t) => (
            <section className="panel" key={t.id}>
              <h3>
                {t.chart.name} · {Math.round(t.bpm)} BPM
              </h3>
              <p>
                {t.owner === uid ? "Sent to " + t.recipient : "From " + t.owner}
              </p>
              <button
                onClick={() =>
                  guard(async () => {
                    const a = await call(
                      db.storage
                        .from("sl-private")
                        .download(t.owner + "/" + t.id),
                    );
                    V({ id: t.id, url: URL.createObjectURL(a) });
                  })
                }
              >
                Listen & comment
              </button>
              {t.owner === uid && (
                <button
                  onClick={() =>
                    guard(async () => {
                      await call(db.from("sl_takes").delete().eq("id", t.id));
                      V(null);
                      await refresh();
                      await call(
                        db.storage
                          .from("sl-private")
                          .remove([uid + "/" + t.id]),
                      );
                    })
                  }
                >
                  Revoke & delete
                </button>
              )}
              {clip?.id === t.id && (
                <>
                  <audio controls src={clip.url} />
                  <label>
                    Beat in passage
                    <input
                      type="number"
                      min="1"
                      value={beat}
                      onChange={(e) => H(+e.target.value)}
                    />
                  </label>
                  <textarea
                    value={comment}
                    maxLength={800}
                    onChange={(e) => C(e.target.value)}
                    placeholder="What helped you play this change?"
                  />
                  <button
                    disabled={!comment.trim()}
                    onClick={() =>
                      guard(async () => {
                        const ev = timeline(t.chart).events;
                        const span =
                          ev[t.last_event].tick +
                          ev[t.last_event].duration -
                          ev[t.first_event].tick;
                        if (beat < 1 || (beat - 1) * 960 >= span)
                          throw Error("Choose a beat inside this passage.");
                        await call(
                          db
                            .from("sl_comments")
                            .insert({ take: t.id, beat, body: comment }),
                        );
                        C("");
                        await refresh();
                      })
                    }
                  >
                    Comment
                  </button>
                </>
              )}
              {notes
                .filter((n) => n.take === t.id)
                .map((n) => (
                  <button
                    className="entry"
                    key={n.id}
                    onClick={() => practice(t, n.beat)}
                  >
                    Beat {n.beat} · {n.body} <ArrowRight />
                  </button>
                ))}
            </section>
          ))}
          <h3>Exercises</h3>
          {posts.map((p) => (
            <div className="row wrap line" key={p.id}>
              <span>
                {p.chart.name} · {p.approved ? "Published" : "In review"}
              </span>
              <button
                onClick={() =>
                  guard(() => open({ ...p.chart, track: undefined }))
                }
              >
                Play
              </button>
              <button
                onClick={() =>
                  guard(() =>
                    store({
                      ...chart(p.chart),
                      name: p.chart.name + " · " + p.id.slice(0, 6),
                    }),
                  )
                }
              >
                Save
              </button>
              {p.owner === uid ? (
                <button
                  onClick={() =>
                    guard(async () => {
                      await call(db.from("sl_posts").delete().eq("id", p.id));
                      await refresh();
                    })
                  }
                >
                  Remove
                </button>
              ) : (
                <button
                  onClick={() =>
                    guard(async () => {
                      await call(db.from("sl_reports").insert({ post: p.id }));
                      say("Reported for review.");
                    })
                  }
                >
                  Report
                </button>
              )}
            </div>
          ))}
        </>
      )}
    </>
  );
}
type Reply = { beat: number; body: string };
function download(obj: any, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(obj)], { type: "application/json" }),
  );
  a.download = name + ".strum";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function Exchange({ history, open, say }: any) {
  const takes = history.filter((v: any) => v.key);
  const [index, I] = useState(0),
    [data, D] = useState<any>(),
    [notes, N] = useState<Reply[]>([]),
    [beat, B] = useState(1),
    [text, T] = useState(""),
    [own, O] = useState(false),
    [url, U] = useState("");
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  const current = takes[index];
  async function pack() {
    try {
      if (!current || !own) return;
      const b = await blobDB(current.key);
      if (!b || b.size > 15000000)
        throw Error("Choose a recording under 15 MB in its original browser.");
      const f = new FileReader();
      f.onload = () =>
        download(
          {
            type: "sl.take.1",
            id: current.id,
            chart: chart(current.song),
            first: current.lo,
            last: current.hi,
            bpm: current.bpm,
            audio: f.result,
          },
          "Strum take",
        );
      f.readAsDataURL(b);
    } catch (e) {
      say(e.message);
    }
  }
  async function load(f: File) {
    try {
      if (!f || f.size > 22000000) throw Error("Choose a smaller Strum file.");
      const v = JSON.parse(await f.text());
      if (!Number.isSafeInteger(v.id)) throw Error("Invalid take number.");
      let obj: any,
        comments: Reply[] = [],
        audio: Blob;
      if (v.type === "sl.reply.1") {
        const t = takes.find((h: any) => h.id === v.id);
        if (!t)
          throw Error(
            "Open this reply in the browser holding the original take.",
          );
        obj = {
          chart: chart(t.song),
          id: t.id,
          first: t.lo,
          last: t.hi,
          bpm: t.bpm,
        };
        if (!Array.isArray(v.notes) || v.notes.length > 200)
          throw Error("Invalid comments.");
        comments = v.notes;
        audio = await blobDB(t.key);
      } else if (v.type === "sl.take.1") {
        if (
          typeof v.audio !== "string" ||
          !/^data:audio\/(?:wav|x-wav|webm|mp4|ogg|mpeg|x-m4a)(;codecs=[a-z0-9.,-]+)?;base64,/i.test(
            v.audio,
          )
        )
          throw Error("This audio format is unsupported.");
        const raw = atob(v.audio.split("base64,")[1]);
        audio = new Blob([Uint8Array.from(raw, (c) => c.charCodeAt(0))], {
          type: v.audio.slice(5, v.audio.indexOf(";")),
        });
        obj = {
          chart: chart(v.chart),
          id: v.id,
          first: v.first,
          last: v.last,
          bpm: v.bpm,
        };
      } else throw Error("Choose a Strum take or feedback file.");
      const ev = timeline(obj.chart).events;
      if (
        !Number.isInteger(obj.first) ||
        !Number.isInteger(obj.last) ||
        !ev[obj.first] ||
        !ev[obj.last] ||
        obj.first > obj.last ||
        !Number.isFinite(obj.bpm)
      )
        throw Error("Invalid passage.");
      obj.span = Math.ceil(
        (ev[obj.last].tick + ev[obj.last].duration - ev[obj.first].tick) / 960,
      );
      if (
        comments.some(
          (n) =>
            !Number.isInteger(n.beat) ||
            n.beat < 1 ||
            n.beat > obj.span ||
            typeof n.body !== "string" ||
            n.body.length > 800,
        )
      )
        throw Error("Invalid feedback.");
      D(obj);
      N(comments);
      U(audio ? URL.createObjectURL(audio) : "");
      B(1);
      T("");
    } catch (e) {
      say(e.message);
    }
  }
  function revisit(n: Reply) {
    const ev = timeline(data.chart).events,
      i = ev.findLastIndex(
        (e) => e.tick <= ev[data.first].tick + (n.beat - 1) * 960,
      );
    open(data.chart, {
      mode: "Follow",
      lo: Math.max(data.first, i - 1),
      hi: Math.min(i, data.last),
      loop: true,
    });
  }
  return (
    <section className="panel">
      <h3>Exchange feedback by file</h3>
      <p>
        Send one original performance to someone you trust. They can open it
        here and return beat-by-beat comments. Downloaded copies can’t be
        revoked.
      </p>
      {current ? (
        <>
          <label>
            Recording
            <select
              value={index}
              onChange={(e) => {
                I(+e.target.value);
                O(false);
              }}
            >
              {takes.map((h: any, i: number) => (
                <option value={i} key={i}>
                  {h.song.name} · {new Date(h.id).toLocaleString()}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input type="checkbox" checked={own} onChange={() => O(!own)} /> I
            can share this chart and everything audible in this recording.
          </label>
          <button className="outline" disabled={!own} onClick={pack}>
            Export selected take
          </button>
        </>
      ) : (
        <p>Record in Studio to export a take.</p>
      )}
      <label className="btn">
        Open take or reply
        <input
          hidden
          type="file"
          accept=".strum"
          onChange={(e) => {
            if (e.target.files?.length) load(e.target.files[0]);
            e.target.value = "";
          }}
        />
      </label>
      {data && (
        <>
          <h3>{data.chart.name}</h3>
          <p>
            {data.span} beats · {Math.round(data.bpm)} BPM · Count beat 1 from
            the start of the music.
          </p>
          {url && <audio controls src={url} />}
          <label>
            Beat number
            <input
              type="number"
              min="1"
              max={data.span}
              value={beat}
              onChange={(e) => B(+e.target.value)}
            />
          </label>
          <textarea
            maxLength={800}
            placeholder="What do you hear here?"
            value={text}
            onChange={(e) => T(e.target.value)}
          />
          <button
            disabled={
              !text.trim() ||
              beat < 1 ||
              beat > data.span ||
              !Number.isInteger(beat) ||
              notes.length >= 200
            }
            onClick={() => {
              N([...notes, { beat, body: text }]);
              T("");
            }}
          >
            Add comment
          </button>
          {notes.map((n, i) => (
            <button className="entry" key={i} onClick={() => revisit(n)}>
              Beat {n.beat} · {n.body} <ArrowRight size={17} />
            </button>
          ))}
          {notes.length > 0 && (
            <button
              className="primary"
              onClick={() =>
                download(
                  { id: data.id, type: "sl.reply.1", notes },
                  "Strum feedback",
                )
              }
            >
              Export comments only
            </button>
          )}
        </>
      )}
    </section>
  );
}
