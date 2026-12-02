//============================================================================================================================================
//                                                              LAYERSTACK.JSX
//============================================================================================================================================
// 🧩 Texture Studio layer stack adopted for Texture paint, Pattern and Stamp workspaces:
//   • Header with layer count ("N / 64"), New Folder button, and "+" Add Layer menu
//   • Clickable Visible / Hidden / Locked stat filter tiles + search box + TOP → BOTTOM strip
//   • Nested folders, 36×36 live thumbnails, inline mask selection, double-click rename, drag reorder, Eye & Lock toggles
//   • Action bar (Up, Down, Duplicate, Add/Inspect Mask, Delete) and Layer 0 mesh support-map base row.

import React, { useMemo, useState } from "react";
import {
  FolderPlus, Plus, Search, ChevronDown, ChevronRight, GripVertical, Eye, EyeOff, Lock, LockOpen,
  ArrowUp, ArrowDown, Copy, CircleDashed, Trash2, Sparkles, Brush, PaintBucket, Gem, Sticker, Folder, Type, Shapes, Grid2x2, Slash, Orbit,
} from "lucide-react";
import { LayerSwatch } from "./PatternStampPreview.jsx";
import "./LayerStack.css";

const AddOptionsByWorkspace = {
  Paint: [
    { Kind: "Paint", Label: "Paint layer", Hint: "Blank raster stroke layer", Symbol: Brush },
    { Kind: "Fill", Label: "Fill layer", Hint: "Uniform PBR channel fill", Symbol: PaintBucket },
    { Kind: "Material", Label: "Material layer", Hint: "Full multi-channel preset", Symbol: Gem },
    { Kind: "Generator", Label: "Generator layer", Hint: "Edge wear, dirt or curvature", Symbol: Sparkles },
    { Kind: "Decal", Label: "Decal projection", Hint: "Planar or UV sticker", Symbol: Sticker },
    { Kind: "Text", Label: "Text stencil", Hint: "Projected UV or planar typography", Symbol: Type },
    { Kind: "Folder", Label: "Layer folder", Hint: "Group with shared mask & blend", Symbol: Folder },
  ],
  Pattern: [
    { Kind: "Motif", Label: "Geometric motif", Hint: "Polygon, star or rosette", Symbol: Shapes },
    { Kind: "Weave", Label: "Textile weave", Hint: "Twill, plain or satin base", Symbol: Grid2x2 },
    { Kind: "Stitch", Label: "Stitch path", Hint: "Dashed seam or diamond quilt", Symbol: Slash },
    { Kind: "Folder", Label: "Motif folder", Hint: "Group motif layers together", Symbol: Folder },
  ],
  Stamp: [
    { Kind: "Text", Label: "Text lettering", Hint: "Editable race number or stencil", Symbol: Type },
    { Kind: "Vector", Label: "Vector plate", Hint: "Circle, badge, chevron or bar", Symbol: Shapes },
    { Kind: "SVG", Label: "Radial array", Hint: "Ring of bolts, ticks or stars", Symbol: Orbit },
    { Kind: "Folder", Label: "Component folder", Hint: "Group stamp components", Symbol: Folder },
  ],
};

export function CreateNewLayer(WorkspaceKey, Kind, Index = 1)
{
  const Key = `${WorkspaceKey.toLowerCase()}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  const Channels = { colour: true, roughness: true, metallic: false, height: true, normal: false, ao: false, coat: false, emissive: false };
  if (Kind === "Folder")
  {
    return { Key, Name: `Group ${Index}`, Kind: "Folder", Blend: "Pass Through", Opacity: 100, Visible: true, Locked: false, Expanded: true, Parent: null, Channels, Mask: null };
  }
  if (WorkspaceKey === "Pattern")
  {
    return {
      Key, Name: `${Kind} ${Index}`, Kind, Blend: "Normal", Opacity: 100, Visible: true, Locked: false, Parent: null,
      Motif: Kind === "Weave" ? "twill" : Kind === "Stitch" ? "diamond" : "star",
      FillColour: Kind === "Stitch" ? "transparent" : "#3b82f6", SecondaryColour: "#151a24", StrokeColour: "#dbeafe",
      StrokeThickness: 2.5, CornerRadius: 6, Rotation: 0, Scale: 95, Sides: 6, Symmetry: "Mirror 4-way",
      Weave: Kind === "Weave" ? "Carbon twill" : "Plain weave", Lattice: "Square", TileRes: "2048", Roughness: 45, Metallic: 10, Relief: 50,
      Channels, Mask: null,
    };
  }
  if (WorkspaceKey === "Stamp")
  {
    return {
      Key, Name: Kind === "Text" ? `Label ${Index}` : `${Kind} ${Index}`, Kind, Blend: "Normal", Opacity: 100, Visible: true, Locked: false, Parent: null,
      StampText: Kind === "Text" ? "01" : "", Font: "DM Sans", FontSize: 48, Tracking: 2,
      Shape: Kind === "Text" ? "None" : Kind === "SVG" ? "Star" : "Hexagon",
      FillColour: "#3b82f6", SecondaryColour: "#f8fafc", StrokeColour: "#dbeafe", StrokeThickness: 3,
      CornerRadius: 10, Rotation: 0, Scale: 90, OffsetX: 0, OffsetY: 0,
      ArrayMode: Kind === "SVG" ? "Radial" : "Single", ArrayCount: Kind === "SVG" ? 8 : 1, ArraySpacing: 52,
      Projection: "Tangent planar", PlaceU: 50, PlaceV: 50, Feather: 2, Emboss: 14, Roughness: 28, Metallic: 0,
      Channels, Mask: null,
    };
  }
  return {
    Key, Name: `${Kind} layer ${Index}`, Kind, Blend: "Normal", Opacity: 100, Visible: true, Locked: false, Parent: null,
    FillColour: Kind === "Generator" ? "#94a3b8" : "#3b82f6", SecondaryColour: "#111827",
    Roughness: 36, Metallic: Kind === "Material" ? 60 : 0, Height: 8, Coat: 25, Tiling: 1, Triplanar: Kind === "Generator",
    GeneratorType: "Edge wear", Balance: 45, Contrast: 60, Grunge: 30, StrokeCount: Kind === "Paint" ? 1 : 0,
    MaterialPreset: "Painted alloy", Projection: "Tangent planar", DecalScale: 100, DecalAngle: 0, DepthLimit: 60,
    StampText: Kind === "Text" ? "74" : "", Font: "DM Sans", FontSize: 42, Tracking: 2,
    Channels,
    Mask: Kind === "Generator" ? { Mode: "Generator", Generator: "Curvature", Balance: 46, Contrast: 65, Blur: 1, Invert: false, Strokes: 0 } : null,
  };
}

export function LayerStack({
  WorkspaceKey,
  PieceName,
  Layers,
  SelectedKey,
  SelectedTarget = "layer",
  PickLayer,
  ChangeLayers,
  RecordHistory,
})
{
  const [StatusFilter, AssignStatusFilter] = useState("All");
  const [Query, AssignQuery] = useState("");
  const [AddOpen, AssignAddOpen] = useState(false);
  const [RenamingKey, AssignRenamingKey] = useState(null);
  const [RenameDraft, AssignRenameDraft] = useState("");
  const [DragKey, AssignDragKey] = useState(null);
  const [DropTargetKey, AssignDropTargetKey] = useState(null);

  const ByKey = useMemo(() => new Map(Layers.map((Each) => [Each.Key, Each])), [Layers]);

  const EffectiveVisible = (Layer) =>
  {
    let Cur = Layer;
    while (Cur)
    {
      if (Cur.Visible === false) return false;
      Cur = Cur.Parent ? ByKey.get(Cur.Parent) : null;
    }
    return true;
  };
  const EffectiveLocked = (Layer) =>
  {
    let Cur = Layer;
    while (Cur)
    {
      if (Cur.Locked) return true;
      Cur = Cur.Parent ? ByKey.get(Cur.Parent) : null;
    }
    return false;
  };

  const VisibleCount = Layers.filter(EffectiveVisible).length;
  const HiddenCount = Layers.length - VisibleCount;
  const LockedCount = Layers.filter(EffectiveLocked).length;

  // Build ordered display tree (top-level + children indented under open folders).
  const OrderedRows = useMemo(() =>
  {
    const Needle = Query.trim().toLowerCase();
    const Out = [];
    const TopLevel = Layers.filter((Each) => !Each.Parent || !ByKey.has(Each.Parent));
    const Visit = (Layer, Depth) =>
    {
      const Vis = EffectiveVisible(Layer);
      const Lck = EffectiveLocked(Layer);
      const PassStatus =
        StatusFilter === "All" ||
        (StatusFilter === "Visible" && Vis) ||
        (StatusFilter === "Hidden" && !Vis) ||
        (StatusFilter === "Locked" && Lck);
      const PassQuery = !Needle || Layer.Name.toLowerCase().includes(Needle) || Layer.Kind.toLowerCase().includes(Needle);
      const Children = Layers.filter((Child) => Child.Parent === Layer.Key);
      if (PassStatus && PassQuery) Out.push({ Layer, Depth, Vis, Lck, ChildCount: Children.length });
      if (Layer.Kind === "Folder" && (Layer.Expanded !== false || Needle || StatusFilter !== "All"))
        for (const Child of Children) Visit(Child, Depth + 1);
    };
    for (const Root of TopLevel) Visit(Root, 0);
    return Out;
  }, [Layers, ByKey, StatusFilter, Query]);

  const Selected = ByKey.get(SelectedKey) || Layers[0] || null;
  const SelectedLocked = Selected ? EffectiveLocked(Selected) : false;

  const Apply = (Label, NextLayers, NextSelectKey = SelectedKey, NextTarget = SelectedTarget) =>
  {
    ChangeLayers(NextLayers);
    if (NextSelectKey) PickLayer(NextSelectKey, NextTarget);
    RecordHistory?.(Label);
  };

  const AddLayerOfKind = (Kind) =>
  {
    const Fresh = CreateNewLayer(WorkspaceKey, Kind, Layers.length + 1);
    if (Selected?.Kind === "Folder" && Kind !== "Folder") Fresh.Parent = Selected.Key;
    else if (Selected?.Parent && Kind !== "Folder") Fresh.Parent = Selected.Parent;
    AssignAddOpen(false);
    Apply(`Added ${Fresh.Name}`, [Fresh, ...Layers], Fresh.Key, "layer");
  };

  const ToggleVisible = (Layer) =>
  {
    const Next = Layers.map((Each) => (Each.Key === Layer.Key ? { ...Each, Visible: Each.Visible === false } : Each));
    Apply(`${Layer.Visible === false ? "Showed" : "Hid"} ${Layer.Name}`, Next);
  };

  const ToggleLocked = (Layer) =>
  {
    const Next = Layers.map((Each) => (Each.Key === Layer.Key ? { ...Each, Locked: !Each.Locked } : Each));
    Apply(`${Layer.Locked ? "Unlocked" : "Locked"} ${Layer.Name}`, Next);
  };

  const ToggleExpanded = (Layer) =>
  {
    ChangeLayers(Layers.map((Each) => (Each.Key === Layer.Key ? { ...Each, Expanded: Each.Expanded === false } : Each)));
  };

  const MoveSelected = (Delta) =>
  {
    if (!Selected) return;
    const At = Layers.findIndex((Each) => Each.Key === Selected.Key);
    const Target = At + Delta;
    if (At < 0 || Target < 0 || Target >= Layers.length) return;
    const CopyList = [...Layers];
    const [Moved] = CopyList.splice(At, 1);
    CopyList.splice(Target, 0, Moved);
    Apply(`Moved ${Selected.Name} ${Delta < 0 ? "up" : "down"}`, CopyList);
  };

  const DuplicateSelected = () =>
  {
    if (!Selected) return;
    const Clone = {
      ...Selected,
      Key: `${Selected.Key}-copy-${Date.now().toString(36).slice(-3)}`,
      Name: `${Selected.Name} copy`,
      Locked: false,
      Mask: Selected.Mask ? { ...Selected.Mask } : null,
      Channels: Selected.Channels ? { ...Selected.Channels } : undefined,
    };
    const At = Layers.findIndex((Each) => Each.Key === Selected.Key);
    const Next = [...Layers];
    Next.splice(Math.max(0, At), 0, Clone);
    Apply(`Duplicated ${Selected.Name}`, Next, Clone.Key, "layer");
  };

  const ToggleOrInspectMask = () =>
  {
    if (!Selected) return;
    if (Selected.Mask)
    {
      PickLayer(Selected.Key, SelectedTarget === "mask" ? "layer" : "mask");
      return;
    }
    const FreshMask = { Mode: "Coverage", Generator: "None", Balance: 50, Contrast: 50, Blur: 0, Invert: false, Strokes: 0 };
    const Next = Layers.map((Each) => (Each.Key === Selected.Key ? { ...Each, Mask: FreshMask } : Each));
    Apply(`Added mask to ${Selected.Name}`, Next, Selected.Key, "mask");
  };

  const DeleteSelected = () =>
  {
    if (!Selected || SelectedLocked || Layers.length <= 1) return;
    if (SelectedTarget === "mask" && Selected.Mask)
    {
      const Next = Layers.map((Each) => (Each.Key === Selected.Key ? { ...Each, Mask: null } : Each));
      Apply(`Removed mask from ${Selected.Name}`, Next, Selected.Key, "layer");
      return;
    }
    const Next = Layers
      .filter((Each) => Each.Key !== Selected.Key)
      .map((Each) => (Each.Parent === Selected.Key ? { ...Each, Parent: Selected.Parent || null } : Each));
    Apply(`Deleted ${Selected.Name}`, Next, Next[0]?.Key, "layer");
  };

  const FinishRename = () =>
  {
    if (!RenamingKey) return;
    const Clean = RenameDraft.trim();
    if (Clean)
    {
      const Next = Layers.map((Each) => (Each.Key === RenamingKey ? { ...Each, Name: Clean } : Each));
      Apply(`Renamed layer to ${Clean}`, Next);
    }
    AssignRenamingKey(null);
  };

  const AddMenu = AddOptionsByWorkspace[WorkspaceKey] || AddOptionsByWorkspace.Paint;

  return (
    <div className="ls" aria-label={WorkspaceKey + " layer stack"}>
      {/* Header */}
      <div className="ls-head">
        <div className="ls-head-title">
          <strong>Layers</strong>
          <span>{Layers.length} / 64</span>
        </div>
        <div className="ls-head-actions">
          <button type="button" className="ls-icon-btn" title="New layer folder" aria-label="New layer folder" onClick={() => AddLayerOfKind("Folder")}>
            <FolderPlus size={14} />
          </button>
          <div className="ls-add-wrap">
            <button
              type="button"
              className={"ls-icon-btn ls-add-btn" + (AddOpen ? " open" : "")}
              title="Add layer"
              aria-label="Add layer"
              aria-expanded={AddOpen}
              onClick={() => AssignAddOpen((Open) => !Open)}
            >
              <Plus size={14} />
            </button>
            {AddOpen && (
              <div className="ls-add-menu" role="menu">
                <header>Add {WorkspaceKey.toLowerCase()} layer</header>
                {AddMenu.map((Opt) =>
                {
                  const Icon = Opt.Symbol;
                  return (
                    <button key={Opt.Kind} type="button" role="menuitem" onClick={() => AddLayerOfKind(Opt.Kind)}>
                      <span className="ls-add-icon"><Icon size={13} /></span>
                      <span>
                        <strong>{Opt.Label}</strong>
                        <small>{Opt.Hint}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Clickable Visible / Hidden / Locked filter cards */}
      <div className="ls-stats">
        <button
          type="button"
          className={"ls-stat" + (StatusFilter === "Visible" ? " active" : "")}
          aria-pressed={StatusFilter === "Visible"}
          onClick={() => AssignStatusFilter((Cur) => (Cur === "Visible" ? "All" : "Visible"))}
        >
          <small><i className="lit" />Visible</small>
          <strong>{VisibleCount}</strong>
        </button>
        <button
          type="button"
          className={"ls-stat" + (StatusFilter === "Hidden" ? " active" : "")}
          aria-pressed={StatusFilter === "Hidden"}
          onClick={() => AssignStatusFilter((Cur) => (Cur === "Hidden" ? "All" : "Hidden"))}
        >
          <small><i />Hidden</small>
          <strong>{HiddenCount}</strong>
        </button>
        {LockedCount > 0 && (
          <button
            type="button"
            className={"ls-stat compact" + (StatusFilter === "Locked" ? " active" : "")}
            aria-pressed={StatusFilter === "Locked"}
            onClick={() => AssignStatusFilter((Cur) => (Cur === "Locked" ? "All" : "Locked"))}
          >
            <small><Lock size={9} />Locked</small>
            <strong>{LockedCount}</strong>
          </button>
        )}
      </div>

      {StatusFilter !== "All" && (
        <div className="ls-filter-banner">
          <span>Showing {StatusFilter.toLowerCase()} ({OrderedRows.length})</span>
          <button type="button" onClick={() => AssignStatusFilter("All")}>Show all ×</button>
        </div>
      )}

      {/* Search + TOP -> BOTTOM strip */}
      <label className="ls-search">
        <Search size={12} />
        <input
          value={Query}
          onChange={(Event) => AssignQuery(Event.target.value)}
          placeholder="Find a layer…"
          aria-label="Find a layer"
        />
        {Query && <button type="button" onClick={() => AssignQuery("")} aria-label="Clear search">×</button>}
      </label>

      <div className="ls-order-bar">
        <span>TOP → BOTTOM</span>
        <span>{OrderedRows.length} shown</span>
      </div>

      {/* Tree rows */}
      <div className="ls-list" role="tree" aria-label={WorkspaceKey + " layers"}>
        {OrderedRows.map(({ Layer, Depth, Vis, Lck, ChildCount }) =>
        {
          const IsLayerSelected = SelectedKey === Layer.Key && SelectedTarget !== "mask";
          const IsMaskSelected = SelectedKey === Layer.Key && SelectedTarget === "mask";
          const RowSelected = SelectedKey === Layer.Key;
          const ActiveChCount = Layer.Channels ? Object.values(Layer.Channels).filter(Boolean).length : 0;

          return (
            <div
              key={Layer.Key}
              role="treeitem"
              aria-selected={RowSelected}
              style={{ "--depth": Depth }}
              draggable={!RenamingKey}
              onDragStart={() => AssignDragKey(Layer.Key)}
              onDragOver={(Event) => { Event.preventDefault(); if (DragKey && DragKey !== Layer.Key) AssignDropTargetKey(Layer.Key); }}
              onDragLeave={() => { if (DropTargetKey === Layer.Key) AssignDropTargetKey(null); }}
              onDragEnd={() => { AssignDragKey(null); AssignDropTargetKey(null); }}
              onDrop={(Event) =>
              {
                Event.preventDefault();
                if (!DragKey || DragKey === Layer.Key) return;
                const Source = ByKey.get(DragKey);
                if (!Source) return;
                if (Layer.Kind === "Folder" && Source.Kind !== "Folder")
                {
                  const Next = Layers.map((Each) => (Each.Key === Source.Key ? { ...Each, Parent: Layer.Key } : Each.Key === Layer.Key ? { ...Each, Expanded: true } : Each));
                  Apply(`Grouped ${Source.Name} into ${Layer.Name}`, Next, Source.Key, "layer");
                }
                else
                {
                  const CopyList = Layers.filter((Each) => Each.Key !== Source.Key);
                  const TargetIdx = CopyList.findIndex((Each) => Each.Key === Layer.Key);
                  CopyList.splice(Math.max(0, TargetIdx), 0, { ...Source, Parent: Layer.Parent || null });
                  Apply(`Reordered ${Source.Name}`, CopyList, Source.Key, "layer");
                }
                AssignDragKey(null);
                AssignDropTargetKey(null);
              }}
              className={
                "ls-row" +
                (RowSelected ? " selected" : "") +
                (!Vis ? " hidden" : "") +
                (DropTargetKey === Layer.Key ? " drop-target" : "")
              }
            >
              <span className="ls-grip" aria-hidden="true"><GripVertical size={11} /></span>

              {Layer.Kind === "Folder" ? (
                <button type="button" className="ls-disclosure" aria-label={Layer.Expanded === false ? "Expand folder" : "Collapse folder"} onClick={() => ToggleExpanded(Layer)}>
                  {Layer.Expanded === false ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                </button>
              ) : (
                <span className="ls-disclosure-pad" />
              )}

              <button
                type="button"
                className={"ls-main" + (IsLayerSelected ? " target" : "")}
                onClick={() => PickLayer(Layer.Key, "layer")}
                onDoubleClick={() => { if (!Lck) { AssignRenamingKey(Layer.Key); AssignRenameDraft(Layer.Name); } }}
              >
                <span className={"ls-thumb-box" + (IsLayerSelected ? " active" : "")}>
                  <LayerSwatch WorkspaceKey={WorkspaceKey} Layer={Layer} Size={34} />
                </span>
                <span className="ls-meta">
                  {RenamingKey === Layer.Key ? (
                    <input
                      className="ls-rename"
                      value={RenameDraft}
                      autoFocus
                      aria-label="Rename layer"
                      onClick={(Event) => Event.stopPropagation()}
                      onChange={(Event) => AssignRenameDraft(Event.target.value)}
                      onBlur={FinishRename}
                      onKeyDown={(Event) =>
                      {
                        if (Event.key === "Enter") { Event.preventDefault(); FinishRename(); }
                        if (Event.key === "Escape") { Event.preventDefault(); AssignRenamingKey(null); }
                      }}
                    />
                  ) : (
                    <strong>{Layer.Name}</strong>
                  )}
                  <small>
                    {Layer.Kind === "Folder"
                      ? `Folder · ${ChildCount} · ${Layer.Opacity}%`
                      : `${Layer.Kind} · ${Layer.Blend} · ${Layer.Opacity}%${ActiveChCount ? ` · ${ActiveChCount}ch` : ""}`}
                  </small>
                </span>
              </button>

              {Layer.Mask && (
                <button
                  type="button"
                  className={"ls-mask-chip" + (IsMaskSelected ? " active" : "")}
                  title={`Inspect ${Layer.Name} mask (${Layer.Mask.Mode})`}
                  aria-label={`Inspect ${Layer.Name} mask`}
                  aria-pressed={IsMaskSelected}
                  onClick={() => PickLayer(Layer.Key, "mask")}
                >
                  <LayerSwatch WorkspaceKey={WorkspaceKey} Layer={Layer} MaskView Size={26} />
                </button>
              )}

              <button
                type="button"
                className={"ls-flag" + (!Layer.Visible ? " off" : "")}
                aria-label={(Layer.Visible === false ? "Show " : "Hide ") + Layer.Name}
                onClick={() => ToggleVisible(Layer)}
              >
                {Layer.Visible === false ? <EyeOff size={12} /> : <Eye size={12} />}
              </button>
              <button
                type="button"
                className={"ls-flag" + (Layer.Locked ? " locked" : "")}
                aria-label={(Layer.Locked ? "Unlock " : "Lock ") + Layer.Name}
                onClick={() => ToggleLocked(Layer)}
              >
                {Layer.Locked ? <Lock size={11} /> : <LockOpen size={11} />}
              </button>
            </div>
          );
        })}
        {!OrderedRows.length && <p className="ls-empty">No layers match the current filter.</p>}
      </div>

      {/* Bottom action bar */}
      <div className="ls-toolbar" role="toolbar" aria-label="Layer actions">
        <button type="button" title="Move layer up" aria-label="Move layer up" disabled={!Selected} onClick={() => MoveSelected(-1)}>
          <ArrowUp size={13} />
        </button>
        <button type="button" title="Move layer down" aria-label="Move layer down" disabled={!Selected} onClick={() => MoveSelected(1)}>
          <ArrowDown size={13} />
        </button>
        <i className="ls-toolbar-gap" />
        <button type="button" title="Duplicate layer" aria-label="Duplicate layer" disabled={!Selected} onClick={DuplicateSelected}>
          <Copy size={13} />
        </button>
        <button
          type="button"
          className={Selected?.Mask ? "lit" : ""}
          title={Selected?.Mask ? "Toggle layer / mask inspector" : "Add layer mask"}
          aria-label={Selected?.Mask ? "Inspect layer mask" : "Add layer mask"}
          disabled={!Selected}
          onClick={ToggleOrInspectMask}
        >
          <CircleDashed size={13} />
        </button>
        <button
          type="button"
          className="danger"
          title={SelectedTarget === "mask" && Selected?.Mask ? "Delete mask" : "Delete layer"}
          aria-label={SelectedTarget === "mask" && Selected?.Mask ? "Delete mask" : "Delete layer"}
          disabled={!Selected || SelectedLocked || (SelectedTarget !== "mask" && Layers.length <= 1)}
          onClick={DeleteSelected}
        >
          <Trash2 size={13} />
        </button>
      </div>

      {/* Locked Layer 0 support-map base row */}
      <div className="ls-base">
        <Lock size={11} />
        <span>Layer 0 · {PieceName || "Mesh"} base</span>
        <small>AO · Curvature · Auto</small>
      </div>
    </div>
  );
}
