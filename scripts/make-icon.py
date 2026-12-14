"""Build the Nyxih app and tray icons from the master logo.

Source art: assets/branding/nyxih_logo_512.png (transparent gradient N).
Outputs: build/icon.png, build/icon.ico, build/icon-256.png,
         src/main/assets/tray.ico
"""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "assets" / "branding" / "nyxih_logo_512.png"


def main():
    logo = Image.open(SOURCE).convert("RGBA")

    app_icon = logo.resize((512, 512), Image.LANCZOS)
    app_icon.save(ROOT / "build" / "icon.png")
    app_icon.resize((256, 256), Image.LANCZOS).save(ROOT / "build" / "icon-256.png")
    app_icon.save(
        ROOT / "build" / "icon.ico",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )

    # The tray renders at 16-32 px; keep the same transparent mark so it reads
    # on both dark and light Windows taskbars.
    tray = logo.resize((64, 64), Image.LANCZOS)
    tray.save(
        ROOT / "src" / "main" / "assets" / "tray.ico",
        sizes=[(16, 16), (20, 20), (24, 24), (32, 32), (40, 40), (48, 48), (64, 64)],
    )
    print("Nyxih icons written")


if __name__ == "__main__":
    main()
