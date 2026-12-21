const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { deflateRawSync } = require("node:zlib");
const { fetchScoreFile, scoreLinkURL } = require("../scoreLink.ts");

test("score links require a supported filename on a public HTTPS hostname", () => {
  const direct = scoreLinkURL(
    "https://scores.publisher.com/Live%20Song.musicxml?token=1#download",
  );
  assert.equal(direct.name, "Live Song.musicxml");
  assert.equal(
    direct.url.href,
    "https://scores.publisher.com/Live%20Song.musicxml?token=1",
  );
  for (const url of [
    "http://scores.publisher.com/song.txt",
    "https://scores.publisher.com:8443/song.txt",
    "https://user:pass@scores.publisher.com/song.txt",
    "https://127.1/song.txt",
    "https://0x7f000001/song.txt",
    "https://[::ffff:127.0.0.1]/song.txt",
    "https://localhost/song.txt",
    "https://printer.local./song.txt",
    "https://system.home.arpa/song.txt",
    "https://scores.publisher.com/download?id=song.gp",
    "https://scores.publisher.com/a%2fb.gp",
  ])
    assert.throws(() => scoreLinkURL(url), Error, url);
});

test("downloads Unicode ChordPro without referrer, credentials or redirects", async (t) => {
  const source = "{title: Café}\n[C]Hello [G]again";
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(source, { headers: { "Content-Type": "text/plain" } }),
  );
  const file = await fetchScoreFile("https://scores.publisher.com/cafe.cho");
  assert.equal(file.name, "cafe.cho");
  assert.equal(await file.text(), source);
  const [[, options]] = fetch.mock.calls.map((call) => call.arguments);
  assert.equal(options.credentials, "omit");
  assert.equal(options.referrerPolicy, "no-referrer");
  assert.equal(options.redirect, "error");
  assert.equal(options.mode, "cors");
  assert.equal(options.signal.aborted, false);
});

test("accepts a MusicXML score with a standard doctype", async (t) => {
  const bytes = readFileSync(
    join(__dirname, "fixtures", "pickup-6-8.musicxml"),
  );
  t.mock.method(globalThis, "fetch", async () => new Response(bytes));
  const file = await fetchScoreFile(
    "https://scores.publisher.com/pickup.musicxml",
  );
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), bytes);
});

function archive(name, bytes, expandedSize = bytes.length) {
  const payload = deflateRawSync(bytes);
  const entry = Buffer.alloc(30);
  entry.writeUInt32LE(0x04034b50);
  entry.writeUInt16LE(8, 8);
  entry.writeUInt32LE(payload.length, 18);
  entry.writeUInt32LE(expandedSize, 22);
  entry.writeUInt16LE(Buffer.byteLength(name), 26);
  return Buffer.concat([entry, Buffer.from(name), payload]);
}

test("checks expanded ZIP data before handing it to the existing importer", async (t) => {
  const xml = Buffer.from('<score-partwise version="4.0"></score-partwise>');
  const bytes = archive("score.xml", xml);
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(bytes),
  );
  const url = "https://scores.publisher.com/song.mxl";
  assert.deepEqual(
    Buffer.from(await (await fetchScoreFile(url)).arrayBuffer()),
    bytes,
  );
  fetch.mock.mockImplementation(
    async () => new Response(archive("score.xml", xml, 4)),
  );
  await assert.rejects(fetchScoreFile(url), /size limit/);
});

test("rejects HTML lookalikes, oversized streams and unavailable downloads", async (t) => {
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("<!doctype html><h1>Sign in</h1>"),
  );
  const url = "https://scores.publisher.com/song.txt";
  await assert.rejects(fetchScoreFile(url), /plain text/);
  fetch.mock.mockImplementation(
    async () => new Response(new Uint8Array(8 * 1024 * 1024 + 1)),
  );
  await assert.rejects(fetchScoreFile(url), /size limit/);
  fetch.mock.mockImplementation(async () => {
    throw new TypeError("Failed to fetch");
  });
  await assert.rejects(fetchScoreFile(url), /Choose a file/);
});
