import { Settings } from "../../../lib/types";
import * as downloadButtons from "../download-buttons";

const LOG = "[Instagram Enhancer]";

let downloadButtonsObserver: MutationObserver | null = null;
let rerunTimers: number[] = [];
let observerRunTimer = 0;
let routeWatchTimer = 0;
let lastPathname = "";
let currentSettings: Settings | null = null;

function isReelsRoute(pathname: string = window.location.pathname): boolean {
  return pathname.startsWith("/reel/") || pathname.startsWith("/reels/");
}

function clearRerunTimers(): void {
  for (const timer of rerunTimers) {
    window.clearTimeout(timer);
  }
  rerunTimers = [];
}

function scheduleObserverRun(settings: Settings): void {
  if (isReelsRoute()) return;

  if (observerRunTimer) {
    window.clearTimeout(observerRunTimer);
  }

  observerRunTimer = window.setTimeout(() => {
    observerRunTimer = 0;
    downloadButtons.run(settings);
  }, 120);
}

function scheduleDownloadButtonsRerun(settings: Settings): void {
  if (isReelsRoute()) return;

  clearRerunTimers();

  const delays = [0, 120, 320, 700, 1500, 2500];
  for (const delay of delays) {
    const timer = window.setTimeout(() => {
      if (isReelsRoute()) return;
      downloadButtons.run(settings);
    }, delay);
    rerunTimers.push(timer);
  }
}

function ensureRouteWatch(): void {
  if (routeWatchTimer) return;
  lastPathname = window.location.pathname;

  routeWatchTimer = window.setInterval(() => {
    const pathname = window.location.pathname;
    if (pathname === lastPathname) return;
    lastPathname = pathname;
    if (!currentSettings) return;
    setupDownloadButtons(currentSettings);
  }, 250);
}

/**
 * Initialize download buttons observer
 * Responds to new posts/stories being added to the DOM
 */
export function initialize(settings: Settings): void {
  console.log(`${LOG} download-observer: initialize`);
  currentSettings = settings;
  ensureRouteWatch();
  setupDownloadButtons(settings);
}

/**
 * Setup persistent download buttons observer
 * Creates new buttons when new posts appear
 */
function setupDownloadButtons(settings: Settings): void {
  currentSettings = settings;
  const skipHeavyScan = isReelsRoute();

  if (!settings.enabled) {
    clearRerunTimers();
    if (downloadButtonsObserver) {
      downloadButtonsObserver.disconnect();
      downloadButtonsObserver = null;
    }
    downloadButtons.cleanup();
    return;
  }

  if (!skipHeavyScan) {
    downloadButtons.run(settings);
    scheduleDownloadButtonsRerun(settings);
  } else {
    clearRerunTimers();
  }

  if (downloadButtonsObserver) downloadButtonsObserver.disconnect();

  downloadButtonsObserver = new MutationObserver(() => {
    if (isReelsRoute()) return;
    scheduleObserverRun(settings);
  });

  downloadButtonsObserver.observe(document.body, {
    childList: true,
    subtree: true,
  });

  console.log(`${LOG} Download buttons observer started`);
}

/**
 * Update download buttons based on new settings
 */
export function updateSettings(settings: Settings): void {
  currentSettings = settings;
  ensureRouteWatch();
  setupDownloadButtons(settings);
}

/**
 * Cleanup observer
 */
export function cleanup(): void {
  if (observerRunTimer) {
    window.clearTimeout(observerRunTimer);
    observerRunTimer = 0;
  }
  if (routeWatchTimer) {
    window.clearInterval(routeWatchTimer);
    routeWatchTimer = 0;
  }
  clearRerunTimers();
  if (downloadButtonsObserver) {
    downloadButtonsObserver.disconnect();
    downloadButtonsObserver = null;
  }
  currentSettings = null;
  downloadButtons.cleanup();
  console.log(`${LOG} download-observer: cleaned up`);
}
