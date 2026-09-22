import json
import pathlib
import re


def apply_replacements(text: str, replacements: list[tuple[str, str]]) -> str:
    out = text
    for src, dst in replacements:
        out = re.sub(src, dst, out, flags=re.IGNORECASE)
    return out


FR_REPLACEMENTS = [
    (r"\bInstagram Enhancer - Options\b", "Instagram Enhancer - Options"),
    (r"\bSettings\b", "Parametres"),
    (r"\bsettings\b", "parametres"),
    (r"\bFeatures\b", "Fonctionnalites"),
    (r"\bDonate\b", "Faire un don"),
    (r"\bSupport\b", "Support"),
    (r"\bEnable extension\b", "Activer l'extension"),
    (r"\bLanguage\b", "Langue"),
    (r"\bSave\b", "Enregistrer"),
    (r"\bRestore defaults\b", "Restaurer les valeurs"),
    (r"\bSettings saved\.\b", "Parametres enregistres."),
    (r"\bDefaults restored\.\b", "Valeurs restaurees."),
    (r"\bHome\b", "Accueil"),
    (r"\bDownload\b", "Telecharger"),
    (r"\bMedia\b", "Media"),
    (r"\bGeneral\b", "General"),
    (r"\bExport\b", "Exporter"),
    (r"\bComments\b", "Commentaires"),
    (r"\bHide\b", "Masquer"),
    (r"\bPrivacy\b", "Confidentialite"),
    (r"\bAds\b", "Publicites"),
    (r"\bShow\b", "Afficher"),
    (r"\bHide\b", "Masquer"),
    (r"\bbutton\b", "bouton"),
    (r"\bbuttons\b", "boutons"),
    (r"\bvideo\b", "video"),
    (r"\bvideos\b", "videos"),
    (r"\bimage\b", "image"),
    (r"\bimages\b", "images"),
    (r"\bstories\b", "stories"),
    (r"\bfeed\b", "fil"),
    (r"\bpost\b", "publication"),
    (r"\bposts\b", "publications"),
    (r"\bfullscreen\b", "plein ecran"),
    (r"\bRemember\b", "Memoriser"),
    (r"\bPause\b", "Mettre en pause"),
    (r"\bwindow\b", "fenetre"),
    (r"\bactive\b", "actif"),
    (r"\btab\b", "onglet"),
    (r"\btheme\b", "theme"),
    (r"\blayout\b", "mise en page"),
    (r"\blight\b", "clair"),
    (r"\bdark\b", "sombre"),
    (r"\bAuto \(browser\)\b", "Auto (navigateur)"),
    (r"\bEnglish\b", "Anglais"),
    (r"\bPortuguese \(BR\)\b", "Portugais (BR)"),
    (r"\bSpanish\b", "Espagnol"),
    (r"\bFrench\b", "Francais"),
    (r"\bGerman\b", "Allemand"),
    (r"\bImprove performance\b", "Ameliorer les performances"),
    (r"\bOpen full settings\b", "Ouvrir les parametres complets"),
    (r"\bfollowers\b", "abonnes"),
    (r"\bfollowing\b", "abonnements"),
    (r"\bRunning\b", "En cours"),
    (r"\bPaused\b", "En pause"),
    (r"\bFinished\b", "Termine"),
    (r"\bIdle\b", "Inactif"),
    (r"\bError\b", "Erreur"),
    (r"\berrors\b", "erreurs"),
    (r"\bCopied to clipboard!\b", "Copie dans le presse-papiers !"),
    (r"\bInvalid Instagram URL\b", "URL Instagram invalide"),
]


DE_REPLACEMENTS = [
    (r"\bInstagram Enhancer - Options\b", "Instagram Enhancer - Optionen"),
    (r"\bSettings\b", "Einstellungen"),
    (r"\bsettings\b", "einstellungen"),
    (r"\bFeatures\b", "Funktionen"),
    (r"\bDonate\b", "Spenden"),
    (r"\bEnable extension\b", "Erweiterung aktivieren"),
    (r"\bLanguage\b", "Sprache"),
    (r"\bSave\b", "Speichern"),
    (r"\bRestore defaults\b", "Standards wiederherstellen"),
    (r"\bSettings saved\.\b", "Einstellungen gespeichert."),
    (r"\bDefaults restored\.\b", "Standards wiederhergestellt."),
    (r"\bHome\b", "Start"),
    (r"\bDownload\b", "Download"),
    (r"\bMedia\b", "Medien"),
    (r"\bGeneral\b", "Allgemein"),
    (r"\bExport\b", "Export"),
    (r"\bComments\b", "Kommentare"),
    (r"\bHide\b", "Ausblenden"),
    (r"\bPrivacy\b", "Datenschutz"),
    (r"\bAds\b", "Anzeigen"),
    (r"\bShow\b", "Anzeigen"),
    (r"\bbutton\b", "Schaltflache"),
    (r"\bbuttons\b", "Schaltflachen"),
    (r"\bvideo\b", "Video"),
    (r"\bvideos\b", "Videos"),
    (r"\bimage\b", "Bild"),
    (r"\bimages\b", "Bilder"),
    (r"\bstories\b", "Stories"),
    (r"\bfeed\b", "Feed"),
    (r"\bpost\b", "Beitrag"),
    (r"\bposts\b", "Beitrage"),
    (r"\bfullscreen\b", "Vollbild"),
    (r"\bRemember\b", "Merken"),
    (r"\bPause\b", "Pausieren"),
    (r"\bwindow\b", "Fenster"),
    (r"\btab\b", "Tab"),
    (r"\btheme\b", "Thema"),
    (r"\blayout\b", "Layout"),
    (r"\blight\b", "Hell"),
    (r"\bdark\b", "Dunkel"),
    (r"\bAuto \(browser\)\b", "Auto (Browser)"),
    (r"\bEnglish\b", "Englisch"),
    (r"\bPortuguese \(BR\)\b", "Portugiesisch (BR)"),
    (r"\bSpanish\b", "Spanisch"),
    (r"\bFrench\b", "Franzosisch"),
    (r"\bGerman\b", "Deutsch"),
    (r"\bImprove performance\b", "Leistung verbessern"),
    (r"\bOpen full settings\b", "Vollstandige Einstellungen offnen"),
    (r"\bfollowers\b", "Follower"),
    (r"\bfollowing\b", "Abonniert"),
    (r"\bRunning\b", "Lauft"),
    (r"\bPaused\b", "Pausiert"),
    (r"\bFinished\b", "Beendet"),
    (r"\bIdle\b", "Leerlauf"),
    (r"\bError\b", "Fehler"),
    (r"\berrors\b", "Fehler"),
    (r"\bCopied to clipboard!\b", "In die Zwischenablage kopiert!"),
    (r"\bInvalid Instagram URL\b", "Ungultige Instagram-URL"),
]


def translate_fr(text: str) -> str:
    return apply_replacements(text, FR_REPLACEMENTS)


def translate_de(text: str) -> str:
    return apply_replacements(text, DE_REPLACEMENTS)


def translate_locale(root: pathlib.Path, locale: str, fn) -> None:
    en_path = root / "_locales" / "en" / "messages.json"
    locale_path = root / "_locales" / locale / "messages.json"

    en_data = json.loads(en_path.read_text(encoding="utf-8"))
    locale_data = json.loads(locale_path.read_text(encoding="utf-8"))

    changed = 0
    for key, en_entry in en_data.items():
        if key in {"extName", "actionTitle"}:
            continue
        en_message = en_entry.get("message", "") if isinstance(en_entry, dict) else ""
        if not isinstance(en_message, str) or not en_message:
            continue
        target = fn(en_message)
        if key not in locale_data or not isinstance(locale_data[key], dict):
            locale_data[key] = {"message": target}
            changed += 1
            continue
        if locale_data[key].get("message") != target:
            locale_data[key]["message"] = target
            changed += 1

    locale_path.write_text(json.dumps(locale_data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{locale}: translated {changed} keys")


def main() -> None:
    root = pathlib.Path(__file__).resolve().parents[1]
    translate_locale(root, "fr", translate_fr)
    translate_locale(root, "de", translate_de)


if __name__ == "__main__":
    main()
