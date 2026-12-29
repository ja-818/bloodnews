// Runs in the page. Hands the page to Blood, draws what comes back over it, and does what Blood asks
// to the original page, which stays underneath, hidden. If anything fails, the original comes back.
// It also has the switch between the two, which the extension's button in the browser turns as well.
(() => {
  const html = document.documentElement;
  if (!(html instanceof HTMLElement)) return; // A feed or a picture of the same site.
  if (document.querySelector("ext-switch")) { // The same extension twice, or two for one site.
    console.warn("blood-extensions: another extension is already drawing this page.");
    return;
  }
  const { name, web_accessible_resources: [{ resources }] } = chrome.runtime.getManifest();
  const file = (path) => chrome.runtime.getURL(path);
  const PATIENCE = 6000;
  const OFF = "ext.off", THEME = "ext.theme"; // What the library itself keeps, for every page at once.

  let saved = {};
  let close = null; // Ends the UI that's drawn, or being drawn.

  // The colors of the last page, so the next one doesn't start with a white flash.
  const PAINT = "ext-paint";
  const paint = (scheme, back) => { html.style.colorScheme = scheme; html.style.backgroundColor = back; };
  const notes = (use) => { try { return use(localStorage); } catch { return null; } }; // Some sites forbid it.
  const last = notes((kept) => kept.getItem(PAINT));
  if (last) paint(...last.split("|"));

  const element = (tag, css) => {
    const el = document.createElement(tag);
    const root = el.attachShadow({ mode: "open" });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    root.adoptedStyleSheets = [sheet];
    return [el, root];
  };

  // In the same corner of both pages. Over the original it stays while you scroll.
  const [corner, cornerRoot] = element("ext-switch", `
    :host { all: initial; display: none; position: absolute; top: 10px; right: 12px; z-index: 2147483647; }
    :host([data-is]) { display: block; }
    :host([data-is=off]) { position: fixed; }
    @media (max-width: 750px) { :host([data-is=off]) { top: auto; bottom: 10px; } } /* Where sites have their own bar. */
    button { all: unset; display: block; cursor: pointer; border-radius: 6px; }
    button:focus-visible { outline: 2px solid; outline-offset: 2px; }
    img { display: block; width: 36px; height: 36px; transition: transform .12s; }
    button:hover img { transform: scale(1.1); }
    @media print { :host { display: none !important; } }`);
  const turner = cornerRoot.appendChild(document.createElement("button"));
  const icon = turner.appendChild(document.createElement("img"));
  turner.type = "button";
  icon.alt = "";
  const showSwitch = (is) => {
    if (!is) return corner.removeAttribute("data-is");
    corner.dataset.is = is;
    icon.src = file(is === "on" ? "icon.png" : "icon-off.png");
    turner.title = is === "on" ? "Show the original page" : `Turn ${name} on`;
    turner.setAttribute("aria-label", turner.title);
  };
  // The browser cuts a page's ties to an extension that was updated under it. A new page has them again.
  const keep = (what) => (chrome.storage ? chrome.storage.local.set(what) : location.reload());
  turner.onclick = () => keep({ [OFF]: corner.dataset.is === "on" });
  html.append(corner);

  const showOriginal = (why) => {
    if (why) console.error(`blood-extensions: showing the original page. ${why}`);
    close?.();
    close = null;
    html.dataset.ext = "off";
    paint("", "");
    showSwitch(null);
  };

  // "Atkinson.woff2" is the font Atkinson, and "Atkinson-italic.woff2" its italics. Without them the
  // next font in the CSS does.
  let fonts = null;
  const loadFonts = () => fonts ??= Promise.all(resources.filter((path) => path.endsWith(".woff2")).map(async (path) => {
    const [family, style = "normal"] = path.slice(0, -".woff2".length).split("-");
    const bytes = await (await fetch(file(path))).arrayBuffer();
    document.fonts.add(await new FontFace(family, bytes, { style, weight: "100 900" }).load());
  })).catch((error) => console.warn(`blood-extensions: no font. ${error}`));

  const open = async () => {
    const over = new AbortController();
    const until = { signal: over.signal };
    const ui = document.createElement("ext-ui");
    const root = ui.attachShadow({ mode: "open" });
    const mount = root.appendChild(document.createElement("div"));
    let engine = null;

    // Blood, in its frame. The shadow root is closed, which also keeps the frame out of the page's own
    // list of frames, so the page can't talk to it.
    const startEngine = () => {
      const cage = document.createElement("ext-engine");
      cage.style.display = "none";
      const frame = document.createElement("iframe");
      frame.src = file("engine.html");
      cage.attachShadow({ mode: "closed" }).append(frame);
      html.append(cage);
      const { port1: port, port2 } = new MessageChannel();
      const ready = new Promise((done) => {
        frame.onload = () => {
          frame.contentWindow.postMessage("start", new URL(frame.src).origin, [port2]);
          done(port);
        };
      });
      return { ready, stop() { port.close(); cage.remove(); } };
    };

    const tooSlow = setTimeout(() => showOriginal("The extension took too long to start."), PATIENCE);
    close = () => {
      over.abort();
      clearTimeout(tooSlow);
      ui.remove();
      engine?.stop();
      engine = null;
    };

    const find = (selector) => root.querySelector(selector);
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const goTo = (el, smooth, block = "start") => el?.scrollIntoView({ behavior: smooth && !calm ? "smooth" : "instant", block });
    const goToHash = () => {
      let id = location.hash.slice(1);
      try { id = decodeURIComponent(id); } catch { /* A stray %: use it as it is. */ }
      const el = id && root.getElementById(id);
      if (el) goTo(el, false);
      return Boolean(el);
    };

    // CSS does the rest: `light-dark()` follows this, and `:host([data-theme=dark])` can tell it apart.
    // The scrollbar and the space past the ends of the page belong to the window, not to the UI.
    const wear = () => {
      const theme = saved[THEME] ?? "system";
      ui.dataset.theme = theme;
      ui.style.colorScheme = theme === "system" ? "light dark" : theme;
      const top = mount.firstElementChild;
      if (!top || !ui.isConnected) return;
      const { colorScheme, backgroundColor } = getComputedStyle(top);
      paint(colorScheme, backgroundColor);
      notes((kept) => kept.setItem(PAINT, `${colorScheme}|${backgroundColor}`));
    };
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", wear, until);
    ui.addEventListener("ext-theme", wear);

    const pageActions = {
      click(selector) { document.querySelector(selector)?.click(); },
      submit(rest) {
        const [form, field, ...value] = rest.split("\n");
        const el = document.querySelector(form);
        if (!el) return;
        el.elements[field].value = value.join("\n");
        el.requestSubmit();
      },
      next(selector) {
        goTo([...root.querySelectorAll(selector)].find((el) => el.getBoundingClientRect().top > 24), true);
      },
      theme(value) { keep({ [THEME]: value }); },
      original() { keep({ [OFF]: true }); },
    };

    // blood-web's own commands, by number (see its cmd.blood).
    const commands = {
      6(rest) { // cmds.storage_set
        const [key, ...value] = rest.split("\n");
        keep({ [key]: value.join("\n") });
      },
      15(rest) { // cmds.scroll_to_sel, cmds.scroll_to_y. Doesn't move when it's already on screen.
        if (rest.startsWith("y:")) { scrollTo(0, Number(rest.slice(2))); return; }
        const [selector, smooth] = rest.split("\n");
        goTo(find(selector), smooth === "1", "nearest");
      },
      20(rest) { find(rest.split("\n")[0])?.focus(); }, // cmds.focus_sel
      30(rest) { // cmds.port: what's in act.blood
        const [to, action, ...more] = rest.split("\n");
        if (to === "ext") pageActions[action](more.join("\n"));
      },
    };
    const text = new TextDecoder();
    const command = (kind, _id, bytes) => {
      if (commands[kind]) commands[kind](text.decode(bytes));
      else console.warn(`blood-extensions: blood-web command ${kind} isn't supported in extensions yet.`);
    };

    engine = startEngine();
    const parsed = document.readyState === "loading"
      ? new Promise((done) => document.addEventListener("DOMContentLoaded", done, { once: true }))
      : null;
    const [{ createHost }, css] = await Promise.all([
      import(file("blood-dom.js")),
      fetch(file("style.css")).then((r) => r.text()),
      parsed,
      loadFonts(),
    ]);
    if (over.signal.aborted) return;

    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    root.adoptedStyleSheets = [sheet];

    const about = new URLSearchParams({ url: location.href, theme: saved[THEME] ?? "system" });
    for (const [key, value] of Object.entries(saved)) about.set(`saved.${key}`, value);
    const page = `${about}\n${html.outerHTML}`;

    // Chrome won't keep a page for the back button while an extension's frame is in it. So the frame
    // goes when the reader leaves. When Blood is needed again it starts over and quietly goes through
    // what they did, which ends in the same place: `start` and `on` see nothing but the page and that.
    const past = [];
    let answered = 0;
    let drawn = false;
    let host = null;

    const receive = (answer, opening) => {
      if (answer.failed || answer.leave) return showOriginal(answer.failed);
      if (opening && drawn) return; // Caught up with what's already on the page.
      if (!opening) answered++;
      if (answer.changes) host.apply(answer.changes);
      if (opening) html.append(ui);
      wear();
      if (!opening) return;
      drawn = true;
      clearTimeout(tooSlow);
      const came = performance.getEntriesByType("navigation")[0]?.type;
      const before = came === "navigate" ? null : sessionStorage.getItem(`ext-scroll ${location.href}`);
      if (before) scrollTo(0, Number(before)); else goToHash();
      html.dataset.ext = "on";
      showSwitch("on");
    };
    const connect = async ({ ready }) => {
      const seen = past.slice(0, answered);
      const waiting = past.slice(answered);
      const port = await ready;
      let opening = true;
      port.onmessage = ({ data }) => {
        const first = opening;
        opening = false;
        try { receive(data, first); } catch (error) { showOriginal(error.stack); }
      };
      port.postMessage(["open", page, seen]);
      for (const event of waiting) port.postMessage(["event", ...event]);
      return port;
    };

    let port = connect(engine);
    const wake = () => {
      if (engine) return;
      engine = startEngine();
      port = connect(engine);
    };
    host = createHost(mount, (slot, _kind, payload = "") => {
      wake();
      past.push([slot, payload]);
      port.then((to) => to.postMessage(["event", slot, payload]));
    }, document, command);

    addEventListener("beforeunload", () => { engine?.stop(); engine = null; }, until);
    addEventListener("pageshow", ({ persisted }) => { if (persisted) wake(); }, until);
    // The original's own #links and scroll position don't reach a UI drawn over it, so do both here.
    addEventListener("hashchange", goToHash, until);
    addEventListener("pagehide", () => sessionStorage.setItem(`ext-scroll ${location.href}`, scrollY), until);
  };

  const turn = () => {
    if (saved[OFF]) {
      notes((kept) => kept.removeItem(PAINT));
      showOriginal();
      showSwitch("off");
      return;
    }
    delete html.dataset.ext;
    showSwitch(null);
    open().catch((error) => showOriginal(error.stack));
  };

  // Every page hears about it when the switch or the theme changes in one of them.
  const catchUp = (now) => {
    const turned = Boolean(now[OFF]) !== Boolean(saved[OFF]);
    saved = now;
    if (turned) turn(); else document.querySelector("ext-ui")?.dispatchEvent(new Event("ext-theme"));
  };
  const read = () => chrome.storage.local.get(null);
  read().then((now) => { saved = now; turn(); }).catch((error) => showOriginal(error.stack));
  chrome.storage.onChanged.addListener(() => read().then(catchUp));
  addEventListener("pageshow", ({ persisted }) => { if (persisted && chrome.storage) read().then(catchUp); });
})();
