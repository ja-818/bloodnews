// BloodNews' screenshots for the Chrome Web Store. Everything in them is made up.
import { open } from "./open.mjs";
import { list, RULES, thread } from "./pages.mjs";

const HOME = "https://news.ycombinator.com/";
const ITEM = `${HOME}item?id=2`;
const stories = [
  { id: 1, title: "I rebuilt my grandfather's radio and it picked up a surprise", link: "https://example.org/radio", site: "tinyworkshop.example", points: 412, by: "lamplight", age: "3 hours ago", replies: 118 },
  { id: 2, title: "Ask HN: What small thing did you fix this year?", points: 268, by: "northfield", age: "5 hours ago", replies: 9 },
  { id: 3, title: "A map of every bench in our town", link: "https://example.org/benches", site: "slowwalks.example", points: 197, by: "pilar_m", age: "2 hours ago", replies: 64 },
  { id: 4, title: "Show HN: A calendar that only shows today", link: "https://example.org/today", site: "onlytoday.example", points: 156, by: "quietkeys", age: "4 hours ago", replies: 83 },
  { id: 5, title: "Why old bridges hum in the wind", link: "https://example.org/bridges", site: "spansandarches.example", points: 143, by: "tomasz", age: "7 hours ago", replies: 41 },
  { id: 6, title: "The library that lends out tools, seeds and telescopes", link: "https://example.org/library", site: "shelfnotes.example", points: 121, by: "orla", age: "6 hours ago", replies: 37 },
  { id: 7, title: "Learning to draw at sixty", link: "https://example.org/draw", site: "latepages.example", points: 98, by: "benedikt", age: "8 hours ago", replies: 52 },
  { id: 8, title: "How a lighthouse keeper logged the weather for 40 years", link: "https://example.org/light", site: "coastarchive.example", points: 87, by: "saltmarsh", age: "9 hours ago", replies: 19 },
];
const comments = [
  { id: 21, by: "pilar_m", age: "4 hours ago", text: "The kitchen drawer. It has stuck since we moved in, and I had stopped noticing.<p>It took ten minutes and a candle: rub the wax along the runners. I open it now just because I can." },
  { id: 22, by: "tomasz", depth: 1, age: "4 hours ago", text: "&gt; I had stopped noticing<p>That's the part that gets me. I made a list of things I had stopped noticing, and it was two pages long." },
  { id: 23, by: "northfield", depth: 2, age: "3 hours ago", text: "I might steal that list idea. How far did you get?" },
  { id: 24, by: "tomasz", depth: 3, age: "3 hours ago", text: "Eleven of thirty. The doorbell is next." },
  { id: 25, by: "orla", depth: 1, age: "3 hours ago", text: "Soap works too, if you have no candle around." },
  { id: 26, by: "quietkeys", age: "2 hours ago", text: "My backups. They had been failing since spring and nothing told me.<p>Now a small script shouts when it hasn't heard from them:<p><pre><code>find /backups -mtime -1 | grep -q . || say \"no backup today\"\n</code></pre>" },
  { id: 27, by: "saltmarsh", depth: 1, age: "1 hour ago", text: "The best alarm is the one that goes off when things are too quiet." },
  { id: 28, by: "benedikt", age: "1 hour ago", text: "I learned to say no to meetings without an agenda. Best fix of the year." },
  { id: 29, by: "lamplight", age: "1 hour ago", text: "A squeaky bike. It was the saddle, not the chain." },
];
const text = "Not the big projects. I mean the small annoying thing you walked past for months, until one day you just fixed it.";

const dist = new URL("../app/dist", import.meta.url).pathname;
const b = await open(dist, {
  headers: RULES,
  viewport: { width: 1280, height: 800 },
  pages: { [HOME]: list(stories), [ITEM]: thread({ ...stories[1] }, comments, { text }) },
});
const shot = (name) => b.page.screenshot({ path: new URL(`../app/store/${name}.png`, import.meta.url).pathname });
await b.visit(HOME);
await shot("1-stories");
await b.visit(ITEM);
await shot("2-comments");
await b.page.evaluate(() => scrollTo(0, 420));
await b.ui(".themes .dark").evaluate((el) => el.click());
await b.page.waitForFunction(() => document.querySelector("ext-ui").dataset.theme === "dark");
await b.page.waitForTimeout(300); // The lines fade to their new color.
await shot("3-dark");
await b.close();
