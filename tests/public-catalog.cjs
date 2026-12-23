const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const { gzipSync, gunzipSync } = require("node:zlib");
const http = require("node:http");
const { chromium } = require("playwright");
const origin = "https://public.example";
const base = origin + "/play/";
const web = path.resolve(__dirname, "../web");
const fixture = Array.from({ length: 46 }, (_, i) => ({
  id: "public-" + i,
  group: "public-" + i,
  name: "Public study " + i,
  by: "Fixture Artist",
  text: "G C D",
  unit: 4,
  meter: 4,
  speed: 80,
  quality: "Timed score",
  kind: "Tab",
  part: "Guitar 1",
}));
fixture.push({
  ...fixture[0],
  id: "public-rhythm",
  part: "Rhythm guitar",
  kind: "Rhythm",
});
fixture.push({ ...fixture[0], id: "public-bass", part: "Bass", kind: "Bass" });
const index = {
  format: "strum-public-catalog-v1",
  count: fixture.length,
  songs: fixture.map((s) => ({
    ...s,
    title: s.name,
    artist: s.by,
    text: undefined,
    shard: "00.json.gz",
  })),
};
async function main() {
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : process.env.BUNDLED_BROWSER
        ? {}
        : { executablePath: "/tmp/chromium" }),
    args: ["--disable-webgl"],
  });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const requests = [];
    const errors = [];
    let shardAttempts = 0;
    page.on("pageerror", (e) => errors.push(e.message));
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      requests.push(url.href);
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/play/catalog/index.json.gz")
        return route.fulfill({
          body: gzipSync(JSON.stringify(index)),
          contentType: "application/gzip",
        });
      if (url.pathname === "/play/catalog/00.json.gz") {
        shardAttempts++;
        if (shardAttempts === 1)
          return route.fulfill({
            status: 503,
            body: "Temporarily unavailable",
          });
        return route.fulfill({
          body: gzipSync(JSON.stringify(fixture)),
          contentType: "application/gzip",
        });
      }
      const file =
        url.pathname === "/play/"
          ? "index.html"
          : url.pathname.slice("/play/".length);
      if (file.includes("..") || !url.pathname.startsWith("/play/"))
        throw Error("Invalid asset " + url.pathname);
      try {
        return route.fulfill({
          body: await readFile(path.join(web, file)),
          contentType: file.endsWith(".js")
            ? "text/javascript"
            : file.endsWith(".css")
              ? "text/css"
              : file.endsWith(".html")
                ? "text/html"
                : "application/octet-stream",
        });
      } catch {
        return route.fulfill({ status: 404, body: "" });
      }
    });
    await page.goto(base);
    await page.getByText(/47 public guitar arrangements ready/).waitFor();
    assert.equal(
      requests.some((u) => u.endsWith("/00.json.gz")),
      false,
      "No charts download during startup",
    );
    // Home uses its existing search field; query remains local.
    const field = page.locator(".homeSearch input");
    await field.fill("Publci study Fixture");
    await page.locator(".homeMatches .songLine").first().waitFor();
    assert.equal(
      requests.some((u) => u.includes("itunes") || u.includes("?q=")),
      false,
    );
    await page.locator(".homeSearch button").click();
    await page.locator(".playableSongs").waitFor();
    await page.getByRole("button", { name: /Show more/ }).click();
    assert.equal(await page.locator(".playableSongs .songLine").count(), 46);
    await page
      .locator(".playableSongs .songLine")
      .first()
      .getByRole("button", { name: "Bass", exact: true })
      .isDisabled()
      .then((disabled) => assert.equal(disabled, true));
    await page
      .locator(".playableSongs .songLine")
      .first()
      .getByRole("button", { name: "Rhythm guitar", exact: true })
      .click();
    await page
      .getByRole("status")
      .filter({ hasText: /could not load/ })
      .waitFor();
    assert.equal(await page.locator(".wide").count(), 0);
    await page
      .locator(".playableSongs .songLine")
      .first()
      .getByRole("button", { name: "Rhythm guitar", exact: true })
      .click();
    await page.locator(".wide").waitFor();
    assert.equal(requests.filter((u) => u.endsWith("/00.json.gz")).length, 2);
    const current = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("sl-current")),
    );
    assert.equal(current.id, "public-rhythm");
    assert.ok(current.text, "Full chart reaches Studio");
    assert.deepEqual(errors, []);
    console.log(
      "Public catalog: /play/ static assets, local fuzzy search, paging, grouped parts, unsupported bass, lazy shard playback passed",
    );
    const unsupportedPage = await context.newPage();
    await unsupportedPage.addInitScript(() => {
      window.DecompressionStream = undefined;
    });
    await unsupportedPage.goto(base);
    await unsupportedPage
      .getByRole("status")
      .filter({ hasText: /current browser/ })
      .waitFor();
    await unsupportedPage.locator(".homeSearch input").fill("Golden Hour");
    await unsupportedPage.locator(".homeMatches .songLine").first().waitFor();
    await unsupportedPage.close();
    console.log(
      "Public collection download failure/retry and unsupported decompression preserve built-in search",
    );
    // Serve actual built files at a Pages-style subpath; no public requests are mocked.
    const server = http.createServer(async (req, res) => {
      const file =
        req.url === "/play/" ? "index.html" : req.url?.slice("/play/".length);
      if (!req.url?.startsWith("/play/") || !file || file.includes("..")) {
        res.writeHead(404).end();
        return;
      }
      try {
        const body = await readFile(path.join(web, file));
        res.setHeader(
          "Content-Type",
          file.endsWith(".js")
            ? "text/javascript"
            : file.endsWith(".css")
              ? "text/css"
              : file.endsWith(".html")
                ? "text/html"
                : "application/gzip",
        );
        res.end(body);
      } catch {
        res.writeHead(404).end();
      }
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const realBase = `http://127.0.0.1:${server.address().port}/play/`;
      const realContext = await browser.newContext();
      const real = await realContext.newPage();
      const realRequests = [];
      await realContext.route("**/*", (route) =>
        new URL(route.request().url()).origin === new URL(realBase).origin
          ? route.continue()
          : route.abort(),
      );
      real.on("request", (request) => realRequests.push(request.url()));
      await real.goto(realBase);
      await real.getByText(/2,026 public guitar arrangements ready/).waitFor();
      assert.equal(
        realRequests.some((u) => /catalog\/\d+\.json/.test(u)),
        false,
      );
      const metadata = JSON.parse(
        gunzipSync(await readFile(path.join(web, "catalog/index.json.gz"))),
      );
      const example = metadata.songs.find(
        (s) => s.part !== "Bass" && s.title.length > 4,
      );
      await real.locator(".homeSearch input").fill(example.title);
      await real.locator(".homeMatches .songLine").first().waitFor();
      await real.locator(".homeMatches .songLine .entry").first().click();
      await real.locator(".wide").waitFor();
      assert.equal(
        realRequests.filter((u) => /catalog\/\d+\.json/.test(u)).length,
        1,
      );
      const stored = await real.evaluate(() =>
        Object.fromEntries(Object.entries(localStorage)),
      );
      const selected = JSON.parse(stored["sl-current"]);
      assert.ok(selected.text.length > 0);
      assert.ok(metadata.songs.some((s) => s.id === selected.id));
      assert.equal(stored["sl-songs"], "[]");
      assert.ok(
        Object.values(stored).join("").length < 100000,
        "Only selected song and settings persisted, no bulk catalog",
      );
      await real.reload();
      await real.locator(".homeSearch").waitFor();
      assert.equal(
        (
          await real.evaluate(() =>
            JSON.parse(localStorage.getItem("sl-current")),
          )
        ).id,
        selected.id,
      );
      console.log(
        "Real corpus: actual HTTP /play/, 2053 index entries, lazy selected chart and bounded browser storage/reload passed",
      );
      await realContext.close();
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
