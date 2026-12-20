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
