// The extension's button in the browser, on or off, for every page at once. page.js, which
// is in each page, hears about it and does the rest.
const OFF = "ext.off";
const { name } = chrome.runtime.getManifest();
const isOff = async () => Boolean((await chrome.storage.local.get(OFF))[OFF]);

const show = async () => {
  const off = await isOff();
  chrome.action.setIcon({ path: off ? "icon-off.png" : "icon.png" });
  chrome.action.setTitle({ title: off ? `${name} is off. Click to turn it on.` : `${name} is on. Click for the original page.` });
};

chrome.action.onClicked.addListener(async () => chrome.storage.local.set({ [OFF]: !(await isOff()) }));
chrome.storage.onChanged.addListener(show);
// The browser forgets the icon when it closes.
chrome.runtime.onStartup.addListener(show);
chrome.runtime.onInstalled.addListener(show);
