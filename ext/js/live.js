// Only in `blood-ext run`: refreshes the page when there's a new build. Never in what you publish.
(async () => {
  const stamp = () => fetch(chrome.runtime.getURL("stamp"), { cache: "no-store" }).then((r) => r.text()).catch(() => null);
  const mine = await stamp();
  setInterval(async () => {
    const now = await stamp();
    if (now && mine && now !== mine) location.reload();
  }, 500);
})();
