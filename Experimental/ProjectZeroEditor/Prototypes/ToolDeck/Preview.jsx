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
  Command as Cue, PanelsLeftRight, Check, Plus, MousePointerClick, Focus, Layers, FolderOpen,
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
  SeedMaterialDocument, SeedMaterialStack, SeedPaintStack, SeedPatternStack, SeedStampStack,
} from "./PatternStampPreview.jsx";
import { CreateNewLayer, BakeOutputFlatList } from "./LayerStack.jsx";
import { ResolveMaterialStackSummary } from "./ProceduralSurfaceEngine.js";
import { Viewport3D } from "./Viewport3D.jsx";
import { DefaultPaintSettings } from "./PaintChannelDecalSettings.jsx";
import { MaterialRepository, MaterialById } from "./MaterialRepository.js";
import {
  NormalizeMaterialEntry, ConstructMaterialLayersFromParameters,
  CompilePbrLayerStackToParameters, CreatePbrLayerStackPackage,
  MergePbrLayerStackPackage, ConvertPbrLayerStackToPaintLayers,
} from "./MaterialProfileEngine.js";
import { ContentBrowserSheet } from "./ContentBrowserSheet.jsx";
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

const CameraPresetsOrder = [
  { Key: "persp", Label: "Perspective" },
  { Key: "front", Label: "Front" },
  { Key: "side", Label: "Right side" },
  { Key: "top", Label: "Top ortho" },
];

function SeedStackForWorkspace(WorkspaceKey, Piece, SlotKey = "paint")
{
  if (WorkspaceKey === "Material") return SeedMaterialStack(Piece, SlotKey);
  if (WorkspaceKey === "Pattern") return SeedPatternStack(Piece);
  if (WorkspaceKey === "Stamp") return SeedStampStack(Piece);
  return SeedPaintStack(Piece);
}

function DocksMaterialRows(Dock, WorkspaceKey, Ctx, Rows)
{
  if (WorkspaceKey === "Material") return Rows.filter((R) => !R.Folder);
  return [];
}

function SeedLowSubTargets(Piece)
{
  const Vehicle = (Piece?.Category || Piece?.Type || "Vehicle") === "Vehicle";
  if (Vehicle)
  {
    return [
      { Id: "sub-shell", Name: "Body shell UV0", Tris: "24 800", Checked: true },
      { Id: "sub-doors", Name: "Doors & bonnet", Tris: "11 400", Checked: true },
      { Id: "sub-aero", Name: "Aero & bumpers", Tris: "8 620", Checked: true },
      { Id: "sub-wheels", Name: "Wheel set", Tris: "9 200", Checked: false },
    ];
  }
  return [
    { Id: "sub-main", Name: `${Piece?.Name || "Primary"} UV0`, Tris: "14 200", Checked: true },
    { Id: "sub-trim", Name: "Hardware & brackets", Tris: "3 840", Checked: true },
  ];
}

function SeedMaterialParametersForSlot(SlotKey = "paint")
{
  const Lower = String(SlotKey || "paint").toLowerCase();
  if (Lower.includes("glass") || Lower.includes("lens")) return MaterialById["crystal-glass"] || MaterialRepository[0];
  if (Lower.includes("trim") || Lower.includes("plastic")) return MaterialById["piano-black"] || MaterialRepository[0];
  if (Lower.includes("alloy") || Lower.includes("metal") || Lower.includes("wheel")) return MaterialById["liquid-silver"] || MaterialRepository[0];
  if (Lower.includes("rubber") || Lower.includes("tyre")) return MaterialById["performance-rubber"] || MaterialRepository[0];
  if (Lower.includes("fabric") || Lower.includes("cloth") || Lower.includes("seat")) return MaterialById["woven-fabric"] || MaterialRepository[0];
  if (Lower.includes("ceramic") || Lower.includes("brake")) return MaterialById["carbon-ceramic"] || MaterialRepository[0];
  return MaterialById["racing-green"] || MaterialRepository[0];
}

function SeedDefaultMaterialForPiece(Piece, SlotKey = "paint")
{
  if (SlotKey && SlotKey !== "paint") return SeedMaterialParametersForSlot(SlotKey);
  const Name = String(Piece?.Name || "").toLowerCase();
  const Cat = String(Piece?.Category || "").toLowerCase();
  if (Name.includes("pickup") || Name.includes("truck") || Name.includes("van"))
  {
    return MaterialById["cobalt-metallic"] || MaterialById["liquid-silver"] || MaterialRepository[0];
  }
  if (Name.includes("concrete") || Name.includes("barrier") || Name.includes("wall"))
  {
    return MaterialById["architectural-concrete"] || MaterialById["cast-concrete"] || MaterialRepository[0];
  }
  if (Name.includes("gantry") || Name.includes("truss") || Name.includes("mast") || Name.includes("pole"))
  {
    return MaterialById["brushed-steel"] || MaterialById["liquid-silver"] || MaterialRepository[0];
  }
  if (Name.includes("tyre") || Name.includes("tire") || Name.includes("wheel"))
  {
    return MaterialById["performance-rubber"] || MaterialRepository[0];
  }
  if (Cat.includes("terrain") || Name.includes("terrain") || Name.includes("road") || Name.includes("asphalt"))
  {
    return MaterialById["coarse-asphalt"] || MaterialById["mineral-sand"] || MaterialRepository[0];
  }
  if (Cat.includes("foliage") || Name.includes("pine") || Name.includes("tree") || Name.includes("shrub"))
  {
    return MaterialById["forest-moss"] || MaterialById["raw-oak"] || MaterialRepository[0];
  }
  return SeedMaterialParametersForSlot(SlotKey);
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

  // TextureStudio LayerStacks & History per (Level | Workspace | Piece | Slot)
  const [StacksMap, AssignStacksMap] = useState({});
  const [StackSelections, AssignStackSelections] = useState({});
  const [StackHistoryMap, AssignStackHistoryMap] = useState({});
  const [MaterialSlotByPiece, AssignMaterialSlotByPiece] = useState({});
  const [CustomMaterialSlots, AssignCustomMaterialSlots] = useState({});
  const [MaterialGensMap, AssignMaterialGensMap] = useState({});
  const [MaterialVarsMap, AssignMaterialVarsMap] = useState({});
  const [MaterialParamsByScope, AssignMaterialParamsByScope] = useState({});
  const [ProjectBrowserEntries, AssignProjectBrowserEntries] = useState([]);
  const [BrowserOpen, AssignBrowserOpen] = useState(false);
  const [BrowserHeightMode, AssignBrowserHeightMode] = useState("split");
  const [BrowserRequestedCat, AssignBrowserRequestedCat] = useState(null);
  const [MaterialRequestedTab, AssignMaterialRequestedTab] = useState(null);
  const [FocusedChannelMap, AssignFocusedChannelMap] = useState({});
  const [PaintSettingsMap, AssignPaintSettingsMap] = useState({});
  const [PaintCustomChannelsMap, AssignPaintCustomChannelsMap] = useState({});
  const [PbrStackClipboard, AssignPbrStackClipboard] = useState(null);

  // Synchronized Bake left/right dock state
  const [BakeMode, AssignBakeMode] = useState("surface");
  const [SelectedBakeOutputId, AssignSelectedBakeOutputId] = useState("tangentNormal");
  const [BakeEnabledOutputs, AssignBakeEnabledOutputs] = useState(() =>
    Object.fromEntries(BakeOutputFlatList.map((O) => [O.Id, !["worldNormal", "bevelNormal", "subsurface", "position", "uvLayout", "wireframe", "volumeSdf"].includes(O.Id)])),
  );
  const [BakeSubTargetsMap, AssignBakeSubTargetsMap] = useState({});
  const [CamPresetIdx, AssignCamPresetIdx] = useState(0);
  const [CameraPresetCommand, AssignCameraPresetCommand] = useState(null);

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

  // Material slots & per-slot modular documents
  const MatPieceKey = `${LevelKey}|${ActivePiece?.Name || "surface"}`;
  const MaterialSlots = useMemo(() =>
  {
    const BaseRows = DocksMaterialRows(Dock, Workspace.Key, Ctx, Rows);
    const Extra = CustomMaterialSlots[MatPieceKey] || [];
    return [...BaseRows, ...Extra];
  }, [Dock, Workspace.Key, ActivePiece?.Name, LevelKey, Rows, CustomMaterialSlots, MatPieceKey]);

  const ActiveMaterialSlotKey = MaterialSlotByPiece[MatPieceKey] || MaterialSlots[0]?.Id || "paint";
  const ActiveMaterialSlot = MaterialSlots.find((S) => S.Id === ActiveMaterialSlotKey) || MaterialSlots[0] || { Id: "paint", Name: "Body finish" };

  // LayerStack state for Material / Paint / Pattern / Stamp
  const StackScope = Workspace.Key === "Material"
    ? `${LevelKey}|Material|${ActivePiece?.Name || "surface"}|${ActiveMaterialSlotKey}`
    : `${LevelKey}|${Workspace.Key}|${ActivePiece?.Name || "surface"}`;

  const DefaultMaterialDoc = useMemo(
    () => (Workspace.Key === "Material" ? SeedMaterialDocument(ActivePiece, ActiveMaterialSlotKey) : null),
    [Workspace.Key, ActivePiece, ActiveMaterialSlotKey],
  );

  const StackLayers = useMemo(
    () => (Dock.UsesLayerStack ? (StacksMap[StackScope] || (Workspace.Key === "Material" ? DefaultMaterialDoc.Layers : SeedStackForWorkspace(Workspace.Key, ActivePiece))) : []),
    [Dock.UsesLayerStack, StacksMap, StackScope, Workspace.Key, ActivePiece, DefaultMaterialDoc],
  );
  const MaterialGenerators = Workspace.Key === "Material" ? (MaterialGensMap[StackScope] || DefaultMaterialDoc?.Generators || []) : [];
  const MaterialVariables = Workspace.Key === "Material" ? (MaterialVarsMap[StackScope] || DefaultMaterialDoc?.Variables || []) : [];
  const ActiveMaterialScopeKey = `${LevelKey}|Material|${ActivePiece?.Name || "surface"}|${ActiveMaterialSlotKey}`;
  const ActiveMaterialParameters = useMemo(
    () => MaterialParamsByScope[ActiveMaterialScopeKey] || SeedDefaultMaterialForPiece(ActivePiece, ActiveMaterialSlotKey),
    [MaterialParamsByScope, ActiveMaterialScopeKey, ActivePiece, ActiveMaterialSlotKey],
  );
  const AllAvailableMaterials = useMemo(
    () => [
      ...ProjectBrowserEntries.filter((E) => E.Category === "Materials" && E.Material).map((E) => E.Material),
      ...MaterialRepository,
    ],
    [ProjectBrowserEntries],
  );

  // Per-Scene-Object compiled OpenPBR material map across ALL pieces in the active Level!
  const ObjectMaterialsMap = useMemo(() =>
  {
    const Out = {};
    for (const P of Level.Pieces || [])
    {
      const PieceSlotKey = MaterialSlotByPiece[`${LevelKey}|${P.Name}`] || "paint";
      const ScopeKey = `${LevelKey}|Material|${P.Name}|${PieceSlotKey}`;
      const BaseMat = MaterialParamsByScope[ScopeKey] || SeedDefaultMaterialForPiece(P, PieceSlotKey);
      const CustomLayers = StacksMap[ScopeKey];
      if (CustomLayers && CustomLayers.length > 0)
      {
        Out[P.Name] = CompilePbrLayerStackToParameters(
          BaseMat,
          CustomLayers,
          MaterialGensMap[ScopeKey] || [],
          MaterialVarsMap[ScopeKey] || [],
        );
      }
      else
      {
        Out[P.Name] = NormalizeMaterialEntry(BaseMat);
      }
    }
    return Out;
  }, [Level.Pieces, LevelKey, MaterialSlotByPiece, MaterialParamsByScope, StacksMap, MaterialGensMap, MaterialVarsMap]);

  // Per-Slot compiled OpenPBR material map for the active piece's Material slots!
  const SlotMaterialsMap = useMemo(() =>
  {
    const Out = {};
    const PieceName = ActivePiece?.Name || "surface";
    for (const Slot of MaterialSlots)
    {
      const ScopeKey = `${LevelKey}|Material|${PieceName}|${Slot.Id}`;
      const BaseMat = MaterialParamsByScope[ScopeKey] || SeedDefaultMaterialForPiece(ActivePiece, Slot.Id);
      const CustomLayers = StacksMap[ScopeKey];
      Out[Slot.Id] = CustomLayers && CustomLayers.length > 0
        ? CompilePbrLayerStackToParameters(BaseMat, CustomLayers, MaterialGensMap[ScopeKey] || [], MaterialVarsMap[ScopeKey] || [])
        : NormalizeMaterialEntry(BaseMat);
    }
    return Out;
  }, [MaterialSlots, ActivePiece, LevelKey, MaterialParamsByScope, StacksMap, MaterialGensMap, MaterialVarsMap]);

  const OpenContentBrowser = (CategoryName = null) =>
  {
    if (CategoryName) AssignBrowserRequestedCat(CategoryName);
    AssignBrowserOpen(true);
  };

  // Assign a compiled material (or +Add its full PBR LayerStack) directly to ANY Scene Object!
  const AssignMaterialToObject = (TargetPieceName, MatSpec, Mode = "assign", ExplicitSlotId = null) =>
  {
    const PieceName = TargetPieceName || ActivePiece?.Name || "surface";
    const PieceObj = Level.Pieces?.find((P) => P.Name === PieceName) || ActivePiece;
    const SlotId = ExplicitSlotId || MaterialSlotByPiece[`${LevelKey}|${PieceName}`] || "paint";
    const TargetScope = `${LevelKey}|Material|${PieceName}|${SlotId}`;

    if (Mode === "add-stack")
    {
      const Pkg = MatSpec?.Format === "openpbr-layerstack-v1"
        ? MatSpec
        : CreatePbrLayerStackPackage(MatSpec);
      const ExistingBase = MaterialParamsByScope[TargetScope] || SeedDefaultMaterialForPiece(PieceObj, SlotId);
      const ExistingDoc = {
        Parameters: ExistingBase,
        Layers: StacksMap[TargetScope] || ConstructMaterialLayersFromParameters(ExistingBase).Layers,
        Generators: MaterialGensMap[TargetScope] || ConstructMaterialLayersFromParameters(ExistingBase).Generators,
        Variables: MaterialVarsMap[TargetScope] || ConstructMaterialLayersFromParameters(ExistingBase).Variables,
      };
      const Merged = MergePbrLayerStackPackage(ExistingDoc, Pkg, "add");
      AssignMaterialParamsByScope((Prev) => ({ ...Prev, [TargetScope]: Merged.Parameters }));
      AssignStacksMap((Prev) => ({ ...Prev, [TargetScope]: Merged.Layers }));
      AssignMaterialGensMap((Prev) => ({ ...Prev, [TargetScope]: Merged.Generators }));
      AssignMaterialVarsMap((Prev) => ({ ...Prev, [TargetScope]: Merged.Variables }));
      if (Merged.Layers[0]?.Key)
      {
        AssignStackSelections((Prev) => ({ ...Prev, [TargetScope]: { Key: Merged.Layers[0].Key, Target: "layer" } }));
      }
      return Merged;
    }

    const Norm = NormalizeMaterialEntry(MatSpec);
    const Decomposed = ConstructMaterialLayersFromParameters(Norm);
    AssignMaterialParamsByScope((Prev) => ({ ...Prev, [TargetScope]: Norm }));
    AssignStacksMap((Prev) => ({ ...Prev, [TargetScope]: Decomposed.Layers }));
    AssignMaterialGensMap((Prev) => ({ ...Prev, [TargetScope]: Decomposed.Generators }));
    AssignMaterialVarsMap((Prev) => ({ ...Prev, [TargetScope]: Decomposed.Variables }));
    if (Decomposed.Layers[0]?.Key)
    {
      AssignStackSelections((Prev) => ({
        ...Prev,
        [TargetScope]: { Key: Decomposed.Layers[0].Key, Target: "layer" },
      }));
    }
    const SlotScope = `${PieceName}/${SlotId}`;
    AssignNumbers((Prev) => ({
      ...Prev,
      [`Material|${SlotScope}|albedo`]: Norm.color,
      [`Material|${SlotScope}|roughness`]: Math.round((Norm.roughness ?? 0.3) * 100),
      [`Material|${SlotScope}|metallic`]: Math.round((Norm.metalness ?? 0) * 100),
    }));
    return Norm;
  };

  // Copy a full multi-layer OpenPBR LayerStack package into session & system clipboard
  const CopyPbrLayerStack = (MatSpec = null, ExplicitLayers = null, ExplicitGens = null, ExplicitVars = null) =>
  {
    const Base = MatSpec || ActiveMaterialParameters;
    const Pkg = CreatePbrLayerStackPackage(Base, ExplicitLayers, ExplicitGens, ExplicitVars);
    AssignPbrStackClipboard(Pkg);
    try
    {
      navigator.clipboard?.writeText?.(JSON.stringify(Pkg, null, 2));
    }
    catch {}
    return Pkg;
  };

  const CopyActivePbrStack = () =>
  {
    if (Workspace.Key === "Material")
    {
      return CopyPbrLayerStack(ActiveMaterialParameters, StackLayers, MaterialGenerators, MaterialVariables);
    }
    return CopyPbrLayerStack(ActiveMaterialParameters);
  };

  const CopyObjectPbrStack = (PieceName) =>
  {
    const SlotId = MaterialSlotByPiece[`${LevelKey}|${PieceName}`] || "paint";
    const ScopeKey = `${LevelKey}|Material|${PieceName}|${SlotId}`;
    const PieceObj = Level.Pieces?.find((P) => P.Name === PieceName) || ActivePiece;
    const BaseMat = MaterialParamsByScope[ScopeKey] || SeedDefaultMaterialForPiece(PieceObj, SlotId);
    const Decomposed = ConstructMaterialLayersFromParameters(BaseMat);
    return CopyPbrLayerStack(
      ObjectMaterialsMap[PieceName] || BaseMat,
      StacksMap[ScopeKey] || Decomposed.Layers,
      MaterialGensMap[ScopeKey] || Decomposed.Generators,
      MaterialVarsMap[ScopeKey] || Decomposed.Variables,
    );
  };

  // Non-destructively +Add a full multi-layer OpenPBR stack onto Material OR Paint OR any Scene Object!
  const AddFullPbrStackToActive = (MatSpecOrPkg = null, ExplicitPieceName = null) =>
  {
    const Source = MatSpecOrPkg || PbrStackClipboard || ActiveMaterialParameters;
    const Pkg = Source?.Format === "openpbr-layerstack-v1"
      ? Source
      : CreatePbrLayerStackPackage(Source);
    const TargetPieceName = ExplicitPieceName || ActivePiece?.Name || "surface";

    if (Workspace.Key === "Paint" && !ExplicitPieceName)
    {
      const PaintScope = `${LevelKey}|Paint|${TargetPieceName}`;
      const ExistingPaint = StacksMap[PaintScope] || SeedPaintStack(ActivePiece);
      const Converted = ConvertPbrLayerStackToPaintLayers(Pkg, ExistingPaint.length);
      const Next = [...Converted, ...ExistingPaint];
      AssignStacksMap((Prev) => ({ ...Prev, [PaintScope]: Next }));
      if (Converted[0]?.Key)
      {
        AssignStackSelections((Prev) => ({ ...Prev, [PaintScope]: { Key: Converted[0].Key, Target: "layer" } }));
      }
      RecordStackHistory(`+ Added Full PBR Stack · ${Pkg.MaterialName}`, Next);
      return Next;
    }

    const SlotId = TargetPieceName === ActivePiece?.Name
      ? ActiveMaterialSlotKey
      : (MaterialSlotByPiece[`${LevelKey}|${TargetPieceName}`] || "paint");
    const Merged = AssignMaterialToObject(TargetPieceName, Pkg, "add-stack", SlotId);
    if (Workspace.Key === "Material" && TargetPieceName === ActivePiece?.Name)
    {
      RecordStackHistory(`+ Added Full PBR Stack · ${Pkg.MaterialName}`, Merged.Layers);
    }
    return Merged;
  };

  // Paste/replace a copied OpenPBR LayerStack onto active workspace or target Scene Object
  const PastePbrLayerStack = (ExplicitPieceName = null) =>
  {
    if (!PbrStackClipboard) return null;
    const TargetPieceName = ExplicitPieceName || ActivePiece?.Name || "surface";
    if (Workspace.Key === "Paint" && !ExplicitPieceName)
    {
      return AddFullPbrStackToActive(PbrStackClipboard);
    }
    const SlotId = TargetPieceName === ActivePiece?.Name
      ? ActiveMaterialSlotKey
      : (MaterialSlotByPiece[`${LevelKey}|${TargetPieceName}`] || "paint");
    const TargetScope = `${LevelKey}|Material|${TargetPieceName}|${SlotId}`;
    const Replaced = MergePbrLayerStackPackage({}, PbrStackClipboard, "replace");
    AssignMaterialParamsByScope((Prev) => ({ ...Prev, [TargetScope]: Replaced.Parameters }));
    AssignStacksMap((Prev) => ({ ...Prev, [TargetScope]: Replaced.Layers }));
    AssignMaterialGensMap((Prev) => ({ ...Prev, [TargetScope]: Replaced.Generators }));
    AssignMaterialVarsMap((Prev) => ({ ...Prev, [TargetScope]: Replaced.Variables }));
    if (Replaced.Layers[0]?.Key)
    {
      AssignStackSelections((Prev) => ({ ...Prev, [TargetScope]: { Key: Replaced.Layers[0].Key, Target: "layer" } }));
    }
    if (Workspace.Key === "Material" && TargetPieceName === ActivePiece?.Name)
    {
      RecordStackHistory(`Pasted PBR Stack · ${PbrStackClipboard.MaterialName}`, Replaced.Layers);
    }
    return Replaced;
  };

  const ApplyMaterialToActiveSlot = (MatSpec, SyncStack = true) =>
  {
    const Norm = NormalizeMaterialEntry(MatSpec);
    AssignMaterialParamsByScope((Prev) => ({ ...Prev, [ActiveMaterialScopeKey]: Norm }));
    if (SyncStack)
    {
      const Decomposed = ConstructMaterialLayersFromParameters(Norm);
      AssignStacksMap((Prev) => ({ ...Prev, [ActiveMaterialScopeKey]: Decomposed.Layers }));
      AssignMaterialGensMap((Prev) => ({ ...Prev, [ActiveMaterialScopeKey]: Decomposed.Generators }));
      AssignMaterialVarsMap((Prev) => ({ ...Prev, [ActiveMaterialScopeKey]: Decomposed.Variables }));
      if (Decomposed.Layers[0]?.Key)
      {
        AssignStackSelections((Prev) => ({
          ...Prev,
          [ActiveMaterialScopeKey]: { Key: Decomposed.Layers[0].Key, Target: "layer" },
        }));
      }
    }
    if (ActiveMaterialSlot?.Id)
    {
      const SlotScope = `${ActivePiece?.Name || ""}/${ActiveMaterialSlot.Id}`;
      AssignNumbers((Prev) => ({
        ...Prev,
        [`Material|${SlotScope}|albedo`]: Norm.color,
        [`Material|${SlotScope}|roughness`]: Math.round((Norm.roughness ?? 0.3) * 100),
        [`Material|${SlotScope}|metallic`]: Math.round((Norm.metalness ?? 0) * 100),
      }));
    }
  };

  const SaveMaterialToProject = (MatSpec) =>
  {
    const Norm = NormalizeMaterialEntry(MatSpec || ActiveMaterialParameters);
    const CopyId = `saved-${Date.now().toString(36).slice(-4)}`;
    const SavedName = Norm.name || `${ActivePiece?.Name || "Surface"} · ${ActiveMaterialSlot?.Name || "Finish"}`;
    const SavedMat = { ...Norm, id: CopyId, name: SavedName };
    const RecordEntry = {
      Id: `proj-${CopyId}`,
      Name: SavedName,
      Category: "Materials",
      Origin: "Project",
      Group: SavedMat.category || "Paint",
      SubLabel: `Project · ${SavedMat.profileTitle || "OpenPBR"}`,
      Material: SavedMat,
    };
    AssignProjectBrowserEntries((Prev) => [RecordEntry, ...Prev]);
  };

  const OpenMaterialInWorkspace = (MatSpec) =>
  {
    ApplyMaterialToActiveSlot(MatSpec, true);
    Deck.current?.OpenWorkspace("Material");
    AssignMaterialRequestedTab({ Tab: "parameters", Stamp: Date.now() });
  };

  const AddMaterialLayerInPaint = (MatSpec) =>
  {
    const Norm = NormalizeMaterialEntry(MatSpec);
    const PaintScope = `${LevelKey}|Paint|${ActivePiece?.Name || "surface"}`;
    const ExistingPaint = StacksMap[PaintScope] || SeedPaintStack(ActivePiece);
    const Fresh = CreateNewLayer("Paint", "Material", ExistingPaint.length + 1);
    const Merged = {
      ...Fresh,
      Name: Norm.name || "Material layer",
      MaterialPreset: Norm.name,
      FillColour: Norm.color || "#3b82f6",
      Roughness: Math.round((Norm.roughness ?? 0.3) * 100),
      Metallic: Math.round((Norm.metalness ?? 0) * 100),
      Coat: Math.round((Norm.coat ?? 0) * 100),
    };
    const Next = [Merged, ...ExistingPaint];
    AssignStacksMap((Prev) => ({ ...Prev, [PaintScope]: Next }));
    AssignStackSelections((Prev) => ({ ...Prev, [PaintScope]: { Key: Merged.Key, Target: "layer" } }));
    Deck.current?.OpenWorkspace("Paint");
  };

  const ApplyPatternFromBrowser = (PatSpec, TargetMode = "pattern") =>
  {
    if (TargetMode === "paint-decal")
    {
      const PaintScope = `${LevelKey}|Paint|${ActivePiece?.Name || "surface"}`;
      const Existing = StacksMap[PaintScope] || SeedPaintStack(ActivePiece);
      const Fresh = CreateNewLayer("Paint", "Decal", Existing.length + 1);
      const Merged = {
        ...Fresh,
        Name: `Decal · ${PatSpec.Name}`,
        DecalSourceKind: "pattern",
        FillColour: PatSpec.FillColour || "#3b82f6",
      };
      AssignStacksMap((Prev) => ({ ...Prev, [PaintScope]: [Merged, ...Existing] }));
      AssignStackSelections((Prev) => ({ ...Prev, [PaintScope]: { Key: Merged.Key, Target: "layer" } }));
      Deck.current?.OpenWorkspace("Paint");
      return;
    }
    const PatScope = `${LevelKey}|Pattern|${ActivePiece?.Name || "surface"}`;
    const Existing = StacksMap[PatScope] || SeedPatternStack(ActivePiece);
    const Fresh = CreateNewLayer("Pattern", PatSpec.Kind || "Motif", Existing.length + 1);
    const Merged = {
      ...Fresh,
      Name: PatSpec.Name,
      Motif: PatSpec.Motif || "hexagon",
      FillColour: PatSpec.FillColour || "#3b82f6",
      StrokeEnabled: Boolean(PatSpec.StrokeEnabled),
      StrokeColour: PatSpec.StrokeColour || "#dbeafe",
      Scale: PatSpec.Scale || 78,
      WarpColour: PatSpec.WarpColour || Fresh.WarpColour,
      WeftColour: PatSpec.WeftColour || Fresh.WeftColour,
    };
    AssignStacksMap((Prev) => ({ ...Prev, [PatScope]: [Merged, ...Existing] }));
    AssignStackSelections((Prev) => ({ ...Prev, [PatScope]: { Key: Merged.Key, Target: "layer" } }));
    Deck.current?.OpenWorkspace("Pattern");
  };

  const ApplyStampFromBrowser = (StampSpec, TargetMode = "stamp") =>
  {
    if (TargetMode === "paint-decal")
    {
      const PaintScope = `${LevelKey}|Paint|${ActivePiece?.Name || "surface"}`;
      const Existing = StacksMap[PaintScope] || SeedPaintStack(ActivePiece);
      const Fresh = CreateNewLayer("Paint", "Decal", Existing.length + 1);
      const Merged = {
        ...Fresh,
        Name: `Decal · ${StampSpec.Name}`,
        DecalSourceKind: "stamp",
        StampGlyph: StampSpec.StampText || StampSpec.Name,
        FillColour: StampSpec.FillColour || "#2563eb",
      };
      AssignStacksMap((Prev) => ({ ...Prev, [PaintScope]: [Merged, ...Existing] }));
      AssignStackSelections((Prev) => ({ ...Prev, [PaintScope]: { Key: Merged.Key, Target: "layer" } }));
      Deck.current?.OpenWorkspace("Paint");
      return;
    }
    const StampScope = `${LevelKey}|Stamp|${ActivePiece?.Name || "surface"}`;
    const Existing = StacksMap[StampScope] || SeedStampStack(ActivePiece);
    const Fresh = CreateNewLayer("Stamp", StampSpec.Kind || "Vector", Existing.length + 1);
    const Merged = {
      ...Fresh,
      Name: StampSpec.Name,
      Shape: StampSpec.Shape || "hexagon",
      Motif: StampSpec.Shape || "hexagon",
      FillColour: StampSpec.FillColour || "#2563eb",
      StrokeColour: StampSpec.StrokeColour || "#f8fafc",
      StampText: StampSpec.StampText || "74",
      TextRuns: [{ Id: "sr-1", Text: StampSpec.StampText || "74", Font: StampSpec.Font || "DM Sans", Size: StampSpec.FontSize || 42, Weight: 800, Colour: StampSpec.StrokeColour || "#f8fafc" }],
    };
    AssignStacksMap((Prev) => ({ ...Prev, [StampScope]: [Merged, ...Existing] }));
    AssignStackSelections((Prev) => ({ ...Prev, [StampScope]: { Key: Merged.Key, Target: "layer" } }));
    Deck.current?.OpenWorkspace("Stamp");
  };

  const ApplyColourFromBrowser = (Hex) =>
  {
    if (Workspace.Key === "Material")
    {
      ApplyMaterialToActiveSlot({ ...ActiveMaterialParameters, color: Hex }, true);
    }
    else if (SelectedStackLayer)
    {
      UpdateStackLayer(SelectedStackLayer.Key, { FillColour: Hex }, `Applied colour ${Hex}`);
    }
  };

  const FocusedChannelKey = FocusedChannelMap[StackScope] || null;
  const PaintScopeKey = `${LevelKey}|Paint|${ActivePiece?.Name || "surface"}`;
  const CurrentPaintSettings = PaintSettingsMap[PaintScopeKey] || DefaultPaintSettings;
  const CurrentPaintCustomChannels = PaintCustomChannelsMap[PaintScopeKey] || [];
  const StampWorkspaceLayers = useMemo(() =>
  {
    const StampScope = `${LevelKey}|Stamp|${ActivePiece?.Name || "surface"}`;
    return StacksMap[StampScope] || SeedStampStack(ActivePiece);
  }, [LevelKey, ActivePiece, StacksMap]);
  const PatternWorkspaceLayers = useMemo(() =>
  {
    const PatternScope = `${LevelKey}|Pattern|${ActivePiece?.Name || "surface"}`;
    return StacksMap[PatternScope] || SeedPatternStack(ActivePiece);
  }, [LevelKey, ActivePiece, StacksMap]);

  const StackSelection = StackSelections[StackScope] || {
    Key: StackLayers.find((L) => L.Kind !== "Folder")?.Key || StackLayers[0]?.Key || null,
    Target: "layer",
  };
  const SelectedStackLayer = StackLayers.find((L) => L.Key === StackSelection.Key) || StackLayers[0] || null;
  const StackHistory = StackHistoryMap[StackScope] || [{ Id: "init", Label: `Loaded ${ActivePiece?.Name || Workspace.Label} stack`, When: "Initial", Snapshot: StackLayers }];

  // Live OpenPBR shading parameters for the active piece in the shared 3D Viewport
  const ActiveSurfaceSummary = useMemo(() =>
  {
    const MatScope = `${LevelKey}|Material|${ActivePiece?.Name || "surface"}|${ActiveMaterialSlotKey}`;
    const MatDoc = SeedMaterialDocument(ActivePiece, ActiveMaterialSlotKey);
    const MatLayers = StacksMap[MatScope] || MatDoc.Layers;
    const MatGens = MaterialGensMap[MatScope] || MatDoc.Generators;
    const MatVars = MaterialVarsMap[MatScope] || MatDoc.Variables;
    const Resolved = ResolveMaterialStackSummary(MatLayers, MatGens, MatVars);

    if (Workspace.Key === "Paint" && SelectedStackLayer?.FillColour)
    {
      return {
        Colour: SelectedStackLayer.FillColour,
        Roughness: (SelectedStackLayer.Roughness ?? 34) / 100,
        Metallic: (SelectedStackLayer.Metallic ?? 10) / 100,
        Coat: (SelectedStackLayer.Coat ?? 45) / 100,
      };
    }
    return {
      Colour: Resolved.colour,
      Roughness: Resolved.roughness / 100,
      Metallic: Resolved.metallic / 100,
      Coat: Resolved.coat / 100,
    };
  }, [LevelKey, ActivePiece, ActiveMaterialSlotKey, StacksMap, MaterialGensMap, MaterialVarsMap, Workspace.Key, SelectedStackLayer]);

  const LowSubTargets = BakeSubTargetsMap[MatPieceKey] || SeedLowSubTargets(ActivePiece);
  const ToggleLowSubTarget = (SubId) =>
  {
    AssignBakeSubTargetsMap((Prev) =>
    {
      const Cur = Prev[MatPieceKey] || SeedLowSubTargets(ActivePiece);
      return { ...Prev, [MatPieceKey]: Cur.map((S) => (S.Id === SubId ? { ...S, Checked: !S.Checked } : S)) };
    });
  };
  const ToggleBakeOutput = (OutId) =>
  {
    AssignBakeEnabledOutputs((Prev) => ({ ...Prev, [OutId]: Prev[OutId] === false }));
  };
  const AssignQuickBakeOutputs = (Ids) =>
  {
    const Allowed = new Set(Ids);
    AssignBakeEnabledOutputs(Object.fromEntries(BakeOutputFlatList.map((O) => [O.Id, Allowed.has(O.Id)])));
  };

  const PickMaterialSlot = (SlotId) =>
  {
    AssignMaterialSlotByPiece((Prev) => ({ ...Prev, [MatPieceKey]: SlotId }));
  };
  const AddMaterialSlot = () =>
  {
    const FreshId = `slot-${Date.now().toString(36).slice(-4)}`;
    const FreshName = `Custom finish ${(CustomMaterialSlots[MatPieceKey]?.length || 0) + 1}`;
    const FreshSlot = { Id: FreshId, Name: FreshName, Type: "Slot", Start: { albedo: "#3b82f6", roughness: 32, metallic: 0 } };
    AssignCustomMaterialSlots((Prev) => ({ ...Prev, [MatPieceKey]: [...(Prev[MatPieceKey] || []), FreshSlot] }));
    AssignMaterialSlotByPiece((Prev) => ({ ...Prev, [MatPieceKey]: FreshId }));
    const ScopeKey = `${LevelKey}|Material|${ActivePiece?.Name || "surface"}|${FreshId}`;
    const BlankSurface = CreateNewLayer("Material", "Surface", 1);
    AssignStacksMap((Prev) => ({ ...Prev, [ScopeKey]: [BlankSurface] }));
    AssignMaterialGensMap((Prev) => ({ ...Prev, [ScopeKey]: [] }));
    AssignMaterialVarsMap((Prev) => ({ ...Prev, [ScopeKey]: [] }));
  };

  const StartBlankStack = () =>
  {
    const DefaultCat = Workspace.Key === "Material" ? "Surface" : Workspace.Key === "Pattern" ? "Motif" : Workspace.Key === "Stamp" ? "Vector" : "Paint";
    const Blank = CreateNewLayer(Workspace.Key, DefaultCat, 1);
    ChangeStackLayers([Blank]);
    PickStackLayer(Blank.Key, "layer");
    if (Workspace.Key === "Material")
    {
      AssignMaterialGensMap((Prev) => ({ ...Prev, [StackScope]: [] }));
      AssignMaterialVarsMap((Prev) => ({ ...Prev, [StackScope]: [] }));
    }
    RecordStackHistory("Started clean blank stack", [Blank]);
  };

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

  const UpdateStackLayer = (LayerKey, PatchOrFn, ExplicitNote = null) =>
  {
    let LatestList = StackLayers;
    AssignStacksMap((Prev) =>
    {
      const BaseList = Prev[StackScope] || StackLayers;
      const Next = BaseList.map((Each) =>
      {
        if (Each.Key !== LayerKey) return Each;
        const ResolvedPatch = typeof PatchOrFn === "function" ? PatchOrFn(Each) : PatchOrFn;
        return { ...Each, ...ResolvedPatch };
      });
      LatestList = Next;
      return { ...Prev, [StackScope]: Next };
    });
    const ChangedField = ExplicitNote || (typeof PatchOrFn === "object" && PatchOrFn ? Object.keys(PatchOrFn)[0] : "layer");
    if (ChangedField) RecordStackHistory(ExplicitNote || `Edited ${ChangedField}`, LatestList);
  };

  const AddTemplateLayer = (Preset) =>
  {
    const Fresh = CreateNewLayer(Workspace.Key, Preset.Kind || "Motif", StackLayers.length + 1);
    const Merged = { ...Fresh, ...Preset, Key: Fresh.Key, Name: Preset.Name };
    const Next = [Merged, ...StackLayers];
    ChangeStackLayers(Next);
    PickStackLayer(Merged.Key, "layer");
    RecordStackHistory(`Added ${Preset.Name}`, Next);
  };

  const ResetStack = () =>
  {
    if (Workspace.Key === "Material")
    {
      const SeedDoc = SeedMaterialDocument(ActivePiece, ActiveMaterialSlotKey);
      ChangeStackLayers(SeedDoc.Layers);
      AssignMaterialGensMap((Prev) => ({ ...Prev, [StackScope]: SeedDoc.Generators }));
      AssignMaterialVarsMap((Prev) => ({ ...Prev, [StackScope]: SeedDoc.Variables }));
      AssignMaterialParamsByScope((Prev) =>
      {
        const Copy = { ...Prev };
        delete Copy[StackScope];
        return Copy;
      });
      PickStackLayer(SeedDoc.Layers[0]?.Key, "layer");
      RecordStackHistory("Reset material stack", SeedDoc.Layers);
      return;
    }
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
              SelectedChannelKey={FocusedChannelKey}
              PickStackLayer={PickStackLayer}
              PickLayerChannel={(ChKey) => AssignFocusedChannelMap((Prev) => ({ ...Prev, [StackScope]: ChKey }))}
              ChangeStackLayers={ChangeStackLayers}
              RecordStackHistory={(Label) => RecordStackHistory(Label, StackLayers)}
              MaterialSlots={MaterialSlots}
              ActiveMaterialSlotKey={ActiveMaterialSlotKey}
              PickMaterialSlot={PickMaterialSlot}
              AddMaterialSlot={AddMaterialSlot}
              MaterialGenerators={MaterialGenerators}
              MaterialVariables={MaterialVariables}
              StartBlankStack={StartBlankStack}
              PaintSetResolution={CurrentPaintSettings.SetResolution}
              SelectedBakeOutputId={SelectedBakeOutputId}
              SelectBakeOutput={AssignSelectedBakeOutputId}
              BakeEnabledOutputs={BakeEnabledOutputs}
              ToggleBakeOutput={ToggleBakeOutput}
              AssignQuickBakeOutputs={AssignQuickBakeOutputs}
              BakeMode={BakeMode}
              AssignBakeMode={AssignBakeMode}
              LowSubTargets={LowSubTargets}
              ToggleLowSubTarget={ToggleLowSubTarget}
              OpenWorkspace={(TargetWsKey) => Deck.current?.OpenWorkspace(TargetWsKey)}
              OpenContentBrowser={OpenContentBrowser}
              SlotMaterialsMap={SlotMaterialsMap}
              ObjectMaterialsMap={ObjectMaterialsMap}
              AssignMaterialToObject={AssignMaterialToObject}
              CopyActivePbrStack={CopyActivePbrStack}
              PastePbrStack={() => PastePbrLayerStack()}
              AddPbrStack={() => AddFullPbrStackToActive()}
              PbrStackClipboard={PbrStackClipboard}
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
            <button
              type="button"
              className="pv-square"
              aria-label="Fit"
              title="Frame active selection in 3D viewport"
              onClick={() => AssignCameraPresetCommand({ Kind: "fit", Stamp: Date.now() })}
            >
              <LayoutGrid size={13} />
            </button>
            <button
              type="button"
              className="pv-perspective"
              onClick={() =>
              {
                const NextIdx = (CamPresetIdx + 1) % CameraPresetsOrder.length;
                AssignCamPresetIdx(NextIdx);
                AssignCameraPresetCommand({ Kind: CameraPresetsOrder[NextIdx].Key, Stamp: Date.now() });
              }}
            >
              <Cue size={12} />{CameraPresetsOrder[CamPresetIdx].Label}<ChevronDown size={13} />
            </button>
            <span className="pv-spacer" />
            <button
              type="button"
              className={"pv-browser-chip" + (BrowserOpen ? " on" : "")}
              aria-pressed={BrowserOpen}
              title="Toggle ContentBrowser & 168-Material Repository"
              onClick={() => AssignBrowserOpen((O) => !O)}
            >
              <FolderOpen size={12} />
              <span>Materials · Browser</span>
            </button>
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
          <Viewport3D
            Level={Level}
            Workspace={Workspace}
            Debug={Debug}
            Echo={Echo && Echo.Workspace === Workspace.Key ? Echo : null}
            Piece={ActivePiece}
            LoadedPieces={LoadedPieces}
            HiddenHere={HiddenHere}
            WorkspaceLayerBundle={WorkspaceLayerBundle}
            Isolated={!!IsolatedMap[FilterScopeKey]}
            StackLayers={StackLayers}
            SelectedLayer={SelectedStackLayer}
            ActiveSurfaceSummary={ActiveSurfaceSummary}
            ObjectMaterialsMap={ObjectMaterialsMap}
            AssignMaterialToObject={AssignMaterialToObject}
            OpenContentBrowser={OpenContentBrowser}
            CameraPresetCommand={CameraPresetCommand}
            SelectPiece={(PieceName) =>
            {
              AssignInspectingColKey(null);
              if (Workspace.Key === "Scene")
              {
                AssignScenePicks((Prev) => ({ ...Prev, [LevelKey]: `piece:${PieceName}` }));
              }
              else
              {
                AssignTargetPieces((Prev) => ({ ...Prev, [FilterScopeKey]: PieceName }));
              }
            }}
            OpenContextMenu={OpenPanel}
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
              Read={(Key, Start) =>
                Workspace.Key === "Bake"
                  ? ReadRow(SelectedBakeOutputId, Key, Start)
                  : Selected
                    ? ReadRow(Selected.Id, Key, Start)
                    : Start
              }
              Write={(Key, Next) =>
                Workspace.Key === "Bake"
                  ? WriteRow(SelectedBakeOutputId, Key, Next)
                  : Selected && WriteRow(Selected.Id, Key, Next)
              }
              Reset={() => (Workspace.Key === "Bake" ? ResetRow(SelectedBakeOutputId) : Selected && ResetRow(Selected.Id))}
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
              FocusedChannelKey={FocusedChannelKey}
              AssignFocusedChannel={(ChKey) => AssignFocusedChannelMap((Prev) => ({ ...Prev, [StackScope]: ChKey }))}
              PickLayerTarget={(Target) => SelectedStackLayer && PickStackLayer(SelectedStackLayer.Key, Target)}
              UpdateStackLayer={UpdateStackLayer}
              ChangeStackLayers={ChangeStackLayers}
              AddTemplateLayer={AddTemplateLayer}
              ResetStack={ResetStack}
              StackHistory={StackHistory}
              JumpStackHistory={JumpStackHistory}
              SelectStackLayer={PickStackLayer}
              MaterialSlotName={ActiveMaterialSlot?.Name || "Body finish"}
              MaterialGenerators={MaterialGenerators}
              UpdateMaterialGenerators={(NextGens) => AssignMaterialGensMap((Prev) => ({ ...Prev, [StackScope]: NextGens }))}
              MaterialVariables={MaterialVariables}
              UpdateMaterialVariables={(NextVars) => AssignMaterialVarsMap((Prev) => ({ ...Prev, [StackScope]: NextVars }))}
              SelectedBakeOutputId={SelectedBakeOutputId}
              SelectBakeOutput={AssignSelectedBakeOutputId}
              BakeEnabledOutputs={BakeEnabledOutputs}
              ToggleBakeOutput={ToggleBakeOutput}
              AssignQuickBakeOutputs={AssignQuickBakeOutputs}
              BakeMode={BakeMode}
              OpenWorkspace={(TargetWsKey) => Deck.current?.OpenWorkspace(TargetWsKey)}
              ReadTool={ReadTool}
              WriteTool={WriteTool}
              PaintSettings={CurrentPaintSettings}
              UpdatePaintSettings={(Patch, Note) =>
              {
                AssignPaintSettingsMap((Prev) => ({
                  ...Prev,
                  [PaintScopeKey]: { ...(Prev[PaintScopeKey] || DefaultPaintSettings), ...Patch },
                }));
                if (Note) RecordStackHistory(Note, StackLayers);
              }}
              PaintCustomChannels={CurrentPaintCustomChannels}
              UpdatePaintCustomChannels={(NextList, Note) =>
              {
                AssignPaintCustomChannelsMap((Prev) => ({ ...Prev, [PaintScopeKey]: NextList }));
                if (Note) RecordStackHistory(Note, StackLayers);
              }}
              StampWorkspaceLayers={StampWorkspaceLayers}
              PatternWorkspaceLayers={PatternWorkspaceLayers}
              MaterialParameters={ActiveMaterialParameters}
              AllMaterials={AllAvailableMaterials}
              UpdateMaterialParameters={(NextParams) => ApplyMaterialToActiveSlot(NextParams, true)}
              SelectMaterialFromLibrary={(ChosenMat) => ApplyMaterialToActiveSlot(ChosenMat, true)}
              RebuildStackFromParameters={(ParamsToSync) => ApplyMaterialToActiveSlot(ParamsToSync || ActiveMaterialParameters, true)}
              OpenContentBrowser={OpenContentBrowser}
              SaveMaterialToProject={SaveMaterialToProject}
              MaterialRequestedTab={MaterialRequestedTab}
              ObjectMaterialsMap={ObjectMaterialsMap}
              AssignMaterialToObject={AssignMaterialToObject}
              CopyObjectPbrStack={CopyObjectPbrStack}
              PastePbrStackToObject={(PieceName) => PastePbrLayerStack(PieceName)}
              AddPbrStackToObject={(PieceName) => AddFullPbrStackToActive(null, PieceName)}
              CopyActivePbrStack={CopyActivePbrStack}
              PastePbrStack={() => PastePbrLayerStack()}
              AddPbrStack={() => AddFullPbrStackToActive()}
              PbrStackClipboard={PbrStackClipboard}
            />
          </aside>
        )}

        <ContentBrowserSheet
          WorkspaceKey={Workspace.Key}
          Open={BrowserOpen}
          HeightMode={BrowserHeightMode}
          RequestedCategory={BrowserRequestedCat}
          ToggleOpen={(NextVal) =>
          {
            const Resolved = typeof NextVal === "boolean" ? NextVal : !BrowserOpen;
            AssignBrowserOpen(Resolved);
            if (!Resolved) AssignBrowserRequestedCat(null);
          }}
          AssignHeightMode={AssignBrowserHeightMode}
          ProjectEntries={ProjectBrowserEntries}
          UpdateProjectEntries={AssignProjectBrowserEntries}
          ActiveMaterialParameters={ActiveMaterialParameters}
          ActivePieceName={ActivePiece?.Name || "Surface"}
          ActiveSlotName={ActiveMaterialSlot?.Name || "Body finish"}
          ScenePieces={Level.Pieces || []}
          AssignMaterialToObject={AssignMaterialToObject}
          AddFullPbrStackToActive={AddFullPbrStackToActive}
          CopyPbrLayerStack={CopyPbrLayerStack}
          PastePbrLayerStack={PastePbrLayerStack}
          PbrStackClipboard={PbrStackClipboard}
          ApplyMaterialToSlot={(Mat) => ApplyMaterialToActiveSlot(Mat, true)}
          OpenMaterialInWorkspace={OpenMaterialInWorkspace}
          AddMaterialLayerInPaint={AddMaterialLayerInPaint}
          ApplyPatternEntry={ApplyPatternFromBrowser}
          ApplyStampEntry={ApplyStampFromBrowser}
          ApplyColourHex={ApplyColourFromBrowser}
        />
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
