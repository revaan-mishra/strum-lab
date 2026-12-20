import React, { useState as state, useEffect as effect } from "react";

import { Search } from "lucide-react";

import { read, write } from "./storage";

export const audio = new StudioAudio(),
  bank = new Map(),
  $ = (id: string) => document.getElementById(id) as any;
export const fmt = (s: number) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
export function saveFile(name: string, obj: any) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(
    obj instanceof Blob ? obj : new Blob([JSON.stringify(obj, null, 2)]),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function useSaved(k: string, d: any) {
  const [v, set] = state(() => read(k, d));
  effect(() => {
    try {
      write(k, v);
    } catch {
      alert("Storage full. Export your work before closing.");
    }
  }, [v]);
  return [v, set] as const;
}
export function Find({ q, set, text }: any) {
  return (
    <label className="find">
      <Search size={19} />
      <input
        type="search"
        aria-label={text}
        placeholder={text}
        value={q}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export const tempoOf = (r: any) =>
  r?.override || Number(r?.name.match(/(\d+)\s*bpm/i)?.[1] || 0);
