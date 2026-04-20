import { DEFAULT_SETTINGS } from "../lib/storage";
import type { Message } from "../lib/types";

const LOG = "[Instagram Enhancer]";
const EXPORT_PREFILL_KEY = "igEnhancerExportPrefill";
const DEV_DISABLE_MESSAGE_BLOCKS = false;
const DEV_DISABLE_AGGRESSIVE_EXTRAS = false;

type NetworkProfile = "off" | "safe" | "aggressive";

function isDirectRouteUrl(url: string | undefined): boolean {
  if (!url) return false;
  return /^https:\/\/www\.instagram\.com\/direct(?:\/|\?|#|$)/.test(url);
}

async function getDirectRouteTabIds(): Promise<number[]> {
  try {
    const tabs = await chrome.tabs.query({ url: "https://www.instagram.com/*" });
    const ids: number[] = [];
    for (const tab of tabs) {
      if (!tab.id) continue;
      if (isDirectRouteUrl(tab.url)) {
        ids.push(tab.id);
      }
    }
    return ids;
  } catch {
    return [];
  }
}

function getRulesForProfile(
  effectiveProfile: NetworkProfile,
  blockMessageRealtime: boolean,
  directRouteTabIds: number[]
): chrome.declarativeNetRequest.Rule[] {
  const excludedTabIds = directRouteTabIds;

  const safeRules: chrome.declarativeNetRequest.Rule[] = [
    {
      id: 80001,
      priority: 1,
      action: { type: chrome.declarativeNetRequest.RuleActionType.BLOCK },
      condition: {
        urlFilter: "||www.instagram.com/ajax/qm/",
        excludedTabIds,
      },
    },
    {
      id: 80002,
      priority: 1,
      action: { type: chrome.declarativeNetRequest.RuleActionType.BLOCK },
      condition: {
        urlFilter: "||www.instagram.com/api/v1/web/fxcal/ig_sso_users/",
        excludedTabIds,
      },
    },
    {
      id: 80003,
      priority: 1,
      action: { type: chrome.declarativeNetRequest.RuleActionType.BLOCK },
      condition: {
        urlFilter: "||www.instagram.com/sync/instagram/",
        excludedTabIds,
      },
    },
  ];

  const aggressiveRules: chrome.declarativeNetRequest.Rule[] = [];

  if (!DEV_DISABLE_AGGRESSIVE_EXTRAS) {
    aggressiveRules.push(
      {
        id: 80008,
        priority: 1,
        action: { type: chrome.declarativeNetRequest.RuleActionType.BLOCK },
        condition: {
          urlFilter: "||www.instagram.com/logging_client_events",
          excludedTabIds,
        },
      },
      {
        id: 80009,
        priority: 1,
        action: { type: chrome.declarativeNetRequest.RuleActionType.BLOCK },
        condition: {
          urlFilter: "||www.instagram.com/video/unified_cvc/",
          excludedTabIds,
        },
      }
    );
  }

  if (blockMessageRealtime && !DEV_DISABLE_MESSAGE_BLOCKS) {
    aggressiveRules.push({
      id: 80004,
      priority: 1,
      action: { type: chrome.declarativeNetRequest.RuleActionType.BLOCK },
      condition: {
        urlFilter: "||gateway.instagram.com/ws/realtime",
        excludedTabIds,
      },
    });

    aggressiveRules.push({
      id: 80005,
      priority: 1,
      action: { type: chrome.declarativeNetRequest.RuleActionType.BLOCK },
      condition: {
        urlFilter: "||edge-chat.instagram.com/chat",
        excludedTabIds,
      },
    });

    aggressiveRules.push({
      id: 80007,
      priority: 1,
      action: { type: chrome.declarativeNetRequest.RuleActionType.BLOCK },
      condition: {
        urlFilter: "||edge-chat.instagram.com/mqtt/pull",
        excludedTabIds,
      },
    });

  }

  if (effectiveProfile === "safe") return safeRules;
  if (effectiveProfile === "aggressive") return [...safeRules, ...aggressiveRules];
  return [];
}

function resolveEffectiveProfile(hideMessagesOverlay: boolean, hasDirectTab: boolean, improvePerformance: boolean): NetworkProfile {
  if (!improvePerformance) return "off";
  if (!hideMessagesOverlay && !hasDirectTab) return "aggressive";
  return "safe";
}

async function applyNetworkProfile(hideMessagesOverlay: boolean, improvePerformance: boolean): Promise<void> {
  if (!chrome.declarativeNetRequest?.updateSessionRules) return;

  const directRouteTabIds = await getDirectRouteTabIds();
  const hasDirectTab = directRouteTabIds.length > 0;

  const effectiveProfile = resolveEffectiveProfile(hideMessagesOverlay, hasDirectTab, improvePerformance);

  const addRules = getRulesForProfile(effectiveProfile, hideMessagesOverlay, directRouteTabIds);
  try {
    const [existingDynamicRules, existingSessionRules] = await Promise.all([
      chrome.declarativeNetRequest.getDynamicRules(),
      chrome.declarativeNetRequest.getSessionRules(),
    ]);

    if (existingDynamicRules.length > 0) {
      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: existingDynamicRules.map((rule) => rule.id),
      });
    }

    await chrome.declarativeNetRequest.updateSessionRules({
      removeRuleIds: existingSessionRules.map((rule) => rule.id),
      addRules,
    });

    const appliedSessionRules = await chrome.declarativeNetRequest.getSessionRules();
    const appliedRuleIds = appliedSessionRules.map((rule) => rule.id).sort((a, b) => a - b);

    console.log(
      `${LOG} applied perf mode | effectiveProfile=${effectiveProfile} | improvePerformance=${improvePerformance} | blockMessageRealtime=${hideMessagesOverlay} | messageKillSwitch=${DEV_DISABLE_MESSAGE_BLOCKS} | aggressiveExtraKillSwitch=${DEV_DISABLE_AGGRESSIVE_EXTRAS} | directTabs=${directRouteTabIds.length}`
    );
    console.log(`${LOG} session rules active: [${appliedRuleIds.join(", ")}]`);
  } catch (error) {
    console.error(`${LOG} failed to apply dev network profile`, error);
  }
}

async function syncNetworkProfileFromStorage(): Promise<void> {
  const data = await chrome.storage.sync.get({
    improvePerformance: false,
    hideMessagesOverlay: false,
  });
  await applyNetworkProfile(
    Boolean(data.hideMessagesOverlay),
    Boolean(data.improvePerformance)
  );
}

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  const merged = { ...DEFAULT_SETTINGS, ...existing };
  await chrome.storage.sync.set(merged);
  await syncNetworkProfileFromStorage();
  console.log(`${LOG} settings initialized`);
});

chrome.runtime.onStartup.addListener(() => {
  void syncNetworkProfileFromStorage();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "sync") return;
  if (!changes.hideMessagesOverlay && !changes.improvePerformance) return;
  void syncNetworkProfileFromStorage();
});

chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  if (typeof changeInfo.url !== "string" && changeInfo.status !== "complete") return;
  if (!tab.url?.startsWith("https://www.instagram.com/")) return;
  void syncNetworkProfileFromStorage();
});

chrome.tabs.onRemoved.addListener(() => {
  void syncNetworkProfileFromStorage();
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
