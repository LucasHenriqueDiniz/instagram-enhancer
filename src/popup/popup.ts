import { applyI18n, initI18n, t } from "../lib/i18n";
import { getSettings, patchSettings } from "../lib/storage";
import type { CommentData, CommentsExportState, ExportMode, ExportStatus, Message, Settings } from "../lib/types";
import { setupTabSystem } from "../lib/tabs";
import {
  parseInstagramPostUrl,
  fetchInitialComments,
  fetchMoreComments,
  exportToJson,
  exportToCsv,
  downloadFile
} from "./comments-scraper";

const LOG = "[Instagram Enhancer]";
const EXPORT_PREFILL_KEY = "igEnhancerExportPrefill";

function setStatus(text: string): void {
  const status = document.getElementById("status");
  if (status) status.textContent = text;
}

async function getActiveTabId(): Promise<number | null> {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0]?.id ?? null;
}

async function notifyActiveTab(message: Message): Promise<void> {
  const tabId = await getActiveTabId();
  if (!tabId) return;

  try {
    await chrome.tabs.sendMessage(tabId, message);
  } catch {
    console.log(`${LOG} active tab without content script`);
  }
}

async function askActiveTab(message: Message): Promise<any> {
  const tabId = await getActiveTabId();
  if (!tabId) return { ok: false, error: "No active tab" };
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch {
    return { ok: false, error: "Open an Instagram tab first" };
  }
}

function formatExportState(state: ExportStatus | null, language: Settings["language"]): string {
  if (!state) return "";
  const mode = state.mode === "followers" ? t("exportFollowers", language) : t("exportFollowing", language);
  const run = state.running
    ? t("exportStatusRunning", language)
    : state.paused
      ? t("exportStatusPaused", language)
      : state.finished
        ? t("exportStatusFinished", language)
        : t("exportStatusIdle", language);
  return `${t("exportSummary", language)} ${run} | ${mode} | ${t("exportCollected", language)} ${state.totalProfiles} | ${t("exportErrors", language)} ${state.errors}${state.lastError ? ` | ${state.lastError}` : ""}`;
}

function pseudoProgressPercent(state: ExportStatus | null): number {
  if (!state) return 0;
  if (state.finished) return 100;
  if (!state.running && state.totalProfiles === 0) return 0;
  return Math.min(95, 12 + state.pagesFetched * 6 + Math.min(30, Math.floor(state.totalProfiles / 80)));
}

async function consumePrefill(): Promise<string> {
  try {
    const data = await chrome.storage.local.get({ [EXPORT_PREFILL_KEY]: null });
    const value = data[EXPORT_PREFILL_KEY];
    await chrome.storage.local.remove(EXPORT_PREFILL_KEY);
    const username = (value?.username || "").trim();
    return username;
  } catch {
    return "";
  }
}

function codeStatusText(state: ExportStatus): string {
  return JSON.stringify(
    {
      running: state.running,
      paused: state.paused,
      finished: state.finished,
      target: state.targetUsername,
      mode: state.mode,
      delayMs: state.delayMs,
      pagesFetched: state.pagesFetched,
      lastBatchCount: state.lastBatchCount,
      totalProfiles: state.totalProfiles,
      hasNextPage: state.hasNextPage,
      cursorPresent: Boolean(state.cursor),
      errors: state.errors,
      lastError: state.lastError || null,
      startedAt: state.startedAt,
      updatedAt: state.updatedAt
    },
    null,
    2
  );
}

function setupExporterUi(settings: Settings, activateTab: (target: string) => void): void {
  const usernameInput = document.getElementById("exportUsername") as HTMLInputElement | null;
  const modeInput = document.getElementById("exportMode") as HTMLSelectElement | null;
  const consentToggle = document.getElementById("exportRiskConsent") as HTMLInputElement | null;
  const startBtn = document.getElementById("exportStart") as HTMLButtonElement | null;
  const pauseBtn = document.getElementById("exportPause") as HTMLButtonElement | null;
  const continueBtn = document.getElementById("exportContinue") as HTMLButtonElement | null;
  const cancelBtn = document.getElementById("exportCancel") as HTMLButtonElement | null;
  const downloadBtn = document.getElementById("exportDownload") as HTMLButtonElement | null;
  const stateNode = document.getElementById("exportState") as HTMLDivElement | null;
  const progressBar = document.getElementById("exportProgressBar") as HTMLDivElement | null;
  const tabWarning = document.getElementById("exportTabWarning") as HTMLDivElement | null;

  let currentLanguage = settings.language;
  const defaultDelay = Math.max(1200, settings.exportMinDelayMs || 1200);

  if (consentToggle) consentToggle.checked = settings.exportRiskConsent;

  const updateStatus = (state: ExportStatus | null) => {
    if (stateNode) stateNode.textContent = formatExportState(state, currentLanguage);
    if (progressBar) {
      const pct = pseudoProgressPercent(state);
      progressBar.style.width = `${pct}%`;
      progressBar.classList.toggle("running", Boolean(state?.running));
    }

    // Update button visibility based on state
    const isIdle = !state || (!state.running && !state.paused && !state.finished);
    const isRunning = state?.running;
    const isPaused = state?.paused;
    const isFinished = state?.finished;

    if (startBtn) startBtn.style.display = isIdle ? "block" : "none";
    if (pauseBtn) pauseBtn.style.display = isRunning ? "block" : "none";
    if (continueBtn) continueBtn.style.display = isPaused ? "block" : "none";
    if (cancelBtn) cancelBtn.style.display = isRunning || isPaused ? "block" : "none";
    if (downloadBtn) downloadBtn.style.display = isFinished ? "block" : "none";
  };

  const pollStatus = async () => {
    const result = await askActiveTab({ type: "EXPORT_STATUS" });
    if (result?.ok && result.state) {
      updateStatus(result.state as ExportStatus);
      if (tabWarning) tabWarning.style.display = "none";
      return;
    }
    if (stateNode) stateNode.textContent = result?.error || t("exportNeedsInstagram", currentLanguage);
    if (tabWarning && result?.error === "Open an Instagram tab first") {
      tabWarning.style.display = "block";
    } else if (tabWarning) {
      tabWarning.style.display = "none";
    }
  };

  consentToggle?.addEventListener("change", async () => {
    const next = await patchSettings({ exportRiskConsent: consentToggle.checked });
    currentLanguage = next.language;
    setStatus(t("settingsSaved", currentLanguage));
  });

  startBtn?.addEventListener("click", async () => {
    if (!consentToggle?.checked) {
      setStatus(t("exportConsentRequired", currentLanguage));
      activateTab("export");
      return;
    }

    const username = usernameInput?.value || "";
    const mode = (modeInput?.value || "followers") as ExportMode;

    const result = await askActiveTab({ type: "EXPORT_START", username, mode, delayMs: defaultDelay });
    if (!result?.ok) {
      setStatus(result?.error || t("exportStartFailed", currentLanguage));
      return;
    }
    updateStatus(result.state as ExportStatus);
    setStatus(t("exportStarted", currentLanguage));
  });

  pauseBtn?.addEventListener("click", async () => {
    const result = await askActiveTab({ type: "EXPORT_PAUSE" });
    if (result?.ok) updateStatus(result.state as ExportStatus);
  });

  continueBtn?.addEventListener("click", async () => {
    const result = await askActiveTab({ type: "EXPORT_CONTINUE" });
    if (!result?.ok) {
      setStatus(result?.error || t("exportContinueFailed", currentLanguage));
      return;
    }
    updateStatus(result.state as ExportStatus);
  });

  cancelBtn?.addEventListener("click", async () => {
    const result = await askActiveTab({ type: "EXPORT_RESET" });
    if (result?.ok) updateStatus(result.state as ExportStatus);
  });

  downloadBtn?.addEventListener("click", async () => {
    const result = await askActiveTab({ type: "EXPORT_DOWNLOAD_CSV" });
    if (!result?.ok) {
      setStatus(result?.error || t("exportCsvFailed", currentLanguage));
      return;
    }
    setStatus(t("exportCsvReady", currentLanguage));
    void pollStatus();
  });

  void consumePrefill().then((prefill) => {
    if (!prefill || !usernameInput) return;
    usernameInput.value = prefill;
    activateTab("export");
  });

  void pollStatus();
  window.setInterval(() => {
    void pollStatus();
  }, 1000);
}

function updateMasterState(enabled: boolean, language: Settings["language"]): void {
  const stateText = document.getElementById("masterStateText");
  if (stateText) {
    stateText.textContent = enabled ? "ON" : "OFF";
    stateText.style.color = enabled ? "var(--accent)" : "var(--muted)";
  }
}

function bindMasterToggle(settings: Settings): void {
  const enabled = document.getElementById("enabled") as HTMLInputElement | null;
  if (!enabled) return;

  enabled.checked = settings.enabled;
  updateMasterState(settings.enabled, settings.language);

  enabled.addEventListener("change", async () => {
    const next = await patchSettings({ enabled: enabled.checked });
    updateMasterState(next.enabled, next.language);
    await notifyActiveTab({ type: "SETTINGS_UPDATED", settings: next });
    setStatus(t("settingsSaved", next.language));
  });
}

function setupOpenSettingsLinks(): void {
  const triggers = [
    document.getElementById("openOptions"),
    document.getElementById("openOptions2"),
    document.getElementById("openOptionsFooter")
  ].filter((node): node is HTMLElement => node instanceof HTMLElement);

  const optionsUrl = chrome.runtime.getURL("options.html");

  const openSettingsPage = async (): Promise<void> => {
    try {
      await chrome.runtime.openOptionsPage();
      return;
    } catch (error) {
      console.warn(`${LOG} openOptionsPage failed, falling back to tab open`, error);
    }

    try {
      await chrome.tabs.create({ url: optionsUrl });
      return;
    } catch (error) {
      console.warn(`${LOG} chrome.tabs.create failed, falling back to location`, error);
    }

    window.location.href = optionsUrl;
  };

  triggers.forEach((trigger) => {
    trigger.addEventListener("click", (event) => {
      event.preventDefault();
      void openSettingsPage();
    });
  });
}

function setupQuickLinks(activateTab: (target: string) => void): void {
  const links = document.querySelectorAll<HTMLButtonElement>("[data-switch-tab]");
  links.forEach((link) => {
    link.addEventListener("click", () => {
      const target = link.dataset.switchTab;
      if (target) activateTab(target);
    });
  });
}

function setupInfoTooltips(): void {
  const wrappers = Array.from(document.querySelectorAll<HTMLElement>(".info-icon-wrapper"));
  const floating = document.createElement("div");
  floating.className = "floating-info-tooltip";
  floating.setAttribute("aria-hidden", "true");
  document.body.appendChild(floating);

  const hideAll = (): void => {
    floating.classList.remove("show");
  };

  const placeTooltip = (wrapper: HTMLElement): void => {
    const source = wrapper.querySelector<HTMLElement>(".info-tooltip-text");
    if (!source) return;

    floating.innerHTML = source.innerHTML;
    floating.classList.add("show");
    floating.dataset.placement = "top";
    const viewportMaxWidth = Math.max(200, window.innerWidth - 20);
    floating.style.maxWidth = `${viewportMaxWidth}px`;

    const wrapperRect = wrapper.getBoundingClientRect();
    const margin = 10;
    let tooltipRect = floating.getBoundingClientRect();

    const naturalHeight = tooltipRect.height;
    const naturalWidth = tooltipRect.width;
    const maxHeightNoScroll = Math.max(80, window.innerHeight - margin * 2);

    if (naturalHeight > maxHeightNoScroll) {
      const scale = maxHeightNoScroll / naturalHeight;
      const nextWidth = Math.max(180, Math.min(viewportMaxWidth, Math.floor(naturalWidth * scale)));
      floating.style.maxWidth = `${nextWidth}px`;
      tooltipRect = floating.getBoundingClientRect();
    }

    let left = wrapperRect.left + wrapperRect.width / 2 - tooltipRect.width / 2;
    left = Math.max(margin, Math.min(window.innerWidth - tooltipRect.width - margin, left));

    const spaceAbove = wrapperRect.top - margin;
    const spaceBelow = window.innerHeight - wrapperRect.bottom - margin;

    let placement: "top" | "bottom" = spaceAbove >= spaceBelow ? "top" : "bottom";
    let top =
      placement === "top"
        ? wrapperRect.top - tooltipRect.height - 10
        : wrapperRect.bottom + 10;

    top = Math.max(margin, Math.min(window.innerHeight - tooltipRect.height - margin, top));

    floating.style.left = `${left}px`;
    floating.style.top = `${top}px`;
    floating.dataset.placement = placement;
  };

  for (const wrapper of wrappers) {
    const tooltip = wrapper.querySelector<HTMLElement>(".info-tooltip-text");
    if (!tooltip) continue;

    const show = (): void => {
      hideAll();
      placeTooltip(wrapper);
    };

    const hide = (): void => {
      hideAll();
    };

    wrapper.addEventListener("mouseenter", show);
    wrapper.addEventListener("mouseleave", hide);
  }

  window.addEventListener("scroll", hideAll, true);
  window.addEventListener("resize", hideAll);
}

function setupCommentsUi(language: Settings["language"]): void {
  const urlInput = document.getElementById("commentPostUrl") as HTMLInputElement | null;
  const riskConsentToggle = document.getElementById("commentRiskConsent") as HTMLInputElement | null;
  const fetchBtn = document.getElementById("commentFetchBtn") as HTMLButtonElement | null;
  const resetBtn = document.getElementById("commentReset") as HTMLButtonElement | null;
  const statusDiv = document.getElementById("commentStatus") as HTMLDivElement | null;
  const listDiv = document.getElementById("commentsList") as HTMLDivElement | null;
  const loadMoreBtn = document.getElementById("commentLoadMore") as HTMLButtonElement | null;
  const downloadJsonBtn = document.getElementById("commentDownloadJson") as HTMLButtonElement | null;
  const downloadCsvBtn = document.getElementById("commentDownloadCsv") as HTMLButtonElement | null;
  const progressBar = document.getElementById("commentProgressBar") as HTMLDivElement | null;

  let currentState: CommentsExportState | null = null;
  let currentLanguage = language;

  const updateUi = (state: CommentsExportState) => {
    currentState = state;

    // Update status message with better progress display
    if (statusDiv) {
      if (state.loading) {
        const count = state.comments.length;
        const total = state.totalCount;
        if (total > 0) {
          statusDiv.textContent = `${t("commentExportLoadingComments", currentLanguage)} (${count}/${total})`;
        } else {
          statusDiv.textContent = t("commentExportLoadingComments", currentLanguage);
        }
      } else if (state.error) {
        statusDiv.textContent = `⚠ ${state.error}`;
      } else if (state.comments.length === 0) {
        statusDiv.textContent = t("commentExportNoComments", currentLanguage);
      } else {
        statusDiv.textContent = `✓ ${state.comments.length} comentários carregados`;
      }
    }

    // Update comments list
    if (listDiv && state.comments.length > 0) {
      listDiv.innerHTML = state.comments
        .map(
          (c) => `
        <div style="padding: 8px 10px; border-bottom: 1px solid var(--border-soft); font-size: 11px;">
          <div style="font-weight: 500; color: var(--text);">${escapeHtml(c.username)}</div>
          <div style="color: var(--muted); margin-top: 2px;">${escapeHtml(c.text)}</div>
          <div style="font-size: 10px; color: var(--muted); margin-top: 2px;">❤ ${c.likeCount}</div>
        </div>
      `
        )
        .join("");
    } else if (listDiv) {
      listDiv.innerHTML = "";
    }

    // Update button visibility and text
    if (loadMoreBtn) {
      loadMoreBtn.style.display = state.hasNextPage ? "block" : "none";
      if (state.hasNextPage && state.comments.length > 0) {
        loadMoreBtn.textContent = `${t("commentExportLoadMore", currentLanguage)} (${state.totalCount - state.comments.length} remaining)`;
      }
    }
    if (downloadJsonBtn) downloadJsonBtn.style.display = state.comments.length > 0 ? "block" : "none";
    if (downloadCsvBtn) downloadCsvBtn.style.display = state.comments.length > 0 ? "block" : "none";

    // Update progress
    if (progressBar) {
      if (state.loading) {
        progressBar.style.width = "50%";
        progressBar.classList.add("running");
      } else if (state.comments.length > 0) {
        progressBar.style.width = "100%";
        progressBar.classList.remove("running");
      } else {
        progressBar.style.width = "0%";
        progressBar.classList.remove("running");
      }
    }
  };

  fetchBtn?.addEventListener("click", async () => {
    if (!riskConsentToggle?.checked) {
      if (statusDiv) statusDiv.textContent = `⚠ ${t("exportConsentRequired", currentLanguage)}`;
      return;
    }

    const url = urlInput?.value.trim();
    if (!url) {
      if (statusDiv) statusDiv.textContent = `⚠ ${t("commentExportErrorParsing", currentLanguage)}`;
      return;
    }

    const postId = parseInstagramPostUrl(url);
    if (!postId) {
      if (statusDiv) statusDiv.textContent = `⚠ ${t("commentExportErrorParsing", currentLanguage)}`;
      return;
    }

    const state = await fetchInitialComments(postId);
    state.postUrl = url;
    updateUi(state);
  });

  loadMoreBtn?.addEventListener("click", async () => {
    if (!currentState) return;
    const updated = await fetchMoreComments(currentState);
    updateUi(updated);
  });

  resetBtn?.addEventListener("click", () => {
    currentState = null;
    if (urlInput) urlInput.value = "";
    if (listDiv) listDiv.innerHTML = "";
    if (statusDiv) statusDiv.textContent = "";
    if (progressBar) progressBar.style.width = "0%";
    if (loadMoreBtn) loadMoreBtn.style.display = "none";
    if (downloadJsonBtn) downloadJsonBtn.style.display = "none";
    if (downloadCsvBtn) downloadCsvBtn.style.display = "none";
  });

  downloadJsonBtn?.addEventListener("click", () => {
    if (!currentState || currentState.comments.length === 0) return;
    const json = exportToJson(currentState.comments);
    downloadFile(json, `comments-${currentState.postId}.json`, "application/json");
    setStatus("✓ JSON download started");
  });

  downloadCsvBtn?.addEventListener("click", () => {
    if (!currentState || currentState.comments.length === 0) return;
    const csv = exportToCsv(currentState.comments);
    downloadFile(csv, `comments-${currentState.postId}.csv`, "text/csv");
    setStatus("✓ CSV download started");
  });
}

function escapeHtml(text: string): string {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function bindToggle(
  id: keyof Pick<
    Settings,
    | "enabled"
    | "showDownloadButton"
    | "showDownloadButtonForVideos"
    | "showDownloadButtonForImages"
    | "showDownloadButtonForStories"
    | "showOpenButton"
    | "enableVideoControls"
    | "showMediaBarOnFeed"
    | "showMediaBarOnStories"
    | "showMediaBarOnPosts"
    | "showFullscreenButton"
     | "rememberVideoVolume"
     | "pauseVideoWhenLeaveWindow"
     | "enableAutoloop"
    | "hideAds"
  >
): void {
  const input = document.getElementById(id) as HTMLInputElement | null;
  if (!input) return;

  input.addEventListener("change", async () => {
    const settings = await patchSettings({ [id]: input.checked });
    await notifyActiveTab({ type: "SETTINGS_UPDATED", settings });
    setStatus(t("settingsSaved", settings.language));
  });
}

async function render(): Promise<void> {
  // Setup main tab system - returns function for programmatic tab switching
  const activateTab = setupTabSystem({
    buttonSelector: "[data-tab-target]",
    panelSelector: "[data-tab-panel]"
  });

  // Setup export sub-tabs using the same system
  const activateExportSubTab = setupTabSystem({
    buttonSelector: "[data-export-subtab]",
    panelSelector: "[data-export-panel]",
    buttonDataAttr: "exportSubtab",
    panelDataAttr: "exportPanel"
  });

  const settings = await getSettings();
  await initI18n(settings.language);
  applyI18n(document, settings.language);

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
     const hideSponsored = document.getElementById("hideSponsored") as HTMLInputElement | null;
    const hideAds = document.getElementById("hideAds") as HTMLInputElement | null;
    const popupLanguage = document.getElementById("popupLanguage") as HTMLSelectElement | null;
   // Bem-estar
   const hideMessagesSeenStatus = document.getElementById("hideMessagesSeenStatus") as HTMLInputElement | null;
   const hideReels = document.getElementById("hideReels") as HTMLInputElement | null;
   const hideExplore = document.getElementById("hideExplore") as HTMLInputElement | null;
   const hideStories = document.getElementById("hideStories") as HTMLInputElement | null;
    const hideStoriesMainPage = document.getElementById("hideStoriesMainPage") as HTMLInputElement | null;
    const hideVanityMetrics = document.getElementById("hideVanityMetrics") as HTMLInputElement | null;
    const hideComments = document.getElementById("hideComments") as HTMLInputElement | null;
     const hideNotes = document.getElementById("hideNotes") as HTMLInputElement | null;
     const hideThreadsButton = document.getElementById("hideThreadsButton") as HTMLInputElement | null;
     const hideFloatingRepost = document.getElementById("hideFloatingRepost") as HTMLInputElement | null;
     const grayscaleMode = document.getElementById("grayscaleMode") as HTMLInputElement | null;
     const squareShape = document.getElementById("squareShape") as HTMLInputElement | null;
     const centerFeedLayout = document.getElementById("centerFeedLayout") as HTMLInputElement | null;
     const hideSidebarSuggestions = document.getElementById("hideSidebarSuggestions") as HTMLInputElement | null;
     const hideMessagesOverlay = document.getElementById("hideMessagesOverlay") as HTMLInputElement | null;
     const hideMetaMenuButton = document.getElementById("hideMetaMenuButton") as HTMLInputElement | null;
     const showSidebarAvatarPreview = document.getElementById("showSidebarAvatarPreview") as HTMLInputElement | null;
     const improvePerformance = document.getElementById("improvePerformance") as HTMLInputElement | null;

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
     if (popupLanguage) popupLanguage.value = settings.language;

    const footerVersion = document.getElementById("footerVersion");
    if (footerVersion) {
      footerVersion.textContent = `v${chrome.runtime.getManifest().version}`;
    }

    if (hideMessagesSeenStatus) hideMessagesSeenStatus.checked = settings.hideMessagesSeenStatus;
    if (hideReels) hideReels.checked = settings.hideReels;
    if (hideExplore) hideExplore.checked = settings.hideExplore;
    if (hideStories) hideStories.checked = settings.hideStories;
    if (hideStoriesMainPage) hideStoriesMainPage.checked = settings.hideStoriesMainPage;
    if (hideVanityMetrics) hideVanityMetrics.checked = settings.hideVanityMetrics;
    if (hideComments) hideComments.checked = settings.hideComments;
     if (hideNotes) hideNotes.checked = settings.hideNotes;
     if (hideThreadsButton) hideThreadsButton.checked = settings.hideThreadsButton;
     if (hideFloatingRepost) hideFloatingRepost.checked = settings.hideFloatingRepost;
     if (grayscaleMode) grayscaleMode.checked = settings.grayscaleMode;
    if (squareShape) squareShape.checked = settings.squareShape;
    if (centerFeedLayout) centerFeedLayout.checked = settings.centerFeedLayout;
    if (hideSidebarSuggestions) hideSidebarSuggestions.checked = settings.hideSidebarSuggestions;
    if (hideMessagesOverlay) hideMessagesOverlay.checked = settings.hideMessagesOverlay;
     if (hideMetaMenuButton) hideMetaMenuButton.checked = settings.hideMetaMenuButton;
     if (showSidebarAvatarPreview) showSidebarAvatarPreview.checked = settings.showSidebarAvatarPreview;
     if (improvePerformance) improvePerformance.checked = settings.improvePerformance;

  bindMasterToggle(settings);
  setupOpenSettingsLinks();
  setupQuickLinks(activateTab);
  setupInfoTooltips();

   bindToggle("showDownloadButton");
   bindToggle("showDownloadButtonForVideos");
   bindToggle("showDownloadButtonForImages");
   bindToggle("showDownloadButtonForStories");
   bindToggle("showOpenButton");
   bindToggle("enableVideoControls");
   bindToggle("showMediaBarOnFeed");
   bindToggle("showMediaBarOnStories");
   bindToggle("showMediaBarOnPosts");
   bindToggle("showFullscreenButton");
     bindToggle("rememberVideoVolume");
     bindToggle("pauseVideoWhenLeaveWindow");
     bindToggle("enableAutoloop");

    const bindAdsTogglePair = (input: HTMLInputElement | null): void => {
      if (!input) return;
      input.addEventListener("change", async () => {
        const checked = input.checked;
        if (hideAds) hideAds.checked = checked;
        const updated = await patchSettings({ hideSponsored: checked, hideAds: checked });
        await notifyActiveTab({ type: "SETTINGS_UPDATED", settings: updated });
        setStatus(t("settingsSaved", updated.language));
      });
    };

    bindAdsTogglePair(hideAds);

    bindToggle("hideMessagesSeenStatus" as any);
    bindToggle("hideReels" as any);
    bindToggle("hideExplore" as any);
    bindToggle("hideStories" as any);
    bindToggle("hideStoriesMainPage" as any);
    bindToggle("hideVanityMetrics" as any);
    bindToggle("hideComments" as any);
     bindToggle("hideNotes" as any);
     bindToggle("hideThreadsButton" as any);
     bindToggle("hideFloatingRepost" as any);
     bindToggle("grayscaleMode" as any);
    bindToggle("squareShape" as any);
    bindToggle("centerFeedLayout" as any);
    bindToggle("hideSidebarSuggestions" as any);
    bindToggle("hideMessagesOverlay" as any);
    bindToggle("hideMetaMenuButton" as any);
    bindToggle("showSidebarAvatarPreview" as any);

  setupExporterUi(settings, activateTab);
  setupCommentsUi(settings.language);

  popupLanguage?.addEventListener("change", async () => {
    await patchSettings({ language: popupLanguage.value as Settings["language"] });
    window.location.reload();
  });

  improvePerformance?.addEventListener("change", async () => {
    const updated = await patchSettings({ improvePerformance: improvePerformance.checked });
    await notifyActiveTab({ type: "SETTINGS_UPDATED", settings: updated });
    setStatus(t("settingsSaved", updated.language));
  });

  setupThemeSelector(settings);
}

function setupThemeSelector(settings: Settings): void {
  const themeSelect = document.getElementById("themeSelect") as HTMLSelectElement;
  if (!themeSelect) return;

  // Set initial value
  themeSelect.value = settings.uiTheme;

  // Listen for changes
  themeSelect.addEventListener("change", async () => {
    const theme = themeSelect.value as Settings["uiTheme"];
    await patchSettings({ uiTheme: theme });
    settings.uiTheme = theme;
    applyTheme(theme);
    // Force Instagram theme change
    forceInstagramTheme(theme);
  });

  // Apply theme on load
  applyTheme(settings.uiTheme);
  // Force Instagram theme on load
  forceInstagramTheme(settings.uiTheme);
}

function forceInstagramTheme(theme: Settings["uiTheme"]): void {
  // Send message to content script to force Instagram theme
  try {
    chrome.tabs.query({ url: "https://www.instagram.com/*" }, (tabs) => {
      tabs.forEach((tab) => {
        if (tab.id) {
          chrome.tabs.sendMessage(tab.id, {
            type: "FORCE_INSTAGRAM_THEME",
            theme,
          } as any);
        }
      });
    });
  } catch (error) {
    console.error("Error forcing Instagram theme:", error);
  }
}

function applyTheme(theme: Settings["uiTheme"]): void {
  const root = document.documentElement;

  if (theme === "light") {
    root.style.colorScheme = "light";
    root.classList.remove("dark-mode");
    root.classList.add("light-mode");
  } else if (theme === "dark") {
    root.style.colorScheme = "dark";
    root.classList.remove("light-mode");
    root.classList.add("dark-mode");
  } else {
    // auto - use system preference
    root.style.colorScheme = "light dark";
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    if (prefersDark) {
      root.classList.add("dark-mode");
      root.classList.remove("light-mode");
    } else {
      root.classList.add("light-mode");
      root.classList.remove("dark-mode");
    }
  }
}

void render();
