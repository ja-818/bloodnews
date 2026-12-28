// Runs the Blood code. Many sites forbid WebAssembly inside their own pages, so it runs here, in a
// hidden frame that belongs to the extension. page.js sends it one step at a time, and every step
// gets one answer: `{ changes }` to draw (null when there are none), `{ leave }` or `{ failed }`.
const text = new TextEncoder();
const loading = WebAssembly.instantiateStreaming(fetch("app.wasm"), {});

addEventListener("message", async ({ ports: [port] }) => {
  let blood, app, room = 1 << 16, out = 0;

  const give = (value, use) => {
    const bytes = text.encode(value);
    const at = blood.blood_alloc(bytes.length || 1, 16);
    new Uint8Array(blood.memory.buffer).set(bytes, at);
    const result = use(at, bytes.length);
    blood.blood_free(at, bytes.length || 1);
    return result;
  };

  // Blood says how much room it needed. If it was more than there was, ask for the same thing again.
  const changesFrom = (step) => {
    let size = step();
    if (size > room) {
      blood.blood_free(out, room);
      room = size * 2;
      out = blood.blood_alloc(room, 16);
      size = blood.bw_flush(app, out, room);
    }
    return size === 0 ? null : new Uint8Array(blood.memory.buffer, out, size).slice();
  };

  const steps = {
    // `past` is what the reader already did, when Blood is starting again on a page that's drawn.
    open(page, past) {
      app = give(page, (at, size) => blood.bw_open(at, size));
      if (!app) return { leave: true };
      const changes = changesFrom(() => blood.bw_mount(app, out, room));
      for (const [slot, payload] of past) steps.event(slot, payload);
      return { changes };
    },
    event: (slot, payload) => ({
      changes: give(payload, (at, size) => changesFrom(() => blood.bw_event(app, slot, at, size, out, room))),
    }),
  };

  const answer = (step) => {
    try { port.postMessage(step()); } catch (error) { port.postMessage({ failed: String(error?.stack ?? error) }); }
  };

  try {
    blood = (await loading).instance.exports;
  } catch (error) {
    answer(() => { throw error; });
    return;
  }
  blood.__wasm_call_ctors?.();
  out = blood.blood_alloc(room, 16);
  port.onmessage = ({ data: [name, ...args] }) => answer(() => steps[name](...args));
}, { once: true });
