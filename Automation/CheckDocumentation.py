#!/usr/bin/env python3
"""Frontier documentation gate.

Verifies the whole Markdown surface of the repository against the governance rules in
Documentation/: resolvable relative links, single reachable index, approved emoji set,
banned filename tokens, mandatory status headers on plans/reports, and table-cell width.

Exit code 0 = clean, 1 = violations. Run: python3 Automation/CheckDocumentation.py
"""

from __future__ import annotations

import argparse
import json
import os
import pathlib
import re
import sys
import urllib.parse

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent

EXCLUDED_DIRS = {".git", "ExternalPackages", "build", "Build", "node_modules",
                 ".cache", "__pycache__", "dist", ".vite", ".next"}

# Emoji whitelist — Documentation/AgenticInstructions/SKILL-Emoji.md
APPROVED_EMOJI = set(
    "🧩📝💡⚠🔴🐞🐛🚧🔍🚩✔🟢🏳🏴🏁🎌🏆🥇🥈🥉🏅🎖⭐🏷"
) | {"\ufe0f", "\u200d"}

# Characters that carry typography weight but are not emoji.
NOT_EMOJI = set("→↔←↺↑↓⇒⇔…–—‘’“”•·✓")

BANNED_FILENAME_TOKENS = ("and", "studio", "manager", "helper", "util", "cache",
                          "manifest", "archive", "pipeline", "hub", "graph", "tree")

# Filename tokens explicitly exempted by BannedWordsVocabulary.md §4.
FILENAME_EXEMPT_PATTERNS = (
    re.compile(r"(^|/)StudioKit(/|$)", re.IGNORECASE),
    re.compile(r"(^|/)TextureStudio(/|$)", re.IGNORECASE),
    re.compile(r"(^|/)StudioKit[A-Z]\w*\.md$"),
    re.compile(r"(^|/)CodingStandards\.md$"),
)

STATUS_REQUIRED_DIRS = ("Documentation/Plans/", "Documentation/Reports/")
STATUS_LINE_RE = re.compile(r"^> \*\*Status\*\*:", re.MULTILINE)

LINK_RE = re.compile(r"!?\[[^\]]*\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)")
MAX_TABLE_LINE = 1000  # live docs only; Reports/ and Archive/ are frozen evidence


def iter_markdown(root: pathlib.Path) -> list[pathlib.Path]:
    found: list[pathlib.Path] = []
    for directory, subdirs, names in os.walk(root):
        subdirs[:] = [s for s in subdirs if s not in EXCLUDED_DIRS]
        for name in names:
            if name.lower().endswith(".md"):
                found.append(pathlib.Path(directory) / name)
    return sorted(found)


def is_external(target: str) -> bool:
    return target.startswith(("http://", "https://", "mailto:", "#", "tel:", "data:")) or not target


def resolve(source: pathlib.Path, target: str) -> pathlib.Path:
    rel = target.split("#")[0].split("?")[0].strip()
    rel = urllib.parse.unquote(rel)
    return (source.parent / rel).resolve()


def check_links(docs: list[pathlib.Path], root: pathlib.Path) -> list[dict[str, str]]:
    breaks: list[dict[str, str]] = []
    for doc in docs:
        text = doc.read_text(encoding="utf-8", errors="replace")
        for match in LINK_RE.finditer(text):
            target = match.group(1)
            if is_external(target):
                continue
            resolved = resolve(doc, target)
            if not resolved.exists():
                breaks.append({"doc": doc.relative_to(root).as_posix(), "target": target})
    return breaks


def build_inbound(docs: list[pathlib.Path], root: pathlib.Path) -> dict[str, int]:
    inbound: dict[str, int] = {d.relative_to(root).as_posix(): 0 for d in docs}
    for doc in docs:
        text = doc.read_text(encoding="utf-8", errors="replace")
        for match in LINK_RE.finditer(text):
            target = match.group(1)
            if is_external(target):
                continue
            resolved = resolve(doc, target)
            try:
                key = resolved.relative_to(root).as_posix()
            except ValueError:
                continue
            if key in inbound and key != doc.relative_to(root).as_posix():
                inbound[key] += 1
    return inbound


def check_emoji(docs: list[pathlib.Path], root: pathlib.Path) -> dict[str, int]:
    offenders: dict[str, int] = {}
    for doc in docs:
        text = doc.read_text(encoding="utf-8", errors="replace")
        count = 0
        for char in text:
            if char in APPROVED_EMOJI or char in NOT_EMOJI:
                continue
            code = ord(char)
            if 0x1F000 <= code <= 0x1FAFF or 0x2600 <= code <= 0x27BF or 0x2B00 <= code <= 0x2BFF:
                count += 1
        if count:
            offenders[doc.relative_to(root).as_posix()] = count
    return offenders


def check_filenames(docs: list[pathlib.Path], root: pathlib.Path) -> list[str]:
    offenders: list[str] = []
    for doc in docs:
        rel = doc.relative_to(root).as_posix()
        if rel.startswith("Documentation/Archive/"):
            continue
        if any(pattern.search(rel) for pattern in FILENAME_EXEMPT_PATTERNS):
            continue
        stem = doc.stem
        tokens = re.findall(r"[A-Z]+(?![a-z])|[A-Z]?[a-z]+", stem)
        lowered = {token.lower() for token in tokens}
        for banned in BANNED_FILENAME_TOKENS:
            if banned in lowered:
                offenders.append(f"{rel} (token '{banned}')")
                break
        else:
            if re.search(r"[a-z]And[A-Z]", stem):
                offenders.append(f"{rel} (zero-`And` rule)")
    return offenders


def check_status_headers(docs: list[pathlib.Path], root: pathlib.Path) -> list[str]:
    missing: list[str] = []
    for doc in docs:
        rel = doc.relative_to(root).as_posix()
        if not rel.startswith(STATUS_REQUIRED_DIRS):
            continue
        if doc.stem in {"README", "SessionNotes"}:
            continue
        text = doc.read_text(encoding="utf-8", errors="replace")
        if not STATUS_LINE_RE.search(text):
            missing.append(rel)
    return missing


def check_table_width(docs: list[pathlib.Path], root: pathlib.Path) -> list[dict[str, object]]:
    wide: list[dict[str, object]] = []
    for doc in docs:
        rel_posix = doc.relative_to(root).as_posix()
        if rel_posix.startswith(("Documentation/Archive/", "Documentation/Reports/")):
            continue
        width = 0
        for line in doc.read_text(encoding="utf-8", errors="replace").splitlines():
            if line.lstrip().startswith("|"):
                width = max(width, len(line))
        if width > MAX_TABLE_LINE:
            wide.append({"doc": doc.relative_to(root).as_posix(), "width": width})
    return sorted(wide, key=lambda entry: -int(entry["width"]))


def collect_facts(root: pathlib.Path) -> dict[str, object]:
    """Inventory of the tree. Tolerates a documentation-only mirror (no CMakeLists)."""
    engine_root = root / "Engine"
    engine_dirs = sorted(p.name for p in engine_root.iterdir() if p.is_dir()) if engine_root.is_dir() else []
    cmake_path = root / "CMakeLists.txt"
    source_complete = cmake_path.exists()
    cmake = cmake_path.read_text(encoding="utf-8", errors="replace") if source_complete else ""
    workspace_root = root / "Engine" / "Workspaces"
    lifecycle_root = root / "Engine" / "Lifecycle"
    return {
        "source_tree_complete": source_complete,
        "engine_subdirectories": len(engine_dirs),
        "engine_directories": engine_dirs,
        "registered_exhibits": len(re.findall(r"frontier_register_exhibit\(", cmake)) if cmake else 0,
        "explicit_add_test": len(re.findall(r"^\s*add_test\(", cmake, re.MULTILINE)) if cmake else 0,
        "registered_desktop_apps": re.findall(r"frontier_register_desktop_app\(\s*(\w+)", cmake) if cmake else [],
        "launch_sources": sorted(
            p.name for p in lifecycle_root.glob("Frontier*Launch.cpp")
        ) if lifecycle_root.is_dir() else [],
        "workspace_directories": sorted(
            p.name for p in workspace_root.iterdir() if p.is_dir()
        ) if workspace_root.is_dir() else [],
        # RepositoryFacts.md itself is excluded so the file stays self-consistent.
        "markdown_documents": len(
            [p for p in iter_markdown(root) if p.name != "RepositoryFacts.md"]
        ),
        "markdown_words": sum(
            len(p.read_text(encoding="utf-8", errors="replace").split())
            for p in iter_markdown(root)
            if p.name != "RepositoryFacts.md"
        ),
    }


FACTS_BLOCK_RE = re.compile(r"```json\n(.*?)\n```", re.DOTALL)


def write_facts(root: pathlib.Path, facts: dict[str, object]) -> None:
    body = f"""# 🧩 Frontier Repository Facts

> **TL;DR**: Machine-generated inventory of the tree. Every number below is produced by
> `python3 Automation/CheckDocumentation.py --facts`; `python3 Automation/CheckDocumentation.py --write-facts`
> regenerates this file, and the documentation gate fails when it is stale. **Do not edit by hand.**

---

```json
{json.dumps(facts, indent=2, sort_keys=True)}
```
"""
    (root / "Documentation" / "RepositoryFacts.md").write_text(body, encoding="utf-8")


def check_facts(root: pathlib.Path, facts: dict[str, object]) -> bool:
    path = root / "Documentation" / "RepositoryFacts.md"
    if not path.exists():
        return False
    match = FACTS_BLOCK_RE.search(path.read_text(encoding="utf-8", errors="replace"))
    if not match:
        return False
    try:
        recorded = json.loads(match.group(1))
    except json.JSONDecodeError:
        return False
    return recorded == json.loads(json.dumps(facts, sort_keys=True))


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", default=str(REPO_ROOT))
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--facts", action="store_true")
    parser.add_argument("--write-facts", action="store_true")
    parser.add_argument("--quiet-emoji", action="store_true")
    args = parser.parse_args()

    root = pathlib.Path(args.root).resolve()
    docs = iter_markdown(root)

    if args.facts:
        print(json.dumps(collect_facts(root), indent=2))
        return 0

    if args.write_facts:
        write_facts(root, collect_facts(root))
        print("Documentation/RepositoryFacts.md regenerated")
        return 0

    inbound = build_inbound(docs, root)
    orphans = sorted(key for key, count in inbound.items() if count == 0)
    report = {
        "documents": len(docs),
        "broken_links": check_links(docs, root),
        "orphans": orphans,
        "emoji_offenders": {} if args.quiet_emoji else check_emoji(docs, root),
        "filename_violations": check_filenames(docs, root),
        "missing_status_headers": check_status_headers(docs, root),
        "wide_table_cells": check_table_width(docs, root),
        "stale_facts": [] if check_facts(root, collect_facts(root)) else ["Documentation/RepositoryFacts.md"],
    }
    report["violation_count"] = (
        len(report["broken_links"])
        + len(report["orphans"])
        + sum(report["emoji_offenders"].values())
        + len(report["filename_violations"])
        + len(report["missing_status_headers"])
        + len(report["wide_table_cells"])
        + len(report["stale_facts"])
    )

    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print(f"documents: {report['documents']}")
        print(f"broken relative links: {len(report['broken_links'])}")
        for item in report["broken_links"][:25]:
            print(f"  {item['doc']} -> {item['target']}")
        print(f"orphan documents: {len(orphans)}")
        for item in orphans[:25]:
            print(f"  {item}")
        print(f"emoji violations: {sum(report['emoji_offenders'].values())} in {len(report['emoji_offenders'])} files")
        print(f"filename violations: {len(report['filename_violations'])}")
        for item in report["filename_violations"]:
            print(f"  {item}")
        print(f"missing status headers: {len(report['missing_status_headers'])}")
        for item in report["missing_status_headers"][:25]:
            print(f"  {item}")
        print(f"over-wide table rows (>{MAX_TABLE_LINE} chars): {len(report['wide_table_cells'])}")
        for item in report["wide_table_cells"][:15]:
            print(f"  {item['width']:5d}  {item['doc']}")
        if report["stale_facts"]:
            print("stale facts file: run --write-facts")
        print(f"total violations: {report['violation_count']}")

    return 0 if report["violation_count"] == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
