import React, { useState as state, useEffect as effect } from "react";
import { blobDB } from "./storage";
export function Clip({ id }: any) {
  const [url, set] = state("");
  effect(() => {
    let u = "",
      live = true;
    blobDB(id).then((v) => {
      if (v && live) set((u = URL.createObjectURL(v)));
    });
    return () => {
      live = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [id]);
  return url ? (
    <div>
      <audio controls src={url} />
      <a download="Strum-Lab-take" href={url}>
        Download take
      </a>
    </div>
  ) : (
    <p>Audio is stored in the original browser.</p>
  );
}
