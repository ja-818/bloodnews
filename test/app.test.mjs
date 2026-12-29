// BloodNews, in a real Chrome, on a made-up thread with the site's own security rules.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { open } from "./open.mjs";
import { EDIT, GUIDELINES, ITEM, LIST, MINE, MISSING, NO_FAVORITES, ONE_COMMENT, PAST, PERSON, POLL, REMARKS, REPLY, RULES, THREAD } from "./pages.mjs";

const HOME = "https://news.ycombinator.com/";
const DIST = new URL("../app/dist", import.meta.url).pathname;
const hn = (t, options = {}) => open(DIST, { headers: RULES, after: (close) => t.after(close), ...options, pages: { [ITEM]: THREAD, ...options.pages } });
const words = (locator) => locator.evaluateAll((all) => all.map((el) => el.textContent));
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
    assert.deepEqual(await words(b.ui("[id='h201'] .acts a")), ["Reply"]);
    assert.deepEqual(await b.ui("[id='201'] > .own .text > *").evaluateAll((els) => els.map((el) => [el.tagName, el.textContent])), [
      ["P", "First line."],
      ["BLOCKQUOTE", "a quoted line"],
      ["P", "See https://example.org/?a=1&b=2 and this."],
    ]);
    assert.equal(await b.ui("[id='201'] > .own .text a").getAttribute("href"), "https://example.org/?a=1&b=2");
    assert.equal(await b.ui("[id='203'] > .own .text pre").textContent(), "  let x = 1 < 2\n  let y = 2\n");
    assert.equal(await b.ui("[id='h201'] .tag").textContent(), "OP");
    assert.equal(await b.ui("[id='h205'] .tag").textContent(), "new");
    assert.match(await b.ui("[id='202'] > .own .text").getAttribute("class"), /faded/);
    assert.equal(await b.ui("[id='204'] > .own .text").textContent(), "[deleted]");
    assert.equal(await b.page.evaluate(() => window.flashes), 0);
  });

  test("lists stories, with everything the original has", async (t) => {
    const past = `${HOME}front`;
    const b = await hn(t, { pages: { [HOME]: LIST, [past]: PAST } });
    assert.equal(await b.visit(HOME), "on");
    const facts = await b.ui(".row").evaluateAll((rows) => rows.map((row) => [...row.querySelectorAll(".points, h2, .meta > *, .talk")].map((el) => el.textContent)));
    assert.deepEqual(facts, [
      ["42", "A story & more", "example.org", "5h ago", "36"],
      ["7", "Ask HN: Is this on?", "5h ago", "1"],
      ["1", "A quiet one", "example.net", "5h ago", "0"],
      ["", "Somebody is hiring", "example.com", "5h ago"],
    ]);
    assert.equal(await b.ui(".talk").nth(1).getAttribute("aria-label"), "1 comment");
    assert.equal(await b.ui("h2 a").first().getAttribute("href"), "https://example.org/post");
    assert.equal(await b.ui("[aria-current]").textContent(), "Top");
    assert.equal(await b.ui(".end > a").textContent(), "vera");

    await b.ui(".row .vote").nth(0).click();
    await b.ui(".row .vote").nth(1).click();
    await b.page.waitForFunction(() => window.votes.length === 2);
    assert.deepEqual(await b.page.evaluate(() => window.votes), ["up_100", "un_101"]);

    await b.ui(".bar .tabs a", { hasText: "Past" }).click();
    await b.page.waitForURL(past);
    await b.settled();
    assert.equal(await b.ui(".intro").textContent(), "Stories from January 1, 2026 (UTC). Go back a day.");
    assert.equal(await b.ui("[aria-current]").textContent(), "Past");
  });

  test("more stories look the same, and so does every other page", async (t) => {
    const next = LIST.replaceAll("A quiet one", "On page two").replace("?p=2", "?p=3");
    const b = await hn(t, { pages: { [HOME]: LIST, [`${HOME}?p=2`]: next, [`${HOME}newcomments`]: REMARKS, [`${HOME}user?id=marta`]: PERSON, [`${HOME}favorites?id=marta`]: NO_FAVORITES, [`${HOME}newsguidelines.html`]: GUIDELINES } });
    await b.visit(HOME);
    await b.ui(".wide", { hasText: "More stories" }).click();
    await b.page.waitForURL("**/?p=2");
    assert.equal(await b.settled(), "on");
    assert.equal(await b.ui("h2").nth(2).textContent(), "On page two");
    assert.equal(await b.ui("[aria-current]").textContent(), "Top");

    await b.ui(".foot a", { hasText: "New comments" }).click();
    await b.page.waitForURL("**/newcomments");
    assert.equal(await b.settled(), "on");
    assert.equal(await b.ui("h1").textContent(), "New Comments");
    assert.deepEqual(await words(b.ui(".on, .who, .age, .text")), ["A story & more", "ines", "now", "One.", "Another story", "oskar", "now", "Two."]);
    assert.equal(await b.ui(".on a").first().getAttribute("href"), "item?id=100#501");
    assert.equal(await b.ui(".wide").getAttribute("href"), "newcomments?next=502");

    assert.equal(await b.visit(`${HOME}user?id=marta`), "on");
    assert.equal(await b.ui("h1").textContent(), "marta");
    assert.deepEqual(await words(b.ui(".meta > *, .text > *")), ["321 karma", "Joined January 2, 2020", "I like old radios.", "And tea."]);
    await b.ui("main .tabs a", { hasText: "Favorites" }).click();
    await b.page.waitForURL("**/favorites?id=marta");
    assert.equal(await b.settled(), "on");
    assert.equal(await b.ui(".intro").textContent(), "marta hasn't added any favorite submissions yet.");
    assert.equal(await b.ui("[aria-current]").textContent(), "Favorites");

    await b.ui(".foot a", { hasText: "Guidelines" }).click();
    await b.page.waitForURL("**/newsguidelines.html");
    assert.equal(await b.settled(), "on");
    assert.deepEqual(await b.ui(".reading > *").evaluateAll((all) => all.map((el) => `${el.tagName} ${el.textContent}`)), ["H1 House rules", "H2 Tea", "P Warm the pot first.", "H2 Biscuits", "P One each."]);
  });

  test("a poll shows its answers, and takes your vote", async (t) => {
    const url = `${HOME}item?id=100&poll`;
    const b = await hn(t, { pages: { [url]: POLL } });
    assert.equal(await b.visit(url), "on");
    assert.deepEqual(await words(b.ui(".choice")), ["40Tea", "10Coffee"]);
    const [tea, coffee] = await b.ui(".share").evaluateAll((all) => all.map((el) => el.getBoundingClientRect().width));
    assert.equal(Math.round(tea / coffee), 4);
    await b.ui(".choice .vote").nth(1).click();
    await b.page.waitForFunction(() => window.votes[0] === "up_111");
    assert.equal(await b.ui("article").count(), 1);
  });

  test("your own profile, with your settings as Hacker News has them", async (t) => {
    const url = `${HOME}user?id=vera`;
    const b = await hn(t, { pages: { [url]: MINE, [`${url}&settings=1`]: MINE } });
    assert.equal(await b.visit(url), "on");
    assert.equal(await b.ui(".text").textContent(), "Hello, I am Vera.");
    await b.ui(".meta a", { hasText: "Settings" }).click();
    await b.page.waitForURL("**settings=1");
    assert.equal(await b.settled(), "off");
    assert.ok(await b.page.locator("textarea").isVisible());
  });

  test("every page fits a phone", async (t) => {
    const urls = { [HOME]: LIST, [`${HOME}newcomments`]: REMARKS, [`${HOME}user?id=marta`]: PERSON, [`${HOME}item?id=9`]: POLL };
    const b = await hn(t, { viewport: { width: 360, height: 700 }, pages: urls });
    for (const url of [ITEM, ...Object.keys(urls)]) {
      assert.equal(await b.visit(url), "on");
      assert.ok(await b.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), url);
      // The bar leaves room for the icon in the corner.
      const icon = await b.page.locator("ext-switch button").boundingBox();
      const end = await b.ui(".end").evaluate((el) => el.lastElementChild.getBoundingClientRect().right);
      assert.ok(end <= icon.x, `${url}: ${end} is under the icon at ${icon.x}`);
    }
  });

  test("nothing in a comment can run", async (t) => {
    const b = await hn(t);
    await b.visit(ITEM);
    assert.equal(await b.ui("[id='206'] > .own .text").textContent(), "click meCareful.");
    assert.equal(await b.ui("[id='206'] > .own .text :is(a, img, script)").count(), 0);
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
    await b.ui(".count button").click();
    await b.ui("[id='202']").waitFor({ state: "detached" });
    assert.equal(await b.ui("article").count(), 32);
    assert.equal(await b.ui(".count button").textContent(), "Open all");
  });

  test("votes through the original page", async (t) => {
    const b = await hn(t);
    await b.visit(ITEM);
    await b.ui(".story .vote").click();
    await b.ui("[id='201'] > .own .acts .vote").click();
    await b.ui("[id='202'] > .own .acts .vote.on").click();
    await b.page.waitForFunction(() => window.votes.length === 3);
    assert.deepEqual(await b.page.evaluate(() => window.votes), ["up_100", "up_201", "un_202"]);
    assert.equal(await b.ui("[id='201'] > .own .acts .vote").getAttribute("aria-pressed"), "true");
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

  test("answers on Hacker News' reply page, and leaves its other forms alone", async (t) => {
    let sent;
    const url = `${HOME}reply?id=202&goto=item%3Fid%3D100%23202`;
    const edit = `${HOME}edit?id=202`;
    const b = await hn(t, { pages: { [url]: REPLY, [edit]: EDIT, [`${HOME}comment`]: (request) => { sent = request.postData(); return "ok"; } } });
    assert.equal(await b.visit(edit), "off");
    assert.equal(await b.visit(url), "on");
    assert.match(await b.ui(".story").textContent(), /oskar.*Not a popular view\./s);
    await b.page.waitForFunction(() => document.querySelector("ext-ui").shadowRoot.activeElement?.tagName === "TEXTAREA");
    await b.page.keyboard.type("I agree");
    await b.ui(".post").click();
    await b.page.waitForURL("**/comment");
    assert.deepEqual(Object.fromEntries(new URLSearchParams(sent)), { parent: "202", hmac: "abc123", text: "I agree" });
  });

  test("light, dark or the system's, from the bar", async (t) => {
    const b = await hn(t, { dark: true });
    await b.visit(ITEM);
    const back = () => b.ui(".page").evaluate((el) => getComputedStyle(el).backgroundColor);
    const pressed = () => b.ui(".themes button").evaluateAll((all) => all.filter((el) => getComputedStyle(el).backgroundColor !== "rgba(0, 0, 0, 0)").map((el) => el.title));
    const [light, dark] = ["rgb(253, 252, 249)", "rgb(22, 21, 19)"];
    assert.deepEqual([await back(), await pressed()], [dark, ["Same as your system"]]);
    await b.ui(".themes .light").click();
    await b.page.waitForFunction(() => document.querySelector("ext-ui").dataset.theme === "light");
    assert.deepEqual([await back(), await pressed()], [light, ["Light"]]);
    await b.page.reload();
    await b.settled();
    assert.equal(await back(), light);
    await b.ui(".themes .system").click();
    await b.page.waitForFunction(() => document.querySelector("ext-ui").dataset.theme === "system");
    assert.equal(await back(), dark);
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
    await b.ui("[id='300'] > .own .text").waitFor({ state: "detached" });
    await b.ui("[id='201'] > .own .text a").click();
    await b.page.waitForURL(link);
    await b.page.goBack({ waitUntil: "commit" });
    await b.page.waitForFunction(() => window.alive);
    assert.equal(await b.ui("[id='203']").count(), 0);
    await b.ui("[id='h202'] .fold").click();
    await b.ui("[id='203']").waitFor();
    assert.equal(await b.ui("[id='300'] > .own .text").count(), 0);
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
    assert.match(await b.ui(".story").textContent(), /A story & more.*oskar.*Parent.*Not a popular view\./s);
    assert.equal(await b.ui(".write").textContent(), "Write a reply…");
    assert.equal(await b.ui("article").count(), 1);
  });

  test("the original comes back when asked, on pages it doesn't know, and when Blood breaks", async (t) => {
    const missing = "https://news.ycombinator.com/item?id=2";
    const shown = (b) => b.page.evaluate(() => getComputedStyle(document.body).display !== "none" && !document.querySelector("ext-ui"));

    const b = await hn(t, { pages: { [missing]: MISSING } });
    await b.visit(ITEM);
    await b.page.locator("ext-switch button").click();
    await b.page.waitForFunction(() => document.documentElement.dataset.ext === "off");
    assert.ok(await shown(b));
    await b.page.locator("ext-switch button").click();
    await b.page.waitForFunction(() => document.documentElement.dataset.ext === "on");
    assert.equal(await b.visit(missing), "off");
    assert.ok(await shown(b));

    const broken = await hn(t, { change: (dir) => writeFileSync(join(dir, "app.wasm"), "not wasm") });
    assert.equal(await broken.visit(ITEM), "off");
    assert.ok(await shown(broken));
    assert.ok(broken.said.some((line) => line.includes("showing the original page")));
  });
});
