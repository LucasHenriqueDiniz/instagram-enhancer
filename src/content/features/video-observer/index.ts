import { Settings } from "../../../lib/types";
import * as videoControls from "../video-controls";
import * as volumeModule from "../volume";
import { activeVideo, controlsHostForVideo } from "../../lib/dom-utils";

const LOG = "[Instagram Enhancer]";

// Selectors
const TAGS_SVG_PATH_SELECTOR = "path[d*='M15.5']";
const NATIVE_VOLUME_SLIDER_MARKER = "data-ig-enhancer-native-volume-hidden";
const TAGS_MOVED_MARKER = "data-ig-enhancer-tags-moved";
const PAUSE_OVERLAY_STYLE_ID = "ig-enhancer-pause-overlay-style";
const PAUSE_OVERLAY_MARKER = "data-ig-enhancer-pause-overlay";
const PAUSE_OVERLAY_HOST_MARKER = "data-ig-enhancer-pause-overlay-host";

let videoObserver: MutationObserver | null = null;
let currentSettings: Settings | null = null;
let volumeEnforceInterval = 0;
let videoMutationRaf = 0;

// ============================================================================
// Video UI Manipulation
// ============================================================================

function isNativeVolumeSlider(slider: HTMLElement): boolean {
  const label = slider.getAttribute("aria-label")?.toLowerCase() || "";
  return (
    label.includes("volume") ||
    label.includes("volumen") ||
    label.includes("laut") ||
    label.includes("audio") ||
    label.includes("áudio")
  );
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
  const iconPaths = host.querySelectorAll<SVGPathElement>(TAGS_SVG_PATH_SELECTOR);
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
  document.querySelectorAll<HTMLElement>(`[${NATIVE_VOLUME_SLIDER_MARKER}="1"]`).forEach((slider) => {
    slider.style.removeProperty("display");
    delete slider.dataset.igEnhancerNativeVolumeHidden;
  });
}

function restoreNativeTaggedPeopleButtonPosition(): void {
  document.querySelectorAll<HTMLElement>(`[${TAGS_MOVED_MARKER}="1"]`).forEach((container) => {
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

function ensurePauseOverlayStyle(): void {
  if (document.getElementById(PAUSE_OVERLAY_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = PAUSE_OVERLAY_STYLE_ID;
  style.textContent = `
    [${PAUSE_OVERLAY_MARKER}="1"] {
      position: absolute;
      inset: 0;
      display: none;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      z-index: 6;
    }
    [${PAUSE_OVERLAY_MARKER}="1"].show {
      display: flex;
    }
    [${PAUSE_OVERLAY_MARKER}="1"] .ig-enhancer-pause-icon {
      width: 56px;
      height: 56px;
      border-radius: 999px;
      background: rgba(12, 12, 12, 0.6);
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.3);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
    }
    [${PAUSE_OVERLAY_MARKER}="1"] .ig-enhancer-pause-icon > span {
      display: block;
      width: 5px;
      height: 18px;
      border-radius: 4px;
      background: #ffffff;
    }
  `;
  document.head?.appendChild(style);
}

function ensurePauseOverlay(video: HTMLVideoElement): HTMLElement | null {
  const host = video.parentElement as HTMLElement | null;
  if (!host) return null;
  if (window.getComputedStyle(host).position === "static") {
    host.style.position = "relative";
    host.dataset.igEnhancerPauseOverlayHost = "1";
  }
  let overlay = host.querySelector<HTMLElement>(`[${PAUSE_OVERLAY_MARKER}="1"]`);
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.dataset.igEnhancerPauseOverlay = "1";
    const icon = document.createElement("div");
    icon.className = "ig-enhancer-pause-icon";
    icon.innerHTML = "<span></span><span></span>";
    overlay.appendChild(icon);
    host.appendChild(overlay);
  }
  return overlay;
}

function syncPauseOverlays(settings: Settings): void {
  ensurePauseOverlayStyle();
  const videos = document.querySelectorAll<HTMLVideoElement>("video");
  videos.forEach((video) => {
    const overlay = ensurePauseOverlay(video);
    if (!overlay) return;
    const shouldShow = settings.enabled && video.paused && !video.ended;
    overlay.classList.toggle("show", shouldShow);
  });
}

function cleanupPauseOverlays(): void {
  document.querySelectorAll<HTMLElement>(`[${PAUSE_OVERLAY_MARKER}="1"]`).forEach((overlay) => {
    overlay.remove();
  });
  document.querySelectorAll<HTMLElement>(`[${PAUSE_OVERLAY_HOST_MARKER}="1"]`).forEach((host) => {
    host.style.removeProperty("position");
    delete host.dataset.igEnhancerPauseOverlayHost;
  });
}

// ============================================================================
// Volume Management
// ============================================================================

function handleVolumeAndUI(settings: Settings): void {
  // Clear markers to allow volume re-processing on every check
  // This ensures volume persists when scrolling back to previous videos
  clearVideoMarkers();
  
  volumeModule.applyVolumeMemory();
  volumeModule.enforceActiveVideoVolume();
  syncPauseOverlays(settings);

  if (settings.enabled && settings.enableVideoControls) {
    hideNativeVolumeUiForActiveVideo();
    moveNativeTaggedPeopleButtonForActiveVideo();
  } else {
    restoreNativeVolumeUi();
    restoreNativeTaggedPeopleButtonPosition();
  }
}

// ============================================================================
// PUBLIC API - Event-Driven Video Controls Management
// ============================================================================

/**
 * Initialize video controls observer
 * Sets up observers and event listeners for video playback and DOM changes
 */
export function initialize(settings: Settings): void {
  console.log(`${LOG} video-observer: initialize`);
  currentSettings = settings;
  
  // Render controls UI
  videoControls.renderControls(settings);
  
  // Initial volume setup
  handleVolumeAndUI(settings);
  
  // Setup observers for new videos
  setupVideoObserver(settings);
  
  // Listen for play/pause events
  document.addEventListener("play", () => handleVolumeAndUI(currentSettings || settings), true);
  document.addEventListener("pause", () => handleVolumeAndUI(currentSettings || settings), true);
  
  // Listen for loadedmetadata to apply volume to newly loaded videos
  document.addEventListener("loadedmetadata", () => handleVolumeAndUI(currentSettings || settings), true);
  
  // Listen for custom video-appeared event from hijack script
  document.addEventListener("ig-enhancer:video-appeared", () => {
    handleVolumeAndUI(currentSettings || settings);
  }, true);
  
  syncVolumeEnforceLoop(settings);
}

function syncVolumeEnforceLoop(settings: Settings): void {
  if (volumeEnforceInterval) {
    window.clearInterval(volumeEnforceInterval);
    volumeEnforceInterval = 0;
  }

  if (!settings.enabled || !settings.rememberVideoVolume) {
    return;
  }

  volumeEnforceInterval = window.setInterval(() => {
    if (document.visibilityState !== "visible") return;
    volumeModule.applyVolumeMemory();
  }, 450);
}

/**
 * Setup persistent video observer
 * Responds to new videos appearing in the DOM
 */
function setupVideoObserver(settings: Settings): void {
  if (videoObserver) videoObserver.disconnect();

  videoObserver = new MutationObserver(() => {
    if (videoMutationRaf) return;
    videoMutationRaf = window.requestAnimationFrame(() => {
      videoMutationRaf = 0;
      // Handle volume and UI when DOM changes (e.g., new posts loaded)
      handleVolumeAndUI(currentSettings || settings);
    });
  });

  videoObserver.observe(document.body, {
    childList: true,
    subtree: true,
  });

  console.log(`${LOG} Video observer started`);
}

/**
 * Remove volume processing markers to allow re-processing on each volume change
 */
function clearVideoMarkers(): void {
  document.querySelectorAll<HTMLVideoElement>('video').forEach((video) => {
    delete video.dataset.igEnhancerVolumeProcessed;
  });
}

/**
 * Update video controls based on new settings
 */
export function updateSettings(settings: Settings): void {
  currentSettings = settings;
  syncVolumeEnforceLoop(settings);
  videoControls.renderControls(settings);
  handleVolumeAndUI(settings);
}

/**
 * Cleanup observers and event listeners
 */
export function cleanup(): void {
  if (volumeEnforceInterval) {
    window.clearInterval(volumeEnforceInterval);
    volumeEnforceInterval = 0;
  }
  if (videoMutationRaf) {
    window.cancelAnimationFrame(videoMutationRaf);
    videoMutationRaf = 0;
  }
  if (videoObserver) {
    videoObserver.disconnect();
    videoObserver = null;
  }
  
  document.removeEventListener("play", () => handleVolumeAndUI(currentSettings!), true);
  document.removeEventListener("pause", () => handleVolumeAndUI(currentSettings!), true);
  
  restoreNativeVolumeUi();
  restoreNativeTaggedPeopleButtonPosition();
  cleanupPauseOverlays();
  
  videoControls.cleanup();
  console.log(`${LOG} video-observer: cleaned up`);
}
