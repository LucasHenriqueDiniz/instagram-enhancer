/**
 * Centralized tab configuration
 * Single source of truth for all pages (popup, options, etc.)
 * Defines which tabs exist and their metadata
 */

export interface TabDefinition {
  /** Unique tab identifier */
  id: string;
  /** i18n key for tab label */
  labelKey: string;
  /** SVG icon content */
  icon: string;
  /** Whether this tab should appear in popup */
  showInPopup: boolean;
  /** Whether this tab should appear in options */
  showInOptions: boolean;
  /** Order/position in navigation */
  order: number;
  /** Group/section (e.g., "Features", "General") */
  section?: string;
}

/**
 * Master list of all tabs across the application
 * Popup uses subset with showInPopup: true
 * Options uses subset with showInOptions: true
 */
export const TABS: Record<string, TabDefinition> = {
  home: {
    id: "home",
    labelKey: "tabHome",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`,
    showInPopup: true,
    showInOptions: false,
    order: 1,
    section: "Main"
  },
  
  download: {
    id: "download",
    labelKey: "tabDownload",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7,10 12,15 17,10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
    showInPopup: true,
    showInOptions: true,
    order: 2,
    section: "Features"
  },
  
  media: {
    id: "media",
    labelKey: "tabMedia",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="23,7 16,12 23,17 23,7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>`,
    showInPopup: true,
    showInOptions: true,
    order: 3,
    section: "Features"
  },
  
  wellbeing: {
    id: "wellbeing",
    labelKey: "tabWellbeing",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z"/><path d="M12 12c1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3 1.34 3 3 3z"/><path d="M12 13c-2.67 0-8 1.34-8 4v3h16v-3c0-2.66-5.33-4-8-4z"/></svg>`,
    showInPopup: true,
    showInOptions: true,
    order: 4,
    section: "Features"
  },
  
  export: {
    id: "export",
    labelKey: "tabExport",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8"/><polyline points="16,6 12,2 8,6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>`,
    showInPopup: true,
    showInOptions: true,
    order: 5,
    section: "General"
  },
  
  general: {
    id: "general",
    labelKey: "tabGeneral",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.07 4.93l-1.41 1.41M4.93 4.93l1.41 1.41M19.07 19.07l-1.41-1.41M4.93 19.07l1.41-1.41M12 2v2M12 20v2M2 12h2M20 12h2"/></svg>`,
    showInPopup: false,
    showInOptions: true,
    order: 6,
    section: "General"
  }
};

/**
 * Get tabs for a specific context (popup or options)
 * @param context - "popup" or "options"
 * @returns Sorted array of tab definitions for that context
 */
export function getTabsForContext(context: "popup" | "options"): TabDefinition[] {
  const key = context === "popup" ? "showInPopup" : "showInOptions";
  return Object.values(TABS)
    .filter(tab => tab[key as keyof TabDefinition])
    .sort((a, b) => a.order - b.order);
}

/**
 * Get grouped tabs for sidebar layout (options page)
 * @returns Tabs grouped by section with order preserved
 */
export function getGroupedTabsForOptions(): Record<string, TabDefinition[]> {
  const grouped: Record<string, TabDefinition[]> = {};
  
  getTabsForContext("options").forEach(tab => {
    const section = tab.section || "Other";
    if (!grouped[section]) {
      grouped[section] = [];
    }
    grouped[section].push(tab);
  });
  
  return grouped;
}
