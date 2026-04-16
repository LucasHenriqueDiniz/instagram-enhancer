import { getSettings } from "../lib/storage";
import type { Message, Settings } from "../lib/types";
import { instagramExporter } from "./exporter";

const LOG = "[Instagram Enhancer]";

const postIdPattern = /^\/(p|reel|tv)\/([^/]+)\/?/;
const postUrlPattern = /instagram\.com\/(p|reel|tv)\/[\w-]+\/?/;

const savePostSelector = 'article *:not(li)>*>*>*>div:not([class])>div[role="button"]:not([style]):not([tabindex="-1"])';
const profileSelector = "header section svg circle";

const playSvgPathSelector =
  'path[d="M5.888 22.5a3.46 3.46 0 0 1-1.721-.46l-.003-.002a3.451 3.451 0 0 1-1.72-2.982V4.943a3.445 3.445 0 0 1 5.163-2.987l12.226 7.059a3.444 3.444 0 0 1-.001 5.967l-12.22 7.056a3.462 3.462 0 0 1-1.724.462Z"]';
const pauseSvgPathSelector =
  'path[d="M15 1c-3.3 0-6 1.3-6 3v40c0 1.7 2.7 3 6 3s6-1.3 6-3V4c0-1.7-2.7-3-6-3zm18 0c-3.3 0-6 1.3-6 3v40c0 1.7 2.7 3 6 3s6-1.3 6-3V4c0-1.7-2.7-3-6-3z"]';
const tagsSvgPathSelector =
  'path[d="M12 12c3.032 0 5.5-2.468 5.5-5.5S15.032 1 12 1a5.507 5.507 0 0 0-5.5 5.5C6.5 9.532 8.968 12 12 12Zm9.553 6.27C19.396 15.283 15.825 13.5 12 13.5c-3.824 0-7.396 1.782-9.552 4.768a2.317 2.317 0 0 0-.315 2.149 2.45 2.45 0 0 0 1.665 1.537C5.517 22.431 8.335 23 12 23c3.668 0 6.479-.565 8.19-1.04a2.464 2.464 0 0 0 1.678-1.544 2.312 2.312 0 0 0-.315-2.146Z"]';

const controlsId = "ig-enhancer-controls";
const controlsStyleId = "ig-enhancer-controls-style";
const toastId = "ig-enhancer-toast";
const toastStyleId = "ig-enhancer-toast-style";
const noPausePatchScriptId = "ig-enhancer-no-pause-patch";

let settings: Settings;
let preUrl = "";
let infoCache: Record<string, any> = {};
let mediaIdCache: Record<string, string> = {};
let lastVolume = 1;
let lastMuted = false;
let volumeSaveTimer = 0;
let controlsHideTimer = 0;
let controlsHostBound: HTMLElement | null = null;
let userVolumeIntentUntil = 0;
let userPauseIntentUntil = 0;
let enforcingVolume = false;
let shouldResumeVideoOnReturn = false;
let controlsRefreshBound = false;
let resumeRetryTimer = 0;
let wasPlayingBeforeHide = false;
let lastPlaybackActivityAt = 0;
let volumePopoverCloseTimer = 0;
let hasUserGesture = false;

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

function resumeTargetVideo(): HTMLVideoElement | null {
  const current = activeVideo();
  if (current) return current;
  const videos = Array.from(document.querySelectorAll<HTMLVideoElement>("video"));
  return videos.find((video) => isVisible(video)) || videos[0] || null;
}

function markUserVolumeIntent(): void {
  userVolumeIntentUntil = Date.now() + 1200;
}

function isUserVolumeIntentRecent(): boolean {
  return Date.now() <= userVolumeIntentUntil;
}

function markUserPauseIntent(): void {
  userPauseIntentUntil = Date.now() + 1200;
}

function isUserPauseIntentRecent(): boolean {
  return Date.now() <= userPauseIntentUntil;
}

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

function findAppIdFromPage(): string | null {
  const appIdPattern = /"X-IG-App-ID":"(\d+)"/;
  const bodyScripts = document.querySelectorAll("body > script");
  for (let i = 0; i < bodyScripts.length; i += 1) {
    const text = bodyScripts[i].textContent || "";
    const match = text.match(appIdPattern);
    if (match?.[1]) return match[1];
  }
  return null;
}

function firstNonBlob(candidates: Array<string | null | undefined>): string {
  for (const candidate of candidates) {
    const url = (candidate || "").trim();
    if (!url) continue;
    if (!url.startsWith("blob:")) return url;
  }
  for (const candidate of candidates) {
    const url = (candidate || "").trim();
    if (url) return url;
  }
  return "";
}

function getStoryIdFromPath(): string | null {
  const match = window.location.pathname.match(/\/stories\/[^/]+\/(\d+)/);
  return match?.[1] || null;
}

function getStoryIdFromJsonScripts(): string | null {
  const scripts = document.querySelectorAll('script[type="application/json"]');
  for (let i = 0; i < scripts.length; i += 1) {
    const text = scripts[i].textContent || "";
    const match = text.match(/"pk":"(\d+)","id":"\d+_\d+"/);
    if (match?.[1]) return match[1];
  }
  return null;
}

async function getStoryUrlFromInfoApi(): Promise<string | null> {
  try {
    const appId = findAppIdFromPage();
    const storyId = getStoryIdFromPath() || getStoryIdFromJsonScripts();
    if (!appId || !storyId) return null;

    const url = `https://i.instagram.com/api/v1/media/${storyId}/info/`;
    const resp = await fetch(url, {
      method: "GET",
      credentials: "include",
      headers: {
        Accept: "*/*",
        "X-IG-App-ID": appId
      }
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as any;
    const item = json?.items?.[0];
    if (!item) return null;
    return item.video_versions?.[0]?.url || item.image_versions2?.candidates?.[0]?.url || null;
  } catch {
    return null;
  }
}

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
    return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>';
  }
  if (name === "pause") {
    return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>';
  }
  if (name === "fullscreen") {
    return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>';
  }
  if (name === "open") {
    return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"></path><path d="M7 7h10v10"></path></svg>';
  }
  // Default is download
  return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"></path><path d="m7 10 5 5 5-5"></path><path d="M5 21h14"></path></svg>';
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
    svg[aria-label="Salvar"] ~ a.custom-btn,
    svg[aria-label="Save"] ~ a.custom-btn {
      margin-left: 12px !important;
    }
  `;
  document.head.appendChild(style);
}

function ensureControlsStyle(): void {
  if (document.getElementById(controlsStyleId)) return;
  const style = document.createElement("style");
  style.id = controlsStyleId;
  style.textContent = `
    #${controlsId} {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 2147483646;
      display: none;
      flex-direction: column;
      gap: 6px;
      padding: 6px 0 0;
      border-radius: 0;
      background: transparent;
      backdrop-filter: none;
      box-shadow: none;
      color: #fff;
      font: 12px/1 "Segoe UI", Tahoma, sans-serif;
      pointer-events: auto;
      transition: transform 180ms ease, opacity 180ms ease;
    }
    #${controlsId}.ig-minimized {
      opacity: 0.78;
    }
    #${controlsId}.ig-minimized .ig-row .ig-btn {
      display: none;
    }
    #${controlsId}.ig-minimized .ig-volume-wrap {
      display: none;
    }
    #${controlsId}.ig-minimized .ig-time {
      opacity: 0.8;
    }
    #${controlsId}.ig-minimized .ig-volume-pop {
      opacity: 0;
      pointer-events: none;
    }
    #${controlsId} .ig-progress-wrap {
      position: relative;
      display: flex;
      align-items: center;
      width: 100%;
      padding: 0;
      border-radius: 0;
      background: rgba(8, 8, 8, 0.38);
      backdrop-filter: blur(10px);
    }
    #${controlsId} .ig-seek {
      width: 100%;
      margin: 0;
      accent-color: #fff;
      height: 4px;
    }
    #${controlsId} .ig-preview {
      position: absolute;
      display: none;
      bottom: 18px;
      left: 0;
      transform: translateX(-50%);
      background: rgba(0, 0, 0, 0.86);
      border-radius: 6px;
      padding: 2px 6px;
      font-size: 10px;
      white-space: nowrap;
    }
    #${controlsId} .ig-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 0 8px;
    }
    #${controlsId} .ig-left,
    #${controlsId} .ig-right {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    #${controlsId} .ig-btn {
      border: 0;
      border-radius: 999px;
      background: rgba(12, 12, 12, 0.62);
      color: #fff;
      padding: 7px;
      min-width: 32px;
      min-height: 32px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    #${controlsId} .ig-btn:hover {
      background: rgba(8, 8, 8, 0.8);
    }
    #${controlsId} .ig-left[data-ctrl="toggle-area"] {
      cursor: pointer;
      user-select: none;
      border-radius: 999px;
      padding: 2px;
    }
    #${controlsId} .ig-volume-wrap {
      position: relative;
      display: inline-flex;
    }
    #${controlsId} .ig-volume-pop {
      position: absolute;
      left: 50%;
      right: auto;
      bottom: calc(100% - 2px);
      display: flex;
      opacity: 0;
      pointer-events: none;
      transform: translate(-50%, 4px);
      transition: opacity 140ms ease, transform 140ms ease;
      padding: 8px 6px;
      border-radius: 10px;
      background: rgba(7, 7, 7, 0.58);
      backdrop-filter: blur(10px);
    }
    #${controlsId} .ig-volume-wrap.open .ig-volume-pop,
    #${controlsId} .ig-volume-wrap:hover .ig-volume-pop,
    #${controlsId} .ig-volume-wrap:focus-within .ig-volume-pop {
      opacity: 1;
      pointer-events: auto;
      transform: translate(-50%, 0);
    }
    #${controlsId}.ig-hide-fullscreen button[data-ctrl="full"] {
      display: none;
    }
    #${controlsId} .ig-volume-slider {
      width: 24px;
      height: 96px;
      margin: 0;
      accent-color: currentColor;
      writing-mode: vertical-lr;
      direction: rtl;
    }
  `;
  document.head.appendChild(style);
}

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

function isNativeVolumeSlider(node: HTMLElement): boolean {
  const label = (node.getAttribute("aria-label") || "").toLowerCase();
  return label.includes("volume") || label.includes("volumen") || label.includes("laut") || label.includes("audio") || label.includes("áudio");
}

function hideNativeVolumeUiForActiveVideo(): void {
  const active = activeVideo();
  if (!active) return;
  const host = controlsHostForVideo(active);
  const sliders = host.querySelectorAll<HTMLElement>('[role="slider"][aria-label]');
  sliders.forEach((slider) => {
    if (!isNativeVolumeSlider(slider)) return;
    slider.dataset.igEnhancerNativeVolumeHidden = "1";
    slider.style.display = "none";
  });
}

function moveNativeTaggedPeopleButtonForActiveVideo(): void {
  const active = activeVideo();
  if (!active) return;
  const host = controlsHostForVideo(active);
  const iconPaths = host.querySelectorAll<SVGPathElement>(tagsSvgPathSelector);
  iconPaths.forEach((path) => {
    const container = path.closest("svg")?.closest("button")?.parentElement as HTMLElement | null;
    if (!container) return;
    if (!container.dataset.igEnhancerTagsOriginalTop) {
      container.dataset.igEnhancerTagsOriginalTop = container.style.top || "__none__";
    }
    if (!container.dataset.igEnhancerTagsOriginalBottom) {
      container.dataset.igEnhancerTagsOriginalBottom = container.style.bottom || "__none__";
    }
    container.dataset.igEnhancerTagsMoved = "1";
    container.style.top = "0px";
    container.style.bottom = "unset";
  });
}

function restoreNativeVolumeUi(): void {
  document.querySelectorAll<HTMLElement>('[data-ig-enhancer-native-volume-hidden="1"]').forEach((slider) => {
    slider.style.removeProperty("display");
    delete slider.dataset.igEnhancerNativeVolumeHidden;
  });
}

function restoreNativeTaggedPeopleButtonPosition(): void {
  document.querySelectorAll<HTMLElement>('[data-ig-enhancer-tags-moved="1"]').forEach((container) => {
    const top = container.dataset.igEnhancerTagsOriginalTop || "__none__";
    const bottom = container.dataset.igEnhancerTagsOriginalBottom || "__none__";

    if (top === "__none__") {
      container.style.removeProperty("top");
    } else {
      container.style.top = top;
    }

    if (bottom === "__none__") {
      container.style.removeProperty("bottom");
    } else {
      container.style.bottom = bottom;
    }

    delete container.dataset.igEnhancerTagsMoved;
    delete container.dataset.igEnhancerTagsOriginalTop;
    delete container.dataset.igEnhancerTagsOriginalBottom;
  });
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
    void video.play().catch(() => {
      // ignore
    });
  } else {
    markUserPauseIntent();
    video.pause();
  }
}

function startResumeRetry(): void {
  window.clearInterval(resumeRetryTimer);
  if (!settings.enabled || settings.pauseVideoWhenLeaveWindow || !wasPlayingBeforeHide) return;

  let attempts = 0;
  resumeRetryTimer = window.setInterval(() => {
    attempts += 1;
    const video = resumeTargetVideo();
    if (video && video.paused) {
      void video.play().catch(() => {
        // keep retrying briefly
      });
    }
    enforceActiveVideoVolume();

    if (attempts >= 12 || (video && !video.paused)) {
      window.clearInterval(resumeRetryTimer);
      resumeRetryTimer = 0;
      wasPlayingBeforeHide = false;
    }
  }, 180);
}

function setVolumePopoverOpen(box: HTMLElement, open: boolean): void {
  const volWrap = box.querySelector<HTMLElement>('[data-ctrl="vol-wrap"]');
  if (!volWrap) return;
  volWrap.classList.toggle("open", open);
}

function scheduleVolumePopoverClose(box: HTMLElement, delayMs = 1000): void {
  window.clearTimeout(volumePopoverCloseTimer);
  volumePopoverCloseTimer = window.setTimeout(() => {
    setVolumePopoverOpen(box, false);
    volumePopoverCloseTimer = 0;
  }, delayMs);
}

function maybeCloseVolumePopover(box: HTMLElement, delayMs = 1000): void {
  const volWrap = box.querySelector<HTMLElement>('[data-ctrl="vol-wrap"]');
  if (!volWrap) return;
  const hasFocusWithin = volWrap.contains(document.activeElement);
  const isHovered = volWrap.matches(":hover");
  if (hasFocusWithin || isHovered) return;
  scheduleVolumePopoverClose(box, delayMs);
}

function ensureControls(): HTMLDivElement {
  let box = document.getElementById(controlsId) as HTMLDivElement | null;
  if (box) return box;

  ensureControlsStyle();

  box = document.createElement("div");
  box.id = controlsId;
  box.innerHTML = `<div class="ig-row"><div class="ig-left" data-ctrl="toggle-area"><button data-ctrl="toggle" class="ig-btn" title="Play/Pause">${iconMarkup("pause", 16)}</button></div><div class="ig-right"><div class="ig-volume-wrap" data-ctrl="vol-wrap"><button data-ctrl="sound" class="ig-btn" title="Volume">${volumeSvg("high")}</button><div class="ig-volume-pop" data-ctrl="vol-pop"><input data-ctrl="vol" class="ig-volume-slider" type="range" min="0" max="1" step="0.01" value="1"></div></div><button data-ctrl="full" class="ig-btn" title="Fullscreen">${iconMarkup("fullscreen", 16)}</button></div></div><div class="ig-progress-wrap"><input data-ctrl="seek" class="ig-seek" type="range" min="0" max="100" step="0.1" value="0"><span data-ctrl="preview" class="ig-preview">0:00 / 0:00</span></div>`;
  document.body.appendChild(box);

  const volWrap = box.querySelector<HTMLElement>('[data-ctrl="vol-wrap"]');
  if (volWrap) {
    volWrap.addEventListener("mouseenter", () => {
      window.clearTimeout(volumePopoverCloseTimer);
      setVolumePopoverOpen(box, true);
    });
    volWrap.addEventListener("mouseleave", () => {
      scheduleVolumePopoverClose(box, 1000);
    });
    volWrap.addEventListener("focusin", () => {
      window.clearTimeout(volumePopoverCloseTimer);
      setVolumePopoverOpen(box, true);
    });
    volWrap.addEventListener("focusout", () => {
      scheduleVolumePopoverClose(box, 1000);
    });
  }

  const volSlider = box.querySelector<HTMLInputElement>('input[data-ctrl="vol"]');
  if (volSlider) {
    volSlider.addEventListener("pointerup", () => {
      maybeCloseVolumePopover(box, 900);
    });
    volSlider.addEventListener("pointercancel", () => {
      maybeCloseVolumePopover(box, 900);
    });
    volSlider.addEventListener("change", () => {
      maybeCloseVolumePopover(box, 900);
    });
  }

  box.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    const button = target.closest<HTMLButtonElement>("button[data-ctrl]");
    if (!button) {
      const toggleArea = target.closest<HTMLElement>('[data-ctrl="toggle-area"]');
      if (toggleArea) {
        toggleActiveVideoPlayback();
      }
      return;
    }
    const video = activeVideo();
    if (!video) return;
    if (button.dataset.ctrl === "toggle") {
      toggleActiveVideoPlayback();
      return;
    }
    if (button.dataset.ctrl === "sound") {
      markUserVolumeIntent();
      if (video.muted || video.volume === 0) {
        video.muted = false;
        if (video.volume <= 0.01) {
          video.volume = Math.max(0.2, Math.min(1, lastVolume || 0.8));
        }
      } else {
        video.muted = true;
      }
      return;
    }
    if (button.dataset.ctrl === "full") {
      if (document.fullscreenElement) {
        void document.exitFullscreen();
      } else {
        void (video.closest('div[role="dialog"]') || video).requestFullscreen();
      }
    }
  });

  box.addEventListener("input", (event) => {
    const target = event.target as HTMLElement;
    const range = target.closest<HTMLInputElement>('input[data-ctrl="seek"]');
    const video = activeVideo();
    if (range) {
      if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;
      const pct = Number(range.value);
      video.currentTime = Math.max(0, Math.min(video.duration, (pct / 100) * video.duration));
      return;
    }

    const vol = target.closest<HTMLInputElement>('input[data-ctrl="vol"]');
    if (vol && video) {
      markUserVolumeIntent();
      window.clearTimeout(volumePopoverCloseTimer);
      setVolumePopoverOpen(box, true);
      const value = Math.max(0, Math.min(1, Number(vol.value)));
      video.volume = value;
      video.muted = value === 0;
      scheduleVolumePopoverClose(box, 1000);
      return;
    }
  });

  box.addEventListener("mousemove", (event) => {
    const target = event.target as HTMLElement;
    const range = target.closest<HTMLInputElement>('input[data-ctrl="seek"]');
    if (!range) return;
    const preview = box.querySelector<HTMLElement>('[data-ctrl="preview"]');
    const video = activeVideo();
    if (!preview || !video || !Number.isFinite(video.duration) || video.duration <= 0) return;
    const rect = range.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)));
    preview.style.display = "inline-block";
    preview.style.left = `${ratio * 100}%`;
    preview.textContent = `${fmt(video.duration * ratio)} / ${fmt(video.duration)}`;
  });

  box.addEventListener("mouseleave", () => {
    const preview = box.querySelector<HTMLElement>('[data-ctrl="preview"]');
    if (preview) preview.style.display = "none";
  });

  return box;
}

function renderControls(): void {
  const box = ensureControls();
  const wasHidden = box.style.display === "none" || window.getComputedStyle(box).display === "none";
  const visibleByContext =
    (isFeedView() && settings.showMediaBarOnFeed) ||
    (isStoriesView() && settings.showMediaBarOnStories) ||
    (isPostView() && settings.showMediaBarOnPosts);

  if (!settings.enabled || !settings.enableVideoControls || !visibleByContext) {
    setVolumePopoverOpen(box, false);
    box.style.display = "none";
    return;
  }

  const video = activeVideo();
  if (!video) {
    setVolumePopoverOpen(box, false);
    box.style.display = "none";
    return;
  }

  const host = controlsHostForVideo(video);
  if (window.getComputedStyle(host).position === "static") {
    host.style.position = "relative";
  }
  if (box.parentElement !== host) {
    host.appendChild(box);
  }
  bindControlsHostActivity(box, host);

  box.style.display = "inline-flex";
  box.style.color = currentIconColor();
  box.classList.toggle("ig-hide-fullscreen", !settings.showFullscreenButton);

  const wasPaused = box.dataset.wasPaused === "1";
  box.dataset.wasPaused = video.paused ? "1" : "0";

  const toggle = box.querySelector<HTMLButtonElement>('button[data-ctrl="toggle"]');
  const sound = box.querySelector<HTMLButtonElement>('button[data-ctrl="sound"]');
  const vol = box.querySelector<HTMLInputElement>('input[data-ctrl="vol"]');
  const seek = box.querySelector<HTMLInputElement>('input[data-ctrl="seek"]');
  if (toggle) toggle.innerHTML = video.paused ? iconMarkup("play", 16) : iconMarkup("pause", 16);
  if (sound) {
    const level = video.muted || video.volume === 0 ? "off" : video.volume < 0.34 ? "low" : video.volume < 0.67 ? "mid" : "high";
    sound.innerHTML = volumeSvg(level);
  }
  if (vol) vol.value = String(video.muted ? 0 : video.volume);
  if (seek) {
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const pct = duration > 0 ? (video.currentTime / duration) * 100 : 0;
    seek.value = String(pct);
  }

  if (!video.paused && (wasHidden || wasPaused)) {
    startControlsAutoHide(box);
  } else if (video.paused) {
    window.clearTimeout(controlsHideTimer);
    controlsHideTimer = 0;
    box.classList.remove("ig-minimized");
  }
}

function startControlsAutoHide(box: HTMLDivElement): void {
  box.classList.remove("ig-minimized");
  const active = document.activeElement as HTMLElement | null;
  if (active && active.closest('[data-ctrl="vol-wrap"]')) {
    active.blur();
  }
  setVolumePopoverOpen(box, false);
  window.clearTimeout(controlsHideTimer);
  controlsHideTimer = window.setTimeout(() => {
    box.classList.add("ig-minimized");
    setVolumePopoverOpen(box, false);
    controlsHideTimer = 0;
  }, 1600);
}

function bindControlsHostActivity(box: HTMLDivElement, host: HTMLElement): void {
  if (controlsHostBound && controlsHostBound !== host) {
    controlsHostBound.removeEventListener("mousemove", onControlsActivity);
  }
  if (controlsHostBound !== host) {
    host.addEventListener("mousemove", onControlsActivity);
    controlsHostBound = host;
  }
  if (box.dataset.activityBound !== "1") {
    box.addEventListener("mousemove", onControlsActivity);
    box.dataset.activityBound = "1";
  }
}

function onControlsActivity(): void {
  const box = document.getElementById(controlsId) as HTMLDivElement | null;
  if (!box || box.style.display === "none") return;
  startControlsAutoHide(box);
}

function queryHas(root: ParentNode, selector: string, has: string): HTMLElement | null {
  const nodes = root.querySelectorAll<HTMLElement>(selector);
  for (let i = 0; i < nodes.length; i += 1) {
    if (nodes[i].querySelector(has)) return nodes[i];
  }
  return null;
}

function append2Post(node: HTMLElement, btn: HTMLAnchorElement): void {
  const section = node.closest<HTMLElement>("section");
  const leftActions = section?.firstElementChild;
  if (leftActions instanceof HTMLElement) {
    leftActions.append(btn);
    return;
  }
  node.append(btn);
}

function append2IndependentPost(node: HTMLElement, btn: HTMLAnchorElement): void {
  node.parentElement?.parentElement?.append(btn);
}

function append2PostMainActions(node: HTMLElement, btn: HTMLAnchorElement): void {
  const section = node.closest<HTMLElement>("section");
  const leftActions = section?.firstElementChild;
  if (leftActions instanceof HTMLElement) {
    leftActions.append(btn);
    return;
  }
  append2IndependentPost(node, btn);
}

function append2Header(node: HTMLElement, btn: HTMLAnchorElement): void {
  node.parentElement?.parentElement?.parentElement?.appendChild(btn);
}

function append2Story(node: HTMLElement, btn: HTMLAnchorElement): void {
  node.parentElement?.parentElement?.parentElement?.append(btn);
}

function removeCustomButtonsAndHosts(): void {
  document.querySelectorAll(".custom-btn").forEach((n) => n.remove());
  document.querySelectorAll(".ig-custom-actions-host").forEach((n) => n.remove());
}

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

function createCustomBtn(iconName: "download" | "open", className: string, scope: string): HTMLAnchorElement {
  const newBtn = document.createElement("a");
  newBtn.innerHTML = iconMarkup(iconName, 24);
  newBtn.className = `custom-btn ${className}`;
  newBtn.dataset.scope = scope;
  newBtn.target = "_blank";
  const isDownload = className.includes("download-btn");
  newBtn.style.cssText =
    `cursor:pointer;z-index:999;display:inline-flex;align-items:center;justify-content:center;color:currentColor;margin-left:12px;margin-top:0;${isDownload ? "padding-right:12px;" : ""}`;
  newBtn.onclick = onClickHandler;
  newBtn.onmouseenter = onMouseInHandler;
  newBtn.title = className.includes("newtab") ? "Open in new tab" : "Download";
  return newBtn;
}

function addCustomBtn(node: HTMLElement, appendNode: (node: HTMLElement, btn: HTMLAnchorElement) => void, scope: string): void {
  const allowDownload = scope === "story" ? settings.showDownloadButton && settings.showDownloadButtonForStories : settings.showDownloadButton;
  if (!allowDownload && !settings.showOpenButton) return;

  if (settings.showOpenButton) {
    const newtabBtn = createCustomBtn("open", "newtab-btn", scope);
    appendNode(node, newtabBtn);
  }
  if (allowDownload) {
    const downloadBtn = createCustomBtn("download", "download-btn", scope);
    appendNode(node, downloadBtn);
  }
}

function onClickHandler(e: MouseEvent): void {
  const target = e.currentTarget as HTMLElement;
  e.stopPropagation();
  e.preventDefault();

  if (window.location.pathname.includes("stories")) {
    return;
  }
  const header = document.querySelector("header");
  if (header && header.contains(target)) {
    profileOnClicked(target);
    return;
  }
  void postOnClicked(target);
}

function onMouseInHandler(e: MouseEvent): void {
  const target = e.currentTarget as HTMLElement;
  if (window.location.pathname.includes("stories")) {
    return;
  }
  const header = document.querySelector("header");
  if (header && header.contains(target)) {
    profileOnMouseIn(target);
    return;
  }
  void postOnMouseIn(target);
}

function profileOnMouseIn(target: HTMLElement): void {
  const url = profileGetUrl();
  target.setAttribute("href", url);
}

function profileOnClicked(target: HTMLElement): void {
  const url = profileGetUrl();
  if (!url) return;
  if (target.className.includes("download-btn")) {
    if (!settings.showDownloadButtonForImages) return;
    const filename = (document.querySelector("header h2")?.textContent || "profile").trim();
    downloadResource(url, filename);
  } else {
    openResource(url);
  }
}

function profileGetUrl(): string {
  return document.querySelector<HTMLImageElement>("header img")?.src || "";
}

function postGetArticleNode(target: HTMLElement): HTMLElement | null {
  let articleNode: HTMLElement | null = target;
  while (articleNode && articleNode.tagName !== "ARTICLE" && articleNode.tagName !== "MAIN") {
    articleNode = articleNode.parentElement;
  }
  return articleNode;
}

async function postOnMouseIn(target: HTMLElement): Promise<void> {
  const articleNode = postGetArticleNode(target);
  if (!articleNode) return;
  const result = await postGetUrl(articleNode);
  if (result.url) target.setAttribute("href", result.url);
}

async function postOnClicked(target: HTMLElement): Promise<void> {
  const articleNode = postGetArticleNode(target);
  if (!articleNode) return;

  const { url, mediaIndex, isVideo } = await postGetUrl(articleNode);
  if (!url) return;

  if (target.className.includes("download-btn")) {
    if (isVideo && !settings.showDownloadButtonForVideos) return;
    if (!isVideo && !settings.showDownloadButtonForImages) return;

    const mediaName = url.split("?")[0].split("/").pop()?.split(".").slice(0, -1).join(".") || "media";
    const datetimeRaw = articleNode.querySelector("time")?.getAttribute("datetime");
    const datetime = datetimeRaw ? new Date(datetimeRaw) : new Date();
    const posterName = (articleNode.querySelector("header a")?.getAttribute("href") || "/unknown/").replace(/\//g, "");
    const postId = findPostId(articleNode) || `${Date.now()}`;
    const filename = `${posterName}-${datetime.getFullYear()}${String(datetime.getMonth() + 1).padStart(2, "0")}${String(datetime.getDate()).padStart(2, "0")}_${mediaName}-${postId}-${mediaIndex}`;
    downloadResource(url, filename);
    return;
  }

  openResource(url);
}

function isProfileLikeImage(img: HTMLImageElement): boolean {
  const alt = (img.alt || "").toLowerCase();
  const src = img.currentSrc || img.src || "";
  if (alt.includes("foto do perfil") || alt.includes("profile picture")) return true;
  if (src.includes("_s150x150") || src.includes("/v/t51.2885-19/")) return true;
  return false;
}

function findBestPostImage(articleNode: HTMLElement, mediaIndex: number): HTMLImageElement | null {
  const slideImages = Array.from(articleNode.querySelectorAll<HTMLImageElement>("ul li img")).filter((img) => !isProfileLikeImage(img));
  if (slideImages.length > 0) {
    const slide = Array.from(articleNode.querySelectorAll<HTMLElement>("ul li")).find((li, i) => i === mediaIndex);
    const fromSlide = slide?.querySelector<HTMLImageElement>("img") || null;
    if (fromSlide && !isProfileLikeImage(fromSlide)) return fromSlide;
    return slideImages[0];
  }

  const allImages = Array.from(articleNode.querySelectorAll<HTMLImageElement>("img")).filter((img) => {
    if (isProfileLikeImage(img)) return false;
    if (img.closest("header")) return false;
    const r = img.getBoundingClientRect();
    return r.width >= 180 && r.height >= 180;
  });

  return allImages[0] || null;
}

function activeCarouselIndex(articleNode: HTMLElement): number {
  const dots = Array.from(articleNode.querySelectorAll<HTMLElement>("div._acnb"));
  if (dots.length > 0) {
    const idx = dots.findIndex((d) => d.classList.contains("_acnf") || d.classList.length > 1);
    if (idx >= 0) return idx;
  }
  const slides = Array.from(articleNode.querySelectorAll<HTMLElement>("ul li[style*='translateX']"));
  if (slides.length === 0) return 0;
  let idx = 0;
  let best = Number.POSITIVE_INFINITY;
  slides.forEach((slide, i) => {
    const transform = slide.style.transform || "";
    const m = transform.match(/-?(\d+)/);
    const abs = Math.abs(Number(m?.[0] || "0"));
    if (abs < best) {
      best = abs;
      idx = i;
    }
  });
  return idx;
}

async function postGetUrl(articleNode: HTMLElement): Promise<{ url: string; mediaIndex: number; isVideo: boolean }> {
  const mediaIndex = activeCarouselIndex(articleNode);
  const activeSlide = Array.from(articleNode.querySelectorAll<HTMLElement>("ul li")).find((li, i) => i === mediaIndex) || null;

  const videoElem = (activeSlide?.querySelector("video") || articleNode.querySelector("video")) as HTMLVideoElement | null;
  const imgElem = findBestPostImage(articleNode, mediaIndex);

  if (videoElem) {
    let url = videoElem.getAttribute("videoURL") || videoElem.currentSrc || videoElem.src || "";
    if (!url || url.includes("blob:")) {
      url = (await getUrlFromInfoApi(articleNode, mediaIndex)) || (await fetchVideoURL(articleNode, videoElem)) || "";
    }
    return { url, mediaIndex, isVideo: true };
  }

  if (imgElem) {
    let url = imgElem.currentSrc || imgElem.src || "";
    if (!url) {
      url = (await getUrlFromInfoApi(articleNode, mediaIndex)) || "";
    }
    return { url, mediaIndex, isVideo: false };
  }

  const fallback = (await getUrlFromInfoApi(articleNode, mediaIndex)) || "";
  return { url: fallback, mediaIndex, isVideo: isLikelyVideoUrl(fallback) };
}

function findPostId(articleNode: HTMLElement): string | null {
  const aNodes = articleNode.querySelectorAll<HTMLAnchorElement>("a[href]");
  for (let i = 0; i < aNodes.length; i += 1) {
    const link = aNodes[i].getAttribute("href") || "";
    const match = link.match(postIdPattern);
    if (match?.[2]) return match[2];
  }
  return null;
}

async function getUrlFromInfoApi(articleNode: HTMLElement, mediaIdx = 0): Promise<string | null> {
  try {
    const mediaIdPattern = /instagram:\/\/media\?id=(\d+)|["' ]media_id["' ]:["' ](\d+)["' ]/;

    const appId = findAppIdFromPage();
    if (!appId) return null;

    let mediaId: string | null = null;
    const postId = findPostId(articleNode);
    if (postId) {
      if (!mediaIdCache[postId]) {
        const postUrl = `https://www.instagram.com/p/${postId}/`;
        const resp = await fetch(postUrl, { credentials: "include" });
        const text = await resp.text();
        const idMatch = text.match(mediaIdPattern);
        mediaIdCache[postId] = idMatch?.[1] || idMatch?.[2] || "";
      }
      mediaId = mediaIdCache[postId] || null;
    }
    if (!mediaId) return null;

    if (!infoCache[mediaId]) {
      const infoUrl = `https://i.instagram.com/api/v1/media/${mediaId}/info/`;
      const resp = await fetch(infoUrl, {
        method: "GET",
        credentials: "include",
        headers: {
          Accept: "*/*",
          "X-IG-App-ID": appId
        }
      });
      if (!resp.ok) return null;
      infoCache[mediaId] = await resp.json();
    }

    const infoJson = infoCache[mediaId] as any;
    const item = infoJson?.items?.[0];
    if (!item) return null;
    const payload = item.carousel_media?.[mediaIdx] || item;
    return payload.video_versions?.[0]?.url || payload.image_versions2?.candidates?.[0]?.url || null;
  } catch {
    return null;
  }
}

async function fetchVideoURL(articleNode: HTMLElement, videoElem: HTMLVideoElement): Promise<string> {
  try {
    const poster = videoElem.getAttribute("poster") || "";
    const timeNodes = articleNode.querySelectorAll("time");
    const parentLink = (timeNodes[timeNodes.length - 1]?.parentElement?.parentElement as HTMLAnchorElement | null)?.href;
    if (!poster || !parentLink) return "";

    const posterPattern = /\/([^\/?]*)\?/;
    const posterMatch = poster.match(posterPattern);
    const postFileName = posterMatch?.[1] || "";
    if (!postFileName) return "";

    const resp = await fetch(parentLink, { credentials: "include" });
    const content = await resp.text();
    const pattern = new RegExp(`${postFileName}.*?video_versions.*?url":("[^"]*")`, "s");
    const match = content.match(pattern);
    if (!match?.[1]) return "";
    const videoUrl = JSON.parse(match[1]) as string;
    videoElem.setAttribute("videoURL", videoUrl);
    return videoUrl;
  } catch {
    return "";
  }
}

async function storyOnMouseIn(target: HTMLElement): Promise<void> {
  const sectionNode = storyGetSectionNode(target);
  if (!sectionNode) return;
  const url = await storyGetUrl(sectionNode);
  if (url) target.setAttribute("href", url);
}

async function storyOnClicked(target: HTMLElement): Promise<void> {
  const sectionNode = storyGetSectionNode(target);
  if (!sectionNode) return;
  const url = await storyGetUrl(sectionNode);
  if (!url) return;

  if (target.className.includes("download-btn")) {
    if (!settings.showDownloadButtonForStories) return;
    const isVideo = isLikelyVideoUrl(url);
    if (isVideo && !settings.showDownloadButtonForVideos) return;
    if (!isVideo && !settings.showDownloadButtonForImages) return;
    const mediaName = url.split("?")[0].split("/").pop()?.split(".").slice(0, -1).join(".") || "story";
    downloadResource(url, mediaName);
    return;
  }
  if (url.startsWith("blob:")) {
    openResource(window.location.href);
    return;
  }
  openResource(url);
}

function storyGetSectionNode(target: HTMLElement): HTMLElement | null {
  let sectionNode: HTMLElement | null = target;
  while (sectionNode && sectionNode.tagName !== "SECTION") {
    sectionNode = sectionNode.parentElement;
  }
  return sectionNode;
}

async function storyGetUrl(sectionNode: HTMLElement): Promise<string> {
  const fromStoryInfo = await getStoryUrlFromInfoApi();
  if (fromStoryInfo) return fromStoryInfo;

  const fromInfo = await getUrlFromInfoApi(sectionNode, 0);
  if (fromInfo && !fromInfo.startsWith("blob:")) return fromInfo;

  const source = sectionNode.querySelector<HTMLSourceElement>("video > source")?.src || "";

  const img = sectionNode.querySelector<HTMLImageElement>('img[decoding="sync"]');
  const videoSrc = sectionNode.querySelector<HTMLVideoElement>("video")?.src || "";

  const srcsetFirst = img?.srcset?.split(/ \d+w/g)[0]?.trim() || "";
  const chosen = firstNonBlob([source, srcsetFirst, img?.src, videoSrc, fromInfo]);
  if (chosen) return chosen;

  if (img?.srcset) {
    const fallbackFromSet = img.srcset.split(/ \d+w/g)[0]?.trim() || "";
    if (fallbackFromSet) return fallbackFromSet;
  }
  return img?.src || videoSrc || source || fromInfo || "";
}

function openResource(url: string): void {
  if (!url) return;
  if (url.startsWith("blob:")) return;
  const a = document.createElement("a");
  a.href = url;
  a.target = "_blank";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function forceDownload(blobUrl: string, filename: string, extension: string): void {
  const a = document.createElement("a");
  a.download = `${filename}.${extension}`;
  a.href = blobUrl;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function downloadResource(url: string, filename: string): void {
  if (!url) return;
  const doneToast = showBusyToast("Preparing download...");

  if (url.startsWith("blob:")) {
    forceDownload(url, filename || "video", "mp4");
    doneToast("Download started", "success");
    return;
  }

  fetch(url, {
    headers: new Headers({
      "User-Agent": window.navigator.userAgent,
      Origin: location.origin
    }),
    mode: "cors"
  })
    .then((response) => response.blob())
    .then((blob) => {
      const extension = blob.type.split("/").pop() || (isLikelyVideoUrl(url) ? "mp4" : "jpg");
      const blobUrl = window.URL.createObjectURL(blob);
      forceDownload(blobUrl, filename || "media", extension);
      doneToast("Download started", "success");
    })
    .catch(() => {
      doneToast("Trying fallback download...", "info");
      void chrome.runtime
        .sendMessage({ type: "DOWNLOAD_MEDIA", url, filename } as Message)
        .then(() => {
          showToast("Download requested", "success");
        })
        .catch(() => {
          openResource(url);
          showToast("Opened media in new tab", "info");
        });
    });
}

function setupVolumeMemory(): void {
  document.addEventListener(
    "volumechange",
    (event) => {
      if (!settings.enabled || !settings.rememberVideoVolume) return;
      const target = event.target;
      if (!(target instanceof HTMLVideoElement)) return;

      if (enforcingVolume) return;

      const suspiciousAutoMute =
        !isUserVolumeIntentRecent() &&
        target.muted &&
        target.volume === 0 &&
        lastVolume > 0 &&
        lastMuted === false;

      if (suspiciousAutoMute) {
        reinforceVideoVolume(target);
        return;
      }

      lastVolume = target.volume;
      lastMuted = target.muted;
      window.clearTimeout(volumeSaveTimer);
      volumeSaveTimer = window.setTimeout(() => {
        const storageArea = getLocalStorageArea();
        if (!storageArea) return;
        void storageArea.set({ igEnhancerVolume: lastVolume, igEnhancerMuted: lastMuted });
      }, 250);
    },
    true
  );
}

function applyVolumeMemory(): void {
  if (!settings.enabled || !settings.rememberVideoVolume) return;
  const videos = Array.from(document.querySelectorAll<HTMLVideoElement>("video"));
  videos.forEach((video) => {
    if (video.dataset.igEnhancerVolumeApplied === "1") return;
    video.volume = lastVolume;
    if (lastMuted || hasUserGesture || !video.muted) {
      video.muted = lastMuted;
    }
    video.dataset.igEnhancerVolumeApplied = "1";
  });
}

function enforceActiveVideoVolume(): void {
  if (!settings.enabled || !settings.rememberVideoVolume) return;
  const video = activeVideo();
  if (!video) return;
  reinforceVideoVolume(video);
}

function reinforceVideoVolume(video: HTMLVideoElement, attempts = 4): void {
  if (!settings.enabled || !settings.rememberVideoVolume) return;
  const expectedVolume = Math.max(0, Math.min(1, lastVolume));
  enforcingVolume = true;
  if (Math.abs(video.volume - expectedVolume) > 0.02) {
    video.volume = expectedVolume;
  }
  if (video.muted !== lastMuted && (lastMuted || hasUserGesture || !video.muted)) {
    video.muted = lastMuted;
  }
  window.setTimeout(() => {
    enforcingVolume = false;
  }, 0);

  if (attempts > 1) {
    window.setTimeout(() => {
      if (!video.isConnected) return;
      const stillWrong = Math.abs(video.volume - expectedVolume) > 0.02 || video.muted !== lastMuted;
      if (stillWrong) reinforceVideoVolume(video, attempts - 1);
    }, 180);
   }
}

const cssStyleId = "ig-enhancer-css-styles";
const cssFeatures: Record<string, { styleId: string; cssFile: string }> = {
  // FASE 3: Hide Reels, Explore, Stories
  hideReels: { styleId: "ig-enhancer-disable-reels", cssFile: "disable_reels.css" },
  hideExplore: { styleId: "ig-enhancer-disable-explore", cssFile: "disable_explore.css" },
  hideStories: { styleId: "ig-enhancer-disable-stories", cssFile: "disable_stories.css" },
  hideStoriesMainPage: { styleId: "ig-enhancer-disable-stories-main-page", cssFile: "disable_stories_main_page.css" },
  // FASE 4: Privacy & Reduction
  hideVanityMetrics: { styleId: "ig-enhancer-hide-vanity-metrics", cssFile: "hide_vanity_metrics.css" },
  hideComments: { styleId: "ig-enhancer-disable-comments", cssFile: "disable_comments.css" },
  hideNotes: { styleId: "ig-enhancer-disable-notes", cssFile: "disable_notes.css" },
  hideThreadsButton: { styleId: "ig-enhancer-disable-threads", cssFile: "disable_threads.css" },
  stopAutoplayFeedVideos: { styleId: "ig-enhancer-stop-autoplay", cssFile: "stop_autoplay.css" },
  // FASE 5: Display Customization
  grayscaleMode: { styleId: "ig-enhancer-grayscale", cssFile: "grayscale.css" },
  squareShape: { styleId: "ig-enhancer-square-shaped", cssFile: "square_shaped.css" },
};

// Fonts mapping
const fontFeatures: Record<string, { styleId: string; cssFile: string }> = {
  caprasimo: { styleId: "ig-enhancer-font-caprasimo", cssFile: "fonts/caprasimo.css" },
  gabarito: { styleId: "ig-enhancer-font-gabarito", cssFile: "fonts/gabarito.css" },
  inter: { styleId: "ig-enhancer-font-inter", cssFile: "fonts/inter.css" },
  merriweather: { styleId: "ig-enhancer-font-merriweather", cssFile: "fonts/merriweather.css" },
  montserrat: { styleId: "ig-enhancer-font-montserrat", cssFile: "fonts/montserrat.css" },
  noto_sans: { styleId: "ig-enhancer-font-noto-sans", cssFile: "fonts/noto_sans.css" },
  nunito: { styleId: "ig-enhancer-font-nunito", cssFile: "fonts/nunito.css" },
  pixelify: { styleId: "ig-enhancer-font-pixelify", cssFile: "fonts/pixelify.css" },
  playfair: { styleId: "ig-enhancer-font-playfair", cssFile: "fonts/playfair.css" },
  poppins: { styleId: "ig-enhancer-font-poppins", cssFile: "fonts/poppins.css" },
  roboto: { styleId: "ig-enhancer-font-roboto", cssFile: "fonts/roboto.css" },
  roboto_condensed: { styleId: "ig-enhancer-font-roboto-condensed", cssFile: "fonts/roboto_condensed.css" },
};

// Cache for loaded CSS files
const cssCache: Record<string, string> = {};

async function loadCssFile(cssFile: string): Promise<string> {
  if (cssCache[cssFile]) return cssCache[cssFile];

  try {
    // Check if chrome.runtime is available
    if (!chrome || !chrome.runtime || !chrome.runtime.getURL) {
      console.error(`${LOG} chrome.runtime not available when loading ${cssFile}`);
      return "";
    }

    const url = chrome.runtime.getURL(`src/assets/css/${cssFile}`);
    console.log(`${LOG} Loading CSS: ${url}`);
    
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.onload = () => {
        if (xhr.status === 200) {
          const content = xhr.responseText;
          cssCache[cssFile] = content;
          console.log(`${LOG} Loaded CSS: ${cssFile} (${content.length} bytes)`);
          resolve(content);
        } else {
          console.warn(`${LOG} Failed to load CSS ${cssFile}: ${xhr.status}`);
          resolve("");
        }
      };
      xhr.onerror = (error) => {
        console.error(`${LOG} Error loading CSS ${cssFile}:`, error);
        resolve("");
      };
      xhr.onabort = () => {
        console.warn(`${LOG} Aborted loading CSS ${cssFile}`);
        resolve("");
      };
      xhr.open("GET", url, true);
      xhr.send();
    });
  } catch (error) {
    console.error(`${LOG} Error loading CSS ${cssFile}:`, error);
    return "";
  }
}

function injectCssStyle(styleId: string, cssContent: string): void {
  const existing = document.getElementById(styleId);
  if (existing) {
    existing.remove();
  }
  const style = document.createElement("style");
  style.id = styleId;
  style.textContent = cssContent;
  document.head.appendChild(style);
  console.log(`${LOG} Injected style: ${styleId}`);
}

function removeCssStyle(styleId: string): void {
  const existing = document.getElementById(styleId);
  if (existing) {
    existing.remove();
    console.log(`${LOG} Removed style: ${styleId}`);
  }
}

async function setupCssFeatures(): Promise<void> {
  if (!settings.enabled) {
    console.log(`${LOG} setupCssFeatures: extension disabled`);
    return;
  }

  console.log(`${LOG} setupCssFeatures: starting`);

  // Load CSS features (not font)
  for (const [featureKey, { styleId, cssFile }] of Object.entries(cssFeatures)) {
    const isEnabled = (settings as any)[featureKey];
    console.log(`${LOG} Feature ${featureKey}: ${isEnabled ? "enabled" : "disabled"}`);
    
    if (isEnabled) {
      const cssContent = await loadCssFile(cssFile);
      if (cssContent) {
        injectCssStyle(styleId, cssContent);
      } else {
        console.warn(`${LOG} No CSS content for ${featureKey}`);
      }
    } else {
      removeCssStyle(styleId);
    }
  }

  // Load font CSS
  const currentFont = settings.font || "default";
  console.log(`${LOG} Current font: ${currentFont}`);
  
  for (const [fontKey, { styleId, cssFile }] of Object.entries(fontFeatures)) {
    if (currentFont === fontKey) {
      console.log(`${LOG} Loading font: ${fontKey}`);
      const cssContent = await loadCssFile(cssFile);
      if (cssContent) {
        injectCssStyle(styleId, cssContent);
      }
    } else {
      removeCssStyle(styleId);
    }
  }

  console.log(`${LOG} setupCssFeatures: complete`);
}

function setupStopAutoplay(): void {
  if (!settings.enabled || !settings.stopAutoplayFeedVideos) return;

  const processedVideos = new WeakSet<HTMLVideoElement>();

  // Remove autoplay attribute from feed videos
  const stopAutplayOnVideos = () => {
    const videos = document.querySelectorAll<HTMLVideoElement>("article video, div[role='main'] video");
    videos.forEach((video) => {
      // Skip if already processed
      if (processedVideos.has(video)) return;
      processedVideos.add(video);

      // Only process if it's in feed context (not in modal/popup)
      const isInFeed = video.closest("article") || (video.closest("div[role='main']") && !video.closest("[role='dialog']"));
      if (!isInFeed) return;

      // Remove autoplay attribute to prevent auto-play
      if (video.autoplay) {
        video.autoplay = false;
        video.removeAttribute("autoplay");
      }

      // Pause if video is currently playing AND was auto-playing (check currentTime > 0 with no user interaction)
      if (!video.paused && video.currentTime === 0) {
        video.pause();
      }
    });
  };

  // Process videos immediately when they're added to DOM
  const observer = new MutationObserver(() => {
    stopAutplayOnVideos();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });

  // Initial processing
  stopAutplayOnVideos();
  console.log(`${LOG} Stop autoplay setup complete`);
}

const INSTAGRAM_THEME_COLORS = {
  dark: {
    "--ig-primary-background": "12, 16, 20",
    "--ig-secondary-background": "20, 25, 31",
    "--ig-primary-text": "255, 255, 255",
    "--ig-secondary-text": "168, 168, 168",
    "--ig-elevated-background": "28, 34, 41",
    "--ig-border-color": "41, 41, 41",
    "--ig-elevated-shadow": "0, 0, 0",
  },
  light: {
    "--ig-primary-background": "255, 255, 255",
    "--ig-secondary-background": "250, 250, 250",
    "--ig-primary-text": "0, 0, 0",
    "--ig-secondary-text": "115, 115, 115",
    "--ig-elevated-background": "255, 255, 255",
    "--ig-border-color": "219, 219, 219",
    "--ig-elevated-shadow": "0, 0, 0",
  }
};

function saveInstagramThemePreference(theme: "auto" | "light" | "dark"): void {
  // Try to store theme preference in different Instagram storage locations
  try {
    // Try localStorage (most common)
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("ig_theme_preference", theme);
      localStorage.setItem("ig_dark_mode", theme === "dark" ? "1" : "0");
      console.log(`${LOG} Saved theme preference to localStorage: ${theme}`);
    }
  } catch (e) {
    console.warn(`${LOG} Could not save to localStorage:`, e);
  }

  try {
    // Try sessionStorage
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem("ig_theme_preference", theme);
      console.log(`${LOG} Saved theme preference to sessionStorage: ${theme}`);
    }
  } catch (e) {
    console.warn(`${LOG} Could not save to sessionStorage:`, e);
  }
}

function loadInstagramThemePreference(): "auto" | "light" | "dark" | null {
  // Try to restore theme preference from storage
  try {
    if (typeof localStorage !== "undefined") {
      const stored = localStorage.getItem("ig_theme_preference");
      if (stored === "light" || stored === "dark" || stored === "auto") {
        console.log(`${LOG} Loaded theme preference from localStorage: ${stored}`);
        return stored;
      }
    }
  } catch (e) {
    console.warn(`${LOG} Could not read from localStorage:`, e);
  }

  try {
    if (typeof sessionStorage !== "undefined") {
      const stored = sessionStorage.getItem("ig_theme_preference");
      if (stored === "light" || stored === "dark" || stored === "auto") {
        console.log(`${LOG} Loaded theme preference from sessionStorage: ${stored}`);
        return stored;
      }
    }
  } catch (e) {
    console.warn(`${LOG} Could not read from sessionStorage:`, e);
  }

  return null;
}

function applyInstagramTheme(theme: "auto" | "light" | "dark"): void {
  // Force Instagram to use specific theme
  const htmlEl = document.documentElement;
  
  let targetDarkMode = false;
  if (theme === "dark") {
    targetDarkMode = true;
  } else if (theme === "auto") {
    targetDarkMode = window.matchMedia("(prefers-color-scheme: dark)").matches;
  }
  
  const effectiveTheme = targetDarkMode ? "dark" : "light";
  console.log(`${LOG} Applying Instagram theme: ${effectiveTheme}`);
  
  // 1. Update classes
  if (targetDarkMode) {
    htmlEl.classList.remove("__fb-light-mode");
    htmlEl.classList.add("__fb-dark-mode");
    htmlEl.classList.add("dark_mode");
  } else {
    htmlEl.classList.remove("__fb-dark-mode");
    htmlEl.classList.add("__fb-light-mode");
    htmlEl.classList.remove("dark_mode");
  }
  
  // 2. Update color-scheme
  htmlEl.style.colorScheme = effectiveTheme;
  document.body.style.colorScheme = effectiveTheme;
  
  // 3. Inject CSS custom properties (variables)
  injectThemeVariables(effectiveTheme);
  
  // 4. Store preference
  saveInstagramThemePreference(theme);
  
  console.log(`${LOG} Theme applied successfully: ${effectiveTheme}`);
}

function injectThemeVariables(theme: "light" | "dark"): void {
  // Remove existing theme style if present
  const existingStyle = document.getElementById("ig-enhancer-theme-vars");
  if (existingStyle) {
    existingStyle.remove();
  }
  
  // Create new style tag with theme variables
  const themeColors = INSTAGRAM_THEME_COLORS[theme];
  let cssContent = ":root {\n";
  
  for (const [varName, value] of Object.entries(themeColors)) {
    cssContent += `  ${varName}: ${value} !important;\n`;
  }
  
  cssContent += "}\n";
  
  // Also apply to html element specifically
  cssContent += "html {\n";
  for (const [varName, value] of Object.entries(themeColors)) {
    cssContent += `  ${varName}: ${value} !important;\n`;
  }
  cssContent += "}\n";
  
  const style = document.createElement("style");
  style.id = "ig-enhancer-theme-vars";
  style.textContent = cssContent;
  document.head.appendChild(style);
  
  console.log(`${LOG} Injected ${theme} theme variables`);
}

function syncInstagramTheme(): void {
  // Sync Instagram's dark_mode class to our extension theme setting
  // This makes the popup theme follow Instagram's chosen theme
  const observer = new MutationObserver(() => {
    const isDarkMode = document.documentElement.classList.contains("dark_mode");
    const theme = isDarkMode ? "dark" : "light";
    
    // Send message to popup to update theme
    try {
      chrome.runtime.sendMessage({ type: "INSTAGRAM_THEME_CHANGED", theme } as any);
    } catch {
      // Popup might not be open
    }
  });

  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });

  console.log(`${LOG} Instagram theme sync started`);
}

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
    const playedRecently = Date.now() - lastPlaybackActivityAt < 1400;
    wasPlayingBeforeHide = anyVideoWasPlaying() || playedRecently;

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
      void video.play().catch(() => {
        // ignore autoplay denial
      });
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

  const refresh = () => renderControls();
  document.addEventListener("timeupdate", refresh, true);
  document.addEventListener("play", refresh, true);
  document.addEventListener("pause", refresh, true);
  document.addEventListener("seeking", refresh, true);
  document.addEventListener("seeked", refresh, true);
  document.addEventListener("loadedmetadata", refresh, true);
  document.addEventListener("progress", refresh, true);
}

function hideSponsored(): void {
   if (!settings.hideSponsored) {
     document.querySelectorAll<HTMLElement>('[data-ig-enhancer-hidden-ad="1"]').forEach((n) => {
       delete n.dataset.igEnhancerHiddenAd;
     });
     return;
   }
   const labels = ["sponsored", "patrocinado", "publicidad", "sponsorise", "gesponsert"];
   document.querySelectorAll<HTMLElement>("article").forEach((article) => {
     const nodes = article.querySelectorAll<HTMLElement>("span,a");
     const found = Array.from(nodes).some((n) => {
       const text = (n.textContent || "")
         .toLowerCase()
         .normalize("NFD")
         .replace(/[\u0300-\u036f]/g, "")
         .trim();
       return labels.some((label) => text === label);
     });
     if (found) article.dataset.igEnhancerHiddenAd = "1";
   });
 }

 // Advanced ad hiding with smooth animation
 const ADS_HIDDEN = "data-ig-enhancer-ad-hidden";
 const ADS_CHECKING = "data-ig-enhancer-ad-checking";
 const ADS_HEIGHT = "data-ig-enhancer-ad-height";
 let adsObserver: MutationObserver | null = null;

 function getArticles(container: ParentNode = document): HTMLElement[] {
   const articles: HTMLElement[] = [];

   if (container instanceof HTMLElement && container.matches("article")) {
     articles.push(container);
   }

   if ("querySelectorAll" in container) {
     articles.push(...Array.from(container.querySelectorAll<HTMLElement>("article")));
   }

   return articles;
 }

 function isSponsoredPost(root: HTMLElement): boolean {
   if (!root) return false;

   // Strong signal: ads redirect link
   if (root.querySelector('a[href*="/ads/ig_redirect"], a[href*="facebook.com/ads/ig_redirect"]')) {
     return true;
   }

   // Fallback: text-based detection
    const nodes = root.querySelectorAll<HTMLElement>("span, a, div");
    for (const el of Array.from(nodes)) {
      const text = el.textContent?.trim();
     if (text === "Patrocinado" || text === "Sponsored" || text === "Publicidad" || text === "Geponsert" || text === "Publicité") {
       return true;
     }
   }

   return false;
 }

 function softHideAd(root: HTMLElement): void {
   if (!root || root.hasAttribute(ADS_HIDDEN)) return;

   const rect = root.getBoundingClientRect();
   const measuredHeight = Math.max(
     rect.height,
     root.offsetHeight,
     root.scrollHeight,
     120 // minimum fallback
   );

   root.setAttribute(ADS_HIDDEN, "1");
   root.setAttribute(ADS_HEIGHT, String(measuredHeight));

   // Lock height to prevent jump
   root.style.setProperty("height", `${measuredHeight}px`, "important");
   root.style.setProperty("min-height", `${measuredHeight}px`, "important");
   root.style.setProperty("max-height", `${measuredHeight}px`, "important");
   root.style.setProperty("overflow", "hidden", "important");
   root.style.setProperty("position", "relative", "important");
   root.style.setProperty("box-sizing", "border-box", "important");
   root.style.setProperty("overflow-anchor", "none", "important");

   // Hide children
   for (const child of Array.from(root.children) as HTMLElement[]) {
     child.style.setProperty("display", "none", "important");
   }

   // Add placeholder
   const placeholder = document.createElement("div");
   placeholder.className = "ig-enhancer-ad-placeholder";
   placeholder.textContent = "Anúncio ocultado";
   placeholder.style.cssText = `
     display: flex !important;
     align-items: center;
     justify-content: center;
     width: 100%;
     height: 100%;
     box-sizing: border-box;
     font-size: 12px;
     opacity: 0.65;
     pointer-events: none;
     overflow-anchor: none;
   `;

   root.appendChild(placeholder);
   console.log(`${LOG} Hid ad: ${root.tagName}`);
 }

 function maybeHideAd(post: HTMLElement): boolean {
   if (!post || post.hasAttribute(ADS_HIDDEN)) return false;

   if (isSponsoredPost(post)) {
     softHideAd(post);
     return true;
   }

   return false;
 }

 function scanAds(container: ParentNode = document): void {
   for (const post of getArticles(container)) {
     maybeHideAd(post);
   }
  }

  // Hide floating repost bubble
  const FLOATING_REPOST_HIDDEN = "data-ig-floating-repost-hidden";

  function isRepostIcon(svg: SVGElement | null): boolean {
    if (!svg || svg.tagName !== "svg") return false;

    const label =
      svg.getAttribute("aria-label")?.trim() ||
      svg.querySelector("title")?.textContent?.trim() ||
      "";

    return /^(Repostar|Repost)$/i.test(label);
  }

  function isReelArticle(article: HTMLElement): boolean {
    return !!article.querySelector("video");
  }

  function findFloatingRepostContainer(article: HTMLElement): HTMLElement | null {
    if (!article) return null;

    const isReel = isReelArticle(article);
    const allRepostSvgs = Array.from(article.querySelectorAll("svg")).filter((svg) => {
      return isRepostIcon(svg as SVGElement);
    });

    console.log(`${LOG} [Repost] Article is reel: ${isReel}, found ${allRepostSvgs.length} repost SVGs`);

    for (const svg of allRepostSvgs) {
      // Skip if in section (posts action bar)
      if (svg.closest("section")) {
        console.log(`${LOG} [Repost] SVG is in section, skipping`);
        continue;
      }

      // For reels, explicitly look for absolutely positioned elements
      if (isReel) {
        let element = svg.parentElement as HTMLElement | null;
        let depth = 0;
        while (element && element !== article && depth < 10) {
          const computedStyle = window.getComputedStyle(element);
          const position = computedStyle.position;

          console.log(`${LOG} [Repost] Reel depth ${depth}: tag=${element.tagName}, position=${position}`);

          // Check for absolute or fixed positioning (indicates floating overlay)
          if (position === "absolute" || position === "fixed") {
            console.log(`${LOG} [Repost] Found absolutely positioned element at depth ${depth}`);
            return element;
          }

          element = element.parentElement as HTMLElement | null;
          depth++;
        }
        // If no absolutely positioned element found, it might still be a floating button
        // Check if it's wrapped in a button-like container
        const wrapper = svg.closest("div[role='button'], button, [tabindex]") as HTMLElement | null;
        if (wrapper) {
          console.log(`${LOG} [Repost] Found wrapper (button-like) for Reel`);
          return wrapper;
        }
      }

      // Fallback for posts without section
      const wrapper = svg.closest("div[role='button'], button, [tabindex]") as HTMLElement | null;
      if (wrapper) {
        console.log(`${LOG} [Repost] Found wrapper (fallback)`);
        return wrapper;
      }
    }

    console.log(`${LOG} [Repost] No floating repost container found`);
    return null;
  }

  function hideFloatingRepost(article: HTMLElement): boolean {
    const overlay = findFloatingRepostContainer(article);
    if (!overlay || overlay.hasAttribute(FLOATING_REPOST_HIDDEN)) return false;

    overlay.setAttribute(FLOATING_REPOST_HIDDEN, "1");
    overlay.style.setProperty("display", "none", "important");
    return true;
  }

  function scanFloatingReposts(root: Document | HTMLElement = document): void {
    const articles = root instanceof HTMLElement && root.matches("article")
      ? [root, ...Array.from(root.querySelectorAll("article"))]
      : Array.from(root.querySelectorAll("article"));

    for (const article of articles) {
      hideFloatingRepost(article as HTMLElement);
    }
  }

  function setupHideFloatingRepost(): void {
    if (!settings.enabled || !settings.hideFloatingRepost) {
      // Re-show all hidden floating reposts
      document.querySelectorAll<HTMLElement>(`[${FLOATING_REPOST_HIDDEN}]`).forEach((el) => {
        el.removeAttribute(FLOATING_REPOST_HIDDEN);
        el.style.removeProperty("display");
      });
      return;
    }

    scanFloatingReposts();

    // Observe for new posts
    const repostObserver = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of Array.from(m.addedNodes)) {
          if (!(node instanceof HTMLElement)) continue;

          const article = node.closest("article");
          if (article) {
            hideFloatingRepost(article as HTMLElement);
          }

          scanFloatingReposts(node);
        }
      }
    });

    repostObserver.observe(document.body, {
      childList: true,
      subtree: true,
    });

    console.log(`${LOG} Floating repost observer started`);
  }

  function setupHideAds(): void {
   if (!settings.enabled || !settings.hideAds) {
     if (adsObserver) {
       adsObserver.disconnect();
       adsObserver = null;
     }
     document.querySelectorAll<HTMLElement>(`[${ADS_HIDDEN}]`).forEach((el) => {
       el.removeAttribute(ADS_HIDDEN);
       el.removeAttribute(ADS_HEIGHT);
       el.style.removeProperty("height");
       el.style.removeProperty("min-height");
       el.style.removeProperty("max-height");
       el.style.removeProperty("overflow");
       el.style.removeProperty("position");
       el.style.removeProperty("box-sizing");
       el.style.removeProperty("overflow-anchor");
       Array.from(el.children).forEach((child) => {
         if (child instanceof HTMLElement) {
           child.style.removeProperty("display");
         }
       });
       const placeholder = el.querySelector(".ig-enhancer-ad-placeholder");
       if (placeholder) placeholder.remove();
     });
     return;
   }

   scanAds(document);

   if (adsObserver) adsObserver.disconnect();

    adsObserver = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of Array.from(m.addedNodes)) {
          if (!(node instanceof HTMLElement)) continue;

         const rootArticle = node.closest("article");
         if (rootArticle) {
           maybeHideAd(rootArticle);
         }

         scanAds(node);
       }
     }
   });

   adsObserver.observe(document.body, {
     childList: true,
     subtree: true,
   });

   console.log(`${LOG} Ad observer started`);
 }

function runDownloadButtons(): void {
  if (!settings.enabled) {
    removeCustomButtonsAndHosts();
    return;
  }

  const curUrl = window.location.href;

  if (isStoriesView()) {
    removeCustomButtonsAndHosts();
    preUrl = curUrl;
    return;
  }

  if (preUrl !== curUrl) {
    removeCustomButtonsAndHosts();
  }

  const articleList = document.querySelectorAll<HTMLElement>("article");
  for (let i = 0; i < articleList.length; i += 1) {
    const buttonAnchor = Array.from(articleList[i].querySelectorAll<HTMLElement>(savePostSelector)).pop();
    if (buttonAnchor && articleList[i].getElementsByClassName("custom-btn").length === 0) {
      const postId = findPostId(articleList[i]) || `feed-${i}`;
      addCustomBtn(buttonAnchor, append2Post, `post-${postId}`);
    }
  }

  if (isPostPage()) {
    const savebtn =
      queryHas(document, 'div[role="button"] > div[role="button"]:not([style])', 'polygon[points="20 21 12 13.44 4 21 4 3 20 3 20 21"]') ||
      queryHas(document, 'div[role="button"] > div[role="button"]:not([style])', 'path[d="M20 22a.999.999 0 0 1-.687-.273L12 14.815l-7.313 6.912A1 1 0 0 1 3 21V3a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1Z"]');
    const postMainRoot = savebtn?.closest("section") || savebtn?.closest("article") || savebtn?.closest("main") || document;
    const hasPostMainButtons = Boolean(postMainRoot?.querySelector('a.custom-btn[data-scope="post-main"]'));
    if (savebtn && !hasPostMainButtons) {
      addCustomBtn(savebtn, append2PostMainActions, "post-main");
    }
  }

  if (document.getElementsByClassName("custom-btn").length === 0 && !curUrl.includes("stor")) {
    const profileIcon = document.querySelector<HTMLElement>(profileSelector);
    if (profileIcon) addCustomBtn(profileIcon, append2Header, "profile");
  }

  preUrl = curUrl;
}

function runAll(): void {
    runDownloadButtons();
    runProfileExportShortcut();
    applyVolumeMemory();
    enforceActiveVideoVolume();
    if (settings.enabled && settings.enableVideoControls) {
      hideNativeVolumeUiForActiveVideo();
      moveNativeTaggedPeopleButtonForActiveVideo();
    } else {
      restoreNativeVolumeUi();
      restoreNativeTaggedPeopleButtonPosition();
    }
     hideSponsored();
     setupHideAds();
     setupHideFloatingRepost();
     void setupCssFeatures();
  }

async function bootstrap(): Promise<void> {
   settings = await getSettings();
   // Apply forced Instagram theme on startup
   applyInstagramTheme(settings.uiTheme);
   
   const storageArea = getLocalStorageArea();
    if (storageArea) {
      const runtime = await storageArea.get({ igEnhancerVolume: 1, igEnhancerMuted: false });
      const vol = Number(runtime.igEnhancerVolume);
      if (!Number.isNaN(vol) && vol >= 0 && vol <= 1) lastVolume = vol;
      lastMuted = Boolean(runtime.igEnhancerMuted);
    }

      setupVolumeMemory();
      setupUserGestureTracking();
      setupWindowBehavior();
      setupHideMessagesSeen();
      setupStopAutoplay();
      syncInstagramTheme();
      setupControlsRefresh();
   ensureBookmarkGapStyle();
   syncNoPausePatch();
   await setupCssFeatures();
   runAll();
   renderControls();

   window.setInterval(runAll, 1500);

   chrome.runtime.onMessage.addListener((message: Message, _sender, sendResponse) => {
      if (message.type === "SETTINGS_UPDATED") {
        settings = message.settings;
        applyInstagramTheme(settings.uiTheme);
        syncNoPausePatch();
        void setupCssFeatures();
        runAll();
        renderControls();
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
        applyInstagramTheme(message.theme);
        sendResponse({ ok: true });
        return;
      }
    });

   console.log(`${LOG} ready`);
 }

 void bootstrap();
