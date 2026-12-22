"""Compose the installed PoB2 DDS texture-array layers into WebP atlases.

Invoked by scripts/build-poe2-pob-dds-assets.mjs with a JSON job file.
"""
import io
import json
import os
import struct
import sys
from PIL import Image


class DdsArray:
    def __init__(self, path):
        self.path = path
        self.raw = open(path, "rb").read()
        if self.raw[:4] != b"DDS ":
            raise ValueError(f"not a DDS file: {path}")
        self.header = bytearray(self.raw[:148])
        self.array_size = struct.unpack_from("<I", self.raw, 140)[0]
        self.stride = (len(self.raw) - 148) // self.array_size
        self._cache = {}

    def layer(self, index):
        if index < 0 or index >= self.array_size:
            raise ValueError(f"{self.path}: layer {index + 1} outside array of {self.array_size}")
        if index not in self._cache:
            head = bytearray(self.header)
            struct.pack_into("<I", head, 140, 1)
            chunk = self.raw[148 + index * self.stride:148 + (index + 1) * self.stride]
            im = Image.open(io.BytesIO(bytes(head) + chunk)).convert("RGBA")
            im.load()
            self._cache[index] = im
        return self._cache[index]


def main(job_path):
    job = json.load(open(job_path, encoding="utf-8"))
    out_dir = job["outDir"]
    os.makedirs(out_dir, exist_ok=True)
    arrays = {}
    base_dir = os.path.dirname(os.path.abspath(job_path))
    for spec in job["jobs"]:
        cell_w, cell_h = spec["cellW"], spec["cellH"]
        cols = spec["cols"]
        rows = max(1, (len(spec["entries"]) + cols - 1) // cols)
        atlas = Image.new("RGBA", (cols * cell_w, rows * cell_h), (0, 0, 0, 0))
        for idx, ent in enumerate(spec["entries"]):
            path = os.path.join(base_dir, ent["file"])
            if path not in arrays:
                arrays[path] = DdsArray(path)
            layer = arrays[path].layer(ent["layer"])
            if ent.get("crop"):
                x, y, w, h = ent["crop"]
                layer = layer.crop((x, y, x + w, y + h))
            if ent.get("resizeW") and ent.get("resizeH"):
                layer = layer.resize((ent["resizeW"], ent["resizeH"]), Image.Resampling.LANCZOS)
            col = idx % cols
            row = idx // cols
            atlas.alpha_composite(layer, (col * cell_w, row * cell_h))
        dest = os.path.join(out_dir, spec["output"])
        # Lossy WebP at high quality keeps the 5k-icon atlas small; alpha is
        # preserved. Frames stay lossless-ish at q=95.
        q = 95 if "frames" in spec["output"] or "bgtree" in spec["output"] else 92
        atlas.save(dest, "WEBP", quality=q, method=6)
        print(f"{spec['output']}: {atlas.width}x{atlas.height}, {len(spec['entries'])} layers, {os.path.getsize(dest) // 1024} KiB")
    print(f"converted {len(job['jobs'])} atlas jobs into {out_dir}")


if __name__ == "__main__":
    main(sys.argv[1])
