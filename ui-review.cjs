const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  { pathToFileURL } = require("node:url"),
  path = require("node:path");
(async () => {
  const b = await chromium.launch({
    ...(process.env.BUNDLED_BROWSER ? {} : { channel: "chrome" }),
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    const p = await b.newPage({ reducedMotion: "reduce" });
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(pathToFileURL(path.resolve("web/index.html")).href);
    await p.getByText("Open song").waitFor();
    async function inspect(name) {
      for (const width of [1440, 820, 390, 320]) {
        await p.setViewportSize({ width, height: 900 });
        await p.evaluate(
          () =>
            new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(() => r())),
            ),
        );
        const v = await p.evaluate(() => {
          const visible = (e) =>
            !e.closest("details:not([open])") &&
            e.getClientRects().length &&
            e.getBoundingClientRect().width;
          const outside = [
            ...document.querySelectorAll(
              "main,header,main button,main input,main select,main h1,main h2",
            ),
          ]
            .filter(
              (e) =>
                visible(e) &&
                !e.closest(".tabs") &&
                e.getBoundingClientRect().right > innerWidth + 2,
            )
            .map((e) => e.outerHTML.slice(0, 65));
          const unnamed = [
            ...document.querySelectorAll(
              "button,input:not([type=hidden]),select,textarea",
            ),
          ]
            .filter(
              (e) =>
                visible(e) &&
                !(
                  e.getAttribute("aria-label") ||
                  e.getAttribute("title") ||
                  e.closest("label")?.innerText.trim() ||
                  (e.tagName === "BUTTON" && e.innerText.trim())
                ),
            )
            .map((e) => e.outerHTML.slice(0, 72));
          const rects = [...document.querySelectorAll(".noteCues rect")].map(
            (e) => e.getBoundingClientRect(),
          );
          const collision = rects.some((r, i) =>
            rects
              .slice(i + 1)
              .some((q) => q.left < r.right && q.right > r.left),
          );
          return {
            overflow: document.documentElement.scrollWidth - innerWidth,
            outside,
            unnamed,
            collision,
          };
        });
        if (
          v.overflow > 1 ||
          v.outside.length ||
          v.unnamed.length ||
          v.collision
        )
          console.log(name, width, JSON.stringify(v));
        if (
          v.overflow > 1 ||
          v.collision ||
          v.outside.length ||
          v.unnamed.length
        )
          errors.push(name + width);
      }
      await p.setViewportSize({ width: 1440, height: 900 });
    }
    for (const name of [
      "Today",
      "Songs",
      "Studio",
      "Learn",
      "Jam",
      "Progress",
      "Community",
    ]) {
      if (["Community", "Progress"].includes(name))
        await p.locator(".extras>button").click();
      await p
        .locator("nav")
        .getByRole("button", { name, exact: true })
        .last()
        .click();
      await inspect(name);
      if (name === "Learn") {
        await p.locator("summary").first().click();
        await inspect("Learning path");
      }
      if (name === "Jam") {
        await p.getByLabel("Part", { exact: true }).selectOption("Lead");
        await inspect("Lead");
      }
      if (name === "Studio") {
        await p.getByRole("button", { name: "Studio settings" }).click();
        await inspect("Studio settings");
        await p.keyboard.press("Escape");
        await p.locator("#tab1").click();
        await p.waitForFunction(() =>
          document
            .querySelector("#stringGuide")
            ?.getAttribute("aria-label")
            .startsWith("D "),
        );
        const notes = await p.locator(".noteCues text").allTextContents();
        assert.deepEqual(notes.filter((x) => !/^\d+$/.test(x)).sort(), [
          "A",
          "D",
          "D",
          "F♯",
        ]);
        await p.getByRole("button", { name: "Notes", exact: true }).click();
        await p.waitForSelector(".noteCues", { state: "hidden" });
        await p.getByRole("button", { name: "Notes", exact: true }).click();
        await p.locator("#perspective").click();
        await p.locator("#whole").click();
        await inspect("Full guitar");
        await p.getByText("2D", { exact: true }).click();
        await inspect("2D");
      }
      if (name === "Songs") {
        await p.getByText("Add song", { exact: true }).click();
        await inspect("Editor");
        await p.keyboard.press("Escape");
      }
    }
    await p.getByRole("button", { name: "Settings", exact: true }).click();
    await inspect("Backups");
    console.log("Results", errors);
    assert.equal(errors.length, 0);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
