import { DEFAULT_SETTINGS } from "../lib/storage";
import type { Message } from "../lib/types";

const LOG = "[Instagram Enhancer]";
const EXPORT_PREFILL_KEY = "igEnhancerExportPrefill";

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  const merged = { ...DEFAULT_SETTINGS, ...existing };
  await chrome.storage.sync.set(merged);
  console.log(`${LOG} settings initialized`);
});

chrome.runtime.onMessage.addListener((message: Message, _sender, sendResponse) => {
  if (message.type === "OPEN_EXPORT_PREFILL") {
    void chrome.storage.local
      .set({ [EXPORT_PREFILL_KEY]: { username: message.username, ts: Date.now() } })
      .then(async () => {
        try {
          await chrome.action.openPopup();
          sendResponse({ ok: true, opened: "popup" });
        } catch {
          await chrome.runtime.openOptionsPage();
          sendResponse({ ok: true, opened: "options" });
        }
      })
      .catch((error) => {
        console.error(`${LOG} prefill failed`, error);
        sendResponse({ ok: false });
      });
    return true;
  }

  if (message.type !== "DOWNLOAD_MEDIA") return;

  chrome.downloads
    .download({
      url: message.url,
      filename: message.filename,
      saveAs: false,
      conflictAction: "uniquify"
    })
    .then((downloadId) => sendResponse({ ok: true, downloadId }))
    .catch((error) => {
      console.error(`${LOG} download failed`, error);
      sendResponse({ ok: false });
    });

  return true;
});
