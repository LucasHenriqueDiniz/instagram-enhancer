import { Settings } from "../../../lib/types";

const LOG = "[IG Enhancer]";

// CSS Feature definitions
const cssStyleId = "ig-enhancer-css-styles";
const cssFeatures: Record<string, { styleId: string; cssFile: string }> = {
  // FASE 3: Hide Reels, Explore, Stories
  hideReels: { styleId: "ig-enhancer-disable-reels", cssFile: "disable_reels.css" },
  hideExplore: { styleId: "ig-enhancer-disable-explore", cssFile: "disable_explore.css" },
  hideStories: { styleId: "ig-enhancer-disable-stories", cssFile: "disable_stories.css" },
  hideStoriesMainPage: { styleId: "ig-enhancer-disable-stories-main-page", cssFile: "disable_stories_main_page.css" },
  // FASE 4: Privacy & Reduction
  hideVanityMetrics: { styleId: "ig-enhancer-hide-vanity-metrics", cssFile: "hide_vanity_metrics.css" },
  hideComments: { styleId: "ig-enhancer-disable-comments", cssFile: "disable_comments.css" },
  hideNotes: { styleId: "ig-enhancer-disable-notes", cssFile: "disable_notes.css" },
  hideThreadsButton: { styleId: "ig-enhancer-disable-threads", cssFile: "disable_threads.css" },
  // FASE 5: Display Customization
  grayscaleMode: { styleId: "ig-enhancer-grayscale", cssFile: "grayscale.css" },
  squareShape: { styleId: "ig-enhancer-square-shaped", cssFile: "square_shaped.css" },
};

// Fonts mapping
const fontFeatures: Record<string, { styleId: string; cssFile: string }> = {
  caprasimo: { styleId: "ig-enhancer-font-caprasimo", cssFile: "fonts/caprasimo.css" },
  gabarito: { styleId: "ig-enhancer-font-gabarito", cssFile: "fonts/gabarito.css" },
  inter: { styleId: "ig-enhancer-font-inter", cssFile: "fonts/inter.css" },
  merriweather: { styleId: "ig-enhancer-font-merriweather", cssFile: "fonts/merriweather.css" },
  montserrat: { styleId: "ig-enhancer-font-montserrat", cssFile: "fonts/montserrat.css" },
  noto_sans: { styleId: "ig-enhancer-font-noto-sans", cssFile: "fonts/noto_sans.css" },
  nunito: { styleId: "ig-enhancer-font-nunito", cssFile: "fonts/nunito.css" },
  pixelify: { styleId: "ig-enhancer-font-pixelify", cssFile: "fonts/pixelify.css" },
  playfair: { styleId: "ig-enhancer-font-playfair", cssFile: "fonts/playfair.css" },
  poppins: { styleId: "ig-enhancer-font-poppins", cssFile: "fonts/poppins.css" },
  roboto: { styleId: "ig-enhancer-font-roboto", cssFile: "fonts/roboto.css" },
  roboto_condensed: { styleId: "ig-enhancer-font-roboto-condensed", cssFile: "fonts/roboto_condensed.css" },
};

// Cache for loaded CSS files
const cssCache: Record<string, string> = {};

// Instagram theme color mappings
const INSTAGRAM_THEME_COLORS = {
  dark: {
    "--ig-primary-background": "12, 16, 20",
    "--ig-secondary-background": "20, 25, 31",
    "--ig-primary-text": "255, 255, 255",
    "--ig-secondary-text": "168, 168, 168",
    "--ig-elevated-background": "28, 34, 41",
    "--ig-border-color": "41, 41, 41",
    "--ig-elevated-shadow": "0, 0, 0",
  },
  light: {
    "--ig-primary-background": "255, 255, 255",
    "--ig-secondary-background": "250, 250, 250",
    "--ig-primary-text": "0, 0, 0",
    "--ig-secondary-text": "115, 115, 115",
    "--ig-elevated-background": "255, 255, 255",
    "--ig-border-color": "219, 219, 219",
    "--ig-elevated-shadow": "0, 0, 0",
  }
};

// ============================================================================
// CSS Loading & Injection
// ============================================================================

async function loadCssFile(cssFile: string): Promise<string> {
  if (cssCache[cssFile]) return cssCache[cssFile];

  try {
    // Check if chrome.runtime is available
    if (!chrome || !chrome.runtime || !chrome.runtime.getURL) {
      console.error(`${LOG} chrome.runtime not available when loading ${cssFile}`);
      return "";
    }

    const url = chrome.runtime.getURL(`src/assets/css/${cssFile}`);
    console.log(`${LOG} Loading CSS: ${url}`);
    
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.onload = () => {
        if (xhr.status === 200) {
          const content = xhr.responseText;
          cssCache[cssFile] = content;
          console.log(`${LOG} Loaded CSS: ${cssFile} (${content.length} bytes)`);
          resolve(content);
        } else {
          console.warn(`${LOG} Failed to load CSS ${cssFile}: ${xhr.status}`);
          resolve("");
        }
      };
      xhr.onerror = (error) => {
        console.error(`${LOG} Error loading CSS ${cssFile}:`, error);
        resolve("");
      };
      xhr.onabort = () => {
        console.warn(`${LOG} Aborted loading CSS ${cssFile}`);
        resolve("");
      };
      xhr.open("GET", url, true);
      xhr.send();
    });
  } catch (error) {
    console.error(`${LOG} Error loading CSS ${cssFile}:`, error);
    return "";
  }
}

function injectCssStyle(styleId: string, cssContent: string): void {
  const existing = document.getElementById(styleId);
  if (existing) {
    existing.remove();
  }
  const style = document.createElement("style");
  style.id = styleId;
  style.textContent = cssContent;
  document.head.appendChild(style);
  console.log(`${LOG} Injected style: ${styleId}`);
}

function removeCssStyle(styleId: string): void {
  const existing = document.getElementById(styleId);
  if (existing) {
    existing.remove();
    console.log(`${LOG} Removed style: ${styleId}`);
  }
}

function injectThemeVariables(theme: "light" | "dark"): void {
  // Remove existing theme style if present
  const existingStyle = document.getElementById("ig-enhancer-theme-vars");
  if (existingStyle) {
    existingStyle.remove();
  }
  
  // Create new style tag with theme variables
  const themeColors = INSTAGRAM_THEME_COLORS[theme];
  let cssContent = ":root {\n";
  
  for (const [varName, value] of Object.entries(themeColors)) {
    cssContent += `  ${varName}: ${value} !important;\n`;
  }
  
  cssContent += "}\n";
  
  // Also apply to html element specifically
  cssContent += "html {\n";
  for (const [varName, value] of Object.entries(themeColors)) {
    cssContent += `  ${varName}: ${value} !important;\n`;
  }
  cssContent += "}\n";
  
  const style = document.createElement("style");
  style.id = "ig-enhancer-theme-vars";
  style.textContent = cssContent;
  document.head.appendChild(style);
  
  console.log(`${LOG} Injected ${theme} theme variables`);
}

// ============================================================================
// Theme Preference Management
// ============================================================================

function saveInstagramThemePreference(theme: "auto" | "light" | "dark"): void {
  // Try to store theme preference in different Instagram storage locations
  try {
    // Try localStorage (most common)
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("ig_theme_preference", theme);
      localStorage.setItem("ig_dark_mode", theme === "dark" ? "1" : "0");
      console.log(`${LOG} Saved theme preference to localStorage: ${theme}`);
    }
  } catch (e) {
    console.warn(`${LOG} Could not save to localStorage:`, e);
  }

  try {
    // Try sessionStorage
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem("ig_theme_preference", theme);
      console.log(`${LOG} Saved theme preference to sessionStorage: ${theme}`);
    }
  } catch (e) {
    console.warn(`${LOG} Could not save to sessionStorage:`, e);
  }
}

function loadInstagramThemePreference(): "auto" | "light" | "dark" | null {
  // Try to restore theme preference from storage
  try {
    if (typeof localStorage !== "undefined") {
      const stored = localStorage.getItem("ig_theme_preference");
      if (stored === "light" || stored === "dark" || stored === "auto") {
        console.log(`${LOG} Loaded theme preference from localStorage: ${stored}`);
        return stored;
      }
    }
  } catch (e) {
    console.warn(`${LOG} Could not read from localStorage:`, e);
  }

  try {
    if (typeof sessionStorage !== "undefined") {
      const stored = sessionStorage.getItem("ig_theme_preference");
      if (stored === "light" || stored === "dark" || stored === "auto") {
        console.log(`${LOG} Loaded theme preference from sessionStorage: ${stored}`);
        return stored;
      }
    }
  } catch (e) {
    console.warn(`${LOG} Could not read from sessionStorage:`, e);
  }

  return null;
}

// ============================================================================
// Theme Application & Syncing
// ============================================================================

function applyInstagramTheme(theme: "auto" | "light" | "dark"): void {
  // Force Instagram to use specific theme
  const htmlEl = document.documentElement;
  
  let targetDarkMode = false;
  if (theme === "dark") {
    targetDarkMode = true;
  } else if (theme === "auto") {
    targetDarkMode = window.matchMedia("(prefers-color-scheme: dark)").matches;
  }
  
  const effectiveTheme = targetDarkMode ? "dark" : "light";
  console.log(`${LOG} Applying Instagram theme: ${effectiveTheme}`);
  
  // 1. Update classes
  if (targetDarkMode) {
    htmlEl.classList.remove("__fb-light-mode");
    htmlEl.classList.add("__fb-dark-mode");
    htmlEl.classList.add("dark_mode");
  } else {
    htmlEl.classList.remove("__fb-dark-mode");
    htmlEl.classList.add("__fb-light-mode");
    htmlEl.classList.remove("dark_mode");
  }
  
  // 2. Update color-scheme
  htmlEl.style.colorScheme = effectiveTheme;
  document.body.style.colorScheme = effectiveTheme;
  
  // 3. Inject CSS custom properties (variables)
  injectThemeVariables(effectiveTheme);
  
  // 4. Store preference
  saveInstagramThemePreference(theme);
  
  console.log(`${LOG} Theme applied successfully: ${effectiveTheme}`);
}

function syncInstagramTheme(): void {
  // Sync Instagram's dark_mode class to our extension theme setting
  // This makes the popup theme follow Instagram's chosen theme
  const observer = new MutationObserver(() => {
    const isDarkMode = document.documentElement.classList.contains("dark_mode");
    const theme = isDarkMode ? "dark" : "light";
    
    // Send message to popup to update theme
    try {
      chrome.runtime.sendMessage({ type: "INSTAGRAM_THEME_CHANGED", theme } as any);
    } catch {
      // Popup might not be open
    }
  });

  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });

  console.log(`${LOG} Instagram theme sync started`);
}

// ============================================================================
// CSS Feature Setup
// ============================================================================

async function setupCssFeatures(settings: Settings): Promise<void> {
  if (!settings.enabled) {
    console.log(`${LOG} setupCssFeatures: extension disabled`);
    return;
  }

  console.log(`${LOG} setupCssFeatures: starting`);

  // Load CSS features (not font)
  for (const [featureKey, { styleId, cssFile }] of Object.entries(cssFeatures)) {
    const isEnabled = (settings as any)[featureKey];
    console.log(`${LOG} Feature ${featureKey}: ${isEnabled ? "enabled" : "disabled"}`);
    
    if (isEnabled) {
      const cssContent = await loadCssFile(cssFile);
      if (cssContent) {
        injectCssStyle(styleId, cssContent);
      } else {
        console.warn(`${LOG} No CSS content for ${featureKey}`);
      }
    } else {
      removeCssStyle(styleId);
    }
  }

  // Load font CSS
  const currentFont = settings.font || "default";
  console.log(`${LOG} Current font: ${currentFont}`);
  
  for (const [fontKey, { styleId, cssFile }] of Object.entries(fontFeatures)) {
    if (currentFont === fontKey) {
      console.log(`${LOG} Loading font: ${fontKey}`);
      const cssContent = await loadCssFile(cssFile);
      if (cssContent) {
        injectCssStyle(styleId, cssContent);
      }
    } else {
      removeCssStyle(styleId);
    }
  }

  console.log(`${LOG} setupCssFeatures: complete`);
}

// ============================================================================
// Public API
// ============================================================================

/**
 * Initialize theme control on page load
 * - Apply saved or default theme preference
 * - Start syncing Instagram theme changes to popup
 */
export function initialize(settings: Settings): void {
  console.log(`${LOG} theme-control: initialize`);
  applyInstagramTheme(settings.uiTheme);
  syncInstagramTheme();
}

/**
 * Setup CSS features based on current settings
 * Called during bootstrap and in the polling loop
 */
export async function setupFeatures(settings: Settings): Promise<void> {
  await setupCssFeatures(settings);
}

/**
 * Apply Instagram theme (called from message handler)
 */
export function applyTheme(theme: "auto" | "light" | "dark"): void {
  applyInstagramTheme(theme);
}

/**
 * Start syncing Instagram theme changes (called during bootstrap)
 */
export function syncTheme(): void {
  syncInstagramTheme();
}
