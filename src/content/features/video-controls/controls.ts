/**
 * Video Controls Feature Module
 * Renders custom playback controls for videos
 */

import * as selectors from "../../lib/selectors";
import * as domUtils from "../../lib/dom-utils";
import * as uiUtils from "../../lib/ui-utils";
import * as volumeModule from "../volume";

/**
 * Inject styles for video controls
 */
export function ensureControlsStyle(): void {
  if (document.getElementById(selectors.CONTROLS_STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = selectors.CONTROLS_STYLE_ID;
  style.textContent = `
    #${selectors.CONTROLS_ID} {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 2147483646;
      display: none;
      flex-direction: column;
      gap: 6px;
      padding: 6px 0 0;
      border-radius: 0;
      background: transparent;
      backdrop-filter: none;
      box-shadow: none;
      color: #fff;
      font: 12px/1 "Segoe UI", Tahoma, sans-serif;
      pointer-events: auto;
      transition: transform 180ms ease, opacity 180ms ease;
    }
    #${selectors.CONTROLS_ID}.ig-minimized {
      opacity: 0.78;
    }
    #${selectors.CONTROLS_ID}.ig-minimized .ig-row .ig-btn {
      display: none;
    }
    #${selectors.CONTROLS_ID}.ig-minimized .ig-volume-wrap {
      display: none;
    }
    #${selectors.CONTROLS_ID}.ig-minimized .ig-time {
      opacity: 0.8;
    }
    #${selectors.CONTROLS_ID}.ig-minimized .ig-volume-pop {
      opacity: 0;
      pointer-events: none;
    }
    #${selectors.CONTROLS_ID} .ig-progress-wrap {
      position: relative;
      display: flex;
      align-items: center;
      width: 100%;
      padding: 0;
      border-radius: 0;
      background: rgba(8, 8, 8, 0.38);
      backdrop-filter: blur(10px);
    }
    #${selectors.CONTROLS_ID} .ig-seek {
      width: 100%;
      margin: 0;
      accent-color: #fff;
      height: 4px;
    }
    #${selectors.CONTROLS_ID} .ig-preview {
      position: absolute;
      display: none;
      bottom: 18px;
      left: 0;
      transform: translateX(-50%);
      background: rgba(0, 0, 0, 0.86);
      border-radius: 6px;
      padding: 2px 6px;
      font-size: 10px;
      white-space: nowrap;
    }
    #${selectors.CONTROLS_ID} .ig-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 0 8px;
    }
    #${selectors.CONTROLS_ID} .ig-left,
    #${selectors.CONTROLS_ID} .ig-right {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    #${selectors.CONTROLS_ID} .ig-btn {
      border: 0;
      border-radius: 999px;
      background: rgba(12, 12, 12, 0.62);
      color: #fff;
      padding: 7px;
      min-width: 32px;
      min-height: 32px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    #${selectors.CONTROLS_ID} .ig-btn:hover {
      background: rgba(8, 8, 8, 0.8);
    }
    #${selectors.CONTROLS_ID} .ig-left[data-ctrl="toggle-area"] {
      cursor: pointer;
      user-select: none;
      border-radius: 999px;
      padding: 2px;
    }
    #${selectors.CONTROLS_ID} .ig-volume-wrap {
      position: relative;
      display: inline-flex;
    }
    #${selectors.CONTROLS_ID} .ig-volume-pop {
      position: absolute;
      left: 50%;
      right: auto;
      bottom: calc(100% - 2px);
      display: flex;
      opacity: 0;
      pointer-events: none;
      transform: translate(-50%, 4px);
      transition: opacity 140ms ease, transform 140ms ease;
      padding: 8px 6px;
      border-radius: 10px;
      background: rgba(7, 7, 7, 0.58);
      backdrop-filter: blur(10px);
    }
    #${selectors.CONTROLS_ID} .ig-volume-wrap.open .ig-volume-pop,
    #${selectors.CONTROLS_ID} .ig-volume-wrap:hover .ig-volume-pop,
    #${selectors.CONTROLS_ID} .ig-volume-wrap:focus-within .ig-volume-pop {
      opacity: 1;
      pointer-events: auto;
      transform: translate(-50%, 0);
    }
    #${selectors.CONTROLS_ID}.ig-hide-fullscreen button[data-ctrl="full"] {
      display: none;
    }
    #${selectors.CONTROLS_ID} .ig-volume-slider {
      width: 24px;
      height: 96px;
      margin: 0;
      accent-color: currentColor;
      writing-mode: vertical-lr;
      direction: rtl;
    }
  `;
  document.head.appendChild(style);
}

/**
 * Create or get the controls container
 */
export function ensureControls(): HTMLDivElement {
  let box = document.getElementById(selectors.CONTROLS_ID) as HTMLDivElement | null;
  if (box) return box;

  ensureControlsStyle();

  box = document.createElement("div");
  box.id = selectors.CONTROLS_ID;
  box.innerHTML = `<div class="ig-row"><div class="ig-left" data-ctrl="toggle-area"><button data-ctrl="toggle" class="ig-btn" title="Play/Pause">${uiUtils.iconMarkup("pause", 16)}</button></div><div class="ig-right"><div class="ig-volume-wrap" data-ctrl="vol-wrap"><button data-ctrl="sound" class="ig-btn" title="Volume">${uiUtils.volumeSvg("high")}</button><div class="ig-volume-pop" data-ctrl="vol-pop"><input data-ctrl="vol" class="ig-volume-slider" type="range" min="0" max="1" step="0.01" value="1"></div></div><button data-ctrl="full" class="ig-btn" title="Fullscreen">${uiUtils.iconMarkup("fullscreen", 16)}</button></div></div><div class="ig-progress-wrap"><input data-ctrl="seek" class="ig-seek" type="range" min="0" max="100" step="0.1" value="0"><span data-ctrl="preview" class="ig-preview">0:00 / 0:00</span></div>`;
  document.body.appendChild(box);

  setupVolumePopover(box);
  setupClickHandlers(box);
  setupInputHandlers(box);
  setupMouseMoveHandlers(box);

  return box;
}

/**
 * Setup volume popover interactions
 */
function setupVolumePopover(box: HTMLDivElement): void {
  const volWrap = box.querySelector<HTMLElement>('[data-ctrl="vol-wrap"]');
  if (!volWrap) return;

  let volumePopoverCloseTimer = 0;

  volWrap.addEventListener("mouseenter", () => {
    window.clearTimeout(volumePopoverCloseTimer);
    setVolumePopoverOpen(box, true);
  });

  volWrap.addEventListener("mouseleave", () => {
    scheduleVolumePopoverClose(box, 1000, (t: number) => {
      volumePopoverCloseTimer = t;
    });
  });

  volWrap.addEventListener("focusin", () => {
    window.clearTimeout(volumePopoverCloseTimer);
    setVolumePopoverOpen(box, true);
  });

  volWrap.addEventListener("focusout", () => {
    scheduleVolumePopoverClose(box, 1000, (t: number) => {
      volumePopoverCloseTimer = t;
    });
  });

  const volSlider = box.querySelector<HTMLInputElement>('input[data-ctrl="vol"]');
  if (volSlider) {
    const closeOnInteraction = () => {
      maybeCloseVolumePopover(box, 900, (t: number) => {
        volumePopoverCloseTimer = t;
      });
    };
    volSlider.addEventListener("pointerup", closeOnInteraction);
    volSlider.addEventListener("pointercancel", closeOnInteraction);
    volSlider.addEventListener("change", closeOnInteraction);
  }
}

/**
 * Setup click event handlers
 */
function setupClickHandlers(box: HTMLDivElement): void {
  box.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    const button = target.closest<HTMLButtonElement>("button[data-ctrl]");

    if (!button) {
      const toggleArea = target.closest<HTMLElement>('[data-ctrl="toggle-area"]');
      if (toggleArea) {
        toggleActiveVideoPlayback();
      }
      return;
    }

    const video = domUtils.activeVideo();
    if (!video) return;

    if (button.dataset.ctrl === "toggle") {
      toggleActiveVideoPlayback();
    } else if (button.dataset.ctrl === "sound") {
      handleSoundButtonClick(video);
    } else if (button.dataset.ctrl === "full") {
      handleFullscreenButtonClick(video);
    }
  });
}

/**
 * Setup input event handlers
 */
function setupInputHandlers(box: HTMLDivElement): void {
  let volumePopoverCloseTimer = 0;

  box.addEventListener("input", (event) => {
    const target = event.target as HTMLElement;
    const seekRange = target.closest<HTMLInputElement>('input[data-ctrl="seek"]');
    const volRange = target.closest<HTMLInputElement>('input[data-ctrl="vol"]');
    const video = domUtils.activeVideo();

    if (seekRange && video && Number.isFinite(video.duration) && video.duration > 0) {
      const pct = Number(seekRange.value);
      video.currentTime = Math.max(0, Math.min(video.duration, (pct / 100) * video.duration));
      return;
    }

    if (volRange && video) {
      window.clearTimeout(volumePopoverCloseTimer);
      setVolumePopoverOpen(box, true);
      const value = Math.max(0, Math.min(1, Number(volRange.value)));
      video.volume = value;
      video.muted = value === 0;
      scheduleVolumePopoverClose(box, 1000, (t: number) => {
        volumePopoverCloseTimer = t;
      });
    }
  });
}

/**
 * Setup mousemove handlers for preview
 */
function setupMouseMoveHandlers(box: HTMLDivElement): void {
  box.addEventListener("mousemove", (event) => {
    const target = event.target as HTMLElement;
    const seekRange = target.closest<HTMLInputElement>('input[data-ctrl="seek"]');
    if (!seekRange) return;

    const preview = box.querySelector<HTMLElement>('[data-ctrl="preview"]');
    const video = domUtils.activeVideo();

    if (!preview || !video || !Number.isFinite(video.duration) || video.duration <= 0) return;

    const rect = seekRange.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)));
    preview.style.display = "inline-block";
    preview.style.left = `${ratio * 100}%`;
    preview.textContent = `${uiUtils.fmt(video.duration * ratio)} / ${uiUtils.fmt(video.duration)}`;
  });

  box.addEventListener("mouseleave", () => {
    const preview = box.querySelector<HTMLElement>('[data-ctrl="preview"]');
    if (preview) preview.style.display = "none";
  });
}

/**
 * Toggle active video playback
 */
export function toggleActiveVideoPlayback(): void {
  const video = domUtils.activeVideo();
  if (!video) return;

  if (video.paused) {
    if (video.ended || (Number.isFinite(video.duration) && video.currentTime >= Math.max(0, video.duration - 0.05))) {
      try {
        video.currentTime = 0;
      } catch {
        // ignore seek errors
      }
    }
    volumeModule.safePlay(video);
  } else {
    video.pause();
  }
}

/**
 * Handle sound button click
 */
function handleSoundButtonClick(video: HTMLVideoElement): void {
  let lastVolume = Number(video.dataset.igEnhancerLastVolume) || 0.8;

  if (video.muted || video.volume === 0) {
    video.muted = false;
    if (video.volume <= 0.01) {
      video.volume = Math.max(0.2, Math.min(1, lastVolume));
    }
  } else {
    lastVolume = video.volume;
    video.muted = true;
  }

  video.dataset.igEnhancerLastVolume = String(lastVolume);
}

/**
 * Handle fullscreen button click
 */
function handleFullscreenButtonClick(video: HTMLVideoElement): void {
  if (document.fullscreenElement) {
    void document.exitFullscreen();
  } else {
    void (video.closest('div[role="dialog"]') || video).requestFullscreen();
  }
}

/**
 * Set volume popover open/closed state
 */
export function setVolumePopoverOpen(box: HTMLElement, open: boolean): void {
  const volWrap = box.querySelector<HTMLElement>('[data-ctrl="vol-wrap"]');
  if (!volWrap) return;
  volWrap.classList.toggle("open", open);
}

/**
 * Schedule volume popover to close
 */
function scheduleVolumePopoverClose(box: HTMLElement, delayMs = 1000, setTimer: (t: number) => void = () => {}): void {
  const timer = window.setTimeout(() => {
    setVolumePopoverOpen(box, false);
  }, delayMs);
  setTimer(timer);
}

/**
 * Maybe close volume popover if not hovered or focused
 */
function maybeCloseVolumePopover(box: HTMLElement, delayMs = 1000, setTimer: (t: number) => void = () => {}): void {
  const volWrap = box.querySelector<HTMLElement>('[data-ctrl="vol-wrap"]');
  if (!volWrap) return;

  const hasFocusWithin = volWrap.contains(document.activeElement);
  const isHovered = volWrap.matches(":hover");

  if (hasFocusWithin || isHovered) return;
  scheduleVolumePopoverClose(box, delayMs, setTimer);
}
