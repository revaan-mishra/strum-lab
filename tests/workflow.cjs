const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const { gzipSync } = require("node:zlib");
const { chromium } = require("playwright");

const origin = "http://127.0.0.1";
const web = path.resolve(__dirname, "../web");
const title = "Workflow arrangement";
const chartWithRest = "-/2 1:0/2 2:0/2";
const otherChart = "G C";
const part = (name, more) => ({
  id: name,
  group: name,
  name,
  by: "Original test fixture",
  text: "G C",
  speed: 80,
  unit: 4,
  meter: 4,
  quality: "Timed score",
  kind: "Tab",
  level: "Easier",
  ...more,
});
const collection = gzipSync(
  JSON.stringify({
    format: "SL2",
    library: 1,
    songs: [
      part("Shelf study", { part: "Guitar 1" }),
      part("Shelf study 2", {
        group: "Shelf study",
        name: "Shelf study",
        text: "Am F",
        part: "Rhythm guitar",
        kind: "Rhythm",
      }),
      part("Harder shelf piece", { level: "Advanced", tuning: "Drop D" }),
    ],
  }),
);

const librarySite = "https://player.github.io";
const libraryKey = "test-key";
let libraryTag = '"one"';
let libraryDownloads = 0;
let libraryBody = collection;
const libraryRequests = [];

async function setup(context, appOrigin = origin) {
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (
      url.origin === "https://itunes.apple.com" &&
      url.pathname === "/search"
    ) {
      if (url.searchParams.get("term") === "Apocalypse Cigarettes After Sex") {
        return route.fulfill({
          headers: { "access-control-allow-origin": "*" },
          json: {
            results: [
              {
                trackId: 3,
                trackName: "Apocalypse",
                artistName: "Cigarettes After Sex",
              },
            ],
          },
        });
      }
      assert.equal(url.searchParams.get("term"), "Blackbird Beatles");
      return route.fulfill({
        headers: { "access-control-allow-origin": "*" },
        json: {
          results: [
            { trackId: 1, trackName: "Blackbird", artistName: "The Beatles" },
            { trackId: 2, trackName: "Blackbird", artistName: "The Beatles" },
          ],
        },
      });
    }
    if (url.href === "https://scores.publisher.com/workflow.cho") {
      return route.fulfill({
        headers: {
          "access-control-allow-origin": "*",
          "content-type": "text/plain",
        },
        body: "G C D",
      });
    }
    if (url.origin === "https://api.github.com") {
      const request = route.request(),
        headers = {
          "access-control-allow-origin": "*",
          "access-control-allow-headers": "authorization,accept,if-none-match",
          "access-control-expose-headers": "ETag",
        };
      if (request.method() === "OPTIONS")
        return route.fulfill({ status: 204, headers });
      libraryRequests.push(url.pathname);
      if (request.headers().authorization !== "Bearer " + libraryKey)
        return route.fulfill({ status: 401, headers, json: {} });
      if (
        url.pathname ===
        "/repos/player/strum-lab-library/contents/Strum-Lab-Library.json.gz"
      ) {
        if (request.headers()["if-none-match"] === libraryTag)
          return route.fulfill({ status: 304, headers });
        libraryDownloads++;
        return route.fulfill({
          headers: {
            ...headers,
            "content-type": "application/vnd.github.raw+json",
            etag: libraryTag,
          },
          body: libraryBody,
        });
      }
      return route.fulfill({ status: 404, headers, json: {} });
    }
    if (url.origin !== appOrigin) return route.abort();
    if (url.pathname === "/library") return route.fulfill({ json: [] });
    if (url.pathname === "/collection") {
      assert.equal(
        appOrigin,
        origin,
        "Hosted app must not ask for a local collection",
      );
      assert.equal(route.request().headers()["x-strum"], "local");
      return route.fulfill({
        contentType: "application/gzip",
        body: collection,
      });
    }
    if (url.pathname === "/chart") {
      return route.fulfill({ json: { chords: ["G", "C"], tab: "", capo: 0 } });
    }
    if (url.pathname === "/search") {
      if (url.searchParams.get("q") === "Only chart")
        return route.fulfill({
          json: [
            {
              slug: "original-study",
              title: "Original study",
              kind: "chords",
              version: "1",
              url: "https://www.chords-and-tabs.net/song/name/original-study",
            },
          ],
        });
      return route.fulfill({
        status: 503,
        json: { error: "Test search unavailable" },
      });
    }
    const filename =
      url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    if (!/^[\w.-]+\.(?:js|html|css|svg)$/.test(filename)) return route.abort();
    return route.fulfill({ path: path.join(web, filename) });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(appOrigin);
  return page;
}

const nav = (page, name) =>
  page
    .getByRole("navigation", { name: "Main" })
    .getByRole("button", { name, exact: true });
const button = (page, name) => page.getByRole("button", { name, exact: true });
const entries = (page) =>
  page.locator("button.entry").filter({ hasText: title });

async function add(page, chart) {
  await nav(page, "Songs").click();
  await button(page, "Add song").click();
  const editor = page.getByRole("dialog", { name: "Song arrangement" });
  await editor.getByLabel("Song title").fill(title);
  await editor.getByLabel("Artist").fill("Workflow test");
  await editor.getByLabel("Chart", { exact: true }).fill(chart);
  await button(page, "Save & play").click();
  await editor.waitFor({ state: "hidden" });
  await page.getByRole("heading", { name: title, exact: true }).waitFor();
}

// Opens a choice control and picks the option with this value.
async function choose(control, value) {
  await control.click();
  await control
    .page()
    .locator(`[role="option"][data-value="${value}"]`)
    .click();
}

async function select2D(page) {
  if (await button(page, "2D").isVisible()) await button(page, "2D").click();
  await page.locator(".simple").waitFor();
}

async function main() {
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : process.env.BUNDLED_BROWSER
        ? {}
        : { channel: "chrome" }),
    args: ["--disable-webgl"],
  });
  try {
    const page = await setup(await browser.newContext());
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await add(page, chartWithRest);
    await select2D(page);
    await button(page, "Learn").click();
    const play = button(page, "Play");
    const pause = button(page, "Pause");
    await page.locator("body").evaluate(() => document.activeElement.blur());
    await page.keyboard.press("Space");
    await pause.waitFor();
    await page.waitForFunction(
      () =>
        document.querySelector("#tab1")?.getAttribute("aria-current") ===
        "step",
    );
    await page.keyboard.press("Space");
    await play.waitFor();
    console.log(
      "Playback advances through a leading rest and responds to Space",
    );

    await add(page, otherChart);
    await nav(page, "Songs").click();
    assert.equal(await entries(page).count(), 2);
    await button(page, "Settings").click();
    const downloaded = page.waitForEvent("download");
    await button(page, "Export backup").click();
    const download = await downloaded;
    const backup = await readFile(await download.path());
    const saved = JSON.parse(backup).songs.filter(
      (song) => song.name === title,
    );
    assert.deepEqual(
      saved.map(({ text }) => text).sort(),
      [chartWithRest, otherChart].sort(),
    );
    assert.equal(new Set(saved.map(({ id }) => id)).size, 2);
    console.log(
      "Two same-title arrangements saved with distinct IDs and exported",
    );

    const restored = await setup(await browser.newContext());
    restored.on("pageerror", (error) => errors.push(error.message));
    const merge = async () => {
      await button(restored, "Settings").click();
      await restored
        .locator('#settings input[type=file][accept=".json"]')
        .setInputFiles({
          name: download.suggestedFilename(),
          mimeType: "application/json",
          buffer: backup,
        });
      await restored
        .getByText(/Backup merged: .*Existing songs kept\./)
        .waitFor();
    };
    await merge();
    await nav(restored, "Songs").click();
    assert.equal(await entries(restored).count(), 2);
    await restored
      .getByText(/Backup merged: .*Existing songs kept\./)
      .waitFor({ state: "hidden" });
    await merge();
    assert.equal(await entries(restored).count(), 2);
    console.log(
      "Backup restored both arrangements without duplicating them on reimport",
    );

    await nav(restored, "Home").click();
    const recommendations = restored.getByRole("region", {
      name: "Recommended practice",
    });
    await recommendations
      .getByRole("button", { name: /Shares/ })
      .first()
      .waitFor();
    const homeQuery = restored.getByRole("searchbox");
    await homeQuery.fill("frere jacqes");
    const homeMatches = restored.getByRole("region", {
      name: "Playable matches",
    });
    await homeMatches
      .getByRole("button", { name: /Frère Jacques.*Built-in/ })
      .click();
    await restored
      .getByRole("heading", { name: "Frère Jacques", exact: true })
      .waitFor();
    await nav(restored, "Songs").click();
    const query = restored.getByRole("searchbox", { name: "Song or artist" });
    await query.fill("Workflow missing song");
    await query.press("Enter");
    await restored
      .getByText("Test search unavailable", { exact: true })
      .waitFor();
    assert.equal(await button(restored, "Search online").isEnabled(), true);
    await query.fill("workflwo test");
    assert.equal(await entries(restored).count(), 2);
    await entries(restored).first().click();
    await restored.getByRole("heading", { name: title, exact: true }).waitFor();
    console.log("Failed search recovered and preserved local filtering");
    const hosted = await setup(
      await browser.newContext(),
      "https://studio.example",
    );
    hosted.on("pageerror", (error) => errors.push(error.message));
    await hosted.getByRole("searchbox").fill("Blackbird Beatles");
    await button(hosted, "Find songs").click();
    await hosted
      .getByRole("heading", { name: "Find guitar chords and tabs" })
      .waitFor();
    const songsterr = hosted.getByRole("link", { name: "Songsterr" });
    assert.equal(
      await songsterr.getAttribute("href"),
      "https://www.songsterr.com/?pattern=Blackbird%20Beatles",
    );
    const songMatch = button(hosted, "Blackbird · The Beatles");
    await songMatch.click();
    assert.equal(await songMatch.count(), 1);
    assert.equal(
      await songsterr.getAttribute("href"),
      "https://www.songsterr.com/?pattern=Blackbird%20The%20Beatles",
    );
    await button(hosted, "Paste or import a chart").click();
    const hostedEditor = hosted.getByRole("dialog", {
      name: "Song arrangement",
    });
    assert.equal(
      await hostedEditor.getByLabel("Song title").inputValue(),
      "Blackbird",
    );
    assert.equal(
      await hostedEditor.getByLabel("Artist").inputValue(),
      "The Beatles",
    );
    await hostedEditor.getByLabel("Chart", { exact: true }).fill(otherChart);
    await button(hosted, "Save & play").click();
    await hosted
      .getByRole("heading", { name: "Blackbird", exact: true })
      .waitFor();
    await nav(hosted, "Home").click();
    await hosted.getByRole("searchbox").fill("Blackbird Beatles");
    await button(hosted, "Find songs").click();
    const playable = hosted.getByRole("region", {
      name: "Playable arrangements",
    });
    await playable.getByRole("button", { name: /Blackbird.*Saved/ }).waitFor();
    await button(hosted, "Play Blackbird").click();
    await hosted
      .getByRole("heading", { name: "Blackbird", exact: true })
      .waitFor();
    console.log(
      "Hosted search supports importing a chart and playing an already-saved iTunes match",
    );
    await nav(hosted, "Home").click();
    const discovery = hosted.getByRole("searchbox");
    await discovery.fill("Apoclaypse Cigarettes");
    await hosted
      .getByRole("region", { name: "Playable matches" })
      .getByRole("button", { name: /Apocalypse.*Built-in/ })
      .waitFor();
    await discovery.fill("Apocalypse Cigarettes After Sex");
    await button(hosted, "Find songs").click();
    await button(hosted, "Play Apocalypse").click();
    await hosted
      .getByRole("heading", { name: "Apocalypse", exact: true })
      .waitFor();
    console.log(
      "Apocalypse matches a misspelled local query and a hosted recording",
    );
    const quick = await setup(
      await browser.newContext(),
      "https://strum.example",
    );
    await nav(quick, "Songs").click();
    await quick.setViewportSize({ width: 320, height: 800 });
    await quick.getByText(/^Quick import/).click();
    await quick
      .getByRole("textbox", { name: "Quick chart import", exact: true })
      .fill("G D Em C");
    await button(quick, "Prepare chart").click();
    await button(quick, "Play now").click();
    await quick
      .getByRole("heading", { name: "Imported chart", exact: true })
      .waitFor();
    await button(quick, "Menu").click();
    await nav(quick, "Songs").click();
    assert.equal(
      await quick.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    console.log(
      "Mobile quick paste opens a playable practice preview without a server",
    );
    const box = quick.getByRole("textbox", { name: "Quick chart import" });
    if (!(await box.isVisible()))
      await quick.getByText(/^Quick import/).click();
    await quick
      .getByRole("textbox", { name: "Quick chart import", exact: true })
      .fill("https://scores.publisher.com/workflow.cho");
    await button(quick, "Prepare chart").click();
    const quickEditor = quick.getByRole("dialog", { name: "Song arrangement" });
    await quick.waitForFunction(
      () =>
        document.querySelector('#editor textarea[aria-label="Chart"]')
          ?.value === "G C D",
    );
    await quickEditor.getByLabel("Tutorial URL").waitFor();
    assert.equal(
      await quickEditor.getByLabel("Tutorial URL").inputValue(),
      "https://scores.publisher.com/workflow.cho",
    );
    await button(quick, "Close arrangement").click();
    console.log(
      "Direct score link imports in the hosted app and retains its source URL",
    );

    const lookup = await setup(await browser.newContext());
    await lookup.getByRole("searchbox").fill("Shelf study");
    await lookup
      .getByRole("region", { name: "Playable matches" })
      .getByRole("button", { name: /^Shelf study/ })
      .first()
      .click();
    await lookup
      .getByRole("heading", { name: "Shelf study", exact: true })
      .waitFor();
    assert.equal(
      await lookup.evaluate(
        () => JSON.parse(localStorage.getItem("sl-songs"))?.length || 0,
      ),
      0,
    );
    await nav(lookup, "Songs").click();
    await lookup.getByRole("searchbox", { name: "Song or artist" }).fill("");
    const shelf = lookup
      .getByRole("region", { name: "Playable arrangements" })
      .locator("button.entry");
    await choose(lookup.getByLabel("Where", { exact: true }), "Collection");
    assert.equal(await shelf.count(), 2);
    await choose(lookup.getByLabel("Tuning", { exact: true }), "Drop D");
    assert.equal(await shelf.count(), 1);
    await button(lookup, "Clear filters").click();
    await choose(lookup.getByLabel("Where", { exact: true }), "Collection");
    await choose(lookup.getByLabel("Level", { exact: true }), "Easier");
    assert.equal(await shelf.count(), 1);
    await button(lookup, "Rhythm guitar").click();
    await lookup.locator("#tab0").waitFor();
    assert.match(
      await lookup.locator("#tab0").getAttribute("aria-label"),
      /^Am/,
    );
    console.log(
      "The collection is searched and filtered at once, and each part opens",
    );
    await nav(lookup, "Songs").click();
    await lookup
      .getByRole("searchbox", { name: "Song or artist" })
      .fill("Only chart");
    await button(lookup, "Search online").click();
    await button(lookup, "Play now").waitFor();
    await lookup.getByText(/Practice preview · estimated rhythm/).waitFor();
    console.log(
      "A single local source result opens a clearly labeled practice preview automatically",
    );
    const online = await setup(await browser.newContext(), librarySite);
    online.on("pageerror", (error) => errors.push(error.message));
    const form = online
      .getByRole("dialog", { name: "Your data" })
      .getByRole("form", { name: "Your online library" });
    const connect = async (repo, key) => {
      await form.getByLabel("Repository", { exact: true }).fill(repo);
      await form.getByLabel("Read-only access key").fill(key);
      await button(form, "Connect library").click();
    };
    const shelfCount = async (count) => {
      await nav(online, "Songs").click();
      const where = online.getByLabel("Where", { exact: true });
      if (!count) {
        await where.click();
        await online
          .locator('[data-value="Collection"][aria-disabled="true"]')
          .waitFor();
        await online.keyboard.press("Escape");
        return;
      }
      await choose(where, "Collection");
      await online
        .getByRole("heading", { name: `Ready to play ${count}` })
        .waitFor();
    };
    const own = "player/strum-lab-library";
    await shelfCount(0);
    assert.deepEqual(libraryRequests, []);
    await button(online, "Settings").click();
    await online
      .getByRole("dialog", { name: "Your data" })
      .getByText("Connect a private GitHub library (optional)")
      .click();
    assert.equal(
      await form.getByLabel("Repository", { exact: true }).inputValue(),
      "",
    );
    await connect("not a repo", libraryKey);
    await form.getByText("Enter the repository as owner/name.").waitFor();
    assert.deepEqual(libraryRequests, []);
    await connect(own, "wrong-key");
    await form.getByText(/^GitHub did not accept this key/).waitFor();
    await connect("player/missing", libraryKey);
    await form.getByText(/^Library not found/).waitFor();
    assert.equal(libraryDownloads, 0);
    assert.equal(
      await online.evaluate(() => localStorage.getItem("sl-library-link")),
      null,
    );
    await online.setViewportSize({ width: 320, height: 800 });
    assert.equal(
      await online.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      true,
    );
    await online.setViewportSize({ width: 1280, height: 800 });
    await connect("https://github.com/" + own, libraryKey);
    await online.getByText("Library ready: 3 parts.").waitFor();
    await shelfCount(2);
    // Later visits need no step at all, and an unchanged library is not sent again.
    const checked = online.waitForResponse((r) => r.status() === 304);
    await online.reload();
    await checked;
    await shelfCount(2);
    assert.equal(libraryDownloads, 1);
    // A new upload arrives by itself.
    libraryTag = '"two"';
    libraryBody = gzipSync(
      JSON.stringify({ format: "SL2", songs: [part("Newer shelf study")] }),
    );
    await online.reload();
    await shelfCount(1);
    assert.equal(libraryDownloads, 2);
    // A cleared copy is fetched again even though the upload has not changed.
    await online.evaluate(
      () =>
        new Promise((done, fail) => {
          const r = indexedDB.open("StrumLab2", 1);
          r.onsuccess = () => {
            const t = r.result.transaction("media", "readwrite");
            t.objectStore("media").delete("collection");
            t.oncomplete = () => {
              r.result.close();
              done();
            };
            t.onerror = fail;
          };
        }),
    );
    await online.reload();
    await shelfCount(1);
    assert.equal(libraryDownloads, 3);
    // Removing the library also forgets the key.
    online.once("dialog", (dialog) => dialog.accept());
    await button(online, "Settings").click();
    await button(online, "Remove library").click();
    await button(online, "Close settings").click();
    await online.getByRole("heading", { name: "Ready to play 0" }).waitFor();
    assert.equal(
      await online.evaluate(
        (key) => JSON.stringify({ ...localStorage }).includes(key),
        libraryKey,
      ),
      false,
    );
    const requests = libraryRequests.length;
    await online.reload();
    await shelfCount(0);
    assert.equal(libraryRequests.length, requests);
    console.log(
      "A private library connects once, then loads and updates by itself until removed",
    );
    const corpus = await setup(await browser.newContext());
    const corpusSongs = Array.from({ length: 45 }, (_, i) => ({
      id: "corpus-" + i,
      name: "Corpus study " + i,
      by: "Workflow test",
      text: "G C",
      speed: 80,
      unit: 4,
      meter: 4,
    }));
    const importCorpus = async (songs) => {
      await button(corpus, "Settings").click();
      await corpus
        .locator('#settings input[type=file][accept=".json"]')
        .setInputFiles({
          name: "corpus.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify({ format: "SL2", songs })),
        });
    };
    await importCorpus(corpusSongs);
    await corpus.getByText(/^Backup merged: 45 new songs saved/).waitFor();
    await nav(corpus, "Songs").click();
    const corpusEntries = corpus
      .getByRole("region", { name: "Playable arrangements" })
      .locator("button.entry");
    assert.equal(await corpusEntries.count(), 40);
    await corpus.getByRole("button", { name: /^Show more/ }).click();
    assert.equal(
      await corpusEntries.filter({ hasText: "Corpus study" }).count(),
      45,
    );
    await importCorpus(corpusSongs);
    await corpus.getByText(/^Backup merged: 0 new songs saved/).waitFor();
    assert.equal(
      await corpus.evaluate(
        () => JSON.parse(localStorage.getItem("sl-songs")).length,
      ),
      45,
    );
    await corpus.evaluate(() => {
      const original = Storage.prototype.setItem;
      let failed = false;
      Storage.prototype.setItem = function (key, value) {
        if (key === "sl-history" && !failed) {
          failed = true;
          throw new DOMException("Full", "QuotaExceededError");
        }
        return original.call(this, key, value);
      };
    });
    await importCorpus([
      { ...corpusSongs[0], id: "must-not-save", name: "Uncommitted study" },
    ]);
    await corpus.getByText(/^Backup was not imported:/).waitFor();
    assert.equal(
      await corpus.evaluate(
        () => JSON.parse(localStorage.getItem("sl-songs")).length,
      ),
      45,
    );
    assert.equal(
      await corpusEntries.filter({ hasText: "Uncommitted study" }).count(),
      0,
    );
    console.log(
      "Large backups paginate, merge idempotently and roll back quota failures",
    );
    const mobile = await setup(await browser.newContext());
    await add(mobile, "Am C G D A C F G Em");
    await mobile.setViewportSize({ width: 320, height: 800 });
    await select2D(mobile);
    const nextGrip = mobile.getByRole("list", { name: "Next chord fingering" });
    const upNext = (name) =>
      mobile
        .getByText("Next · " + name, { exact: true })
        .waitFor({ state: "attached" });
    await upNext("C");
    // Am to C: one finger moves (outlined with its number), two stay (ringed).
    const diagram = mobile.getByRole("img", { name: /with C outlined next/ });
    await diagram.waitFor();
    assert.equal(await diagram.locator('[data-next="held"]').count(), 2);
    assert.deepEqual(
      await diagram.locator('[data-next="move"] text').allTextContents(),
      ["3"],
    );
    assert.deepEqual(await nextGrip.getByRole("listitem").allTextContents(), [
      "Keep index on B, fret 1",
      "Keep middle on D, fret 2",
      "Move ring to A, fret 3",
    ]);
    await mobile.locator("#tab2").click();
    await upNext("D");
    assert.deepEqual(await nextGrip.getByRole("listitem").allTextContents(), [
      "Move index to G, fret 2",
      "Move middle to High E, fret 2",
      "Move ring to B, fret 3",
    ]);
    await mobile.locator("#tab3").click();
    await upNext("A");
    assert.match(await nextGrip.textContent(), /D, fret 2/);
    assert.match(await nextGrip.textContent(), /G, fret 2/);
    assert.match(await nextGrip.textContent(), /B, fret 2/);
    await mobile.locator("#tab5").click();
    await upNext("F");
    assert.deepEqual(await nextGrip.getByRole("listitem").allTextContents(), [
      "Keep ring on A, fret 3",
      "Roll index into barre across Low E–High E, fret 1",
      "Move middle to G, fret 2",
      "Place pinky on D, fret 3",
    ]);
    await mobile.locator("#tab7").click();
    await upNext("Em");
    assert.deepEqual(await nextGrip.getByRole("listitem").allTextContents(), [
      "Keep index on A, fret 2",
      "Lift ring",
      "Move middle to D, fret 2",
    ]);
    assert.equal(
      await mobile.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
      true,
    );
    console.log(
      "Next-chord finger guidance stays readable at 320px and identifies anchored fingers",
    );
    // A fast song: the tab stands still, and speed changes while it plays.
    const brisk = await setup(await browser.newContext());
    brisk.on("pageerror", (error) => errors.push(error.message));
    await add(brisk, chartWithRest);
    await brisk.setViewportSize({ width: 1200, height: 900 });
    await button(brisk, "More").click();
    const stillTab = brisk.getByRole("switch", { name: /^Still tab/ });
    await stillTab.check();
    await brisk.keyboard.press("Escape");
    // Play counts in first, so there is time to get a hand on the guitar.
    await button(brisk, "Play").click();
    await brisk.locator(".countIn").getByText("1", { exact: true }).waitFor();
    await brisk.locator(".countIn").getByText("4", { exact: true }).waitFor();
    await brisk.locator(".countIn").waitFor({ state: "detached" });
    await button(brisk, "Pause").click();
    await button(brisk, "Restart").click();
    await button(brisk, "More").click();
    await brisk.getByRole("switch", { name: /^Count me in/ }).uncheck();
    await brisk.keyboard.press("Escape");
    const line = () =>
      brisk.evaluate(() => ({
        x: document.querySelector(".playhead").getBoundingClientRect().x,
        page: document.querySelector(".lane .tabs").scrollLeft,
      }));
    await button(brisk, "Play").click();
    await button(brisk, "Pause").waitFor();
    const early = await line();
    await brisk.waitForTimeout(500);
    const later = await line();
    assert.equal(later.page, early.page);
    assert.ok(later.x > early.x + 5, "the line crosses the still tab");
    await button(brisk, "Slower").click();
    const shown = brisk.getByRole("button", { name: /^Speed 95%/ });
    await shown.waitFor();
    await brisk.waitForTimeout(500);
    assert.ok(await button(brisk, "Pause").isVisible());
    assert.ok((await line()).x > later.x, "playback carries on from its place");
    await button(brisk, "Pause").click();
    await shown.click();
    await brisk.getByRole("switch", { name: /Speed up as I loop/ }).click();
    assert.equal(
      await brisk
        .getByRole("button", { name: "Loop passage", exact: true })
        .getAttribute("aria-pressed"),
      "true",
    );
    await brisk.keyboard.press("Escape");
    // The choice control works from the keyboard, inside a dialog too.
    await button(brisk, "More").click();
    await button(brisk, "Studio settings").click();
    const hand = brisk.getByRole("combobox", { name: /Picking hand/ });
    await hand.focus();
    await brisk.keyboard.press("ArrowDown");
    await brisk.getByRole("option", { name: "Auto" }).waitFor();
    await brisk.keyboard.type("p");
    await brisk.locator('[role="option"][data-at]').getByText("Pick").waitFor();
    await brisk.keyboard.press("Enter");
    assert.equal(await hand.getAttribute("data-value"), "Pick");
    await hand.click();
    await brisk.keyboard.press("Escape");
    await brisk.locator('[role="combobox"][aria-expanded="true"]').waitFor({
      state: "detached",
    });
    assert.ok(
      await brisk.getByRole("dialog", { name: "Studio settings" }).isVisible(),
    );
    console.log(
      "The tab stands still, speed changes while playing, and choices work by keyboard",
    );
    // The tuner names each string and works without a microphone.
    const tuning = await setup(await browser.newContext());
    tuning.on("pageerror", (error) => errors.push(error.message));
    await nav(tuning, "Home").click();
    await button(tuning, "Tune up and start").click();
    const tuner = tuning.getByRole("dialog", { name: "Tuner" });
    await tuner.getByRole("button", { name: "A, second thickest" }).click();
    await tuner.getByText("second thickest").waitFor();
    await tuner.getByRole("button", { name: /start lesson 1/ }).click();
    await tuning.getByRole("heading", { name: "Open-string walk" }).waitFor();
    await tuning
      .getByRole("note")
      .getByText(/numbers on the neck/i)
      .waitFor();
    await button(tuning, "How to read this screen").click();
    await tuning
      .getByRole("dialog", { name: "How to read this screen" })
      .getByText("The top line is the thinnest string", { exact: false })
      .waitFor();
    await tuning.keyboard.press("Escape");
    // Finishing a lesson leads straight to the next one, and Home remembers it.
    await tuning.getByText("Lesson 1 of 8", { exact: false }).waitFor();
    await tuning.getByText(/Goal\s*Play two passes/).waitFor();
    await button(tuning, "Mark practiced").click();
    await tuning
      .getByText("Lesson 2 of 8 · Change between two chords")
      .waitFor();
    // A new speed during the count starts the count again, not the music.
    await button(tuning, "Play").click();
    await tuning.locator(".countIn").waitFor();
    await button(tuning, "Slower").click();
    await tuning.waitForTimeout(400);
    await tuning.locator(".countIn").waitFor({ timeout: 1000 });
    await button(tuning, "Pause").click();
    await nav(tuning, "Home").click();
    await tuning
      .getByRole("heading", { name: "Change between two chords", exact: true })
      .waitFor();
    console.log("Newcomers tune up, reach lesson 1 and can read the screen");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
