import type { Settings } from "./types";

export const DEFAULT_SETTINGS: Settings = {
   enabled: true,
   showDownloadButton: false,
   showDownloadButtonForVideos: false,
   showDownloadButtonForImages: false,
   showDownloadButtonForStories: false,
   showOpenButton: false,
   enableVideoControls: false,
   showMediaBarOnFeed: false,
   showMediaBarOnStories: false,
   showMediaBarOnPosts: false,
   showFullscreenButton: false,
   rememberVideoVolume: true,
   pauseVideoWhenLeaveWindow: true,
   enableAutoloop: true,
   hideSponsored: false,
   hideAds: false,
   showProfileExportShortcut: false,
   exportRiskConsent: false,
   exportMinDelayMs: 1200,
   language: "auto",
   // Bem-estar - Reels & Stories
   hideReels: false,
   hideExplore: false,
   hideStories: false,
   hideStoriesMainPage: false,
   // Bem-estar - Privacy & Reduction
    hideVanityMetrics: false,
     hideComments: false,
     hideNotes: false,
     hideThreadsButton: false,
      // Bem-estar - Display
      grayscaleMode: false,
      squareShape: false,
      centerFeedLayout: false,
      hideSidebarSuggestions: false,
      hideMessagesOverlay: false,
       hideMetaMenuButton: false,
       showSidebarAvatarPreview: false,
       hideFloatingRepost: false,
      // Home - Privacy
      hideMessagesSeenStatus: false,
      // UI Theme
      uiTheme: "auto",
      // DEV tools
      improvePerformance: false,
    };

export async function getSettings(): Promise<Settings> {
   const data = await chrome.storage.sync.get(DEFAULT_SETTINGS);
   const hideAds = Boolean(data.hideAds || data.hideSponsored);
   return {
     enabled: Boolean(data.enabled),
     showDownloadButton: Boolean(data.showDownloadButton),
     showDownloadButtonForVideos: Boolean(data.showDownloadButtonForVideos),
     showDownloadButtonForImages: Boolean(data.showDownloadButtonForImages),
     showDownloadButtonForStories: Boolean(data.showDownloadButtonForStories),
     showOpenButton: Boolean(data.showOpenButton),
     enableVideoControls: Boolean(data.enableVideoControls),
     showMediaBarOnFeed: Boolean(data.showMediaBarOnFeed),
     showMediaBarOnStories: Boolean(data.showMediaBarOnStories),
     showMediaBarOnPosts: Boolean(data.showMediaBarOnPosts),
     showFullscreenButton: Boolean(data.showFullscreenButton),
      rememberVideoVolume: Boolean(data.rememberVideoVolume),
      pauseVideoWhenLeaveWindow: Boolean(data.pauseVideoWhenLeaveWindow),
      enableAutoloop: Boolean(data.enableAutoloop),
      hideSponsored: hideAds,
      hideAds,
     showProfileExportShortcut: Boolean(data.showProfileExportShortcut),
     exportRiskConsent: Boolean(data.exportRiskConsent),
     exportMinDelayMs:
       typeof data.exportMinDelayMs === "number" && Number.isFinite(data.exportMinDelayMs)
         ? Math.max(1200, Math.min(15000, Math.floor(data.exportMinDelayMs)))
         : 1200,
     language:
       data.language === "en" ||
       data.language === "pt_BR" ||
       data.language === "es" ||
       data.language === "fr" ||
       data.language === "de" ||
       data.language === "auto"
         ? data.language
         : "auto",
     // Bem-estar - Reels & Stories
     hideReels: Boolean(data.hideReels),
     hideExplore: Boolean(data.hideExplore),
     hideStories: Boolean(data.hideStories),
     hideStoriesMainPage: Boolean(data.hideStoriesMainPage),
      // Bem-estar - Privacy & Reduction
       hideVanityMetrics: Boolean(data.hideVanityMetrics),
       hideComments: Boolean(data.hideComments),
       hideNotes: Boolean(data.hideNotes),
       hideThreadsButton: Boolean(data.hideThreadsButton),
        // Bem-estar - Display
         grayscaleMode: Boolean(data.grayscaleMode),
        squareShape: Boolean(data.squareShape),
        centerFeedLayout: Boolean(data.centerFeedLayout),
        hideSidebarSuggestions: Boolean(data.hideSidebarSuggestions),
        hideMessagesOverlay: Boolean(data.hideMessagesOverlay),
         hideMetaMenuButton: Boolean(data.hideMetaMenuButton),
         showSidebarAvatarPreview: Boolean(data.showSidebarAvatarPreview),
         hideFloatingRepost: Boolean(data.hideFloatingRepost),
      // Home - Privacy
      hideMessagesSeenStatus: Boolean(data.hideMessagesSeenStatus),
      // UI Theme
      uiTheme:
        data.uiTheme === "light" || data.uiTheme === "dark" || data.uiTheme === "auto"
          ? data.uiTheme
          : "auto",
      // DEV tools
      improvePerformance: Boolean(data.improvePerformance),
    };
 }

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.sync.set(settings);
}

export async function patchSettings(patch: Partial<Settings>): Promise<Settings> {
  const current = await getSettings();
  const next: Settings = { ...current, ...patch };
  await saveSettings(next);
  return next;
}

export async function resetSettings(): Promise<Settings> {
  await saveSettings(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}
