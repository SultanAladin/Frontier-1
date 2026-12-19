# 🧩 `Engine/Serialization/`

> **TL;DR**: Document serialization stack — sectioned `.Space` container codec (TOML header + 64 B-aligned binary sections), format suffix registry, atomic writer, memory-mapped reads, typed format specifications, boot configuration loader, and dependency-ordered compiled content (23 files in 5 subdirectories).

---

## Subdirectories

| Directory | Summary |
| :--- | :--- |
| [`Container/`](Container/DocumentContainerCodec.h) | `DocumentContainerCodec` (header + sections), `SuffixRegistry`, `AtomicFileWriter`, `MemoryMappedFileView`, binary/text primitives |
| [`Codecs/`](Codecs/FormatCodecSuite.h) | `FormatCodecSuite` typed section codecs and `FormatSpecifications` structures across the 63-format inventory |
| [`Configuration/`](Configuration/BootConfigurationLoader.h) | TOML boot loader resolving Engine settings → runtime configuration → platform settings → project index → world space |
| [`DependencyOrder/`](DependencyOrder/DependencyOrderLedger.h) | `DependencyOrderLedger`, `ContentHashCalculator`, and `CompiledDiskRepository` for deterministic load order |
| [`Embedding/`](Embedding/InstanceContainerCodec.h) | `InstanceContainerCodec` for embedded multi-pillar `.Instance` documents |

## Conventions

- Every persisted suffix is declared in `SuffixRegistry` and must obey the `*Space` stratification rule documented in `Documentation/FolderStructure.md`.
- Containers write through `AtomicFileWriter` (same-volume staging plus atomic rename); readers use `MemoryMappedFileView` for zero-copy 64 B-aligned section access.
- Text headers are UTF-8 PascalCase TOML; binary sections are little-endian and alignment-checked.

## Build & Verification

- Built as part of `FrontierEngine` in root `CMakeLists.txt` (ISO C++20).
- Validated by `SerializationValidation` (`ctest -R SerializationValidation --output-on-failure`).
