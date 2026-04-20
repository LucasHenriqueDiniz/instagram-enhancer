import { t } from "../../../lib/i18n";
import { Settings } from "../../../lib/types";

const LOG = "[Instagram Enhancer]";

// ============================================================================
// AD HIDING
// ============================================================================

const ADS_HIDDEN = "data-ig-enhancer-ad-hidden";
const ADS_CHECKING = "data-ig-enhancer-ad-checking";
const ADS_HEIGHT = "data-ig-enhancer-ad-height";
const STORY_AD_HIDDEN = "data-ig-enhancer-story-ad-hidden";
let adsObserver: MutationObserver | null = null;

const NOTES_HIDDEN = "data-ig-enhancer-note-hidden";
let notesObserver: MutationObserver | null = null;

const COMMENTS_COLLAPSED = "data-ig-comments-collapsed";
const COMMENTS_TOGGLE_ATTR = "data-ig-comments-toggle";
const COMMENTS_CONTROL_ATTR = "data-ig-comments-control";
const COMMENTS_STATUS_ATTR = "data-ig-comments-status";
const COMMENTS_LIST_ID_ATTR = "data-ig-comments-list-id";
const COMMENTS_CONTROL_FOR_ATTR = "data-ig-comments-for";
const COMMENTS_CHILD_HIDDEN_ATTR = "data-ig-comments-child-hidden";
let commentsObserver: MutationObserver | null = null;
let commentsListSeq = 0;
let commentsFullScanTimer = 0;
let commentsSuppressedByRoute = false;

const SIDEBAR_SUGGESTION_HIDDEN = "data-ig-sidebar-suggestion-hidden";
const META_MENU_HIDDEN = "data-ig-meta-menu-hidden";
const SIDEBAR_AVATAR_PREVIEW_BOUND = "data-ig-sidebar-avatar-preview-bound";
const SIDEBAR_AVATAR_PREVIEW_STYLE_ID = "ig-enhancer-sidebar-avatar-preview-style";
const SIDEBAR_AVATAR_PREVIEW_ID = "ig-enhancer-sidebar-avatar-preview";
let sidebarUiObserver: MutationObserver | null = null;
let sidebarUiScanTimer = 0;
const sidebarAvatarHandlers = new WeakMap<HTMLElement, {
  enter: (event: MouseEvent) => void;
  move: (event: MouseEvent) => void;
  leave: () => void;
}>();

function isReelsRoute(pathname: string = window.location.pathname): boolean {
  return pathname.startsWith("/reel/") || pathname.startsWith("/reels/");
}

function shouldSkipCommentsScanning(): boolean {
  return isReelsRoute();
}

function shouldSkipHeavyContentScans(pathname: string = window.location.pathname): boolean {
  return isReelsRoute(pathname);
}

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

  // Strong signal: CTA link/button typical of sponsored cards
  if (root.querySelector('a[rel*="nofollow"][href*="facebook.com/ads/ig_redirect"], a[target="_blank"][href*="/ads/ig_redirect"]')) {
    return true;
  }

  // Structural signal: sponsored badge block is often wrapped in this class pair
  if (root.querySelector(".x1fhwpqd.x132q4wb")) {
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

function getStorySlides(root: ParentNode = document): HTMLElement[] {
  const selector = 'div[style*="position: absolute"][style*="translateX("]';
  const slides = Array.from((root as Document | HTMLElement).querySelectorAll<HTMLElement>(selector));
  return slides.filter((slide) => {
    const rect = slide.getBoundingClientRect();
    if (rect.width < 180 || rect.height < 300) return false;
    return Boolean(slide.querySelector("video, img"));
  });
}

function hasLikelyAdRedirectLink(root: HTMLElement): boolean {
  return Boolean(
    root.querySelector(
      [
        'a[href*="/ads/ig_redirect"]',
        'a[href*="facebook.com/ads/ig_redirect"]',
        'a[href*="ad_id="]',
      ].join(",")
    )
  );
}

function hasLikelyExternalStoryCta(root: HTMLElement): boolean {
  const links = Array.from(root.querySelectorAll<HTMLAnchorElement>("a[href]"));
  for (const link of links) {
    const href = link.getAttribute("href") || "";
    if (!href) continue;
    if (href.startsWith("/")) continue;

    const lowerHref = href.toLowerCase();
    if (
      lowerHref.includes("instagram.com") ||
      lowerHref.includes("facebook.com") ||
      lowerHref.includes("threads.net")
    ) {
      continue;
    }

    const role = (link.getAttribute("role") || "").toLowerCase();
    const target = (link.getAttribute("target") || "").toLowerCase();
    const rel = (link.getAttribute("rel") || "").toLowerCase();
    if (role === "button" || target === "_blank" || rel.includes("nofollow") || rel.includes("noopener")) {
      return true;
    }
  }
  return false;
}

function isSponsoredStorySlide(slide: HTMLElement): boolean {
  if (!slide) return false;

  if (hasLikelyAdRedirectLink(slide)) {
    return true;
  }

  const hasStoryLink = Boolean(slide.querySelector('a[href*="/stories/"]'));
  const hasTime = Boolean(slide.querySelector("time"));
  const hasBadgeLikeMeta = Boolean(slide.querySelector("span div div span"));
  const hasExternalCta = hasLikelyExternalStoryCta(slide);

  // Language-agnostic structural signal: sponsored stories frequently have CTA links,
  // and their metadata often lacks the native <time> element.
  if (hasExternalCta && !hasTime) {
    return true;
  }

  if (hasStoryLink && !hasTime && hasBadgeLikeMeta) {
    return true;
  }

  return false;
}

function isActiveStorySlide(slide: HTMLElement): boolean {
  const rect = slide.getBoundingClientRect();
  if (rect.width < 360 || rect.height < 500) return false;

  const centerX = window.innerWidth / 2;
  const centerY = window.innerHeight / 2;
  return (
    centerX >= rect.left &&
    centerX <= rect.right &&
    centerY >= rect.top &&
    centerY <= rect.bottom
  );
}

function tryAdvanceStoryFromAd(): void {
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>('div[role="button"], button')
  );

  let best: HTMLElement | null = null;
  let bestX = -1;

  for (const btn of candidates) {
    const svg = btn.querySelector<SVGElement>("svg");
    if (!svg) continue;

    const path = svg.querySelector("path")?.getAttribute("d") || "";
    if (!path.startsWith("M12.005.503")) continue;

    const rect = btn.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    if (centerX <= window.innerWidth / 2) continue;
    if (centerX <= bestX) continue;

    best = btn;
    bestX = centerX;
  }

  if (best) {
    best.click();
  }
}

function hideSponsoredStorySlide(slide: HTMLElement): void {
  if (!slide || slide.hasAttribute(STORY_AD_HIDDEN)) return;
  slide.setAttribute(STORY_AD_HIDDEN, "1");

  const active = isActiveStorySlide(slide);
  if (active) {
    // Keep UX flowing: skip sponsored active story immediately.
    tryAdvanceStoryFromAd();
  }

  slide.style.setProperty("visibility", "hidden", "important");
  slide.style.setProperty("opacity", "0", "important");
  slide.style.setProperty("pointer-events", "none", "important");

  Array.from(slide.children).forEach((child) => {
    if (child instanceof HTMLElement) {
      child.style.setProperty("visibility", "hidden", "important");
      child.style.setProperty("pointer-events", "none", "important");
    }
  });
}

function scanSponsoredStories(root: ParentNode = document): void {
  for (const slide of getStorySlides(root)) {
    if (isSponsoredStorySlide(slide)) {
      hideSponsoredStorySlide(slide);
    }
  }
}

// ============================================================================
// NOTES HIDING
// ============================================================================

function hideNoteCandidate(node: HTMLElement): void {
  if (node.hasAttribute(NOTES_HIDDEN)) return;
  node.setAttribute(NOTES_HIDDEN, "1");
  node.style.setProperty("display", "none", "important");
}

function scanNotes(root: ParentNode = document): void {
  const noteLinks = Array.from(
    (root as Document | HTMLElement).querySelectorAll<HTMLElement>(
      'a[href*="/notes/"], a[href*="/direct/notes"], a[href*="?notes"], a[href*="&notes"]'
    )
  );

  for (const link of noteLinks) {
    const candidate =
      link.closest<HTMLElement>("li") ||
      link.closest<HTMLElement>("div[role='button']") ||
      link.closest<HTMLElement>("a") ||
      link;
    hideNoteCandidate(candidate);
  }
}

// ============================================================================
// COMMENTS COLLAPSE TOGGLE
// ============================================================================

function getCommentLists(root: ParentNode = document): HTMLElement[] {
  const selectors = [
    "ul._a9z6._a9za",
    "div.x5yr21d.xw2csxc.x1odjw0f.x1n2onr6",
  ];
  const listSet = new Set<HTMLElement>();

  if (root instanceof HTMLElement) {
    for (const selector of selectors) {
      if (root.matches(selector)) {
        listSet.add(root);
      }
    }
  }

  if ("querySelectorAll" in root) {
    for (const selector of selectors) {
      for (const node of Array.from(root.querySelectorAll<HTMLElement>(selector))) {
        listSet.add(node);
      }
    }

    // Post page fallback: detect comments wrapper near composer.
    const articles = Array.from(root.querySelectorAll<HTMLElement>("article"));
    for (const article of articles) {
      const composerTextarea = article.querySelector<HTMLTextAreaElement>(
        "textarea[placeholder], textarea[aria-label]"
      );
      const composerSection = composerTextarea?.closest<HTMLElement>("section");
      if (!composerSection) continue;

      const probes: Array<Element | null> = [
        composerSection.previousElementSibling,
        composerSection.parentElement?.previousElementSibling ?? null,
      ];

      for (const probe of probes) {
        if (!(probe instanceof HTMLElement)) continue;
        const hasCommentPermalink = Boolean(probe.querySelector('a[href*="/p/"][href*="/c/"]'));
        if (!hasCommentPermalink) continue;
        listSet.add(probe);
      }

      // Current Instagram post-page variant: comments are nested inside a generic
      // feed-like container after an <hr>. We grab that sibling directly.
      const postSeparator = article.querySelector<HTMLElement>("hr");
      const postCommentsContainer = postSeparator?.nextElementSibling;
      if (postCommentsContainer instanceof HTMLElement) {
        const hasCommentAnchors = Boolean(
          postCommentsContainer.querySelector('a[href*="/p/"][href*="/c/"]')
        );
        const hasReplyRows = Boolean(
          postCommentsContainer.querySelector('div[role="button"] span, div[role="button"] time')
        );
        if (hasCommentAnchors || hasReplyRows) {
          listSet.add(postCommentsContainer);
        }
      }
    }
  }

  return Array.from(listSet);
}

function getCommentsLabels(settings: Settings): {
  hiddenStatus: string;
  visibleStatus: string;
  showButton: string;
  hideButton: string;
} {
  return {
    hiddenStatus: t("commentsHiddenStatus", settings.language),
    visibleStatus: t("commentsVisibleStatus", settings.language),
    showButton: t("commentsShowButton", settings.language),
    hideButton: t("commentsHideButton", settings.language),
  };
}

function setCommentsStatusLabel(statusNode: HTMLElement, collapsed: boolean, settings: Settings): void {
  const labels = getCommentsLabels(settings);
  statusNode.textContent = collapsed ? labels.hiddenStatus : labels.visibleStatus;
}

function setCommentsToggleLabel(button: HTMLButtonElement, collapsed: boolean, settings: Settings): void {
  const labels = getCommentsLabels(settings);
  button.textContent = collapsed ? labels.showButton : labels.hideButton;
}

function applyCommentsCollapsedState(list: HTMLElement, collapsed: boolean): void {
  list.setAttribute(COMMENTS_COLLAPSED, collapsed ? "1" : "0");

  const children = Array.from(list.children).filter((child): child is HTMLElement => child instanceof HTMLElement);
  for (const child of children) {
    if (collapsed) {
      child.style.setProperty("display", "none", "important");
      child.setAttribute(COMMENTS_CHILD_HIDDEN_ATTR, "1");
      continue;
    }

    if (child.getAttribute(COMMENTS_CHILD_HIDDEN_ATTR) === "1") {
      child.style.removeProperty("display");
      child.removeAttribute(COMMENTS_CHILD_HIDDEN_ATTR);
    }
  }
}

function getOrCreateCommentsListId(list: HTMLElement): string {
  const existing = list.getAttribute(COMMENTS_LIST_ID_ATTR);
  if (existing) return existing;

  commentsListSeq += 1;
  const id = `ig-comments-${commentsListSeq}`;
  list.setAttribute(COMMENTS_LIST_ID_ATTR, id);
  return id;
}

function getCommentsControlMount(list: HTMLElement): {
  parent: HTMLElement;
  before: HTMLElement | null;
} {
  const article = list.closest("article");
  if (article) {
    const composerTextarea = article.querySelector<HTMLTextAreaElement>(
      'textarea[placeholder], textarea[aria-label]'
    );
    const composerSection = composerTextarea?.closest<HTMLElement>("section");
    if (composerSection?.parentElement) {
      return {
        parent: composerSection.parentElement,
        before: composerSection,
      };
    }
  }

  const parent = list.parentElement;
  if (parent) {
    return { parent, before: null };
  }

  return {
    parent: document.body,
    before: null,
  };
}

function ensureCommentsToggleForList(list: HTMLElement, settings: Settings): void {
  const rows = Array.from(list.children).filter((child) => child instanceof HTMLElement);
  if (rows.length === 0) return;

  if (!list.hasAttribute(COMMENTS_COLLAPSED)) {
    applyCommentsCollapsedState(list, true);
  }

  const listId = getOrCreateCommentsListId(list);
  const mount = getCommentsControlMount(list);
  const parent = mount.parent;

  let control = parent.querySelector<HTMLElement>(
    `div[${COMMENTS_CONTROL_ATTR}="1"][${COMMENTS_CONTROL_FOR_ATTR}="${listId}"]`
  );
  if (!(control instanceof HTMLElement)) {
    const legacyToggle = list.nextElementSibling;
    if (legacyToggle instanceof HTMLButtonElement && legacyToggle.getAttribute(COMMENTS_TOGGLE_ATTR) === "1") {
      legacyToggle.remove();
    }

    control = document.createElement("div");
    control.setAttribute(COMMENTS_CONTROL_ATTR, "1");
    control.setAttribute(COMMENTS_CONTROL_FOR_ATTR, listId);
    if (mount.before) {
      parent.insertBefore(control, mount.before);
    } else {
      list.insertAdjacentElement("afterend", control);
    }
  }

  let statusNode = control.querySelector<HTMLElement>(`span[${COMMENTS_STATUS_ATTR}="1"]`);
  if (!(statusNode instanceof HTMLElement)) {
    statusNode = document.createElement("span");
    statusNode.setAttribute(COMMENTS_STATUS_ATTR, "1");
    control.prepend(statusNode);
  }

  let toggle = control.querySelector<HTMLButtonElement>(`button[${COMMENTS_TOGGLE_ATTR}="1"]`);
  if (!(toggle instanceof HTMLButtonElement)) {
    toggle = document.createElement("button");
    toggle.type = "button";
    toggle.setAttribute(COMMENTS_TOGGLE_ATTR, "1");
    control.append(toggle);
  }

  const syncLabel = (): void => {
    const collapsed = list.getAttribute(COMMENTS_COLLAPSED) === "1";
    applyCommentsCollapsedState(list, collapsed);
    setCommentsStatusLabel(statusNode as HTMLElement, collapsed, settings);
    setCommentsToggleLabel(toggle as HTMLButtonElement, collapsed, settings);
  };

  syncLabel();

  if (toggle.dataset.bound === "1") return;
  toggle.dataset.bound = "1";

  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    event.preventDefault();
    const isCollapsed = list.getAttribute(COMMENTS_COLLAPSED) === "1";
    applyCommentsCollapsedState(list, !isCollapsed);
    syncLabel();
  });

  toggle.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.stopPropagation();
    event.preventDefault();
    const isCollapsed = list.getAttribute(COMMENTS_COLLAPSED) === "1";
    applyCommentsCollapsedState(list, !isCollapsed);
    syncLabel();
  });
}

function scanCommentsToggles(root: ParentNode = document, settings: Settings): void {
  for (const list of getCommentLists(root)) {
    ensureCommentsToggleForList(list, settings);
  }
}

function clearCommentsToggles(): void {
  document.querySelectorAll<HTMLElement>(`[${COMMENTS_COLLAPSED}]`).forEach((el) => {
    el.removeAttribute(COMMENTS_COLLAPSED);
    el.removeAttribute(COMMENTS_LIST_ID_ATTR);

    el.querySelectorAll<HTMLElement>(`[${COMMENTS_CHILD_HIDDEN_ATTR}="1"]`).forEach((child) => {
      child.style.removeProperty("display");
      child.removeAttribute(COMMENTS_CHILD_HIDDEN_ATTR);
    });
  });

  document.querySelectorAll<HTMLElement>(`div[${COMMENTS_CONTROL_ATTR}="1"]`).forEach((control) => {
    control.remove();
  });

  document.querySelectorAll<HTMLButtonElement>(`button[${COMMENTS_TOGGLE_ATTR}="1"]`).forEach((button) => {
    button.remove();
  });
}

function setupHideComments(settings: Settings): void {
  if (!settings.enabled || !settings.hideComments) {
    if (commentsObserver) {
      commentsObserver.disconnect();
      commentsObserver = null;
    }
    if (commentsFullScanTimer) {
      window.clearTimeout(commentsFullScanTimer);
      commentsFullScanTimer = 0;
    }
    clearCommentsToggles();
    commentsSuppressedByRoute = false;
    return;
  }

  if (shouldSkipCommentsScanning()) {
    commentsSuppressedByRoute = true;
    clearCommentsToggles();
  } else {
    commentsSuppressedByRoute = false;
    scanCommentsToggles(document, settings);
  }

  if (commentsObserver) commentsObserver.disconnect();

  commentsObserver = new MutationObserver((mutations) => {
    if (shouldSkipCommentsScanning()) {
      if (!commentsSuppressedByRoute) {
        commentsSuppressedByRoute = true;
        clearCommentsToggles();
      }
      return;
    }

    if (commentsSuppressedByRoute) {
      commentsSuppressedByRoute = false;
      scanCommentsToggles(document, settings);
    }

    let needsFallbackFullScan = false;

    for (const mutation of mutations) {
      const target = mutation.target;
      if (target instanceof HTMLElement) {
        const targetList = target.matches("ul._a9z6._a9za")
          ? target
          : target.closest<HTMLElement>("ul._a9z6._a9za");
        if (targetList) {
          ensureCommentsToggleForList(targetList, settings);
        } else {
          needsFallbackFullScan = true;
        }
      } else {
        needsFallbackFullScan = true;
      }

      for (const node of Array.from(mutation.addedNodes)) {
        if (!(node instanceof HTMLElement)) continue;
        scanCommentsToggles(node, settings);

        const closestList = node.matches("ul._a9z6._a9za")
          ? node
          : node.closest<HTMLElement>("ul._a9z6._a9za");
        if (closestList) {
          ensureCommentsToggleForList(closestList, settings);
        } else {
          needsFallbackFullScan = true;
        }
      }
    }

    if (!needsFallbackFullScan) return;

    // Instagram can swap the full comments tree while emitting noisy mutations.
    // Debounce the broad rescan to avoid blocking the UI in Reels/Post modals.
    if (commentsFullScanTimer) return;
    commentsFullScanTimer = window.setTimeout(() => {
      commentsFullScanTimer = 0;
      scanCommentsToggles(document, settings);
    }, 180);
  });

  commentsObserver.observe(document.body, {
    childList: true,
    subtree: true,
  });

  console.log(`${LOG} Comments observer started`);
}

// ============================================================================
// SIDEBAR UI TWEAKS
// ============================================================================

function getSidebarRoots(root: ParentNode = document): HTMLElement[] {
  const selector = 'main div:has(nav._ab8c)';
  const roots: HTMLElement[] = [];

  if (root instanceof HTMLElement && root.matches(selector)) {
    roots.push(root);
  }

  if ("querySelectorAll" in root) {
    roots.push(...Array.from(root.querySelectorAll<HTMLElement>(selector)));
  }

  return roots;
}

function looksLikeSuggestionsRow(row: HTMLElement): boolean {
  const text = (row.textContent || "").toLowerCase();
  const hasSuggestionsText =
    text.includes("sugest") ||
    text.includes("suggest") ||
    text.includes("vorschl") ||
    text.includes("sugerenc") ||
    text.includes("propos");

  const hasFollowButton = Boolean(row.querySelector('button[class*="_asw"]'));
  const hasProfileLink = Boolean(row.querySelector('a[href^="/"]'));

  return hasSuggestionsText && hasFollowButton && hasProfileLink;
}

function scanSidebarSuggestions(root: ParentNode = document): void {
  for (const sidebar of getSidebarRoots(root)) {
    const rows = Array.from(sidebar.querySelectorAll<HTMLElement>("div"));
    for (const row of rows) {
      if (!looksLikeSuggestionsRow(row)) continue;
      if (row.hasAttribute(SIDEBAR_SUGGESTION_HIDDEN)) continue;
      row.setAttribute(SIDEBAR_SUGGESTION_HIDDEN, "1");
      row.style.setProperty("display", "none", "important");
    }

    sidebar.querySelectorAll<HTMLElement>('a[href="/explore/people/"]').forEach((link) => {
      const container =
        link.closest<HTMLElement>("div")?.parentElement?.parentElement as HTMLElement | null;
      const target = container || link.closest<HTMLElement>("div") || link;
      if (target.hasAttribute(SIDEBAR_SUGGESTION_HIDDEN)) return;
      target.setAttribute(SIDEBAR_SUGGESTION_HIDDEN, "1");
      target.style.setProperty("display", "none", "important");
    });
  }
}

function scanMetaMenuButton(root: ParentNode = document): void {
  const anchors = Array.from(
    (root as Document | HTMLElement).querySelectorAll<HTMLAnchorElement>(
      'a:has(svg path[d^="M9.5 11h5c1.379"])'
    )
  );

  for (const anchor of anchors) {
    const candidate =
      anchor.closest<HTMLElement>("span") ||
      anchor.closest<HTMLElement>("div[role='button']") ||
      anchor;

    if (candidate.hasAttribute(META_MENU_HIDDEN)) continue;
    candidate.setAttribute(META_MENU_HIDDEN, "1");
    candidate.style.setProperty("display", "none", "important");
  }
}

function ensureSidebarAvatarPreviewStyle(): void {
  if (document.getElementById(SIDEBAR_AVATAR_PREVIEW_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = SIDEBAR_AVATAR_PREVIEW_STYLE_ID;
  style.textContent = `
    #${SIDEBAR_AVATAR_PREVIEW_ID} {
      position: fixed;
      z-index: 2147483647;
      display: none;
      width: 180px;
      height: 180px;
      border-radius: 14px;
      overflow: hidden;
      pointer-events: none;
      box-shadow: 0 14px 34px rgba(0, 0, 0, 0.4);
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(0, 0, 0, 0.75);
    }
    #${SIDEBAR_AVATAR_PREVIEW_ID}.show {
      display: block;
    }
    #${SIDEBAR_AVATAR_PREVIEW_ID} img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
  `;
  document.head?.appendChild(style);
}

function ensureSidebarAvatarPreviewNode(): HTMLDivElement {
  ensureSidebarAvatarPreviewStyle();
  let node = document.getElementById(SIDEBAR_AVATAR_PREVIEW_ID) as HTMLDivElement | null;
  if (node) return node;

  node = document.createElement("div");
  node.id = SIDEBAR_AVATAR_PREVIEW_ID;
  const img = document.createElement("img");
  node.appendChild(img);
  (document.body || document.documentElement).appendChild(node);
  return node;
}

function getSidebarSuggestionAvatarTargets(root: ParentNode = document): HTMLElement[] {
  const selectors = [
    // Right sidebar suggestions
    'main div:has(nav._ab8c) div:has(button[class*="_asw"]) img[src]',
    // Explore people suggestions page cards
    'main div:has(a[href="/explore/people/"]) div:has(button[class*="_asw"]) a[href^="/"] img[src]',
  ];

  if (window.location.pathname.startsWith("/explore/people")) {
    // Fallback for people cards rendered without the header anchor nearby
    selectors.push('main div:has(button[class*="_asw"]) a[href^="/"] img[src]');
  }

  const imageSet = new Set<HTMLImageElement>();
  for (const selector of selectors) {
    const found = Array.from((root as Document | HTMLElement).querySelectorAll<HTMLImageElement>(selector));
    for (const image of found) {
      imageSet.add(image);
    }
  }

  const images = Array.from(imageSet);
  const targets: HTMLElement[] = [];

  for (const image of images) {
    const target = image.closest<HTMLElement>("a[href^='/']") || image;
    targets.push(target);
  }

  return targets;
}

function scanSidebarAvatarPreview(root: ParentNode = document): void {
  const tooltip = ensureSidebarAvatarPreviewNode();
  const imgNode = tooltip.querySelector("img") as HTMLImageElement | null;
  if (!imgNode) return;

  const placeTooltipLeftOfCursor = (event: MouseEvent): void => {
    const tooltipHeight = tooltip.offsetHeight || 180;
    const gap = 18;

    const top = Math.max(10, Math.min(window.innerHeight - tooltipHeight - 10, event.clientY - 90));
    const right = Math.max(10, window.innerWidth - event.clientX + gap);

    // Force tooltip to LEFT side of cursor
    tooltip.style.left = "auto";
    tooltip.style.right = `${right}px`;
    tooltip.style.top = `${top}px`;
    tooltip.style.bottom = "auto";
    tooltip.style.transform = "none";
  };

  for (const target of getSidebarSuggestionAvatarTargets(root)) {
    if (target.getAttribute(SIDEBAR_AVATAR_PREVIEW_BOUND) === "1") continue;

    const enter = (event: MouseEvent): void => {
      const source =
        target.querySelector<HTMLImageElement>("img[src]")?.src ||
        (target instanceof HTMLImageElement ? target.src : "");
      if (!source) return;
      imgNode.src = source;
      tooltip.classList.add("show");
      placeTooltipLeftOfCursor(event);
    };

    const move = (event: MouseEvent): void => {
      if (!tooltip.classList.contains("show")) return;
      placeTooltipLeftOfCursor(event);
    };

    const leave = (): void => {
      tooltip.classList.remove("show");
    };

    target.addEventListener("mouseenter", enter);
    target.addEventListener("mousemove", move);
    target.addEventListener("mouseleave", leave);
    target.setAttribute(SIDEBAR_AVATAR_PREVIEW_BOUND, "1");
    sidebarAvatarHandlers.set(target, { enter, move, leave });
  }
}

function clearSidebarAvatarPreviewBindings(): void {
  document.querySelectorAll<HTMLElement>(`[${SIDEBAR_AVATAR_PREVIEW_BOUND}="1"]`).forEach((node) => {
    const handlers = sidebarAvatarHandlers.get(node);
    if (handlers) {
      node.removeEventListener("mouseenter", handlers.enter);
      node.removeEventListener("mousemove", handlers.move);
      node.removeEventListener("mouseleave", handlers.leave);
    }
    node.removeAttribute(SIDEBAR_AVATAR_PREVIEW_BOUND);
  });

  const tooltip = document.getElementById(SIDEBAR_AVATAR_PREVIEW_ID);
  if (tooltip) tooltip.remove();

  const tooltipStyle = document.getElementById(SIDEBAR_AVATAR_PREVIEW_STYLE_ID);
  if (tooltipStyle) tooltipStyle.remove();
}

function clearSidebarUiTweaks(): void {
  document.querySelectorAll<HTMLElement>(`[${SIDEBAR_SUGGESTION_HIDDEN}], [${META_MENU_HIDDEN}]`).forEach((el) => {
    el.removeAttribute(SIDEBAR_SUGGESTION_HIDDEN);
    el.removeAttribute(META_MENU_HIDDEN);
    el.style.removeProperty("display");
  });
  clearSidebarAvatarPreviewBindings();
}

function runSidebarUiScans(settings: Settings): void {
  if (settings.hideSidebarSuggestions) {
    scanSidebarSuggestions(document);
  }

  if (settings.hideMetaMenuButton) {
    scanMetaMenuButton(document);
  }

  if (settings.showSidebarAvatarPreview) {
    scanSidebarAvatarPreview(document);
  } else {
    clearSidebarAvatarPreviewBindings();
  }
}

function setupSidebarUi(settings: Settings): void {
  const enabled =
    settings.enabled &&
    (settings.hideSidebarSuggestions || settings.hideMetaMenuButton || settings.showSidebarAvatarPreview);

  if (!enabled) {
    if (sidebarUiObserver) {
      sidebarUiObserver.disconnect();
      sidebarUiObserver = null;
    }
    if (sidebarUiScanTimer) {
      window.clearTimeout(sidebarUiScanTimer);
      sidebarUiScanTimer = 0;
    }
    clearSidebarUiTweaks();
    return;
  }

  runSidebarUiScans(settings);

  if (sidebarUiObserver) sidebarUiObserver.disconnect();

  sidebarUiObserver = new MutationObserver(() => {
    if (sidebarUiScanTimer) return;
    sidebarUiScanTimer = window.setTimeout(() => {
      sidebarUiScanTimer = 0;
      runSidebarUiScans(settings);
    }, 120);
  });

  sidebarUiObserver.observe(document.body, {
    childList: true,
    subtree: true,
  });
}

// ============================================================================
// FLOATING REPOST HIDING
// ============================================================================

const FLOATING_REPOST_HIDDEN = "data-ig-floating-repost-hidden";
let repostObserver: MutationObserver | null = null;
let rescanTimers: number[] = [];
let activeSettings: Settings | null = null;
let lastObservedPathname = "";
let routeListenersBound = false;
let routeRefreshScheduled = false;

function refreshForRouteIfNeeded(): void {
  if (!activeSettings) return;
  const pathname = window.location.pathname;
  if (pathname === lastObservedPathname) return;
  lastObservedPathname = pathname;

  setupHideAds(activeSettings);
  setupHideComments(activeSettings);
  setupHideFloatingRepost(activeSettings);
  setupSidebarUi(activeSettings);
  scheduleImmediateRescan(activeSettings);
}

function scheduleRouteRefresh(): void {
  if (routeRefreshScheduled) return;
  routeRefreshScheduled = true;
  window.setTimeout(() => {
    routeRefreshScheduled = false;
    refreshForRouteIfNeeded();
  }, 60);
}

function bindRouteListeners(): void {
  if (routeListenersBound) return;
  routeListenersBound = true;
  lastObservedPathname = window.location.pathname;

  const historyApi = window.history as History & {
    __igEnhancerPatched?: boolean;
  };

  if (!historyApi.__igEnhancerPatched) {
    const originalPushState = historyApi.pushState.bind(historyApi);
    const originalReplaceState = historyApi.replaceState.bind(historyApi);

    historyApi.pushState = ((...args: Parameters<History["pushState"]>) => {
      originalPushState(...args);
      scheduleRouteRefresh();
    }) as History["pushState"];

    historyApi.replaceState = ((...args: Parameters<History["replaceState"]>) => {
      originalReplaceState(...args);
      scheduleRouteRefresh();
    }) as History["replaceState"];

    historyApi.__igEnhancerPatched = true;
  }

  window.addEventListener("popstate", scheduleRouteRefresh);
  window.addEventListener("hashchange", scheduleRouteRefresh);
}

function isRepostIcon(svg: SVGElement | null): boolean {
  if (!svg || svg.tagName !== "svg") return false;

  // Language-agnostic detection by path geometry
  const pathD = svg.querySelector("path")?.getAttribute("d") || "";
  return pathD.startsWith("M19.998 9.497a1 1 0 0 0-1 1v4.228");
}

function isFloatingBubbleIcon(svg: SVGElement): boolean {
  const viewBox = svg.getAttribute("viewBox") || "";
  if (viewBox === "0 0 22 22") return true;
  if (svg.querySelector("defs") && svg.querySelector("g path")) return true;
  return false;
}

function isRepostBubbleSvg(svg: SVGElement): boolean {
  if (!(svg instanceof SVGElement)) return false;
  if (svg.getAttribute("viewBox") !== "0 0 22 22") return false;

  const hasPurpleCircle = Boolean(
    svg.querySelector('circle[fill="#7638FA"], circle[fill="#7638fa"]')
  );
  const hasWhiteRepostPath = Boolean(
    svg.querySelector('path[fill="white"][stroke="white"]')
  );

  return hasPurpleCircle && hasWhiteRepostPath;
}

function hasBubbleSignature(root: Element): boolean {
  return Boolean(
    root.querySelector(
      'svg[viewBox="0 0 22 22"] circle[fill="#7638FA"], svg[viewBox="0 0 22 22"] circle[fill="#7638fa"]'
    )
  );
}

function hasAvatar(root: Element): boolean {
  return Boolean(root.querySelector("img"));
}

function hasPreviewText(root: HTMLElement): boolean {
  const text = (root.textContent || "").replace(/\s+/g, " ").trim();
  return text.length >= 8;
}

function findFloatingRepostOverlayRoot(
  svg: SVGElement,
  article: HTMLElement
): HTMLElement | null {
  let el = svg.parentElement as HTMLElement | null;
  let best: HTMLElement | null = null;
  let depth = 0;

  while (el && el !== article && el !== document.body && depth < 20) {
    const rect = el.getBoundingClientRect();
    const bubble = hasBubbleSignature(el);
    const avatar = hasAvatar(el);

    if (!bubble || !avatar) {
      el = el.parentElement as HTMLElement | null;
      depth += 1;
      continue;
    }

    const widthOk = rect.width >= 40 && rect.width <= 260;
    const heightOk = rect.height >= 32 && rect.height <= 160;

    const preview = hasPreviewText(el);
    const biggerThanMiniBubble = rect.width > 90 || rect.height > 90;

    if (widthOk && heightOk && (preview || biggerThanMiniBubble)) {
      best = el;
    }

    el = el.parentElement as HTMLElement | null;
    depth += 1;
  }

  return best;
}

function findClickableOverlayShell(
  root: HTMLElement,
  article: HTMLElement
): HTMLElement {
  let el: HTMLElement | null = root;
  let best = root;
  let depth = 0;

  while (el && el !== article && depth < 8) {
    const isClickable = el.getAttribute("role") === "button";
    const bubble = hasBubbleSignature(el);
    const avatar = hasAvatar(el);

    if (isClickable && bubble && avatar) {
      best = el;
    }

    el = el.parentElement as HTMLElement | null;
    depth += 1;
  }

  return best;
}

function hideFloatingRepost(article: HTMLElement): boolean {
  if (!article) return false;

  let hidden = false;
  const allRepostSvgs = Array.from(article.querySelectorAll("svg")).filter((svg) => isRepostIcon(svg as SVGElement));

  for (const svg of allRepostSvgs) {
    const bubble = svg as SVGElement;
    const isBubble = isFloatingBubbleIcon(bubble) || isRepostBubbleSvg(bubble);

    // Keep native action bar repost untouched; target only floating bubble variants.
    if (!isBubble) continue;

    const overlayRoot = findFloatingRepostOverlayRoot(bubble, article);
    if (!overlayRoot) continue;

    const target = findClickableOverlayShell(overlayRoot, article);
    if (target.hasAttribute(FLOATING_REPOST_HIDDEN)) continue;

    target.setAttribute(FLOATING_REPOST_HIDDEN, "1");
    target.style.setProperty("display", "none", "important");
    target.style.setProperty("visibility", "hidden", "important");
    target.style.setProperty("pointer-events", "none", "important");

    overlayRoot.setAttribute(FLOATING_REPOST_HIDDEN, "1");
    overlayRoot.style.setProperty("display", "none", "important");
    overlayRoot.style.setProperty("visibility", "hidden", "important");
    overlayRoot.style.setProperty("pointer-events", "none", "important");

    hidden = true;
  }

  return hidden;
}

function scanFloatingReposts(root: Document | HTMLElement = document): void {
  const articles = root instanceof HTMLElement && root.matches("article")
    ? [root, ...Array.from(root.querySelectorAll("article"))]
    : Array.from(root.querySelectorAll("article"));

  for (const article of articles) {
    hideFloatingRepost(article as HTMLElement);
  }
}

function clearRescanTimers(): void {
  for (const timer of rescanTimers) {
    window.clearTimeout(timer);
  }
  rescanTimers = [];
}

function scheduleImmediateRescan(settings: Settings): void {
  clearRescanTimers();

  const reelsRoute = isReelsRoute();
  const delays = reelsRoute ? [0, 300] : [0, 120, 360, 900];
  for (const delay of delays) {
    const timer = window.setTimeout(() => {
      if (!settings.enabled) return;

      if (settings.hideAds && !shouldSkipHeavyContentScans()) {
        scanAds(document);
        scanSponsoredStories(document);
      }

      if (settings.hideNotes) {
        scanNotes(document);
      }

      if (settings.hideComments) {
        if (!shouldSkipCommentsScanning()) {
          scanCommentsToggles(document, settings);
        }
      }

      if (settings.hideFloatingRepost && !shouldSkipHeavyContentScans()) {
        scanFloatingReposts(document);
      }

      if (settings.hideSidebarSuggestions || settings.hideMetaMenuButton || settings.showSidebarAvatarPreview) {
        if (!isReelsRoute()) {
          runSidebarUiScans(settings);
        }
      }
    }, delay);

    rescanTimers.push(timer);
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
  activeSettings = settings;
  bindRouteListeners();
  setupHideAds(settings);
  setupHideNotes(settings);
  setupHideComments(settings);
  setupHideFloatingRepost(settings);
  setupSidebarUi(settings);
  scheduleImmediateRescan(settings);
}

/**
 * Setup persistent ad hiding observer
 */
function setupHideAds(settings: Settings): void {
  const hideAdsEnabled = settings.hideAds;
  const skipHeavyScans = shouldSkipHeavyContentScans();

  if (!settings.enabled || !hideAdsEnabled || skipHeavyScans) {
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
    document.querySelectorAll<HTMLElement>(`[${STORY_AD_HIDDEN}]`).forEach((el) => {
      el.removeAttribute(STORY_AD_HIDDEN);
      el.style.removeProperty("visibility");
      el.style.removeProperty("opacity");
      el.style.removeProperty("pointer-events");
      Array.from(el.children).forEach((child) => {
        if (child instanceof HTMLElement) {
          child.style.removeProperty("display");
          child.style.removeProperty("visibility");
          child.style.removeProperty("pointer-events");
        }
      });
      el.querySelectorAll<HTMLElement>('[data-ig-story-ad-placeholder="1"]').forEach((p) => p.remove());
    });
    return;
  }

  scanAds(document);
  scanSponsoredStories(document);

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
        scanSponsoredStories(node);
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
  if (!settings.enabled || !settings.hideFloatingRepost || shouldSkipHeavyContentScans()) {
    // Re-show all hidden floating reposts
    if (repostObserver) {
      repostObserver.disconnect();
      repostObserver = null;
    }
    document.querySelectorAll<HTMLElement>(`[${FLOATING_REPOST_HIDDEN}]`).forEach((el) => {
      el.removeAttribute(FLOATING_REPOST_HIDDEN);
      el.style.removeProperty("display");
      el.style.removeProperty("visibility");
      el.style.removeProperty("pointer-events");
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

function setupHideNotes(settings: Settings): void {
  if (!settings.enabled || !settings.hideNotes) {
    if (notesObserver) {
      notesObserver.disconnect();
      notesObserver = null;
    }
    document.querySelectorAll<HTMLElement>(`[${NOTES_HIDDEN}]`).forEach((el) => {
      el.removeAttribute(NOTES_HIDDEN);
      el.style.removeProperty("display");
    });
    return;
  }

  scanNotes(document);

  if (notesObserver) notesObserver.disconnect();

  notesObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const node of Array.from(m.addedNodes)) {
        if (!(node instanceof HTMLElement)) continue;
        scanNotes(node);
      }
    }
  });

  notesObserver.observe(document.body, {
    childList: true,
    subtree: true,
  });

  console.log(`${LOG} Notes observer started`);
}

/**
 * Update ad/repost hiding based on new settings
 * Called when settings change
 */
export function updateSettings(settings: Settings): void {
  activeSettings = settings;
  setupHideAds(settings);
  setupHideNotes(settings);
  setupHideComments(settings);
  setupHideFloatingRepost(settings);
  setupSidebarUi(settings);
  scheduleImmediateRescan(settings);
}

/**
 * Cleanup observers on extension disable
 */
export function cleanup(): void {
  clearRescanTimers();

  if (adsObserver) {
    adsObserver.disconnect();
    adsObserver = null;
  }
  if (notesObserver) {
    notesObserver.disconnect();
    notesObserver = null;
  }
  if (commentsObserver) {
    commentsObserver.disconnect();
    commentsObserver = null;
  }
  if (commentsFullScanTimer) {
    window.clearTimeout(commentsFullScanTimer);
    commentsFullScanTimer = 0;
  }
  if (repostObserver) {
    repostObserver.disconnect();
    repostObserver = null;
  }
  if (sidebarUiObserver) {
    sidebarUiObserver.disconnect();
    sidebarUiObserver = null;
  }
  if (sidebarUiScanTimer) {
    window.clearTimeout(sidebarUiScanTimer);
    sidebarUiScanTimer = 0;
  }
  clearCommentsToggles();
  clearSidebarUiTweaks();
  console.log(`${LOG} content-observers: cleaned up`);
}
