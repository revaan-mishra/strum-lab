const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright");

const origin = "https://public.example";
const prefix = "/play/";
const web = path.resolve(__dirname, "../web");
const contentTypes = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".gz": "application/gzip",
};

async function openHostedPlayer(browser, options = {}) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const blocked = [];
  const requests = [];
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(8000);
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    requests.push(url.pathname);
    if (
      url.origin !== origin ||
      !url.pathname.startsWith(prefix) ||
      request.headers().authorization ||
      request.headers()["x-strum"]
    ) {
      blocked.push(url.href);
      return route.abort();
    }
    const file = url.pathname.slice(prefix.length) || "index.html";
    if (
      !/^(?:[\w-]+(?:\.[\w-]+)*\.(?:html|css|js|svg)|catalog\/(?:index|\d+)\.json\.gz)$/.test(
        file,
      )
    ) {
      blocked.push(url.href);
      return route.abort();
    }
    return route.fulfill({
      body: await readFile(path.join(web, file)),
      contentType: contentTypes[path.extname(file)],
    });
  });
  await page.goto(`${origin}${prefix}`);
  return { context, page, blocked, requests, errors };
}

function navigation(page, name) {
  return page
    .getByRole("navigation", { name: "Main" })
    .getByRole("button", { name, exact: true });
}

async function checkLibrary(page) {
  const main = page.getByRole("main");
  await main
    .getByRole("heading", { name: "Learning Library", level: 1 })
    .waitFor();
  await main
    .getByRole("heading", { name: "Learning path", level: 2 })
    .waitFor();
  await main
    .getByRole("heading", { name: "Rhythm exercises", level: 2 })
    .waitFor();
  const lessons = main.getByRole("button", { name: /^Start lesson: / });
  const exercises = main.getByRole("button", { name: /^Start exercise: / });
  assert.equal(
    await lessons.count(),
    8,
    "All eight stages are available to start",
  );
  assert.equal(
    await exercises.count(),
    11,
    "All eleven rhythm exercises are available",
  );
  assert.equal(
    await main
      .getByText(
        /Mac app|connect your guitar folder|rescan|no (?:local )?files found/i,
      )
      .count(),
    0,
    "Hosted Library omits local-media prompts",
  );
  return main;
}

async function startActivity(page, action, title) {
  await page.getByRole("button", { name: action, exact: true }).press("Enter");
  await page
    .getByRole("main")
    .getByRole("heading", { name: title, exact: true })
    .waitFor();
  assert.equal(
    await navigation(page, "Studio").getAttribute("aria-current"),
    "page",
  );
}

async function checkPracticeBackup(page, library, practiced, progress) {
  const settings = page.getByRole("button", { name: "Settings", exact: true });
  const dialog = page.getByRole("dialog", { name: "Your data" });
  const secondLesson = library.getByRole("checkbox", {
    name: "Practiced Change between two chords",
  });
  assert.equal(await secondLesson.isChecked(), false);
  await settings.press("Enter");
  await dialog.locator('input[type="file"][accept=".json"]').setInputFiles({
    name: "learning-progress.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        format: "SL2",
        songs: [],
        learningPractice: [
          "two-chord-changes",
          "unknown-lesson",
          "two-chord-changes",
        ],
      }),
    ),
  });
  await page.getByText(/Backup merged: 0 new songs saved/).waitFor();
  assert.equal(
    await practiced.isChecked(),
    true,
    "Merge keeps the existing practice check",
  );
  assert.equal(
    await secondLesson.isChecked(),
    true,
    "The open Library updates after merge",
  );
  assert.equal(await progress.getAttribute("value"), "2");

  await settings.press("Enter");
  const downloading = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Export backup" }).press("Enter");
  const exported = JSON.parse(
    await readFile(await (await downloading).path(), "utf8"),
  );
  assert.deepEqual(exported.learningPractice, [
    "open-strings",
    "two-chord-changes",
  ]);
  await dialog.getByRole("button", { name: "Close settings" }).press("Enter");
}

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
    const desktop = await openHostedPlayer(browser);
    const { page } = desktop;
    await navigation(page, "Studio").focus();
    await page.keyboard.press("Tab");
    assert.equal(
      await navigation(page, "Library").evaluate(
        (button) => button === document.activeElement,
      ),
      true,
    );
    await page.keyboard.press("Enter");
    const library = await checkLibrary(page);
    const firstLesson = "Find the open strings";
    const finalLesson = "Play a full song independently";
    await library
      .getByRole("heading", { name: finalLesson, exact: true })
      .waitFor();
    const startNext = library.getByRole("button", {
      name: /^Start next lesson: /,
    });
    assert.equal(
      await startNext.getAttribute("aria-label"),
      `Start next lesson: ${firstLesson}`,
    );
    await startActivity(
      page,
      `Start lesson: ${firstLesson}`,
      "Open-string walk",
    );
    await page.getByRole("button", { name: "Play", exact: true }).waitFor();

    await navigation(page, "Library").press("Enter");
    const practiced = library.getByRole("checkbox", {
      name: `Practiced ${firstLesson}`,
    });
    assert.equal(await practiced.isChecked(), false);
    await practiced.press("Space");
    assert.equal(await practiced.isChecked(), true);
    const progress = library.getByRole("progressbar", {
      name: "Lessons marked practiced",
    });
    assert.equal(await progress.getAttribute("value"), "1");
    const updatedNext = await startNext.getAttribute("aria-label");
    assert.notEqual(updatedNext, `Start next lesson: ${firstLesson}`);
    await page.reload();
    await navigation(page, "Library").press("Enter");
    assert.equal(
      await practiced.isChecked(),
      true,
      "Practice check survives reload",
    );
    assert.equal(await startNext.getAttribute("aria-label"), updatedNext);
    await checkPracticeBackup(page, library, practiced, progress);

    await startActivity(page, `Start lesson: ${finalLesson}`, "Golden Hour");
    assert.equal(
      await page
        .getByRole("button", { name: "Play Along" })
        .getAttribute("aria-pressed"),
      "true",
    );
    assert.equal(
      await page
        .getByRole("button", { name: "Loop passage" })
        .getAttribute("aria-pressed"),
      "false",
    );

    await navigation(page, "Library").press("Enter");
    await startActivity(
      page,
      "Start exercise: Steady downstrokes",
      "Steady downstrokes",
    );
    assert.equal(
      await page
        .getByRole("button", { name: "Loop passage" })
        .getAttribute("aria-pressed"),
      "true",
    );
    assert.equal(
      await page
        .getByRole("button", { name: "Metronome" })
        .getAttribute("aria-pressed"),
      "true",
    );
    await page
      .getByRole("button", { name: "Play", exact: true })
      .press("Enter");
    const pause = page.getByRole("button", { name: "Pause", exact: true });
    await pause.waitFor();
    await pause.press("Enter");
    await page.getByRole("button", { name: "Play", exact: true }).waitFor();

    await navigation(page, "Library").press("Enter");
    await library
      .getByRole("button", { name: "Find a song", exact: true })
      .press("Enter");
    await page.getByRole("heading", { name: "Songs", level: 1 }).waitFor();
    const songs = page.getByRole("region", { name: "Playable arrangements" });
    await songs
      .getByRole("status")
      .filter({ hasText: /public guitar arrangements ready/ })
      .waitFor();
    await page
      .getByRole("searchbox", { name: "Song or artist" })
      .fill("No Surprises");
    await songs
      .getByRole("button", { name: /No Surprises Radiohead/ })
      .first()
      .waitFor();
    assert.ok(desktop.requests.includes("/play/catalog/index.json.gz"));
    assert.deepEqual(
      desktop.requests.filter((url) => /\/catalog\/\d+\.json\.gz$/.test(url)),
      [],
      "Practising and searching do not download song chart shards",
    );
    assert.deepEqual(
      desktop.blocked,
      [],
      "Hosted use only requests public assets",
    );
    assert.deepEqual(desktop.errors, []);
    await desktop.context.close();

    const mobile = await openHostedPlayer(browser, {
      viewport: { width: 320, height: 720 },
      isMobile: true,
      hasTouch: true,
    });
    await mobile.page
      .getByRole("button", { name: "Menu", exact: true })
      .press("Enter");
    await navigation(mobile.page, "Library").press("Enter");
    const phoneLibrary = await checkLibrary(mobile.page);
    await phoneLibrary
      .getByRole("link", { name: "Rhythm exercises" })
      .press("Enter");
    assert.equal(new URL(mobile.page.url()).hash, "#rhythm-exercises");
    const { viewport, documentWidth, bodyWidth } = await mobile.page.evaluate(
      () => ({
        viewport: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
      }),
    );
    assert.equal(viewport, 320);
    assert.ok(
      documentWidth <= viewport && bodyWidth <= viewport,
      `Library overflows at 320px (document ${documentWidth}px, body ${bodyWidth}px)`,
    );
    assert.deepEqual(
      mobile.blocked,
      [],
      "Mobile hosted use only requests public assets",
    );
    assert.deepEqual(mobile.errors, []);
    await mobile.context.close();
    console.log(
      "Learning Library: hosted curriculum, keyboard lesson and rhythm playback, practice backup, Songs search, and 320px layout passed",
    );
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
