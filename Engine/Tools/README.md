# 🧩 `Engine/Tools/`

> **TL;DR**: Build-time content tooling — `FrontierDefaultContentGenerator` (CMake target `FrontierGenerateDefaultContent`) that writes and verifies the default `Content/` `.Space` repository against the codec contract (3 files).

---

## Files

| File | Purpose |
| :--- | :--- |
| `DefaultContentGenerator.{h,cpp}` | Constructs the default documents (world, material, environment, component, sketcher) and verifies round-trip codec parity |
| `DefaultContentGeneratorMain.cpp` | `--repo-root=<path>` entry point wired to the `FrontierGenerateDefaultContent` custom target |

## Usage

```bash
cmake --build Build/Editor --target FrontierGenerateDefaultContent
# or directly
./Build/Editor/FrontierDefaultContentGenerator --repo-root .
```

## Build & Verification

- Built as an `EXCLUDE_FROM_ALL` executable in root `CMakeLists.txt`; not part of `ctest`.
- Round-trips are asserted inside the generator itself (non-zero exit on mismatch).
