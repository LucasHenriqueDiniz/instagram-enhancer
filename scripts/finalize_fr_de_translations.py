import json
import pathlib


FR_UPDATES = {
    "popupTitle": "Instagram Enhancer",
    "optionsTitle": "Instagram Enhancer - Parametres",
    "optionsTabChangelog": "Historique",
    "optionsPanelMediaDesc": "Personnalisez le comportement de lecture video et les barres de controle.",
    "optionsSectionCore": "Principal",
    "optionsSectionDisplay": "Affichage",
    "optionsDonateTitle": "Soutien",
    "optionsDonateHeadline": "Gardez Instagram Enhancer en vie",
    "enabledDesc": "Interrupteur principal pour toutes les ameliorations.",
    "enableVideoControls": "Activer les controles video",
    "rememberVideoVolumeDesc": "Garde le meme niveau de volume entre les videos.",
    "enableAutoloop": "Activer la boucle auto",
    "exportRiskConsentDesc": "Je comprends qu'un scraping agressif peut declencher des blocages temporaires ou des restrictions de compte.",
    "exportMinDelay": "Delai minimum (ms)",
    "exportMinDelayDesc": "Des valeurs faibles augmentent le risque de blocage. Gardez au-dessus de 1200ms.",
    "themeAuto": "Auto",
    "layoutIcon": "Icone seulement",
    "layoutText": "Icone + texte",
    "languageAuto": "Auto (navigateur)",
    "languagePtBr": "Portugais (BR)",
    "improvePerformanceDesc": "Equilibre les performances et la fiabilite des messages. Utilise le mode sur par defaut et active le mode agressif seulement quand l'overlay des messages est masque et qu'aucune page Direct n'est ouverte.",
    "defaultsRestored": "Parametres restaurés.",
    "tabMedia": "Media",
    "tabGeneral": "General",
    "tabBemEstar": "Bien-etre",
    "hideUiSection": "Interface et distractions",
    "hideSocialSection": "Social",
    "homeMediaLabel": "Media",
    "exportTarget": "Profil",
    "exportTargetDesc": "Utilisez @nom_utilisateur ou l'URL complete du profil Instagram.",
    "exportMode": "Type",
    "exportDelay": "Delai (ms)",
    "exportStart": "Demarrer",
    "exportContinue": "Continuer",
    "exportReset": "Reinitialiser",
    "exportSummary": "Exportateur:",
    "exportCollected": "Collectes:",
    "exportLowDelayWarning": "Un delai faible augmente le risque de blocage. A utiliser avec prudence.",
    "exportStarted": "Export demarre.",
    "commentExportPostUrlDesc": "Collez un lien comme: https://www.instagram.com/p/DW82nb6EaAq/",
    "commentExportLoadMore": "Charger plus",
    "commentExportCopied": "Copie dans le presse-papiers !",
    "hideStoriesMainPageDesc": "Masque la section des stories sur la page principale.",
    "hideVanityMetricsDesc": "Masque le nombre de likes et de commentaires.",
    "hideNotesDesc": "Masque les notes et le statut d'activite.",
    "blockVideos": "Bloquer les videos",
    "blockVideosDesc": "Bloque le chargement de tout contenu video.",
    "blockImages": "Bloquer les images",
    "blockImagesDesc": "Bloque le chargement de tout contenu image.",
    "generalSection": "General",
    "hideMessagesSeenStatusDesc": "Masque le statut 'vu' dans les messages directs.",
    "wellbeingDisplay": "Affichage",
    "appearanceSection": "Apparence",
    "grayscaleMode": "Mode niveaux de gris",
    "grayscaleModeDesc": "Convertit l'interface Instagram en niveaux de gris.",
    "grayScaleModeDesc": "Convertit l'interface Instagram en niveaux de gris.",
    "squareShape": "Format carre",
    "squareShapeDesc": "Applique un style carre dans l'interface Instagram, surtout sur les avatars.",
    "hideSidebarSuggestionsDesc": "Supprime le bloc de suggestions de la barre laterale droite.",
    "hideMessagesOverlayDesc": "Masque le panneau flottant des messages.",
    "hideMetaMenuButtonDesc": "Masque l'entree 'Aussi de Meta' dans le menu lateral.",
    "showSidebarAvatarPreviewDesc": "Affiche une infobulle avec un avatar plus grand au survol des suggestions.",
    "uiThemeAuto": "Auto",
}


DE_UPDATES = {
    "optionsTabChangelog": "Anderungsverlauf",
    "optionsSectionVideoControls": "Video-Steuerung",
    "optionsSectionCore": "Kern",
    "optionsSectionDisplay": "Anzeige",
    "optionsDonateTitle": "Unterstutzung",
    "optionsDonateDesc": "Wenn dir diese Erweiterung hilft, kannst du das Projekt unterstutzen.",
    "optionsDonateHeadline": "Halte Instagram Enhancer am Leben",
    "enabledDesc": "Hauptschalter fur alle Verbesserungen.",
    "enableAutoloop": "Autoloop aktivieren",
    "enableAutoloopDesc": "Videos werden nach dem Ende automatisch neu gestartet.",
    "showProfileExportShortcutDesc": "Fugt auf Profilseiten eine Export-Info-Aktion zum Vorbefullen des Exporters hinzu.",
    "exportRiskConsent": "Risiko-Zustimmung fur Export",
    "exportRiskConsentDesc": "Ich verstehe, dass aggressives Scraping zu temporaren Sperren oder Kontoeinschrankungen fuhren kann.",
    "exportMinDelay": "Mindestverzogerung (ms)",
    "exportMinDelayDesc": "Niedrige Werte erhohen das Sperr-Risiko. Halte es uber 1200ms.",
    "themeAuto": "Auto",
    "layoutIcon": "Nur Symbol",
    "layoutText": "Symbol + Text",
    "languageAuto": "Auto (Browser)",
    "languagePtBr": "Portugiesisch (BR)",
    "improvePerformanceDesc": "Balanciert Leistung und Zuverlassigkeit von Nachrichten. Nutzt standardmassig den sicheren Modus und aktiviert aggressive Optimierungen nur, wenn das Nachrichten-Overlay ausgeblendet ist und keine Direct-Seite geoffnet ist.",
    "defaultsRestored": "Standards wiederhergestellt.",
    "tabDownload": "Download",
    "tabExport": "Export",
    "tabBemEstar": "Wohlbefinden",
    "hideFeedNavSection": "Feed und Navigation",
    "hideUiSection": "Oberflache und Ablenkungen",
    "hideSocialSection": "Sozial",
    "extensionActive": "Erweiterung aktiv",
    "homeDownloadLabel": "Download",
    "homeExportLabel": "Export",
    "exportTarget": "Profil",
    "exportTargetDesc": "Nutze @benutzername oder die vollstandige Instagram-Profil-URL.",
    "exportMode": "Typ",
    "exportDelay": "Verzogerung (ms)",
    "exportStart": "Starten",
    "exportContinue": "Fortsetzen",
    "exportReset": "Zurucksetzen",
    "exportCsv": "CSV herunterladen",
    "exportSummary": "Exporter:",
    "exportCollected": "Gesammelt:",
    "exportLowDelayWarning": "Niedrige Verzogerung erhoht das Sperr-Risiko. Mit Vorsicht verwenden.",
    "exportStarted": "Export gestartet.",
    "commentExportPostUrlDesc": "Fuge einen Link ein wie: https://www.instagram.com/p/DW82nb6EaAq/",
    "commentExportLoadMore": "Mehr laden",
    "commentExportDownloadJson": "JSON herunterladen",
    "commentExportDownloadCsv": "CSV herunterladen",
    "commentExportCopied": "In die Zwischenablage kopiert!",
    "hideVanityMetricsDesc": "Blendet Like- und Kommentarzahlen aus.",
    "hideNotesDesc": "Blendet Notizen und Aktivitatsstatus aus.",
    "hideMessagesSeenStatusDesc": "Blendet den 'Gesehen'-Status in Direktnachrichten aus.",
    "wellbeingReelsStories": "Reels und Stories",
    "wellbeingDisplay": "Anzeige",
    "appearanceSection": "Erscheinungsbild",
    "grayscaleMode": "Graustufenmodus",
    "grayscaleModeDesc": "Wandelt die Instagram-Oberflache in Graustufen um.",
    "grayScaleModeDesc": "Wandelt die Instagram-Oberflache in Graustufen um.",
    "squareShape": "Quadratisches Format",
    "squareShapeDesc": "Wendet ein quadratisches Aussehen in der Instagram-Oberflache an, besonders bei Avataren.",
    "hideSidebarSuggestionsDesc": "Entfernt den Vorschlagsblock in der rechten Seitenleiste.",
    "hideMessagesOverlayDesc": "Blendet das schwebende Nachrichten-Overlay aus.",
    "hideMetaMenuButtonDesc": "Blendet den Eintrag 'Auch von Meta' im Seitenmenu aus.",
    "showSidebarAvatarPreviewDesc": "Zeigt einen grosseren Avatar-Tooltip beim Hover uber Seitenleisten-Vorschlage.",
    "uiThemeAuto": "Auto",
}


def update_locale(path: pathlib.Path, updates: dict[str, str]) -> None:
    data = json.loads(path.read_text(encoding="utf-8"))
    applied = 0
    for key, value in updates.items():
        if key in data and isinstance(data[key], dict):
            data[key]["message"] = value
            applied += 1
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{path.parent.name}: applied {applied} updates")


def main() -> None:
    root = pathlib.Path(__file__).resolve().parents[1]
    update_locale(root / "_locales" / "fr" / "messages.json", FR_UPDATES)
    update_locale(root / "_locales" / "de" / "messages.json", DE_UPDATES)


if __name__ == "__main__":
    main()
