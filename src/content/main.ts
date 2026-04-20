import { getSettings } from "../lib/storage";
import type { Message, Settings } from "../lib/types";
import { instagramExporter } from "./exporter";
import * as selectors from "./lib/selectors";
import * as domUtils from "./lib/dom-utils";
import * as uiUtils from "./lib/ui-utils";
import { infoCache, mediaIdCache } from "./lib/cache-manager";
import * as videoControls from "./features/video-controls";
import * as volumeModule from "./features/volume";
import * as downloadButtons from "./features/download-buttons";
import * as themeControl from "./features/theme-control";
import * as contentObservers from "./features/content-observers";
import * as downloadObserver from "./features/download-observer";
import * as videoObserver from "./features/video-observer";
import * as autoloopControl from "./features/autoloop-control";

const LOG = "[Instagram Enhancer]";

// Alias constants for backward compatibility (reference the selector module)
const noPausePatchScriptId = selectors.NO_PAUSE_PATCH_SCRIPT_ID;
const controlsId = selectors.CONTROLS_ID;
const controlsStyleId = selectors.CONTROLS_STYLE_ID;
const toastId = selectors.TOAST_ID;
const toastStyleId = selectors.TOAST_STYLE_ID;
const postIdPattern = selectors.POST_ID_PATTERN;
const postUrlPattern = selectors.POST_URL_PATTERN;
const savePostSelector = selectors.SAVE_POST_SELECTOR;
const profileSelector = selectors.PROFILE_SELECTOR;
const playSvgPathSelector = selectors.PLAY_SVG_PATH_SELECTOR;
const pauseSvgPathSelector = selectors.PAUSE_SVG_PATH_SELECTOR;
const tagsSvgPathSelector = selectors.TAGS_SVG_PATH_SELECTOR;

let settings: Settings;
let lastVolume = 1;
let lastMuted = false;
let volumeSaveTimer = 0;
let userVolumeIntentUntil = 0;
let userPauseIntentUntil = 0;
let enforcingVolume = false;
let shouldResumeVideoOnReturn = false;
let controlsRefreshBound = false;
let resumeRetryTimer = 0;
let wasPlayingBeforeHide = false;
let lastPlaybackActivityAt = 0;
let hasUserGesture = false;

function syncSettingsToWindow(nextSettings: Settings): void {
  (window as any).__igEnhancerSettings = nextSettings;
}


function injectVideoHijackScript(): void {
  // This script runs VERY early to intercept Instagram's video control handlers
  if (document.getElementById("ig-enhancer-video-hijack")) return;
  try {
    const script = document.createElement("script");
    script.id = "ig-enhancer-video-hijack";
    script.src = chrome.runtime.getURL("dist/content/video-hijack.js");
    script.async = false;
    (document.head || document.documentElement).appendChild(script);
    script.remove();
  } catch {
    // ignore
  }
}

function injectNoPausePatchScript(): void {
   if (document.getElementById(noPausePatchScriptId)) return;
   try {
     const script = document.createElement("script");
     script.id = noPausePatchScriptId;
     script.src = chrome.runtime.getURL("dist/content/no-pause-page.js");
     script.async = false;
     (document.head || document.documentElement).appendChild(script);
     script.remove();
   } catch {
     // ignore
   }
 }

function syncNoPausePatch(): void {
  injectNoPausePatchScript();
  const enabled = settings.enabled && !settings.pauseVideoWhenLeaveWindow;
  window.dispatchEvent(new CustomEvent("ig-enhancer:no-pause-set", { detail: { enabled } }));
}

function getLocalStorageArea(): chrome.storage.LocalStorageArea | null {
  const area = chrome?.storage?.local;
  return area || null;
}

function ensureToastStyle(): void {
  if (document.getElementById(toastStyleId)) return;
  const style = document.createElement("style");
  style.id = toastStyleId;
  style.textContent = `
    #${toastId} {
      position: fixed;
      right: 14px;
      bottom: 16px;
      z-index: 2147483647;
      display: none;
      max-width: min(420px, calc(100vw - 28px));
      border-radius: 10px;
      background: rgba(16, 16, 16, 0.9);
      color: #fff;
      padding: 10px 12px;
      font: 12px/1.35 "Segoe UI", Tahoma, sans-serif;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
      align-items: center;
      gap: 8px;
    }
    #${toastId}.show {
      display: inline-flex;
    }
    #${toastId}.success {
      background: rgba(18, 90, 44, 0.92);
    }
    #${toastId}.error {
      background: rgba(123, 35, 35, 0.92);
    }
    #${toastId}.busy::before {
      content: "";
      width: 12px;
      height: 12px;
      border-radius: 50%;
      border: 2px solid rgba(255, 255, 255, 0.35);
      border-top-color: #fff;
      animation: igEnhancerSpin 0.8s linear infinite;
      flex: 0 0 auto;
    }
    @keyframes igEnhancerSpin {
      to { transform: rotate(360deg); }
    }
  `;
  document.head?.appendChild(style);
}

function ensureToast(): HTMLDivElement {
  ensureToastStyle();
  let node = document.getElementById(toastId) as HTMLDivElement | null;
  if (node) return node;
  node = document.createElement("div");
  node.id = toastId;
  (document.body || document.documentElement).appendChild(node);
  return node;
}

function showToast(message: string, kind: "info" | "success" | "error" = "info", ms = 2200): void {
  const node = ensureToast();
  node.textContent = message;
  node.className = `show ${kind === "info" ? "" : kind}`.trim();
  window.setTimeout(() => {
    if (node.textContent !== message) return;
    node.className = "";
  }, ms);
}

function showBusyToast(message: string): (message: string, kind?: "success" | "error" | "info") => void {
  const node = ensureToast();
  node.textContent = message;
  node.className = "show busy";
  return (nextMessage: string, kind: "success" | "error" | "info" = "info") => {
    showToast(nextMessage, kind);
  };
}

function anyVideoWasPlaying(): boolean {
  const videos = Array.from(document.querySelectorAll<HTMLVideoElement>("video"));
  return videos.some((video) => !video.paused && !video.ended);
}

// Volume intent tracking - now in volumeModule, but we keep shortcuts for calls from video-controls
const markUserVolumeIntent = volumeModule.markUserVolumeIntent;
const isUserVolumeIntentRecent = volumeModule.isUserVolumeIntentRecent;
const markUserPauseIntent = volumeModule.markUserPauseIntent;
const isUserPauseIntentRecent = volumeModule.isUserPauseIntentRecent;
const resumeTargetVideo = volumeModule.resumeTargetVideo;

function markPlaybackActivity(): void {
  lastPlaybackActivityAt = Date.now();
}

function setupUserGestureTracking(): void {
  const mark = () => {
    hasUserGesture = true;
    document.removeEventListener("pointerdown", mark, true);
    document.removeEventListener("keydown", mark, true);
    document.removeEventListener("touchstart", mark, true);
  };
  document.addEventListener("pointerdown", mark, true);
  document.addEventListener("keydown", mark, true);
  document.addEventListener("touchstart", mark, true);
}

function currentIconColor(): string {
  const bg = window.getComputedStyle(document.body).backgroundColor;
  const match = bg.match(/\d+/g);
  if (!match || match.length < 3) return "#ffffff";
  const r = Number(match[0]);
  const g = Number(match[1]);
  const b = Number(match[2]);
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  return luminance < 150 ? "#ffffff" : "#111111";
}

// Download button feature functions moved to downloadButtons module
// Use downloadButtons.run(settings) and downloadButtons.cleanup() instead

function iconMarkup(name: "download" | "open" | "play" | "pause" | "fullscreen", size: number): string {
  try {
    if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id) {
      const src = chrome.runtime.getURL(`assets/icons/${name}.svg`);
      return `<span aria-hidden="true" style="display:block;width:${size}px;height:${size}px;background-color:currentColor;-webkit-mask:url('${src}') center/contain no-repeat;mask:url('${src}') center/contain no-repeat;"></span>`;
    }
  } catch (error) {
    console.warn(`${LOG} Failed to load icon ${name}:`, error);
    // fallback below
  }

  if (name === "play") {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>`;
  }
  if (name === "pause") {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>`;
  }
  if (name === "fullscreen") {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>`;
  }
  if (name === "open") {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6"></path><path d="m21 3-9 9"></path><path d="M15 3h6v6"></path></svg>`;
  }
  // Default is download
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"></path><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><path d="m7 10 5 5 5-5"></path></svg>`;
}

function volumeSvg(level: "off" | "low" | "mid" | "high"): string {
  if (level === "off") {
    return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>';
  }
  if (level === "low") {
    return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15 12h.01"></path></svg>';
  }
  if (level === "mid") {
    return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.5 8.5a5 5 0 0 1 0 7"></path></svg>';
  }
  return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.5 8.5a5 5 0 0 1 0 7"></path><path d="M18.5 6a9 9 0 0 1 0 12"></path></svg>';
}

const bookmarkGapStyleId = "ig-enhancer-bookmark-gap-style";

function ensureBookmarkGapStyle(): void {
  if (document.getElementById(bookmarkGapStyleId)) return;
  const style = document.createElement("style");
  style.id = bookmarkGapStyleId;
  style.textContent = `
    svg:has(polygon[points="20 21 12 13.44 4 21 4 3 20 3 20 21"]) ~ a.custom-btn {
      margin-left: 12px !important;
    }
  `;
  document.head.appendChild(style);
}


// Video controls functions moved to src/content/features/video-controls/
// Use videoControls.renderControls(settings) instead

function isStoriesView(): boolean {
  return window.location.pathname.includes("/stories/");
}

function isPostView(): boolean {
  return postUrlPattern.test(window.location.href);
}

function isFeedView(): boolean {
  return !isStoriesView() && !isPostView();
}

function isPostPage(): boolean {
  return postUrlPattern.test(window.location.href);
}

function isLikelyVideoUrl(url: string): boolean {
  return /\.(mp4|mov|m4v)(\?|$)/i.test(url) || /video/i.test(url);
}

function isVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width < 100 || rect.height < 100) return false;
  const style = window.getComputedStyle(el);
  return style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
}

function activeVideo(): HTMLVideoElement | null {
  const videos = Array.from(document.querySelectorAll<HTMLVideoElement>("video")).filter((v) => isVisible(v));
  if (videos.length === 0) return null;
  let best: HTMLVideoElement | null = null;
  let bestArea = -1;
  for (const v of videos) {
    const r = v.getBoundingClientRect();
    const area = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
    if (area > bestArea) {
      bestArea = area;
      best = v;
    }
  }
  return best;
}

function controlsHostForVideo(video: HTMLVideoElement): HTMLElement {
  const byPlayerGroup = video.closest<HTMLElement>('div[role="group"][aria-label]')?.parentElement;
  if (byPlayerGroup) return byPlayerGroup as HTMLElement;
  if (video.parentElement) return video.parentElement;
  return video;
}

function fmt(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0");
  return `${m}:${s}`;
}

function toggleActiveVideoPlayback(): void {
  const video = activeVideo();
  if (!video) return;
  if (video.paused) {
    if (video.ended || (Number.isFinite(video.duration) && video.currentTime >= Math.max(0, video.duration - 0.05))) {
      try {
        video.currentTime = 0;
      } catch {
        // ignore seek errors
      }
    }
    volumeModule.safePlay(video);
  } else {
    markUserPauseIntent();
    video.pause();
  }
}

// startResumeRetry moved to volumeModule
const startResumeRetry = volumeModule.startResumeRetry;

// Download button functions moved to downloadButtons module
// Helper functions like queryHas, append2*, createCustomBtn, etc. are now internal to the module

function profileUsernameFromPath(): string {
  const path = window.location.pathname.replace(/^\/+|\/+$/g, "");
  if (!path) return "";
  if (path.startsWith("p/") || path.startsWith("reel/") || path.startsWith("stories/") || path.startsWith("explore")) return "";
  const first = path.split("/")[0] || "";
  return /^[A-Za-z0-9._]+$/.test(first) ? first : "";
}

function removeProfileExportShortcut(): void {
  document.querySelectorAll(".ig-profile-export-shortcut").forEach((node) => node.remove());
}

function runProfileExportShortcut(): void {
  if (!settings.enabled || !settings.showProfileExportShortcut) {
    removeProfileExportShortcut();
    return;
  }

  const username = profileUsernameFromPath();
  if (!username) {
    removeProfileExportShortcut();
    return;
  }

  const actionLink = document.querySelector<HTMLAnchorElement>('a[href="/accounts/edit/"]');
  const actionContainer = actionLink?.parentElement;
  if (!actionContainer) return;

  const existing = actionContainer.parentElement?.querySelector<HTMLAnchorElement>(".ig-profile-export-shortcut");
  if (existing) {
    existing.dataset.username = username;
    return;
  }

  const buttonWrap = document.createElement("div");
  buttonWrap.className = actionContainer.className;

  const button = document.createElement("a");
  button.className = `${actionLink?.className || ""} ig-profile-export-shortcut`;
  button.href = "#";
  button.dataset.username = username;
  button.textContent = "Export Info";
  button.addEventListener("click", (event) => {
    event.preventDefault();
    const uname = button.dataset.username || profileUsernameFromPath();
    if (!uname) return;
    void chrome.runtime.sendMessage({ type: "OPEN_EXPORT_PREFILL", username: uname } as Message);
  });

  buttonWrap.appendChild(button);
  actionContainer.parentElement?.appendChild(buttonWrap);
}


// All download button functions moved to downloadButtons module
// Including: createCustomBtn, addCustomBtn, button handlers, profile/post/story context functions,
// media detection/extraction, and download/open operations
// Use: downloadButtons.run(settings) and downloadButtons.cleanup()


// Volume management moved to volumeModule
const setupVolumeMemory = volumeModule.setupVolumeMemory;
const applyVolumeMemory = volumeModule.applyVolumeMemory;
const enforceActiveVideoVolume = volumeModule.enforceActiveVideoVolume;
const reinforceVideoVolume = volumeModule.reinforceVideoVolume;


function setupHideMessagesSeen(): void {
   if (!settings.enabled || !settings.hideMessagesSeenStatus) return;

   // Override XMLHttpRequest.prototype.open to track method and URL
   const originalOpen = XMLHttpRequest.prototype.open;
   (XMLHttpRequest.prototype as any).open = function (method: string, url: string) {
     (this as any)._method = method;
     (this as any)._url = url;
     return originalOpen.apply(this, arguments as any);
   };

   // Override XMLHttpRequest.prototype.send to intercept and block "Seen" status requests
   const originalSend = XMLHttpRequest.prototype.send;
   Object.defineProperty(XMLHttpRequest.prototype, "send", {
     configurable: true,
     enumerable: true,
     writable: true,
     value: function (body: any) {
       try {
         let shouldBlock = false;

         if (typeof body === "string" && (this as any)._url?.includes("graphql")) {
           // Try to parse the body to check for message thread metadata
           const decoded = new URLSearchParams(body);
           const variables = decoded.get("variables");

           if (variables) {
             try {
               const parsed = JSON.parse(variables);
               // Block if this is a message thread request (has ig_thread_igid)
               if (parsed?.metadata?.ig_thread_igid) {
                 shouldBlock = true;
               }
             } catch {
               // Ignore JSON parse errors
             }
           }
         }

         if (shouldBlock) {
           // Abort the request to prevent "Seen" status from being sent
           this.abort();
         } else {
           // Allow the request to proceed normally
           return originalSend.apply(this, arguments as any);
         }
       } catch {
         // On any error, allow the request to proceed
         return originalSend.apply(this, arguments as any);
       }
     },
   });
 }

function setupWindowBehavior(): void {
  const handleLeaveWindow = () => {
    if (!settings.enabled) return;
    window.clearInterval(resumeRetryTimer);
    resumeRetryTimer = 0;
    // Resume only when a video is actually playing at leave time.
    // This avoids auto-resume when user intentionally paused before minimize.
    wasPlayingBeforeHide = anyVideoWasPlaying();

    if (settings.pauseVideoWhenLeaveWindow) {
      const video = activeVideo();
      if (video && !video.paused) {
        video.pause();
      }
      shouldResumeVideoOnReturn = false;
      wasPlayingBeforeHide = false;
      return;
    }

    shouldResumeVideoOnReturn = wasPlayingBeforeHide;
  };

   const handleReturnToWindow = () => {
     enforceActiveVideoVolume();
     if (!settings.enabled || settings.pauseVideoWhenLeaveWindow) return;
     if (!shouldResumeVideoOnReturn && !wasPlayingBeforeHide) return;

     const video = resumeTargetVideo();
     shouldResumeVideoOnReturn = false;
     if (video && video.paused) {
       volumeModule.safePlay(video);
     }
     startResumeRetry();
   };

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      handleLeaveWindow();
      return;
    }
    handleReturnToWindow();
  });

  window.addEventListener("blur", handleLeaveWindow);
  window.addEventListener("focus", handleReturnToWindow);

  document.addEventListener(
    "play",
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLVideoElement)) return;
      markPlaybackActivity();
      enforceActiveVideoVolume();
    },
    true
  );

  document.addEventListener(
    "timeupdate",
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLVideoElement)) return;
      if (target.paused || target.ended) return;
      markPlaybackActivity();
    },
    true
  );

  document.addEventListener(
    "pause",
    (event) => {
      if (!settings.enabled || settings.pauseVideoWhenLeaveWindow) return;
      if (isUserPauseIntentRecent()) return;
      const target = event.target;
      if (!(target instanceof HTMLVideoElement)) return;
      if (target.ended) return;
      if (document.visibilityState !== "hidden" && document.hasFocus()) return;
      shouldResumeVideoOnReturn = true;
      wasPlayingBeforeHide = true;
    },
    true
  );
}

function setupControlsRefresh(): void {
  if (controlsRefreshBound) return;
  controlsRefreshBound = true;

  let rafId = 0;
  const scheduleRefresh = (): void => {
    if (rafId) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = 0;
      videoControls.renderControls(settings);
    });
  };

  const onVideoEvent = (event: Event): void => {
    if (!(event.target instanceof HTMLVideoElement)) return;
    scheduleRefresh();
  };

  document.addEventListener("timeupdate", onVideoEvent, true);
  document.addEventListener("play", onVideoEvent, true);
  document.addEventListener("pause", onVideoEvent, true);
  document.addEventListener("seeking", onVideoEvent, true);
  document.addEventListener("seeked", onVideoEvent, true);
  document.addEventListener("loadedmetadata", onVideoEvent, true);
}


async function bootstrap(): Promise<void> {
   // Inject video hijack script FIRST - before Instagram's React loads
   injectVideoHijackScript();
   
   settings = await getSettings();
   syncSettingsToWindow(settings);
   // Initialize theme control (apply theme and start syncing)
   themeControl.initialize(settings);
   
   const storageArea = getLocalStorageArea();
     if (storageArea) {
       const runtime = await storageArea.get({ igEnhancerVolume: 1, igEnhancerMuted: false });
       const vol = Number(runtime.igEnhancerVolume);
       if (!Number.isNaN(vol) && vol >= 0 && vol <= 1) lastVolume = vol;
       lastMuted = Boolean(runtime.igEnhancerMuted);
     }

     // Initialize volume module with state and storage callback
     const volumeState: volumeModule.VolumeState = {
       lastVolume,
       lastMuted,
       volumeSaveTimer: 0,
       enforcingVolume,
       userVolumeIntentUntil: 0,
       userPauseIntentUntil: 0,
       shouldResumeVideoOnReturn,
       resumeRetryTimer: 0,
       wasPlayingBeforeHide,
       hasUserGesture
     };
     volumeModule.initialize(
       volumeState,
       settings,
       (volume: number, muted: boolean) => {
         lastVolume = volume;
         lastMuted = muted;
         if (storageArea) {
           void storageArea.set({ igEnhancerVolume: volume, igEnhancerMuted: muted });
         }
       }
     );

        setupVolumeMemory();
        setupUserGestureTracking();
        setupWindowBehavior();
        setupHideMessagesSeen();
       setupControlsRefresh();
    ensureBookmarkGapStyle();
    syncNoPausePatch();
    await themeControl.setupFeatures(settings);
    
     // Initialize all observers for event-driven architecture (replaces polling)
     videoObserver.initialize(settings);
      contentObservers.initialize(settings);
       downloadObserver.initialize(settings);
       autoloopControl.initialize(settings);
       runProfileExportShortcut(); // Run once on bootstrap

    chrome.runtime.onMessage.addListener((message: Message, _sender, sendResponse) => {
        if (message.type === "SETTINGS_UPDATED") {
          settings = message.settings;
          syncSettingsToWindow(settings);
          themeControl.applyTheme(settings.uiTheme);
          syncNoPausePatch();
          void themeControl.setupFeatures(settings);
          // Update all observers with new settings
          videoObserver.updateSettings(settings);
          contentObservers.updateSettings(settings);
          downloadObserver.updateSettings(settings);
          autoloopControl.updateSettings(settings);
          runProfileExportShortcut();
          return;
        }

     if (message.type === "EXPORT_STATUS") {
       sendResponse({ ok: true, state: instagramExporter.status() });
       return;
     }

     if (message.type === "EXPORT_RESET") {
       sendResponse({ ok: true, state: instagramExporter.reset() });
       return;
     }

     if (message.type === "EXPORT_PAUSE") {
       sendResponse({ ok: true, state: instagramExporter.pause() });
       return;
     }

     if (message.type === "EXPORT_START") {
       void instagramExporter
         .start(message.username, message.mode, message.delayMs)
         .then((state) => sendResponse({ ok: true, state }))
         .catch((error) => sendResponse({ ok: false, error: error instanceof Error ? error.message : "Failed to start export" }));
       return true;
     }

     if (message.type === "EXPORT_CONTINUE") {
       void instagramExporter
         .resume()
         .then((state) => sendResponse({ ok: true, state }))
         .catch((error) => sendResponse({ ok: false, error: error instanceof Error ? error.message : "Failed to continue export" }));
       return true;
     }

      if (message.type === "EXPORT_DOWNLOAD_CSV") {
        void instagramExporter
          .downloadCsv()
          .then((result) => sendResponse(result))
          .catch((error) => sendResponse({ ok: false, error: error instanceof Error ? error.message : "Export download failed" }));
        return true;
      }

       if (message.type === "FORCE_INSTAGRAM_THEME") {
         themeControl.applyTheme(message.theme);
         sendResponse({ ok: true });
         return;
       }
    });

   console.log(`${LOG} ready`);
 }

 void bootstrap();
