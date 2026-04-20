/**
 * Instagram Video Control Interceptor
 * 
 * Runs in page context BEFORE Instagram's React loads.
 * Uses a conservative strategy to avoid breaking feed playback:
 * - Blocks only autoloop listener wiring (ended)
 * - Keeps normal playback pipeline untouched
 * - Improves click-to-toggle by resolving video from pointer position
 */

(() => {
  'use strict';

  const win = window as Window & {
    markListenerAsSafe?: (listener: EventListener) => EventListener;
    _igEnhancerAllowedPlay?: (video: HTMLVideoElement) => void;
  };

  // Store original methods before patching
  const originalAddEventListener = HTMLMediaElement.prototype.addEventListener;
  const originalPlay = HTMLMediaElement.prototype.play;

  const processedVideos = new WeakSet<HTMLVideoElement>();

  // List of dangerous listener types that Instagram uses for autoplay/autoloop
  const DANGEROUS_LISTENERS = new Set(["ended"]);

  /**
   * Check if a listener function came from our extension
   */
  function isExtensionListener(listener: any): boolean {
    return listener?._igEnhancerListener === true;
  }

  /**
   * Intercept addEventListener to block Instagram's autoplay/autoloop
   */
  HTMLMediaElement.prototype.addEventListener = function(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: AddEventListenerOptions | boolean
  ) {
    const video = this;

    // Allow extension listeners
    if (isExtensionListener(listener)) {
      return originalAddEventListener.call(video, type, listener, options);
    }

    // Block dangerous listener types on video elements
    if (video instanceof HTMLVideoElement && DANGEROUS_LISTENERS.has(type)) {
      console.log(`[IG Enhancer] Blocked "${type}" listener on <video>`);
      return; // Silently ignore Instagram's autoplay/autoloop listeners
    }

    // Allow safe listeners (loadstart, loadeddata, seeking, etc.)
    return originalAddEventListener.call(video, type, listener, options);
  };

  function isInteractiveTarget(target: HTMLElement): boolean {
    return Boolean(
      target.closest(
        "a,input,textarea,select,label,[contenteditable='true'],[data-ctrl],#ig-enhancer-controls"
      )
    );
  }

  function isVisible(video: HTMLVideoElement): boolean {
    const rect = video.getBoundingClientRect();
    if (rect.width < 24 || rect.height < 24) return false;
    const style = window.getComputedStyle(video);
    return style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
  }

  function isPointInsideVideo(event: MouseEvent, video: HTMLVideoElement): boolean {
    const rect = video.getBoundingClientRect();
    return (
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom
    );
  }

  function resolveVideoFromClick(event: MouseEvent): HTMLVideoElement | null {
    const path = event.composedPath();
    for (const node of path) {
      if (node instanceof HTMLVideoElement && isVisible(node) && isPointInsideVideo(event, node)) {
        return node;
      }
    }

    const pointEls = document.elementsFromPoint(event.clientX, event.clientY);
    for (const el of pointEls) {
      if (el instanceof HTMLVideoElement && isVisible(el) && isPointInsideVideo(event, el)) {
        return el;
      }
    }

    // Fallback for Instagram overlays that sit above the video
    let best: HTMLVideoElement | null = null;
    let bestArea = Number.POSITIVE_INFINITY;
    const targetEl = event.target instanceof HTMLElement ? event.target : null;
    const targetArticle = targetEl?.closest("article");

    document.querySelectorAll<HTMLVideoElement>("video").forEach((video) => {
      if (!isVisible(video) || !isPointInsideVideo(event, video)) return;
      if (targetArticle && video.closest("article") !== targetArticle) return;
      const rect = video.getBoundingClientRect();
      const area = rect.width * rect.height;
      if (area < bestArea) {
        best = video;
        bestArea = area;
      }
    });

    if (best) return best;

    return null;
  }

  function safePlay(video: HTMLVideoElement): void {
    void originalPlay.call(video).catch(() => {
      // ignore autoplay policy and transient errors
    });
  }

  /**
   * Handle click to allow user to play paused videos
   */
  document.addEventListener("click", (event: Event) => {
    const mouseEvent = event as MouseEvent;
    if (mouseEvent.button !== 0) return;
    if (mouseEvent.defaultPrevented) return;
    if (mouseEvent.ctrlKey || mouseEvent.metaKey || mouseEvent.shiftKey || mouseEvent.altKey) return;

    const target = event.target as HTMLElement | null;
    if (!target) return;
    if (isInteractiveTarget(target)) return;

    const video = resolveVideoFromClick(mouseEvent);
    if (!video) return;

    if (video.paused) {
      if (video.ended || (Number.isFinite(video.duration) && video.currentTime >= Math.max(0, video.duration - 0.05))) {
        try {
          video.currentTime = 0;
        } catch {
          // ignore seek errors
        }
      }
      safePlay(video);
      return;
    }
    video.pause();
  }, { capture: true });

  /**
   * Monitor for new video elements and:
   * Dispatch custom event for extension
   */
  const videoObserver = new MutationObserver(() => {
    document.querySelectorAll<HTMLVideoElement>("video").forEach((video) => {
      if (processedVideos.has(video)) return;

      processedVideos.add(video);

      video.loop = false;

      // Dispatch event for extension to handle volume setup
      video.dispatchEvent(new CustomEvent("ig-enhancer:video-appeared", { detail: { video } }));

      console.log("[IG Enhancer] Detected new video element");
    });
  });

  videoObserver.observe(document.body, {
    childList: true,
    subtree: true,
  });

  /**
   * Mark listeners added by extension as safe
   */
  win.markListenerAsSafe = function(listener: EventListener): EventListener {
    (listener as any)._igEnhancerListener = true;
    return listener;
  };

  /**
   * Backward-compatible helper used by content script safePlay
   */
  win._igEnhancerAllowedPlay = function(video: HTMLVideoElement): void {
    safePlay(video);
  };

  console.log('[IG Enhancer] Video hijack loaded - Instagram video controls neutralized');
})();
