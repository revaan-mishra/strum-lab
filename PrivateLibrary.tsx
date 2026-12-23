import React, { useState as state } from "react";
import { fetchCollection, libraryLink } from "./collection";

// Connects this browser to the reader's private library. Needed once: afterwards
// the library loads and updates by itself.
export function PrivateLibrary({ ready }: any) {
  const [repo, setRepo] = state(() => libraryLink()?.repo || ""),
    [busy, setBusy] = state(false),
    [error, setError] = state("");
  async function submit(e: any) {
    e.preventDefault();
    const form = e.currentTarget,
      key = form.elements.namedItem("key").value;
    setBusy(true);
    setError("");
    try {
      const list = await fetchCollection(repo, key);
      form.reset();
      ready(list);
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="privateLibrary"
      aria-label="Your online library"
      onSubmit={submit}
    >
      <label>
        Repository
        <input
          name="repository"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="owner/name"
          required
          value={repo}
          onChange={(e) => setRepo(e.target.value)}
        />
      </label>
      <label>
        Read-only access key
        <input
          name="key"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>
      <p>
        For your own private repository only. This browser remembers the key,
        sends it only to GitHub and loads those songs on every visit.{" "}
        <a
          href="https://github.com/revaan-mishra/strum-lab/blob/main/docs/CORPUS.md#use-it-on-any-device"
          target="_blank"
          rel="noreferrer"
        >
          How to set this up
        </a>
      </p>
      {error && <p role="alert">{error}</p>}
      <button className="btn" disabled={busy}>
        {busy ? "Connecting…" : "Connect library"}
      </button>
    </form>
  );
}
