"""T78 pipeline: convert downloaded Drive 4K Quixel scans into web PBR texture sets.

Reads the extracted archives under /tmp/tex_extract and writes optimized
JPEG maps (albedo / normal / roughness / ao / metalness) plus three small
procedural sets (ground, timber, concrete) into textures_web/.

Run:  python3 tools_process_drive_textures.py
"""

import os
import json
import numpy as np
from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None

SRC = "/tmp/tex_extract"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "textures_web")

# key -> (source folder, resolution, explicit files or ue prefix)
SETS = {
    "corrugated_sin": (
        "corrugated_metal_sheet_ubynbe0dy_4k_ue_high", 2048,
        {"ue": "Textures/T_ubynbe0dy_4K"}),
    "corrugated_rib": (
        "corrugated_metal_sheet_ucmlcizew_4k", 1024,
        {"albedo": "Corrugated_Metal_Sheet_ucmlcizew_4K_BaseColor.jpg",
         "normal": "Corrugated_Metal_Sheet_ucmlcizew_4K_Normal.jpg",
         "rough": "Corrugated_Metal_Sheet_ucmlcizew_4K_Roughness.jpg",
         "ao": "Corrugated_Metal_Sheet_ucmlcizew_4K_AO.jpg"}),
    # NOTE: the scan's Metalness.jpg is effectively all zeros (verified
    # p95 = 0), so metalness falls back to the saturation heuristic below.
    "standing_seam": (
        "metal_sheet_tlbmdexn_4k", 1024,
        {"albedo": "Metal_Sheet_tlbmdexn_4K_BaseColor.jpg",
         "normal": "Metal_Sheet_tlbmdexn_4K_Normal.jpg",
         "rough": "Metal_Sheet_tlbmdexn_4K_Roughness.jpg",
         "ao": "Metal_Sheet_tlbmdexn_4K_AO.jpg"}),
    "rust_galv": (
        "rusty_metal_sheet_tdljebpl_4k_ue_high", 1024,
        {"ue": "Textures/T_tdljebpl_4k"}),
    "corten": (
        "rusty_metal_sheet_ucglcbdn_4k", 1024,
        {"albedo": "Rusty_Metal_Sheet_ucglcbdn_4K_BaseColor.jpg",
         "normal": "Rusty_Metal_Sheet_ucglcbdn_4K_Normal.jpg",
         "rough": "Rusty_Metal_Sheet_ucglcbdn_4K_Roughness.jpg",
         "ao": "Rusty_Metal_Sheet_ucglcbdn_4K_AO.jpg"}),
    "painted_peel": (
        "rusty_painted_metal_sheet_xhtnbhlg_4k", 2048,
        {"albedo": "Rusty_Painted_Metal_Sheet_xhtnbhlg_4K_BaseColor.jpg",
         "normal": "Rusty_Painted_Metal_Sheet_xhtnbhlg_4K_Normal.jpg",
         "rough": "Rusty_Painted_Metal_Sheet_xhtnbhlg_4K_Roughness.jpg",
         "ao": "Rusty_Painted_Metal_Sheet_xhtnbhlg_4K_AO.jpg"}),
    "green_blister": (
        "rusty_green_metal_sheet_tj3rdiobw_4k_ue_high", 1024,
        {"ue": "Textures/T_tj3rdiobw_4K"}),
}


def load(path, size=None):
    """Load RGB, scaling the longest edge to `size` while keeping aspect."""
    img = Image.open(path)
    img = img.convert("RGB")
    if size and max(img.size) != size:
        scale = size / max(img.size)
        w = max(1, round(img.width * scale))
        h = max(1, round(img.height * scale))
        img = img.resize((w, h), Image.LANCZOS)
    return img


def to_gray_jpg(arr, path, q=92):
    Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), "L").save(
        path, quality=q, subsampling=0)


def save_rgb_jpg(img, path, q=86):
    img.save(path, quality=q, subsampling=1, optimize=True)


def blur(arr, radius=2.0):
    img = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), "L")
    img = img.filter(ImageFilter.BoxBlur(radius))
    return np.asarray(img).astype(np.float32) / 255.0


def heuristic_metal(albedo_img):
    """Exposed bare steel is low-saturation; paint and rust are saturated."""
    a = np.asarray(albedo_img).astype(np.float32) / 255.0
    mx = a.max(axis=2)
    mn = a.min(axis=2)
    sat = np.where(mx > 1e-4, (mx - mn) / np.maximum(mx, 1e-4), 0.0)
    metal = np.clip(1.0 - 1.9 * sat, 0.0, 1.0)
    # Very dark grime stays dielectric-ish; keep a floor of 0.
    metal *= np.clip(mx * 3.0, 0.0, 1.0)
    return blur(metal, 2.0)


def process_set(key, folder, size, files):
    src = os.path.join(SRC, folder)
    dst = os.path.join(OUT, key)
    os.makedirs(dst, exist_ok=True)
    report = {"size": size}

    if "ue" in files:
        base = os.path.join(src, files["ue"])
        albedo = load(base + "_B.png", size)
        normal = load(base + "_N.png", size)
        orm = load(base + "_ORM.png", size)
        o = np.asarray(orm).astype(np.float32) / 255.0
        ao, rough, metal = o[..., 0], o[..., 1], o[..., 2]
    else:
        albedo = load(os.path.join(src, files["albedo"]), size)
        normal = load(os.path.join(src, files["normal"]), size)
        rough = np.asarray(load(os.path.join(src, files["rough"]), size)).astype(
            np.float32)[..., 0] / 255.0
        ao = None
        metal = None
        if "ao" in files:
            ao = np.asarray(load(os.path.join(src, files["ao"]), size)).astype(
                np.float32)[..., 0] / 255.0
        if "metal" in files:
            metal = np.asarray(load(os.path.join(src, files["metal"]), size)).astype(
                np.float32)[..., 0] / 255.0

    save_rgb_jpg(albedo, os.path.join(dst, "albedo.jpg"), 86)
    save_rgb_jpg(normal, os.path.join(dst, "normal.jpg"), 92)
    to_gray_jpg(rough, os.path.join(dst, "rough.jpg"))
    if ao is not None:
        to_gray_jpg(ao, os.path.join(dst, "ao.jpg"))
    if metal is None:
        metal = heuristic_metal(albedo)
        report["metal_source"] = "heuristic"
    else:
        report["metal_source"] = "scan"
    to_gray_jpg(metal, os.path.join(dst, "metal.jpg"))

    # quick stats for the write-up
    a = np.asarray(albedo.resize((64, 64))).astype(np.float32) / 255.0
    report["mean_rgb"] = [round(float(x), 3) for x in a.reshape(-1, 3).mean(axis=0)]
    report["metal_mean"] = round(float(metal.mean()), 3)
    report["rough_mean"] = round(float(rough.mean()), 3)
    print(f"[set] {key}: {size}px  mean_rgb={report['mean_rgb']} "
          f"metal={report['metal_mean']} rough={report['rough_mean']}")
    return report


# ---------------------------------------------------------------- procedural
def fbm(h, w, seed, octaves=5, base=4):
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32)
    amp, total = 0.5, 0.0
    for o in range(octaves):
        g = base * (2 ** o)
        grid = rng.random((g, g)).astype(np.float32)
        ys = np.linspace(0, g, h, endpoint=False)
        xs = np.linspace(0, g, w, endpoint=False)
        y0 = ys.astype(np.int32) % g
        x0 = xs.astype(np.int32) % g
        fy = ys - np.floor(ys)
        fx = xs - np.floor(xs)
        sy = fy * fy * (3 - 2 * fy)
        sx = fx * fx * (3 - 2 * fx)
        y1 = (y0 + 1) % g
        x1 = (x0 + 1) % g
        top = grid[y0[:, None], x0[None, :]] * (1 - sx) + grid[y0[:, None], x1[None, :]] * sx
        bot = grid[y1[:, None], x0[None, :]] * (1 - sx) + grid[y1[:, None], x1[None, :]] * sx
        out += amp * (top * (1 - sy[:, None]) + bot * sy[:, None])
        total += amp
        amp *= 0.5
    return out / total


def make_ground(size=1024):
    dst = os.path.join(OUT, "ground")
    os.makedirs(dst, exist_ok=True)
    n1 = fbm(size, size, 11, 6, 3)
    n2 = fbm(size, size, 23, 5, 10)
    n3 = fbm(size, size, 37, 4, 40)
    base = 0.52 * n1 + 0.32 * n2 + 0.16 * n3
    # hardpan dirt: warm grey-brown ramp
    r = 0.30 + 0.30 * base
    g = 0.245 + 0.26 * base
    b = 0.185 + 0.20 * base
    # small pebbles: thresholded high-freq blobs
    peb = (n3 > 0.72).astype(np.float32)
    peb = np.asarray(Image.fromarray((peb * 255).astype(np.uint8)).filter(
        ImageFilter.BoxBlur(1))).astype(np.float32) / 255.0
    r = r * (1 - peb * 0.55) + peb * 0.55 * 0.62
    g = g * (1 - peb * 0.55) + peb * 0.55 * 0.58
    b = b * (1 - peb * 0.55) + peb * 0.55 * 0.52
    albedo = np.stack([r, g, b], axis=2)
    Image.fromarray((np.clip(albedo, 0, 1) * 255).astype(np.uint8)).save(
        os.path.join(dst, "albedo.jpg"), quality=86, subsampling=1)
    # roughness: matte dirt, slightly glossier pebbles
    rough = np.clip(0.94 - 0.18 * n2 - 0.25 * peb, 0.55, 1.0)
    to_gray_jpg(rough, os.path.join(dst, "rough.jpg"))
    # normal from height
    height = np.clip(base + peb * 0.7, 0, 1)
    hy, hx = np.gradient(height.astype(np.float32))
    strength = 2.2
    nx = -hx * strength
    ny = -hy * strength
    nz = np.ones_like(nx)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    nrm = np.stack([nx / ln, ny / ln, nz / ln], axis=2)
    nrm = (nrm * 0.5 + 0.5) * 255
    Image.fromarray(nrm.astype(np.uint8)).save(
        os.path.join(dst, "normal.jpg"), quality=92, subsampling=0)
    print("[proc] ground 1024")


def make_timber(size=1024):
    dst = os.path.join(OUT, "timber")
    os.makedirs(dst, exist_ok=True)
    n = fbm(size, size, 51, 5, 6)
    fine = fbm(size, size, 52, 4, 90)
    yy = np.linspace(0, 1, size, dtype=np.float32)[:, None]
    xx = np.linspace(0, 1, size, dtype=np.float32)[None, :]
    # grain running along X: wave the y coordinate
    warp = 0.08 * fbm(size, size, 53, 4, 5) + 0.02 * n
    bands = np.sin((yy + warp) * 46.0 + 1.6 * n) * 0.5 + 0.5
    bands = bands ** 1.6
    cracks = (fine > 0.80).astype(np.float32)
    cracks = np.asarray(Image.fromarray((cracks * 255).astype(np.uint8)).filter(
        ImageFilter.BoxBlur(1))).astype(np.float32) / 255.0
    v = 0.42 + 0.30 * bands * (0.55 + 0.45 * n) - 0.28 * cracks
    v = np.clip(v, 0.05, 1.0)
    # desaturated sun-bleached wood with warm tint
    r = np.clip(v * 1.06 + 0.03 * n, 0, 1)
    g = np.clip(v * 0.94 + 0.015 * n, 0, 1)
    b = np.clip(v * 0.78, 0, 1)
    # random darker plank every ~1/6 height (board seams)
    seam = ((yy * 6.0) % 1.0 < 0.012).astype(np.float32)
    r *= 1 - seam * 0.55
    g *= 1 - seam * 0.55
    b *= 1 - seam * 0.55
    Image.fromarray((np.stack([r, g, b], 2) * 255).astype(np.uint8)).save(
        os.path.join(dst, "albedo.jpg"), quality=86, subsampling=1)
    rough = np.clip(0.86 - 0.10 * bands + 0.10 * cracks, 0.6, 1.0)
    to_gray_jpg(rough, os.path.join(dst, "rough.jpg"))
    height = np.clip(bands * 0.6 + n * 0.4 - cracks, 0, 1)
    hy, hx = np.gradient(height)
    nx, ny = -hx * 3.0, -hy * 3.0
    nz = np.ones_like(nx)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    nrm = ((np.stack([nx / ln, ny / ln, nz / ln], 2) * 0.5 + 0.5) * 255).astype(np.uint8)
    Image.fromarray(nrm).save(os.path.join(dst, "normal.jpg"), quality=92, subsampling=0)
    print("[proc] timber 1024")


def make_concrete(size=1024):
    dst = os.path.join(OUT, "concrete")
    os.makedirs(dst, exist_ok=True)
    n1 = fbm(size, size, 71, 6, 4)
    n2 = fbm(size, size, 72, 5, 30)
    speck = (fbm(size, size, 73, 3, 120) > 0.82).astype(np.float32)
    v = 0.50 + 0.16 * n1 + 0.10 * n2 - 0.16 * speck
    stain = (fbm(size, size, 74, 4, 3) > 0.62).astype(np.float32)
    stain = np.asarray(Image.fromarray((stain * 255).astype(np.uint8)).filter(
        ImageFilter.BoxBlur(6))).astype(np.float32) / 255.0
    v = np.clip(v - 0.14 * stain, 0.08, 1)
    g = np.stack([v * 1.0, v * 0.99, v * 0.96], 2)
    Image.fromarray((np.clip(g, 0, 1) * 255).astype(np.uint8)).save(
        os.path.join(dst, "albedo.jpg"), quality=86, subsampling=1)
    rough = np.clip(0.92 - 0.10 * n2 + 0.06 * stain, 0.7, 1.0)
    to_gray_jpg(rough, os.path.join(dst, "rough.jpg"))
    height = np.clip(n1 * 0.7 + n2 * 0.3 - speck * 0.8, 0, 1)
    hy, hx = np.gradient(height)
    nx, ny = -hx * 2.4, -hy * 2.4
    nz = np.ones_like(nx)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    nrm = ((np.stack([nx / ln, ny / ln, nz / ln], 2) * 0.5 + 0.5) * 255).astype(np.uint8)
    Image.fromarray(nrm).save(os.path.join(dst, "normal.jpg"), quality=92, subsampling=0)
    print("[proc] concrete 1024")


def main():
    os.makedirs(OUT, exist_ok=True)
    manifest = {}
    for key, (folder, size, files) in SETS.items():
        manifest[key] = process_set(key, folder, size, files)
    make_ground()
    make_timber()
    make_concrete()
    with open(os.path.join(OUT, "manifest.json"), "w") as fh:
        json.dump(manifest, fh, indent=2)
    total = 0
    for root, _, fs in os.walk(OUT):
        for f in fs:
            total += os.path.getsize(os.path.join(root, f))
    print(f"[done] textures_web total: {total/1024/1024:.1f} MB")


if __name__ == "__main__":
    main()
