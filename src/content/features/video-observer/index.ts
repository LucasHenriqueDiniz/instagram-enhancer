import { Settings } from "../../../lib/types";
import * as videoControls from "../video-controls";
import * as volumeModule from "../volume";
import { activeVideo, controlsHostForVideo } from "../../lib/dom-utils";

const LOG = "[Instagram Enhancer]";

// Selectors
const TAGS_SVG_PATH_SELECTOR = "path[d*='M15.5']";
const NATIVE_VOLUME_SLIDER_MARKER = "data-ig-enhancer-native-volume-hidden";
const TAGS_MOVED_MARKER = "data-ig-enhancer-tags-moved";

let videoObserver: MutationObserver | null = null;
let currentSettings: Settings | null = null;

// ============================================================================
// Video UI Manipulation
// ============================================================================

function isNativeVolumeSlider(slider: HTMLElement): boolean {
  const label = slider.getAttribute("aria-label")?.toLowerCase() || "";
  return label.includes("volume");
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

// ============================================================================
// Volume Management
// ============================================================================

function handleVolumeAndUI(settings: Settings): void {
  volumeModule.applyVolumeMemory();
  volumeModule.enforceActiveVideoVolume();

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
}

/**
 * Setup persistent video observer
 * Responds to new videos appearing in the DOM
 */
function setupVideoObserver(settings: Settings): void {
  if (videoObserver) videoObserver.disconnect();

  videoObserver = new MutationObserver(() => {
    // Handle volume and UI when DOM changes (e.g., new posts loaded)
    handleVolumeAndUI(currentSettings || settings);
  });

  videoObserver.observe(document.body, {
    childList: true,
    subtree: true,
  });

  console.log(`${LOG} Video observer started`);
}

/**
 * Update video controls based on new settings
 */
export function updateSettings(settings: Settings): void {
  currentSettings = settings;
  videoControls.renderControls(settings);
  handleVolumeAndUI(settings);
}

/**
 * Cleanup observers and event listeners
 */
export function cleanup(): void {
  if (videoObserver) {
    videoObserver.disconnect();
    videoObserver = null;
  }
  
  document.removeEventListener("play", () => handleVolumeAndUI(currentSettings!), true);
  document.removeEventListener("pause", () => handleVolumeAndUI(currentSettings!), true);
  
  restoreNativeVolumeUi();
  restoreNativeTaggedPeopleButtonPosition();
  
  videoControls.cleanup();
  console.log(`${LOG} video-observer: cleaned up`);
}
