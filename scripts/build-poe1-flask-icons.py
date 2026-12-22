"""Build the real in-game PoE1 flask bottle icons from the three-panel GGG sheet.

The bundled PoE1 base/unique icon manifest points at 234x156 GGG flask sheets:
[complete overlay][glass][liquid]. Rendering the sheet directly made every flask
look like three tiny objects. This composites the layers once into a single
78x156 bottle and writes a compact manifest used by build-icons.js.

Run after a PoE1 icon manifest refresh:
    python scripts/build-poe1-flask-icons.py
"""
from __future__ import annotations

import hashlib
import io
import json
from pathlib import Path
from urllib.request import Request, urlopen

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / "data" / "poe1" / "base-icons.json"
OUT_DIR = ROOT / "data" / "poe1" / "flask-icons"
OUT_MANIFEST = ROOT / "data" / "poe1" / "flask-icons.json"


def download(url: str) -> bytes:
    req = Request(url, headers={"User-Agent": "Nyxih-flask-icon-builder/1.0"})
    with urlopen(req, timeout=45) as response:
        return response.read()


def bottle_from_sheet(data: bytes) -> Image.Image | None:
    source = Image.open(io.BytesIO(data)).convert("RGBA")
    if source.size == (234, 156):
        overlay = source.crop((0, 0, 78, 156))
        glass = source.crop((78, 0, 156, 156))
        liquid = source.crop((156, 0, 234, 156))
        return Image.alpha_composite(Image.alpha_composite(glass, liquid), overlay)
    if source.width <= 100 and source.height >= source.width:
        return source
    return None


def main() -> None:
    source = json.loads(ICONS.read_text(encoding="utf8"))
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for old in OUT_DIR.glob("*.png"):
        old.unlink()
    manifest = {"source": "web.poecdn.com PoE1 flask sheets; composited glass+liquid+overlay", "base": {}, "unique": {}}
    downloaded: dict[str, str | None] = {}
    skipped = []
    for category in ("base", "unique"):
        for name, url in (source.get(category) or {}).items():
            if "/Flasks/" not in str(url):
                continue
            if category == "base" and not name.lower().endswith(("flask", "tincture")):
                continue
            if url not in downloaded:
                stem = url.rsplit("/", 1)[-1].rsplit(".", 1)[0]
                digest = hashlib.sha1(url.encode()).hexdigest()[:8]
                filename = f"poe1-flask-{stem.lower()}-{digest}.png"
                try:
                    bottle = bottle_from_sheet(download(url))
                except Exception as error:  # noqa: BLE001 - report and keep remote fallback
                    print(f"skip {name}: {error}")
                    bottle = None
                if bottle is None:
                    skipped.append(name)
                    downloaded[url] = None
                else:
                    bottle.save(OUT_DIR / filename, optimize=True)
                    downloaded[url] = filename
            filename = downloaded[url]
            if filename:
                manifest[category][name.strip().lower()] = filename
    OUT_MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf8")
    print(
        f"wrote {OUT_MANIFEST.relative_to(ROOT)}: base {len(manifest['base'])}, unique {len(manifest['unique'])}, "
        f"{len(list(OUT_DIR.glob('*.png')))} images, skipped {len(skipped)}"
    )
    if skipped:
        print("skipped:", ", ".join(skipped))


if __name__ == "__main__":
    main()
