//============================================================================================================================================
//                                                            FOLDERINSPECTOR.JSX
//============================================================================================================================================
// 🧩 Project Zero / Frontier Editor Folder & Collection Inspector design adapted for ToolDeck:
//   • Collection heading + editable notes + clickable breadcrumb trail
//   • Workspace-layer assignment & Scene piece membership editor (assign collections to UV, Paint, Pattern, Stamp, Material, etc.)
//   • "Collection contents" hero card (big tabular total + Direct children / Nested folders / Levels below)
//   • Clickable Visible / Hidden status cards + proportional type breakdown bar
//   • "Browse contents" search + Scope / Type / Visibility / Sort filters + paginated entry rows with visibility toggles
//   • Collection accent colour, rename, lock and (for LayerStack folders) Pass-Through blend & opacity controls.

import React, { useMemo, useState } from "react";
import {
  Folder, Layers, Search, Eye, EyeOff, ArrowUpRight, Check, Plus, ChevronLeft, ChevronRight, Lock, LockOpen, RotateCcw,
} from "lucide-react";
import { Fields, Slide, Drop, Tint, Entry } from "./Fields.jsx";
import { TargetableWorkspaces, WorkspaceMeta, PiecesInLevel } from "./WorkspaceCollections.js";
import { BlendModes } from "./PatternStampPreview.jsx";
import "./FolderInspector.css";

const TypePalette = ["#60a5fa", "#34d399", "#f59e0b", "#a78bfa", "#f472b6", "#38bdf8", "#fb923c"];

export function FolderInspector({
  Mode = "scene-folder", // "scene-folder" | "workspace-collection" | "layer-folder"
  FolderEntry,
  Entries = [],          // [{ Key, Name, Kind, Visible, Depth, Thumb?, Symbol? }]
  Trail = [],            // [{ Key, Label }]
  Level,
  CurrentWorkspaceKey,
  UpdateCollection,
  CreateLinkedCollection,
  OpenWorkspaceWithCollection,
  SelectEntry,
  ToggleEntryVisibility,
  UpdateLayerFolder,
  ResetAction,
})
{
  const [Query, AssignQuery] = useState("");
  const [Scope, AssignScope] = useState("all");
  const [TypeFilter, AssignTypeFilter] = useState("all");
  const [VisFilter, AssignVisFilter] = useState("all");
  const [SortOrder, AssignSortOrder] = useState("tree");
  const [Page, AssignPage] = useState(0);
  const [NotesOpen, AssignNotesOpen] = useState(Boolean(FolderEntry?.Notes));
  const PageSize = 12;

  const Accent = FolderEntry?.Tint || "#3b82f6";

  // Summary inventory metrics matching FolderInventory.mjs
  const Summary = useMemo(() =>
  {
    let Direct = 0, Folders = 0, MaxDepth = 0, Visible = 0, Hidden = 0;
    const ByKind = new Map();
    for (const Row of Entries)
    {
      const D = Row.Depth ?? 1;
      if (D === 1) Direct += 1;
      if (D > MaxDepth) MaxDepth = D;
      if (Row.IsFolder) Folders += 1;
      if (Row.Visible !== false) Visible += 1;
      else Hidden += 1;
      const KindLabel = Row.Kind || (Row.IsFolder ? "Folder" : "Entry");
      ByKind.set(KindLabel, (ByKind.get(KindLabel) || 0) + 1);
    }
    const Breakdown = [...ByKind.entries()]
      .sort((A, B) => B[1] - A[1])
      .map(([Kind, Count], At) => ({
        Kind,
        Count,
        Share: Entries.length ? (Count / Entries.length) * 100 : 0,
        Colour: TypePalette[At % TypePalette.length],
      }));
    return { Total: Entries.length, Direct, Folders, MaxDepth, Visible, Hidden, Breakdown };
  }, [Entries]);

  const Filtered = useMemo(() =>
  {
    const Needle = Query.trim().toLowerCase();
    const Out = Entries.filter((Row) =>
    {
      if (Scope === "direct" && (Row.Depth ?? 1) > 1) return false;
      if (TypeFilter !== "all" && (Row.Kind || "Entry") !== TypeFilter) return false;
      if (VisFilter === "visible" && Row.Visible === false) return false;
      if (VisFilter === "hidden" && Row.Visible !== false) return false;
      if (Needle && !Row.Name.toLowerCase().includes(Needle) && !(Row.Kind || "").toLowerCase().includes(Needle)) return false;
      return true;
    });
    if (SortOrder === "az") Out.sort((A, B) => A.Name.localeCompare(B.Name));
    if (SortOrder === "za") Out.sort((A, B) => B.Name.localeCompare(A.Name));
    if (SortOrder === "type") Out.sort((A, B) => (A.Kind || "").localeCompare(B.Kind || "") || A.Name.localeCompare(B.Name));
    return Out;
  }, [Entries, Query, Scope, TypeFilter, VisFilter, SortOrder]);

  const TotalPages = Math.max(1, Math.ceil(Filtered.length / PageSize));
  const SafePage = Math.min(Page, TotalPages - 1);
  const PageRows = Filtered.slice(SafePage * PageSize, (SafePage + 1) * PageSize);

  const AllLevelPieces = useMemo(() => PiecesInLevel(Level), [Level]);
  const MemberSet = useMemo(() => new Set(FolderEntry?.Members || []), [FolderEntry?.Members]);

  const ToggleMember = (PieceName) =>
  {
    if (!UpdateCollection || !FolderEntry) return;
    const Next = MemberSet.has(PieceName)
      ? (FolderEntry.Members || []).filter((Name) => Name !== PieceName)
      : [...(FolderEntry.Members || []), PieceName];
    UpdateCollection(FolderEntry.Key, { Members: Next });
  };

  const Eyebrow =
    Mode === "workspace-collection"
      ? `WORKSPACE LAYER / ${WorkspaceMeta(FolderEntry?.TargetWorkspace).Label.toUpperCase()}`
      : Mode === "layer-folder"
        ? `LAYER FOLDER / ${CurrentWorkspaceKey.toUpperCase()}`
        : "COLLECTION / SCENE INVENTORY";

  return (
    <div className="fi" style={{ "--collection-tint": Accent }}>
      <div className="in-crumb">
        <span>Inspector / {Mode === "workspace-collection" ? "Workspace layer" : "Collection"}</span>
        {ResetAction && <button type="button" onClick={ResetAction}><RotateCcw size={11} />Reset</button>}
      </div>

      {/* Heading */}
      <header className="fi-head">
        <small className="fi-eyebrow">{Eyebrow}</small>
        <div className="fi-title-row">
          <span className="fi-badge">
            {Mode === "workspace-collection" ? <Layers size={18} strokeWidth={1.6} /> : <Folder size={18} strokeWidth={1.6} />}
          </span>
          <h1>{FolderEntry?.Name || "Collection"}</h1>
        </div>
        {FolderEntry?.Notes ? (
          <p className="fi-notes-preview" onClick={() => AssignNotesOpen(true)}>{FolderEntry.Notes}</p>
        ) : (
          !NotesOpen && (UpdateCollection || UpdateLayerFolder) && (
            <button type="button" className="fi-add-note" onClick={() => AssignNotesOpen(true)}>+ Add collection notes</button>
          )
        )}
        {NotesOpen && (UpdateCollection || UpdateLayerFolder) && (
          <textarea
            className="fi-notes-input"
            rows={2}
            placeholder="Describe what belongs in this folder or workspace layer…"
            value={FolderEntry?.Notes || ""}
            onChange={(Event) =>
              Mode === "workspace-collection"
                ? UpdateCollection?.(FolderEntry.Key, { Notes: Event.target.value })
                : UpdateLayerFolder?.(FolderEntry.Key, { Notes: Event.target.value })
            }
          />
        )}
      </header>

      {/* Breadcrumb trail */}
      {Trail.length > 0 && (
        <nav className="fi-trail" aria-label="Collection path">
          {Trail.map((Step, At) => (
            <React.Fragment key={Step.Key || Step.Label}>
              {At > 0 && <span className="fi-trail-sep">/</span>}
              <button
                type="button"
                className={At === Trail.length - 1 ? "here" : ""}
                disabled={!Step.OnClick}
                onClick={Step.OnClick}
              >
                {Step.Label}
              </button>
            </React.Fragment>
          ))}
        </nav>
      )}

      {/* Workspace Layer assignment & membership card (Scene workspace + Workspace Outliners) */}
      {Mode === "workspace-collection" && UpdateCollection && (
        <section className="fi-card">
          <div className="fi-card-head">
            <h4>Workspace assignment</h4>
            {CurrentWorkspaceKey !== FolderEntry.TargetWorkspace && OpenWorkspaceWithCollection && (
              <button
                type="button"
                className="fi-jump-btn"
                onClick={() => OpenWorkspaceWithCollection(FolderEntry.TargetWorkspace, FolderEntry.Key)}
              >
                Open in {WorkspaceMeta(FolderEntry.TargetWorkspace).Short} <ArrowUpRight size={12} />
              </button>
            )}
          </div>
          <Fields
            Compact
            RowSwitches
            List={[
              Entry("Name", "Layer name", FolderEntry.Name),
              Drop(
                "TargetWorkspace",
                "Loads in workspace",
                TargetableWorkspaces.map((W) => ({ Key: W.Key, Label: W.Label })),
                FolderEntry.TargetWorkspace,
              ),
            ]}
            Read={(K, F) => FolderEntry[K] ?? F}
            Write={(K, V) => UpdateCollection(FolderEntry.Key, { [K]: V })}
          />
          <div className="fi-member-head">
            <span>Assigned scene pieces</span>
            <small>{MemberSet.size} of {AllLevelPieces.length}</small>
          </div>
          <div className="fi-members">
            {AllLevelPieces.map((Piece) =>
            {
              const Checked = MemberSet.has(Piece.Name);
              return (
                <button
                  key={Piece.Name}
                  type="button"
                  className={"fi-member" + (Checked ? " on" : "")}
                  aria-pressed={Checked}
                  onClick={() => ToggleMember(Piece.Name)}
                >
                  <span className="fi-check">{Checked && <Check size={10} />}</span>
                  <span className="fi-member-name">{Piece.Name}</span>
                  <small>{Piece.Category}</small>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Quick promote card when inspecting a regular Scene hierarchy folder */}
      {Mode === "scene-folder" && CreateLinkedCollection && (
        <section className="fi-card">
          <div className="fi-card-head">
            <h4>Send folder to workspace layer</h4>
          </div>
          <p className="fi-card-sub">Create a dedicated workspace layer pre-filled with {FolderEntry?.Name} ({Entries.length} pieces):</p>
          <div className="fi-quick-targets">
            {["UV", "Paint", "Pattern", "Stamp", "Material", "Bake"].map((WsKey) => (
              <button key={WsKey} type="button" onClick={() => CreateLinkedCollection(WsKey, FolderEntry.Name, Entries.map((E) => E.Name))}>
                <Plus size={11} />{WorkspaceMeta(WsKey).Short} layer
              </button>
            ))}
          </div>
        </section>
      )}

      {/* LayerStack folder blend & opacity card */}
      {Mode === "layer-folder" && UpdateLayerFolder && (
        <section className="fi-card">
          <div className="fi-card-head">
            <h4>Folder blend · lock</h4>
            <button
              type="button"
              className={"fi-lock-chip" + (FolderEntry?.Locked ? " on" : "")}
              onClick={() => UpdateLayerFolder(FolderEntry.Key, { Locked: !FolderEntry.Locked })}
            >
              {FolderEntry?.Locked ? <Lock size={11} /> : <LockOpen size={11} />}
              {FolderEntry?.Locked ? "Locked" : "Unlocked"}
            </button>
          </div>
          <Fields
            Compact
            RowSwitches
            Disabled={!!FolderEntry?.Locked}
            List={[
              Entry("Name", "Folder name", FolderEntry.Name),
              Drop("Blend", "Blend mode", BlendModes, FolderEntry.Blend || "Pass Through"),
              Slide("Opacity", "Folder opacity", 0, 100, FolderEntry.Opacity ?? 100, "%"),
            ]}
            Read={(K, F) => FolderEntry[K] ?? F}
            Write={(K, V) => UpdateLayerFolder(FolderEntry.Key, { [K]: V })}
          />
        </section>
      )}

      {/* Hero card: Collection contents */}
      <section className="fi-card fi-total">
        <div className="fi-card-head">
          <h4>Collection contents</h4>
        </div>
        <div className="fi-big-count">
          <strong>{Summary.Total}</strong>
          <span>{Summary.Total === 1 ? "entry" : "entries"}</span>
        </div>
        <p className="fi-card-sub">All descendants inside {FolderEntry?.Name || "this collection"}</p>
        <dl className="fi-facts">
          <div><dt>Direct children</dt><dd>{Summary.Direct}</dd></div>
          <div><dt>Nested folders</dt><dd>{Summary.Folders}</dd></div>
          <div><dt>Levels below</dt><dd>{Summary.MaxDepth}</dd></div>
        </dl>
      </section>

      {/* Clickable Visible / Hidden status filter cards */}
      <div className="fi-status-pair">
        <button
          type="button"
          className={"fi-status-card" + (VisFilter === "visible" ? " active" : "")}
          aria-pressed={VisFilter === "visible"}
          onClick={() => { AssignVisFilter((Cur) => (Cur === "visible" ? "all" : "visible")); AssignPage(0); }}
        >
          <span className="fi-status-label"><i className="lit" />Visible</span>
          <strong>{Summary.Visible}</strong>
          <small>{VisFilter === "visible" ? "Filtering · click to clear" : "Shown in viewport"}</small>
        </button>
        <button
          type="button"
          className={"fi-status-card" + (VisFilter === "hidden" ? " active" : "")}
          aria-pressed={VisFilter === "hidden"}
          onClick={() => { AssignVisFilter((Cur) => (Cur === "hidden" ? "all" : "hidden")); AssignPage(0); }}
        >
          <span className="fi-status-label"><i />Hidden</span>
          <strong>{Summary.Hidden}</strong>
          <small>{VisFilter === "hidden" ? "Filtering · click to clear" : "Muted in viewport"}</small>
        </button>
      </div>

      {/* Type breakdown bar + chips */}
      {Summary.Breakdown.length > 0 && (
        <section className="fi-card">
          <div className="fi-card-head">
            <h4>Type breakdown</h4>
            {TypeFilter !== "all" && (
              <button type="button" className="fi-clear-btn" onClick={() => AssignTypeFilter("all")}>All types ×</button>
            )}
          </div>
          <div className="fi-stack-bar" aria-hidden="true">
            {Summary.Breakdown.map((Seg) => (
              <i key={Seg.Kind} style={{ width: `${Math.max(4, Seg.Share)}%`, background: Seg.Colour }} title={`${Seg.Kind}: ${Seg.Count}`} />
            ))}
          </div>
          <div className="fi-types">
            {Summary.Breakdown.map((Seg) => (
              <button
                key={Seg.Kind}
                type="button"
                className={"fi-type-chip" + (TypeFilter === Seg.Kind ? " active" : "")}
                onClick={() => { AssignTypeFilter((Cur) => (Cur === Seg.Kind ? "all" : Seg.Kind)); AssignPage(0); }}
              >
                <i style={{ background: Seg.Colour }} />
                <span>{Seg.Kind}</span>
                <strong>{Seg.Count}</strong>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Browse contents card */}
      <section className="fi-card fi-browser">
        <div className="fi-card-head">
          <h4>Browse contents</h4>
          <span className="fi-count-note">{Filtered.length} shown</span>
        </div>

        <label className="fi-search">
          <Search size={12} />
          <input
            value={Query}
            onChange={(Event) => { AssignQuery(Event.target.value); AssignPage(0); }}
            placeholder="Find an entry…"
            aria-label="Find an entry in collection"
          />
          {Query && <button type="button" onClick={() => AssignQuery("")}>×</button>}
        </label>

        <div className="fi-filters">
          <label>
            <span>Scope</span>
            <select value={Scope} onChange={(E) => { AssignScope(E.target.value); AssignPage(0); }}>
              <option value="all">All levels</option>
              <option value="direct">Direct only</option>
            </select>
          </label>
          <label>
            <span>Type</span>
            <select value={TypeFilter} onChange={(E) => { AssignTypeFilter(E.target.value); AssignPage(0); }}>
              <option value="all">Every type</option>
              {Summary.Breakdown.map((Seg) => <option key={Seg.Kind} value={Seg.Kind}>{Seg.Kind}</option>)}
            </select>
          </label>
          <label>
            <span>Visibility</span>
            <select value={VisFilter} onChange={(E) => { AssignVisFilter(E.target.value); AssignPage(0); }}>
              <option value="all">Any</option>
              <option value="visible">Visible</option>
              <option value="hidden">Hidden</option>
            </select>
          </label>
          <label>
            <span>Sort</span>
            <select value={SortOrder} onChange={(E) => AssignSortOrder(E.target.value)}>
              <option value="tree">Hierarchy</option>
              <option value="az">Name A → Z</option>
              <option value="za">Name Z → A</option>
              <option value="type">By type</option>
            </select>
          </label>
        </div>

        <div className="fi-rows">
          {PageRows.map((Row) =>
          {
            const RowIcon = Row.Symbol || Folder;
            return (
              <div key={Row.Key} className={"fi-entry" + (Row.Visible === false ? " hidden" : "")}>
                <button type="button" className="fi-entry-open" onClick={() => SelectEntry?.(Row)}>
                  {Row.Thumb ? (
                    <img src={Row.Thumb} alt="" />
                  ) : (
                    <span className="fi-entry-icon"><RowIcon size={13} /></span>
                  )}
                  <span className="fi-entry-text">
                    <strong>{Row.Name}</strong>
                    <small>{Row.Kind || "Entry"}{Row.Note ? ` · ${Row.Note}` : ""}</small>
                  </span>
                </button>
                {ToggleEntryVisibility && (
                  <button
                    type="button"
                    className="fi-entry-eye"
                    aria-label={(Row.Visible === false ? "Show " : "Hide ") + Row.Name}
                    onClick={() => ToggleEntryVisibility(Row)}
                  >
                    {Row.Visible === false ? <EyeOff size={12} /> : <Eye size={12} />}
                  </button>
                )}
              </div>
            );
          })}
          {!PageRows.length && <p className="fi-empty">No entries match the active filters.</p>}
        </div>

        {TotalPages > 1 && (
          <footer className="fi-pager">
            <span>{SafePage * PageSize + 1}–{Math.min(Filtered.length, (SafePage + 1) * PageSize)} of {Filtered.length}</span>
            <div>
              <button type="button" disabled={SafePage <= 0} onClick={() => AssignPage((P) => Math.max(0, P - 1))}><ChevronLeft size={12} /></button>
              <span>{SafePage + 1} / {TotalPages}</span>
              <button type="button" disabled={SafePage >= TotalPages - 1} onClick={() => AssignPage((P) => Math.min(TotalPages - 1, P + 1))}><ChevronRight size={12} /></button>
            </div>
          </footer>
        )}
      </section>

      {/* Collection accent colour */}
      {(UpdateCollection || UpdateLayerFolder) && (
        <section className="fi-card">
          <div className="fi-card-head"><h4>Collection accent</h4></div>
          <Fields
            Compact
            List={[Tint("Tint", "Accent colour", Accent, ["#3b82f6", "#60a5fa", "#a78bfa", "#f59e0b", "#10b981", "#ef4444", "#ec4899"])]}
            Read={(_, F) => FolderEntry?.Tint || F}
            Write={(_, V) =>
              Mode === "workspace-collection"
                ? UpdateCollection?.(FolderEntry.Key, { Tint: V })
                : UpdateLayerFolder?.(FolderEntry.Key, { Tint: V })
            }
          />
        </section>
      )}
    </div>
  );
}
