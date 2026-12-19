"""T78 pipeline: re-encode the Drive AAA container GLBs for web delivery.

The downloaded high-detail container models embed oversized 4K JPEGs
(~28 MB and ~19 MB of image data). This script decodes them, caps the
longest edge at 2048 px, re-encodes at quality 88, and repacks the GLB
binary/JSON chunks with corrected offsets. Geometry is untouched.

Run:  python3 tools_repack_containers.py
"""

import os
import struct
import json
import io
from PIL import Image

Image.MAX_IMAGE_PIXELS = None

HERE = os.path.dirname(os.path.abspath(__file__))
SRC_DIR = os.path.join(HERE, "..", "..", "google_drive")
OUT_DIR = os.path.join(HERE, "models")

JOBS = [
    ("industrial_construction_container_shipping_metal_red_01_xi4deiysc_high.glb",
     "container_red.glb"),
    ("industrial_construction_container_shipping_metal_blue_01_ujchdgxmw_high.glb",
     "container_blue.glb"),
]


def read_glb(path):
    with open(path, "rb") as fh:
        data = fh.read()
    magic, version, length = struct.unpack_from("<4sII", data, 0)
    assert magic == b"glTF", magic
    off = 12
    json_chunk = None
    bin_chunk = None
    while off < len(data):
        clen, ctype = struct.unpack_from("<I4s", data, off)
        off += 8
        payload = data[off:off + clen]
        off += clen
        if ctype == b"JSON":
            json_chunk = json.loads(payload.decode("utf-8"))
        elif ctype == b"BIN\x00":
            bin_chunk = payload
    return json_chunk, bin_chunk


def repack(js, bin_data, max_edge=2048, quality=88):
    images = js.get("images", [])
    views = js["bufferViews"]
    image_view_ids = {img["bufferView"] for img in images if "bufferView" in img}

    # Geometry and any other non-image data must keep their bytes: keep the
    # whole prefix of the BIN up to the end of the last non-image view and
    # append the re-encoded images after it (assert layout is front-loaded).
    geom_end = 0
    for i, bv in enumerate(views):
        if i not in image_view_ids:
            end = bv.get("byteOffset", 0) + bv["byteLength"]
            geom_end = max(geom_end, end)
    for i in image_view_ids:
        bv = views[i]
        assert bv.get("byteOffset", 0) >= geom_end, (
            "image views interleave with geometry; unsupported layout")
    prefix = bin_data[:geom_end]
    print(f"  preserved non-image prefix: {geom_end/1e6:.2f} MB "
          f"(views {sorted(set(range(len(views))) - image_view_ids)})")

    cursor = (-geom_end) % 4
    new_bin = prefix + b"\x00" * cursor
    cursor = len(new_bin)
    for i, img in enumerate(images):
        bv = views[img["bufferView"]]
        start = bv.get("byteOffset", 0)
        raw = bin_data[start:start + bv["byteLength"]]
        pil = Image.open(io.BytesIO(raw)).convert("RGB")
        w, h = pil.size
        scale = min(1.0, max_edge / max(w, h))
        if scale < 1.0:
            pil = pil.resize((max(1, int(w * scale)), max(1, int(h * scale))),
                             Image.LANCZOS)
        buf = io.BytesIO()
        pil.save(buf, format="JPEG", quality=quality, subsampling=1, optimize=True)
        blob = buf.getvalue()
        pad = (-len(blob)) % 4
        new_bin += blob + b"\x00" * pad
        bv["byteOffset"] = cursor
        bv["byteLength"] = len(blob)
        bv.pop("byteStride", None)
        cursor += len(blob) + pad
        print(f"  image[{i}] view={img['bufferView']} {w}x{h} "
              f"{len(raw)/1e6:.1f} MB -> {pil.width}x{pil.height} "
              f"{len(blob)/1e6:.2f} MB @ offset {bv['byteOffset']}")
    js["buffers"][0]["byteLength"] = len(new_bin)
    return js, new_bin


def write_glb(path, js, bin_data):
    json_bytes = json.dumps(js, separators=(",", ":")).encode("utf-8")
    json_pad = (-len(json_bytes)) % 4
    json_bytes += b" " * json_pad
    bin_pad = (-len(bin_data)) % 4
    bin_bytes = bin_data + b"\x00" * bin_pad
    total = 12 + 8 + len(json_bytes) + 8 + len(bin_bytes)
    with open(path, "wb") as fh:
        fh.write(struct.pack("<4sII", b"glTF", 2, total))
        fh.write(struct.pack("<I4s", len(json_bytes), b"JSON"))
        fh.write(json_bytes)
        fh.write(struct.pack("<I4s", len(bin_bytes), b"BIN\x00"))
        fh.write(bin_bytes)
    print(f"  wrote {path} {total/1e6:.2f} MB")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for src_name, out_name in JOBS:
        src = os.path.join(SRC_DIR, src_name)
        print(f"== {src_name}")
        js, bin_data = read_glb(src)
        # report material wiring for sanity
        for m in js.get("materials", []):
            pbr = m.get("pbrMetallicRoughness", {})
            slots = []
            for slot in ("baseColorTexture", "metallicRoughnessTexture",
                         "normalTexture", "occlusionTexture", "emissiveTexture"):
                if slot in pbr or slot in m:
                    t = pbr.get(slot) or m.get(slot)
                    slots.append(f"{slot}=img{t['index']}")
            print("  material:", m.get("name"), " ".join(slots))
        js2, bin2 = repack(js, bin_data)
        write_glb(os.path.join(OUT_DIR, out_name), js2, bin2)


if __name__ == "__main__":
    main()
