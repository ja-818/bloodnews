// BloodNews, in a real Chrome, on a made-up thread with the site's own security rules.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { open } from "./open.mjs";
import { ITEM, LIST, MISSING, ONE_COMMENT, PAST, POLL, RULES, THREAD } from "./pages.mjs";

const DIST = new URL("../app/dist", import.meta.url).pathname;
const hn = (t, options = {}) => open(DIST, { headers: RULES, after: (close) => t.after(close), ...options, pages: { [ITEM]: THREAD, ...options.pages } });
const top = (locator) => locator.evaluate((el) => Math.abs(Math.round(el.getBoundingClientRect().top)));

// Each test has a browser of its own, so they can share the wait.
describe("BloodNews", { concurrency: 4 }, () => {
  test("draws the thread over the original, which never shows", async (t) => {
    const b = await hn(t);
    await b.page.addInitScript(() => {
      window.flashes = 0;
      const look = () => {
        if (document.body && getComputedStyle(document.body).display !== "none") window.flashes++;
        requestAnimationFrame(look);
      };
      look();
    });
    assert.equal(await b.visit(ITEM), "on");
    assert.equal(await b.ui("h1").textContent(), "A story & more");
    assert.equal(await b.ui("article").count(), 36);
    assert.equal(await b.ui("article.top").count(), 32);
    assert.deepEqual(await b.ui("[id='201'] > .text > *").evaluateAll((els) => els.map((el) => [el.tagName, el.textContent])), [
      ["P", "First line."],
      ["BLOCKQUOTE", "a quoted line"],
      ["P", "See https://example.org/?a=1&b=2 and this."],
    ]);
    assert.equal(await b.ui("[id='201'] > .text a").getAttribute("href"), "https://example.org/?a=1&b=2");
    assert.equal(await b.ui("[id='203'] > .text pre").textContent(), "  let x = 1 < 2\n  let y = 2\n");
    assert.equal(await b.ui("[id='h201'] .tag").textContent(), "OP");
    assert.equal(await b.ui("[id='h205'] .tag").textContent(), "new");
    assert.match(await b.ui("[id='202'] > .text").getAttribute("class"), /faded/);
    assert.equal(await b.ui("[id='204'] > .text").textContent(), "[deleted]");
    assert.equal(await b.page.evaluate(() => window.flashes), 0);
  });

  test("lists stories, with everything the original has", async (t) => {
    const home = "https://news.ycombinator.com/";
    const past = `${home}front`;
    const b = await hn(t, { pages: { [home]: LIST, [past]: PAST } });
    assert.equal(await b.visit(home), "on");
    const facts = await b.ui(".row").evaluateAll((rows) => rows.map((row) => [...row.querySelectorAll("h2, .meta > *")].map((el) => el.textContent)));
    assert.deepEqual(facts, [
      ["A story & more", "▲ 42", "36 comments", "example.org", "marta", "5h ago"],
      ["Ask HN: Is this on?", "▲ 7", "1 comment", "oskar", "5h ago"],
      ["A quiet one", "▲ 1", "Discuss", "example.net", "ines", "5h ago"],
      ["Somebody is hiring", "example.com", "5h ago"],
    ]);
    assert.equal(await b.ui("h2 a").first().getAttribute("href"), "https://example.org/post");
    assert.equal(await b.ui("[aria-current]").textContent(), "Top");
    assert.equal(await b.ui(".bar .quiet").first().textContent(), "vera");
    assert.equal(await b.ui("a.write").getAttribute("href"), "?p=2");

    await b.ui(".row .vote").nth(0).click();
    await b.ui(".row .vote").nth(1).click();
    await b.page.waitForFunction(() => window.votes.length === 2);
    assert.deepEqual(await b.page.evaluate(() => window.votes), ["up_100", "un_101"]);

    await b.ui(".tabs a", { hasText: "Past" }).click();
    await b.page.waitForURL(past);
    await b.settled();
    assert.equal(await b.ui(".intro").textContent(), "Stories from January 1, 2026 (UTC). Go back a day.");
    assert.equal(await b.ui("[aria-current]").textContent(), "Past");
  });

  test("a list and a thread both fit a phone", async (t) => {
    const home = "https://news.ycombinator.com/";
    const b = await hn(t, { viewport: { width: 360, height: 700 }, pages: { [home]: LIST } });
    for (const url of [home, ITEM]) {
      await b.visit(url);
      assert.ok(await b.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), url);
    }
    await b.visit(home);
    assert.ok(await b.ui(".row .meta").evaluateAll((all) => all.every((el) => el.scrollWidth <= el.clientWidth && el.clientHeight < 40)));
  });

  test("nothing in a comment can run", async (t) => {
    const b = await hn(t);
    await b.visit(ITEM);
    assert.equal(await b.ui("[id='206'] > .text").textContent(), "click meCareful.");
    assert.equal(await b.ui("[id='206'] > .text :is(a, img, script)").count(), 0);
  });

  test("folds one thread, or all of them", async (t) => {
    const b = await hn(t);
    await b.visit(ITEM);
    await b.ui("[id='h201'] .fold").click();
    await b.ui("[id='h201'] .fold", { hasText: "4 replies" }).waitFor();
    assert.equal(await b.ui("[id='h201'] .fold").textContent(), "4 replies +");
    assert.equal(await b.ui("article").count(), 32);
    await b.ui("[id='h201'] .fold").click();
    await b.ui("[id='202']").waitFor();
    await b.ui("[id='202'] > .line").click();
    await b.ui("[id='203']").waitFor({ state: "detached" });
    assert.equal(await b.ui("[id='205']").count(), 1);
    await b.ui(".count .quiet").click();
    await b.ui("[id='202']").waitFor({ state: "detached" });
    assert.equal(await b.ui("article").count(), 32);
    assert.equal(await b.ui(".count .quiet").textContent(), "Open all");
  });

  test("votes through the original page", async (t) => {
    const b = await hn(t);
    await b.visit(ITEM);
    await b.ui(".story .vote").click();
    await b.ui("[id='201'] > .acts .vote").click();
    await b.ui("[id='202'] > .acts .vote.on").click();
    await b.page.waitForFunction(() => window.votes.length === 3);
    assert.deepEqual(await b.page.evaluate(() => window.votes), ["up_100", "up_201", "un_202"]);
    assert.equal(await b.ui("[id='201'] > .acts .vote").getAttribute("aria-pressed"), "true");
  });

  test("posts a comment through the original form", async (t) => {
    let sent;
    const b = await hn(t, { pages: { "https://news.ycombinator.com/comment": (request) => { sent = request.postData(); return "ok"; } } });
    await b.visit(ITEM);
    assert.equal(await b.ui("textarea").count(), 0);
    await b.ui(".write").click();
    await b.ui("textarea").waitFor();
    await b.page.waitForFunction(() => document.querySelector("ext-ui").shadowRoot.activeElement?.tagName === "TEXTAREA");
    await b.page.keyboard.type("Two lines & a sign\nwith = in it");
    await b.ui(".post").click();
    await b.page.waitForURL("**/comment");
    assert.deepEqual(Object.fromEntries(new URLSearchParams(sent)), { parent: "100", hmac: "abc123", text: "Two lines & a sign\r\nwith = in it" });
  });

  test("remembers dark mode, and starts from the system's", async (t) => {
    const b = await hn(t, { dark: true });
    await b.visit(ITEM);
    assert.equal(await b.ui(".page.dark").count(), 1);
    assert.equal(await b.page.evaluate(() => document.documentElement.style.colorScheme), "dark");
    await b.ui(".bar .quiet", { hasText: "Light" }).click();
    await b.ui(".page:not(.dark)").waitFor();
    await b.page.reload();
    await b.settled();
    assert.equal(await b.ui(".page.dark").count(), 0);
  });

  test("goes to the linked comment, the next thread, and back to where you were", async (t) => {
    const b = await hn(t);
    await b.visit(`${ITEM}#310`);
    assert.equal(await top(b.ui("[id='310']")), 0);
    await b.ui(".next").click();
    await b.page.waitForFunction(() => Math.abs(document.querySelector("ext-ui").shadowRoot.getElementById("311").getBoundingClientRect().top) < 1);
    const before = await b.page.evaluate(() => scrollY);
    await b.page.reload();
    await b.settled();
    assert.equal(await b.page.evaluate(() => scrollY), before);
  });

  test("an address with a stray % still works", async (t) => {
    const b = await hn(t);
    assert.equal(await b.visit(`${ITEM}#%`), "on");
    await b.ui("[id='h201'] .fold").click();
    await b.ui("[id='202']").waitFor({ state: "detached" });
  });

  test("the back button returns to the page as you left it, still working", async (t) => {
    const link = "https://example.org/?a=1&b=2";
    const b = await hn(t, { pages: { [link]: "<p>The article</p>" } });
    await b.visit(ITEM);
    await b.page.evaluate(() => { window.alive = true; });
    await b.ui("[id='202'] > .line").click();
    await b.ui("[id='203']").waitFor({ state: "detached" });
    await b.ui("[id='h300'] .fold").click();
    await b.ui("[id='300'] > .text").waitFor({ state: "detached" });
    await b.ui("[id='201'] > .text a").click();
    await b.page.waitForURL(link);
    await b.page.goBack({ waitUntil: "commit" });
    await b.page.waitForFunction(() => window.alive);
    assert.equal(await b.ui("[id='203']").count(), 0);
    await b.ui("[id='h202'] .fold").click();
    await b.ui("[id='203']").waitFor();
    assert.equal(await b.ui("[id='300'] > .text").count(), 0);
    await b.ui("[id='h201'] .fold").click();
    await b.ui("[id='202']").waitFor({ state: "detached" });
    assert.equal(await b.ui("article").count(), 32);
  });

  test("folding from far down a thread leaves you at its first line", async (t) => {
    const b = await hn(t, { viewport: { width: 390, height: 300 } });
    await b.visit(ITEM);
    await b.ui("[id='205']").evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" }));
    await b.ui("[id='h201'] .fold").evaluate((el) => el.click());
    await b.ui("[id='202']").waitFor({ state: "detached" });
    const at = await top(b.ui("[id='h201']"));
    assert.ok(at < 300, `the folded line is at ${at}`);
    assert.ok(await b.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  });

  test("a single comment's page has its text, its story and its replies", async (t) => {
    const url = "https://news.ycombinator.com/item?id=202";
    const b = await hn(t, { pages: { [url]: ONE_COMMENT } });
    assert.equal(await b.visit(url), "on");
    assert.match(await b.ui(".story").textContent(), /On: A story & more.*oskar.*Not a popular view\..*Go to parent/s);
    assert.equal(await b.ui(".write").textContent(), "Write a reply");
    assert.equal(await b.ui("article").count(), 1);
  });

  test("the original comes back when asked, on pages it doesn't know, and when Blood breaks", async (t) => {
    const poll = "https://news.ycombinator.com/item?id=1";
    const missing = "https://news.ycombinator.com/item?id=2";
    const shown = (b) => b.page.evaluate(() => getComputedStyle(document.body).display !== "none" && !document.querySelector("ext-ui"));

    const b = await hn(t, { pages: { [poll]: POLL, [missing]: MISSING } });
    await b.visit(ITEM);
    await b.ui(".bar .quiet").last().click();
    await b.page.waitForFunction(() => document.documentElement.dataset.ext === "off");
    assert.ok(await shown(b));
    for (const url of [poll, missing]) {
      assert.equal(await b.visit(url), "off");
      assert.ok(await shown(b));
    }

    const broken = await hn(t, { change: (dir) => writeFileSync(join(dir, "app.wasm"), "not wasm") });
    assert.equal(await broken.visit(ITEM), "off");
    assert.ok(await shown(broken));
    assert.ok(broken.said.some((line) => line.includes("showing the original page")));
  });
});
