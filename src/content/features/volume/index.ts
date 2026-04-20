/**
 * Volume Management Module
 * 
 * Handles:
 * - Volume memory (saving/restoring user volume preferences across videos)
 * - Anti-mute protection (prevents Instagram from auto-muting videos)
 * - Resume on return (auto-plays videos when user returns to tab)
 * - User intent tracking (respects user volume/pause gestures)
 */

import * as domUtils from "../../lib/dom-utils";
import type { Settings } from "../../../lib/types";

// Interface for volume state stored in main.ts
export interface VolumeState {
  lastVolume: number;
  lastMuted: boolean;
  volumeSaveTimer: number;
  enforcingVolume: boolean;
  userVolumeIntentUntil: number;
  userPauseIntentUntil: number;
  shouldResumeVideoOnReturn: boolean;
  resumeRetryTimer: number;
  wasPlayingBeforeHide: boolean;
  hasUserGesture: boolean;
}

// State reference (set during initialization)
let state: VolumeState | null = null;
let settings: Settings | null = null;
let saveVolumeCallback: ((volume: number, muted: boolean) => void) | null = null;

/**
 * Safely play a video (bypasses hijack restrictions for extension-initiated playback)
 */
export function safePlay(video: HTMLVideoElement): void {
  const win = window as any;
  if (win._igEnhancerAllowedPlay) {
    win._igEnhancerAllowedPlay(video);
  }
  void video.play().catch(() => {
    // ignore autoplay policy errors
  });
}

/**
 * Find a video to resume (current active or first visible)
 */
export function resumeTargetVideo(): HTMLVideoElement | null {
  const current = domUtils.activeVideo();
  if (current) return current;
  const videos = Array.from(document.querySelectorAll<HTMLVideoElement>("video"));
  return videos.find((video) => domUtils.isVisible(video)) || videos[0] || null;
}

/**
 * Mark that user just adjusted volume (don't anti-mute for a bit)
 */
export function markUserVolumeIntent(): void {
  if (!state) return;
  state.userVolumeIntentUntil = Date.now() + 1200;
}

/**
 * Check if user recently adjusted volume
 */
export function isUserVolumeIntentRecent(): boolean {
  if (!state) return false;
  return Date.now() <= state.userVolumeIntentUntil;
}

/**
 * Mark that user just paused (don't auto-resume immediately)
 */
export function markUserPauseIntent(): void {
  if (!state) return;
  state.userPauseIntentUntil = Date.now() + 1200;
}

/**
 * Check if user recently paused
 */
export function isUserPauseIntentRecent(): boolean {
  if (!state) return false;
  return Date.now() <= state.userPauseIntentUntil;
}

/**
 * Setup volume memory event listener
 * Saves volume when video volume changes, detects and prevents auto-mute
 */
export function setupVolumeMemory(): void {
  if (!state || !settings) return;
  
  document.addEventListener(
    "volumechange",
    (event) => {
      if (!settings?.enabled || !settings.rememberVideoVolume) return;
      const target = event.target;
      if (!(target instanceof HTMLVideoElement) || !state) return;

      if (state.enforcingVolume) return;

      const active = domUtils.activeVideo();
      const isPrimaryVideo = Boolean(active && target === active);
      const userIntent = isUserVolumeIntentRecent();

      // Ignore background/preloaded reels changing their own volume.
      // Persist only from the currently active video (or explicit user action).
      if (!isPrimaryVideo && !userIntent) {
        return;
      }

      // Detect suspicious auto-mute (Instagram trying to mute on unmuted video)
      const suspiciousAutoMute =
        !userIntent &&
        target.muted &&
        target.volume === 0 &&
        state.lastVolume > 0 &&
        state.lastMuted === false;

      if (suspiciousAutoMute) {
        reinforceVideoVolume(target);
        return;
      }

      // Ignore non-user mute toggles from the active reel when volume is still > 0.
      // Instagram sometimes toggles muted during reel switches.
      const suspiciousMuteToggle =
        !userIntent &&
        isPrimaryVideo &&
        target.muted &&
        target.volume > 0.01 &&
        state.lastMuted === false;

      if (suspiciousMuteToggle) {
        reinforceVideoVolume(target);
        return;
      }

      // Save user's volume preference
      state.lastVolume = target.volume;
      state.lastMuted = target.muted;
      window.clearTimeout(state.volumeSaveTimer);
      state.volumeSaveTimer = window.setTimeout(() => {
        if (saveVolumeCallback && state) {
          saveVolumeCallback(state.lastVolume, state.lastMuted);
        }
      }, 250);
    },
    true
  );
}

/**
 * Apply saved volume to videos when they load
 */
export function applyVolumeMemory(): void {
  if (!state || !settings?.enabled || !settings.rememberVideoVolume) return;
  const videos = Array.from(document.querySelectorAll<HTMLVideoElement>("video"));
  videos.forEach((video) => {
    // Apply volume to ALL videos - this is GLOBAL volume, not per-video
    video.volume = state!.lastVolume;
    video.muted = state!.lastMuted;
  });
}

/**
 * Re-enforce volume on active video (handles Instagram trying to change it)
 */
export function enforceActiveVideoVolume(): void {
  if (!state || !settings?.enabled || !settings.rememberVideoVolume) return;
  const video = domUtils.activeVideo();
  if (!video) return;
  reinforceVideoVolume(video);
}

/**
 * Force video to use saved volume preference with retries
 */
export function reinforceVideoVolume(video: HTMLVideoElement, attempts = 4): void {
  if (!state || !settings?.enabled || !settings.rememberVideoVolume) return;
  const expectedVolume = Math.max(0, Math.min(1, state.lastVolume));
  state.enforcingVolume = true;
  if (Math.abs(video.volume - expectedVolume) > 0.02) {
    video.volume = expectedVolume;
  }
  // Always enforce the muted state to match saved preference
  if (video.muted !== state.lastMuted) {
    video.muted = state.lastMuted;
  }
  window.setTimeout(() => {
    if (state) state.enforcingVolume = false;
  }, 0);

  // Retry if still wrong (Instagram may fight back)
  if (attempts > 1) {
    window.setTimeout(() => {
      if (!video.isConnected || !state) return;
      const stillWrong = Math.abs(video.volume - expectedVolume) > 0.02 || video.muted !== state.lastMuted;
      if (stillWrong) reinforceVideoVolume(video, attempts - 1);
    }, 180);
  }
}

/**
 * Start retrying resume of active video (called after focus return)
 */
export function startResumeRetry(): void {
  if (!state || !settings) return;
  window.clearInterval(state.resumeRetryTimer);
  if (!settings.enabled || settings.pauseVideoWhenLeaveWindow || !state.wasPlayingBeforeHide) return;

  let attempts = 0;
  state.resumeRetryTimer = window.setInterval(() => {
    if (!state) return;
    attempts += 1;
    const video = resumeTargetVideo();
    if (video && video.paused) {
      safePlay(video);
    }
    enforceActiveVideoVolume();

    if (attempts >= 12 || (video && !video.paused)) {
      if (state) {
        window.clearInterval(state.resumeRetryTimer);
        state.resumeRetryTimer = 0;
        state.wasPlayingBeforeHide = false;
      }
    }
  }, 180);
}

/**
 * Setup window focus/blur listeners for pause on leave
 */
export function setupWindowBehavior(
  activeVideoFn: () => HTMLVideoElement | null,
  anyVideoWasPlayingFn: () => boolean,
  getLastPlaybackActivityAt: () => number
): void {
  if (!state || !settings) return;
  
  const handleLeaveWindow = () => {
    if (!state || !settings?.enabled) return;
    window.clearInterval(state.resumeRetryTimer);
    state.resumeRetryTimer = 0;
    state.wasPlayingBeforeHide = anyVideoWasPlayingFn();

    if (settings.pauseVideoWhenLeaveWindow) {
      const video = activeVideoFn();
      if (video && !video.paused) {
        video.pause();
      }
      state.shouldResumeVideoOnReturn = false;
      state.wasPlayingBeforeHide = false;
      return;
    }

    state.shouldResumeVideoOnReturn = state.wasPlayingBeforeHide;
  };

   const handleReturnToWindow = () => {
     if (!state || !settings?.enabled) return;
     enforceActiveVideoVolume();
     if (settings.pauseVideoWhenLeaveWindow) return;
     if (!state.shouldResumeVideoOnReturn && !state.wasPlayingBeforeHide) return;

     const video = resumeTargetVideo();
     state.shouldResumeVideoOnReturn = false;
     if (video && video.paused) {
       safePlay(video);
     }
     startResumeRetry();
   };

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      handleLeaveWindow();
      return;
    }
    handleReturnToWindow();
  });

  window.addEventListener("blur", handleLeaveWindow);
  window.addEventListener("focus", handleReturnToWindow);
}

/**
 * Initialize volume module with state and callbacks
 */
export function initialize(
  volumeState: VolumeState,
  newSettings: Settings,
  saveVolumeFn: (volume: number, muted: boolean) => void
): void {
  state = volumeState;
  settings = newSettings;
  saveVolumeCallback = saveVolumeFn;
}

/**
 * Cleanup resources when feature is disabled
 */
export function cleanup(): void {
  if (!state) return;
  window.clearTimeout(state.volumeSaveTimer);
  window.clearInterval(state.resumeRetryTimer);
  state.volumeSaveTimer = 0;
  state.resumeRetryTimer = 0;
}
