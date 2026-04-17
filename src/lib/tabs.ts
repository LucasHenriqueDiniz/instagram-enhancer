/**
 * Reusable tab system for managing tab navigation
 * Used by both popup and options pages with different data attributes
 */

export interface TabSystemConfig {
  /** CSS selector for tab buttons */
  buttonSelector: string;
  /** CSS selector for tab panels */
  panelSelector: string;
  /** Data attribute name for button target (e.g., 'tab-target' for data-tab-target) */
  buttonDataAttr?: string;
  /** Data attribute name for panel (e.g., 'tab-panel' for data-tab-panel) */
  panelDataAttr?: string;
  /** CSS class to toggle on active button */
  activeClass?: string;
  /** Whether to activate first panel on init */
  activateFirst?: boolean;
}

/**
 * Set up a tab system that handles button clicks and panel visibility
 * Returns an activate function for programmatic tab switching
 *
 * @param config - Configuration for the tab system
 * @returns Function to activate a specific tab by name
 *
 * @example
 * // Main tabs in popup
 * const activateTab = setupTabSystem({
 *   buttonSelector: "[data-tab-target]",
 *   panelSelector: "[data-tab-panel]"
 * });
 *
 * // Export sub-tabs in popup
 * const activateExportTab = setupTabSystem({
 *   buttonSelector: "[data-export-subtab]",
 *   panelSelector: "[data-export-panel]"
 * });
 *
 * // In options page
 * setupTabSystem({
 *   buttonSelector: "[data-tab-target]",
 *   panelSelector: "[data-tab-panel]"
 * });
 */
export function setupTabSystem(config: TabSystemConfig): (target: string) => void {
  const {
    buttonSelector,
    panelSelector,
    buttonDataAttr = "tabTarget",
    panelDataAttr = "tabPanel",
    activeClass = "active",
    activateFirst = true
  } = config;

  const tabButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>(buttonSelector)
  );
  const tabPanels = Array.from(
    document.querySelectorAll<HTMLElement>(panelSelector)
  );

  // No-op if selectors don't match any elements
  if (tabButtons.length === 0 || tabPanels.length === 0) {
    return () => {};
  }

  /**
   * Activate a specific tab by name
   * Updates button active state and panel visibility
   */
  const activate = (target: string): void => {
    // Update buttons: add active class to matching button
    tabButtons.forEach((button) => {
      const buttonValue = button.dataset[buttonDataAttr];
      const isActive = buttonValue === target;
      button.classList.toggle(activeClass, isActive);
    });

    // Update panels: hide all except target panel
    tabPanels.forEach((panel) => {
      const panelValue = panel.dataset[panelDataAttr];
      panel.hidden = panelValue !== target;
    });
  };

  // Add click listeners to all buttons
  tabButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const target = button.dataset[buttonDataAttr];
      if (target) {
        activate(target);
      }
    });
  });

  // Activate first tab on initialization
  if (activateFirst) {
    const firstTarget = tabButtons[0]?.dataset[buttonDataAttr];
    if (firstTarget) {
      activate(firstTarget);
    }
  }

  return activate;
}
