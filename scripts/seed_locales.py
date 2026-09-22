import json
import pathlib


SEEDS = {
    "es": {
        "popupTitle": "Instagram Enhancer",
        "optionsTitle": "Instagram Enhancer - Opciones",
        "optionsHeader": "Configuracion de Instagram Enhancer",
        "language": "Idioma",
        "languageDesc": "Idioma mostrado en popup y opciones.",
        "tabHome": "Inicio",
        "tabDownload": "Descarga",
        "tabMedia": "Medios",
        "tabGeneral": "General",
        "tabHide": "Ocultar",
        "tabExport": "Exportar",
        "tabComments": "Comentarios",
        "settingsSaved": "Configuracion guardada.",
        "defaultsRestored": "Valores restaurados.",
        "save": "Guardar",
        "restoreDefaults": "Restaurar valores",
        "improvePerformance": "Mejorar rendimiento",
        "improvePerformanceDesc": "Equilibra rendimiento y fiabilidad de mensajes. Usa modo seguro por defecto y solo activa optimizaciones agresivas cuando el overlay de mensajes esta oculto y no hay una pagina de Direct abierta.",
        "showDownloadButton": "Mostrar botones de medios",
        "showOpenButton": "Mostrar boton abrir",
        "enableVideoControls": "Activar controles de video",
        "showMediaBarOnFeed": "Barra de medios en feed",
        "showMediaBarOnStories": "Barra de medios en historias",
        "showMediaBarOnPosts": "Barra de medios en posts",
        "showFullscreenButton": "Mostrar boton pantalla completa",
        "rememberVideoVolume": "Recordar volumen de video",
        "pauseVideoWhenLeaveWindow": "Pausar al salir de la ventana",
        "enableAutoloop": "Activar bucle automatico",
        "hideAds": "Ocultar anuncios",
        "hideMessagesOverlay": "Ocultar overlay de mensajes",
        "hideMetaMenuButton": "Ocultar boton 'Tambien de Meta'",
        "hideMessagesSeenStatus": "Ocultar estado 'visto'",
    },
    "fr": {
        "optionsTitle": "Instagram Enhancer - Options",
        "enabled": "Activer l'extension",
        "language": "Langue",
        "save": "Enregistrer",
        "restoreDefaults": "Restaurer",
        "settingsSaved": "Parametres enregistres.",
        "defaultsRestored": "Parametres restaures.",
        "tabHome": "Accueil",
        "tabGeneral": "General",
        "improvePerformance": "Ameliorer les performances",
    },
    "de": {
        "optionsTitle": "Instagram Enhancer - Optionen",
        "enabled": "Erweiterung aktivieren",
        "language": "Sprache",
        "save": "Speichern",
        "restoreDefaults": "Zurucksetzen",
        "settingsSaved": "Einstellungen gespeichert.",
        "defaultsRestored": "Standards wiederhergestellt.",
        "tabHome": "Start",
        "tabGeneral": "Allgemein",
        "improvePerformance": "Leistung verbessern",
    },
}


def main() -> None:
    base = pathlib.Path(__file__).resolve().parents[1]
    for locale, items in SEEDS.items():
        path = base / "_locales" / locale / "messages.json"
        data = json.loads(path.read_text(encoding="utf-8"))
        for key, message in items.items():
            data[key] = {"message": message}
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"seeded {locale}: {len(items)} keys")


if __name__ == "__main__":
    main()
