import type { Message } from "../lib/types";

const patchScriptId = "ig-enhancer-no-pause-patch";
const patchEvent = "ig-enhancer:no-pause-set";

function injectNoPausePatchScript(): void {
  if (document.getElementById(patchScriptId)) return;
  try {
    const script = document.createElement("script");
    script.id = patchScriptId;
    script.src = chrome.runtime.getURL("dist/content/no-pause-page.js");
    script.async = false;
    (document.head || document.documentElement).appendChild(script);
    script.remove();
  } catch {
    // ignore
  }
}

function syncNoPausePatch(enabled: boolean): void {
  injectNoPausePatchScript();
  window.dispatchEvent(new CustomEvent(patchEvent, { detail: { enabled } }));
}

async function bootstrapPreload(): Promise<void> {
  syncNoPausePatch(true);
  try {
    const data = await chrome.storage.sync.get({ enabled: true, pauseVideoWhenLeaveWindow: false });
    syncNoPausePatch(Boolean(data.enabled) && !Boolean(data.pauseVideoWhenLeaveWindow));
  } catch {
    // ignore
  }

  chrome.runtime.onMessage.addListener((message: Message) => {
    if (message.type !== "SETTINGS_UPDATED") return;
    syncNoPausePatch(Boolean(message.settings.enabled) && !Boolean(message.settings.pauseVideoWhenLeaveWindow));
  });
}

void bootstrapPreload();
