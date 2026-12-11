"""Export an editable catalog record, or merge one record into the local catalog."""
import argparse
import json
import os
import tempfile
from pathlib import Path

CATALOG = Path(__file__).resolve().parents[1] / "app" / "catalog.json"
REQUIRED = {
    "music": ("id", "name", "artist", "album", "loop"),
    "backgrounds": ("id", "name", "names", "group", "url"),
    "characters": ("id", "name", "names", "code", "dbId", "icon", "model", "touch", "idle"),
    "events": ("id", "name"),
    "bursts": ("id", "character", "presentation"),
}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", type=Path, default=CATALOG)
    modes = parser.add_subparsers(dest="action", required=True)
    export = modes.add_parser("export")
    export.add_argument("kind", choices=REQUIRED)
    export.add_argument("id")
    export.add_argument("output", type=Path)
    merge = modes.add_parser("merge")
    merge.add_argument("file", type=Path)
    merge.add_argument("--replace", action="store_true", help="Update an existing ID")
    args = parser.parse_args()
    catalog = json.loads(args.catalog.read_bytes())
    if args.action == "export":
        entry = next((r for r in catalog[args.kind] if str(r["id"]) == args.id), None)
        if entry is None:
            parser.error("Unknown ID")
        document = {"kind": args.kind, "entry": entry}
        if args.kind == "music":
            document["albumCover"] = catalog["albums"][entry["album"]]
        with args.output.open("x", encoding="utf-8") as output:
            json.dump(document, output, ensure_ascii=False, indent=2)
        return
    document = json.loads(args.file.read_bytes())
    kind, entry = document["kind"], document["entry"]
    if kind not in REQUIRED or not isinstance(entry, dict):
        parser.error("Expected a supported kind and an entry object")
    missing = [key for key in REQUIRED[kind] if entry.get(key) is None]
    if missing:
        parser.error("Missing fields: " + ", ".join(missing))
    records = catalog[kind]
    index = next((n for n, r in enumerate(records) if str(r["id"]) == str(entry["id"])), None)
    if (index is not None) != args.replace:
        parser.error("Use --replace only when editing an existing ID")
    if index is not None and type(entry["id"]) is not type(records[index]["id"]):
        parser.error("Retain the original ID type")
    if kind == "music":
        album = entry["album"]
        if document.get("albumCover"):
            catalog["albums"][album] = document["albumCover"]
        if album not in catalog["albums"] or not isinstance(entry["id"], int):
            parser.error("A music entry needs a numeric ID and an album cover")
    if kind == "bursts" and not any(c["id"] == entry["character"] for c in catalog["characters"]):
        parser.error("Unknown burst character")
    if index is None:
        records.append(entry)
    else:
        records[index] = entry
    with tempfile.NamedTemporaryFile(dir=args.catalog.parent, delete=False, mode="w", encoding="utf-8") as out:
        json.dump(catalog, out, ensure_ascii=False, separators=(",", ":"))
    try:
        os.replace(out.name, args.catalog)
    finally:
        Path(out.name).unlink(missing_ok=True)

if __name__ == "__main__":
    main()
