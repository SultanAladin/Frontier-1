//============================================================================================================================================
//                                                              LAYERSTACK.JSX
//============================================================================================================================================
// 🧩 Modular Surface Authoring Workbench left-dock stacks for Material, Paint, Pattern, Stamp, and Bake workspaces:
//   • Material: Material slot switcher + Outside → Inside composable OpenPBR layers + inline clickable channel tags + Shared Variables bar.
//   • Pattern: Modular vector/loom/spline/gradient/SVG/text stack + modifier indicators + clickable Layer 0 Document Ground & Tile row.
//   • Stamp: Multi-component vector/path/rich-text/SVG/stencil stack + checkerboard thumbs + clickable Canvas & Projection row.
//   • Paint: Multi-channel raster/fill/material/generator/decal stack + Layer 0 Baked Support Maps row.
//   • Bake (BakeProjectStack): Workflow switcher + Low/High geometry target checklist + grouped 2-column 18-output live swatch grid.

import React, { useMemo, useRef, useState } from "react";
import {
  FolderPlus, Plus, Search, ChevronDown, ChevronRight, GripVertical, Eye, EyeOff, Lock, LockOpen,
  ArrowUp, ArrowDown, Copy, CircleDashed, Trash2, Sparkles, Brush, PaintBucket, Gem, Sticker, Folder, FolderOpen,
  Type, Shapes, Grid2x2, Orbit, Spline, Code2, Image as ImageIcon, Layers, Shield, Sun, Droplets,
  Check, Upload, Box, Diamond, FilePlus2, Send, SlidersHorizontal,
} from "lucide-react";
const LayersIcon = Layers;
import { LayerSwatch, LoomDraftSeeds } from "./PatternStampPreview.jsx";
import { ConstructFreshMask } from "./MaskInspectorPanel.jsx";
import {
  OpenPbrChannelByKey, MaterialLayerCategories, ConstructBakeOutputPreviewUrl,
} from "./ProceduralSurfaceEngine.js";
import { CompiledMaterialThumb } from "./MaterialShaderCompiler.js";
import "./LayerStack.css";

const AddOptionsByWorkspace = {
  Material: [
    { Category: "Coat", Label: "Clearcoat layer", Hint: "Transparent dielectric lacquer & orange-peel", Symbol: Shield },
    { Category: "Flakes", Label: "Metallic flake field", Hint: "Sparkle platelet orientation & tint", Symbol: Sparkles },
    { Category: "Detail", Label: "Procedural detail", Hint: "Field-driven breakup, scratches or grime", Symbol: Layers },
    { Category: "Sheen", Label: "Microfibre sheen", Hint: "Cloth, velvet or Alcantara grazing nap", Symbol: Sun },
    { Category: "ThinFilm", Label: "Thin-film interference", Hint: "Iridescent nanometer film shift", Symbol: Orbit },
    { Category: "Volume", Label: "Refractive volume", Hint: "Transmission, thickness & absorption", Symbol: Droplets },
    { Category: "PatternOverlay", Label: "Tileable pattern link", Hint: "Projects live Pattern workspace channels", Symbol: Grid2x2 },
    { Category: "Surface", Label: "Surface scattering", Hint: "Full OpenPBR pigment / conductor layer", Symbol: Gem },
    { Category: "Folder", Label: "Layer group", Hint: "Group with shared opacity & mask", Symbol: Folder },
  ],
  Paint: [
    { Category: "Paint", Label: "Paint layer", Hint: "Blank multi-channel hand-brushed stroke layer", Symbol: Brush },
    { Category: "Fill", Label: "Fill layer", Hint: "Uniform or procedural OpenPBR channel fill", Symbol: PaintBucket },
    { Category: "Generator", Label: "Generator layer", Hint: "Smart curvature, AO, cavity or procedural wear", Symbol: Sparkles },
    { Category: "Decal", Label: "Decal · Stamp / pattern", Hint: "Projected decal linked to Stamp or Pattern", Symbol: Sticker },
    { Category: "DecalImage", Label: "Decal · Image / graphic", Hint: "Imported bitmap with crop, tone & alpha keying", Symbol: ImageIcon },
    { Category: "Material", Label: "Material layer", Hint: "Live OpenPBR slot from Material workspace", Symbol: Gem },
    { Category: "Filter", Label: "Adjustment filter", Hint: "Levels, HSL tint, blur or height-to-normal pass", Symbol: SlidersHorizontal },
    { Category: "Text", Label: "Text stencil", Hint: "Projected UV or tangent typography", Symbol: Type },
    { Category: "Mask:white", MaskPreset: "white", Label: "Layer mask (paintable)", Hint: "Attach reveal/conceal brush mask to selected layer", Symbol: CircleDashed },
    { Category: "Mask:smart-edge", MaskPreset: "smart-edge", Label: "Smart mask (edge / AO)", Hint: "Attach curvature & cavity smart mask to selected layer", Symbol: Sparkles },
    { Category: "Mask:field-noise", MaskPreset: "field-noise", Label: "Procedural noise mask", Hint: "Attach Voronoi / Perlin breakup mask to selected layer", Symbol: Grid2x2 },
    { Category: "Folder", Label: "Layer group", Hint: "Folder with shared blend & mask", Symbol: Folder },
  ],
  Pattern: [
    { Category: "Motif", Label: "Parametric motif", Hint: "18 primitives: polygon, star, arc, leaf, cog", Symbol: Shapes },
    { Category: "Path", Label: "Editable spline path", Hint: "Bézier vertices, closed contour & SVG d", Symbol: Spline },
    { Category: "Weave", Label: "Loom weave draft", Hint: "Interactive N×N warp/weft interlace grid", Symbol: Grid2x2 },
    { Category: "Gradient", Label: "2D gradient / point field", Hint: "Linear, radial or multi-point colour field", Symbol: Droplets },
    { Category: "Text", Label: "Pattern typography", Hint: "Seamless monogram or stencil lettering", Symbol: Type },
    { Category: "SVG", Label: "Custom SVG source", Hint: "Inline validated vector SVG markup", Symbol: Code2 },
    { Category: "Folder", Label: "Motif group", Hint: "Nested or linked reusable motif group", Symbol: Folder },
  ],
  Stamp: [
    { Category: "Vector", Label: "Vector shape / plate", Hint: "18 parametric shapes with fill & stroke", Symbol: Shapes },
    { Category: "Path", Label: "Spline contour", Hint: "Editable curve vertices & SVG path", Symbol: Spline },
    { Category: "Text", Label: "Multi-run rich text", Hint: "Per-run font, weight, tint & curved arc", Symbol: Type },
    { Category: "SVG", Label: "Custom SVG graphic", Hint: "Validated self-contained SVG source", Symbol: Code2 },
    { Category: "Image", Label: "Bitmap alpha stencil", Hint: "Thresholded stencil mark & edge feather", Symbol: ImageIcon },
    { Category: "Folder", Label: "Component group", Hint: "Group stamp components together", Symbol: Folder },
  ],
};

export const BakeOutputGroups = [
  {
    GroupKey: "normals",
    Label: "Normals & bevels",
    Outputs: [
      { Id: "tangentNormal", Short: "Tangent N", Label: "Tangent normal", Note: "MikkTSpace +Y" },
      { Id: "worldNormal", Short: "World N", Label: "World normal", Note: "World-space XYZ" },
      { Id: "bentNormal", Short: "Bent N", Label: "Bent normal", Note: "Unoccluded cone" },
      { Id: "bevelNormal", Short: "Bevel N", Label: "Bevel normal", Note: "Filleted hard edges" },
    ],
  },
  {
    GroupKey: "occlusion",
    Label: "Lighting & occlusion",
    Outputs: [
      { Id: "ao", Short: "AO", Label: "Ambient occlusion", Note: "Cosine hemisphere" },
      { Id: "cavity", Short: "Cavity", Label: "Micro-cavity", Note: "Short-range crevice" },
      { Id: "thickness", Short: "Thickness", Label: "Thickness", Note: "Interior ray depth" },
      { Id: "subsurface", Short: "Scatter", Label: "Subsurface mask", Note: "Thin-wall translucency" },
    ],
  },
  {
    GroupKey: "wear",
    Label: "Curvature & smart masks",
    Outputs: [
      { Id: "curvature", Short: "Curvature", Label: "Curvature", Note: "Convex / concave" },
      { Id: "edgeWear", Short: "Edge wear", Label: "Edge wear mask", Note: "Abrasion mask" },
      { Id: "topDown", Short: "Top dust", Label: "Top-down dust", Note: "Directional +Y" },
      { Id: "height", Short: "Height", Label: "Height displacement", Note: "Signed ray offset" },
    ],
  },
  {
    GroupKey: "utility",
    Label: "Geometry & IDs",
    Outputs: [
      { Id: "position", Short: "Position", Label: "World position", Note: "Normalized AABB" },
      { Id: "partId", Short: "Part ID", Label: "Sub-piece ID", Note: "Deterministic tint" },
      { Id: "uvLayout", Short: "UV islands", Label: "UV island chart", Note: "Chart bounds" },
      { Id: "wireframe", Short: "Wireframe", Label: "UV wireframe", Note: "Barycentric edges" },
    ],
  },
  {
    GroupKey: "transfer",
    Label: "Material & 3D volume",
    Outputs: [
      { Id: "albedo", Short: "Albedo", Label: "Material colour", Note: "Unlit OpenPBR" },
      { Id: "volumeSdf", Short: "SDF .fvol", Label: "Signed distance 3D", Note: "64³ voxel field" },
    ],
  },
];

export const BakeOutputFlatList = BakeOutputGroups.flatMap((G) => G.Outputs);

export function CreateNewLayer(WorkspaceKey, Category, Index = 1)
{
  const Key = `${WorkspaceKey.toLowerCase()}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  const DefaultChannels = { colour: true, roughness: true, metallic: false, height: true, normal: true, ao: false, coat: false, emissive: false };

  if (Category === "Folder")
  {
    return {
      Key, Name: `Group ${Index}`, Kind: "Folder", Blend: "Pass Through", Opacity: 100,
      Visible: true, Locked: false, Expanded: true, Parent: null, Channels: DefaultChannels, Mask: null,
    };
  }

  if (WorkspaceKey === "Material")
  {
    const CatInfo = MaterialLayerCategories.find((C) => C.Key === Category) || MaterialLayerCategories[0];
    const Channels = {};
    const ChannelSpecs = {};
    for (const ChKey of CatInfo.DefaultChannels)
    {
      const Def = OpenPbrChannelByKey[ChKey];
      Channels[ChKey] = true;
      ChannelSpecs[ChKey] = {
        Source: Category === "PatternOverlay" ? "pattern" : "direct",
        Reading: Def ? Def.DefaultReading : 50,
      };
    }
    return {
      Key,
      Name: `${CatInfo.Label} ${Index}`,
      Kind: Category,
      Category,
      Blend: Category === "Detail" ? "Overlay" : "Normal",
      Opacity: 100,
      Visible: true,
      Locked: false,
      Parent: null,
      Channels,
      ChannelSpecs,
      PatternProjection: Category === "PatternOverlay" ? { Mode: "UV0", RepeatX: 4, RepeatY: 4, Angle: 0 } : null,
      Mask: null,
    };
  }

  if (WorkspaceKey === "Pattern")
  {
    return {
      Key,
      Name: `${Category} ${Index}`,
      Kind: Category,
      Blend: "Normal",
      Opacity: 100,
      Visible: true,
      Locked: false,
      Parent: null,
      Motif: Category === "Motif" ? "hexagon" : "circle",
      PosX: 60, PosY: 60, WidthPx: 84, HeightPx: 84, Rotation: 0, Scale: 82,
      FillEnabled: Category !== "Path",
      FillColour: "#3b82f6",
      FillSource: { Mode: "solid", Colour: "#3b82f6", Angle: 45, Stops: [{ Offset: 0, Colour: "#3b82f6" }, { Offset: 100, Colour: "#1d4ed8" }], Points: [{ X: 30, Y: 30, Radius: 55, Colour: "#3b82f6" }, { X: 80, Y: 80, Radius: 55, Colour: "#0f172a" }] },
      StrokeEnabled: true,
      StrokeColour: "#dbeafe",
      StrokeSource: { Mode: "solid", Colour: "#dbeafe", Angle: 0, Stops: [{ Offset: 0, Colour: "#dbeafe" }, { Offset: 100, Colour: "#60a5fa" }] },
      StrokeThickness: 2.4,
      LineCap: "round",
      LineJoin: "round",
      Sides: 6,
      StarPoints: 6,
      InnerRadius: 46,
      CornerRadius: 8,
      ArcStart: 0,
      ArcSweep: 240,
      ArcClosure: "open",
      ClosedPath: false,
      Smoothness: 55,
      CurveVertices: [
        { X: 18, Y: 68, Smooth: true },
        { X: 46, Y: 28, Smooth: true },
        { X: 76, Y: 90, Smooth: true },
        { X: 104, Y: 48, Smooth: true },
      ],
      LoomMatrix: LoomDraftSeeds.Twill2x2.Matrix.map((Row) => [...Row]),
      WarpColour: "#253042",
      WeftColour: "#121722",
      YarnWidth: 84,
      CrimpShadow: 45,
      TextRuns: [{ Id: "pr-1", Text: "PZ", Font: "DM Sans", Size: 42, Weight: 800, Colour: "#f8fafc" }],
      SvgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><polygon points="60,12 104,60 60,108 16,60" fill="#2563eb" stroke="#dbeafe" stroke-width="4"/></svg>`,
      Modifiers: [],
      StitchSpec: { Enabled: false, Style: "Running", Length: 6, Gap: 4, Colour: "#dbeafe" },
      FinishKey: "cotton",
      Roughness: 46,
      Metallic: 8,
      Relief: 48,
      NormalStrength: 100,
      Channels: DefaultChannels,
      Mask: null,
    };
  }

  if (WorkspaceKey === "Stamp")
  {
    return {
      Key,
      Name: Category === "Text" ? `Rich text ${Index}` : `${Category} ${Index}`,
      Kind: Category,
      Blend: "Normal",
      Opacity: 100,
      Visible: true,
      Locked: false,
      Parent: null,
      StampText: Category === "Text" ? "01" : "",
      TextRuns: Category === "Text"
        ? [{ Id: `tr-${Index}`, Text: "01", Font: "DM Sans", Size: 46, Weight: 800, Colour: "#f8fafc" }]
        : [],
      Font: "DM Sans",
      FontSize: 46,
      Tracking: 2,
      ArcBend: 0,
      Shape: Category === "Text" ? "None" : "hexagon",
      Motif: Category === "Text" ? "none" : "hexagon",
      FillEnabled: Category !== "Path",
      FillColour: "#3b82f6",
      FillSource: { Mode: "solid", Colour: "#3b82f6", Angle: 90, Stops: [{ Offset: 0, Colour: "#60a5fa" }, { Offset: 100, Colour: "#1d4ed8" }] },
      StrokeEnabled: true,
      StrokeColour: "#dbeafe",
      StrokeSource: { Mode: "solid", Colour: "#dbeafe" },
      StrokeThickness: 3,
      LineCap: "round",
      LineJoin: "round",
      CornerRadius: 10,
      ClosedPath: true,
      Smoothness: 50,
      CurveVertices: [
        { X: 24, Y: 30, Smooth: false },
        { X: 96, Y: 30, Smooth: false },
        { X: 84, Y: 92, Smooth: true },
        { X: 36, Y: 92, Smooth: true },
      ],
      SvgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="42" fill="#1d4ed8" stroke="#f8fafc" stroke-width="5"/><path d="M38 62 L54 78 L84 44" fill="none" stroke="#f8fafc" stroke-width="7" stroke-linecap="round"/></svg>`,
      Rotation: 0,
      Scale: 88,
      OffsetX: 0,
      OffsetY: 0,
      WidthPx: 88,
      HeightPx: 88,
      Modifiers: [],
      Projection: "Tangent planar",
      PlaceU: 50,
      PlaceV: 50,
      GrazingLimit: 68,
      Feather: 2,
      Emboss: 16,
      Roughness: 28,
      Metallic: 0,
      Channels: DefaultChannels,
      Mask: null,
    };
  }

  const ResolvedKind = Category === "DecalImage" ? "Decal" : Category;
  return {
    Key,
    Name: Category === "Filter" ? `Adjustment ${Index}` : Category === "DecalImage" ? `Image decal ${Index}` : `${ResolvedKind} layer ${Index}`,
    Kind: ResolvedKind,
    DecalSourceMode: Category === "DecalImage" ? "image" : "stamp",
    Blend: Category === "Filter" ? "Overlay" : "Normal",
    Opacity: 100,
    Visible: true,
    Locked: false,
    Parent: null,
    ResolutionOverride: "Inherit",
    FillColour: Category === "Generator" ? "#94a3b8" : Category === "Filter" ? "#60a5fa" : "#3b82f6",
    SecondaryColour: "#111827",
    Roughness: 36,
    Metallic: Category === "Material" ? 60 : 0,
    Height: 8,
    Coat: 25,
    Tiling: 1,
    Triplanar: Category === "Generator",
    GeneratorType: "Edge wear",
    Balance: 45,
    Contrast: 60,
    Grunge: 30,
    StrokeCount: Category === "Paint" ? 1 : 0,
    FilterType: "Levels & contrast",
    FilterExposure: 0,
    FilterContrast: 24,
    FilterSaturation: 0,
    FilterBlur: 0,
    MaterialPreset: "Body finish · slot 0",
    Projection: "Tangent planar",
    DecalScale: 100,
    DecalAngle: 0,
    DepthLimit: 60,
    StampText: Category === "Text" ? "74" : "",
    Font: "DM Sans",
    FontSize: 42,
    Tracking: 2,
    Channels: DefaultChannels,
    Mask: Category === "Generator" ? ConstructFreshMask("smart-edge") : null,
  };
}

export function LayerStack({
  WorkspaceKey,
  PieceName,
  Layers,
  SelectedKey,
  SelectedTarget = "layer",
  SelectedChannelKey = null,
  PickLayer,
  PickLayerChannel,
  ChangeLayers,
  RecordHistory,
  PaintSetResolution = "2048",
  // Material workspace extras
  MaterialSlots = [],
  ActiveMaterialSlotKey = "paint",
  PickMaterialSlot,
  AddMaterialSlot,
  MaterialGenerators = [],
  MaterialVariables = [],
  StartBlankStack,
  OpenContentBrowser = null,
  SlotMaterialsMap = {},
  CopyActivePbrStack = null,
  PastePbrStack = null,
  AddPbrStack = null,
  PbrStackClipboard = null,
})
{
  const [StatusFilter, AssignStatusFilter] = useState("All");
  const [Query, AssignQuery] = useState("");
  const [AddOpen, AssignAddOpen] = useState(false);
  const [RenamingKey, AssignRenamingKey] = useState(null);
  const [RenameDraft, AssignRenameDraft] = useState("");
  const [DragKey, AssignDragKey] = useState(null);
  const [DropTargetKey, AssignDropTargetKey] = useState(null);

  const LayerByKey = useMemo(() => new Map(Layers.map((Each) => [Each.Key, Each])), [Layers]);

  const EffectiveVisible = (Layer) =>
  {
    let Cur = Layer;
    while (Cur)
    {
      if (Cur.Visible === false) return false;
      Cur = Cur.Parent ? LayerByKey.get(Cur.Parent) : null;
    }
    return true;
  };
  const EffectiveLocked = (Layer) =>
  {
    let Cur = Layer;
    while (Cur)
    {
      if (Cur.Locked) return true;
      Cur = Cur.Parent ? LayerByKey.get(Cur.Parent) : null;
    }
    return false;
  };

  const Counts = useMemo(() =>
  {
    let Vis = 0;
    let Hid = 0;
    let Lck = 0;
    for (const Each of Layers)
    {
      if (EffectiveVisible(Each)) Vis++;
      else Hid++;
      if (EffectiveLocked(Each)) Lck++;
    }
    return { Vis, Hid, Lck };
  }, [Layers, LayerByKey]);

  const OrderedRows = useMemo(() =>
  {
    const Needle = Query.trim().toLowerCase();
    const Result = [];
    const AppendEntries = (EnclosingKey, Depth) =>
    {
      for (const Each of Layers)
      {
        if ((Each.Parent || null) !== EnclosingKey) continue;
        const Vis = EffectiveVisible(Each);
        const Lck = EffectiveLocked(Each);
        const PassFilter =
          StatusFilter === "All" ||
          (StatusFilter === "Visible" && Vis) ||
          (StatusFilter === "Hidden" && !Vis) ||
          (StatusFilter === "Locked" && Lck);
        const PassQuery = !Needle || Each.Name.toLowerCase().includes(Needle) || (Each.Kind || "").toLowerCase().includes(Needle);
        const NestedCount = Each.Kind === "Folder" ? Layers.filter((Sub) => Sub.Parent === Each.Key).length : 0;
        if (PassFilter && PassQuery) Result.push({ Layer: Each, Depth, Vis, Lck, NestedCount });
        if (Each.Kind === "Folder" && (Each.Expanded !== false || Needle)) AppendEntries(Each.Key, Depth + 1);
      }
    };
    AppendEntries(null, 0);
    return Result;
  }, [Layers, LayerByKey, StatusFilter, Query]);

  const Selected = Layers.find((Each) => Each.Key === SelectedKey) || Layers[0] || null;
  const SelectedLocked = Selected ? EffectiveLocked(Selected) : false;

  const ApplyChange = (Label, NextLayers, NextPickKey = SelectedKey, NextTarget = SelectedTarget) =>
  {
    ChangeLayers(NextLayers);
    if (NextPickKey !== undefined) PickLayer(NextPickKey, NextTarget);
    RecordHistory?.(Label);
  };

  const AddLayerOfCategory = (Category) =>
  {
    const Fresh = CreateNewLayer(WorkspaceKey, Category, Layers.length + 1);
    if (Selected && Selected.Kind === "Folder" && Category !== "Folder") Fresh.Parent = Selected.Key;
    else if (Selected && Selected.Parent && Category !== "Folder") Fresh.Parent = Selected.Parent;
    const InsertIndex = Selected ? Math.max(0, Layers.findIndex((Each) => Each.Key === Selected.Key)) : 0;
    const Next = [...Layers];
    Next.splice(InsertIndex, 0, Fresh);
    AssignAddOpen(false);
    ApplyChange(`Added ${Fresh.Name}`, Next, Fresh.Key, "layer");
  };

  const ToggleVisible = (Layer) =>
  {
    const Next = Layers.map((Each) => (Each.Key === Layer.Key ? { ...Each, Visible: !Each.Visible } : Each));
    ApplyChange(`${Layer.Visible ? "Hid" : "Showed"} ${Layer.Name}`, Next);
  };

  const ToggleLocked = (Layer) =>
  {
    const Next = Layers.map((Each) => (Each.Key === Layer.Key ? { ...Each, Locked: !Each.Locked } : Each));
    ApplyChange(`${Layer.Locked ? "Unlocked" : "Locked"} ${Layer.Name}`, Next);
  };

  const ToggleExpanded = (Layer) =>
  {
    ChangeLayers(Layers.map((Each) => (Each.Key === Layer.Key ? { ...Each, Expanded: Each.Expanded === false } : Each)));
  };

  const MoveSelected = (Delta) =>
  {
    if (!Selected) return;
    const Index = Layers.findIndex((Each) => Each.Key === Selected.Key);
    const Target = Index + Delta;
    if (Target < 0 || Target >= Layers.length) return;
    const Next = [...Layers];
    const [Item] = Next.splice(Index, 1);
    Next.splice(Target, 0, Item);
    ApplyChange(`Moved ${Selected.Name} ${Delta < 0 ? "up" : "down"}`, Next);
  };

  const DuplicateSelected = () =>
  {
    if (!Selected) return;
    const CopyKey = `${Selected.Key}-copy-${Date.now().toString(36).slice(-3)}`;
    const Clone = JSON.parse(JSON.stringify(Selected));
    Clone.Key = CopyKey;
    Clone.Name = `${Selected.Name} copy`;
    Clone.Locked = false;
    const Index = Layers.findIndex((Each) => Each.Key === Selected.Key);
    const Next = [...Layers];
    Next.splice(Index, 0, Clone);
    ApplyChange(`Duplicated ${Selected.Name}`, Next, CopyKey, "layer");
  };

  const AttachMaskPresetToSelected = (MaskPreset) =>
  {
    const TargetLayer = Selected || Layers[0];
    if (!TargetLayer) return;
    const FreshMask = ConstructFreshMask(MaskPreset);
    const Next = Layers.map((Each) => (Each.Key === TargetLayer.Key ? { ...Each, Mask: FreshMask } : Each));
    AssignAddOpen(false);
    ApplyChange(`Added ${MaskPreset} mask to ${TargetLayer.Name}`, Next, TargetLayer.Key, "mask");
  };

  const ToggleOrInspectMask = () =>
  {
    if (!Selected) return;
    if (Selected.Mask)
    {
      PickLayer(Selected.Key, SelectedTarget === "mask" ? "layer" : "mask");
      return;
    }
    const FreshMask = ConstructFreshMask(WorkspaceKey === "Paint" ? "white" : "field-noise");
    const Next = Layers.map((Each) => (Each.Key === Selected.Key ? { ...Each, Mask: FreshMask } : Each));
    ApplyChange(`Added mask to ${Selected.Name}`, Next, Selected.Key, "mask");
  };

  const DeleteSelected = () =>
  {
    if (!Selected || SelectedLocked) return;
    if (SelectedTarget === "mask" && Selected.Mask)
    {
      const Next = Layers.map((Each) => (Each.Key === Selected.Key ? { ...Each, Mask: null } : Each));
      ApplyChange(`Removed mask from ${Selected.Name}`, Next, Selected.Key, "layer");
      return;
    }
    if (Layers.length <= 1) return;
    const RemovedKeys = new Set([Selected.Key]);
    if (Selected.Kind === "Folder")
    {
      for (const Each of Layers) if (Each.Parent === Selected.Key) RemovedKeys.add(Each.Key);
    }
    const Next = Layers.filter((Each) => !RemovedKeys.has(Each.Key));
    if (!Next.length) return;
    ApplyChange(`Deleted ${Selected.Name}`, Next, Next[0]?.Key || null, "layer");
  };

  const FinishRename = () =>
  {
    if (!RenamingKey) return;
    const Trimmed = RenameDraft.trim();
    if (Trimmed)
    {
      const Next = Layers.map((Each) => (Each.Key === RenamingKey ? { ...Each, Name: Trimmed } : Each));
      ChangeLayers(Next);
      RecordHistory?.(`Renamed layer to ${Trimmed}`);
    }
    AssignRenamingKey(null);
  };

  const AddItems = AddOptionsByWorkspace[WorkspaceKey] || AddOptionsByWorkspace.Paint;
  const MaxLimit = WorkspaceKey === "Material" ? 16 : WorkspaceKey === "Stamp" ? 32 : 64;

  return (
    <div className="ls">
      {/* Material Slot Switcher when in Material workspace */}
      {WorkspaceKey === "Material" && (
        <div className="ls-mat-slots">
          <div className="ls-mat-slots-head">
            <span>MATERIAL SLOTS · {PieceName || "Surface"}</span>
            <div style={{ display: "inline-flex", gap: 4 }}>
              {AddMaterialSlot && (
                <button type="button" className="ls-mini-btn" onClick={AddMaterialSlot} title="Create new clean OpenPBR material slot">
                  <Plus size={11} />New slot
                </button>
              )}
              {OpenContentBrowser && (
                <button type="button" className="ls-mini-btn ls-browse-btn" onClick={() => OpenContentBrowser("Materials")} title="Browse all 168 physical materials in ContentBrowser">
                  <FolderOpen size={11} />Browse
                </button>
              )}
            </div>
          </div>
          <div className="ls-mat-slot-strip" role="listbox" aria-label="Material slots">
            {MaterialSlots.map((Slot) =>
            {
              const Active = Slot.Id === ActiveMaterialSlotKey;
              const CompiledSlotMat = SlotMaterialsMap?.[Slot.Id] || null;
              return (
                <button
                  key={Slot.Id}
                  type="button"
                  role="option"
                  aria-selected={Active}
                  className={"ls-mat-slot-chip" + (Active ? " on" : "")}
                  onClick={() => PickMaterialSlot?.(Slot.Id)}
                >
                  {CompiledSlotMat ? (
                    <CompiledMaterialThumb Params={CompiledSlotMat} Size={15} Alt={Slot.Name} />
                  ) : (
                    <i style={{ background: Slot.Start?.albedo || "#3b82f6" }} />
                  )}
                  <span>{Slot.Name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Header bar */}
      <div className="ls-head">
        <div className="ls-title">
          <strong>{WorkspaceKey === "Material" ? "Material stack" : WorkspaceKey === "Stamp" ? "Components" : "Layers"}</strong>
          <small>{Layers.length} / {MaxLimit}</small>
        </div>
        <div className="ls-head-btns">
          {StartBlankStack && (
            <button
              type="button"
              className="ls-icon-btn"
              title="Reset to a clean single-layer blank stack"
              aria-label="New blank stack"
              onClick={StartBlankStack}
            >
              <FilePlus2 size={13} />
            </button>
          )}
          <button
            type="button"
            className="ls-icon-btn"
            title="New group folder"
            aria-label="New folder"
            onClick={() => AddLayerOfCategory("Folder")}
          >
            <FolderPlus size={14} />
          </button>
          <div className="ls-add-wrap">
            <button
              type="button"
              className={"ls-add-btn" + (AddOpen ? " open" : "")}
              aria-haspopup="menu"
              aria-expanded={AddOpen}
              aria-label="Add layer"
              onClick={() => AssignAddOpen((O) => !O)}
            >
              <Plus size={13} />
              <span>Add</span>
              <ChevronDown size={11} />
            </button>
            {AddOpen && (
              <div className="ls-add-menu" role="menu">
                {AddItems.map((Entry) =>
                {
                  const Sym = Entry.Symbol;
                  return (
                    <button
                      key={Entry.Category}
                      type="button"
                      role="menuitem"
                      onClick={() => (Entry.MaskPreset ? AttachMaskPresetToSelected(Entry.MaskPreset) : AddLayerOfCategory(Entry.Category))}
                    >
                      <span className="ls-add-sym"><Sym size={13} /></span>
                      <span>
                        <strong>{Entry.Label}</strong>
                        <small>{Entry.Hint}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full PBR LayerStack Copy / Paste / +Add Strip (Material & Paint Workspaces) */}
      {(WorkspaceKey === "Material" || WorkspaceKey === "Paint") && (CopyActivePbrStack || AddPbrStack || PastePbrStack) && (
        <div
          className="ls-pbr-stack-bar"
          role="group"
          aria-label="Full PBR LayerStack operations"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 4,
            padding: "5px 10px",
            borderBottom: "1px solid rgba(148, 163, 184, 0.12)",
            background: "rgba(15, 23, 42, 0.36)",
          }}
        >
          {CopyActivePbrStack && (
            <button
              type="button"
              className="ls-mini-btn ls-copy-pbr-stack"
              title="Copy full multi-layer OpenPBR LayerStack"
              onClick={() => CopyActivePbrStack()}
            >
              <Copy size={10} />
              <span>Copy PBR Stack</span>
            </button>
          )}
          {PbrStackClipboard && PastePbrStack && (
            <button
              type="button"
              className="ls-mini-btn ls-paste-pbr-stack"
              title={`Replace stack with copied "${PbrStackClipboard.MaterialName}" (${PbrStackClipboard.LayerCount} layers)`}
              onClick={() => PastePbrStack()}
            >
              <LayersIcon size={10} />
              <span>Paste ({PbrStackClipboard.MaterialName})</span>
            </button>
          )}
          {AddPbrStack && (
            <button
              type="button"
              className="ls-mini-btn ls-add-pbr-stack"
              title={
                PbrStackClipboard
                  ? `Non-destructively +Add copied "${PbrStackClipboard.MaterialName}" PBR LayerStack`
                  : "Open ContentBrowser to +Add a full PBR LayerStack"
              }
              onClick={() => (PbrStackClipboard ? AddPbrStack() : OpenContentBrowser?.("Materials"))}
            >
              <Plus size={10} />
              <span>{PbrStackClipboard ? `+ Add PBR Stack (${PbrStackClipboard.LayerCount})` : "+ Add PBR Stack"}</span>
            </button>
          )}
        </div>
      )}

      {/* Stat filter tiles */}
      <div className="ls-stats" role="group" aria-label="Filter layers by status">
        {[
          { Key: "Visible", Label: "Visible", Num: Counts.Vis },
          { Key: "Hidden", Label: "Hidden", Num: Counts.Hid },
          { Key: "Locked", Label: "Locked", Num: Counts.Lck },
        ].map((Tile) =>
        {
          const Active = StatusFilter === Tile.Key;
          return (
            <button
              key={Tile.Key}
              type="button"
              className={"ls-stat" + (Active ? " active" : "")}
              aria-pressed={Active}
              onClick={() => AssignStatusFilter((Cur) => (Cur === Tile.Key ? "All" : Tile.Key))}
            >
              <strong>{Tile.Num}</strong>
              <small>{Tile.Label}</small>
            </button>
          );
        })}
      </div>

      {/* Search */}
      <label className="ls-search">
        <Search size={13} />
        <input
          value={Query}
          onChange={(Event) => AssignQuery(Event.target.value)}
          placeholder={`Filter ${WorkspaceKey.toLowerCase()} stack…`}
          aria-label="Filter layers"
        />
        {Query && <button type="button" onClick={() => AssignQuery("")} aria-label="Clear layer search">×</button>}
      </label>

      <div className="ls-order-bar">
        <span>{WorkspaceKey === "Material" ? "OUTSIDE → INSIDE" : "TOP → BOTTOM"}</span>
        <span>{OrderedRows.length} shown</span>
      </div>

      {/* Stack rows */}
      <div className="ls-list" role="tree" aria-label={WorkspaceKey + " layers"}>
        {OrderedRows.map(({ Layer, Depth, Vis, Lck, NestedCount }) =>
        {
          const LayerSelected = SelectedKey === Layer.Key && SelectedTarget === "layer";
          const MaskSelected = SelectedKey === Layer.Key && SelectedTarget === "mask";
          const RowSelected = SelectedKey === Layer.Key && SelectedTarget !== "ground";
          const EnabledChKeys = Layer.Channels ? Object.entries(Layer.Channels).filter(([, V]) => V).map(([K]) => K) : [];
          const ModCount = Array.isArray(Layer.Modifiers) ? Layer.Modifiers.filter((M) => M.Enabled !== false).length : 0;

          return (
            <div key={Layer.Key} className="ls-row-wrap" style={{ "--depth": Depth }}>
              <div
                role="treeitem"
                aria-selected={RowSelected}
                draggable={!RenamingKey}
                onDragStart={() => AssignDragKey(Layer.Key)}
                onDragOver={(Event) => { Event.preventDefault(); if (DragKey && DragKey !== Layer.Key) AssignDropTargetKey(Layer.Key); }}
                onDragLeave={() => { if (DropTargetKey === Layer.Key) AssignDropTargetKey(null); }}
                onDragEnd={() => { AssignDragKey(null); AssignDropTargetKey(null); }}
                onDrop={(Event) =>
                {
                  Event.preventDefault();
                  if (!DragKey || DragKey === Layer.Key) return;
                  const Source = LayerByKey.get(DragKey);
                  if (!Source) return;
                  if (Layer.Kind === "Folder" && Source.Kind !== "Folder")
                  {
                    const Next = Layers.map((Each) => (Each.Key === Source.Key ? { ...Each, Parent: Layer.Key } : Each.Key === Layer.Key ? { ...Each, Expanded: true } : Each));
                    ApplyChange(`Grouped ${Source.Name} into ${Layer.Name}`, Next, Source.Key, "layer");
                  }
                  else
                  {
                    const CopyList = Layers.filter((Each) => Each.Key !== Source.Key);
                    const TargetIdx = CopyList.findIndex((Each) => Each.Key === Layer.Key);
                    CopyList.splice(Math.max(0, TargetIdx), 0, { ...Source, Parent: Layer.Parent || null });
                    ApplyChange(`Reordered ${Source.Name}`, CopyList, Source.Key, "layer");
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
                  className={"ls-main" + (LayerSelected ? " target" : "")}
                  onClick={() => PickLayer(Layer.Key, "layer")}
                  onDoubleClick={() => { if (!Lck) { AssignRenamingKey(Layer.Key); AssignRenameDraft(Layer.Name); } }}
                >
                  <span className={"ls-thumb-box" + (LayerSelected ? " active" : "")}>
                    <LayerSwatch WorkspaceKey={WorkspaceKey} Layer={Layer} Generators={MaterialGenerators} Size={34} />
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
                        ? `Group · ${NestedCount} · ${Layer.Opacity}%`
                        : `${Layer.Kind} · ${Layer.Opacity}%${EnabledChKeys.length ? ` · ${EnabledChKeys.length}ch` : ""}${Layer.ResolutionOverride && Layer.ResolutionOverride !== "Inherit" ? ` · ${Layer.ResolutionOverride}²` : ""}${ModCount ? ` · ${ModCount} mod` : ""}`}
                    </small>
                  </span>
                </button>

                {Layer.Mask && (
                  <button
                    type="button"
                    className={"ls-mask-chip" + (MaskSelected ? " active" : "")}
                    title={`Inspect ${Layer.Name} mask (${Layer.Mask.Mode})`}
                    aria-label={`Inspect ${Layer.Name} mask`}
                    aria-pressed={MaskSelected}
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
            </div>
          );
        })}
        {!OrderedRows.length && <p className="ls-empty">No layers match the current filter.</p>}
      </div>

      {/* Bottom toolbar */}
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
          title={Selected?.Mask ? "Toggle layer / mask inspector" : "Add non-destructive mask"}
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

      {/* Clickable Layer 0 / Shared Variables / Document Ground row */}
      <button
        type="button"
        className={"ls-base clickable" + (SelectedTarget === "ground" ? " on" : "")}
        onClick={() => PickLayer(Selected?.Key || Layers[0]?.Key || null, SelectedTarget === "ground" ? "layer" : "ground")}
      >
        {WorkspaceKey === "Material" ? <Diamond size={11} /> : <Lock size={11} />}
        <span>
          {WorkspaceKey === "Material"
            ? `Shared variables & fields`
            : WorkspaceKey === "Pattern"
              ? `Layer 0 · Ground & seamless tile`
              : WorkspaceKey === "Stamp"
                ? `Canvas · Bounds & 3D projection`
                : `Texture set & resolution settings`}
        </span>
        <small>
          {WorkspaceKey === "Material"
            ? `${MaterialVariables.length} var · ${MaterialGenerators.length} gen`
            : WorkspaceKey === "Pattern"
              ? "Wrap XY"
              : WorkspaceKey === "Stamp"
                ? "Alpha · UV"
                : `${PaintSetResolution || "2048"}² · AO`}
        </small>
      </button>
    </div>
  );
}

// ============================================================================================================================================
//  BAKE PROJECT LEFT DOCK STACK (Modular Surface & Volume Baking left panel)
// ============================================================================================================================================

export function BakeProjectStack({
  PieceName,
  SelectedOutputId,
  SelectOutput,
  EnabledOutputs = {},
  ToggleOutputEnabled,
  AssignQuickOutputSet,
  BakeMode = "surface",
  AssignBakeMode,
  LowSubTargets = [],
  ToggleLowSubTarget,
  OpenWorkspace,
})
{
  const LowFileRef = useRef(null);
  const HighFileRef = useRef(null);
  const [ImportedLowLabel, AssignImportedLowLabel] = useState("");
  const [ImportedHighLabel, AssignImportedHighLabel] = useState("");

  const EnabledCount = BakeOutputFlatList.filter((O) => EnabledOutputs[O.Id] !== false).length;

  return (
    <div className="ls bk-left">
      <input
        ref={LowFileRef}
        type="file"
        accept=".obj,.glb,.gltf,.ply"
        hidden
        aria-label="Import low UV target"
        onChange={(E) => { const F = E.target.files?.[0]; if (F) AssignImportedLowLabel(F.name); }}
      />
      <input
        ref={HighFileRef}
        type="file"
        accept=".obj,.glb,.gltf,.ply,.stl"
        hidden
        aria-label="Import high detail source"
        onChange={(E) => { const F = E.target.files?.[0]; if (F) AssignImportedHighLabel(F.name); }}
      />

      {/* Mode switch: Surface targets | Material patch | Volume SDF */}
      <div className="bk-left-modes" role="tablist" aria-label="Bake workflow mode">
        {[
          { Key: "surface", Label: "Surface maps" },
          { Key: "patch", Label: "Material patch" },
          { Key: "volume", Label: "Volume SDF" },
        ].map((Tab) => (
          <button
            key={Tab.Key}
            type="button"
            role="tab"
            aria-selected={BakeMode === Tab.Key}
            className={BakeMode === Tab.Key ? "on" : ""}
            onClick={() =>
            {
              AssignBakeMode?.(Tab.Key);
              if (Tab.Key === "volume") SelectOutput?.("volumeSdf");
              else if (Tab.Key === "patch") SelectOutput?.("albedo");
            }}
          >
            {Tab.Label}
          </button>
        ))}
      </div>

      <div className="bk-left-scroll">
        {/* Source Geometry panels */}
        {BakeMode !== "patch" && (
          <div className="bk-geo-group">
            <div className="bk-geo-box">
              <div className="bk-geo-head">
                <span><i className="dot blue" />Low UV targets</span>
                <small>UV0 present</small>
              </div>
              <div className="bk-subtarget-list">
                {LowSubTargets.map((Sub) => (
                  <button
                    key={Sub.Id}
                    type="button"
                    className={"bk-subtarget" + (Sub.Checked ? " on" : "")}
                    aria-pressed={Sub.Checked}
                    onClick={() => ToggleLowSubTarget?.(Sub.Id)}
                  >
                    <span className="bk-chk">{Sub.Checked && <Check size={10} />}</span>
                    <span className="bk-sub-name">{Sub.Name}</span>
                    <small>{Sub.Tris}</small>
                  </button>
                ))}
              </div>
              <button type="button" className="bk-import-btn" onClick={() => LowFileRef.current?.click()}>
                <Upload size={11} />
                <span>{ImportedLowLabel || `Import low (${PieceName || "OBJ / GLB"})`}</span>
              </button>
            </div>

            <div className="bk-geo-box">
              <div className="bk-geo-head">
                <span><i className="dot silver" />High detail source</span>
                <small>_high / _low</small>
              </div>
              <div className="bk-high-stat">
                <Box size={14} />
                <div>
                  <strong>1 420 000 tris</strong>
                  <small>{ImportedHighLabel || `${PieceName || "Sculpt"}_high.glb · BVH ready`}</small>
                </div>
              </div>
              <button type="button" className="bk-import-btn" onClick={() => HighFileRef.current?.click()}>
                <Upload size={11} />
                <span>Import high source (.obj / .stl)</span>
              </button>
            </div>
          </div>
        )}

        {/* Quick selection chips */}
        <div className="bk-quick-head">
          <span>OUTPUT MAPS ({EnabledCount} / {BakeOutputFlatList.length})</span>
        </div>
        <div className="bk-quick-strip">
          <button type="button" onClick={() => AssignQuickOutputSet?.(["tangentNormal", "ao", "curvature", "height", "albedo"])}>PBR set</button>
          <button type="button" onClick={() => AssignQuickOutputSet?.(["ao", "cavity", "curvature", "edgeWear", "topDown", "thickness"])}>Wear masks</button>
          <button type="button" onClick={() => AssignQuickOutputSet?.(["tangentNormal", "worldNormal", "bentNormal", "bevelNormal"])}>Normals</button>
          <button type="button" onClick={() => AssignQuickOutputSet?.(BakeOutputFlatList.map((O) => O.Id))}>All 18</button>
        </div>

        {/* Grouped 2-column 18-output visual swatch grid */}
        {BakeOutputGroups.map((Group) => (
          <div key={Group.GroupKey} className="bk-out-section">
            <div className="bk-out-caption">{Group.Label}</div>
            <div className="bk-out-grid">
              {Group.Outputs.map((Out) =>
              {
                const Checked = EnabledOutputs[Out.Id] !== false;
                const Active = SelectedOutputId === Out.Id;
                const PreviewUrl = ConstructBakeOutputPreviewUrl(Out.Id, {}, 48);
                return (
                  <div
                    key={Out.Id}
                    className={"bk-out-tile" + (Active ? " selected" : "") + (!Checked ? " muted" : "")}
                    onClick={() => SelectOutput?.(Out.Id)}
                    role="button"
                    tabIndex={0}
                    aria-label={`Inspect ${Out.Label}`}
                    onKeyDown={(E) => { if (E.key === "Enter" || E.key === " ") { E.preventDefault(); SelectOutput?.(Out.Id); } }}
                  >
                    <div className="bk-out-thumb-row">
                      <img src={PreviewUrl} alt="" width={34} height={34} />
                      <button
                        type="button"
                        className={"bk-out-check" + (Checked ? " on" : "")}
                        aria-label={`Include ${Out.Label} in bake`}
                        aria-pressed={Checked}
                        onClick={(E) => { E.stopPropagation(); ToggleOutputEnabled?.(Out.Id); }}
                      >
                        {Checked && <Check size={10} />}
                      </button>
                    </div>
                    <strong>{Out.Short}</strong>
                    <small>{Out.Note}</small>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {OpenWorkspace && (
        <button type="button" className="ls-base clickable" onClick={() => OpenWorkspace("Paint")}>
          <Send size={11} />
          <span>Publish maps to Paint Layer 0</span>
          <small>{EnabledCount} active</small>
        </button>
      )}
    </div>
  );
}
