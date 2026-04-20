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
  isPostPage,
  activeVideo
} from "../../lib/dom-utils";
import {
  iconMarkup,
  showToast,
  showBusyToast
} from "../../lib/ui-utils";

// Track URL to detect when page changes
let preUrl = "";
const CUSTOM_BUTTONS_STYLE_ID = "ig-enhancer-custom-buttons-style";
const REEL_DBG_PREFIX = "[IGE-REEL-DBG]";
const REEL_OVERLAY_SHIFT_MARKER = "data-ig-enhancer-reel-overlay-shifted";
const REEL_OVERLAY_ORIGINAL_TRANSFORM = "data-ig-enhancer-reel-overlay-original-transform";
const REEL_MARGIN_FIX_MARKER = "data-ig-enhancer-reel-margin-fixed";
const REEL_MARGIN_FIX_ORIGINAL = "data-ig-enhancer-reel-margin-original";

// Cache instances
let mediaIdCache = new Map<string, string>();
let infoCache = new Map<string, any>();

function reelDbg(event: string, details?: Record<string, unknown>): void {
  try {
    if (details) {
      console.log(`${REEL_DBG_PREFIX} ${event}`, details);
      return;
    }
    console.log(`${REEL_DBG_PREFIX} ${event}`);
  } catch {
    // no-op
  }
}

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

function svgHasPathStart(svg: SVGElement, pathStart: string): boolean {
  const path = svg.querySelector("path");
  const d = path?.getAttribute("d") || "";
  return d.startsWith(pathStart);
}

function isSaveIconSvg(svg: SVGElement): boolean {
  const polygon = svg.querySelector("polygon");
  if (polygon?.getAttribute("points") === "20 21 12 13.44 4 21 4 3 20 3 20 21") {
    return true;
  }
  return svgHasPathStart(svg, "M20 22a.999.999");
}

function isShareIconSvg(svg: SVGElement): boolean {
  return svgHasPathStart(svg, "M13.973 20.046 21.77 6.928");
}

function isMoreIconSvg(svg: SVGElement): boolean {
  const circles = Array.from(svg.querySelectorAll("circle"));
  return circles.length === 3 && circles.every((c) => c.getAttribute("r") === "1.5");
}

function isReelProfileLink(href: string): boolean {
  if (!href.startsWith("/")) return false;
  if (href.includes("/reels/audio/")) return false;
  return /^\/[A-Za-z0-9._-]+\/(reels\/)?$/i.test(href) || /^\/[A-Za-z0-9._-]+\/reels\/?$/i.test(href);
}

function findOptionsButtonInHeader(header: HTMLElement): HTMLElement | null {
  // Language-agnostic detection by icon geometry (three-dot options icon)
  const svgs = Array.from(header.querySelectorAll<SVGElement>("svg"));
  for (const svg of svgs) {
    const circles = svg.querySelectorAll("circle");
    if (circles.length !== 3) continue;
    const btn = svg.closest<HTMLElement>('div[role="button"], button');
    if (btn) return btn;
  }

  return null;
}

function findPostMainSaveButton(): HTMLElement | null {
  const saveByLegacyQuery =
    queryHas(document, 'div[role="button"] > div[role="button"]:not([style])', 'polygon[points="20 21 12 13.44 4 21 4 3 20 3 20 21"]') ||
    queryHas(document, 'div[role="button"] > div[role="button"]:not([style])', 'path[d="M20 22a.999.999 0 0 1-.687-.273L12 14.815l-7.313 6.912A1 1 0 0 1 3 21V3a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1Z"]');

  if (saveByLegacyQuery) return saveByLegacyQuery;

  // Language-agnostic detection by save icon geometry
  const allSvgs = Array.from(document.querySelectorAll<SVGElement>("section svg"));
  for (const svg of allSvgs) {
    if (!isSaveIconSvg(svg)) continue;
    const node = svg.closest<HTMLElement>('div[role="button"], button');
    if (node) return node;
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
    const host = ensureActionsHost(leftActions, "post");
    host.append(btn);
    return;
  }
  const host = ensureActionsHost(node, "post");
  host.append(btn);
}

function append2IndependentPost(node: HTMLElement, btn: HTMLAnchorElement): void {
  const parent = node.parentElement?.parentElement;
  if (!parent) return;
  const host = ensureActionsHost(parent, "post");
  host.append(btn);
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
  const header = node.closest("header") || document.querySelector("header");
  if (!header) return;

  const optionsButton = findOptionsButtonInHeader(header as HTMLElement);
  const constrainedWrap = optionsButton?.closest<HTMLElement>('div[style*="--x-width"]') || null;
  const anchor = constrainedWrap?.parentElement || optionsButton?.parentElement || header.querySelector("section") || header;
  if (!(anchor instanceof HTMLElement)) return;

  const host = ensureActionsHost(anchor, "profile");
  host.append(btn);
}

function append2Story(node: HTMLElement, btn: HTMLAnchorElement): void {
  const parent = node.parentElement?.parentElement?.parentElement;
  if (!parent) return;
  const host = ensureActionsHost(parent, "story");
  host.append(btn);
}

function append2StoryHeader(node: HTMLElement, btn: HTMLAnchorElement): void {
  const optionsButton = findOptionsButtonInHeader(node);
  const anchor = optionsButton?.parentElement || node;
  if (!(anchor instanceof HTMLElement)) return;
  const host = ensureActionsHost(anchor, "story");
  host.append(btn);
}

function append2StoryToolbar(node: HTMLElement, btn: HTMLAnchorElement): void {
  const host = ensureActionsHost(node, "story");
  host.append(btn);
}

function append2StoryFloating(node: HTMLElement, btn: HTMLAnchorElement): void {
  let host = node.querySelector<HTMLElement>('.ig-custom-actions-host[data-host-scope="ig-enhancer-story-floating"]');
  if (!host) {
    host = document.createElement("span");
    host.className = "ig-custom-actions-host ig-story-floating-host";
    host.dataset.hostScope = "ig-enhancer-story-floating";
    node.appendChild(host);
  }
  host.append(btn);
}

function append2ReelFloating(node: HTMLElement, btn: HTMLAnchorElement): void {
  let host = node.querySelector<HTMLElement>('.ig-custom-actions-host[data-host-scope="ig-enhancer-reel-floating"]');
  if (!host) {
    host = document.createElement("span");
    host.className = "ig-custom-actions-host ig-reel-floating-host";
    host.dataset.hostScope = "ig-enhancer-reel-floating";
    if (window.getComputedStyle(node).position === "static") {
      node.style.position = "relative";
    }
    node.appendChild(host);
  }
  host.append(btn);
}

function findCurrentReelScope(root: ParentNode = document): HTMLElement | null {
  const video = (root as Document | HTMLElement).querySelector<HTMLVideoElement>("video[playsinline]");
  if (!video) return null;

  let el: HTMLElement | null = video.parentElement;
  let depth = 0;

  while (el && el !== document.body && depth < 14) {
    const buttons = Array.from(el.querySelectorAll<HTMLElement>('div[role="button"], button'));

    const hasShare = buttons.some((btn) => {
      const svg = btn.querySelector<SVGElement>("svg");
      return Boolean(svg && isShareIconSvg(svg));
    });
    const hasSave = buttons.some((btn) => {
      const svg = btn.querySelector<SVGElement>("svg");
      return Boolean(svg && isSaveIconSvg(svg));
    });
    const hasMore = buttons.some((btn) => {
      const svg = btn.querySelector<SVGElement>("svg");
      return Boolean(svg && isMoreIconSvg(svg));
    });

    if (hasShare && hasSave && hasMore) {
      return el;
    }

    el = el.parentElement;
    depth += 1;
  }

  return null;
}

function findReelActionButtons(scope: ParentNode): {
  shareButton: HTMLElement | null;
  saveButton: HTMLElement | null;
  moreButton: HTMLElement | null;
} {
  const buttons = Array.from(scope.querySelectorAll<HTMLElement>('div[role="button"], button'));

  const shareButton = buttons.find((btn) => {
    const svg = btn.querySelector<SVGElement>("svg");
    return Boolean(svg && isShareIconSvg(svg));
  }) || null;

  const saveButton = buttons.find((btn) => {
    const svg = btn.querySelector<SVGElement>("svg");
    return Boolean(svg && isSaveIconSvg(svg));
  }) || null;

  const moreButton = buttons.find((btn) => {
    const svg = btn.querySelector<SVGElement>("svg");
    return Boolean(svg && isMoreIconSvg(svg));
  }) || null;

  return { shareButton, saveButton, moreButton };
}

function findPrimaryReelActionScope(root: ParentNode = document): HTMLElement | null {
  const allButtons = Array.from((root as Document | HTMLElement).querySelectorAll<HTMLElement>('div[role="button"], button'));
  let best: HTMLElement | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const btn of allButtons) {
    const svg = btn.querySelector<SVGElement>("svg");
    if (!svg || !isShareIconSvg(svg)) continue;

    let el: HTMLElement | null = btn;
    let depth = 0;
    while (el && el !== document.body && depth < 14) {
      const { shareButton, saveButton, moreButton } = findReelActionButtons(el);
      if (shareButton && saveButton && moreButton) {
        const rect = el.getBoundingClientRect();
        const rightBias = rect.left > window.innerWidth * 0.5 ? 4000 : 0;
        const sizePenalty = Math.abs(rect.width - 170) * 0.6;
        const score = rightBias + rect.height - sizePenalty;
        if (score > bestScore) {
          best = el;
          bestScore = score;
        }
      }
      el = el.parentElement;
      depth += 1;
    }
  }

  return best;
}

function findReelButtonSlot(button: HTMLElement, scope: HTMLElement): HTMLElement | null {
  let el: HTMLElement | null = button;
  let depth = 0;
  while (el && el !== scope && depth < 8) {
    const parentEl: HTMLElement | null = el.parentElement;
    if (!parentEl) return null;
    const siblingActionSlots = Array.from(parentEl.children).filter((child) => {
      if (!(child instanceof HTMLElement)) return false;
      return Boolean(child.querySelector('div[role="button"], button'));
    });
    if (siblingActionSlots.length >= 4) {
      return el;
    }
    el = parentEl;
    depth += 1;
  }
  return button.parentElement;
}

function append2ReelActionsRail(node: HTMLElement, btn: HTMLAnchorElement): void {
  const { shareButton, saveButton } = findReelActionButtons(node);
  if (!shareButton) {
    append2ReelFloating(node, btn);
    return;
  }

  const shareSlot = findReelButtonSlot(shareButton, node);
  const saveSlot = saveButton ? findReelButtonSlot(saveButton, node) : null;
  if (!shareSlot || !shareSlot.parentElement) {
    append2ReelFloating(node, btn);
    return;
  }

  let host = node.querySelector<HTMLElement>('.ig-custom-actions-host[data-host-scope="ig-enhancer-reel-rail"]');
  if (!host) {
    host = document.createElement("span");
    host.className = "ig-custom-actions-host ig-reel-rail-host";
    host.dataset.hostScope = "ig-enhancer-reel-rail";

    if (saveSlot && saveSlot.parentElement === shareSlot.parentElement) {
      shareSlot.parentElement.insertBefore(host, saveSlot);
    } else {
      shareSlot.insertAdjacentElement("afterend", host);
    }
  }

  applyReelRailLayout(host);
  host.append(btn);
  normalizeReelRailButtons(node);
}

function applyReelRailLayout(host: HTMLElement): void {
  host.classList.add("ig-reel-rail-host");
  host.style.setProperty("display", "flex", "important");
  host.style.setProperty("flex-direction", "column", "important");
  host.style.setProperty("align-items", "center", "important");
  host.style.setProperty("justify-content", "center", "important");
  host.style.setProperty("gap", "0", "important");
}

function normalizeReelRailButtons(root: ParentNode = document): void {
  const hostSet = new Set<HTMLElement>();
  const byDataScope = Array.from((root as Document | HTMLElement).querySelectorAll<HTMLElement>('.ig-custom-actions-host[data-host-scope="ig-enhancer-reel-rail"]'));
  const byClass = Array.from((root as Document | HTMLElement).querySelectorAll<HTMLElement>(".ig-reel-rail-host"));
  byDataScope.forEach((h) => hostSet.add(h));
  byClass.forEach((h) => hostSet.add(h));

  const hosts = Array.from(hostSet);
  for (const host of hosts) {
    applyReelRailLayout(host);
    const buttons = Array.from(host.querySelectorAll<HTMLAnchorElement>("a.custom-btn.ig-custom-action-btn"));
    for (let i = 0; i < buttons.length; i += 1) {
      buttons[i].style.setProperty("padding", "0", "important");
      buttons[i].style.setProperty("margin-bottom", "28px", "important");
    }
  }

  const allReelButtons = Array.from((root as Document | HTMLElement).querySelectorAll<HTMLAnchorElement>('a.custom-btn[data-scope="reel"]'));
  for (const btn of allReelButtons) {
    btn.style.setProperty("padding", "0", "important");
    btn.style.setProperty("margin-bottom", "28px", "important");
  }
}

function getActiveReelRoot(): HTMLElement | null {
  const active = activeVideo();
  if (!active) return null;

  const article = active.closest<HTMLElement>("article");
  if (article) return article;

  const section = active.closest<HTMLElement>("section");
  if (section) return section;

  if (active.parentElement instanceof HTMLElement) {
    return active.parentElement;
  }

  return document.querySelector<HTMLElement>("main");
}

function getKnownReelActionRail(): HTMLElement | null {
  const rails = Array.from(document.querySelectorAll<HTMLElement>("main > div.html-div.xdj266r.x14z9mp.xexx8yu.xyri2b.x18d9i69.x1c1uobl"));
  for (const rail of rails) {
    const hasShare = Boolean(rail.querySelector('svg path[d^="M13.973 20.046 21.77 6.928"]'));
    const hasSave = Boolean(rail.querySelector('svg polygon[points="20 21 12 13.44 4 21 4 3 20 3 20 21"]'));
    const hasMore = Boolean(rail.querySelector("svg circle[r='1.5'] + circle[r='1.5']"));
    if (hasShare && hasSave && hasMore) {
      return rail;
    }
  }
  return null;
}

function shouldShiftReelOverlayNode(node: HTMLElement): boolean {
  if (!(node instanceof HTMLElement)) return false;
  if (node.closest("#ig-enhancer-controls") || node.id === "ig-enhancer-controls") return false;
  if (node.matches("button, a, svg, path, video")) return false;

  const rect = node.getBoundingClientRect();
  if (rect.width < 140 || rect.height < 30) return false;
  if (rect.width > window.innerWidth * 0.95 || rect.height > window.innerHeight * 0.45) return false;

  const isBottomHalf = rect.top > window.innerHeight * 0.36;
  if (!isBottomHalf) return false;

  const hasAvatar = Boolean(node.querySelector("img"));
  const hasTime = Boolean(node.querySelector("time"));
  const textLen = (node.textContent || "").replace(/\s+/g, " ").trim().length;

  return (hasAvatar && textLen > 8) || (hasTime && textLen > 14);
}

function shiftReelOverlaysUp(activeRoot: HTMLElement | null): void {
  if (!activeRoot) return;

  const nodes = Array.from(activeRoot.querySelectorAll<HTMLElement>("div, section, header"));
  let shiftedCount = 0;

  for (const node of nodes) {
    if (!shouldShiftReelOverlayNode(node)) continue;
    if (node.dataset.igEnhancerReelOverlayShifted === "1") continue;

    node.dataset.igEnhancerReelOverlayShifted = "1";
    node.dataset.igEnhancerReelOverlayOriginalTransform = node.style.transform || "__none__";
    const base = node.style.transform && node.style.transform !== "none"
      ? `${node.style.transform} `
      : "";
    node.style.transform = `${base}translateY(-56px)`;
    shiftedCount += 1;

    if (shiftedCount >= 2) {
      break;
    }
  }
}

function shouldFixReelMetadataMargin(node: HTMLElement): boolean {
  const inlineStyle = node.getAttribute("style") || "";
  if (!/margin-top\s*:\s*auto/i.test(inlineStyle)) return false;

  if (node.closest('#ig-enhancer-controls')) return false;

  const hasProfileAnchor = Boolean(Array.from(node.querySelectorAll<HTMLAnchorElement>("a[href]")).some((a) => isReelProfileLink(a.getAttribute("href") || "")));
  const hasAvatar = Boolean(node.querySelector('img[alt*="perfil"], img[alt*="profile"], img'));
  return hasProfileAnchor || hasAvatar;
}

function forceLiftReelIdentityBlock(): void {
  const profileLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>("main a[href]")).filter((a) => {
    const href = a.getAttribute("href") || "";
    if (!isReelProfileLink(href)) return false;
    const r = a.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });

  for (const link of profileLinks) {
    let el: HTMLElement | null = link.parentElement;
    let depth = 0;
    while (el && el !== document.body && depth < 10) {
      if (el.closest("#ig-enhancer-controls")) {
        el = el.parentElement;
        depth += 1;
        continue;
      }
      const rect = el.getBoundingClientRect();
      const inline = el.getAttribute("style") || "";
      const shouldLift = /margin-top\s*:\s*auto/i.test(inline) || rect.top > window.innerHeight * 0.45;
      if (shouldLift && el.dataset.igEnhancerReelMarginFixed !== "1") {
        el.dataset.igEnhancerReelMarginFixed = "1";
        el.dataset.igEnhancerReelMarginOriginal = el.style.marginTop || "__none__";
        el.style.setProperty("margin-top", "0px", "important");
      }
      el = el.parentElement;
      depth += 1;
    }
  }
}

function forceLiftSpecificReelBlocks(): void {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>("main div"));
  for (const node of candidates) {
    if (node.closest("#ig-enhancer-controls")) continue;
    const hasProfile = Boolean(node.querySelector('a[href$="/reels/"], a[href^="/"]'));
    const hasFollow = (node.textContent || "").toLowerCase().includes("seguir") || (node.textContent || "").toLowerCase().includes("follow");
    const hasAvatar = Boolean(node.querySelector("img"));
    if (!(hasProfile && hasAvatar) && !(hasProfile && hasFollow)) continue;

    let el: HTMLElement | null = node;
    let depth = 0;
    while (el && el !== document.body && depth < 6) {
      if (el.dataset.igEnhancerReelMarginFixed !== "1") {
        el.dataset.igEnhancerReelMarginFixed = "1";
        el.dataset.igEnhancerReelMarginOriginal = el.style.marginTop || "__none__";
        el.style.setProperty("margin-top", "0px", "important");
      }
      el = el.parentElement;
      depth += 1;
    }
  }

  const hardMarginAuto = Array.from(document.querySelectorAll<HTMLElement>('main div[style*="margin-top: auto"]'));
  for (const node of hardMarginAuto) {
    if (node.closest("#ig-enhancer-controls")) continue;
    if (node.dataset.igEnhancerReelMarginFixed === "1") continue;
    node.dataset.igEnhancerReelMarginFixed = "1";
    node.dataset.igEnhancerReelMarginOriginal = node.style.marginTop || "__none__";
    node.style.setProperty("margin-top", "0px", "important");
  }
}

function injectHardcodedReelRailButtons(settings: any): void {
  const rails = Array.from(document.querySelectorAll<HTMLElement>(
    'main div.html-div.xdj266r.x14z9mp.xexx8yu.xyri2b.x18d9i69.x1c1uobl'
  ));

  for (const rail of rails) {
    const hasShare = Boolean(rail.querySelector('svg path[d^="M13.973 20.046 21.77 6.928"]'));
    const hasSave = Boolean(rail.querySelector('svg polygon[points="20 21 12 13.44 4 21 4 3 20 3 20 21"]'));
    const hasMore = Boolean(rail.querySelector('svg circle[cx="12"][cy="12"][r="1.5"]'));
    if (!(hasShare && hasSave && hasMore)) continue;

    const hasExisting = Boolean(rail.querySelector('a.custom-btn[data-scope="reel"]'));
    if (hasExisting) continue;

    addCustomBtn(rail, append2ReelActionsRail, "reel", settings);
  }
}

function forceInjectReelRailButtons(settings: any): void {
  const shareButtons = Array.from(document.querySelectorAll<HTMLElement>('main div[role="button"], main button')).filter((btn) => {
    const svg = btn.querySelector<SVGElement>("svg");
    return Boolean(svg && isShareIconSvg(svg));
  });

  for (const shareButton of shareButtons) {
    let scope: HTMLElement | null = shareButton;
    let depth = 0;
    while (scope && scope !== document.body && depth < 10) {
      const { shareButton: hasShare, saveButton, moreButton } = findReelActionButtons(scope);
      if (hasShare && saveButton && moreButton) {
        if (!scope.querySelector('a.custom-btn[data-scope="reel"]')) {
          addCustomBtn(scope, append2ReelActionsRail, "reel", settings);
        }
        break;
      }
      scope = scope.parentElement;
      depth += 1;
    }
  }
}

function injectReelRailButtonsDirect(settings: any): void {
  const shareButtons = Array.from(document.querySelectorAll<HTMLElement>('main div[role="button"], main button')).filter((btn) => {
    const svg = btn.querySelector<SVGElement>("svg");
    return Boolean(svg && isShareIconSvg(svg));
  });

  let injectedHosts = 0;

  for (const shareButton of shareButtons) {
    let scope: HTMLElement | null = shareButton;
    let depth = 0;

    while (scope && scope !== document.body && depth < 12) {
      const { shareButton: foundShare, saveButton, moreButton } = findReelActionButtons(scope);
      if (!(foundShare && saveButton && moreButton)) {
        scope = scope.parentElement;
        depth += 1;
        continue;
      }

      const shareSlot = findReelButtonSlot(foundShare, scope);
      const saveSlot = findReelButtonSlot(saveButton, scope);
      const parent = shareSlot?.parentElement;
      if (!(shareSlot && saveSlot && parent)) {
        break;
      }

      let host = parent.querySelector<HTMLElement>(':scope > .ig-custom-actions-host[data-host-scope="ig-enhancer-reel-rail"]');
      if (!host) {
        host = document.createElement("span");
        host.className = "ig-custom-actions-host ig-reel-rail-host";
        host.dataset.hostScope = "ig-enhancer-reel-rail";
        parent.insertBefore(host, saveSlot);
        injectedHosts += 1;
      }

      applyReelRailLayout(host);

      const hasButtons = host.querySelectorAll('a.custom-btn[data-scope="reel"]').length > 0;
      if (!hasButtons) {
        addCustomBtn(host, (container, button) => container.append(button), "reel", settings);
      }

      normalizeReelRailButtons(scope);

      break;
    }
  }

  reelDbg("direct-inject-finished", {
    injectedHosts,
    reelButtons: document.querySelectorAll('a.custom-btn[data-scope="reel"]').length,
  });
}

function fixReelMetadataMargin(activeRoot: HTMLElement | null): void {
  if (!activeRoot) return;

  const nodes = Array.from(activeRoot.querySelectorAll<HTMLElement>("div, section"));
  for (const node of nodes) {
    if (!shouldFixReelMetadataMargin(node)) continue;
    if (node.dataset.igEnhancerReelMarginFixed === "1") continue;

    node.dataset.igEnhancerReelMarginFixed = "1";
    node.dataset.igEnhancerReelMarginOriginal = node.style.marginTop || "__none__";
    node.style.setProperty("margin-top", "0px", "important");
  }

  const hardTargets = Array.from(document.querySelectorAll<HTMLElement>('main div[style*="margin-top: auto"]'));
  for (const target of hardTargets) {
    if (target.closest('#ig-enhancer-controls')) continue;
    const txt = (target.textContent || "").toLowerCase();
    const hasProfileAnchor = Boolean(target.querySelector('a[href$="/reels/"], a[href^="/"]'));
    if (!hasProfileAnchor && !txt.includes("seguir") && !txt.includes("follow")) continue;
    if (target.dataset.igEnhancerReelMarginFixed === "1") continue;
    target.dataset.igEnhancerReelMarginFixed = "1";
    target.dataset.igEnhancerReelMarginOriginal = target.style.marginTop || "__none__";
    target.style.setProperty("margin-top", "0px", "important");
  }
}

function restoreFixedReelMargins(activeRoot: HTMLElement | null = null): void {
  const fixedNodes = Array.from(document.querySelectorAll<HTMLElement>(`[${REEL_MARGIN_FIX_MARKER}="1"]`));
  for (const node of fixedNodes) {
    if (activeRoot && activeRoot.contains(node)) continue;

    const original = node.dataset.igEnhancerReelMarginOriginal || "__none__";
    if (original === "__none__") {
      node.style.removeProperty("margin-top");
    } else {
      node.style.marginTop = original;
    }

    delete node.dataset.igEnhancerReelMarginFixed;
    delete node.dataset.igEnhancerReelMarginOriginal;
  }
}

function restoreShiftedReelOverlays(activeRoot: HTMLElement | null = null): void {
  const shifted = Array.from(document.querySelectorAll<HTMLElement>(`[${REEL_OVERLAY_SHIFT_MARKER}="1"]`));
  for (const node of shifted) {
    if (activeRoot && activeRoot.contains(node)) continue;
    const original = node.dataset.igEnhancerReelOverlayOriginalTransform || "__none__";
    if (original === "__none__") {
      node.style.removeProperty("transform");
    } else {
      node.style.transform = original;
    }
    delete node.dataset.igEnhancerReelOverlayShifted;
    delete node.dataset.igEnhancerReelOverlayOriginalTransform;
  }
}

function ensureActionsHost(container: HTMLElement, scope: string): HTMLElement {
  const marker = `ig-enhancer-${scope}`;
  let host = container.querySelector<HTMLElement>(`.ig-custom-actions-host[data-host-scope="${marker}"]`);
  if (host) return host;

  host = document.createElement("span");
  host.className = "ig-custom-actions-host";
  host.dataset.hostScope = marker;
  container.append(host);
  return host;
}

// ============================================================================
// Button Management (creation, placement, removal)
// ============================================================================

function createCustomBtn(iconName: "download" | "open", className: string, scope: string): HTMLAnchorElement {
  const newBtn = document.createElement("a");
  newBtn.innerHTML = iconMarkup(iconName, 16);
  newBtn.className = `custom-btn ${className} ig-custom-action-btn`;
  newBtn.dataset.scope = scope;
  newBtn.target = "_blank";
  newBtn.style.cssText = "cursor:pointer;z-index:999;display:inline-flex;align-items:center;justify-content:center;color:currentColor;";
  newBtn.onclick = onClickHandler;
  newBtn.onmouseenter = onMouseInHandler;
  newBtn.title = className.includes("newtab") ? "Open in new tab" : "Download";
  return newBtn;
}

function ensureCustomButtonsStyle(): void {
  let style = document.getElementById(CUSTOM_BUTTONS_STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = CUSTOM_BUTTONS_STYLE_ID;
    document.head?.appendChild(style);
  }
  style.textContent = `
    .ig-custom-actions-host {
      display: inline-flex;
      align-items: center;
      vertical-align: middle;
    }
    .ig-story-floating-host {
      position: absolute;
      top: 12px;
      right: 44px;
      z-index: 2147483640;
      gap: 6px;
      pointer-events: auto;
    }
    .ig-reel-floating-host {
      position: absolute;
      top: 16px;
      right: 16px;
      z-index: 2147483640;
      gap: 8px;
      pointer-events: auto;
      flex-direction: column;
      display: inline-flex;
    }
    .ig-reel-rail-host {
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      gap: 0 !important;
      flex-direction: column !important;
      pointer-events: auto;
      color: currentColor;
    }
    a.custom-btn.ig-custom-action-btn {
      width: 24px;
      height: 24px;
      padding: 8px;
      margin: 0;
      line-height: 1;
      text-decoration: none;
      transition: transform 120ms ease;
      transform-origin: center;
    }
    a.custom-btn.ig-custom-action-btn:hover {
      transform: scale(1.07);
    }
    a.custom-btn.ig-custom-action-btn > span,
    a.custom-btn.ig-custom-action-btn > svg {
      width: 24px !important;
      height: 24px !important;
    }
    .ig-reel-rail-host a.custom-btn.ig-custom-action-btn {
      padding: 0 !important;
      margin-bottom: 28px !important;
    }
  `;
}

function addCustomBtn(
  node: HTMLElement,
  appendNode: (node: HTMLElement, btn: HTMLAnchorElement) => void,
  scope: string,
  settings: any
): void {
  const allowDownload = scope === "story"
    ? Boolean(settings.showDownloadButtonForStories)
    : scope === "reel"
      ? Boolean(settings.showDownloadButton || settings.showDownloadButtonForVideos || settings.showDownloadButtonForImages)
      : Boolean(settings.showDownloadButton);

  if (scope === "reel") {
    reelDbg("addCustomBtn-enter", {
      allowDownload,
      showOpenButton: Boolean(settings?.showOpenButton),
      showDownloadButton: Boolean(settings?.showDownloadButton),
      showDownloadButtonForVideos: Boolean(settings?.showDownloadButtonForVideos),
      showDownloadButtonForImages: Boolean(settings?.showDownloadButtonForImages),
    });
  }

  if (scope !== "reel" && !allowDownload && !settings.showOpenButton) return;

  if (scope === "reel" || settings.showOpenButton) {
    const newtabBtn = createCustomBtn("open", "newtab-btn", scope);
    appendNode(node, newtabBtn);
  }
  if (scope === "reel" || allowDownload) {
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

  const scope = target.dataset.scope || "";
  if (scope.startsWith("story") || window.location.pathname.includes("/stories/")) {
    void storyOnClicked(target);
    return;
  }
  if (scope === "reel") {
    void reelOnClicked(target);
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
  const scope = target.dataset.scope || "";
  if (scope.startsWith("story") || window.location.pathname.includes("/stories/")) {
    void storyOnMouseIn(target);
    return;
  }
  if (scope === "reel") {
    void reelOnMouseIn(target);
    return;
  }

  const header = document.querySelector("header");
  if (header && header.contains(target)) {
    profileOnMouseIn(target);
    return;
  }
  void postOnMouseIn(target);
}

async function reelGetUrl(): Promise<{ url: string; isVideo: boolean }> {
  const video = activeVideo() || document.querySelector<HTMLVideoElement>("video[playsinline]");
  if (video) {
    const src = video.getAttribute("videoURL") || video.currentSrc || video.src || "";
    if (src) return { url: src, isVideo: true };
  }

  const img = document.querySelector<HTMLImageElement>("main img");
  if (img?.currentSrc || img?.src) {
    return { url: img.currentSrc || img.src, isVideo: false };
  }

  return { url: "", isVideo: true };
}

async function reelOnMouseIn(target: HTMLElement): Promise<void> {
  const { url } = await reelGetUrl();
  if (url) target.setAttribute("href", url);
}

async function reelOnClicked(target: HTMLElement): Promise<void> {
  const { url, isVideo } = await reelGetUrl();
  if (!url) return;

  if (target.className.includes("download-btn")) {
    const settingsCheckVideos = (window as any).__igEnhancerSettings?.showDownloadButtonForVideos ?? true;
    const settingsCheckImages = (window as any).__igEnhancerSettings?.showDownloadButtonForImages ?? true;
    if (isVideo && !settingsCheckVideos) return;
    if (!isVideo && !settingsCheckImages) return;
    const ext = isVideo ? "mp4" : "jpg";
    downloadResource(url, `reel-${Date.now()}.${ext}`);
    return;
  }

  if (url.startsWith("blob:")) {
    openResource(window.location.href);
    return;
  }
  openResource(url);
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
    return null;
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
  if (isPostPage()) {
    const idxParam = new URL(window.location.href).searchParams.get("img_index");
    const parsed = Number(idxParam || "1");
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed - 1;
    }
  }

  const lis = Array.from(articleNode.querySelectorAll<HTMLElement>("ul li"));
  if (lis.length > 1) {
    let idx = 0;
    let bestArea = -1;
    lis.forEach((li, i) => {
      const r = li.getBoundingClientRect();
      const visibleW = Math.max(0, Math.min(r.right, window.innerWidth) - Math.max(r.left, 0));
      const visibleH = Math.max(0, Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0));
      const area = visibleW * visibleH;
      if (area > bestArea) {
        bestArea = area;
        idx = i;
      }
    });
    return idx;
  }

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
  const slides = Array.from(articleNode.querySelectorAll<HTMLElement>("ul li"));
  const activeSlide = slides.find((li, i) => i === mediaIndex) || null;
  const hasCarousel = slides.length > 1;

  const videoElem = (activeSlide?.querySelector("video") || (!hasCarousel ? articleNode.querySelector("video") : null)) as HTMLVideoElement | null;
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
  if (sectionNode) return sectionNode;

  const storyVideos = Array.from(document.querySelectorAll<HTMLVideoElement>("video[playsinline], main video"));
  let bestSection: HTMLElement | null = null;
  let bestArea = 0;

  for (const video of storyVideos) {
    const rect = video.getBoundingClientRect();
    const visibleW = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
    const visibleH = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
    const area = visibleW * visibleH;
    if (area <= bestArea) continue;
    const candidate = video.closest<HTMLElement>("section");
    if (!candidate) continue;
    bestArea = area;
    bestSection = candidate;
  }

  if (bestSection) return bestSection;

  const fallbackImageSection = document.querySelector<HTMLElement>("section:has(img[decoding='sync'])");
  if (fallbackImageSection) return fallbackImageSection;

  return document.querySelector<HTMLElement>("main section");
}

function findStoryHeaderAnchor(): HTMLElement | null {
  const optionButtons = Array.from(document.querySelectorAll<HTMLElement>('div[role="button"], button')).filter((btn) => {
    const svg = btn.querySelector<SVGElement>("svg");
    if (!svg) return false;
    return svg.querySelectorAll("circle").length === 3;
  });

  for (const btn of optionButtons) {
    let el: HTMLElement | null = btn;
    let depth = 0;

    while (el && depth < 10) {
      const hasAvatar = Boolean(el.querySelector("img"));
      const hasTime = Boolean(el.querySelector("time"));
      if (hasAvatar && hasTime) return el;
      el = el.parentElement;
      depth += 1;
    }
  }

  const headers = Array.from(document.querySelectorAll<HTMLElement>("header"));
  for (const header of headers) {
    if (findOptionsButtonInHeader(header)) return header;
  }

  return null;
}

function getActiveStoryRoot(): HTMLElement | null {
  const videos = Array.from(document.querySelectorAll<HTMLVideoElement>("video[playsinline], main video"));
  let bestVideo: HTMLVideoElement | null = null;
  let bestArea = 0;

  for (const video of videos) {
    const rect = video.getBoundingClientRect();
    const visibleW = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
    const visibleH = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
    const area = visibleW * visibleH;
    if (area <= bestArea) continue;
    bestArea = area;
    bestVideo = video;
  }

  if (!bestVideo) return null;

  const byAbsoluteTrack = bestVideo.closest<HTMLElement>('div[style*="position: absolute"][style*="transform: translateX"]');
  if (byAbsoluteTrack) return byAbsoluteTrack;

  let el: HTMLElement | null = bestVideo.parentElement;
  let depth = 0;
  while (el && depth < 14) {
    if (el.querySelector("time") && findOptionsButtonInHeader(el)) {
      return el;
    }
    el = el.parentElement;
    depth += 1;
  }

  return bestVideo.closest<HTMLElement>("main") || null;
}

function getActiveStorySlideContainer(): HTMLElement | null {
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>('div[style*="position: absolute"][style*="translateX("]')
  );

  let best: HTMLElement | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;
  const viewportCenterX = window.innerWidth / 2;
  const viewportCenterY = window.innerHeight / 2;

  for (const node of candidates) {
    const rect = node.getBoundingClientRect();
    if (rect.width < 320 || rect.height < 500) continue;

    const visibleW = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
    const visibleH = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
    const visibleArea = visibleW * visibleH;
    const centerX = rect.left + rect.width / 2;
    const centerDistance = Math.abs(centerX - viewportCenterX);
    const hasMediaOrPlayer = Boolean(node.querySelector("video, img, [aria-label='Video player']"));
    const containsViewportCenter =
      viewportCenterX >= rect.left &&
      viewportCenterX <= rect.right &&
      viewportCenterY >= rect.top &&
      viewportCenterY <= rect.bottom;

    const score =
      (containsViewportCenter ? 2_000_000_000 : 0) +
      visibleArea -
      centerDistance * 150 +
      (hasMediaOrPlayer ? 50000 : 0);

    if (score <= bestScore) continue;
    best = node;
    bestScore = score;
  }

  return best;
}

function isLikelySponsoredStoryRoot(root: HTMLElement): boolean {
  if (!root) return false;

  if (
    root.querySelector(
      [
        'a[href*="/ads/ig_redirect"]',
        'a[href*="facebook.com/ads/ig_redirect"]',
        'a[href*="ad_id="]',
      ].join(",")
    )
  ) {
    return true;
  }

  const hasExternalCta = Array.from(root.querySelectorAll<HTMLAnchorElement>("a[href]")).some((link) => {
    const href = link.getAttribute("href") || "";
    if (!href || href.startsWith("/")) return false;

    const lowerHref = href.toLowerCase();
    if (
      lowerHref.includes("instagram.com") ||
      lowerHref.includes("facebook.com") ||
      lowerHref.includes("threads.net")
    ) {
      return false;
    }

    const role = (link.getAttribute("role") || "").toLowerCase();
    const target = (link.getAttribute("target") || "").toLowerCase();
    const rel = (link.getAttribute("rel") || "").toLowerCase();

    return role === "button" || target === "_blank" || rel.includes("nofollow") || rel.includes("noopener");
  });

  const hasStoryLink = Boolean(root.querySelector('a[href*="/stories/"]'));
  const hasTime = Boolean(root.querySelector("time"));
  const hasBadgeLikeMeta = Boolean(root.querySelector("span div div span"));

  if (hasExternalCta && !hasTime) {
    return true;
  }

  return hasStoryLink && !hasTime && hasBadgeLikeMeta;
}

function removeStoryHostsInside(root: ParentNode): void {
  if (!root) return;
  const hosts = (root as Document | HTMLElement).querySelectorAll<HTMLElement>(
    '.ig-custom-actions-host[data-host-scope="ig-enhancer-story"], .ig-custom-actions-host[data-host-scope="ig-enhancer-story-floating"]'
  );
  hosts.forEach((host) => host.remove());
}

function cleanupInactiveStoryHosts(activeStoryRoot: HTMLElement | null): void {
  const hosts = Array.from(
    document.querySelectorAll<HTMLElement>(
      '.ig-custom-actions-host[data-host-scope="ig-enhancer-story"], .ig-custom-actions-host[data-host-scope="ig-enhancer-story-floating"]'
    )
  );

  for (const host of hosts) {
    const insideControls = Boolean(host.closest("#ig-enhancer-controls"));
    const insideActiveRoot = Boolean(activeStoryRoot && activeStoryRoot.contains(host));
    if (!insideControls && !insideActiveRoot) {
      host.remove();
    }
  }
}

function findStoryHeaderAnchorInRoot(root: HTMLElement): HTMLElement | null {
  const optionsButton = findOptionsButtonInHeader(root);
  if (optionsButton?.parentElement) {
    return optionsButton.parentElement as HTMLElement;
  }

  const time = root.querySelector("time");
  if (time) {
    return (time.closest("div") as HTMLElement | null) || root;
  }

  return null;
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
  syncDebugToWindow();
  ensureCustomButtonsStyle();

  const path = window.location.pathname;
  const href = window.location.href;
  const isReelPath = path.startsWith("/reel/") || path.startsWith("/reels/");
  reelDbg("run-start", {
    href,
    enabled: Boolean(settings?.enabled),
    isReelPath,
  });

  if (!settings.enabled) {
    reelDbg("run-disabled-cleanup");
    restoreShiftedReelOverlays();
    restoreFixedReelMargins();
    removeCustomButtonsAndHosts();
    return;
  }

  const curUrl = window.location.href;

  // Important: cleanup stale hosts before any new injection.
  // If this runs after reel injection, first-load buttons get removed immediately.
  if (preUrl !== curUrl) {
    reelDbg("url-changed-cleanup", { preUrl, curUrl });
    removeCustomButtonsAndHosts();
  }

  if (isStoriesView()) {
    const activeStorySlide = getActiveStorySlideContainer();
    const activeStoryRoot = activeStorySlide || getActiveStoryRoot();
    cleanupInactiveStoryHosts(activeStoryRoot);

    if (activeStoryRoot && isLikelySponsoredStoryRoot(activeStoryRoot)) {
      removeStoryHostsInside(activeStoryRoot);
      const controlsRight = document.querySelector<HTMLElement>("#ig-enhancer-controls .ig-right");
      if (controlsRight) {
        removeStoryHostsInside(controlsRight);
      }
      preUrl = curUrl;
      return;
    }

    let storyHeaderAnchor: HTMLElement | null = null;
    if (activeStoryRoot) {
      storyHeaderAnchor =
        findStoryHeaderAnchorInRoot(activeStoryRoot) ||
        ((findOptionsButtonInHeader(activeStoryRoot)?.parentElement as HTMLElement | null) || null);
    }

    if (storyHeaderAnchor && activeStoryRoot && !activeStoryRoot.contains(storyHeaderAnchor)) {
      storyHeaderAnchor = null;
    }

    const headerHasButtons = Boolean(storyHeaderAnchor?.querySelector('a.custom-btn[data-scope="story"]'));
    if (storyHeaderAnchor && !headerHasButtons) {
      addCustomBtn(storyHeaderAnchor, append2StoryHeader, "story", settings);
    }

    // Fallback: when story header structure changes, place in our custom controls bar.
    const controlsRight = document.querySelector<HTMLElement>("#ig-enhancer-controls .ig-right");
    const controlsHasButtons = Boolean(controlsRight?.querySelector('a.custom-btn[data-scope="story"]'));
    if (controlsRight && !controlsHasButtons) {
      addCustomBtn(controlsRight, append2StoryToolbar, "story", settings);
    }

    const hasAnyStoryButtons =
      headerHasButtons ||
      controlsHasButtons ||
      Boolean(activeStoryRoot?.querySelector('a.custom-btn[data-scope="story"]'));
    if (activeStoryRoot && !hasAnyStoryButtons) {
      addCustomBtn(activeStoryRoot, append2StoryFloating, "story", settings);
    }

    preUrl = curUrl;
    return;
  }

  const isReelView = window.location.pathname.startsWith("/reel/") || window.location.pathname.startsWith("/reels/");
  if (isReelView) {
    reelDbg("reel-branch-enter");
    injectHardcodedReelRailButtons(settings);
    forceInjectReelRailButtons(settings);
    injectReelRailButtonsDirect(settings);

    const reelRailRoot = findPrimaryReelActionScope(document) || getKnownReelActionRail();
    const reelRoot = reelRailRoot || findCurrentReelScope(document) || getActiveReelRoot() || document.querySelector<HTMLElement>("main") || document.body;
    reelDbg("reel-scope-detected", {
      hasRailRoot: Boolean(reelRailRoot),
      hasReelRoot: Boolean(reelRoot),
    });

    const hasReelButtons = Boolean(
      reelRoot?.querySelector('a.custom-btn[data-scope="reel"]')
    );
    if (reelRoot && !hasReelButtons) {
      reelDbg("reel-addCustomBtn");
      addCustomBtn(reelRoot, append2ReelActionsRail, "reel", settings);
    }

    normalizeReelRailButtons(document);

    reelDbg("reel-buttons-count", {
      count: document.querySelectorAll('a.custom-btn[data-scope="reel"]').length,
    });

    restoreShiftedReelOverlays(reelRoot);
    shiftReelOverlaysUp(reelRoot);
    restoreFixedReelMargins(reelRoot);
    fixReelMetadataMargin(reelRoot);
    forceLiftReelIdentityBlock();
    forceLiftSpecificReelBlocks();
  } else {
    restoreShiftedReelOverlays();
    restoreFixedReelMargins();
  }

  if (!isPostPage()) {
    const articleList = document.querySelectorAll<HTMLElement>("article");
    for (let i = 0; i < articleList.length; i += 1) {
      const buttonAnchor = Array.from(articleList[i].querySelectorAll<HTMLElement>(SAVE_POST_SELECTOR)).pop();
      if (buttonAnchor && articleList[i].getElementsByClassName("custom-btn").length === 0) {
        const postId = findPostId(articleList[i]) || `feed-${i}`;
        addCustomBtn(buttonAnchor, append2Post, `post-${postId}`, settings);
      }
    }
  }

  if (isPostPage()) {
    const savebtn = findPostMainSaveButton();
    const postMainRoot = savebtn?.closest("section") || savebtn?.closest("article") || savebtn?.closest("main") || document;
    const hasPostMainButtons = Boolean(postMainRoot?.querySelector('a.custom-btn[data-scope="post-main"]'));
    if (savebtn && !hasPostMainButtons) {
      addCustomBtn(savebtn, append2PostMainActions, "post-main", settings);
    }
  }

  if (!curUrl.includes("stor")) {
    const profileIcon = document.querySelector<HTMLElement>(PROFILE_SELECTOR);
    const hasProfileButtons = Boolean(document.querySelector('a.custom-btn[data-scope="profile"]'));
    if (profileIcon && !hasProfileButtons) addCustomBtn(profileIcon, append2Header, "profile", settings);
  }

  preUrl = curUrl;
}

function syncDebugToWindow(): void {
  try {
    (window as any).__igEnhancerReelDebug = {
      ts: Date.now(),
      hasScript: true,
      version: "reel-debug-v2",
    };
  } catch {
    // no-op
  }
}

export function cleanup(): void {
  restoreShiftedReelOverlays();
  restoreFixedReelMargins();
  removeCustomButtonsAndHosts();
}
