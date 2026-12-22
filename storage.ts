export const read = (k: string, d: any) => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? "null") ?? d;
  } catch {
    return d;
  }
};
export const write = (k: string, v: any) =>
  localStorage.setItem(k, JSON.stringify(v));
export function blobDB(key: string, value?: Blob | null): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("StrumLab2", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("media");
    r.onerror = () => reject(r.error);
    r.onsuccess = () => {
      const db = r.result,
        t = db.transaction(
          "media",
          value === undefined ? "readonly" : "readwrite",
        ),
        s = t.objectStore("media"),
        q =
          value === undefined
            ? s.get(key)
            : value
              ? s.put(value, key)
              : s.delete(key);
      t.oncomplete = () => {
        db.close();
        resolve(q.result as Blob);
      };
      t.onabort = () => reject(t.error);
    };
  });
}

// Commit related backup keys before updating React. Restore the previous values if
// any write fails (for example when a large collection fills browser storage).
export function writeBatch(values: Record<string, unknown>) {
  const entries = Object.entries(values).map(
    ([key, value]) => [key, JSON.stringify(value)] as const,
  );
  const before = entries.map(
    ([key]) => [key, localStorage.getItem(key)] as const,
  );
  try {
    for (const [key, value] of entries) localStorage.setItem(key, value);
  } catch {
    for (const [key] of entries) localStorage.removeItem(key);
    for (const [key, value] of before)
      if (value !== null) localStorage.setItem(key, value);
    throw Error(
      "Backup was not imported: browser storage is full or unavailable. Existing songs were kept. Export your work and free browser storage before retrying.",
    );
  }
}
