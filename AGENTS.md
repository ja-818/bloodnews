# How to build this extension

It's a Chrome extension written in Blood. Yours to change: `app/` and `test/`. `ext/` is the library, blood-extensions. Read `app/app.blood` first: it's a whole extension in 50 lines.

## Steps

1. Set `matches` in `app/extension.json` to the pages it's for.
2. Save the real page's HTML outside the project and look at its markup. Don't guess selectors, and don't keep people's content: make up a small page in `test/pages.mjs`.
3. Write `start`, then `draw`, then `on`. Test `start` in `app/tests.blood` with `ext.Page.of(url, html)`. That needs no browser.
4. `blood-ext build`, then a browser test in `test/app.test.mjs`, with the site's real `content-security-policy` header.
5. Finish with `blood check`, `blood lint`, `blood test` and `npm test`. Look at a screenshot too.

`blood-ext run` never ends: it's for the person, who sees each change as you save it. Use `build` yourself.

## Publishing

Only the person publishes. You get it ready:

1. `app/icon.png`: 128 by 128, with the drawing in the middle 96 and nothing around it. `app/icon-off.png` is the same in another color, for when it's off.
2. `app/store/description.txt`: what it does for people, in plain words.
3. `test/shots.mjs`, then `npm run shots`: 1 to 5 screenshots, 1280 by 800.
4. Raise `version` in `app/extension.json` if there was a release before.
5. `blood-ext pack`. Fix what it says. It makes the zip and `answers.md`, with a text for every box of the store's form.
6. Read `answers.md` against the code. Every sentence must be true.

Without the store: the person puts that zip in a GitHub release, and anyone installs it with `blood-ext install OWNER/REPO`. `blood-ext install FILE.zip` puts it in this computer's browser. It asks for the person's password, so they run it, not you.

## Reading the page

`page.doc` is the page as it was when it opened. Nodes are numbers; `ext.ROOT` is the whole page.

| Call | Gives |
|---|---|
| `doc.first(node, sel)` | the first match inside `node`, as an `Option` |
| `doc.all(node, sel)` | every match, in order |
| `doc.text(node)`, `doc.text_of(node, sel)` | its text; the second one is trimmed, and empty without a match |
| `doc.attr(node, name)` | an attribute, or an empty string |
| `doc.children(node)`, `doc.tag(node)`, `doc.is_text(node)` | for walking through it |
| `doc.draw(node, mut v)` | draws that piece in your UI, safely |
| `page.saved(key)` | what `cmds.storage_set(key, ...)` saved |
| `page.url` | the address |
| `page.theme` | `light`, `dark`, or `system` until the reader picks one |

Selectors find one element: `tr.row`, `#id`, `[name=value]`, `[href^=start]`. No spaces or commas: search again inside what you found.

## Doing things, from `on`

- `ext.click(mut cmds, sel)` and `ext.submit(mut cmds, form, field, value)` act on the original page, so the site's own code and the reader's login do the work. These two take any CSS selector. An id that starts with a digit needs `[id='123']`.
- `ext.scroll_next(mut cmds, sel)`
- `ext.set_theme(mut cmds, "dark")`, or `"light"`, or `"system"`: every open page changes.
- `ext.show_original(mut cmds)` turns the extension off, as its button does.
- From blood-web: `cmds.storage_set`, `cmds.scroll_to_sel`, `cmds.focus_sel`

## What it looks like

- Colors go in `light-dark(#fff, #111)`, the light one first. They follow the theme by themselves, so `draw` doesn't need to know it. To mark which theme is on: `:host([data-theme=dark]) .my-button`.
- The library puts your icon in the top right corner, 48 pixels in from the right and 46 from the top. Leave that corner free. It turns the extension off, and on again from the original page, as does the extension's button in the browser. You don't need a button for that.
- A font: put `Name.woff2` next to `style.css`, and `Name-italic.woff2` for its italics. Then `font-family: Name`. Only fonts whose license lets you share them, with the license next to them.

## Rules

- `start` returns `None` for any page it doesn't fully understand. The original is better than a broken copy.
- `start` and `on` must depend only on what they're given: no clock, no random numbers. After the back button Blood starts over and replays what the reader did.
- Never use `v.raw_html` with anything from the page. Use `doc.draw`.
- Don't edit `glue.blood`, and don't write JavaScript in the extension. If something is missing, add it to `ext/`, small.
- Don't move blood-web to another version: `ext/js/blood-dom.js` has to match it.

## Blood traps we hit

- `s[a..b]` borrows. Add `.clone()` to keep it.
- `priv` hides a method from the other files of the same package.
- Files ending in `_test.blood` or `_tests.blood` are test files, whatever is inside.
- To change something inside an `Option` field: `std.mem.replace(mut s.field, .None)`, change it, put it back.
- Blood returns `u64` to JavaScript as a BigInt, and `0n === 0` is false.
