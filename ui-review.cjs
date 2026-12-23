const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  { pathToFileURL } = require("node:url"),
  path = require("node:path");
(async () => {
  const executablePath = process.env.CHROMIUM_PATH;
  const b = await chromium.launch({
    ...(executablePath
      ? { executablePath }
      : process.env.BUNDLED_BROWSER
        ? {}
        : { channel: "chrome" }),
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    const p = await b.newPage({ reducedMotion: "reduce" });
    p.setDefaultTimeout(25000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript(() => {
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: {
          enumerateDevices: async () => [],
          getUserMedia: async () => {
            throw new DOMException("Denied for this test", "NotAllowedError");
          },
        },
      });
    });
    await p.goto(pathToFileURL(path.resolve("web/index.html")).href);
    const nav = p.getByRole("navigation", {
      name: "Main",
      includeHidden: true,
    });
    const tab = (name) => nav.getByRole("button", { name, exact: true });
    await tab("Home").waitFor();
    assert.equal(await tab("Home").getAttribute("aria-current"), "page");
    assert.equal(await tab("Community").count(), 0);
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
                // Rows that scroll sideways on purpose.
                !e.closest(".tabs,.songFilters,.learningFilters") &&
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
    for (const name of ["Home", "Songs", "Studio", "Library"]) {
      await tab(name).click();
      assert.equal(await tab(name).getAttribute("aria-current"), "page");
      await inspect(name);
      if (name === "Studio") {
        const more = p.getByRole("button", { name: "More", exact: true });
        await more.click();
        await inspect("Studio options");
        await p.getByRole("button", { name: "Studio settings" }).click();
        const settings = p.getByRole("dialog", { name: "Studio settings" });
        await settings.waitFor();
        await inspect("Studio settings");
        await p.keyboard.press("Escape");
        await settings.waitFor({ state: "hidden" });

        const learn = p.getByRole("button", { name: "Learn", exact: true });
        const playAlong = p.getByRole("button", {
          name: "Play Along",
          exact: true,
        });
        await playAlong.click();
        await learn.click();
        await p.locator("#tab0 .rhythmSlots").waitFor();

        const play = p.getByRole("button", { name: "Play", exact: true });
        const pause = p.getByRole("button", { name: "Pause", exact: true });
        await p.getByTitle("Restart", { exact: true }).click();
        const markers = p.locator(".noteCues");
        await markers.locator("circle").first().waitFor();
        const restingMarkers = await markers.innerHTML();
        await play.click();
        await pause.waitFor();
        await p.waitForFunction(
          () =>
            parseFloat(
              document.querySelector(".studioStrip .rail i")?.style.width,
            ) > 0,
        );
        assert.equal(await markers.innerHTML(), restingMarkers);
        await pause.click();
        await play.waitFor();

        await p.context().setOffline(true);
        try {
          await more.click();
          await p.getByRole("button", { name: "Record", exact: true }).click();
          await p.getByText(/microphone access/i).waitFor();
          assert.equal(
            await p.getByRole("button", { name: "Stop recording" }).count(),
            0,
          );
          await play.click();
          await pause.waitFor();
          await pause.click();
        } finally {
          await p.context().setOffline(false);
        }

        await p.locator("#tab1").click();
        await p.waitForFunction(() =>
          document
            .querySelector("#stringGuide")
            ?.getAttribute("aria-label")
            ?.startsWith("D "),
        );
        assert.ok(
          (await p.locator(".noteCues text").allTextContents()).every((n) =>
            /^[1-4]$/.test(n),
          ),
        );
        await p.locator("#whole").click();
        await inspect("Full guitar");
        await p.getByText("2D", { exact: true }).click();
        await inspect("2D");

        await tab("Songs").click();
        await p
          .locator("button.entry")
          .filter({ hasText: "House of the Rising Sun" })
          .click();
        await p
          .getByRole("heading", {
            name: "House of the Rising Sun",
            exact: true,
          })
          .waitFor();
        await p.locator("#tab0 .gridNotes").waitFor();
        await p.locator("#tab3").click();
        await p.waitForSelector('#neck[data-grip="F"]');
        await p.waitForFunction(() =>
          document
            .querySelector("#stringGuide")
            ?.getAttribute("aria-label")
            ?.startsWith("F "),
        );
        await p.locator("#tab2").click();
        await p.waitForFunction(() =>
          document
            .querySelector("#stringGuide")
            ?.getAttribute("aria-label")
            ?.startsWith("D "),
        );
      }
      if (name === "Songs") {
        await p.getByText("Add song", { exact: true }).click();
        await inspect("Editor");
        await p.keyboard.press("Escape");
        await p.getByRole("dialog").waitFor({ state: "hidden" });
      }
    }
    const settings = p.getByRole("button", { name: "Settings", exact: true });
    await settings.click();
    await inspect("Backups");
    await p.keyboard.press("Escape");
    await p.getByRole("dialog").waitFor({ state: "hidden" });

    await p.setViewportSize({ width: 390, height: 900 });
    const menu = p.getByRole("button", { name: "Menu", exact: true });
    await menu.waitFor();
    assert.equal(await menu.getAttribute("aria-expanded"), "false");
    await menu.click();
    await tab("Home").waitFor();
    assert.equal(await menu.getAttribute("aria-expanded"), "true");
    await p.keyboard.press("Escape");
    await tab("Home").waitFor({ state: "hidden" });
    assert.equal(await menu.getAttribute("aria-expanded"), "false");
    await menu.click();
    await tab("Home").click();
    await tab("Home").waitFor({ state: "hidden" });
    await menu.click();
    await tab("Library").click();
    await tab("Library").waitFor({ state: "hidden" });
    assert.equal(await menu.getAttribute("aria-expanded"), "false");
    console.log("Results", errors);
    assert.equal(errors.length, 0);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
