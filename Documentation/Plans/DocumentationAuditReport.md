# 🧩 Frontier Documentation Audit — Report

> **TL;DR**: `egoistinbox-hue/Frontier@arena/88696ba4-frontier` (tip `2d34c6d`, 2026-12-18, 5,718 tracked files) carries **343 Markdown documents / 419,597 words** spread across **four competing documentation systems** (`Documentation/`, `EngineDocs/`, `Docs/`, plus ~`Engine/`+`Exhibits/` module docs). It is not a formatting problem — it is a **single-source-of-truth problem**: 111 broken links, 143 unlinked documents, 21 plans missing from the plan index, and README counts that no longer match the code (`22` vs `27` engine directories, `58` vs `81` CTests, `9` vs `5` launcher targets). Verdict: **consolidate first, polish second.**

---

## 🏷️ 1. Scope & Method

| Item | Detail |
| :--- | :--- |
| Repository studied | `https://github.com/egoistinbox-hue/Frontier` |
| Branch / commit | `arena/88696ba4-frontier` @ `2d34c6d` (2026-12-18 19:43 UTC) |
| Files tracked | `5,718` |
| Local clone used for analysis | `/home/user/ref/Frontier` (1.1 GB, shallow) |
| Documents measured | every `*.md` outside `.git` (`343`) |
| Checks run | relative-link resolution, index coverage, orphan detection, duplicate-content hashing, emoji/name compliance vs `Documentation/AgenticInstructions` + `BannedWordsVocabulary.md`, claim-vs-code counts (`CMakeLists.txt`, `Engine/`, `Engine/Lifecycle/`, `Engine/Workspaces/`) |

Counting method: links parsed as `[text](target)` with `#anchor` stripped and resolved relative to the file; "orphan" = a document that no other document links to; word counts = whitespace tokens.

---

## 🧩 2. What This Branch Actually Contains (root cause)

The documentation mess is a symptom. This branch is a **merge of four different projects that each brought their own doc system**:

| Lineage | Where it lives | Doc system it brought | Holds authority today? |
| :--- | :--- | :--- | :--- |
| **C++20 engine** (current mainline) | `Engine/`, `Exhibits/`, `CMakeLists.txt`, `Automation/` | `CLAUDE.md` · `AGENTS.md` · `Documentation/` (governance, skills, 86 plans) | 🟢 **Yes — de facto** |
| **Legacy July-2026 engine** | `EngineDocs/` (8 docs, 25,515 words) | `EngineDocs/ImportantNotes.md`, `EngineDocs/Backlog.md` (15,080 words), `EngineDocs/FolderStructure.md`, `AgenticInstuctions/` (**typo**) | 🔴 No — stale copy, but `FolderStructure.md` still calls it *"Authoritative architectural guides"* |
| **Portable overlay checkout** | `Frontier/`, `VisualProof/`, `Docs/` (9 docs, 18,314 words) | `Docs/References.md` — which claims `CLAUDE.md` is a *verbatim upstream sync, **do not edit it here*** | 🔴 No — directly contradicts `Documentation/` governance |
| **Web viewer / asset pipeline** | `src/`, `package.json`, `exports/`, `cad/`, `tools/`, `public/` | `README_WEB_VIEWER.md` (883 words), `exports/ASSET_GUIDE.md` (7,703 words), `tools/*/README.md`, `cad/README.md` | 🟡 Partly — self-consistent, but invisible from the root index |
| **Reference / staging studios** | `Experimental/` (36 docs), `Automation/StudioKit/` | their own READMEs + `docs/` trees | 🟡 Reference-only, unlinked |

Two of those systems state **opposite rules about the same file** (`CLAUDE.md` is simultaneously "the authoritative entry point you must read" and "do not edit here, it is a sync"). That conflict alone guarantees drift, because every agent/human picks a different side.

---

## 📊 3. Inventory

| Area | Docs | Words | Role today |
| :--- | ---: | ---: | :--- |
| `Documentation/` | 102 | 199,117 | Governance + **86 plans/reports** (`Plans/` = 86) |
| `Engine/` (module READMEs) | 128 | 44,384 | Per-module owner docs |
| `Experimental/` | 36 | 60,228 | Studio references + staging |
| `Exhibits/` | 38 | 40,301 | Validation-exhibit docs |
| `EngineDocs/` | 8 | 25,515 | 🔴 Stale duplicate |
| `Docs/` | 9 | 18,314 | 🔴 Orphan overlay lineage |
| `Automation/`, `exports/`, `tools/`, `cad/`, `Frontier/`, `VisualProof/`, `EngineContent/` | 15 | ~21,000 | Tool/app docs |
| Root (`README.md`, `README_WEB_VIEWER.md`, `CLAUDE.md`, `AGENTS.md`) | 4 | ~4,250 | Entry points |
| **Total** | **343** | **419,597** | — |

Largest documents: `EngineDocs/Backlog.md` (15,080 w) · `Exhibits/Diagnostics/ProjectZero_TelemetryReport.md` (11,909 w) · `Automation/StudioKit/README.md` (9,566 w) · `Documentation/Plans/UnifiedFluidParticleForceFieldPortPlan.md` (8,213 w) · `Docs/VehicleHmiEnginePlan.md` (8,063 w) · `Documentation/Plans/SerializationArchitecturePlan.md` (7,163 w).

---

## 🔴 4. Findings (ranked by cost to the team)

### 🔴 F1 — Four competing sources of truth, two of them explicitly contradictory
- `Documentation/FolderStructure.md:20` lists `EngineDocs/` as *"Authoritative architectural guides and deep domain references"*, while `Documentation/README.md` positions itself as the governance index and `CLAUDE.md` §1 names `Documentation/*` as mandatory reading. Nothing in the repo says which wins.
- `Docs/References.md` declares `CLAUDE.md` an untouchable verbatim upstream sync (`SultanAladin/Frontier@fd2a957`, 2026-10-22) — yet it is edited continuously and is now seven weeks newer than that claim.
- Mirror rule sets exist in **five** files with different content: `CLAUDE.md` §1–§2, `AGENTS.md`, `Documentation/ImportantNotes.md`, `Documentation/README.md`, `EngineDocs/ImportantNotes.md`. `AGENTS.md` even warns *"never maintain a second divergent ruleset here"* — while `EngineDocs/` **is** a second divergent ruleset.
- **Impact**: a new agent or contributor cannot determine which document is binding; edits land in the copy that happens to be open.

### 🔴 F2 — `EngineDocs/` is a frozen fork of the governance set (July 2026)
- 25,515 words, including a `15,080`-word `Backlog.md` and a `5,498`-word `FolderStructure.md`, none referenced by any index.
- It describes a different repository shape (`Projects\Frontier`, `RetiredProject\Engine\`) and older rules (2026-07-27 directives).
- Directory name is misspelled: `EngineDocs/AgenticInstuctions/` ("Instuctions"), with `SKILL-formatting.md` lowercase vs `Documentation/AgenticInstructions/SKILL-Formatting.md` — a case collision on Windows/macOS checkouts.
- **Impact**: ~6% of all documentation words are actively misleading, and the tree contains a typo and a case collision that the repo's own naming rules forbid.

### 🔴 F3 — 111 broken relative links (20% of all relative links)
| Bucket | Links | Examples |
| :--- | ---: | :--- |
| `Exhibits/Images/**` proof PNGs | 86 | `MegaPlantLevelReport.md` → `../../Exhibits/Images/MegaPlant/Production.png`; `WorldRenderingAuditRemediationReport.md` (17 links) |
| Removed-domain baselines that no longer exist | 15 | `Experimental/RemovedSdfGi/README.md` (13 files reference it), `Experimental/SdfLightingDemoCpp/`, `Experimental/DeterministicPathTracer/README.md` |
| Other missing paths | 8 | `EngineContent/MatCaps/README.md`, `Experimental/LightingArchitectureLab/index.html`, `Experimental/BotanicalWorkbench/index.html`, `../../MegaPlant.html`, `../Governance/BannedWordsVocabulary.md` |
| Same-dir / stray | 2 | `Exhibits/TextureStudio/GlintComparison.md` → `../../Documentation/Plans/Ongoing/MaterialGlintResearch.md` |

- **The `Exhibits/Images/` convention is itself wrong**: `CLAUDE.md` §2.6 and `Documentation/ImportantNotes.md` §6 mandate proofs in `Exhibits/Images/<Domain>/`, that directory **does not exist**, and 164 references point at it. The 198 PNGs that do exist live in `Exhibits/<Domain>/Images/` (`TextureStudio/Images` 82, `Renderer/Images` 22, `ControlCentre/Images` 16, `LogStream/Capture` 16, …).
- **Impact**: the "zero-excuses visual proof" gate — the repo's headline fidelity rule — currently cannot be satisfied or verified by following its own documentation.

### 🔴 F4 — 143 orphan documents; the plan index covers 65 of 86 plans
- Documents that no other document links to: **143 of 343** (42%).
- `Documentation/Plans/README.md` indexes 65 plans; **21 real plans are absent**, including: `WorldRenderingAuditRemediationReport.md`, `WorldRenderingAuditRemediationPlan.md`, `UnifiedBotanicalSystemPlan.md`, `DeformableFemVatArchitecturePlan.md`, `WorldInstanceArchitecturePlan.md`, `VehicleInstrumentationArchitecturePlan.md`, `VehiclePhysicsJoltMigrationPlan.md`, `GtxShadowSwitchAndScalingPlan.md`, `GtxGlobalDistanceFieldOptimizationPlan.md`, `LowEndZeroSpillShadowAccelerationReport.md`, `CameraSdfAoRemediationReport.md`, `ShadowRealismImplementationReport.md`, `SolidArcMegaFactoryResearch.md`, `SolidArcBlendImportReport.md`, `StudioKitSceneReplacementReport.md`, `StudioPhotographyLobbiesReport.md`, `ProjectUserInspectorFoundation.md`, `ProductNamingEvaluation.md`, `WorldMirrorInspectorCarouselReport.md`, `DesktopZeroIdleRetainedUi…Report.md`, `Note-1608.md`-class notes.
- Fully orphaned doc trees: `Docs/` (9 of 9), `EngineDocs/` (8 of 8), `Documentation/Reports/` (1 of 1), `Documentation/UIControllableItems.md` (446 lines of UI control reference nobody links to), `Documentation/Directives/`, `Documentation/Levels/`, `Documentation/Integration-Assessment.md`, `Automation/StudioKit/README.md` (9,566 words), `Exhibits/README.md` (the index for 38 exhibit docs), `Experimental/README.md`'s children.
- **Impact**: documentation that cannot be reached does not exist. Two thirds of the repo's hard-won reports are undiscoverable from `README.md`.

### 🟠 F5 — Documented facts contradict the code in this branch
| Claim in docs | Where | Reality on `2d34c6d` |
| :--- | :--- | :--- |
| "`22` domain subdirectories" | `Engine/README.md:3`, `Documentation/Plans/DocumentationCleanupReport.md:12` | **27** directories (`Engine/` also has `DistanceFieldSpace`, `ParticleSpace`, `Serialization`, `Tools`, `World`) |
| "`9` standalone desktop executables (`Frontier*Launch.cpp`)" | `README.md:30,81`, `Engine/Lifecycle/README.md:3`, `Engine/Workspaces/README.md` | **10** `Frontier*Launch.cpp` files on disk; **5** actually registered in `CMakeLists.txt` (`Frontier`, `FrontierSketcher`, `FrontierTexturePaint`, `FrontierStamp`, `FrontierPattern`). `FrontierUV`, `FrontierBaking`, `FrontierFracture`, `FrontierMaterial`, `FrontierEditor` appear **0 times** in the build |
| "`9` registered host workspaces" | `README.md:29`, `Documentation/README.md:16`, `Documentation/Tracker.md:18`, `FolderStructure.md:493` | 9 rows in `WorkspaceCapabilityRegister`, but only **7** domain directories + `Revision/` + `Simulation/` under `Engine/Workspaces/` |
| "`58` CTest suites" | `Engine/README.md:37` | **81** `frontier_register_exhibit(...)` registrations + 23 explicit `add_test(...)` |
| "SDF / GI removed from `Engine/`" | `CLAUDE.md` §1.2, `Documentation/Backlog.md` `BKL-012`, `Documentation/Plans/README.md` §3 | `Engine/DistanceFieldSpace/` still ships 4 source files, and `Engine/ParticleSpace/` exists while `BKL-013` calls `Particle` removed |
| `Engine/` module dirs all documented | `Engine/README.md` | `ParticleSpace/`, `Serialization/`, `Tools/`, `World/` have **no README**; `DistanceFieldSpace/`, `Shaders/Compute/`, `Shaders/Texturing/`, `GeometricRaster/Instrumentation/` have 3–13-line stubs |

- **Impact**: every "verified" claim in `Tracker.md`/`Backlog.md` becomes untrustworthy once a reader finds three wrong counts in the first two files they open.

### 🟠 F6 — Readability: unreadable table cells and no common section contract
- 69 documents contain lines > 700 characters; the worst:
  - `EngineDocs/Backlog.md` — 5,816-char line, 47 lines > 500 chars.
  - `Documentation/Backlog.md` — a single `BKL-013` table cell of **4,340 characters** (a whole project history inside one row).
  - `Engine/GeometrySpace/Parametric/README.md` — 22 lines > 500 chars (max 2,425).
  - `Documentation/Tracker.md` — max 1,320; `EngineDocs/FolderStructure.md` — max 1,053.
- Section contract is inconsistent: `Engine/` 123/128 docs open with a `> **TL;DR**` block, `Documentation/` 33/102, `Exhibits/` **0/38**, `Experimental/` **0/36**.
- Mixed tense/purpose inside single files: plans contain reports, reports contain plans, and both contain live status.
- **Impact**: documents cannot be skimmed, cannot be diffed meaningfully, and every "status" is a snapshot of whenever the cell was last edited.

### 🟠 F7 — The docs violate the repo's own governance rules
| Rule | Source | Violations found |
| :--- | :--- | :--- |
| Zero-`And` in any filename / doc name | `CLAUDE.md` §2.8, `BannedWordsVocabulary.md` §1.1 | `Docs/MaterialAndFlakesReport.md`, `Documentation/Plans/DesktopZeroIdleRetainedUiAndApocalypticCityReport.md` |
| `studio` banned (use `Workspace`/`Workbench`/`Authoring`) | `BannedWordsVocabulary.md` §1.1 | `Automation/StudioKit/`, `Documentation/Plans/StudioKitSceneReplacementReport.md`, `StudioPhotographyLobbiesReport.md`, `Documentation/Reports/TexturePaintStudioReport.md`, `Exhibits/TextureStudio/` (18 files), `Experimental/TextureStudio/` (22 files) |
| Only approved emoji; `🌟`/`✨` forbidden | `AgenticInstructions/SKILL-Emoji.md` | **199** out-of-set occurrences in **34** files: `✅`×71, `❌`×18, `🟡`×16, `🟠`×13, `✨`×9, `★`×9, `🌟`×8, `✓`×4, `🔬`×4, `📊`×4, `📋`×3, `🚀`×3 … |
| No spaces in path names | `FolderStructure.md` convention | `Experimental/Project browser/` |
| One `Projects/` root | `FolderStructure.md:19` | both `Projects/` and `Frontier/Projects/` exist with different content |
| Tooling preference | `Docs/References.md` ("avoid Python tooling") | `Automation/` is 9 Python scripts + 1 CMake module the build depends on |

### 🟡 F8 — Duplicated content inside the surviving systems
- **Byte-identical pairs**: `Experimental/SlateReference/A/…/PLAN.md` ≡ `…/B/…/PLAN.md`, and the same for both `SLATE_PORT.md` files.
- **Triplicated TextureStudio documentation**: `Experimental/TextureStudio/README.md` (6,819 w) + 19 files under `Experimental/TextureStudio/docs/` + `Exhibits/TextureStudio/` (18 docs incl. `WindowsReadme.md`, `WindowsWorkspacesReadme.md`, `NativePatternWorkspace.md`) + `Automation/StudioKit/README.md` (9,566 w) — overlapping feature descriptions with no stated hierarchy.
- **Vehicle HMI across four places**: `Docs/VehicleHmiEnginePlan.md` (8,063 w), `Documentation/Plans/VehicleHmiRendererReflectionReport.md`, `Documentation/Plans/VehicleInstrumentationArchitecturePlan.md`, `Frontier/Projects/Project-VehicleHmiDemo/{Contract,Reference}/`.
- **Backlog duplicated**: `Documentation/Backlog.md` (46 lines) vs `EngineDocs/Backlog.md` (675 lines) — different content, same title and purpose.
- **Web-viewer docs split** between `README.md` §"Web Viewer", `README_WEB_VIEWER.md`, `exports/ASSET_GUIDE.md`, `tools/exhibits/README.md`, `tools/terrain-studio-*/README*.md`, `cad/README.md` — no single entry point.

### 🟡 F9 — Status markers and dates have no expiry
- 86 plans carry free-text status tokens near the top: `🔴`×98, `🟢`×50, `🚩`×44, "Active"×24, "Complete(d)"×23, `🚧`×5.
- Plan dates cluster `2026-11-10` → `2026-12-06`; the branch tip is `2026-12-18`. Nothing records **last verified against code**, so "🚧 Active Implementation" can describe work finished a month ago (and three plan/report pairs already disagree: `WorldRenderingRedoPlan`/`Report`, `WorldRenderingAuditRemediationPlan`/`Report`, `UVWorkspace*` ×4).
- `Documentation/Plans/README.md` narrative rows embed entire changelogs, so re-indexing means rewriting prose.

### 🟡 F10 — Hygiene and tooling gaps
- Committed build artifact: `Documentation/Plans/MarkdownStudioViewer.html` = **2.34 MB** generated file, rebuilt by `Automation/BuildMarkdownViewer.py`.
- No documentation lint anywhere: `.github/workflows/` contains only `WindowsWorkspaces.yml` and `networking-windows.yml`; nothing checks links, index coverage, filename bans, emoji set, or claim counts.
- `Documentation/FolderStructure.md` (6,719 w) and `EngineDocs/FolderStructure.md` (5,498 w) both claim to be *the* canonical tree; neither matches `Engine/` exactly in this branch.
- 20 of 86 forms of doc live in `Documentation/Plans/` with no separation between *specification*, *implementation report*, and *audit* — three different lifetimes in one folder.

---

## 📊 5. Severity Scoreboard

| # | Finding | Severity | Volume affected | Fix effort |
| :-- | :--- | :---: | :--- | :--- |
| F1 | Four competing doc systems | 🔴 Critical | 102 + 8 + 9 + 128 docs | 2 phases |
| F2 | `EngineDocs/` stale fork | 🔴 Critical | 8 docs / 25,515 w | 1 hour (archive) |
| F3 | 111 broken links (86 from a false `Exhibits/Images` rule) | 🔴 Critical | 24 files | 0.5–1 day + rule change |
| F4 | 143 orphans, 21 unindexed plans | 🔴 Critical | 164 docs | 1 day |
| F5 | Counts and "removed domain" claims contradict code | 🟠 High | 12 files | 0.5 day (+4 decisions) |
| F6 | Monster table cells, no section contract | 🟠 High | 69 files | 2 days |
| F7 | Governance self-violations (names, emoji, spaces) | 🟠 High | 34 + 7 + 1 | 0.5 day |
| F8 | Duplicated content | 🟡 Medium | ~20 docs | 1 day |
| F9 | Undated/unexpired statuses | 🟡 Medium | 86 plans | 1 day |
| F10 | No docs CI, 2.34 MB artifact | 🟡 Medium | repo-wide | 0.5 day |

---

## 🧩 6. Proposed Cleanup Plan

**End state — one system, three lifetimes:**

```text
Documentation/
├── README.md                 ← the only doc index; links everywhere
├── Governance/               ← CodingStandards · BannedWordsVocabulary · ImportantNotes · FolderStructure
├── AgenticInstructions/      ← 4 skills (unchanged)
├── Tracker.md · Backlog.md   ← status lives ONLY here
├── Plans/                    ← forward-looking specs, status header required
├── Reports/                  ← completed/frozen work, dated filenames
└── Archive/                  ← Docs/, EngineDocs/, superseded plans (write-once, clearly not authoritative)
```

**Mandatory header for every doc** (kills F9):
```markdown
> **Status**: Draft | Active | Complete | Superseded · **Date**: 2026-12-19 · **Verified against**: <commit>
```

| Phase | Action | Detail | Exit criterion |
| :--- | :--- | :--- | :--- |
| **0. Freeze & lint** | Add `Automation/CheckDocumentation.py` + CI job | Fails on broken relative link, orphan plan, banned filename token, out-of-set emoji, line > 400 chars in a table, missing status header | Lint runs on PR; current baseline recorded as allowed-list |
| **1. Kill duplicates** | Archive `EngineDocs/` → `Documentation/Archive/EngineDocs-2026-07/`; fold `Docs/` into `Plans/`/`Reports/`/`Archive/` | Preserve text verbatim; add a 3-line banner: *"Historical — superseded by X"*. Delete the `AgenticInstuctions` typo directory and the A/B clone pair | One governance tree; `Docs/` and `EngineDocs/` unreachable from indexes |
| **2. Fix the truth** | Make counts machine-readable or delete them | Replace "22 directories / 58 CTests / 9 launchers / 9 workspaces" with a generated `Documentation/RepositoryFacts.md`, or state no counts at all. Decide: does `FrontierUV`/`Baking`/`Fracture`/`Material` get registered in CMake, or dropped from docs? Does `Experimental/RemovedSdfGi/` get restored or does the redo queue get rewritten? | Zero numeric claims that a script cannot re-verify |
| **3. Rebuild the index** | One `Documentation/README.md` with: entry point → governance → workspaces → engine modules → plans → reports → archive | Every doc reachable in ≤2 hops; plan index generated from front-matter | Orphans = 0 (excluding `Archive/`) |
| **4. Readability** | Split 4,000-char table cells into sections; add `TL;DR` to `Exhibits/` + `Experimental/`; split `Plans/` vs `Reports/` by lifetime | `BKL-013` becomes a document, not a cell; `Parametric/README.md` max line ≤ 400 | No line > 400 chars outside code fences; TL;DR on 100% of module docs |
| **5. Enforce** | CI gate + ownership map | Docs lint blocks merge; each `Engine/<Domain>/` README has a named owner in `FolderStructure.md` | A stale doc fails the build, not a reviewer |

Recommended order is **1 → 2 → 0 → 3 → 4 → 5**: archive the obvious dead weight first (cheap, instantly halves confusion), settle the factual disputes next, then add the gate so the cleanup cannot regress.

---

## ✔️ 7. Target Metrics

| Metric | Now | After cleanup |
| :--- | ---: | ---: |
| Documentation systems claiming authority | 4 | 1 |
| Docs | 343 | ~300 (18 archived, ~25 merged) |
| Broken relative links | 111 | 0 |
| Orphan docs (excluding `Archive/`) | 143 | 0 |
| Plans missing from the index | 21 | 0 |
| Wrong numeric claims in top-level docs | ≥ 5 | 0 |
| Lines > 500 chars in tables | 69 files | 0 |
| Out-of-set emoji occurrences | 199 in 34 files | 0 |
| Docs gates in CI | 0 | 1 (`CheckDocumentation.py`) |

---

## ❓ 8. Decisions Needed Before Cleanup Starts

1. **Working copy** — this session is rooted in `SultanAladin/Frontier-1` (empty except `README.md`), while the app lives in `egoistinbox-hue/Frontier`. Choose: (a) import the tree into this repo's branch and clean it here, or (b) open a working clone of `egoistinbox-hue/Frontier` and commit there.
2. **Archive vs delete** — is a one-way `Documentation/Archive/` acceptable (recommended), or must every historical report be deleted outright?
3. **`EngineDocs/`** — archive as history, or drop entirely (it is 25.5 k words of a July-2026 codebase)?
4. **Truth or code first** — when docs and CMake disagree about launchers/workspaces, do we fix the docs, or register the missing executables? (Affects `FrontierUV`, `FrontierBaking`, `FrontierFracture`, `FrontierMaterial`, `FrontierEditor`.)
5. **`RemovedSdfGi` baseline** — restore `Experimental/RemovedSdfGi/`, or rewrite the 15 links + `BKL-012` to say the baseline is gone?
6. **Scope** — documentation only (recommended for a first pass), or also the doc-driven code changes that F5 implies?

---

## 📎 Appendix A — Every Unindexed Plan

`CameraSdfAoRemediationReport.md` · `DeformableFemVatArchitecturePlan.md` · `DesktopZeroIdleRetainedUiAndApocalypticCityReport.md` · `GtxGlobalDistanceFieldOptimizationPlan.md` · `GtxShadowSwitchAndScalingPlan.md` · `LowEndZeroSpillShadowAccelerationReport.md` · `ProductNamingEvaluation.md` · `ProjectUserInspectorFoundation.md` · `ShadowRealismImplementationReport.md` · `SolidArcBlendImportReport.md` · `SolidArcMegaFactoryResearch.md` · `StudioKitSceneReplacementReport.md` · `StudioPhotographyLobbiesReport.md` · `UnifiedBotanicalSystemPlan.md` · `UnrealGlobalDistanceFieldArchitecturePlan.md` · `VehicleInstrumentationArchitecturePlan.md` · `VehiclePhysicsJoltMigrationPlan.md` · `WorldInstanceArchitecturePlan.md` · `WorldMirrorInspectorCarouselReport.md` · `WorldRenderingAuditRemediationPlan.md` · `WorldRenderingAuditRemediationReport.md`

## 📎 Appendix B — Non-Emoji Governance Footnotes

- The `Exhibits/Images/` rule appears in `CLAUDE.md` §2.6, `Documentation/ImportantNotes.md` §6, and `Documentation/FolderStructure.md`; the actual layout is `Exhibits/<Domain>/Images/`. **Fix the rule before fixing 86 links**, otherwise the links will be re-broken.
- `Documentation/Plans/README.md` twice links the same `Experimental/RemovedSdfGi/README.md`, i.e. the index cannot be repaired mechanically — it needs a rewrite against reality.
- `Exhibits/README.md`, which should be the index for 38 exhibit documents, is itself an orphan: nobody links to it, and it links to almost nothing.
