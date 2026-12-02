//============================================================================================================================================
//                                                                PREVIEW.JSX
//============================================================================================================================================
// 🧩 Standalone preview of the editor around the tool deck:
//   • Left dock: per-workspace Outliner (Scene hierarchy + Workspace Layers in Scene; scoped Workspace Layer loader + multi-layer Filter +
//     Texture Studio LayerStack or domain list in every other workspace).
//   • Centre: level switcher, Construct bar, active piece heading, ToolDeck (17 workspaces including Pattern & Stamp), and viewport
//     (with live Pattern / Stamp canvas sheet and right-click split-view tool settings panel).
//   • Right dock: FolderInspector for folders & workspace layers, LayerInspector for Paint / Pattern / Stamp layers & masks, and
//     sectioned Inspector for Scene pieces, OpenPBR materials, UV islands, Bake maps, Plants, Physics bodies, etc.

import React, { useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Pencil, FlaskConical, Play, Box, ChevronDown, Columns2, ChartColumn, LayoutGrid,
  Command as Cue, PanelsLeftRight, Check, Plus, MousePointerClick, Focus, Layers,
} from "lucide-react";
import { ToolDeck } from "./ToolDeck.jsx";
import { Workspaces } from "./Decks.js";
import { DockOf, Levels } from "./WorkspaceDocks.js";
import { Summary } from "./Levels.js";
import { Outliner } from "./Outliner.jsx";
import { Inspector } from "./Inspector.jsx";
import { ToolOptions } from "./ToolOptions.jsx";
import {
  SeedCollectionsForLevel, ActiveCollectionsForWorkspace, LoadedPiecesForCollections, WorkspaceMeta,
} from "./WorkspaceCollections.js";
import {
  SeedPaintStack, SeedPatternStack, SeedStampStack, PatternMotifSvg, StampGraphicSvg,
} from "./PatternStampPreview.jsx";
import { CreateNewLayer } from "./LayerStack.jsx";
import "./TyrePlugin.js";
import "./Preview.css";

const Widths = [
  { Key: "editor", Label: "Editor · side docks", Note: "Outliner 330 · Inspector 390" },
  { Key: "full", Label: "Full width", Note: "Viewport only" },
  { Key: "compact", Label: "Compact", Note: "Narrow dock, 620 px" },
];

function LevelSwitcher({ Current, Choose, Close })
{
  const Inside = useRef(null);
  React.useEffect(() =>
  {
    const Press = (Event) => { if (!Inside.current?.contains(Event.target) && !Event.target.closest?.(".pv-level")) Close(); };
    const Key = (Event) => { if (Event.key === "Escape") Close(); };
    addEventListener("pointerdown", Press, true);
    addEventListener("keydown", Key);
    return () => { removeEventListener("pointerdown", Press, true); removeEventListener("keydown", Key); };
  }, []);
  return (
    <div className="pv-levels" ref={Inside} role="listbox" aria-label="Levels">
      <h4>Levels</h4>
      {Levels.map((Level) => (
        <button key={Level.Key} type="button" role="option" aria-selected={Level.Key === Current} className={"pv-level-row" + (Level.Key === Current ? " current" : "")} onClick={() => { Choose(Level.Key); Close(); }}>
          <Box size={14} strokeWidth={1.6} />
          <span><strong>{Level.Name}</strong><small>{Summary(Level)}</small></span>
          {Level.Key === Current && <Check size={13} />}
        </button>
      ))}
      <button type="button" className="pv-level-row pv-level-new" disabled><Plus size={14} /><span><strong>New level</strong><small>Not part of this prototype</small></span></button>
    </div>
  );
}

function Viewport({
  Echo, Workspace, Debug, Piece, Picked, Open,
  WorkspaceLayerBundle, LoadedCount = 0, Isolated = false,
  StackLayers = [], SelectedLayer = null,
})
{
  const DownAt = useRef(null);
  const Symbol = Echo?.Symbol || Workspace.Symbol;
  const PrimaryLayer = WorkspaceLayerBundle?.Primary;
  const ShowPatternSheet = Workspace.Key === "Pattern" && SelectedLayer && SelectedLayer.Kind !== "Folder";
  const ShowStampSheet = Workspace.Key === "Stamp" && StackLayers.length > 0;

  return (
    <div
      className="pv-viewport"
      onPointerDown={(Event) => { if (Event.button === 2) DownAt.current = { X: Event.clientX, Y: Event.clientY }; }}
      onContextMenu={(Event) =>
      {
        Event.preventDefault();
        if (DownAt.current && Math.hypot(Event.clientX - DownAt.current.X, Event.clientY - DownAt.current.Y) > 5) return;
        Open({ X: Event.clientX, Y: Event.clientY });
      }}
    >
      <div className="pv-floor" />

      {ShowPatternSheet || ShowStampSheet ? (
        <div className="pv-sheet">
          <div className="pv-sheet-frame">
            {ShowPatternSheet ? (
              <PatternMotifSvg Motif={SelectedLayer} Repeat={Debug === "Design" ? 1 : 3} Size={210} />
            ) : (
              <StampGraphicSvg Layers={StackLayers} Backdrop="#1a2744" Size={210} />
            )}
          </div>
          <strong>{Echo ? Echo.Label : Workspace.Label}</strong>
          <span>{Piece ? `${Piece.Name} · ${SelectedLayer?.Name || "Stack"}` : Workspace.Note}</span>
        </div>
      ) : (
        <div className="pv-echo" key={(Echo?.Workspace || Workspace.Key) + (Echo?.Tool || "") + (Echo?.Count || 0)}>
          <Symbol size={46} strokeWidth={1.1} />
          <strong>{Echo ? Echo.Label : Workspace.Label}</strong>
          <span>{Echo ? `${Echo.Mode === "Command" ? "Ran" : Echo.Mode === "Toggle" ? "Switched" : "Active tool"} · ${Workspace.Label}` : Workspace.Note}</span>
        </div>
      )}

      <div className="pv-corner">
        Perspective · {Piece ? Piece.Name : "Nothing selected"}
        {Workspace.Key !== "Scene" && PrimaryLayer ? ` · ${PrimaryLayer.Name}` : ""}
        {Picked && Workspace.Key !== "Scene" ? ` · ${Picked.Name}` : ""}
      </div>

      {Workspace.Key !== "Scene" && PrimaryLayer && (
        <div className={"pv-layer-pill" + (Isolated ? " isolated" : "")}>
          {Isolated ? <Focus size={11} /> : <Layers size={11} />}
          <span>
            {WorkspaceLayerBundle.Mode === "multi"
              ? `${WorkspaceLayerBundle.Shown.length} ${WorkspaceMeta(Workspace.Key).Short} layers`
              : PrimaryLayer.Name}
            {" · "}{LoadedCount} piece{LoadedCount === 1 ? "" : "s"}
            {Isolated ? " · Isolated" : ""}
          </span>
        </div>
      )}

      {Debug && <div className="pv-debug"><i />Debug · {Debug}</div>}
      <div className="pv-right-hint"><MousePointerClick size={12} />Right-click viewport or tool for split-view settings</div>
    </div>
  );
}

function SeedStackForWorkspace(WorkspaceKey, Piece)
{
  if (WorkspaceKey === "Pattern") return SeedPatternStack(Piece);
  if (WorkspaceKey === "Stamp") return SeedStampStack(Piece);
  return SeedPaintStack(Piece);
}

function Preview()
{
  const Deck = useRef(null);
  const [Width, AssignWidth] = useState("editor");
  const [Current, AssignCurrent] = useState("Scene");
  const [Debug, AssignDebug] = useState(null);
  const [Echo, AssignEcho] = useState(null);
  const [Lasts, AssignLasts] = useState({});
  const [LevelKey, AssignLevelKey] = useState("original");
  const [ScenePicks, AssignScenePicks] = useState({ original: "piece:Rally hatchback" });
  const [Picks, AssignPicks] = useState({});
  const [Numbers, AssignNumbers] = useState({});
  const [ToolNumbers, AssignToolNumbers] = useState({});
  const [Hidden, AssignHidden] = useState({});
  const [Orders, AssignOrders] = useState({});
  const [Switching, AssignSwitching] = useState(false);
  const [Panel, AssignPanel] = useState(null);

  // Scene-assigned Workspace Layers (collections), per-workspace filters, isolation & target pieces
  const [CollectionsByLevel, AssignCollectionsByLevel] = useState({});
  const [LayerFilters, AssignLayerFilters] = useState({});
  const [TargetPieces, AssignTargetPieces] = useState({});
  const [IsolatedMap, AssignIsolatedMap] = useState({});
  const [InspectingColKey, AssignInspectingColKey] = useState(null);

  // TextureStudio LayerStacks & History per (Level | Workspace | Piece)
  const [StacksMap, AssignStacksMap] = useState({});
  const [StackSelections, AssignStackSelections] = useState({});
  const [StackHistoryMap, AssignStackHistoryMap] = useState({});

  const Workspace = Workspaces.find((Each) => Each.Key === Current) || Workspaces[0];
  const Level = Levels.find((Each) => Each.Key === LevelKey) || Levels[0];

  const Collections = useMemo(
    () => CollectionsByLevel[LevelKey] || SeedCollectionsForLevel(Level),
    [CollectionsByLevel, LevelKey, Level],
  );

  const WriteCollections = (Updater) =>
  {
    AssignCollectionsByLevel((Prev) =>
    {
      const Base = Prev[LevelKey] || SeedCollectionsForLevel(Level);
      return { ...Prev, [LevelKey]: Updater(Base) };
    });
  };

  const UpdateCollection = (ColKey, Patch) =>
  {
    WriteCollections((List) => List.map((Each) => (Each.Key === ColKey ? { ...Each, ...Patch } : Each)));
  };

  const TogglePieceInCollection = (ColKey, PieceName) =>
  {
    WriteCollections((List) =>
      List.map((Each) =>
      {
        if (Each.Key !== ColKey) return Each;
        const Exists = Each.Members.includes(PieceName);
        return {
          ...Each,
          Members: Exists ? Each.Members.filter((Name) => Name !== PieceName) : [...Each.Members, PieceName],
        };
      }),
    );
  };

  const CreateWorkspaceLayer = (TargetWsKey, CustomName = null, InitialMembers = null) =>
  {
    const Meta = WorkspaceMeta(TargetWsKey);
    const ExistingCount = Collections.filter((C) => C.TargetWorkspace === TargetWsKey).length;
    const FreshKey = `wlayer:${LevelKey}:${TargetWsKey.toLowerCase()}-${Date.now().toString(36).slice(-4)}`;
    const DefaultMembers = InitialMembers || (Level.Pieces[0] ? [Level.Pieces[0].Name] : []);
    const Fresh = {
      Key: FreshKey,
      Name: CustomName ? `${Meta.Short} · ${CustomName}` : `${Meta.Short} · Layer ${ExistingCount + 1}`,
      TargetWorkspace: TargetWsKey,
      Members: DefaultMembers,
      Tint: Meta.Tint,
      Notes: "",
      Visible: true,
      Locked: false,
    };
    WriteCollections((List) => [...List, Fresh]);
    if (Workspace.Key === "Scene")
    {
      AssignScenePicks((Prev) => ({ ...Prev, [LevelKey]: FreshKey }));
    }
    else if (Workspace.Key === TargetWsKey)
    {
      AssignLayerFilters((Prev) => ({ ...Prev, [`${LevelKey}|${TargetWsKey}`]: { Mode: "single", ActiveKey: FreshKey } }));
    }
    return FreshKey;
  };

  const OpenWorkspaceWithCollection = (TargetWsKey, ColKey, PreferredPiece = null) =>
  {
    AssignLayerFilters((Prev) => ({ ...Prev, [`${LevelKey}|${TargetWsKey}`]: { Mode: "single", ActiveKey: ColKey } }));
    if (PreferredPiece) AssignTargetPieces((Prev) => ({ ...Prev, [`${LevelKey}|${TargetWsKey}`]: PreferredPiece }));
    AssignInspectingColKey(null);
    Deck.current?.OpenWorkspace(TargetWsKey);
  };

  // Resolve active Workspace Layer(s) & loaded Scene Pieces for the open workspace
  const FilterScopeKey = `${LevelKey}|${Workspace.Key}`;
  const WorkspaceLayerBundle = useMemo(
    () => ActiveCollectionsForWorkspace(Collections, Workspace.Key, LayerFilters[FilterScopeKey]),
    [Collections, Workspace.Key, LayerFilters, FilterScopeKey],
  );

  const SceneHiddenForPieces = useMemo(
    () => Object.fromEntries(Collections.map((Col) => [Col.Key, !!Hidden[`Scene|${LevelKey}/${Col.Key}`]])),
    [Collections, Hidden, LevelKey],
  );

  const LoadedPieces = useMemo(
    () => LoadedPiecesForCollections(Level, WorkspaceLayerBundle.Shown, SceneHiddenForPieces),
    [Level, WorkspaceLayerBundle.Shown, SceneHiddenForPieces],
  );

  const ScenePieceId = ScenePicks[LevelKey];
  const ScenePiece = ScenePieceId?.startsWith("piece:") ? Level.Pieces.find((Each) => "piece:" + Each.Name === ScenePieceId) : null;

  // In Scene, ActivePiece is the selected Scene piece; in every other workspace, it is scoped strictly to LoadedPieces!
  const ActivePiece = useMemo(() =>
  {
    if (Workspace.Key === "Scene") return ScenePiece;
    const SavedName = TargetPieces[FilterScopeKey];
    if (SavedName)
    {
      const Found = LoadedPieces.find((P) => P.Name === SavedName);
      if (Found) return Found;
    }
    if (ScenePiece && LoadedPieces.some((P) => P.Name === ScenePiece.Name)) return ScenePiece;
    return LoadedPieces[0] || null;
  }, [Workspace.Key, ScenePiece, TargetPieces, FilterScopeKey, LoadedPieces]);

  const Ctx = { Level, Selection: ActivePiece, Collections };
  const Dock = DockOf(Workspace);

  // Standard workspace rows (Scene, UV, Material, Bake, Physics, Foliage, etc.)
  const Rows = useMemo(() =>
  {
    const Fresh = Dock.Rows(Ctx);
    const Order = Orders[Workspace.Key];
    if (!Order) return Fresh;
    const Placed = Order.map((Saved) => { const Each = Fresh.find((Row) => Row.Id === Saved.Id); return Each && { ...Each, Depth: Saved.Depth }; }).filter(Boolean);
    return [...Placed, ...Fresh.filter((Row) => !Order.some((Saved) => Saved.Id === Row.Id))];
  }, [Dock, LevelKey, Orders, Workspace.Key, ActivePiece?.Name, Collections]);

  const Scope = (RowId) => (Workspace.Key === "Scene" ? LevelKey + "/" : (ActivePiece?.Name || "") + "/") + RowId;
  const SelectedId = Workspace.Key === "Scene" ? ScenePieceId ?? null : Picks[Workspace.Key] ?? Rows.find((Each) => !Each.Folder)?.Id;
  const Selected = Rows.find((Each) => Each.Id === SelectedId) || Rows.find((Each) => !Each.Folder) || null;

  const Select = (RowId) =>
  {
    AssignInspectingColKey(null);
    if (Workspace.Key === "Scene") AssignScenePicks((Previous) => ({ ...Previous, [LevelKey]: RowId }));
    else AssignPicks((Previous) => ({ ...Previous, [Workspace.Key]: RowId }));
  };

  const ReadRow = (RowId, Key, Start) =>
  {
    const Saved = Numbers[`${Workspace.Key}|${Scope(RowId)}|${Key}`];
    if (Saved !== undefined) return Saved;
    const Each = Rows.find((Row) => Row.Id === RowId);
    return Each?.Start?.[Key] ?? Start;
  };
  const WriteRow = (RowId, Key, Next) => AssignNumbers((Previous) => ({ ...Previous, [`${Workspace.Key}|${Scope(RowId)}|${Key}`]: Next }));
  const ResetRow = (RowId) => AssignNumbers((Previous) => Object.fromEntries(Object.entries(Previous).filter(([Key]) => !Key.startsWith(`${Workspace.Key}|${Scope(RowId)}|`))));
  const HiddenHere = useMemo(() => Object.fromEntries(Rows.map((Each) => [Each.Id, !!Hidden[`${Workspace.Key}|${Scope(Each.Id)}`]])), [Rows, Hidden, Workspace.Key, LevelKey, ActivePiece?.Name]);
  const ToggleHidden = (RowId) => AssignHidden((Previous) => ({ ...Previous, [`${Workspace.Key}|${Scope(RowId)}`]: !Previous[`${Workspace.Key}|${Scope(RowId)}`] }));

  const Move = (Dragged, Target) =>
  {
    const List = Rows.map((Each) => ({ Id: Each.Id, Depth: Each.Depth }));
    const From = List.findIndex((Each) => Each.Id === Dragged);
    const [Taken] = List.splice(From, 1);
    const To = List.findIndex((Each) => Each.Id === Target);
    List.splice(To, 0, { ...Taken, Depth: List[To].Depth });
    AssignOrders((Previous) => ({ ...Previous, [Workspace.Key]: List }));
  };

  // LayerStack state for Paint / Pattern / Stamp
  const StackScope = `${LevelKey}|${Workspace.Key}|${ActivePiece?.Name || "surface"}`;
  const StackLayers = useMemo(
    () => (Dock.UsesLayerStack ? (StacksMap[StackScope] || SeedStackForWorkspace(Workspace.Key, ActivePiece)) : []),
    [Dock.UsesLayerStack, StacksMap, StackScope, Workspace.Key, ActivePiece],
  );
  const StackSelection = StackSelections[StackScope] || {
    Key: StackLayers.find((L) => L.Kind !== "Folder")?.Key || StackLayers[0]?.Key || null,
    Target: "layer",
  };
  const SelectedStackLayer = StackLayers.find((L) => L.Key === StackSelection.Key) || StackLayers[0] || null;
  const StackHistory = StackHistoryMap[StackScope] || [{ Id: "init", Label: `Loaded ${ActivePiece?.Name || Workspace.Label} stack`, When: "Initial", Snapshot: StackLayers }];

  const RecordStackHistory = (Label, NextSnapshot = null) =>
  {
    const Time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    AssignStackHistoryMap((Prev) =>
    {
      const Cur = Prev[StackScope] || [];
      return {
        ...Prev,
        [StackScope]: [{ Id: Date.now() + "-" + Math.random(), Label, When: Time, Snapshot: NextSnapshot }, ...Cur].slice(0, 24),
      };
    });
  };

  const ChangeStackLayers = (NextLayers) =>
  {
    AssignStacksMap((Prev) => ({ ...Prev, [StackScope]: NextLayers }));
  };

  const PickStackLayer = (Key, Target = "layer") =>
  {
    AssignInspectingColKey(null);
    AssignStackSelections((Prev) => ({ ...Prev, [StackScope]: { Key, Target } }));
  };

  const UpdateStackLayer = (LayerKey, Patch) =>
  {
    const Next = StackLayers.map((Each) => (Each.Key === LayerKey ? { ...Each, ...Patch } : Each));
    ChangeStackLayers(Next);
    const ChangedField = Object.keys(Patch)[0];
    if (ChangedField) RecordStackHistory(`Edited ${ChangedField}`, Next);
  };

  const AddTemplateLayer = (Preset) =>
  {
    const Base = CreateNewLayer(Workspace.Key, Preset.Kind || "Motif", StackLayers.length + 1);
    const Merged = { ...Base, ...Preset, Key: Base.Key, Name: Preset.Name };
    const Next = [Merged, ...StackLayers];
    ChangeStackLayers(Next);
    PickStackLayer(Merged.Key, "layer");
    RecordStackHistory(`Added preset ${Preset.Name}`, Next);
  };

  const ResetStack = () =>
  {
    const Seeded = SeedStackForWorkspace(Workspace.Key, ActivePiece);
    ChangeStackLayers(Seeded);
    PickStackLayer(Seeded.find((L) => L.Kind !== "Folder")?.Key || Seeded[0]?.Key, "layer");
    RecordStackHistory("Reset layer stack", Seeded);
  };

  const JumpStackHistory = (Entry) =>
  {
    if (Entry?.Snapshot) ChangeStackLayers(Entry.Snapshot);
  };

  // Split-view right-click tool panel settings
  const [ActiveTool, AssignActiveTool] = useState(null);
  const ToolScope = ActiveTool ? `${Workspace.Key}/${ActiveTool.Group}/${ActiveTool.Tool}` : "";
  const ReadTool = (Key, Start) => ToolNumbers[`${ToolScope}/${Key}`] ?? Start;
  const WriteTool = (Key, Next) => AssignToolNumbers((Previous) => ({ ...Previous, [`${ToolScope}/${Key}`]: Next }));
  const ResetTool = () => AssignToolNumbers((Previous) => Object.fromEntries(Object.entries(Previous).filter(([Key]) => !Key.startsWith(ToolScope + "/"))));
  const ResetToolKeys = (Keys) =>
  {
    const Set = new Set(Keys.map((K) => `${ToolScope}/${K}`));
    AssignToolNumbers((Previous) => Object.fromEntries(Object.entries(Previous).filter(([Key]) => !Set.has(Key))));
  };

  const Report = (Event) =>
  {
    if (Event.Topic === "Workspace")
    {
      AssignCurrent(Event.Workspace);
      AssignDebug(Event.Debug);
      AssignActiveTool(Event.Active);
      AssignEcho(null);
      AssignPanel(null);
      AssignInspectingColKey(null);
      return;
    }
    if (Event.Topic === "Debug") { AssignDebug(Event.Debug); return; }
    if (Event.Topic === "InspectTool")
    {
      AssignActiveTool({ Group: Event.Group, Tool: Event.Tool });
      AssignPanel(Event.Spot);
      return;
    }
    const Owner = Workspaces.find((Each) => Each.Key === Event.Workspace);
    const Tool = Owner?.Groups.find((Each) => Each.Key === Event.Group)?.Tools.find((Each) => Each.Key === Event.Tool);
    if (Event.Mode === "Tool") AssignActiveTool({ Group: Event.Group, Tool: Event.Tool });
    if (Event.Mode === "Command")
    {
      AssignLasts((Previous) => ({ ...Previous, [Event.Workspace]: { Group: Event.Group, Tool: Event.Tool, Label: Event.Label, Shortcut: Tool?.Shortcut } }));
      // Hook Layer commands in Paint directly to the live LayerStack!
      if (Event.Workspace === "Paint" && Event.Group === "layers")
      {
        const Kind = Event.Tool === "fill-layer" ? "Fill" : Event.Tool === "group" ? "Folder" : "Paint";
        if (Event.Tool !== "merge-down")
        {
          const Fresh = CreateNewLayer("Paint", Kind, StackLayers.length + 1);
          const Next = [Fresh, ...StackLayers];
          ChangeStackLayers(Next);
          PickStackLayer(Fresh.Key, "layer");
          RecordStackHistory(`Added ${Fresh.Name}`, Next);
        }
      }
    }
    AssignEcho((Previous) => ({ ...Event, Symbol: Tool?.Symbol, Count: (Previous?.Count || 0) + 1 }));
  };

  const OpenPanel = (Spot) => { AssignActiveTool(Deck.current?.Active() ?? ActiveTool); AssignPanel(Spot); };
  const Docked = Width === "editor";
  const InspectingCollection = InspectingColKey ? Collections.find((C) => C.Key === InspectingColKey) || null : null;

  return (
    <div className={"pv-page pv-" + Width}>
      <div className="pv-editor">
        {Docked && (
          <aside className="pv-dock pv-left">
            <div className="pv-tab">Outliner</div>
            <Outliner
              key={Workspace.Key + LevelKey}
              WorkspaceKey={Workspace.Key}
              Dock={Dock}
              Ctx={Ctx}
              Rows={Rows}
              Selected={Selected?.Id || SelectedId}
              Select={Select}
              ReadRow={ReadRow}
              Hidden={HiddenHere}
              ToggleHidden={ToggleHidden}
              Move={Move}
              WorkspaceLayerBundle={WorkspaceLayerBundle}
              LoadedPieces={LoadedPieces}
              ActivePieceName={ActivePiece?.Name || null}
              PickTargetPiece={(Name) => { AssignInspectingColKey(null); AssignTargetPieces((Prev) => ({ ...Prev, [FilterScopeKey]: Name })); }}
              SelectActiveLayer={(ColKey) => { AssignInspectingColKey(null); AssignLayerFilters((Prev) => ({ ...Prev, [FilterScopeKey]: { Mode: "single", ActiveKey: ColKey } })); }}
              ToggleFilteredLayer={(ColKey) =>
              {
                AssignLayerFilters((Prev) =>
                {
                  const CurrentIds = WorkspaceLayerBundle.Shown.map((C) => C.Key);
                  const Has = CurrentIds.includes(ColKey);
                  const NextIds = Has ? CurrentIds.filter((K) => K !== ColKey) : [...CurrentIds, ColKey];
                  return {
                    ...Prev,
                    [FilterScopeKey]: { Mode: "multi", ActiveKey: NextIds[0] || ColKey, EnabledKeys: NextIds },
                  };
                });
              }}
              AssignLayerFilterMode={(Mode, Keys = []) =>
              {
                AssignLayerFilters((Prev) => ({
                  ...Prev,
                  [FilterScopeKey]: { Mode, ActiveKey: Keys[0] || WorkspaceLayerBundle.Primary?.Key, EnabledKeys: Keys },
                }));
              }}
              CreateWorkspaceLayer={CreateWorkspaceLayer}
              TogglePieceInCollection={TogglePieceInCollection}
              Isolated={!!IsolatedMap[FilterScopeKey]}
              ToggleIsolated={() => AssignIsolatedMap((Prev) => ({ ...Prev, [FilterScopeKey]: !Prev[FilterScopeKey] }))}
              InspectWorkspaceLayer={(ColKey) => AssignInspectingColKey((Cur) => (Cur === ColKey ? null : ColKey))}
              InspectingWorkspaceLayerKey={InspectingColKey}
              JumpSceneOutliner={() => Deck.current?.OpenWorkspace("Scene")}
              StackLayers={StackLayers}
              SelectedLayerKey={SelectedStackLayer?.Key || null}
              SelectedLayerTarget={StackSelection.Target}
              PickStackLayer={PickStackLayer}
              ChangeStackLayers={ChangeStackLayers}
              RecordStackHistory={(Label) => RecordStackHistory(Label, StackLayers)}
            />
          </aside>
        )}

        <section className="pv-dock pv-centre">
          <div className="pv-tab">Viewport</div>
          <header className="pv-scene">
            <button type="button" className={"pv-level" + (Switching ? " open" : "")} aria-haspopup="listbox" aria-expanded={Switching} onClick={() => AssignSwitching(!Switching)} title="Switch level">
              <span className="pv-scene-symbol"><Box size={16} strokeWidth={1.6} /></span>
              <span className="pv-level-text"><strong>{Level.Name}</strong><small>{Summary(Level)}</small></span>
              <ChevronDown size={13} className="pv-dim" />
            </button>
            {Switching && <LevelSwitcher Current={LevelKey} Choose={AssignLevelKey} Close={() => AssignSwitching(false)} />}
            <div className="pv-modes">
              <button type="button" className="on"><Pencil size={12} />Edit</button>
              <button type="button"><FlaskConical size={12} />Sim</button>
              <button type="button" className="pv-play"><Play size={12} />Play</button>
            </div>
          </header>
          <div className="pv-construct">
            <button type="button" className="pv-construct-button"><span className="pv-blob" />Construct<small>Ctrl+A</small></button>
            <button type="button" className="pv-square" aria-label="Fit"><LayoutGrid size={13} /></button>
            <button type="button" className="pv-perspective"><Cue size={12} />Perspective<ChevronDown size={13} /></button>
            <span className="pv-spacer" />
            <button type="button" className="pv-round" aria-label="Split"><Columns2 size={13} /></button>
            <button type="button" className="pv-round" aria-label="Statistics"><ChartColumn size={13} /></button>
            <button type="button" className="pv-round" aria-label="Layout"><PanelsLeftRight size={13} /></button>
          </div>
          <div className={"pv-heading" + (ActivePiece ? "" : " empty")}>
            <small>
              {ActivePiece
                ? (Workspace.Key === "Scene" ? ActivePiece.Category.toUpperCase() : `${WorkspaceLayerBundle.Primary?.Name?.toUpperCase() || Workspace.Label.toUpperCase()} · ${ActivePiece.Category.toUpperCase()}`)
                : "NOTHING SELECTED"}
            </small>
            <strong>{ActivePiece ? ActivePiece.Name : Level.Name}</strong>
          </div>
          <ToolDeck ref={Deck} Report={Report} />
          <Viewport
            Echo={Echo && Echo.Workspace === Workspace.Key ? Echo : null}
            Workspace={Workspace}
            Debug={Debug}
            Piece={ActivePiece}
            Picked={Dock.UsesLayerStack ? SelectedStackLayer : (Selected && !Selected.Folder ? Selected : null)}
            Open={OpenPanel}
            WorkspaceLayerBundle={WorkspaceLayerBundle}
            LoadedCount={LoadedPieces.length}
            Isolated={!!IsolatedMap[FilterScopeKey]}
            StackLayers={StackLayers}
            SelectedLayer={SelectedStackLayer}
          />
        </section>

        {Docked && (
          <aside className="pv-dock pv-right">
            <div className="pv-tab">Inspector</div>
            <Inspector
              Workspace={Workspace}
              Dock={Dock}
              Level={Level}
              Rows={Rows}
              Chosen={Selected}
              Read={(Key, Start) => (Selected ? ReadRow(Selected.Id, Key, Start) : Start)}
              Write={(Key, Next) => Selected && WriteRow(Selected.Id, Key, Next)}
              Reset={() => Selected && ResetRow(Selected.Id)}
              Hidden={HiddenHere}
              ToggleHidden={ToggleHidden}
              SelectRow={Select}
              Collections={Collections}
              InspectingCollection={InspectingCollection}
              ClearInspectingCollection={() => AssignInspectingColKey(null)}
              UpdateCollection={UpdateCollection}
              CreateLinkedCollection={(WsKey, FolderName, MemberNames) => CreateWorkspaceLayer(WsKey, FolderName, MemberNames)}
              TogglePieceInCollection={TogglePieceInCollection}
              OpenWorkspaceWithCollection={OpenWorkspaceWithCollection}
              TargetPiece={ActivePiece}
              StackLayers={StackLayers}
              SelectedLayer={SelectedStackLayer}
              SelectedLayerTarget={StackSelection.Target}
              PickLayerTarget={(Target) => SelectedStackLayer && PickStackLayer(SelectedStackLayer.Key, Target)}
              UpdateStackLayer={UpdateStackLayer}
              AddTemplateLayer={AddTemplateLayer}
              ResetStack={ResetStack}
              StackHistory={StackHistory}
              JumpStackHistory={JumpStackHistory}
              SelectStackLayer={PickStackLayer}
              OpenWorkspace={(TargetWsKey) => Deck.current?.OpenWorkspace(TargetWsKey)}
              ReadTool={ReadTool}
              WriteTool={WriteTool}
            />
          </aside>
        )}
      </div>

      {Panel && (
        <ToolOptions
          key={ToolScope}
          Spot={Panel}
          Workspace={Workspace}
          Active={ActiveTool}
          Read={ReadTool}
          Write={WriteTool}
          Reset={ResetTool}
          ResetKeys={ResetToolKeys}
          Last={Lasts[Workspace.Key]}
          Run={(GroupKey, ToolKey) => Deck.current?.Run(GroupKey, ToolKey)}
          Close={() => AssignPanel(null)}
        />
      )}

      <footer className="pv-controls">
        <span className="pv-label"><i />Prototype · Tool deck · 17 workspaces · Scene-assigned workspace layers</span>
        <div className="pv-widths" role="group" aria-label="Dock width">
          {Widths.map((Entry) => (
            <button key={Entry.Key} type="button" className={Width === Entry.Key ? "on" : ""} aria-pressed={Width === Entry.Key} onClick={() => AssignWidth(Entry.Key)} title={Entry.Note}>{Entry.Label}</button>
          ))}
        </div>
        <span className="pv-tip">Right-click viewport or tool for split-view settings · switch workspace (`) · filter workspace layers in Outliner</span>
      </footer>
    </div>
  );
}

createRoot(document.getElementById("Preview")).render(<Preview />);
