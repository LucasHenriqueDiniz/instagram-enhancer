type UiLanguage = "auto" | "en" | "pt_BR" | "es" | "fr" | "de";

type Messages = Record<string, string>;

const EN: Messages = {
   popupTitle: "Instagram Enhancer",
   optionsTitle: "Instagram Enhancer - Options",
   optionsHeader: "Instagram Enhancer settings",
   optionsBrandSub: "settings",
   optionsNavFeatures: "Features",
   optionsTabChangelog: "Changelog",
   optionsTabDonate: "Donate",
   optionsGithub: "GitHub",
   optionsPanelDownloadDesc: "Configure download buttons for Instagram media.",
   optionsSectionMediaButtons: "Media buttons",
   optionsSectionPerMediaType: "Per media type",
   optionsPanelMediaDesc: "Customize video playback behaviour and control bars.",
   optionsSectionVideoControls: "Video controls",
   optionsSectionMediaBarScopes: "Where to show media bar",
   optionsPanelHideDesc: "Hide specific Instagram sections and distractions.",
   optionsPanelGeneralDesc: "Core extension settings and display preferences.",
   optionsSectionCore: "Core",
   optionsSectionDisplay: "Display",
   optionsDonateTitle: "Support",
   optionsDonateDesc: "If this extension helps you, you can support the project.",
   optionsDonateHeadline: "Keep Instagram Enhancer alive",
   optionsDonateText: "Your support directly funds fixes, updates, and new features.",
   enabled: "Enable extension",
   enabledDesc: "Master switch for all enhancements.",
   showDownloadButton: "Show media buttons",
   showDownloadButtonDesc: "Adds a download button to Instagram photos and videos.",
   showDownloadButtonForVideos: "Show download for videos",
   showDownloadButtonForVideosDesc: "Keeps download button visible only on video media.",
   showDownloadButtonForImages: "Show download for images",
   showDownloadButtonForImagesDesc: "Keeps download button visible only on image media.",
   showDownloadButtonForStories: "Show download for stories",
   showDownloadButtonForStoriesDesc: "Shows download button on story viewer.",
   showOpenButton: "Show open button",
   showOpenButtonDesc: "Adds an extra button to open media in a new tab.",
   enableVideoControls: "Enable video controls",
   enableVideoControlsDesc: "Shows custom play/seek/fullscreen bar.",
   showMediaBarOnFeed: "Show media bar on feed",
   showMediaBarOnStories: "Show media bar on stories",
   showMediaBarOnPosts: "Show media bar on post pages",
   showFullscreenButton: "Show fullscreen button",
   showFullscreenButtonDesc: "Show or hide the fullscreen action in media controls.",
    rememberVideoVolume: "Remember video volume",
    rememberVideoVolumeDesc: "Keeps the same volume level across videos.",
    pauseVideoWhenLeaveWindow: "Pause when leaving window",
    pauseVideoWhenLeaveWindowDesc: "Pause active video when browser tab/window loses focus.",
    enableAutoloop: "Enable autoloop",
    enableAutoloopDesc: "Videos will automatically restart when they finish playing.",
    hideSponsored: "Hide sponsored posts",
   hideSponsoredDesc: "Hides feed posts marked as sponsored.",
   hideAds: "Hide ads",
   hideAdsDesc: "Hides advertisement posts from feed with smooth animation.",
   showProfileExportShortcut: "Show profile export shortcut",
   showProfileExportShortcutDesc: "Adds an Export Info action on profile pages to prefill the exporter.",
   exportRiskConsent: "Export risk consent",
   exportRiskConsentDesc: "I understand aggressive scraping can trigger temporary blocks or account restrictions.",
   exportMinDelay: "Minimum delay (ms)",
   exportMinDelayDesc: "Lower values increase block/risk chance. Keep it above 1200ms.",
   downloadButtonTheme: "Button theme",
   downloadButtonLayout: "Button layout",
   themeAuto: "Auto",
   themeLight: "Light",
   themeDark: "Dark",
   layoutIcon: "Icon only",
   layoutText: "Icon + text",
   language: "Language",
   languageDesc: "Popup/options display language.",
   languageAuto: "Auto (browser)",
   languageEn: "English",
   languagePtBr: "Portuguese (BR)",
   languageEs: "Spanish",
    languageFr: "French",
    languageDe: "German",
    improvePerformance: "Improve performance",
    improvePerformanceDesc: "Balances performance and message reliability. Uses safe mode by default and only enables aggressive optimizations when message overlay is hidden and no Direct page is open.",
    save: "Save",
   restoreDefaults: "Restore defaults",
   settingsSaved: "Settings saved.",
   defaultsRestored: "Defaults restored.",
   tabHome: "Home",
   tabDownload: "Download",
   tabMedia: "Media",
   tabGeneral: "General",
    tabExport: "Export",
    tabComments: "Comments",
    tabBemEstar: "Bem-estar",
    tabHide: "Hide",
    hideFeedNavSection: "Feed & Navigation",
    hideUiSection: "Interface & Distractions",
    hideSocialSection: "Social",
    hideAdsSection: "Ads",
    hidePrivacySection: "Privacy",
   extensionActive: "Extension Active",
   openFullSettings: "Open full settings →",
   openFullSettingsLink: "Full settings →",
   homeDownloadLabel: "Download",
   homeMediaLabel: "Media",
   homeExportLabel: "Export",
   homePrivacyLabel: "Privacy",
   exportTarget: "Profile",
   exportTargetDesc: "Use @username or full Instagram profile URL.",
   exportMode: "Type",
   exportFollowers: "Followers",
   exportFollowing: "Following",
   exportDelay: "Delay (ms)",
   exportDelayDesc: "Higher delay reduces Instagram rate-limit errors.",
   exportStart: "Start",
   exportPause: "Pause",
   exportContinue: "Continue",
   exportReset: "Reset",
   exportCsv: "Download CSV",
   exportSummary: "Exporter:",
   exportCollected: "Collected:",
   exportErrors: "Errors:",
    exportStatusIdle: "Idle",
    exportStatusRunning: "Running",
    exportStatusPaused: "Paused",
    exportStatusFinished: "Finished",
    exportNeedsInstagram: "Open an Instagram tab to use exporter.",
    exportWarningTitle: "⚠️ Open an Instagram tab",
    exportWarningDesc: "to use export features",
    exportStartFailed: "Could not start export.",
    exportContinueFailed: "Could not continue export.",
    exportCsvFailed: "Could not export CSV.",
    exportCsvReady: "CSV download started.",
    exportConsentRequired: "Accept the export risk consent before starting.",
   exportLowDelayWarning: "Low delay increases block risk. Use with caution.",
   exportStarted: "Exporter started.",
   commentExportPostUrl: "Instagram post URL",
   commentExportPostUrlDesc: "Paste a link like: https://www.instagram.com/p/DW82nb6EaAq/",
   commentExportLoadingComments: "Loading comments...",
   commentExportNoComments: "No comments found for this post.",
   commentExportErrorFetching: "Error fetching comments.",
   commentExportExportComments: "Export comments",
   commentExportLoadMore: "Load more",
   commentExportDownloadJson: "Download JSON",
   commentExportDownloadCsv: "Download CSV",
   commentExportCopied: "Copied to clipboard!",
   commentExportErrorParsing: "Invalid Instagram URL. Use: instagram.com/p/POST_ID/",
   // FASE 3: Hide Reels, Explore, Stories
    hideReels: "Hide Reels button",
   hideReelsDesc: "Hides the Reels tab and feed reels.",
   hideStories: "Hide Stories",
   hideStoriesDesc: "Hides stories on the main feed.",
   hideStoriesMainPage: "Hide Stories sidebar",
   hideStoriesMainPageDesc: "Hides the stories section on the main page.",
   hideExplore: "Hide Explore",
   hideExploreDesc: "Hides the Explore tab.",
   // FASE 4: Privacy & Reduction
   hideVanityMetrics: "Hide vanity metrics",
   hideVanityMetricsDesc: "Hides likes and comment counts.",
    hideComments: "Hide comments",
    hideCommentsDesc: "Hides the comments section.",
    commentsHiddenStatus: "Comments hidden",
    commentsVisibleStatus: "Comments visible",
    commentsShowButton: "Show comments",
    commentsHideButton: "Hide comments",
    hideNotes: "Hide notes",
   hideNotesDesc: "Hides notes and activity status.",
   hideThreadsButton: "Hide Threads button",
    hideThreadsButtonDesc: "Hides the Threads app button.",
    blockVideos: "Block videos",
    blockVideosDesc: "Blocks all video content from loading.",
     blockImages: "Block images",
     blockImagesDesc: "Blocks all image content from loading.",
      // General Settings
      generalSection: "General",
     // Privacy
     privacySection: "Privacy",
    hideMessagesSeenStatus: "Hide message seen status",
    hideMessagesSeenStatusDesc: "Hides the 'seen' status in direct messages.",
     // Bem-estar section titles
     wellbeingReelsStories: "Reels & Stories",
     wellbeingPrivacyReduction: "Privacy & Reduction",
     wellbeingDisplay: "Display",
     appearanceSection: "Appearance",
    // FASE 5: Display
     grayscaleMode: "Grayscale mode",
      grayscaleModeDesc: "Converts Instagram interface to grayscale.",
      grayScaleModeDesc: "Converts Instagram interface to grayscale.",
      squareShape: "Square shape",
       squareShapeDesc: "Applies a squared look across Instagram UI, especially profile avatars.",
      centerFeedLayout: "Center feed layout",
      centerFeedLayoutDesc: "Keeps the feed centered and pins the right sidebar.",
      hideSidebarSuggestions: "Hide sidebar suggestions",
      hideSidebarSuggestionsDesc: "Removes the suggestions block on the right sidebar.",
      hideMessagesOverlay: "Hide messages overlay",
      hideMessagesOverlayDesc: "Hides the floating messages panel overlay.",
      hideMetaMenuButton: "Hide Meta menu button",
      hideMetaMenuButtonDesc: "Hides the 'Also from Meta' menu entry in the sidebar.",
      showSidebarAvatarPreview: "Show sidebar avatar preview",
      showSidebarAvatarPreviewDesc: "Shows a larger avatar tooltip when hovering sidebar suggestions.",
      hideFloatingRepost: "Hide Repost bubble",
      hideFloatingRepostDesc: "Hide the floating repost bubble overlay on posts.",
     // UI Theme
     uiTheme: "Instagram Theme",
    uiThemeDesc: "Force Instagram to use light, dark, or system theme preference.",
    uiThemeAuto: "Auto",
    uiThemeLight: "Light",
    uiThemeDark: "Dark"
  };

const PT_BR: Messages = {
   popupTitle: "Instagram Enhancer",
   optionsTitle: "Instagram Enhancer - Opcoes",
   optionsBrandSub: "configuracoes",
   optionsNavFeatures: "Recursos",
   optionsTabChangelog: "Changelog",
   optionsTabDonate: "Doar",
   optionsGithub: "GitHub",
   optionsPanelDownloadDesc: "Configure os botoes de download para a midia do Instagram.",
   optionsSectionMediaButtons: "Botoes de midia",
   optionsSectionPerMediaType: "Por tipo de midia",
   optionsPanelMediaDesc: "Personalize comportamento de reproducao e barras de controle de video.",
   optionsSectionVideoControls: "Controles de video",
   optionsSectionMediaBarScopes: "Onde mostrar a barra de midia",
   optionsPanelHideDesc: "Oculte secoes e distracoes especificas do Instagram.",
   optionsPanelGeneralDesc: "Configuracoes principais da extensao e preferencias visuais.",
   optionsSectionCore: "Principal",
   optionsSectionDisplay: "Visual",
   optionsDonateTitle: "Apoio",
   optionsDonateDesc: "Se esta extensao te ajuda, voce pode apoiar o projeto.",
   optionsDonateHeadline: "Mantenha o Instagram Enhancer vivo",
   optionsDonateText: "Seu apoio financia correcoes, manutencao e novos recursos.",
   optionsHeader: "Configuracoes do Instagram Enhancer",
   enabled: "Ativar extensao",
   enabledDesc: "Chave principal para todas as melhorias.",
   showDownloadButton: "Mostrar botoes de midia",
   showDownloadButtonDesc: "Adiciona botao de download em fotos e videos.",
   showDownloadButtonForVideos: "Mostrar download para videos",
   showDownloadButtonForVideosDesc: "Mantem o botao de download apenas em videos.",
   showDownloadButtonForImages: "Mostrar download para imagens",
   showDownloadButtonForImagesDesc: "Mantem o botao de download apenas em imagens.",
   showDownloadButtonForStories: "Mostrar download para stories",
   showDownloadButtonForStoriesDesc: "Mostra botao de download no visualizador de stories.",
   showOpenButton: "Mostrar botao de abrir",
   showOpenButtonDesc: "Adiciona botao extra para abrir a midia em nova aba.",
   enableVideoControls: "Ativar controles de video",
   enableVideoControlsDesc: "Mostra barra customizada de play/progresso/tela cheia.",
   showMediaBarOnFeed: "Mostrar barra de midia no feed",
   showMediaBarOnStories: "Mostrar barra de midia nos stories",
   showMediaBarOnPosts: "Mostrar barra de midia na pagina do post",
   showFullscreenButton: "Mostrar botao de tela cheia",
   showFullscreenButtonDesc: "Mostra ou oculta a acao de tela cheia nos controles de midia.",
    rememberVideoVolume: "Lembrar volume dos videos",
    rememberVideoVolumeDesc: "Mantem o mesmo nivel de volume entre videos.",
    pauseVideoWhenLeaveWindow: "Pausar ao sair da janela",
    pauseVideoWhenLeaveWindowDesc: "Pausa o video ativo ao trocar de aba ou perder foco.",
    enableAutoloop: "Ativar autoloop de videos",
    enableAutoloopDesc: "Videos serao automaticamente reiniciados quando terminarem.",
    hideSponsored: "Esconder posts patrocinados",
   hideSponsoredDesc: "Esconde posts no feed marcados como patrocinados.",
   hideAds: "Esconder anuncios",
   hideAdsDesc: "Esconde posts de publicidade do feed com animacao suave.",
   showProfileExportShortcut: "Mostrar atalho de exportacao no perfil",
   showProfileExportShortcutDesc: "Adiciona acao Export Info em paginas de perfil para preencher o exportador.",
   exportRiskConsent: "Consentimento de risco da exportacao",
   exportRiskConsentDesc: "Entendo que scraping agressivo pode causar bloqueios temporarios ou restricoes de conta.",
   exportMinDelay: "Atraso minimo (ms)",
   exportMinDelayDesc: "Valores baixos aumentam risco de bloqueio. Mantenha acima de 1200ms.",
   downloadButtonTheme: "Tema do botao",
   downloadButtonLayout: "Layout do botao",
   themeAuto: "Automatico",
   themeLight: "Claro",
   themeDark: "Escuro",
   layoutIcon: "Apenas icone",
   layoutText: "Icone + texto",
   language: "Idioma",
   languageDesc: "Idioma exibido no popup e nas opcoes.",
   languageAuto: "Automatico (navegador)",
   languageEn: "Ingles",
   languagePtBr: "Portugues (BR)",
   languageEs: "Espanhol",
    languageFr: "Frances",
    languageDe: "Alemao",
    improvePerformance: "Melhorar performance",
    improvePerformanceDesc: "Equilibra performance e confiabilidade das mensagens. Usa modo seguro por padrao e so ativa otimizaçoes agressivas quando o overlay de mensagens esta oculto e nenhuma pagina do Direct esta aberta.",
    save: "Salvar",
   restoreDefaults: "Restaurar padroes",
   settingsSaved: "Configuracoes salvas.",
   defaultsRestored: "Padroes restaurados.",
   tabHome: "Inicio",
   tabDownload: "Download",
   tabMedia: "Midia",
   tabGeneral: "Geral",
    tabExport: "Exportar",
    tabComments: "Comentarios",
    tabBemEstar: "Bem-estar",
    tabHide: "Ocultar",
    hideFeedNavSection: "Feed e navegacao",
    hideUiSection: "Interface e distracoes",
    hideSocialSection: "Social",
    hideAdsSection: "Anuncios",
    hidePrivacySection: "Privacidade",
   extensionActive: "Extensao Ativa",
   openFullSettings: "Abrir configuracoes completas →",
   openFullSettingsLink: "Configurar →",
   homeDownloadLabel: "Download",
   homeMediaLabel: "Midia",
   homeExportLabel: "Exportar",
   homePrivacyLabel: "Privacidade",
   exportTarget: "Perfil",
   exportTargetDesc: "Use @usuario ou URL completa do perfil no Instagram.",
   exportMode: "Tipo",
   exportFollowers: "Seguidores",
   exportFollowing: "Seguindo",
   exportDelay: "Atraso (ms)",
   exportDelayDesc: "Aumentar o atraso reduz erros de limite do Instagram.",
   exportStart: "Iniciar",
   exportPause: "Pausar",
   exportContinue: "Continuar",
   exportReset: "Limpar",
   exportCsv: "Baixar CSV",
   exportSummary: "Exportador:",
   exportCollected: "Coletados:",
   exportErrors: "Erros:",
    exportStatusIdle: "Parado",
    exportStatusRunning: "Em andamento",
    exportStatusPaused: "Pausado",
    exportStatusFinished: "Concluido",
    exportNeedsInstagram: "Abra uma aba do Instagram para usar o exportador.",
    exportWarningTitle: "⚠️ Abra uma aba do Instagram",
    exportWarningDesc: "para usar os recursos de exportacao",
    exportStartFailed: "Nao foi possivel iniciar a exportacao.",
    exportContinueFailed: "Nao foi possivel continuar a exportacao.",
    exportCsvFailed: "Nao foi possivel exportar CSV.",
    exportCsvReady: "Download do CSV iniciado.",
    exportConsentRequired: "Aceite o consentimento de risco antes de iniciar.",
   exportLowDelayWarning: "Atraso baixo aumenta risco de bloqueio. Use com cuidado.",
   exportStarted: "Exportador iniciado.",
   commentExportPostUrl: "URL do post do Instagram",
   commentExportPostUrlDesc: "Cole um link como: https://www.instagram.com/p/DW82nb6EaAq/",
   commentExportLoadingComments: "Carregando comentarios...",
   commentExportNoComments: "Nenhum comentario encontrado neste post.",
   commentExportErrorFetching: "Erro ao buscar comentarios.",
   commentExportExportComments: "Exportar comentarios",
   commentExportLoadMore: "Carregar mais",
   commentExportDownloadJson: "Baixar JSON",
   commentExportDownloadCsv: "Baixar CSV",
   commentExportCopied: "Copiado para a area de transferencia!",
   commentExportErrorParsing: "URL do Instagram invalida. Use: instagram.com/p/POST_ID/",
   // FASE 3: Hide Reels, Explore, Stories
   hideReels: "Esconder botao de Reels",
   hideReelsDesc: "Esconde a aba Reels e reels no feed.",
   hideStories: "Esconder Stories",
   hideStoriesDesc: "Esconde stories no feed principal.",
   hideStoriesMainPage: "Esconder sidebar de Stories",
   hideStoriesMainPageDesc: "Esconde a secao de stories na pagina principal.",
   hideExplore: "Esconder Explorar",
   hideExploreDesc: "Esconde a aba Explorar.",
   // FASE 4: Privacy & Reduction
   hideVanityMetrics: "Esconder metricas de vaidade",
   hideVanityMetricsDesc: "Esconde contagem de curtidas e comentarios.",
    hideComments: "Esconder comentarios",
    hideCommentsDesc: "Esconde a secao de comentarios.",
    commentsHiddenStatus: "Comentarios ocultos",
    commentsVisibleStatus: "Comentarios visiveis",
    commentsShowButton: "Mostrar comentarios",
    commentsHideButton: "Ocultar comentarios",
    hideNotes: "Esconder notas",
   hideNotesDesc: "Esconde notas e status de atividade.",
   hideThreadsButton: "Esconder botao Threads",
   hideThreadsButtonDesc: "Esconde o botao do app Threads.",
   blockVideos: "Bloquear videos",
   blockVideosDesc: "Bloqueia o carregamento de todo conteudo em video.",
     blockImages: "Bloquear imagens",
     blockImagesDesc: "Bloqueia o carregamento de todo conteudo em imagem.",
      // General
      generalSection: "Geral",
     // Privacy
     privacySection: "Privacidade",
    hideMessagesSeenStatus: "Esconder status de mensagem lida",
    hideMessagesSeenStatusDesc: "Esconde o status 'visto' em mensagens diretas.",
     // Bem-estar section titles
     wellbeingReelsStories: "Reels e Stories",
     wellbeingPrivacyReduction: "Privacidade e Reducao",
     wellbeingDisplay: "Exibicao",
     appearanceSection: "Aparencia",
    // FASE 5: Display
     grayscaleMode: "Modo escala de cinza",
     grayscaleModeDesc: "Converte a interface do Instagram para escala de cinza.",
     grayScaleModeDesc: "Converte a interface do Instagram para escala de cinza.",
       squareShape: "Formato quadrado",
         squareShapeDesc: "Aplica um visual quadrado na interface do Instagram, com foco em avatares de perfil.",
        centerFeedLayout: "Centralizar layout do feed",
        centerFeedLayoutDesc: "Mantem o feed centralizado e fixa a barra lateral direita.",
        hideSidebarSuggestions: "Esconder sugestoes da lateral",
        hideSidebarSuggestionsDesc: "Remove o bloco de sugestoes na barra lateral direita.",
        hideMessagesOverlay: "Esconder overlay de mensagens",
        hideMessagesOverlayDesc: "Esconde o painel flutuante de mensagens.",
        hideMetaMenuButton: "Esconder botao 'Tambem da Meta'",
        hideMetaMenuButtonDesc: "Esconde a entrada 'Tambem da Meta' no menu lateral.",
        showSidebarAvatarPreview: "Mostrar preview de avatar na lateral",
        showSidebarAvatarPreviewDesc: "Mostra uma tooltip com avatar maior ao passar o mouse nas sugestoes.",
        hideFloatingRepost: "Esconder bolha de Repostagem",
        hideFloatingRepostDesc: "Esconde a bolha flutuante de repostagem sobre os posts.",
      // UI Theme
      uiTheme: "Tema do Instagram",
      uiThemeDesc: "Force o Instagram a usar tema claro, escuro ou preferencia do sistema.",
      uiThemeAuto: "Automatico",
      uiThemeLight: "Claro",
      uiThemeDark: "Escuro"
  };

const STRINGS: Record<Exclude<UiLanguage, "auto">, Messages> = {
  en: EN,
  pt_BR: PT_BR,
  es: EN,
  fr: EN,
  de: EN
};

const localeFileCache: Partial<Record<Exclude<UiLanguage, "auto">, Messages>> = {};

function normalizeLocaleFile(payload: unknown): Messages {
  if (!payload || typeof payload !== "object") return {};
  const out: Messages = {};
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    if (!value || typeof value !== "object") continue;
    const message = (value as Record<string, unknown>).message;
    if (typeof message === "string") {
      out[key] = message;
    }
  }
  return out;
}

async function loadLocaleFile(language: Exclude<UiLanguage, "auto">): Promise<void> {
  if (localeFileCache[language]) return;
  try {
    const url = chrome.runtime.getURL(`_locales/${language}/messages.json`);
    const response = await fetch(url);
    if (!response.ok) {
      localeFileCache[language] = {};
      return;
    }
    const data = await response.json();
    localeFileCache[language] = normalizeLocaleFile(data);
  } catch {
    localeFileCache[language] = {};
  }
}

function resolveLanguage(language: UiLanguage): Exclude<UiLanguage, "auto"> {
  if (language !== "auto") return language;
  const extensionUiLanguage = (() => {
    try {
      if (typeof chrome !== "undefined" && chrome.i18n?.getUILanguage) {
        return chrome.i18n.getUILanguage();
      }
    } catch {
      // Ignore unavailable extension API/context invalidation and fallback below.
    }
    return "";
  })();

  const browserLanguage =
    typeof navigator !== "undefined" && typeof navigator.language === "string"
      ? navigator.language
      : "";

  const ui = (extensionUiLanguage || browserLanguage || "en").toLowerCase();
  if (ui.startsWith("pt")) return "pt_BR";
  if (ui.startsWith("es")) return "es";
  if (ui.startsWith("fr")) return "fr";
  if (ui.startsWith("de")) return "de";
  return "en";
}

export function t(key: string, language: UiLanguage = "auto"): string {
  const lang = resolveLanguage(language);
  return localeFileCache[lang]?.[key] || STRINGS[lang][key] || EN[key] || key;
}

export async function initI18n(language: UiLanguage = "auto"): Promise<void> {
  const lang = resolveLanguage(language);
  await Promise.all([loadLocaleFile("en"), loadLocaleFile(lang)]);
}

export function applyI18n(root: ParentNode = document, language: UiLanguage = "auto"): void {
  const textNodes = root.querySelectorAll<HTMLElement>("[data-i18n]");
  textNodes.forEach((node) => {
    const key = node.dataset.i18n;
    if (!key) return;
    node.textContent = t(key, language);
  });

  const titleNodes = root.querySelectorAll<HTMLElement>("[data-i18n-title]");
  titleNodes.forEach((node) => {
    const key = node.dataset.i18nTitle;
    if (!key) return;
    node.title = t(key, language);
  });
}
