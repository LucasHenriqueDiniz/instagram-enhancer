import { applyI18n, t } from "../lib/i18n";
import { getSettings, resetSettings, saveSettings } from "../lib/storage";
import type { Settings } from "../lib/types";
import { setupTabSystem } from "../lib/tabs";

function setStatus(message: string): void {
  const status = document.getElementById("status");
  if (status) status.textContent = message;
}

async function render(): Promise<void> {
  // Setup tab system
  setupTabSystem({
    buttonSelector: "[data-tab-target]",
    panelSelector: "[data-tab-panel]"
  });

  const settings = await getSettings();
  applyI18n(document, settings.language);

  const enabled = document.getElementById("enabled") as HTMLInputElement | null;
  const showDownloadButton = document.getElementById("showDownloadButton") as HTMLInputElement | null;
  const showDownloadButtonForVideos = document.getElementById("showDownloadButtonForVideos") as HTMLInputElement | null;
  const showDownloadButtonForImages = document.getElementById("showDownloadButtonForImages") as HTMLInputElement | null;
  const showDownloadButtonForStories = document.getElementById("showDownloadButtonForStories") as HTMLInputElement | null;
  const showOpenButton = document.getElementById("showOpenButton") as HTMLInputElement | null;
  const enableVideoControls = document.getElementById("enableVideoControls") as HTMLInputElement | null;
  const showMediaBarOnFeed = document.getElementById("showMediaBarOnFeed") as HTMLInputElement | null;
  const showMediaBarOnStories = document.getElementById("showMediaBarOnStories") as HTMLInputElement | null;
  const showMediaBarOnPosts = document.getElementById("showMediaBarOnPosts") as HTMLInputElement | null;
  const showFullscreenButton = document.getElementById("showFullscreenButton") as HTMLInputElement | null;
   const rememberVideoVolume = document.getElementById("rememberVideoVolume") as HTMLInputElement | null;
    const pauseVideoWhenLeaveWindow = document.getElementById("pauseVideoWhenLeaveWindow") as HTMLInputElement | null;
    const enableAutoloop = document.getElementById("enableAutoloop") as HTMLInputElement | null;
    const hideAds = document.getElementById("hideAds") as HTMLInputElement | null;
   const showProfileExportShortcut = document.getElementById("showProfileExportShortcut") as HTMLInputElement | null;
  const exportRiskConsent = document.getElementById("exportRiskConsent") as HTMLInputElement | null;
   const exportMinDelayMs = document.getElementById("exportMinDelayMs") as HTMLInputElement | null;
  const exportDelaySlider = document.getElementById("exportDelaySlider") as HTMLInputElement | null;
  const exportDelayValue = document.getElementById("delayVal") as HTMLElement | null;
   const language = document.getElementById("language") as HTMLSelectElement | null;
   const improvePerformance = document.getElementById("improvePerformance") as HTMLInputElement | null;
   // Bem-estar
   const hideReels = document.getElementById("hideReels") as HTMLInputElement | null;
   const hideExplore = document.getElementById("hideExplore") as HTMLInputElement | null;
   const hideStories = document.getElementById("hideStories") as HTMLInputElement | null;
   const hideStoriesMainPage = document.getElementById("hideStoriesMainPage") as HTMLInputElement | null;
   const hideVanityMetrics = document.getElementById("hideVanityMetrics") as HTMLInputElement | null;
   const hideComments = document.getElementById("hideComments") as HTMLInputElement | null;
     const hideNotes = document.getElementById("hideNotes") as HTMLInputElement | null;
     const hideThreadsButton = document.getElementById("hideThreadsButton") as HTMLInputElement | null;
      const grayscaleMode = document.getElementById("grayscaleMode") as HTMLInputElement | null;
      const squareShape = document.getElementById("squareShape") as HTMLInputElement | null;
      const centerFeedLayout = document.getElementById("centerFeedLayout") as HTMLInputElement | null;
      const hideSidebarSuggestions = document.getElementById("hideSidebarSuggestions") as HTMLInputElement | null;
      const hideMessagesOverlay = document.getElementById("hideMessagesOverlay") as HTMLInputElement | null;
      const hideMetaMenuButton = document.getElementById("hideMetaMenuButton") as HTMLInputElement | null;
      const showSidebarAvatarPreview = document.getElementById("showSidebarAvatarPreview") as HTMLInputElement | null;
      const hideFloatingRepost = document.getElementById("hideFloatingRepost") as HTMLInputElement | null;
     const hideMessagesSeenStatus = document.getElementById("hideMessagesSeenStatus") as HTMLInputElement | null;

   if (enabled) enabled.checked = settings.enabled;
   if (showDownloadButton) showDownloadButton.checked = settings.showDownloadButton;
   if (showDownloadButtonForVideos) showDownloadButtonForVideos.checked = settings.showDownloadButtonForVideos;
   if (showDownloadButtonForImages) showDownloadButtonForImages.checked = settings.showDownloadButtonForImages;
   if (showDownloadButtonForStories) showDownloadButtonForStories.checked = settings.showDownloadButtonForStories;
   if (showOpenButton) showOpenButton.checked = settings.showOpenButton;
   if (enableVideoControls) enableVideoControls.checked = settings.enableVideoControls;
   if (showMediaBarOnFeed) showMediaBarOnFeed.checked = settings.showMediaBarOnFeed;
   if (showMediaBarOnStories) showMediaBarOnStories.checked = settings.showMediaBarOnStories;
   if (showMediaBarOnPosts) showMediaBarOnPosts.checked = settings.showMediaBarOnPosts;
   if (showFullscreenButton) showFullscreenButton.checked = settings.showFullscreenButton;
     if (rememberVideoVolume) rememberVideoVolume.checked = settings.rememberVideoVolume;
     if (pauseVideoWhenLeaveWindow) pauseVideoWhenLeaveWindow.checked = settings.pauseVideoWhenLeaveWindow;
     if (enableAutoloop) enableAutoloop.checked = settings.enableAutoloop;
      const adToggleValue = settings.hideAds;
      if (hideAds) hideAds.checked = adToggleValue;
    if (showProfileExportShortcut) showProfileExportShortcut.checked = settings.showProfileExportShortcut;
   if (exportRiskConsent) exportRiskConsent.checked = settings.exportRiskConsent;
   if (exportMinDelayMs) exportMinDelayMs.value = String(settings.exportMinDelayMs);
   if (exportDelaySlider) exportDelaySlider.value = String(settings.exportMinDelayMs);

  if (exportMinDelayMs && exportDelaySlider) {
      const updateSliderFill = (value: number) => {
        const pct = ((value - 1200) / (15000 - 1200)) * 100;
        exportDelaySlider.style.setProperty("--val", `${pct}%`);
        if (exportDelayValue) exportDelayValue.textContent = String(value);
      };
     updateSliderFill(settings.exportMinDelayMs);

     exportDelaySlider.addEventListener("input", () => {
       const val = Number(exportDelaySlider.value);
       exportMinDelayMs.value = String(val);
       updateSliderFill(val);
     });

     exportMinDelayMs.addEventListener("input", () => {
       const val = Math.max(1200, Math.min(15000, Number(exportMinDelayMs.value) || 1200));
       exportDelaySlider.value = String(val);
       updateSliderFill(val);
     });
   }

    if (language) language.value = settings.language;
    if (improvePerformance) improvePerformance.checked = settings.improvePerformance;

    if (hideReels) hideReels.checked = settings.hideReels;
    if (hideExplore) hideExplore.checked = settings.hideExplore;
    if (hideStories) hideStories.checked = settings.hideStories;
    if (hideStoriesMainPage) hideStoriesMainPage.checked = settings.hideStoriesMainPage;
    if (hideVanityMetrics) hideVanityMetrics.checked = settings.hideVanityMetrics;
    if (hideComments) hideComments.checked = settings.hideComments;
       if (hideNotes) hideNotes.checked = settings.hideNotes;
       if (hideThreadsButton) hideThreadsButton.checked = settings.hideThreadsButton;
      if (grayscaleMode) grayscaleMode.checked = settings.grayscaleMode;
     if (squareShape) squareShape.checked = settings.squareShape;
      if (centerFeedLayout) centerFeedLayout.checked = settings.centerFeedLayout;
      if (hideSidebarSuggestions) hideSidebarSuggestions.checked = settings.hideSidebarSuggestions;
      if (hideMessagesOverlay) hideMessagesOverlay.checked = settings.hideMessagesOverlay;
      if (hideMetaMenuButton) hideMetaMenuButton.checked = settings.hideMetaMenuButton;
      if (showSidebarAvatarPreview) showSidebarAvatarPreview.checked = settings.showSidebarAvatarPreview;
      if (hideFloatingRepost) hideFloatingRepost.checked = settings.hideFloatingRepost;
     if (hideMessagesSeenStatus) hideMessagesSeenStatus.checked = settings.hideMessagesSeenStatus;

  const saveBtn = document.getElementById("save");
  saveBtn?.addEventListener("click", async () => {
      const adToggleValue = Boolean(hideAds?.checked);

      await saveSettings({
      enabled: Boolean(enabled?.checked),
      showDownloadButton: Boolean(showDownloadButton?.checked),
      showDownloadButtonForVideos: Boolean(showDownloadButtonForVideos?.checked),
      showDownloadButtonForImages: Boolean(showDownloadButtonForImages?.checked),
      showDownloadButtonForStories: Boolean(showDownloadButtonForStories?.checked),
      showOpenButton: Boolean(showOpenButton?.checked),
      enableVideoControls: Boolean(enableVideoControls?.checked),
      showMediaBarOnFeed: Boolean(showMediaBarOnFeed?.checked),
      showMediaBarOnStories: Boolean(showMediaBarOnStories?.checked),
      showMediaBarOnPosts: Boolean(showMediaBarOnPosts?.checked),
      showFullscreenButton: Boolean(showFullscreenButton?.checked),
       rememberVideoVolume: Boolean(rememberVideoVolume?.checked),
        pauseVideoWhenLeaveWindow: Boolean(pauseVideoWhenLeaveWindow?.checked),
        enableAutoloop: Boolean(enableAutoloop?.checked),
        hideSponsored: adToggleValue,
       hideAds: adToggleValue,
       showProfileExportShortcut: Boolean(showProfileExportShortcut?.checked),
      exportRiskConsent: Boolean(exportRiskConsent?.checked),
       exportMinDelayMs: Math.max(1200, Math.min(15000, Number(exportMinDelayMs?.value || "1200") || 1200)),
        language: (language?.value as typeof settings.language) || "auto",
        improvePerformance: Boolean(improvePerformance?.checked),
         // Bem-estar
        hideReels: Boolean(hideReels?.checked),
        hideExplore: Boolean(hideExplore?.checked),
        hideStories: Boolean(hideStories?.checked),
        hideStoriesMainPage: Boolean(hideStoriesMainPage?.checked),
        hideVanityMetrics: Boolean(hideVanityMetrics?.checked),
        hideComments: Boolean(hideComments?.checked),
         hideNotes: Boolean(hideNotes?.checked),
         hideThreadsButton: Boolean(hideThreadsButton?.checked),
          grayscaleMode: Boolean(grayscaleMode?.checked),
          squareShape: Boolean(squareShape?.checked),
          centerFeedLayout: Boolean(centerFeedLayout?.checked),
          hideSidebarSuggestions: Boolean(hideSidebarSuggestions?.checked),
          hideMessagesOverlay: Boolean(hideMessagesOverlay?.checked),
          hideMetaMenuButton: Boolean(hideMetaMenuButton?.checked),
          showSidebarAvatarPreview: Boolean(showSidebarAvatarPreview?.checked),
          hideFloatingRepost: Boolean(hideFloatingRepost?.checked),
          hideMessagesSeenStatus: Boolean(hideMessagesSeenStatus?.checked),
          uiTheme: settings.uiTheme,
       });
    const savedLang = (language?.value as typeof settings.language) || "auto";
    setStatus(t("settingsSaved", savedLang) + " ✓");
    setTimeout(() => {
      setStatus(t("settingsSaved", savedLang));
    }, 2000);
  });

  const resetBtn = document.getElementById("reset");
  resetBtn?.addEventListener("click", async () => {
    const defaults = await resetSettings();
    if (enabled) enabled.checked = defaults.enabled;
    if (showDownloadButton) showDownloadButton.checked = defaults.showDownloadButton;
    if (showDownloadButtonForVideos) showDownloadButtonForVideos.checked = defaults.showDownloadButtonForVideos;
    if (showDownloadButtonForImages) showDownloadButtonForImages.checked = defaults.showDownloadButtonForImages;
    if (showDownloadButtonForStories) showDownloadButtonForStories.checked = defaults.showDownloadButtonForStories;
    if (showOpenButton) showOpenButton.checked = defaults.showOpenButton;
    if (enableVideoControls) enableVideoControls.checked = defaults.enableVideoControls;
    if (showMediaBarOnFeed) showMediaBarOnFeed.checked = defaults.showMediaBarOnFeed;
    if (showMediaBarOnStories) showMediaBarOnStories.checked = defaults.showMediaBarOnStories;
    if (showMediaBarOnPosts) showMediaBarOnPosts.checked = defaults.showMediaBarOnPosts;
    if (showFullscreenButton) showFullscreenButton.checked = defaults.showFullscreenButton;
    if (rememberVideoVolume) rememberVideoVolume.checked = defaults.rememberVideoVolume;
    if (pauseVideoWhenLeaveWindow) pauseVideoWhenLeaveWindow.checked = defaults.pauseVideoWhenLeaveWindow;
    if (hideAds) hideAds.checked = defaults.hideAds;
    if (showProfileExportShortcut) showProfileExportShortcut.checked = defaults.showProfileExportShortcut;
    if (exportRiskConsent) exportRiskConsent.checked = defaults.exportRiskConsent;
     if (exportMinDelayMs) exportMinDelayMs.value = String(defaults.exportMinDelayMs);
     if (exportDelaySlider) exportDelaySlider.value = String(defaults.exportMinDelayMs);
     if (language) language.value = defaults.language;
      if (improvePerformance) improvePerformance.checked = defaults.improvePerformance;
      if (hideReels) hideReels.checked = defaults.hideReels;
      if (hideExplore) hideExplore.checked = defaults.hideExplore;
      if (hideStories) hideStories.checked = defaults.hideStories;
      if (hideStoriesMainPage) hideStoriesMainPage.checked = defaults.hideStoriesMainPage;
      if (hideVanityMetrics) hideVanityMetrics.checked = defaults.hideVanityMetrics;
      if (hideComments) hideComments.checked = defaults.hideComments;
       if (hideNotes) hideNotes.checked = defaults.hideNotes;
       if (hideThreadsButton) hideThreadsButton.checked = defaults.hideThreadsButton;
        if (grayscaleMode) grayscaleMode.checked = defaults.grayscaleMode;
        if (squareShape) squareShape.checked = defaults.squareShape;
        if (centerFeedLayout) centerFeedLayout.checked = defaults.centerFeedLayout;
        if (hideSidebarSuggestions) hideSidebarSuggestions.checked = defaults.hideSidebarSuggestions;
        if (hideMessagesOverlay) hideMessagesOverlay.checked = defaults.hideMessagesOverlay;
        if (hideMetaMenuButton) hideMetaMenuButton.checked = defaults.hideMetaMenuButton;
        if (showSidebarAvatarPreview) showSidebarAvatarPreview.checked = defaults.showSidebarAvatarPreview;
        if (hideFloatingRepost) hideFloatingRepost.checked = defaults.hideFloatingRepost;
       if (hideMessagesSeenStatus) hideMessagesSeenStatus.checked = defaults.hideMessagesSeenStatus;
     applyI18n(document, defaults.language);
    setStatus(t("defaultsRestored", defaults.language));
  });
}

void render();
