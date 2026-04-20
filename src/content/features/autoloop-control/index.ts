/**
 * Autoloop Control Module
 * 
 * Handles:
 * - Preventing Instagram's native autoloop when disabled
 * - Pausing videos when they end (if autoloop is disabled)
 * - Ensuring volume persists across video changes
 */

import type { Settings } from "../../../lib/types";
import * as volumeModule from "../volume";

let currentSettings: Settings | null = null;
let trackedVideos = new WeakSet<HTMLVideoElement>();

/**
 * Mark a listener as safe for page script to allow
 */
function markListenerSafe(listener: EventListener): EventListener {
  (listener as any)._igEnhancerListener = true;
  return listener;
}

/**
 * Handle video ended event
 * If autoloop is disabled, pause the video
 * If enabled, let Instagram's autoloop run naturally
 */
function handleVideoEnded(video: HTMLVideoElement, settings: Settings): void {
  if (!settings.enabled) {
    return;
  }

  if (settings.enableAutoloop) {
    // Autoloop enabled: restart from beginning and play again.
    try {
      video.currentTime = 0;
    } catch {
      // ignore seek errors while metadata is unstable
    }
    volumeModule.safePlay(video);
    return;
  }
  
  // Autoloop is disabled: pause the video to prevent Instagram's autoloop
  if (!video.paused) {
    video.pause();
  }
}

/**
 * Setup ended event listener for a video
 */
function setupVideoEndedListener(video: HTMLVideoElement, settings: Settings): void {
  if (trackedVideos.has(video)) return;
  
  trackedVideos.add(video);
  
  const listener = markListenerSafe((event: Event) => {
    handleVideoEnded(video, settings);
  });
  
  video.addEventListener("ended", listener, { once: false, capture: true });
}

/**
 * Initialize autoloop control observer
 * Monitors for new video elements and sets up listeners
 */
export function initialize(settings: Settings): void {
  currentSettings = settings;
  
  // Setup for existing videos
  document.querySelectorAll<HTMLVideoElement>("video").forEach((video) => {
    setupVideoEndedListener(video, settings);
  });
  
  // Monitor for new videos
  const observer = new MutationObserver((mutations) => {
    if (!currentSettings) return;

    for (const mutation of mutations) {
      for (const node of Array.from(mutation.addedNodes)) {
        if (!(node instanceof HTMLElement)) continue;

        if (node.tagName === "VIDEO") {
          setupVideoEndedListener(node as HTMLVideoElement, currentSettings);
          continue;
        }

        const videos = node.querySelectorAll<HTMLVideoElement>("video");
        for (const video of Array.from(videos)) {
          setupVideoEndedListener(video, currentSettings);
        }
      }
    }
  });
  
  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });
  
  console.log("[Instagram Enhancer] Autoloop control initialized");
}

/**
 * Update settings and reapply autoloop control
 */
export function updateSettings(settings: Settings): void {
  currentSettings = settings;
}

/**
 * Cleanup observers
 */
export function cleanup(): void {
  currentSettings = null;
  trackedVideos = new WeakSet<HTMLVideoElement>();
}
