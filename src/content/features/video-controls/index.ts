/**
 * Video Controls Feature Module
 * Renders and manages custom video player controls
 */

import type { Settings } from "../../../lib/types";
import * as domUtils from "../../lib/dom-utils";
import * as uiUtils from "../../lib/ui-utils";
import * as controls from "./controls";
import * as autoHide from "./auto-hide";

/**
 * Render controls for active video based on settings and context
 */
export function renderControls(settings: Settings): void {
  const box = controls.ensureControls();
  const wasHidden = box.style.display === "none" || window.getComputedStyle(box).display === "none";

  // Determine if controls should be visible
  const visibleByContext =
    (domUtils.isFeedView() && settings.showMediaBarOnFeed) ||
    (domUtils.isStoriesView() && settings.showMediaBarOnStories) ||
    (domUtils.isPostView() && settings.showMediaBarOnPosts);

  // Hide controls if feature disabled or not visible in context
  if (!settings.enabled || !settings.enableVideoControls || !visibleByContext) {
    controls.setVolumePopoverOpen(box, false);
    box.style.display = "none";
    return;
  }

  // Get active video
  const video = domUtils.activeVideo();
  if (!video) {
    controls.setVolumePopoverOpen(box, false);
    box.style.display = "none";
    return;
  }

  // Setup controls positioning
  const host = domUtils.controlsHostForVideo(video);
  if (window.getComputedStyle(host).position === "static") {
    host.style.position = "relative";
  }

  // Move controls to correct host
  if (box.parentElement !== host) {
    host.appendChild(box);
  }

  // Bind activity tracking
  autoHide.bindControlsHostActivity(box, host);

  // Show and style controls
  box.style.display = "inline-flex";
  box.style.color = uiUtils.currentIconColor();
  box.classList.toggle("ig-hide-fullscreen", !settings.showFullscreenButton);

  // Track previous state
  const wasPaused = box.dataset.wasPaused === "1";
  box.dataset.wasPaused = video.paused ? "1" : "0";

  // Update control elements
  updateControlElements(box, video);

  // Handle auto-hide
  if (!video.paused && (wasHidden || wasPaused)) {
    autoHide.startControlsAutoHide(box);
  } else if (video.paused) {
    box.classList.remove("ig-minimized");
  }
}

/**
 * Update control elements (buttons, sliders, etc.)
 */
function updateControlElements(box: HTMLDivElement, video: HTMLVideoElement): void {
  const toggle = box.querySelector<HTMLButtonElement>('button[data-ctrl="toggle"]');
  const sound = box.querySelector<HTMLButtonElement>('button[data-ctrl="sound"]');
  const vol = box.querySelector<HTMLInputElement>('input[data-ctrl="vol"]');
  const seek = box.querySelector<HTMLInputElement>('input[data-ctrl="seek"]');

  // Update play/pause button
  if (toggle) {
    toggle.innerHTML = video.paused ? uiUtils.iconMarkup("play", 16) : uiUtils.iconMarkup("pause", 16);
  }

  // Update volume icon
  if (sound) {
    const level = video.muted || video.volume === 0 ? "off" : video.volume < 0.34 ? "low" : video.volume < 0.67 ? "mid" : "high";
    sound.innerHTML = uiUtils.volumeSvg(level);
  }

  // Update volume slider
  if (vol) {
    vol.value = String(video.muted ? 0 : video.volume);
  }

  // Update progress slider
  if (seek) {
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const pct = duration > 0 ? (video.currentTime / duration) * 100 : 0;
    seek.value = String(pct);
  }
}

/**
 * Cleanup resources when feature is disabled
 */
export function cleanup(): void {
  autoHide.cleanup();
  // Remove controls from DOM if needed
  const box = document.getElementById("ig-enhancer-controls");
  if (box) {
    box.style.display = "none";
  }
}
