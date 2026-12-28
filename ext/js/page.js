// Runs in the page. Hands the page to Blood, draws what comes back over it, and does what Blood asks
// to the original page, which stays underneath, hidden. If anything fails, the original comes back.
(async () => {
  const html = document.documentElement;
  if (document.querySelector("ext-engine")) { // The same extension twice, or two for one site.
    console.warn("blood-extensions: another extension is already drawing this page.");
    return;
  }
  const file = (name) => chrome.runtime.getURL(name);
  const PATIENCE = 6000;
  let engine = null;

  const ui = document.createElement("ext-ui");
  const root = ui.attachShadow({ mode: "open" });
  const mount = root.appendChild(document.createElement("div"));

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

  const showOriginal = (why) => {
    if (html.dataset.ext === "off") return;
    if (why) console.error(`blood-extensions: showing the original page. ${why}`);
    html.dataset.ext = "off";
    html.style.colorScheme = html.style.backgroundColor = "";
    ui.remove();
    engine?.stop();
    engine = null;
  };
  const tooSlow = setTimeout(() => showOriginal("The extension took too long to start."), PATIENCE);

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

  // The scrollbar and the space past the ends of the page belong to the window, not to the UI.
  const matchWindow = () => {
    const top = mount.firstElementChild;
    if (!top) return;
    const { colorScheme, backgroundColor } = getComputedStyle(top);
    Object.assign(html.style, { colorScheme, backgroundColor });
  };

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
    original() { showOriginal(); },
  };

  // blood-web's own commands, by number (see its cmd.blood).
  const commands = {
    6(rest) { // cmds.storage_set
      const [key, ...value] = rest.split("\n");
      chrome.storage?.local.set({ [key]: value.join("\n") });
    },
    15(rest) { // cmds.scroll_to_sel, cmds.scroll_to_y. Doesn't move when it's already on screen.
      if (rest.startsWith("y:")) { scrollTo(0, Number(rest.slice(2))); return; }
      const [selector, smooth] = rest.split("\n");
      goTo(find(selector), smooth === "1", "nearest");
    },
    20(rest) { find(rest.split("\n")[0])?.focus(); }, // cmds.focus_sel
    30(rest) { // cmds.port: ext.click, ext.submit, ext.scroll_next, ext.show_original
      const [to, name, ...more] = rest.split("\n");
      if (to === "ext") pageActions[name](more.join("\n"));
    },
  };
  const text = new TextDecoder();
  const command = (kind, _id, bytes) => {
    if (commands[kind]) commands[kind](text.decode(bytes));
    else console.warn(`blood-extensions: blood-web command ${kind} isn't supported in extensions yet.`);
  };

  try {
    engine = startEngine();
    const parsed = document.readyState === "loading"
      ? new Promise((done) => document.addEventListener("DOMContentLoaded", done, { once: true }))
      : null;
    const [{ createHost }, css, saved] = await Promise.all([
      import(file("blood-dom.js")),
      fetch(file("style.css")).then((r) => r.text()),
      chrome.storage?.local.get(null) ?? {},
      parsed,
    ]);

    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    root.adoptedStyleSheets = [sheet];

    const about = new URLSearchParams({ url: location.href, dark: matchMedia("(prefers-color-scheme: dark)").matches ? "1" : "0" });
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
      matchWindow();
      if (!opening) return;
      drawn = true;
      clearTimeout(tooSlow);
      const came = performance.getEntriesByType("navigation")[0]?.type;
      const before = came === "navigate" ? null : sessionStorage.getItem(`ext-scroll ${location.href}`);
      if (before) scrollTo(0, Number(before)); else goToHash();
      html.dataset.ext = "on";
    };
    const open = async ({ ready }) => {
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

    let port = open(engine);
    const wake = () => {
      if (engine || html.dataset.ext === "off") return;
      engine = startEngine();
      port = open(engine);
    };
    host = createHost(mount, (slot, _kind, payload = "") => {
      wake();
      past.push([slot, payload]);
      port.then((to) => to.postMessage(["event", slot, payload]));
    }, document, command);

    addEventListener("beforeunload", () => { engine?.stop(); engine = null; });
    addEventListener("pageshow", ({ persisted }) => { if (persisted) wake(); });
    // The original's own #links and scroll position don't reach a UI drawn over it, so do both here.
    addEventListener("hashchange", goToHash);
    addEventListener("pagehide", () => sessionStorage.setItem(`ext-scroll ${location.href}`, scrollY));
  } catch (error) {
    showOriginal(error.stack);
  }
})();
