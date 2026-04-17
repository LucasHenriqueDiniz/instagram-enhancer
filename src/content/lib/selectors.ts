/**
 * Central registry of CSS selectors and HTML element IDs used across the extension
 * This file serves as the single source of truth for all DOM queries
 * Benefits:
 * - Fragile selectors are in one place (easy to update when Instagram changes)
 * - Consistent naming conventions
 * - Easier testing and debugging
 */

// ============================================================================
// DOM ELEMENT IDs (for unique elements)
// ============================================================================

/** Container for custom video player controls */
export const CONTROLS_ID = "ig-enhancer-controls";
export const CONTROLS_STYLE_ID = "ig-enhancer-controls-style";

/** Toast notification container */
export const TOAST_ID = "ig-enhancer-toast";
export const TOAST_STYLE_ID = "ig-enhancer-toast-style";

/** No-pause-on-blur script patch */
export const NO_PAUSE_PATCH_SCRIPT_ID = "ig-enhancer-no-pause-patch";

/** Bookmark save button gap styling */
export const BOOKMARK_GAP_STYLE_ID = "ig-enhancer-bookmark-gap-style";

/** Main CSS styles injection point */
export const CSS_STYLE_ID = "ig-enhancer-css-styles";

// ============================================================================
// CSS SELECTORS (for querying elements)
// ============================================================================

/** Save post button - appears on posts, reels, stories */
export const SAVE_POST_SELECTOR = 'article *:not(li)>*>*>*>div:not([class])>div[role="button"]:not([style]):not([tabindex="-1"])';

/** Profile picture in header - used for profile detection */
export const PROFILE_SELECTOR = "header section svg circle";

/** Video player element */
export const VIDEO_SELECTOR = "video";

/** All video containers */
export const VIDEO_CONTAINER_SELECTOR = "[class*='VideoContainer']";

// ============================================================================
// SVG PATH SELECTORS (for icon detection)
// ============================================================================

/** Play button SVG path (exact Instagram play icon) */
export const PLAY_SVG_PATH_SELECTOR = 'path[d="M5.888 22.5a3.46 3.46 0 0 1-1.721-.46l-.003-.002a3.451 3.451 0 0 1-1.72-2.982V4.943a3.445 3.445 0 0 1 5.163-2.987l12.226 7.059a3.444 3.444 0 0 1-.001 5.967l-12.22 7.056a3.462 3.462 0 0 1-1.724.462Z"]';

/** Pause button SVG path (exact Instagram pause icon) */
export const PAUSE_SVG_PATH_SELECTOR = 'path[d="M15 1c-3.3 0-6 1.3-6 3v40c0 1.7 2.7 3 6 3s6-1.3 6-3V4c0-1.7-2.7-3-6-3zm18 0c-3.3 0-6 1.3-6 3v40c0 1.7 2.7 3 6 3s6-1.3 6-3V4c0-1.7-2.7-3-6-3z"]';

/** Tags/mention button SVG path (exact Instagram tags icon) */
export const TAGS_SVG_PATH_SELECTOR = 'path[d="M12 12c3.032 0 5.5-2.468 5.5-5.5S15.032 1 12 1a5.507 5.507 0 0 0-5.5 5.5C6.5 9.532 8.968 12 12 12Zm9.553 6.27C19.396 15.283 15.825 13.5 12 13.5c-3.824 0-7.396 1.782-9.552 4.768a2.317 2.317 0 0 0-.315 2.149 2.45 2.45 0 0 0 1.665 1.537C5.517 22.431 8.335 23 12 23c3.668 0 6.479-.565 8.19-1.04a2.464 2.464 0 0 0 1.678-1.544 2.312 2.312 0 0 0-.315-2.146Z"]';

// ============================================================================
// URL PATTERNS (for path/URL matching)
// ============================================================================

/** Matches post/reel/tv URLs: /p/abc123/ or /reel/abc123/ */
export const POST_ID_PATTERN = /^\/(p|reel|tv)\/([^/]+)\/?/;

/** Matches full Instagram post URLs */
export const POST_URL_PATTERN = /instagram\.com\/(p|reel|tv)\/[\w-]+\/?/;

/** Matches story URLs: /stories/username/123456 */
export const STORY_PATH_PATTERN = /\/stories\/[^/]+\/(\d+)/;

/** Extracts app ID from inline scripts (for GraphQL requests) */
export const APP_ID_PATTERN = /"X-IG-App-ID":"(\d+)"/;

/** Extracts story pk from JSON scripts */
export const STORY_PK_PATTERN = /"pk":"(\d+)","id":"\d+_\d+"/;

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Helper to create resilient selectors that work on multiple layouts
 * This prevents breakage when Instagram changes class names
 *
 * @example
 * // Instead of: querySelector('[class*="VideoContainer"]')
 * // Use: orSelector('[class*="VideoContainer"]', '[data-video-container]')
 */
export function orSelector(...selectors: string[]): string {
  return selectors.join(", ");
}

/**
 * Create an attribute-based selector that's more resilient than class-based
 * @example
 * ariaLabelSelector("Like") → '[aria-label*="Like"]'
 */
export function ariaLabelSelector(label: string): string {
  return `[aria-label*="${label}"]`;
}

/**
 * Create role-based selector (more resilient than class names)
 * @example
 * roleSelector("button") → '[role="button"]'
 */
export function roleSelector(role: string): string {
  return `[role="${role}"]`;
}

/**
 * Create data-attribute selector
 * @example
 * dataSelector("testid", "like-btn") → '[data-testid="like-btn"]'
 */
export function dataSelector(name: string, value?: string): string {
  return value ? `[data-${name}="${value}"]` : `[data-${name}]`;
}
