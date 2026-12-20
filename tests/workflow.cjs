const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright");

const origin = "http://127.0.0.1";
const web = path.resolve(__dirname, "../web");
const title = "Workflow arrangement";
const chartWithRest = "-/2 1:0/2 2:0/2";
const otherChart = "G C";

async function setup(context) {
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/library") return route.fulfill({ json: [] });
    if (url.pathname === "/search") {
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
  await page.goto(origin);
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
      await restored.locator("#settings input[type=file]").setInputFiles({
        name: download.suggestedFilename(),
        mimeType: "application/json",
        buffer: backup,
      });
      await restored
        .getByText("Backup merged. Existing songs kept.", { exact: true })
        .waitFor();
    };
    await merge();
    await nav(restored, "Songs").click();
    assert.equal(await entries(restored).count(), 2);
    await restored
      .getByText("Backup merged. Existing songs kept.", { exact: true })
      .waitFor({ state: "hidden" });
    await merge();
    assert.equal(await entries(restored).count(), 2);
    console.log(
      "Backup restored both arrangements without duplicating them on reimport",
    );

    const query = restored.getByRole("searchbox", { name: "Song or artist" });
    await query.fill("Workflow missing song");
    await query.press("Enter");
    await restored
      .getByText("Test search unavailable", { exact: true })
      .waitFor();
    assert.equal(await button(restored, "Search online").isEnabled(), true);
    await query.fill(title);
    assert.equal(await entries(restored).count(), 2);
    console.log("Failed search recovered and preserved local filtering");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
