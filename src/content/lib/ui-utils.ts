/**
 * UI utilities: toasts, icons, formatting, and styles
 * Handles visual feedback and icon rendering
 */

import * as selectors from "./selectors";

const LOG = "[Instagram Enhancer]";

/**
 * Create/ensure toast container styles are in the document
 */
export function ensureToastStyle(): void {
  if (document.getElementById(selectors.TOAST_STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = selectors.TOAST_STYLE_ID;
  style.textContent = `
    #${selectors.TOAST_ID} {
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
    #${selectors.TOAST_ID}.show {
      display: inline-flex;
    }
    #${selectors.TOAST_ID}.success {
      background: rgba(18, 90, 44, 0.92);
    }
    #${selectors.TOAST_ID}.error {
      background: rgba(123, 35, 35, 0.92);
    }
    #${selectors.TOAST_ID}.busy::before {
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

/**
 * Ensure toast container exists in DOM
 */
export function ensureToast(): HTMLDivElement {
  ensureToastStyle();
  let node = document.getElementById(selectors.TOAST_ID) as HTMLDivElement | null;
  if (node) return node;

  node = document.createElement("div");
  node.id = selectors.TOAST_ID;
  (document.body || document.documentElement).appendChild(node);
  return node;
}

/**
 * Show a toast notification (auto-hide after delay)
 * @param message - Message to display
 * @param kind - Type of toast: "info", "success", or "error"
 * @param ms - Duration to show (default 2200ms)
 */
export function showToast(message: string, kind: "info" | "success" | "error" = "info", ms = 2200): void {
  const node = ensureToast();
  node.textContent = message;
  node.className = `show ${kind === "info" ? "" : kind}`.trim();

  window.setTimeout(() => {
    if (node.textContent !== message) return;
    node.className = "";
  }, ms);
}

/**
 * Show a busy (loading) toast with a spinner
 * Returns a function to update to success/error
 * @example
 * const done = showBusyToast("Downloading...");
 * await download();
 * done("Downloaded!", "success");
 */
export function showBusyToast(message: string): (message: string, kind?: "success" | "error" | "info") => void {
  const node = ensureToast();
  node.textContent = message;
  node.className = "show busy";
  return (nextMessage: string, kind: "success" | "error" | "info" = "info") => {
    showToast(nextMessage, kind);
  };
}

/**
 * Get current theme-aware icon color
 * White for dark backgrounds, black for light backgrounds
 */
export function currentIconColor(): string {
  const bg = window.getComputedStyle(document.body).backgroundColor;
  const match = bg.match(/\d+/g);
  if (!match || match.length < 3) return "#ffffff";

  const r = Number(match[0]);
  const g = Number(match[1]);
  const b = Number(match[2]);
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  return luminance < 150 ? "#ffffff" : "#111111";
}

/**
 * Format seconds into MM:SS format
 * @example fmt(125) -> "2:05"
 */
export function fmt(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0");
  return `${m}:${s}`;
}

/**
 * Generate SVG markup for icons
 * Falls back to inline SVG if extension URL not available
 */
export function iconMarkup(name: "download" | "open" | "play" | "pause" | "fullscreen", size: number): string {
  try {
    if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id) {
      const src = chrome.runtime.getURL(`assets/icons/${name}.svg`);
      return `<span aria-hidden="true" style="display:block;width:${size}px;height:${size}px;background-color:currentColor;-webkit-mask:url('${src}') center/contain no-repeat;mask:url('${src}') center/contain no-repeat;"></span>`;
    }
  } catch (error) {
    console.warn(`${LOG} Failed to load icon ${name}:`, error);
    // fallback to inline SVG below
  }

  // Fallback inline SVGs (match bundled asset geometry)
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

/**
 * Generate volume level icon SVG
 * @param level - "off", "low", "mid", or "high"
 */
export function volumeSvg(level: "off" | "low" | "mid" | "high"): string {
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

/**
 * Ensure bookmark gap style exists
 * Adds margin to custom button after save bookmark button
 */
export function ensureBookmarkGapStyle(): void {
  if (document.getElementById(selectors.BOOKMARK_GAP_STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = selectors.BOOKMARK_GAP_STYLE_ID;
  style.textContent = `
    svg:has(polygon[points="20 21 12 13.44 4 21 4 3 20 3 20 21"]) ~ a.custom-btn {
      margin-left: 12px !important;
    }
  `;
  document.head.appendChild(style);
}
