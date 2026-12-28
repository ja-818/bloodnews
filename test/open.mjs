// Opens a built extension in a real Chrome, on pages you make up.
import { cpSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

export const chrome = process.env.CHROME ?? ["/usr/bin/chromium", "/usr/bin/google-chrome"].find(existsSync);

/**
 * `dist` is what `blood-ext build` made. `pages` maps a URL to its HTML, or to `(request) => html`. `headers` go with every page, so a test
 * can carry the site's real security rules. `change(dir)` edits a copy of the extension first. Pass the
 * test's own `after` as `after: (close) => t.after(close)` and Chrome closes even when the test fails.
 */
export async function open(dist, { pages, headers = {}, viewport = { width: 1200, height: 800 }, dark = false, change, after }) {
  const dir = mkdtempSync(join(tmpdir(), "blood-ext-"));
  const extension = join(dir, "extension");
  cpSync(dist, extension, { recursive: true });
  change?.(extension);
  const browser = await chromium.launchPersistentContext(join(dir, "profile"), {
    executablePath: chrome,
    channel: chrome ? undefined : "chromium",
    headless: false,
    viewport,
    ignoreDefaultArgs: ["--disable-back-forward-cache"], // On in everyone's Chrome.
    colorScheme: dark ? "dark" : "light",
    reducedMotion: "reduce", // So nothing is still moving when a test looks.
    args: ["--headless=new", `--disable-extensions-except=${extension}`, `--load-extension=${extension}`, "--disable-features=DisableLoadExtensionCommandLineSwitch"],
  });
  await browser.route(/^https?:/, async (route) => {
    const page = pages[route.request().url().split("#")[0]];
    if (page === undefined) return route.fulfill({ status: 404, body: "" });
    const body = typeof page === "function" ? page(route.request()) : page;
    await route.fulfill({ body, contentType: "text/html; charset=utf-8", headers });
  });
  const close = async () => {
    await browser.close();
    rmSync(dir, { recursive: true, force: true });
  };
  after?.(close);
  const page = browser.pages()[0] ?? (await browser.newPage());
  const said = [];
  page.on("console", (m) => said.push(m.text()));
  return {
    page,
    /** What the page and the extension wrote to the console. */
    said,
    /** Goes to a URL and waits until the extension has drawn, or stepped aside. Says which. */
    async visit(url) {
      await page.goto(url);
      return settled(page);
    },
    settled: () => settled(page),
    /** Finds things in the extension's own UI. */
    ui: (selector, options) => page.locator("ext-ui").locator(selector, options),
    close,
  };
}

async function settled(page) {
  await page.waitForFunction(() => document.documentElement.dataset.ext);
  return page.evaluate(() => document.documentElement.dataset.ext);
}
