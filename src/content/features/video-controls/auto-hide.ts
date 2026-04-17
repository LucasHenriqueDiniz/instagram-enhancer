/**
 * Video Controls Auto-Hide Feature
 * Automatically hides controls after inactivity
 */

import * as selectors from "../../lib/selectors";
import { setVolumePopoverOpen } from "./controls";

let controlsHideTimer = 0;
let controlsHostBound: HTMLElement | null = null;

/**
 * Start auto-hide timer for controls
 */
export function startControlsAutoHide(box: HTMLDivElement): void {
  box.classList.remove("ig-minimized");

  // Blur volume input if focused
  const active = document.activeElement as HTMLElement | null;
  if (active && active.closest('[data-ctrl="vol-wrap"]')) {
    active.blur();
  }

  setVolumePopoverOpen(box, false);
  window.clearTimeout(controlsHideTimer);

  controlsHideTimer = window.setTimeout(() => {
    box.classList.add("ig-minimized");
    setVolumePopoverOpen(box, false);
    controlsHideTimer = 0;
  }, 1600);
}

/**
 * Bind controls to host element for activity tracking
 */
export function bindControlsHostActivity(box: HTMLDivElement, host: HTMLElement): void {
  const onActivity = () => onControlsActivity();

  // Remove listener from previous host if different
  if (controlsHostBound && controlsHostBound !== host) {
    controlsHostBound.removeEventListener("mousemove", onActivity);
  }

  // Add listener to new host if not already bound
  if (controlsHostBound !== host) {
    host.addEventListener("mousemove", onActivity);
    controlsHostBound = host;
  }

  // Mark controls as having activity listener
  if (box.dataset.activityBound !== "1") {
    box.addEventListener("mousemove", onActivity);
    box.dataset.activityBound = "1";
  }
}

/**
 * Handle controls activity (restart auto-hide timer)
 */
function onControlsActivity(): void {
  const box = document.getElementById(selectors.CONTROLS_ID) as HTMLDivElement | null;
  if (!box || box.style.display === "none") return;
  startControlsAutoHide(box);
}

/**
 * Clear all timers and cleanup
 */
export function cleanup(): void {
  window.clearTimeout(controlsHideTimer);
  controlsHideTimer = 0;
  controlsHostBound = null;
}
