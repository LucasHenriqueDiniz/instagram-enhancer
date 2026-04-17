import { Settings } from "../../../lib/types";

const LOG = "[Instagram Enhancer]";

// ============================================================================
// AD HIDING
// ============================================================================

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

// ============================================================================
// FLOATING REPOST HIDING
// ============================================================================

const FLOATING_REPOST_HIDDEN = "data-ig-floating-repost-hidden";
let repostObserver: MutationObserver | null = null;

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

// ============================================================================
// PUBLIC API - Event-Driven Ad/Repost Management
// ============================================================================

/**
 * Initialize ad and repost hiding observers
 * Called once during bootstrap; observers stay active and respond to DOM changes
 */
export function initialize(settings: Settings): void {
  console.log(`${LOG} content-observers: initialize`);
  setupHideAds(settings);
  setupHideFloatingRepost(settings);
}

/**
 * Setup persistent ad hiding observer
 */
function setupHideAds(settings: Settings): void {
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

/**
 * Setup persistent floating repost hiding observer
 */
function setupHideFloatingRepost(settings: Settings): void {
  if (!settings.enabled || !settings.hideFloatingRepost) {
    // Re-show all hidden floating reposts
    if (repostObserver) {
      repostObserver.disconnect();
      repostObserver = null;
    }
    document.querySelectorAll<HTMLElement>(`[${FLOATING_REPOST_HIDDEN}]`).forEach((el) => {
      el.removeAttribute(FLOATING_REPOST_HIDDEN);
      el.style.removeProperty("display");
    });
    return;
  }

  scanFloatingReposts();

  if (repostObserver) repostObserver.disconnect();

  // Observe for new posts
  repostObserver = new MutationObserver((mutations) => {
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

/**
 * Update ad/repost hiding based on new settings
 * Called when settings change
 */
export function updateSettings(settings: Settings): void {
  setupHideAds(settings);
  setupHideFloatingRepost(settings);
}

/**
 * Cleanup observers on extension disable
 */
export function cleanup(): void {
  if (adsObserver) {
    adsObserver.disconnect();
    adsObserver = null;
  }
  if (repostObserver) {
    repostObserver.disconnect();
    repostObserver = null;
  }
  console.log(`${LOG} content-observers: cleaned up`);
}
