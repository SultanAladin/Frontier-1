//============================================================================================================================================
//                                                               OUTLINER.JSX
//============================================================================================================================================
// 🧩 Per-workspace Outliner with Scene-assigned Workspace Layer loading and multi-layer filtering:
//   • Scene workspace: shows Scene hierarchy folders + assigned Workspace Layers, with "+" creation and Scene filtering.
//   • Non-Scene workspaces: loads ONLY the Workspace Layers assigned to this workspace (e.g. UV · Vehicles, UV · Trackside Props,
//     UV · Terrain Tiles), provides a primary layer switcher + multi-layer Filter checklist + inline piece assignment + Isolate toggle,
//     scopes the active target piece to the loaded layer(s), and mounts either Texture Studio's LayerStack (Paint / Pattern / Stamp)
//     or the workspace's domain hierarchy.

import React, { useMemo, useRef, useState } from "react";
import {
  Search, ChevronDown, Eye, EyeOff, GripVertical, SlidersHorizontal, Check, Minus,
  Plus, Layers, Focus, ArrowRight, FolderOpen,
} from "lucide-react";
import { Pictures, Swatch, SphereStyle } from "./Thumbs.js";
import { TargetableWorkspaces, WorkspaceMeta, PiecesInLevel } from "./WorkspaceCollections.js";
import { LayerStack, BakeProjectStack } from "./LayerStack.jsx";
import { CompiledMaterialThumb } from "./MaterialShaderCompiler.js";
import "./Outliner.css";

// A row's or hero's picture: generated render, painted swatch, material sphere or icon tile.
export function Thumb({ Look, Read = (Key, Start) => Start, Start = {}, Size = 26 })
{
  if (Look.Picture) return <img className={"ol-thumb picture" + (Pictures[Look.Picture].startsWith("data:image/svg") ? " drawn" : "")} src={Pictures[Look.Picture]} alt="" width={Size} height={Size} draggable={false} />;
  if (Look.Swatch) return <img className="ol-thumb swatch" src={Swatch({ ...Look.Swatch, Colour: Read("colour", Start.colour ?? Look.Swatch.Colour) })} alt="" width={Size} height={Size} draggable={false} />;
  if (Look.Sphere)
  {
    const Spec = Look.Sphere === true
      ? { Albedo: Read("albedo", Start.albedo), Roughness: Read("roughness", Start.roughness) / 100, Metallic: Read("metallic", Start.metallic) / 100, Coat: Read("coat", Start.coat ?? 0) / 100, Glow: Read("glow", Start.glow ?? 0) }
      : Look.Sphere;
    return <i className="ol-thumb sphere" style={{ width: Size, height: Size, background: SphereStyle(Spec) }} />;
  }
  const Symbol = Look.Symbol;
  return <span className="ol-thumb symbol" style={{ width: Size, height: Size }}>{Symbol && <Symbol size={Math.round(Size * 0.55)} strokeWidth={1.6} />}</span>;
}

export function Outliner({
  WorkspaceKey = "Scene",
  Dock,
  Ctx,
  Rows,
  Selected,
  Select,
  ReadRow,
  Hidden,
  ToggleHidden,
  Move,
  // Workspace layer props
  WorkspaceLayerBundle,       // { All, Shown, Primary, Mode }
  LoadedPieces = [],
  ActivePieceName,
  PickTargetPiece,
  SelectActiveLayer,          // (CollectionKey) => void
  ToggleFilteredLayer,        // (CollectionKey) => void
  AssignLayerFilterMode,      // ("single" | "multi", AllKeys?) => void
  CreateWorkspaceLayer,       // (TargetWorkspaceKey) => void
  TogglePieceInCollection,    // (CollectionKey, PieceName) => void
  Isolated = false,
  ToggleIsolated,
  InspectWorkspaceLayer,      // (CollectionKey) => void
  InspectingWorkspaceLayerKey = null,
  JumpSceneOutliner,
  // LayerStack & BakeProjectStack props (Material / Paint / Pattern / Stamp / Bake)
  StackLayers = [],
  SelectedLayerKey = null,
  SelectedLayerTarget = "layer",
  SelectedChannelKey = null,
  PickStackLayer,
  PickLayerChannel,
  ChangeStackLayers,
  RecordStackHistory,
  MaterialSlots = [],
  ActiveMaterialSlotKey = "paint",
  PickMaterialSlot,
  AddMaterialSlot,
  MaterialGenerators = [],
  MaterialVariables = [],
  StartBlankStack,
  PaintSetResolution = "2048",
  SelectedBakeOutputId = "tangentNormal",
  SelectBakeOutput,
  BakeEnabledOutputs = {},
  ToggleBakeOutput,
  AssignQuickBakeOutputs,
  BakeMode = "surface",
  AssignBakeMode,
  LowSubTargets = [],
  ToggleLowSubTarget,
  OpenWorkspace,
  OpenContentBrowser = null,
  SlotMaterialsMap = {},
  ObjectMaterialsMap = {},
  AssignMaterialToObject = null,
  CopyActivePbrStack = null,
  PastePbrStack = null,
  AddPbrStack = null,
  PbrStackClipboard = null,
})
{
  const [Query, AssignQuery] = useState("");
  const [Folded, AssignFolded] = useState({});
  const [Dragging, AssignDragging] = useState(null);
  const [Over, AssignOver] = useState(null);
  const [MatDropOverRow, AssignMatDropOverRow] = useState(null);
  const [SceneFilter, AssignSceneFilter] = useState("All");
  const [ShowSceneFilterMenu, AssignShowSceneFilterMenu] = useState(false);
  const [ShowCreateLayerMenu, AssignShowCreateLayerMenu] = useState(false);
  const [ShowLayerFilter, AssignShowLayerFilter] = useState(false);
  const [ShowAssignPieces, AssignShowAssignPieces] = useState(false);

  const List = useRef(null);
  const Needle = Query.trim().toLowerCase();
  const InScene = WorkspaceKey === "Scene";
  const Meta = WorkspaceMeta(WorkspaceKey);

  // Rows shown: folders hide their members when folded; search & scene filters narrow rows.
  const Shown = useMemo(() =>
  {
    let Folder = null;
    const Out = [];
    for (const Each of Rows)
    {
      if (Each.Folder)
      {
        if (InScene && SceneFilter === "Hierarchy" && Each.Id === "folder:Workspace layers") { Folder = { ...Each, Skip: true }; continue; }
        if (InScene && SceneFilter === "WorkspaceLayers" && Each.Id !== "folder:Workspace layers") { Folder = { ...Each, Skip: true }; continue; }
        Folder = Each;
        Out.push(Each);
        continue;
      }
      if (Folder?.Skip) continue;
      const Off = !!Hidden[Each.Id];
      if (SceneFilter === "Visible" && Off) continue;
      if (SceneFilter === "Hidden" && !Off) continue;
      if (Needle && !(Each.Name + " " + Each.Meta).toLowerCase().includes(Needle)) continue;
      if (!Needle && Folder && Each.Depth > 0 && Folded[Folder.Id]) continue;
      Out.push(Each);
    }
    return Needle || SceneFilter !== "All" ? Out.filter((Each, At) => !Each.Folder || (Out[At + 1] && !Out[At + 1].Folder)) : Out;
  }, [Rows, Needle, Folded, InScene, SceneFilter, Hidden]);

  const Members = (Folder) =>
  {
    const At = Rows.indexOf(Folder);
    let Count = 0;
    for (let Next = At + 1; Next < Rows.length && !Rows[Next].Folder && Rows[Next].Depth > 0; Next++) Count++;
    return Count;
  };

  const Leaves = Rows.filter((Each) => !Each.Folder);
  const Tallies = Dock.Tallies || [
    { Label: "Visible", FilterKey: "Visible", Count: () => Leaves.filter((Each) => !Hidden[Each.Id]).length, Lit: true },
    { Label: "Hidden", FilterKey: "Hidden", Count: () => Leaves.filter((Each) => Hidden[Each.Id]).length },
  ];

  const Steer = (Event) =>
  {
    const At = Shown.findIndex((Each) => Each.Id === Selected);
    if (Event.key === "ArrowDown" || Event.key === "ArrowUp")
    {
      Event.preventDefault();
      const Next = Shown[Math.max(0, Math.min(Shown.length - 1, At + (Event.key === "ArrowDown" ? 1 : -1)))];
      if (Next) { Select(Next.Id); requestAnimationFrame(() => List.current?.querySelector(`[data-row="${CSS.escape(Next.Id)}"]`)?.focus()); }
    }
    const Current = Shown[At];
    if (Current?.Folder && (Event.key === "ArrowLeft" || Event.key === "ArrowRight")) AssignFolded((Previous) => ({ ...Previous, [Current.Id]: Event.key === "ArrowLeft" }));
    if (Current && (Event.key === "h" || Event.key === "H") && !Current.Folder) ToggleHidden(Current.Id);
  };

  const AllWsLayers = WorkspaceLayerBundle?.All || [];
  const ShownWsLayers = WorkspaceLayerBundle?.Shown || [];
  const PrimaryLayer = WorkspaceLayerBundle?.Primary || null;
  const MultiMode = WorkspaceLayerBundle?.Mode === "multi";
  const AllScenePieces = useMemo(() => PiecesInLevel(Ctx.Level), [Ctx.Level]);

  return (
    <div className="ol">
      {/* Heading */}
      <div className="ol-heading">
        <div>
          <h1>{Dock.Title}</h1>
          <small>{Dock.Subtitle(Ctx)}</small>
        </div>
        <div className="ol-heading-tools">
          {InScene && CreateWorkspaceLayer && (
            <div className="ol-pop-anchor">
              <button
                type="button"
                className={"ol-head-btn accent" + (ShowCreateLayerMenu ? " open" : "")}
                aria-label="New workspace layer"
                title="Create a workspace layer (UV, Paint, Pattern, Stamp…)"
                onClick={() => { AssignShowCreateLayerMenu((O) => !O); AssignShowSceneFilterMenu(false); }}
              >
                <Plus size={14} />
              </button>
              {ShowCreateLayerMenu && (
                <div className="ol-pop" role="menu">
                  <header>New workspace layer</header>
                  {TargetableWorkspaces.slice(0, 10).map((Ws) => (
                    <button
                      key={Ws.Key}
                      type="button"
                      role="menuitem"
                      onClick={() => { CreateWorkspaceLayer(Ws.Key); AssignShowCreateLayerMenu(false); }}
                    >
                      <i className="ol-dot" style={{ background: Ws.Tint }} />
                      <span>{Ws.Label} layer</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {InScene ? (
            <div className="ol-pop-anchor">
              <button
                type="button"
                className={"ol-head-btn" + (SceneFilter !== "All" ? " active" : "")}
                aria-label="Filter outliner"
                title="Filter Scene outliner"
                onClick={() => { AssignShowSceneFilterMenu((O) => !O); AssignShowCreateLayerMenu(false); }}
              >
                <SlidersHorizontal size={13} />
              </button>
              {ShowSceneFilterMenu && (
                <div className="ol-pop" role="menu">
                  <header>Scene view filter</header>
                  {[
                    ["All", "Everything"],
                    ["Hierarchy", "Scene hierarchy only"],
                    ["WorkspaceLayers", "Workspace layers only"],
                    ["Visible", "Visible entries"],
                    ["Hidden", "Hidden entries"],
                  ].map(([Key, Label]) => (
                    <button
                      key={Key}
                      type="button"
                      className={SceneFilter === Key ? "on" : ""}
                      onClick={() => { AssignSceneFilter(Key); AssignShowSceneFilterMenu(false); }}
                    >
                      <span>{Label}</span>
                      {SceneFilter === Key && <Check size={12} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              className={"ol-head-btn" + (ShowLayerFilter ? " active" : "")}
              aria-label={`Filter ${Meta.Label} layers`}
              title={`Filter loaded ${Meta.Label} layers`}
              onClick={() => { AssignShowLayerFilter((O) => !O); AssignShowAssignPieces(false); }}
            >
              <SlidersHorizontal size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Non-Scene Workspace Layer Card: loads ONLY layers assigned to this workspace + multi-layer Filter! */}
      {!InScene && (
        <section className="ol-wlayer" style={{ "--wlayer-tint": PrimaryLayer?.Tint || Meta.Tint }} aria-label={Meta.Label + " workspace layers"}>
          <div className="ol-wlayer-top">
            <span className="ol-wlayer-eyebrow">
              <Layers size={11} />
              {Meta.Short.toUpperCase()} LAYER · {AllWsLayers.length}
            </span>
            <div className="ol-wlayer-top-btns">
              <button
                type="button"
                className={"ol-mini-pill" + (ShowLayerFilter || MultiMode ? " on" : "")}
                aria-expanded={ShowLayerFilter}
                onClick={() => { AssignShowLayerFilter((O) => !O); AssignShowAssignPieces(false); }}
              >
                Filter {MultiMode ? `${ShownWsLayers.length}/${AllWsLayers.length}` : "▾"}
              </button>
              {PrimaryLayer && InspectWorkspaceLayer && (
                <button
                  type="button"
                  className={"ol-mini-pill" + (InspectingWorkspaceLayerKey === PrimaryLayer.Key ? " on" : "")}
                  title="Inspect workspace layer collection"
                  onClick={() => InspectWorkspaceLayer(PrimaryLayer.Key)}
                >
                  <FolderOpen size={11} />
                </button>
              )}
            </div>
          </div>

          {/* Primary layer selector */}
          <div className="ol-wlayer-select-row">
            <label className="ol-wlayer-select">
              <i className="ol-dot" style={{ background: PrimaryLayer?.Tint || Meta.Tint }} />
              <select
                aria-label={`${Meta.Label} active layer`}
                value={MultiMode ? "__multi__" : (PrimaryLayer?.Key || "")}
                onChange={(Event) =>
                {
                  const Val = Event.target.value;
                  if (Val === "__all__") AssignLayerFilterMode?.("multi", AllWsLayers.map((L) => L.Key));
                  else if (Val !== "__multi__") SelectActiveLayer?.(Val);
                }}
              >
                {AllWsLayers.map((Col) => (
                  <option key={Col.Key} value={Col.Key}>
                    {Col.Name} ({Col.Members.length})
                  </option>
                ))}
                {AllWsLayers.length > 1 && (
                  <option value="__all__">All {Meta.Short} layers ({AllWsLayers.length})</option>
                )}
                {MultiMode && <option value="__multi__">Filtered ({ShownWsLayers.length} of {AllWsLayers.length} layers)</option>}
              </select>
              <ChevronDown size={12} />
            </label>
          </div>

          {/* Multi-layer Filter drawer: filter across many layers of this workspace type */}
          {ShowLayerFilter && (
            <div className="ol-wlayer-drawer" role="group" aria-label={`Filter ${Meta.Label} layers`}>
              <div className="ol-drawer-head">
                <span>Loaded {Meta.Short} layers</span>
                <div>
                  <button type="button" onClick={() => AssignLayerFilterMode?.("multi", AllWsLayers.map((L) => L.Key))}>All</button>
                  {PrimaryLayer && <button type="button" onClick={() => SelectActiveLayer?.(PrimaryLayer.Key)}>Single</button>}
                </div>
              </div>
              {AllWsLayers.map((Col) =>
              {
                const Checked = ShownWsLayers.some((S) => S.Key === Col.Key);
                return (
                  <button
                    key={Col.Key}
                    type="button"
                    className={"ol-check-row" + (Checked ? " on" : "")}
                    aria-pressed={Checked}
                    onClick={() => ToggleFilteredLayer?.(Col.Key)}
                  >
                    <span className="ol-box-check">{Checked && <Check size={10} />}</span>
                    <i className="ol-dot" style={{ background: Col.Tint }} />
                    <span className="ol-check-name">{Col.Name}</span>
                    <small>{Col.Members.length}</small>
                  </button>
                );
              })}
              {CreateWorkspaceLayer && (
                <button type="button" className="ol-drawer-add" onClick={() => CreateWorkspaceLayer(WorkspaceKey)}>
                  <Plus size={11} />New {Meta.Short} layer
                </button>
              )}
            </div>
          )}

          {/* Edit pieces & Isolate controls */}
          <div className="ol-wlayer-actions">
            <button
              type="button"
              className={"ol-act-btn" + (ShowAssignPieces ? " on" : "")}
              onClick={() => { AssignShowAssignPieces((O) => !O); AssignShowLayerFilter(false); }}
            >
              Edit pieces ({LoadedPieces.length})
            </button>
            <button
              type="button"
              className={"ol-act-btn" + (Isolated ? " on" : "")}
              aria-pressed={Isolated}
              onClick={ToggleIsolated}
            >
              <Focus size={11} />Isolate
            </button>
          </div>

          {ShowAssignPieces && PrimaryLayer && (
            <div className="ol-wlayer-drawer" role="group" aria-label={`Assign pieces to ${PrimaryLayer.Name}`}>
              <div className="ol-drawer-head">
                <span>In {PrimaryLayer.Name}</span>
                <small>Scene pieces</small>
              </div>
              {AllScenePieces.map((Piece) =>
              {
                const InLayer = PrimaryLayer.Members.includes(Piece.Name);
                return (
                  <button
                    key={Piece.Name}
                    type="button"
                    className={"ol-check-row" + (InLayer ? " on" : "")}
                    aria-pressed={InLayer}
                    onClick={() => TogglePieceInCollection?.(PrimaryLayer.Key, Piece.Name)}
                  >
                    <span className="ol-box-check">{InLayer && <Check size={10} />}</span>
                    <span className="ol-check-name">{Piece.Name}</span>
                    <small>{Piece.Category}</small>
                  </button>
                );
              })}
            </div>
          )}

          {/* Loaded layer pieces selector: scopes which piece the workspace inspects/edits */}
          {LoadedPieces.length > 0 ? (
            <div className="ol-loaded-pieces" role="listbox" aria-label="Pieces in loaded workspace layer">
              {LoadedPieces.map((Piece) =>
              {
                const Active = Piece.Name === ActivePieceName;
                return (
                  <button
                    key={Piece.Name}
                    type="button"
                    role="option"
                    aria-selected={Active}
                    className={"ol-piece-chip" + (Active ? " on" : "")}
                    onClick={() => PickTargetPiece?.(Piece.Name)}
                  >
                    <span>{Piece.Name}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="ol-wlayer-empty">No visible pieces in the selected {Meta.Short} layer — click Edit pieces or Scene Outliner.</p>
          )}
        </section>
      )}

      {/* Body: Modular LayerStack (Material / Paint / Pattern / Stamp), BakeProjectStack (Bake), or standard workspace tree */}
      {Dock.UsesLayerStack ? (
        <LayerStack
          WorkspaceKey={WorkspaceKey}
          PieceName={ActivePieceName}
          Layers={StackLayers}
          SelectedKey={SelectedLayerKey}
          SelectedTarget={SelectedLayerTarget}
          SelectedChannelKey={SelectedChannelKey}
          PickLayer={PickStackLayer}
          PickLayerChannel={PickLayerChannel}
          ChangeLayers={ChangeStackLayers}
          RecordHistory={RecordStackHistory}
          MaterialSlots={MaterialSlots}
          ActiveMaterialSlotKey={ActiveMaterialSlotKey}
          PickMaterialSlot={PickMaterialSlot}
          AddMaterialSlot={AddMaterialSlot}
          MaterialGenerators={MaterialGenerators}
          MaterialVariables={MaterialVariables}
          StartBlankStack={StartBlankStack}
          PaintSetResolution={PaintSetResolution}
          OpenContentBrowser={OpenContentBrowser}
          SlotMaterialsMap={SlotMaterialsMap}
          CopyActivePbrStack={CopyActivePbrStack}
          PastePbrStack={PastePbrStack}
          AddPbrStack={AddPbrStack}
          PbrStackClipboard={PbrStackClipboard}
        />
      ) : Dock.UsesBakeStack ? (
        <BakeProjectStack
          PieceName={ActivePieceName}
          SelectedOutputId={SelectedBakeOutputId}
          SelectOutput={SelectBakeOutput}
          EnabledOutputs={BakeEnabledOutputs}
          ToggleOutputEnabled={ToggleBakeOutput}
          AssignQuickOutputSet={AssignQuickBakeOutputs}
          BakeMode={BakeMode}
          AssignBakeMode={AssignBakeMode}
          LowSubTargets={LowSubTargets}
          ToggleLowSubTarget={ToggleLowSubTarget}
          OpenWorkspace={OpenWorkspace}
        />
      ) : (
        <>
          <div className="ol-tallies">
            {Tallies.map((Tally) =>
            {
              const ActiveTally = Tally.FilterKey && SceneFilter === Tally.FilterKey;
              return (
                <button
                  key={Tally.Label}
                  type="button"
                  className={"ol-tally" + (Tally.Lit ? " lit" : "") + (ActiveTally ? " filtered" : "")}
                  onClick={() =>
                  {
                    if (!Tally.FilterKey) return;
                    AssignSceneFilter((Cur) => (Cur === Tally.FilterKey ? "All" : Tally.FilterKey));
                  }}
                >
                  <span className="ol-tally-disc">{Tally.Lit ? <Check size={13} /> : <Minus size={13} />}</span>
                  <small>{Tally.Label}</small>
                  <strong>{Tally.Count(Rows, Hidden)}</strong>
                </button>
              );
            })}
          </div>

          <label className="ol-search">
            <Search size={14} />
            <input value={Query} onChange={(Event) => AssignQuery(Event.target.value)} placeholder={"Search " + Dock.Title.toLowerCase()} aria-label={"Search " + Dock.Title} />
            {Query && <button type="button" onClick={() => AssignQuery("")} aria-label="Clear search">×</button>}
          </label>

          <div className="ol-rows" role="tree" aria-label={Dock.Title} ref={List} onKeyDown={Steer}>
            {Shown.map((Each) =>
            {
              if (Each.Folder)
              {
                const Closed = !!Folded[Each.Id] && !Needle;
                return (
                  <div key={Each.Id} data-row={Each.Id} role="treeitem" aria-expanded={!Closed} aria-selected={Selected === Each.Id} tabIndex={0}
                    className={"ol-row folder" + (Selected === Each.Id ? " selected" : "")} onClick={() => Select(Each.Id)} onDoubleClick={() => AssignFolded((Previous) => ({ ...Previous, [Each.Id]: !Previous[Each.Id] }))}>
                    <button type="button" className={"ol-fold" + (Closed ? " closed" : "")} aria-label={(Closed ? "Unfold " : "Fold ") + Each.Name}
                      onClick={(Event) => { Event.stopPropagation(); AssignFolded((Previous) => ({ ...Previous, [Each.Id]: !Previous[Each.Id] })); }}>
                      <ChevronDown size={12} />
                    </button>
                    <span className="ol-folder-mark" />
                    <span className="ol-identity"><span className="ol-name">{Each.Name}</span><small>{Each.Meta}</small></span>
                    <em className="ol-count">{Members(Each)}</em>
                  </div>
                );
              }
              const Off = !!Hidden[Each.Id];
              const Reorder = Dock.Reorder && !Needle;
              const PieceRowName = Each.Id.startsWith("piece:") ? Each.Id.slice("piece:".length) : null;
              const AssignedObjMat = PieceRowName ? ObjectMaterialsMap?.[PieceRowName] : null;
              return (
                <div key={Each.Id} data-row={Each.Id} data-assigned-material={AssignedObjMat?.id || ""} role="treeitem" aria-selected={Selected === Each.Id} tabIndex={0}
                  className={
                    "ol-row" +
                    (Selected === Each.Id ? " selected" : "") +
                    (Off ? " off" : "") +
                    ((Over === Each.Id && Dragging && Dragging !== Each.Id) || MatDropOverRow === Each.Id ? " drop" : "") +
                    (Dragging === Each.Id ? " dragging" : "")
                  }
                  style={{ "--depth": Each.Depth }}
                  onClick={() => Select(Each.Id)}
                  draggable={Reorder}
                  onDragStart={Reorder ? (Event) => { AssignDragging(Each.Id); Event.dataTransfer.effectAllowed = "move"; Event.dataTransfer.setData("text/plain", Each.Id); } : undefined}
                  onDragOver={(Event) =>
                  {
                    if (PieceRowName && AssignMaterialToObject && (Event.dataTransfer?.types?.includes("application/x-frontier-material") || Event.dataTransfer?.types?.includes("text/frontier-material")))
                    {
                      Event.preventDefault();
                      Event.dataTransfer.dropEffect = "copy";
                      if (MatDropOverRow !== Each.Id) AssignMatDropOverRow(Each.Id);
                      return;
                    }
                    if (Reorder) { Event.preventDefault(); if (Over !== Each.Id) AssignOver(Each.Id); }
                  }}
                  onDragLeave={() => { if (MatDropOverRow === Each.Id) AssignMatDropOverRow(null); }}
                  onDrop={(Event) =>
                  {
                    if (PieceRowName && AssignMaterialToObject)
                    {
                      const RawMat = Event.dataTransfer?.getData("application/x-frontier-material") || Event.dataTransfer?.getData("text/frontier-material");
                      if (RawMat)
                      {
                        Event.preventDefault();
                        AssignMatDropOverRow(null);
                        try
                        {
                          const Parsed = JSON.parse(RawMat);
                          AssignMaterialToObject(PieceRowName, Parsed, Event.shiftKey ? "add-stack" : "assign");
                        }
                        catch {}
                        return;
                      }
                    }
                    if (Reorder)
                    {
                      Event.preventDefault();
                      if (Dragging && Dragging !== Each.Id) Move(Dragging, Each.Id);
                      AssignDragging(null);
                      AssignOver(null);
                    }
                  }}
                  onDragEnd={Reorder ? () => { AssignDragging(null); AssignOver(null); AssignMatDropOverRow(null); } : undefined}
                >
                  {Reorder ? <GripVertical size={12} className="ol-grip" /> : <span className="ol-fold placeholder" />}
                  {Each.Type === "WorkspaceCollection" ? (
                    <span className="ol-wcol-badge" style={{ "--col-tint": Each.Tint || "#3b82f6" }}>
                      <Layers size={13} />
                    </span>
                  ) : (
                    <Thumb Look={Each} Read={(Key, Start) => ReadRow(Each.Id, Key, Start)} Start={Each.Start} Size={Each.Swatch || Each.Sphere ? 26 : 28} />
                  )}
                  <span className="ol-identity">
                    <span className="ol-name">{Each.Name}</span>
                    <small>{AssignedObjMat ? `${Each.Meta} · ${AssignedObjMat.name}` : Each.Meta}</small>
                  </span>
                  {AssignedObjMat && (
                    <span className="ol-obj-mat-thumb" title={`Assigned Material: ${AssignedObjMat.name}`} style={{ display: "inline-flex", marginRight: 4 }}>
                      <CompiledMaterialThumb Params={AssignedObjMat} Size={18} Alt={AssignedObjMat.name} />
                    </span>
                  )}
                  <button type="button" className="ol-eye" aria-label={(Off ? "Show " : "Hide ") + Each.Name} aria-pressed={!Off}
                    onClick={(Event) => { Event.stopPropagation(); ToggleHidden(Each.Id); }}>
                    {Off ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                </div>
              );
            })}
            {!Shown.length && <p className="ol-empty">Nothing matches the current filter.</p>}
          </div>
        </>
      )}

      {/* Scene Outliner jump bar for non-Scene workspaces */}
      {!InScene && JumpSceneOutliner && (
        <div className="ol-jump-bar">
          <button type="button" onClick={JumpSceneOutliner}>
            <span>Scene Outliner</span>
            <ArrowRight size={12} />
          </button>
        </div>
      )}

      <footer className="ol-footer">
        {Dock.Footer.map(([Label, Text]) => <span key={Label}><small>{Label}</small><b>{Text}</b></span>)}
      </footer>
    </div>
  );
}
