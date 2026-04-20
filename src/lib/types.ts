export type Settings = {
   enabled: boolean;
   showDownloadButton: boolean;
   showDownloadButtonForVideos: boolean;
   showDownloadButtonForImages: boolean;
   showDownloadButtonForStories: boolean;
   showOpenButton: boolean;
   enableVideoControls: boolean;
   showMediaBarOnFeed: boolean;
   showMediaBarOnStories: boolean;
   showMediaBarOnPosts: boolean;
   showFullscreenButton: boolean;
   rememberVideoVolume: boolean;
   pauseVideoWhenLeaveWindow: boolean;
   enableAutoloop: boolean;
   hideSponsored: boolean;
   hideAds: boolean;
   showProfileExportShortcut: boolean;
   exportRiskConsent: boolean;
   exportMinDelayMs: number;
   language: "auto" | "en" | "pt_BR" | "es" | "fr" | "de";
   // Bem-estar - Reels & Stories
   hideReels: boolean;
   hideExplore: boolean;
   hideStories: boolean;
   hideStoriesMainPage: boolean;
   // Bem-estar - Privacy & Reduction
    hideVanityMetrics: boolean;
     hideComments: boolean;
     hideNotes: boolean;
     hideThreadsButton: boolean;
      // Bem-estar - Display
      grayscaleMode: boolean;
      squareShape: boolean;
      centerFeedLayout: boolean;
      hideSidebarSuggestions: boolean;
      hideMessagesOverlay: boolean;
       hideMetaMenuButton: boolean;
       showSidebarAvatarPreview: boolean;
       hideFloatingRepost: boolean;
      // Home - Privacy
      hideMessagesSeenStatus: boolean;
      // UI Theme
      uiTheme: "auto" | "light" | "dark";
      // DEV tools
      improvePerformance: boolean;
    };

export type ExportMode = "followers" | "following";

export type CommentData = {
  id: string;
  text: string;
  username: string;
  timestamp: number;
  likeCount: number;
};

export type CommentsExportState = {
  postId: string;
  postUrl: string;
  comments: CommentData[];
  hasNextPage: boolean;
  cursor: string | null;
  loading: boolean;
  error: string | null;
  totalCount: number;
};

export type ExportStatus = {
  running: boolean;
  paused: boolean;
  finished: boolean;
  mode: ExportMode;
  targetUsername: string;
  delayMs: number;
  totalProfiles: number;
  pagesFetched: number;
  lastBatchCount: number;
  hasNextPage: boolean;
  cursor: string;
  errors: number;
  lastError: string;
  startedAt: number;
  updatedAt: number;
};

export type Message =
   | { type: "SETTINGS_UPDATED"; settings: Settings }
   | { type: "DOWNLOAD_MEDIA"; url: string; filename?: string }
   | { type: "EXPORT_START"; username: string; mode: ExportMode; delayMs: number }
   | { type: "EXPORT_PAUSE" }
   | { type: "EXPORT_CONTINUE" }
   | { type: "EXPORT_RESET" }
   | { type: "EXPORT_STATUS" }
   | { type: "EXPORT_DOWNLOAD_CSV" }
   | { type: "OPEN_EXPORT_PREFILL"; username: string }
   | { type: "FORCE_INSTAGRAM_THEME"; theme: Settings["uiTheme"] };

export type VersionCheckResult =
  | {
      ok: true;
      currentVersion: string;
      latestVersion: string;
      updateAvailable: boolean;
      releaseUrl: string;
    }
  | {
      ok: false;
      reason: "missing_repo" | "network_error" | "invalid_response";
      currentVersion: string;
    };
