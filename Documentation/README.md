# 🧩 `Documentation/` — The Single Source of Truth

> **TL;DR**: `Documentation/` is the only authoritative documentation tree in Frontier. Governance and standards live here, forward work lives in [`Plans/`](Plans/README.md), finished work in [`Reports/`](Reports/README.md), and dead trees in [`Archive/`](Archive/README.md). Run `python3 Automation/CheckDocumentation.py` before every commit — it enforces links, indexes, emoji, filenames, status headers, and the facts file.

---

## 🔴 1. Read This First

| Order | Document | Scope |
| :---: | :--- | :--- |
| 1 | [../CLAUDE.md](../CLAUDE.md) · [../AGENTS.md](../AGENTS.md) | Session entry point and the non-negotiable mandates |
| 2 | [`AgenticInstructions/`](AgenticInstructions/SKILL-CompactOutputProtocol.md) | Four skill protocols: output, emoji, naming, formatting |
| 3 | [ImportantNotes.md](ImportantNotes.md) | Hard architectural invariants (GPU overlays, Vulkan 1.3, fidelity gates) |
| 4 | [CodingStandards.md](CodingStandards.md) | ISO C++20 baseline, prototypes, concepts, build profiles |
| 5 | [BannedWordsVocabulary.md](BannedWordsVocabulary.md) | Vocabulary blacklist and approved replacements |
| 6 | [FolderStructure.md](FolderStructure.md) | Canonical tree and module boundaries |
| 7 | [RepositoryFacts.md](RepositoryFacts.md) | **Generated** inventory — trust this over any hand-written count |
| 8 | [Tracker.md](Tracker.md) · [Backlog.md](Backlog.md) | Live status, deferred items, redo queue |

---

## 🧩 2. Work Ledgers

| Ledger | Contents |
| :--- | :--- |
| [Plans/README.md](Plans/README.md) | Active specifications — architecture, remediation, ground-up redos |
| [Reports/README.md](Reports/README.md) | Frozen reports — completion write-ups, audits, research |
| [Archive/README.md](Archive/README.md) | Two frozen snapshots (`EngineDocs-2026-07/`, `Docs-2026-10/`) — history only, never authority |
| [Tracker.md](Tracker.md) | Milestone board (phases 0–6) |
| [Backlog.md](Backlog.md) | Deferred items (`BKL-001` … `BKL-013`) |
| [Plans/SessionNotes.md](Plans/SessionNotes.md) | Live notepad |

---

## 🏷️ 3. Reference Documents

| Document | Scope |
| :--- | :--- |
| [UIControllableItems.md](UIControllableItems.md) | Every routable UI control, its host panel, and its binding |
| [Directives/SimulationUiOneToOnePortDirective.md](Directives/SimulationUiOneToOnePortDirective.md) | Simulation workspace UI port directive |
| [Levels/Level1InvertedUnderwaterMaze.md](Levels/Level1InvertedUnderwaterMaze.md) | Level 1 design brief |
| [Integration-Assessment.md](Integration-Assessment.md) | Cross-repository integration assessment (EOS / legacy project) |

---

## 🧩 4. Code & Application Documentation

| Area | Index |
| :--- | :--- |
| **Engine modules (27)** | [../Engine/README.md](../Engine/README.md) |
| **Host workspaces** | [../Engine/Workspaces/README.md](../Engine/Workspaces/README.md) |
| **Lifecycles & desktop launchers** | [../Engine/Lifecycle/README.md](../Engine/Lifecycle/README.md) |
| **Editor explorer** | [../Engine/Editor/README.md](../Engine/Editor/README.md) |
| **Validation exhibits (38 docs)** | [../Exhibits/README.md](../Exhibits/README.md) |
| **HTML/WebGPU reference prototypes** | [../Experimental/README.md](../Experimental/README.md) |
| **Engine default content** | [../EngineContent/README.md](../EngineContent/README.md) |
| **StudioKit CAD tooling** | [../Automation/StudioKit/README.md](../Automation/StudioKit/README.md) |
| **Exhibit asset generators** | [../tools/exhibits/README.md](../tools/exhibits/README.md) |
| **Terrain workspace** | [../tools/terrain-studio-v2/README_IMPORT.md](../tools/terrain-studio-v2/README_IMPORT.md) · [original import notes](../tools/terrain-studio-original/README_IMPORT.md) |
| **SolidArc CAD assets** | [../cad/README.md](../cad/README.md) |
| **Web viewer & `.glb` pipeline** | [../README_WEB_VIEWER.md](../README_WEB_VIEWER.md) · [../exports/ASSET_GUIDE.md](../exports/ASSET_GUIDE.md) |
| **Sample projects** | [../Frontier/Projects/Project-Zero/README.md](../Frontier/Projects/Project-Zero/README.md) · [ProvingGrounds](../Frontier/Projects/Project-ProvingGrounds/README.md) · [VehicleHmiDemo](../Frontier/Projects/Project-VehicleHmiDemo/Contract/README.md) · [Networking](../Frontier/Projects/Project-Networking/Reference/README.md) |
| **Networking platform evidence** | [../VisualProof/Networking/PlatformRefusalEvidence.md](../VisualProof/Networking/PlatformRefusalEvidence.md) |

---

## ✔️ 5. The Gate

```bash
python3 Automation/CheckDocumentation.py            # lint: links, orphans, emoji, names, headers, facts
python3 Automation/CheckDocumentation.py --facts    # print the live inventory
python3 Automation/CheckDocumentation.py --write-facts   # regenerate RepositoryFacts.md
```

**Rules enforced** (see [../.github/workflows/documentation.yml](../.github/workflows/documentation.yml)):

1. Every relative link resolves.
2. Every document has at least one inbound link (no orphans).
3. Only emoji from [`AgenticInstructions/SKILL-Emoji.md`](AgenticInstructions/SKILL-Emoji.md) appear.
4. No banned filename token (`And`, `Studio`, `Manager`, `Cache`, …) — exemptions listed in §4 of [BannedWordsVocabulary.md](BannedWordsVocabulary.md).
5. Every file in `Plans/` and `Reports/` carries a `> **Status**:` header.
6. No Markdown table row exceeds 400 characters.
7. [`RepositoryFacts.md`](RepositoryFacts.md) matches the tree.
