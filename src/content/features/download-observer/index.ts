import { Settings } from "../../../lib/types";
import * as downloadButtons from "../download-buttons";

const LOG = "[Instagram Enhancer]";

let downloadButtonsObserver: MutationObserver | null = null;

/**
 * Initialize download buttons observer
 * Responds to new posts/stories being added to the DOM
 */
export function initialize(settings: Settings): void {
  console.log(`${LOG} download-observer: initialize`);
  setupDownloadButtons(settings);
}

/**
 * Setup persistent download buttons observer
 * Creates new buttons when new posts appear
 */
function setupDownloadButtons(settings: Settings): void {
  if (!settings.enabled) {
    if (downloadButtonsObserver) {
      downloadButtonsObserver.disconnect();
      downloadButtonsObserver = null;
    }
    downloadButtons.cleanup();
    return;
  }

  // Initial run to add buttons to existing posts
  downloadButtons.run(settings);

  if (downloadButtonsObserver) downloadButtonsObserver.disconnect();

  // Observe for new posts
  downloadButtonsObserver = new MutationObserver((mutations) => {
    // Debounce multiple mutations in quick succession
    downloadButtons.run(settings);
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
  setupDownloadButtons(settings);
}

/**
 * Cleanup observer
 */
export function cleanup(): void {
  if (downloadButtonsObserver) {
    downloadButtonsObserver.disconnect();
    downloadButtonsObserver = null;
  }
  downloadButtons.cleanup();
  console.log(`${LOG} download-observer: cleaned up`);
}
