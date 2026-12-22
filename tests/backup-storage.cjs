const assert = require("node:assert/strict");
const { test } = require("node:test");
const { writeBatch } = require("../storage.ts");
Object.defineProperty(globalThis, "localStorage", {
  value: undefined,
  writable: true,
  configurable: true,
});

test("backup commit restores every previous key after a quota failure", (t) => {
  const data = new Map([
    ["sl-songs", '["existing"]'],
    ["sl-history", "[]"],
  ]);
  let writes = 0;
  t.mock.property(globalThis, "localStorage", {
    getItem: (key) => data.get(key) ?? null,
    removeItem: (key) => data.delete(key),
    setItem(key, value) {
      if (++writes === 2) throw Error("QuotaExceededError");
      data.set(key, value);
    },
  });
  assert.throws(
    () =>
      writeBatch({
        "sl-songs": ["new"],
        "sl-history": ["history"],
        "sl-marks": [],
      }),
    /not imported/,
  );
  assert.deepEqual(
    [...data],
    [
      ["sl-songs", '["existing"]'],
      ["sl-history", "[]"],
    ],
  );
});

test("backup commit saves all supplied values", (t) => {
  const data = new Map();
  t.mock.property(globalThis, "localStorage", {
    getItem: (key) => data.get(key) ?? null,
    removeItem: (key) => data.delete(key),
    setItem: (key, value) => data.set(key, value),
  });
  writeBatch({ "sl-songs": ["new"], "sl-history": [] });
  assert.equal(data.get("sl-songs"), '["new"]');
  assert.equal(data.get("sl-history"), "[]");
});
