import json
import pathlib
import re


def extract_en_keys(i18n_path: pathlib.Path) -> list[str]:
    source = i18n_path.read_text(encoding="utf-8")
    start = source.index("const EN: Messages = {")
    end = source.index("};\n\nconst PT_BR: Messages = {")
    block = source[start + len("const EN: Messages = {") : end]
    return [m.group(1) for m in re.finditer(r'^\s*([A-Za-z0-9_]+):\s*"', block, re.MULTILINE)]


def sync_locale_file(file_path: pathlib.Path, keys: list[str]) -> tuple[int, int]:
    data = json.loads(file_path.read_text(encoding="utf-8"))
    before = len(data)
    for key in keys:
        data.setdefault(key, {"message": ""})
    file_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return before, len(data)


def main() -> None:
    base = pathlib.Path(__file__).resolve().parents[1]
    keys = extract_en_keys(base / "src" / "lib" / "i18n.ts")
    locales = ["en", "pt_BR", "es", "fr", "de"]

    for locale in locales:
        file_path = base / "_locales" / locale / "messages.json"
        before, after = sync_locale_file(file_path, keys)
        print(f"{locale}: {before} -> {after}")


if __name__ == "__main__":
    main()
