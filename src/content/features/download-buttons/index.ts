/**
 * Download Buttons Feature Module
 * Manages custom download/open buttons for Instagram media (posts, stories, profiles)
 * Handles button creation, placement, event handling, and media URL extraction
 */

import {
  PROFILE_SELECTOR,
  SAVE_POST_SELECTOR,
  POST_ID_PATTERN
} from "../../lib/selectors";
import {
  isLikelyVideoUrl,
  isStoriesView,
  isPostPage
} from "../../lib/dom-utils";
import {
  iconMarkup,
  showToast,
  showBusyToast
} from "../../lib/ui-utils";

// Track URL to detect when page changes
let preUrl = "";

// Cache instances
let mediaIdCache = new Map<string, string>();
let infoCache = new Map<string, any>();

// ============================================================================
// Helper Functions (used by this module)
// ============================================================================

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

function firstNonBlob(urls: (string | null | undefined)[]): string | null {
  for (const url of urls) {
    if (url && !url.startsWith("blob:")) {
      return url;
    }
  }
  return null;
}

function queryHas(
  root: Document | HTMLElement,
  selector: string,
  has: string
): HTMLElement | null {
  const nodes = Array.from(root.querySelectorAll<HTMLElement>(selector));
  for (const node of nodes) {
    if (node.querySelector(has)) {
      return node;
    }
  }
  return null;
}

// ============================================================================
// DOM Utilities (appending buttons to various contexts)
// ============================================================================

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
  // Find the immediate parent that contains the avatar circle
  // The profileSelector is "header section svg circle", so node is the circle svg
  // We want to add the button right after the avatar container
  const svgElement = node.closest("svg");
  if (svgElement?.parentElement) {
    svgElement.parentElement.append(btn);
  } else {
    node.parentElement?.parentElement?.append(btn);
  }
}

function append2Story(node: HTMLElement, btn: HTMLAnchorElement): void {
  node.parentElement?.parentElement?.parentElement?.append(btn);
}

// ============================================================================
// Button Management (creation, placement, removal)
// ============================================================================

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

function addCustomBtn(
  node: HTMLElement,
  appendNode: (node: HTMLElement, btn: HTMLAnchorElement) => void,
  scope: string,
  settings: any
): void {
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

function removeCustomButtonsAndHosts(): void {
  document.querySelectorAll(".custom-btn").forEach((n) => n.remove());
  document.querySelectorAll(".ig-custom-actions-host").forEach((n) => n.remove());
}

// ============================================================================
// Event Handlers (click and mouse enter for buttons)
// ============================================================================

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

// ============================================================================
// Profile Context (profile picture downloads)
// ============================================================================

function profileOnMouseIn(target: HTMLElement): void {
  const url = profileGetUrl();
  target.setAttribute("href", url);
}

function profileOnClicked(target: HTMLElement): void {
  const url = profileGetUrl();
  if (!url) return;
  if (target.className.includes("download-btn")) {
    // Check settings - will be passed to run()
    const settingsCheckDl = (window as any).__igEnhancerSettings?.showDownloadButtonForImages ?? true;
    if (!settingsCheckDl) return;
    const filename = (document.querySelector("header h2")?.textContent || "profile").trim();
    downloadResource(url, filename);
  } else {
    openResource(url);
  }
}

function profileGetUrl(): string {
  return document.querySelector<HTMLImageElement>("header img")?.src || "";
}

// ============================================================================
// Post Context (feed and individual post downloads)
// ============================================================================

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
    const settingsCheckVideos = (window as any).__igEnhancerSettings?.showDownloadButtonForVideos ?? true;
    const settingsCheckImages = (window as any).__igEnhancerSettings?.showDownloadButtonForImages ?? true;
    if (isVideo && !settingsCheckVideos) return;
    if (!isVideo && !settingsCheckImages) return;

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

// ============================================================================
// Media Detection and URL Extraction (posts and carrousels)
// ============================================================================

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

function findPostId(articleNode: HTMLElement): string | null {
  const aNodes = articleNode.querySelectorAll<HTMLAnchorElement>("a[href]");
  for (let i = 0; i < aNodes.length; i += 1) {
    const link = aNodes[i].getAttribute("href") || "";
    const match = link.match(POST_ID_PATTERN);
    if (match?.[2]) return match[2];
  }
  return null;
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

async function getUrlFromInfoApi(articleNode: HTMLElement, mediaIdx = 0): Promise<string | null> {
  try {
    const mediaIdPattern = /instagram:\/\/media\?id=(\d+)|["' ]media_id["' ]:["' ](\d+)["' ]/;

    const appId = findAppIdFromPage();
    if (!appId) return null;

    let mediaId: string | null = null;
    const postId = findPostId(articleNode);
    if (postId) {
      if (!mediaIdCache.has(postId)) {
        const postUrl = `https://www.instagram.com/p/${postId}/`;
        const resp = await fetch(postUrl, { credentials: "include" });
        const text = await resp.text();
        const idMatch = text.match(mediaIdPattern);
        mediaIdCache.set(postId, idMatch?.[1] || idMatch?.[2] || "");
      }
      mediaId = mediaIdCache.get(postId) || null;
    }
    if (!mediaId) return null;

    if (!infoCache.has(mediaId)) {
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
      infoCache.set(mediaId, await resp.json());
    }

    const infoJson = infoCache.get(mediaId) as any;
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

// ============================================================================
// Story Context (story downloads)
// ============================================================================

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
    const settingsCheckStories = (window as any).__igEnhancerSettings?.showDownloadButtonForStories ?? true;
    if (!settingsCheckStories) return;
    const isVideo = isLikelyVideoUrl(url);
    const settingsCheckVideos = (window as any).__igEnhancerSettings?.showDownloadButtonForVideos ?? true;
    const settingsCheckImages = (window as any).__igEnhancerSettings?.showDownloadButtonForImages ?? true;
    if (isVideo && !settingsCheckVideos) return;
    if (!isVideo && !settingsCheckImages) return;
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

// ============================================================================
// Resource Download/Open (actual download and open operations)
// ============================================================================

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
        .sendMessage({ type: "DOWNLOAD_MEDIA", url, filename } as any)
        .then(() => {
          showToast("Download requested", "success");
        })
        .catch(() => {
          openResource(url);
          showToast("Opened media in new tab", "info");
        });
    });
}

// ============================================================================
// Main Orchestrator (called from main.ts polling loop)
// ============================================================================

export function run(settings: any): void {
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
    const buttonAnchor = Array.from(articleList[i].querySelectorAll<HTMLElement>(SAVE_POST_SELECTOR)).pop();
    if (buttonAnchor && articleList[i].getElementsByClassName("custom-btn").length === 0) {
      const postId = findPostId(articleList[i]) || `feed-${i}`;
      addCustomBtn(buttonAnchor, append2Post, `post-${postId}`, settings);
    }
  }

  if (isPostPage()) {
    const savebtn =
      queryHas(document, 'div[role="button"] > div[role="button"]:not([style])', 'polygon[points="20 21 12 13.44 4 21 4 3 20 3 20 21"]') ||
      queryHas(document, 'div[role="button"] > div[role="button"]:not([style])', 'path[d="M20 22a.999.999 0 0 1-.687-.273L12 14.815l-7.313 6.912A1 1 0 0 1 3 21V3a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1Z"]');
    const postMainRoot = savebtn?.closest("section") || savebtn?.closest("article") || savebtn?.closest("main") || document;
    const hasPostMainButtons = Boolean(postMainRoot?.querySelector('a.custom-btn[data-scope="post-main"]'));
    if (savebtn && !hasPostMainButtons) {
      addCustomBtn(savebtn, append2PostMainActions, "post-main", settings);
    }
  }

  if (document.getElementsByClassName("custom-btn").length === 0 && !curUrl.includes("stor")) {
    const profileIcon = document.querySelector<HTMLElement>(PROFILE_SELECTOR);
    if (profileIcon) addCustomBtn(profileIcon, append2Header, "profile", settings);
  }

  preUrl = curUrl;
}

export function cleanup(): void {
  removeCustomButtonsAndHosts();
}
