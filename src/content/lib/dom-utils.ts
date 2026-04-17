/**
 * DOM utilities and helper functions
 * Centralized DOM querying, visibility checking, and element navigation
 */

import * as selectors from "./selectors";

/**
 * Check if an element is visible in the viewport
 * Checks size, display style, visibility, and opacity
 */
export function isVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width < 100 || rect.height < 100) return false;
  const style = window.getComputedStyle(el);
  return style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
}

/**
 * Get the active (visible and largest) video element on the page
 * Used to determine which video to control
 */
export function activeVideo(): HTMLVideoElement | null {
  const videos = Array.from(document.querySelectorAll<HTMLVideoElement>(selectors.VIDEO_SELECTOR)).filter((v) => isVisible(v));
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

/**
 * Get all visible video elements
 */
export function visibleVideos(): HTMLVideoElement[] {
  return Array.from(document.querySelectorAll<HTMLVideoElement>(selectors.VIDEO_SELECTOR)).filter((v) => isVisible(v));
}

/**
 * Find the parent element where controls should be injected for a video
 * Looks for the player group wrapper or falls back to parent
 */
export function controlsHostForVideo(video: HTMLVideoElement): HTMLElement {
  const byPlayerGroup = video.closest<HTMLElement>('div[role="group"][aria-label]')?.parentElement;
  if (byPlayerGroup) return byPlayerGroup as HTMLElement;
  if (video.parentElement) return video.parentElement;
  return video;
}

/**
 * Check if a slider element is the native Instagram volume slider
 * Resilient to language changes by checking aria-label
 */
export function isNativeVolumeSlider(node: HTMLElement): boolean {
  const label = (node.getAttribute("aria-label") || "").toLowerCase();
  return (
    label.includes("volume") ||
    label.includes("volumen") ||
    label.includes("laut") ||
    label.includes("audio") ||
    label.includes("áudio")
  );
}

/**
 * Check if currently viewing stories
 */
export function isStoriesView(): boolean {
  return window.location.pathname.includes("/stories/");
}

/**
 * Check if currently viewing a post (post, reel, or tv)
 */
export function isPostView(): boolean {
  return selectors.POST_URL_PATTERN.test(window.location.href);
}

/**
 * Check if currently viewing feed (not stories, not post)
 */
export function isFeedView(): boolean {
  return !isStoriesView() && !isPostView();
}

/**
 * Check if on post detail page
 */
export function isPostPage(): boolean {
  return selectors.POST_URL_PATTERN.test(window.location.href);
}

/**
 * Extract username from profile URL path
 * @example "/username/" -> "username"
 */
export function profileUsernameFromPath(): string | null {
  const match = window.location.pathname.match(/\/([a-zA-Z0-9._-]+)\/?$/);
  return match?.[1] || null;
}

/**
 * Find an element using querySelector with proper type safety
 */
export function querySelector<T extends HTMLElement = HTMLElement>(selector: string, parent: Document | HTMLElement = document): T | null {
  return (parent.querySelector(selector) as T | null) || null;
}

/**
 * Find all elements matching a selector
 */
export function querySelectorAll<T extends HTMLElement = HTMLElement>(selector: string, parent: Document | HTMLElement = document): T[] {
  return Array.from(parent.querySelectorAll<T>(selector));
}

/**
 * Query with multiple fallback selectors (OR logic)
 * Useful for resilience against Instagram UI changes
 */
export function querySelectorOr<T extends HTMLElement = HTMLElement>(
  selectors: string[],
  parent: Document | HTMLElement = document
): T | null {
  for (const selector of selectors) {
    const el = (parent.querySelector(selector) as T | null) || null;
    if (el) return el;
  }
  return null;
}

/**
 * Check if URL is likely a video URL
 */
export function isLikelyVideoUrl(url: string): boolean {
  return /\.(mp4|mov|m4v)(\?|$)/i.test(url) || /video/i.test(url);
}

/**
 * Hide native volume slider for a video's controls
 * Used when we inject custom volume UI
 */
export function hideNativeVolumeUiForActiveVideo(): void {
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

/**
 * Restore hidden native volume sliders
 */
export function restoreNativeVolumeUi(): void {
  document.querySelectorAll<HTMLElement>('[data-ig-enhancer-native-volume-hidden="1"]').forEach((slider) => {
    slider.style.removeProperty("display");
    delete slider.dataset.igEnhancerNativeVolumeHidden;
  });
}

/**
 * Move the tagged people button to avoid overlap with custom controls
 */
export function moveNativeTaggedPeopleButtonForActiveVideo(): void {
  const active = activeVideo();
  if (!active) return;

  const host = controlsHostForVideo(active);
  const iconPaths = host.querySelectorAll<SVGPathElement>(selectors.TAGS_SVG_PATH_SELECTOR);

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

/**
 * Restore tagged people button to original position
 */
export function restoreNativeTaggedPeopleButtonPosition(): void {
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

/**
 * Check if element has focus or is hovered
 * Useful for detecting user interaction
 */
export function hasUserFocus(element: HTMLElement): boolean {
  return element.contains(document.activeElement) || element.matches(":hover");
}
