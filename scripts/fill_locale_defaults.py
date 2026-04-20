import json
import pathlib
import re


def extract_messages(source: str, const_name: str) -> dict[str, str]:
    start = source.index(f"const {const_name}: Messages = {{")
    end = source.index("};", start)
    block = source[start:end]
    out: dict[str, str] = {}
    pattern = re.compile(r'^\s*([A-Za-z0-9_]+):\s*"((?:[^"\\]|\\.)*)",?\s*$', re.MULTILINE)
    for match in pattern.finditer(block):
        key = match.group(1)
        value = bytes(match.group(2), "utf-8").decode("unicode_escape")
        out[key] = value
    return out


def load_json(path: pathlib.Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path: pathlib.Path, data: dict) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    root = pathlib.Path(__file__).resolve().parents[1]
    i18n_source = (root / "src" / "lib" / "i18n.ts").read_text(encoding="utf-8")

    en_defaults = extract_messages(i18n_source, "EN")
    pt_defaults = extract_messages(i18n_source, "PT_BR")

    locale_defaults: dict[str, dict[str, str]] = {
        "en": en_defaults,
        "pt_BR": pt_defaults,
        "es": en_defaults,
        "fr": en_defaults,
        "de": en_defaults,
    }

    for locale, defaults in locale_defaults.items():
        path = root / "_locales" / locale / "messages.json"
        data = load_json(path)
        updated = 0

        for key, message in defaults.items():
            entry = data.get(key)
            if not isinstance(entry, dict):
                data[key] = {"message": message}
                updated += 1
                continue

            current = entry.get("message")
            if not isinstance(current, str) or current.strip() == "":
                entry["message"] = message
                updated += 1

        save_json(path, data)
        print(f"{locale}: filled {updated} keys")


if __name__ == "__main__":
    main()
