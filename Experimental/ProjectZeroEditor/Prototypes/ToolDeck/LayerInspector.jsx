//============================================================================================================================================
//                                                            LAYERINSPECTOR.JSX
//============================================================================================================================================
// 🧩 Modular Layer Inspector for Paint, Pattern, and Stamp workspaces:
//   • Paint (5 tabs): Layer, 19-Channel OpenPBR routing, Brush Engine + Hermite FalloffCurve, 5-Mode Smart Mask, and Stroke History.
//   • Pattern (4 modular tabs + Layer 0 Ground): Shape & Fill (18 primitives, editable Bézier/Spline vertices + SVG path d, interactive
//     clickable N×N Loom Interlace matrix, 2D Point/Linear/Radial Fill & Stroke colour sources, Tile alignment), Non-Destructive Modifiers
//     (Grid/Hex/Brick, Radial Rings, Mirror, Seeded Scale, Inset Echo, Scatter, Spatial Wave, Edge Distress + Expand to Editable Layers),
//     Surface & Stitch (19-channel OpenPBR + Finish propagation + Stitch overlay + Global Swatch Remapper), and Non-Destructive Mask.
//   • Stamp (4 modular tabs): Component (Multi-run Rich Text + curved baseline arc, 18 Vector shapes, Spline Path, validated SVG markup,
//     6-way Canvas Alignment), Non-Destructive Modifiers & Array, OpenPBR Emboss/Foil Channels & 3D Decal Projection, and Grunge Mask.

import React, { useEffect, useMemo, useState } from "react";
import {
  Layers as LayersIcon, SlidersHorizontal, Paintbrush, CircleDashed, History as HistoryIcon, Shapes, Type,
  Plus, Trash2, Sparkles, RotateCcw, Orbit, AlignStartVertical, AlignCenterVertical, AlignEndVertical,
  AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal, Spline, ArrowUpRight, Copy,
} from "lucide-react";
import { Fields, Slide, Flip, Pick, Drop, Tint, Entry } from "./Fields.jsx";
import {
  PropertyGroup, MetricTrio, SectionTabs, FilterSelect, ChannelSelector, FalloffCurve, OperationRow, MultiStopStrip,
} from "./InspectorControls.jsx";
import {
  BlendModes, LayerSwatch, PatternMotifSvg, StampGraphicSvg,
  MotifPrimitiveRegistry, LoomDraftSeeds, SurfaceFinishProfiles, NonDestructiveModifierRegistry,
} from "./PatternStampPreview.jsx";
import "./LayerInspector.css";

const PaintOpenPbrChannels = [
  { Key: "colour", Label: "Surface Colour", Sub: "Diffuse sRGB" },
  { Key: "roughness", Label: "Roughness", Sub: "Microfacet scalar" },
  { Key: "metallic", Label: "Metallic", Sub: "Conductor weight" },
  { Key: "height", Label: "Height / Relief", Sub: "Bump displacement" },
  { Key: "normal", Label: "Normal", Sub: "Tangent slope" },
  { Key: "ao", Label: "Occlusion", Sub: "Micro-cavity AO" },
  { Key: "opacity", Label: "Opacity", Sub: "Layer cutout" },
  { Key: "coat", Label: "Clearcoat", Sub: "Topcoat weight" },
  { Key: "coatRoughness", Label: "Coat Roughness", Sub: "Topcoat gloss" },
  { Key: "sheen", Label: "Sheen", Sub: "Cloth grazing" },
  { Key: "sheenColour", Label: "Sheen Tint", Sub: "Grazing colour" },
  { Key: "anisotropy", Label: "Anisotropy", Sub: "Brushed grain" },
  { Key: "anisoAngle", Label: "Anisotropy Angle", Sub: "Brush direction" },
  { Key: "iridescence", Label: "Iridescence", Sub: "Thin-film shift" },
  { Key: "transmission", Label: "Transmission", Sub: "Refraction" },
  { Key: "thickness", Label: "Thickness", Sub: "Subsurface depth" },
  { Key: "specular", Label: "Specular", Sub: "Dielectric F0" },
  { Key: "emissive", Label: "Emissive", Sub: "HDR luminance" },
  { Key: "emissiveStrength", Label: "Emissive Nits", Sub: "Self-glow gain" },
];

const BrushPresets = [
  { Key: "hard-round", Label: "Hard Round", Sub: "Crisp stencil edge", Size: 28, Hardness: 92, StrokeRate: 100, Spacing: 10 },
  { Key: "soft-air", Label: "Soft Airbrush", Sub: "Feathered gradient", Size: 54, Hardness: 18, StrokeRate: 55, Spacing: 14 },
  { Key: "chisel-flat", Label: "Chisel Flat", Sub: "Calligraphic rally stripe", Size: 34, Hardness: 84, StrokeRate: 90, Spacing: 8 },
  { Key: "charcoal", Label: "Charcoal Grain", Sub: "Dry tooth breakup", Size: 42, Hardness: 48, StrokeRate: 68, Spacing: 18 },
  { Key: "splatter", Label: "Road Mud Splatter", Sub: "Scattered droplets", Size: 64, Hardness: 76, StrokeRate: 80, Spacing: 38 },
  { Key: "weld-bead", Label: "Weld Bead Relief", Sub: "Positive height ridge", Size: 22, Hardness: 70, StrokeRate: 95, Spacing: 24 },
];

const EmbeddedMaterials = [
  { Key: "Body finish · slot 0", Label: "Body finish · slot 0", Sub: "Linked Material workspace", Colour: "#1d3c78", Rough: 16, Metal: 68, Coat: 92 },
  { Key: "Painted alloy", Label: "Painted alloy", Sub: "Satin automotive", Colour: "#3b82f6", Rough: 28, Metal: 45, Coat: 60 },
  { Key: "Brushed structural steel", Label: "Brushed structural steel", Sub: "Raw conductor", Colour: "#94a3b8", Rough: 32, Metal: 100, Coat: 0 },
  { Key: "Anodized titanium", Label: "Anodized titanium", Sub: "Satin aerospace", Colour: "#56637a", Rough: 30, Metal: 95, Coat: 15 },
  { Key: "Cabin Alcantara", Label: "Cabin Alcantara", Sub: "Matte microfibre", Colour: "#33302c", Rough: 88, Metal: 0, Coat: 0 },
];

const SmartGenerators = [
  { Key: "Edge wear", Label: "Edge Wear", Sub: "Curvature + grunge abrasion" },
  { Key: "Dirt · splashes", Label: "Lower Dirt & Splashes", Sub: "AO + ground proximity" },
  { Key: "Cavity dust", Label: "Cavity Dust", Sub: "Ambient occlusion crevices" },
  { Key: "Sun bleach", Label: "Top-Down Sun Fade", Sub: "+Y directional exposure" },
  { Key: "Rain streaks", Label: "Vertical Rain Streaks", Sub: "Gravity drip trails" },
  { Key: "Oxidation", Label: "Surface Oxidation", Sub: "Cellular patina" },
];

const TabsByWorkspace = {
  Paint: [
    { Key: "Layer", Label: "Layer", Symbol: LayersIcon },
    { Key: "Channels", Label: "Channels", Symbol: SlidersHorizontal },
    { Key: "Brush", Label: "Brush", Symbol: Paintbrush },
    { Key: "Mask", Label: "Mask", Symbol: CircleDashed },
    { Key: "History", Label: "History", Symbol: HistoryIcon },
  ],
  Pattern: [
    { Key: "Shape", Label: "Shape", Symbol: Shapes },
    { Key: "Modifiers", Label: "Modifiers", Symbol: Orbit },
    { Key: "Channels", Label: "Surface", Symbol: SlidersHorizontal },
    { Key: "Mask", Label: "Mask", Symbol: CircleDashed },
  ],
  Stamp: [
    { Key: "Component", Label: "Component", Symbol: Type },
    { Key: "Modifiers", Label: "Modifiers", Symbol: Orbit },
    { Key: "Channels", Label: "Channels", Symbol: SlidersHorizontal },
    { Key: "Mask", Label: "Mask", Symbol: CircleDashed },
  ],
};

function PrimitiveSeedVertices(ShapeKey)
{
  switch (ShapeKey)
  {
    case "triangle":
      return [{ X: 60, Y: 16, Smooth: false }, { X: 102, Y: 94, Smooth: false }, { X: 18, Y: 94, Smooth: false }];
    case "diamond":
      return [{ X: 60, Y: 14, Smooth: false }, { X: 104, Y: 60, Smooth: false }, { X: 60, Y: 106, Smooth: false }, { X: 16, Y: 60, Smooth: false }];
    case "square":
    case "roundedRect":
      return [{ X: 20, Y: 20, Smooth: false }, { X: 100, Y: 20, Smooth: false }, { X: 100, Y: 100, Smooth: false }, { X: 20, Y: 100, Smooth: false }];
    default:
      return [{ X: 60, Y: 16, Smooth: true }, { X: 102, Y: 60, Smooth: true }, { X: 60, Y: 104, Smooth: true }, { X: 18, Y: 60, Smooth: true }];
  }
}

export function LayerInspector({
  Workspace,
  WorkspaceKey: ExplicitWorkspaceKey,
  Piece,
  Layers = [],
  Selected = null,
  Layer: ExplicitLayer = null,
  SelectedTarget = "layer",
  PickTarget,
  PickLayer,
  UpdateLayer,
  ChangeLayers,
  RecordHistory,
  ResetStack,
  History = [],
  JumpHistory,
  RevertHistory,
  ReadTool,
  WriteTool,
  OpenWorkspace,
})
{
  const WorkspaceKey = ExplicitWorkspaceKey || Workspace?.Key || "Paint";
  const Layer = Selected || ExplicitLayer;
  const Tabs = TabsByWorkspace[WorkspaceKey] || TabsByWorkspace.Paint;
  const [Tab, AssignTab] = useState(Tabs[0].Key);
  const [TileMode, AssignTileMode] = useState("3x3");
  const [ChannelInspect, AssignChannelInspect] = useState("composite");
  const [StampBgMode, AssignStampBgMode] = useState("surface");
  const [GroundSpec, AssignGroundSpec] = useState({ Colour: "#10141d", WrapAxes: "XY Seamless", TileRes: "2048" });
  const [BrushPreset, AssignBrushPreset] = useState("chisel-flat");
  const [BrushCurve, AssignBrushCurve] = useState([[0, 0], [0.32, 0.22], [0.72, 0.84], [1, 1]]);
  const [LocalBrush, AssignLocalBrush] = useState({
    size: 34, hardness: 80, flow: 90, spacing: 12, jitter: 4, angle: 0, lazy: true, lazyRadius: 24, sym: "Off",
  });

  useEffect(() =>
  {
    AssignTab(Tabs[0].Key);
    AssignChannelInspect("composite");
  }, [WorkspaceKey]);

  useEffect(() =>
  {
    if (SelectedTarget === "mask") AssignTab("Mask");
    else if (Tab === "Mask" && SelectedTarget === "layer") AssignTab(Tabs[0].Key);
  }, [SelectedTarget, Layer?.Key]);

  // Unique colours across all Pattern/Stamp layers for 1-click document-wide swatch recolouring
  const DocumentColours = useMemo(() =>
  {
    const Found = new Set();
    for (const EntryLayer of Layers)
    {
      if (!EntryLayer || EntryLayer.Kind === "Folder") continue;
      for (const Key of ["FillColour", "StrokeColour", "WarpColour", "WeftColour"])
      {
        const Hex = EntryLayer[Key];
        if (typeof Hex === "string" && Hex.startsWith("#") && Hex.length >= 4) Found.add(Hex.toLowerCase());
      }
    }
    return [...Found].slice(0, 10);
  }, [Layers]);

  if (!Layer)
  {
    return (
      <div className="li-empty">
        <LayersIcon size={22} strokeWidth={1.3} />
        <p>Select a layer in the stack to inspect its modular geometry, modifiers, OpenPBR channels, or mask.</p>
      </div>
    );
  }

  const PatchLayer = (Patch, Note = null) =>
  {
    if (UpdateLayer)
    {
      UpdateLayer(Layer.Key, Patch);
      return;
    }
    if (ChangeLayers)
    {
      const Next = Layers.map((Each) => (Each.Key === Layer.Key ? { ...Each, ...Patch } : Each));
      ChangeLayers(Next);
      if (Note && RecordHistory) RecordHistory(Note);
    }
  };

  const ReplaceDocumentStack = (NextLayers, Note) =>
  {
    if (ChangeLayers)
    {
      ChangeLayers(NextLayers);
      RecordHistory?.(Note);
    }
  };

  const SelectTarget = (Target) =>
  {
    if (PickTarget) PickTarget(Target);
    else if (PickLayer) PickLayer(Layer.Key, Target);
  };

  const PatchMask = (Patch) =>
  {
    const Seed = Layer.Mask || {
      Mode: WorkspaceKey === "Paint" ? "Generator" : "Noise",
      Generator: "Curvature",
      Procedural: "Perlin FBM",
      PickedTint: "#3b82f6",
      Tolerance: 24,
      Balance: 50,
      Threshold: 35,
      Softness: 28,
      Frequency: 6,
      Seed: 17,
      Contrast: 55,
      Blur: 1,
      Invert: false,
      Strokes: 0,
    };
    PatchLayer({ Mask: { ...Seed, ...Patch } });
  };

  const ReadLayer = (Key, Start) => (Layer[Key] !== undefined ? Layer[Key] : Start);
  const WriteLayer = (Key, Next) => PatchLayer({ [Key]: Next });

  const ReadMask = (Key, Start) => (Layer.Mask && Layer.Mask[Key] !== undefined ? Layer.Mask[Key] : Start);
  const WriteMask = (Key, Next) => PatchMask({ [Key]: Next });

  const ReadBrush = (Key, Start) =>
  {
    if (ReadTool)
    {
      const External = ReadTool(Key, undefined);
      if (External !== undefined) return External;
    }
    return LocalBrush[Key] !== undefined ? LocalBrush[Key] : Start;
  };
  const WriteBrush = (Key, Next) =>
  {
    AssignLocalBrush((Prev) => ({ ...Prev, [Key]: Next }));
    if (WriteTool) WriteTool(Key, Next);
  };

  const ActiveChannelKeys = Object.entries(Layer.Channels || {})
    .filter(([, Enabled]) => Boolean(Enabled))
    .map(([Key]) => Key);

  const AssignChannelKeys = (NextKeys) =>
  {
    const Updated = {};
    PaintOpenPbrChannels.forEach((Ch) => { Updated[Ch.Key] = NextKeys.includes(Ch.Key); });
    PatchLayer({ Channels: Updated }, `${Layer.Name}: ${NextKeys.length} OpenPBR channels`);
  };

  const NestedCount = Layer.Kind === "Folder" ? Layers.filter((Each) => Each.Parent === Layer.Key).length : 0;
  const Modifiers = Array.isArray(Layer.Modifiers) ? Layer.Modifiers : [];

  const AddModifier = (ModType) =>
  {
    const Def = NonDestructiveModifierRegistry.find((M) => M.Key === ModType);
    if (!Def) return;
    const Fresh = {
      Id: `mod-${Date.now().toString(36).slice(-4)}`,
      Type: ModType,
      Enabled: true,
      ...Def.DefaultParams,
    };
    PatchLayer({ Modifiers: [...Modifiers, Fresh] }, `Added ${Def.Label}`);
  };

  const PatchModifier = (ModId, Patch) =>
  {
    PatchLayer({
      Modifiers: Modifiers.map((M) => (M.Id === ModId ? { ...M, ...Patch } : M)),
    });
  };

  const RemoveModifier = (ModId) =>
  {
    PatchLayer({ Modifiers: Modifiers.filter((M) => M.Id !== ModId) });
  };

  // Bakes non-destructive grid/radial modifier copies into individual editable layers in the LayerStack!
  const ExpandArrayToEditableLayers = () =>
  {
    if (!ChangeLayers || !Modifiers.length) return;
    const GridMod = Modifiers.find((M) => M.Enabled !== false && M.Type === "array-grid");
    const RadMod = Modifiers.find((M) => M.Enabled !== false && M.Type === "array-radial");
    const Copies = [];
    if (RadMod)
    {
      const Count = Math.min(12, Math.max(2, Number(RadMod.Count || 6)));
      const Radius = Number(RadMod.Radius || 34);
      for (let At = 0; At < Count; At++)
      {
        const Deg = (360 * At) / Count;
        const Rad = ((Deg - 90) * Math.PI) / 180;
        const Cx = Math.round(60 + Math.cos(Rad) * Radius);
        const Cy = Math.round(60 + Math.sin(Rad) * Radius);
        const CopyLayer = JSON.parse(JSON.stringify(Layer));
        CopyLayer.Key = `${Layer.Key}-exp-${At}-${Date.now().toString(36).slice(-2)}`;
        CopyLayer.Name = `${Layer.Name} #${At + 1}`;
        CopyLayer.Modifiers = Modifiers.filter((M) => M.Id !== RadMod.Id);
        if (WorkspaceKey === "Pattern") { CopyLayer.PosX = Cx; CopyLayer.PosY = Cy; }
        else { CopyLayer.OffsetX = (Cx - 60) * 2; CopyLayer.OffsetY = (Cy - 60) * 2; }
        if (RadMod.RotateCopies !== false) CopyLayer.Rotation = Math.round((Layer.Rotation || 0) + Deg);
        Copies.push(CopyLayer);
      }
    }
    else if (GridMod)
    {
      const Cols = Math.min(4, Math.max(1, Number(GridMod.Columns || 2)));
      const Rows = Math.min(4, Math.max(1, Number(GridMod.Rows || 2)));
      let Idx = 1;
      for (let R = 0; R < Rows; R++)
      {
        for (let C = 0; C < Cols; C++)
        {
          const Cx = Math.round(((C + 0.5) / Cols) * 120);
          const Cy = Math.round(((R + 0.5) / Rows) * 120);
          const CopyLayer = JSON.parse(JSON.stringify(Layer));
          CopyLayer.Key = `${Layer.Key}-exp-${Idx}-${Date.now().toString(36).slice(-2)}`;
          CopyLayer.Name = `${Layer.Name} ${R + 1}·${C + 1}`;
          CopyLayer.Modifiers = Modifiers.filter((M) => M.Id !== GridMod.Id);
          CopyLayer.Scale = Math.max(18, Math.round((Layer.Scale || 85) / Math.max(Cols, Rows) * 1.25));
          if (WorkspaceKey === "Pattern") { CopyLayer.PosX = Cx; CopyLayer.PosY = Cy; }
          else { CopyLayer.OffsetX = (Cx - 60) * 2; CopyLayer.OffsetY = (Cy - 60) * 2; }
          Copies.push(CopyLayer);
          Idx++;
        }
      }
    }
    if (!Copies.length) return;
    const AtIdx = Layers.findIndex((L) => L.Key === Layer.Key);
    const Next = [...Layers];
    Next.splice(AtIdx, 1, ...Copies);
    ReplaceDocumentStack(Next, `Expanded ${Layer.Name} into ${Copies.length} editable layers`);
    PickLayer?.(Copies[0].Key, "layer");
  };

  const AlignLayerInCanvas = (Direction) =>
  {
    if (WorkspaceKey === "Pattern")
    {
      if (Direction === "left") PatchLayer({ PosX: 24 });
      if (Direction === "centerX") PatchLayer({ PosX: 60 });
      if (Direction === "right") PatchLayer({ PosX: 96 });
      if (Direction === "top") PatchLayer({ PosY: 24 });
      if (Direction === "centerY") PatchLayer({ PosY: 60 });
      if (Direction === "bottom") PatchLayer({ PosY: 96 });
    }
    else
    {
      if (Direction === "left") PatchLayer({ OffsetX: -64 });
      if (Direction === "centerX") PatchLayer({ OffsetX: 0 });
      if (Direction === "right") PatchLayer({ OffsetX: 64 });
      if (Direction === "top") PatchLayer({ OffsetY: -64 });
      if (Direction === "centerY") PatchLayer({ OffsetY: 0 });
      if (Direction === "bottom") PatchLayer({ OffsetY: 64 });
    }
  };

  const DabSize = Math.max(8, Math.min(72, Number(ReadBrush("size", 34)) * 0.62));
  const DabHard = Number(ReadBrush("hardness", 80));

  const FillSource = Layer.FillSource || { Mode: "solid", Colour: Layer.FillColour || "#3b82f6", Angle: 45, Stops: [{ Offset: 0, Colour: Layer.FillColour || "#3b82f6" }, { Offset: 100, Colour: "#0f172a" }] };
  const StrokeSource = Layer.StrokeSource || { Mode: "solid", Colour: Layer.StrokeColour || "#dbeafe", Angle: 0, Stops: [{ Offset: 0, Colour: Layer.StrokeColour || "#dbeafe" }, { Offset: 100, Colour: "#3b82f6" }] };

  return (
    <div className="li">
      {/* Breadcrumb */}
      <div className="in-breadcrumb">
        <span>{Workspace?.Label || WorkspaceKey} · {SelectedTarget === "ground" ? "Ground & Tile" : Layer.Kind}</span>
        <div className="mi-head-btns">
          {Layer.Mask && (
            <button
              type="button"
              className={Tab === "Mask" ? "lit" : ""}
              onClick={() => SelectTarget(Tab === "Mask" ? "layer" : "mask")}
            >
              <CircleDashed size={11} />
              {Tab === "Mask" ? "Layer" : "Mask"}
            </button>
          )}
          {ResetStack && (
            <button type="button" onClick={ResetStack} title="Reset stack">
              <RotateCcw size={11} />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Heading */}
      <header className="li-head">
        <strong>{SelectedTarget === "ground" ? (WorkspaceKey === "Pattern" ? "Layer 0 · Ground & Seamless Tile" : "Canvas & 3D Decal Projection") : Layer.Name}</strong>
        <span>
          {Piece?.Name || "Active piece"} · {Layer.Blend || "Normal"} · {Layer.Opacity ?? 100}%
          {Layer.Kind === "Folder" ? ` · ${NestedCount} nested` : Modifiers.length ? ` · ${Modifiers.length} mod` : ""}
        </span>
      </header>

      {/* Live Multi-Layer Hero Preview */}
      <div className="li-hero-frame">
        {WorkspaceKey === "Paint" && (
          <div className="psp-hero">
            <div className="psp-hero-bar">
              <span>{Layer.Kind} · {Piece?.Name || "Surface"}</span>
              <span>{ActiveChannelKeys.length} OpenPBR ch</span>
            </div>
            <LayerSwatch WorkspaceKey="Paint" Layer={Layer} MaskView={Tab === "Mask" && Boolean(Layer.Mask)} Size={104} />
          </div>
        )}

        {WorkspaceKey === "Pattern" && (
          <div className="psp-hero">
            <div className="psp-hero-bar">
              <span>Composite Stack ({Layers.filter((L) => L.Visible !== false && L.Kind !== "Folder").length} layers)</span>
              <div className="psp-seg-toggle">
                <button type="button" className={TileMode === "1x1" ? "on" : ""} onClick={() => AssignTileMode("1x1")}>1×1</button>
                <button type="button" className={TileMode === "3x3" ? "on" : ""} onClick={() => AssignTileMode("3x3")}>3×3</button>
              </div>
            </div>
            <PatternMotifSvg
              Layers={Layers}
              Ground={GroundSpec}
              Repeat={TileMode === "3x3" ? 3 : 1}
              Size={140}
              Rounded
              ChannelView={ChannelInspect}
            />
            <div className="li-ch-view-strip" role="group" aria-label="Inspect pattern channel">
              {["composite", "colour", "roughness", "metallic", "height", "normal", "ao"].map((Ch) => (
                <button key={Ch} type="button" className={ChannelInspect === Ch ? "on" : ""} onClick={() => AssignChannelInspect(Ch)}>
                  {Ch === "composite" ? "Lit" : Ch.slice(0, 5)}
                </button>
              ))}
            </div>
          </div>
        )}

        {WorkspaceKey === "Stamp" && (
          <div className="psp-hero">
            <div className="psp-hero-bar">
              <span>Decal Stack ({Layers.filter((L) => L.Visible !== false && L.Kind !== "Folder").length} components)</span>
              <div className="psp-seg-toggle">
                <button type="button" className={StampBgMode === "alpha" ? "on" : ""} onClick={() => AssignStampBgMode("alpha")}>Alpha</button>
                <button type="button" className={StampBgMode === "surface" ? "on" : ""} onClick={() => AssignStampBgMode("surface")}>Surface</button>
              </div>
            </div>
            <StampGraphicSvg
              Layers={Layers}
              Backdrop={StampBgMode === "alpha" ? "transparent" : (Piece?.Swatch || "#1d3c78")}
              Size={140}
              Rounded
              ChannelView={ChannelInspect}
            />
            <div className="li-ch-view-strip" role="group" aria-label="Inspect stamp channel">
              {["composite", "colour", "height", "normal", "roughness", "metallic"].map((Ch) => (
                <button key={Ch} type="button" className={ChannelInspect === Ch ? "on" : ""} onClick={() => AssignChannelInspect(Ch)}>
                  {Ch === "composite" ? "Decal" : Ch.slice(0, 5)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* KPI Trio */}
      <MetricTrio
        Metrics={[
          { Label: "Opacity", Lit: true, Reading: `${Layer.Opacity ?? 100}%`, Sub: Layer.Blend || "Normal" },
          { Label: "PBR Channels", Reading: `${ActiveChannelKeys.length}`, Sub: "OpenPBR targets" },
          {
            Label: WorkspaceKey === "Paint" ? (Layer.Mask ? "Mask" : "Strokes") : "Modifiers",
            Reading: WorkspaceKey === "Paint" ? (Layer.Mask ? Layer.Mask.Mode : `${Layer.StrokeCount ?? 0}`) : `${Modifiers.length}`,
            Sub: Layer.Kind,
          },
        ]}
      />

      {/* ============================================== DOCUMENT GROUND / LAYER 0 VIEW ============================================== */}
      {SelectedTarget === "ground" && (WorkspaceKey === "Pattern" || WorkspaceKey === "Stamp") ? (
        <div className="li-ground-view">
          {WorkspaceKey === "Pattern" ? (
            <>
              <PropertyGroup Title="Document ground & seamless tile" RightNote={GroundSpec.TileRes}>
                <Fields
                  List={[
                    Tint("Colour", "Ground fill colour", GroundSpec.Colour),
                    Drop("WrapAxes", "Seamless wrap", ["XY Seamless", "X Horizontal", "Y Vertical", "Single Clamped"], GroundSpec.WrapAxes),
                    Pick("TileRes", "Tile map resolution", ["512", "1024", "2048", "4096"], GroundSpec.TileRes),
                  ]}
                  Read={(K, St) => GroundSpec[K] ?? St}
                  Write={(K, Val) => AssignGroundSpec((Prev) => ({ ...Prev, [K]: Val }))}
                />
                {OpenWorkspace && (
                  <button type="button" className="li-wide-btn primary" onClick={() => OpenWorkspace("Material")}>
                    <span>Link seamless pattern into Material stack</span>
                    <ArrowUpRight size={12} />
                  </button>
                )}
              </PropertyGroup>

              {DocumentColours.length > 0 && ChangeLayers && (
                <PropertyGroup Title="Global document swatch remapper" RightNote={`${DocumentColours.length} colours`} Hint="Recolouring a swatch updates every matching fill, stroke, and yarn across all unlocked layers.">
                  <Fields
                    Compact
                    List={DocumentColours.map((Hex, Idx) => Tint(Hex, `Document swatch ${Idx + 1}`, Hex))}
                    Read={(OldHex) => OldHex}
                    Write={(OldHex, NewHex) =>
                    {
                      const Lower = OldHex.toLowerCase();
                      const Next = Layers.map((L) =>
                      {
                        if (L.Locked) return L;
                        const CopyL = { ...L };
                        for (const K of ["FillColour", "StrokeColour", "WarpColour", "WeftColour"])
                        {
                          if (typeof CopyL[K] === "string" && CopyL[K].toLowerCase() === Lower) CopyL[K] = NewHex;
                        }
                        if (CopyL.FillSource?.Colour?.toLowerCase?.() === Lower)
                          CopyL.FillSource = { ...CopyL.FillSource, Colour: NewHex };
                        return CopyL;
                      });
                      ReplaceDocumentStack(Next, `Recoloured ${OldHex} -> ${NewHex}`);
                    }}
                  />
                </PropertyGroup>
              )}
            </>
          ) : (
            <PropertyGroup Title="Decal canvas & 3D surface projection" RightNote={Layer.Projection || "Planar"}>
              <Fields
                List={[
                  Drop("Projection", "3D projection space", ["Tangent planar", "UV0", "Cylindrical", "Triplanar"], Layer.Projection || "Tangent planar"),
                  Slide("PlaceU", "Surface anchor U", 0, 100, Layer.PlaceU ?? 50, "%"),
                  Slide("PlaceV", "Surface anchor V", 0, 100, Layer.PlaceV ?? 50, "%"),
                  Slide("GrazingLimit", "Normal grazing cutoff", 10, 90, Layer.GrazingLimit ?? 68, "°"),
                  Slide("Feather", "Boundary feather", 0, 24, Layer.Feather ?? 2, "px"),
                ]}
                Read={ReadLayer}
                Write={WriteLayer}
              />
              {OpenWorkspace && (
                <button type="button" className="li-wide-btn primary" onClick={() => OpenWorkspace("Paint")}>
                  <span>Stamp decal onto Texture Paint stack</span>
                  <ArrowUpRight size={12} />
                </button>
              )}
            </PropertyGroup>
          )}
          <button type="button" className="li-wide-btn" onClick={() => SelectTarget("layer")}>
            Return to selected layer ({Layer.Name})
          </button>
        </div>
      ) : (
        <>
          {/* Section Tabs */}
          <SectionTabs
            AriaLabel={`${WorkspaceKey} inspector tabs`}
            Current={Tab}
            AssignCurrent={AssignTab}
            Tabs={Tabs.map((EntryTab) =>
              EntryTab.Key === "Channels"
                ? { ...EntryTab, Count: ActiveChannelKeys.length }
                : EntryTab.Key === "Modifiers"
                  ? { ...EntryTab, Count: Modifiers.length }
                  : EntryTab.Key === "History"
                    ? { ...EntryTab, Count: History.length }
                    : EntryTab,
            )}
          />

          {/* ======================================================== PAINT · TAB 1: LAYER */}
          {WorkspaceKey === "Paint" && Tab === "Layer" && (
            <>
              <PropertyGroup Title="Layer Blending · Locks" RightNote={Layer.Kind.toUpperCase()}>
                <Fields
                  List={[
                    Entry("Name", "Layer name", Layer.Name),
                    Drop("Blend", "Blend mode", BlendModes, Layer.Blend || "Normal"),
                    Slide("Opacity", "Layer opacity", 0, 100, Layer.Opacity ?? 100, "%"),
                    Flip("Visible", "Layer visible", Layer.Visible !== false),
                    Flip("Locked", "Lock pixels & transform", Boolean(Layer.Locked)),
                  ]}
                  Read={ReadLayer}
                  Write={WriteLayer}
                />
              </PropertyGroup>

              {Layer.Kind === "Paint" && (
                <PropertyGroup Title="Raster Paint Strokes" RightNote={`${Layer.StrokeCount ?? 0} STROKES`}>
                  <Fields
                    List={[
                      Tint("FillColour", "Primary brush colour", Layer.FillColour || "#3b82f6"),
                      Tint("SecondaryColour", "Secondary colour", Layer.SecondaryColour || "#ef4444"),
                    ]}
                    Read={ReadLayer}
                    Write={WriteLayer}
                  />
                  <OperationRow
                    Buttons={[
                      {
                        Label: "+ Dab Stroke",
                        Tone: "accent",
                        Symbol: Paintbrush,
                        Run: () => PatchLayer({ StrokeCount: (Layer.StrokeCount || 0) + 1 }, `Painted stroke on ${Layer.Name}`),
                      },
                      {
                        Label: "Clear Layer",
                        Symbol: RotateCcw,
                        Run: () => PatchLayer({ StrokeCount: 0 }, `Cleared ${Layer.Name}`),
                      },
                    ]}
                  />
                </PropertyGroup>
              )}

              {Layer.Kind === "Fill" && (
                <PropertyGroup Title="Uniform Fill Projection" RightNote="FILL">
                  <Fields
                    List={[
                      Tint("FillColour", "Fill colour", Layer.FillColour || "#3b82f6"),
                      Slide("Tiling", "UV tiling", 0.25, 16, Layer.Tiling ?? 1, "×", 0.25),
                      Slide("DecalAngle", "UV rotation", -180, 180, Layer.DecalAngle ?? 0, "°"),
                      Flip("Triplanar", "Seamless triplanar box", Boolean(Layer.Triplanar)),
                    ]}
                    Read={ReadLayer}
                    Write={WriteLayer}
                  />
                </PropertyGroup>
              )}

              {Layer.Kind === "Material" && (
                <PropertyGroup Title="Referenced OpenPBR Material" RightNote="MULTI-CHANNEL">
                  <FilterSelect
                    Label="Material Slot"
                    Prefix="Mat:"
                    Placeholder="Filter OpenPBR materials..."
                    Options={EmbeddedMaterials}
                    Current={Layer.MaterialPreset || "Body finish · slot 0"}
                    AssignCurrent={(Key, ChosenMat) =>
                      PatchLayer(
                        {
                          MaterialPreset: Key,
                          FillColour: ChosenMat?.Colour || Layer.FillColour,
                          Roughness: ChosenMat?.Rough ?? Layer.Roughness,
                          Metallic: ChosenMat?.Metal ?? Layer.Metallic,
                          Coat: ChosenMat?.Coat ?? Layer.Coat,
                        },
                        `Assigned "${Key}"`,
                      )
                    }
                  />
                  <Fields
                    List={[
                      Tint("FillColour", "Surface tint override", Layer.FillColour || "#1d3c78"),
                      Slide("Tiling", "Material tiling", 0.25, 16, Layer.Tiling ?? 1, "×", 0.25),
                      Flip("Triplanar", "Triplanar world projection", Boolean(Layer.Triplanar)),
                    ]}
                    Read={ReadLayer}
                    Write={WriteLayer}
                  />
                  {OpenWorkspace && (
                    <button type="button" className="li-wide-btn" onClick={() => OpenWorkspace("Material")}>
                      Author slot stack in Material workspace
                    </button>
                  )}
                </PropertyGroup>
              )}

              {Layer.Kind === "Generator" && (
                <PropertyGroup Title="Smart Weathering Generator" Symbol={Sparkles} RightNote="BAKED MAPS">
                  <FilterSelect
                    Label="Weathering Rule"
                    Prefix="Gen:"
                    Options={SmartGenerators}
                    Current={Layer.GeneratorType || "Edge wear"}
                    AssignCurrent={(NextGen) => PatchLayer({ GeneratorType: NextGen }, `Generator -> ${NextGen}`)}
                  />
                  <Fields
                    List={[
                      Tint("FillColour", "Weathering colour", Layer.FillColour || "#cbd5e1"),
                      Slide("Balance", "Mask balance", 0, 100, Layer.Balance ?? 45, "%"),
                      Slide("Contrast", "Edge crispness", 0, 100, Layer.Contrast ?? 65, "%"),
                      Slide("Grunge", "Procedural breakup", 0, 100, Layer.Grunge ?? 35, "%"),
                      Slide("Tiling", "Grunge scale", 0.5, 16, Layer.Tiling ?? 3, "×", 0.25),
                      Flip("Triplanar", "Seamless triplanar", Layer.Triplanar !== false),
                    ]}
                    Read={ReadLayer}
                    Write={WriteLayer}
                  />
                </PropertyGroup>
              )}

              {Layer.Kind === "Decal" && (
                <PropertyGroup Title="Planar / UV Decal Sticker" RightNote="DECAL">
                  <Fields
                    List={[
                      Drop("Projection", "Projection", ["Tangent planar", "Camera view", "Triplanar", "Cylinder"], Layer.Projection || "Tangent planar"),
                      Tint("FillColour", "Primary decal tint", Layer.FillColour || "#f59e0b"),
                      Tint("SecondaryColour", "Outline / backing", Layer.SecondaryColour || "#111827"),
                      Slide("DecalScale", "Decal scale", 10, 250, Layer.DecalScale ?? 90, "%"),
                      Slide("DecalAngle", "Decal angle", -180, 180, Layer.DecalAngle ?? 0, "°"),
                      Slide("DepthLimit", "Normal grazing cutoff", 5, 90, Layer.DepthLimit ?? 55, "°"),
                    ]}
                    Read={ReadLayer}
                    Write={WriteLayer}
                  />
                  {OpenWorkspace && (
                    <button type="button" className="li-wide-btn" onClick={() => OpenWorkspace("Stamp")}>
                      Author decal components in Stamp workspace
                    </button>
                  )}
                </PropertyGroup>
              )}

              {Layer.Kind === "Text" && (
                <PropertyGroup Title="Projected Stencil Typography" RightNote="TEXT">
                  <Fields
                    List={[
                      Entry("StampText", "Stencil text", Layer.StampText ?? "74"),
                      Drop("Font", "Typeface", ["DM Sans", "Monospace", "Serif"], Layer.Font || "DM Sans"),
                      Slide("FontSize", "Point size", 10, 120, Layer.FontSize ?? 42, "pt"),
                      Slide("Tracking", "Tracking", -4, 24, Layer.Tracking ?? 2, "px"),
                      Tint("FillColour", "Letter colour", Layer.FillColour || "#f8fafc"),
                      Drop("Projection", "Projection", ["Tangent planar", "UV0 · Primary"], Layer.Projection || "Tangent planar"),
                    ]}
                    Read={ReadLayer}
                    Write={WriteLayer}
                  />
                </PropertyGroup>
              )}
            </>
          )}

          {/* ======================================================== PAINT · TAB 3: BRUSH ENGINE */}
          {WorkspaceKey === "Paint" && Tab === "Brush" && (
            <>
              <PropertyGroup Title="Brush Tip · Dab Preview" RightNote={`${ReadBrush("size", 34)} PX`}>
                <div className="li-dab-frame">
                  <svg viewBox="0 0 220 74" className="li-dab-svg" aria-label="Brush dab and stroke preview">
                    <defs>
                      <radialGradient id="liDabGrad" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor={Layer.FillColour || "#60a5fa"} stopOpacity="0.98" />
                        <stop offset={`${Math.max(10, DabHard)}%`} stopColor={Layer.FillColour || "#60a5fa"} stopOpacity="0.78" />
                        <stop offset="100%" stopColor={Layer.FillColour || "#60a5fa"} stopOpacity="0" />
                      </radialGradient>
                    </defs>
                    <circle cx="42" cy="37" r={DabSize * 0.45} fill="url(#liDabGrad)" />
                    <circle cx="42" cy="37" r={DabSize * 0.45} fill="none" stroke="rgba(255,255,255,0.28)" strokeDasharray="2 2" />
                    {[0, 1, 2, 3, 4, 5, 6].map((Idx) => (
                      <circle
                        key={Idx}
                        cx={94 + Idx * 17}
                        cy={37 + Math.sin(Idx * 0.95) * 9}
                        r={Math.max(4, DabSize * 0.28 * (1 - Idx * 0.06))}
                        fill="url(#liDabGrad)"
                        opacity={Math.max(0.25, Number(ReadBrush("flow", 90)) / 100)}
                      />
                    ))}
                  </svg>
                </div>

                <FilterSelect
                  Label="Brush Tip Profile"
                  Prefix="Tip:"
                  Options={BrushPresets}
                  Current={BrushPreset}
                  AssignCurrent={(PresetKey, Spec) =>
                  {
                    AssignBrushPreset(PresetKey);
                    if (Spec)
                    {
                      WriteBrush("size", Spec.Size);
                      WriteBrush("hardness", Spec.Hardness);
                      WriteBrush("flow", Spec.StrokeRate);
                      WriteBrush("spacing", Spec.Spacing);
                    }
                  }}
                />

                <Fields
                  List={[
                    Slide("size", "Brush size", 1, 200, 34, "px"),
                    Slide("hardness", "Edge hardness", 0, 100, 80, "%"),
                    Slide("flow", "Stroke opacity rate", 1, 100, 90, "%"),
                    Slide("spacing", "Dab spacing", 2, 100, 12, "%"),
                    Slide("jitter", "Scatter jitter", 0, 100, 4, "%"),
                    Slide("angle", "Tip angle", -180, 180, 0, "°"),
                    Pick("sym", "Mirror symmetry", ["Off", "Mirror X", "Mirror Z", "Radial 4"], "Off"),
                    Flip("lazy", "Stroke stabilizer", true),
                    ...(ReadBrush("lazy", true) ? [Slide("lazyRadius", "Stabilizer radius", 4, 80, 24, "px")] : []),
                  ]}
                  Read={ReadBrush}
                  Write={WriteBrush}
                />

                <FalloffCurve
                  Label="Pressure · Radial Falloff"
                  Detail="Right-click point to delete"
                  Points={BrushCurve}
                  AssignPoints={AssignBrushCurve}
                />
              </PropertyGroup>
            </>
          )}

          {/* ======================================================== PAINT · TAB 5: HISTORY */}
          {WorkspaceKey === "Paint" && Tab === "History" && (
            <PropertyGroup Title="Layer & Stroke History" RightNote={`${History.length} STEPS`} Hint="Click an entry to revert the paint stack to that checkpoint.">
              <div className="li-history-list">
                <div className="li-history-row current">
                  <i />
                  <div>
                    <strong>Current reading · {Layer.Name}</strong>
                    <small>{Layers.length} layers · {Layer.StrokeCount ?? 0} strokes</small>
                  </div>
                  <span>LIVE</span>
                </div>
                {History.map((EntryRecord, Index) => (
                  <button
                    key={EntryRecord.Id || Index}
                    type="button"
                    className="li-history-row"
                    onClick={() =>
                    {
                      if (JumpHistory) JumpHistory(EntryRecord);
                      else if (RevertHistory) RevertHistory(Index);
                    }}
                  >
                    <i />
                    <div>
                      <strong>{EntryRecord.Label || `Checkpoint ${Index + 1}`}</strong>
                      <small>{EntryRecord.When || EntryRecord.At || `Step #${Index + 1}`}</small>
                    </div>
                    <span>Revert</span>
                  </button>
                ))}
              </div>
              <OperationRow
                Buttons={[
                  {
                    Label: "+ Record Stroke Checkpoint",
                    Tone: "accent",
                    Symbol: Plus,
                    Run: () => PatchLayer({ StrokeCount: (Layer.StrokeCount || 0) + 1 }, `Stroke checkpoint on ${Layer.Name}`),
                  },
                ]}
              />
            </PropertyGroup>
          )}

          {/* ======================================================== PATTERN · TAB 1: MODULAR SHAPE, LOOM, SPLINE & COLOUR SOURCES */}
          {WorkspaceKey === "Pattern" && Tab === "Shape" && (
            <>
              <PropertyGroup Title="Transform & tile alignment" RightNote={Layer.Kind}>
                <div className="li-align-strip" role="group" aria-label="Align to tile">
                  <button type="button" title="Align left" aria-label="Align left" onClick={() => AlignLayerInCanvas("left")}><AlignStartVertical size={13} /></button>
                  <button type="button" title="Center horizontally" aria-label="Center horizontally" onClick={() => AlignLayerInCanvas("centerX")}><AlignCenterVertical size={13} /></button>
                  <button type="button" title="Align right" aria-label="Align right" onClick={() => AlignLayerInCanvas("right")}><AlignEndVertical size={13} /></button>
                  <button type="button" title="Align top" aria-label="Align top" onClick={() => AlignLayerInCanvas("top")}><AlignStartHorizontal size={13} /></button>
                  <button type="button" title="Center vertically" aria-label="Center vertically" onClick={() => AlignLayerInCanvas("centerY")}><AlignCenterHorizontal size={13} /></button>
                  <button type="button" title="Align bottom" aria-label="Align bottom" onClick={() => AlignLayerInCanvas("bottom")}><AlignEndHorizontal size={13} /></button>
                </div>

                <Fields
                  Compact
                  List={[
                    Entry("Name", "Layer name", Layer.Name),
                    ...(Layer.Kind !== "Folder"
                      ? [
                        Drop("Kind", "Layer category", ["Motif", "Path", "Weave", "Gradient", "Text", "SVG"], Layer.Kind || "Motif"),
                        Drop("Blend", "Blend mode", BlendModes, Layer.Blend || "Normal"),
                        Slide("Opacity", "Opacity", 0, 100, Layer.Opacity ?? 100, "%"),
                        Slide("PosX", "Center X", 0, 120, Layer.PosX ?? 60, "px"),
                        Slide("PosY", "Center Y", 0, 120, Layer.PosY ?? 60, "px"),
                        Slide("Scale", "Scale", 12, 200, Layer.Scale ?? 88, "%"),
                        Slide("Rotation", "Rotation", -180, 180, Layer.Rotation ?? 0, "°"),
                      ]
                      : [
                        Drop("Blend", "Group blend", BlendModes, Layer.Blend || "Pass Through"),
                        Slide("Opacity", "Group opacity", 0, 100, Layer.Opacity ?? 100, "%"),
                      ]),
                  ]}
                  Read={ReadLayer}
                  Write={WriteLayer}
                />
              </PropertyGroup>

              {/* 1A. Parametric Motif (18 Primitives) */}
              {Layer.Kind === "Motif" && (
                <PropertyGroup Title="Parametric primitive geometry" RightNote={Layer.Motif || "hexagon"}>
                  <FilterSelect
                    Label="Primitive shape (18 types)"
                    Current={Layer.Motif || "hexagon"}
                    AssignCurrent={(NextShape) => PatchLayer({ Motif: NextShape })}
                    Options={MotifPrimitiveRegistry.map((P) => ({ Key: P.Key, Label: P.Label }))}
                  />

                  <Fields
                    Compact
                    List={[
                      ...(Layer.Motif === "polygon" ? [Slide("Sides", "Polygon sides", 3, 24, Layer.Sides ?? 6)] : []),
                      ...(Layer.Motif === "star"
                        ? [
                          Slide("StarPoints", "Star points", 3, 20, Layer.StarPoints ?? 6),
                          Slide("InnerRadius", "Inner radius", 10, 92, Layer.InnerRadius ?? 45, "%"),
                        ]
                        : []),
                      ...(Layer.Motif === "roundedRect" || Layer.Motif === "stripe"
                        ? [Slide("CornerRadius", "Corner radius", 0, 40, Layer.CornerRadius ?? 10, "px")]
                        : []),
                      ...(Layer.Motif === "arc"
                        ? [
                          Slide("ArcStart", "Start angle", -360, 360, Layer.ArcStart ?? 0, "°"),
                          Slide("ArcSweep", "Sweep angle", -359, 359, Layer.ArcSweep ?? 240, "°"),
                          Pick("ArcClosure", "Closure", ["open", "chord", "pie"], Layer.ArcClosure || "open"),
                        ]
                        : []),
                    ]}
                    Read={ReadLayer}
                    Write={WriteLayer}
                  />

                  <button
                    type="button"
                    className="li-wide-btn"
                    onClick={() =>
                      PatchLayer({
                        Kind: "Path",
                        ClosedPath: true,
                        Smoothness: 35,
                        CurveVertices: PrimitiveSeedVertices(Layer.Motif),
                      }, `Converted ${Layer.Name} to editable spline`)
                    }
                  >
                    <Spline size={12} />
                    <span>Convert primitive to editable spline path</span>
                  </button>
                </PropertyGroup>
              )}

              {/* 1B. Editable Spline / Bézier Path */}
              {Layer.Kind === "Path" && (
                <PropertyGroup Title="Spline contour & SVG path" RightNote={`${(Layer.CurveVertices || []).length} pts`}>
                  <Fields
                    Compact
                    List={[
                      Flip("ClosedPath", "Closed contour loop", !!Layer.ClosedPath),
                      Slide("Smoothness", "Spline tension", 0, 100, Layer.Smoothness ?? 50, "%"),
                    ]}
                    Read={ReadLayer}
                    Write={WriteLayer}
                  />

                  <div className="li-vertex-list">
                    {(Layer.CurveVertices || PrimitiveSeedVertices("diamond")).map((Pt, Idx, Arr) => (
                      <div key={Idx} className="li-vertex-row">
                        <span>P{Idx + 1}</span>
                        <input
                          type="number"
                          aria-label={`Vertex ${Idx + 1} X`}
                          value={Pt.X}
                          onChange={(E) =>
                          {
                            const NextPts = Arr.map((V, At) => (At === Idx ? { ...V, X: Number(E.target.value) } : V));
                            PatchLayer({ CurveVertices: NextPts, PathData: "" });
                          }}
                        />
                        <input
                          type="number"
                          aria-label={`Vertex ${Idx + 1} Y`}
                          value={Pt.Y}
                          onChange={(E) =>
                          {
                            const NextPts = Arr.map((V, At) => (At === Idx ? { ...V, Y: Number(E.target.value) } : V));
                            PatchLayer({ CurveVertices: NextPts, PathData: "" });
                          }}
                        />
                        <button
                          type="button"
                          className={Pt.Smooth !== false ? "on" : ""}
                          onClick={() =>
                          {
                            const NextPts = Arr.map((V, At) => (At === Idx ? { ...V, Smooth: V.Smooth === false } : V));
                            PatchLayer({ CurveVertices: NextPts, PathData: "" });
                          }}
                        >
                          {Pt.Smooth !== false ? "Smooth" : "Corner"}
                        </button>
                        {Arr.length > 2 && (
                          <button
                            type="button"
                            aria-label={`Remove vertex ${Idx + 1}`}
                            onClick={() => PatchLayer({ CurveVertices: Arr.filter((_, At) => At !== Idx), PathData: "" })}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      className="li-wide-btn"
                      onClick={() =>
                      {
                        const Cur = Layer.CurveVertices || PrimitiveSeedVertices("diamond");
                        PatchLayer({ CurveVertices: [...Cur, { X: 60, Y: 60, Smooth: true }], PathData: "" });
                      }}
                    >
                      <Plus size={11} />Add spline vertex
                    </button>
                  </div>

                  <label className="li-code-field">
                    <span>Raw SVG path d (optional override · 0–120 space)</span>
                    <textarea
                      rows={2}
                      value={Layer.PathData || ""}
                      placeholder="M 20 60 C 40 20, 80 100, 100 60"
                      onChange={(E) => PatchLayer({ PathData: E.target.value })}
                    />
                  </label>
                </PropertyGroup>
              )}

              {/* 1C. Interactive Loom Interlace Weave */}
              {Layer.Kind === "Weave" && (
                <PropertyGroup Title="Interactive loom interlace draft" RightNote={`${(Layer.LoomMatrix || LoomDraftSeeds.Twill2x2.Matrix).length}×${(Layer.LoomMatrix || LoomDraftSeeds.Twill2x2.Matrix)[0]?.length || 4}`}>
                  <div className="li-loom-seeds">
                    {Object.entries(LoomDraftSeeds).map(([SeedKey, Spec]) => (
                      <button
                        key={SeedKey}
                        type="button"
                        onClick={() => PatchLayer({ LoomMatrix: Spec.Matrix.map((R) => [...R]) }, `Loaded ${Spec.Label} loom draft`)}
                      >
                        {Spec.Label}
                      </button>
                    ))}
                  </div>

                  <div className="li-loom-size-row">
                    <span>Harness size</span>
                    {[2, 3, 4, 5, 6].map((Dim) => (
                      <button
                        key={Dim}
                        type="button"
                        className={(Layer.LoomMatrix?.length || 4) === Dim ? "on" : ""}
                        onClick={() =>
                        {
                          const Cur = Layer.LoomMatrix || LoomDraftSeeds.Twill2x2.Matrix;
                          const Resized = Array.from({ length: Dim }, (_, R) =>
                            Array.from({ length: Dim }, (__, C) => (Cur[R % Cur.length]?.[C % Cur[0].length] ? 1 : 0)),
                          );
                          PatchLayer({ LoomMatrix: Resized });
                        }}
                      >
                        {Dim}×{Dim}
                      </button>
                    ))}
                  </div>

                  {/* Clickable N×N warp/weft matrix! */}
                  <div
                    className="li-loom-grid"
                    style={{ "--loom-cols": (Layer.LoomMatrix || LoomDraftSeeds.Twill2x2.Matrix)[0]?.length || 4 }}
                    role="group"
                    aria-label="Loom interlace intersections"
                  >
                    {(Layer.LoomMatrix || LoomDraftSeeds.Twill2x2.Matrix).map((RowCells, R) =>
                      RowCells.map((WarpOver, C) => (
                        <button
                          key={`${R}-${C}`}
                          type="button"
                          className={"li-loom-cell" + (WarpOver ? " warp" : " weft")}
                          aria-pressed={!!WarpOver}
                          aria-label={`Row ${R + 1} column ${C + 1} ${WarpOver ? "warp over weft" : "weft over warp"}`}
                          onClick={() =>
                          {
                            const BaseM = Layer.LoomMatrix || LoomDraftSeeds.Twill2x2.Matrix;
                            const NextM = BaseM.map((Row, Ri) => Row.map((Val, Ci) => (Ri === R && Ci === C ? (Val ? 0 : 1) : Val)));
                            PatchLayer({ LoomMatrix: NextM });
                          }}
                        >
                          {WarpOver ? "│" : "─"}
                        </button>
                      )),
                    )}
                  </div>

                  <Fields
                    Compact
                    List={[
                      Tint("WarpColour", "Vertical warp yarn", Layer.WarpColour || Layer.FillColour || "#253042"),
                      Tint("WeftColour", "Horizontal weft yarn", Layer.WeftColour || Layer.SecondaryColour || "#121722"),
                      Slide("YarnWidth", "Yarn bundle width", 45, 96, Layer.YarnWidth ?? 84, "%"),
                      Slide("CrimpShadow", "Crossing crimp shadow", 0, 100, Layer.CrimpShadow ?? 46, "%"),
                    ]}
                    Read={ReadLayer}
                    Write={WriteLayer}
                  />
                </PropertyGroup>
              )}

              {/* 1D. 2D Multi-Point Gradient Field */}
              {Layer.Kind === "Gradient" && (
                <PropertyGroup Title="2D point & gradient field" RightNote={`${(FillSource.Points || []).length || 2} lobes`}>
                  {(FillSource.Points || [{ X: 30, Y: 30, Radius: 56, Colour: "#3b82f6" }, { X: 82, Y: 78, Radius: 58, Colour: "#0f172a" }]).map((Pt, Idx, Arr) => (
                    <div key={Idx} className="li-point-card">
                      <div className="li-point-head">
                        <span>Point lobe {Idx + 1}</span>
                        {Arr.length > 1 && (
                          <button
                            type="button"
                            onClick={() => PatchLayer({ FillSource: { ...FillSource, Mode: "point", Points: Arr.filter((_, At) => At !== Idx) } })}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <Fields
                        Compact
                        List={[
                          Tint("Colour", "Lobe colour", Pt.Colour || "#3b82f6"),
                          Slide("X", "Position X", 0, 100, Pt.X ?? 50, "%"),
                          Slide("Y", "Position Y", 0, 100, Pt.Y ?? 50, "%"),
                          Slide("Radius", "Falloff radius", 15, 100, Pt.Radius ?? 55, "%"),
                        ]}
                        Read={(K, St) => Pt[K] ?? St}
                        Write={(K, Val) =>
                        {
                          const NextPts = Arr.map((Item, At) => (At === Idx ? { ...Item, [K]: Val } : Item));
                          PatchLayer({ FillSource: { ...FillSource, Mode: "point", Points: NextPts } });
                        }}
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    className="li-wide-btn"
                    onClick={() =>
                    {
                      const CurPts = FillSource.Points || [{ X: 30, Y: 30, Radius: 56, Colour: "#3b82f6" }];
                      PatchLayer({ FillSource: { ...FillSource, Mode: "point", Points: [...CurPts, { X: 50, Y: 50, Radius: 48, Colour: "#60a5fa" }] } });
                    }}
                  >
                    <Plus size={11} />Add 2D point lobe
                  </button>
                </PropertyGroup>
              )}

              {/* 1E. Custom SVG Source */}
              {Layer.Kind === "SVG" && (
                <PropertyGroup Title="Custom self-contained SVG markup" RightNote="SVG">
                  <label className="li-code-field">
                    <span>Inline vector SVG</span>
                    <textarea
                      rows={5}
                      aria-label="Custom SVG markup"
                      value={Layer.SvgMarkup || ""}
                      onChange={(E) => PatchLayer({ SvgMarkup: E.target.value })}
                    />
                  </label>
                </PropertyGroup>
              )}

              {/* 1F. Typography in Pattern */}
              {Layer.Kind === "Text" && (
                <PropertyGroup Title="Pattern typography" RightNote="TEXT">
                  <Fields
                    Compact
                    List={[
                      Entry("Text", "Characters", Layer.TextRuns?.[0]?.Text ?? Layer.StampText ?? "PZ"),
                      Drop("Font", "Typeface", ["DM Sans", "Monospace", "Serif"], Layer.TextRuns?.[0]?.Font || "DM Sans"),
                      Slide("Size", "Font size", 12, 84, Layer.TextRuns?.[0]?.Size ?? 42, "px"),
                      Tint("Colour", "Letter colour", Layer.TextRuns?.[0]?.Colour || "#f8fafc"),
                    ]}
                    Read={(K, St) => Layer.TextRuns?.[0]?.[K] ?? St}
                    Write={(K, Val) =>
                    {
                      const CurRun = Layer.TextRuns?.[0] || { Id: "pr-1", Text: "PZ", Font: "DM Sans", Size: 42, Weight: 800, Colour: "#f8fafc" };
                      PatchLayer({ TextRuns: [{ ...CurRun, [K]: Val }] });
                    }}
                  />
                </PropertyGroup>
              )}

              {/* Modular Fill & Stroke Colour Sources (for Motif / Path) */}
              {(Layer.Kind === "Motif" || Layer.Kind === "Path") && (
                <>
                  <PropertyGroup Title="Fill colour source" RightNote={FillSource.Mode}>
                    <Fields
                      Compact
                      List={[
                        Flip("FillEnabled", "Enable interior fill", Layer.FillEnabled !== false && Layer.FillColour !== "transparent"),
                        Pick("Mode", "Fill source", ["solid", "linear", "radial"], FillSource.Mode || "solid"),
                      ]}
                      Read={(K, St) => (K === "FillEnabled" ? (Layer.FillEnabled !== false && Layer.FillColour !== "transparent") : FillSource[K] ?? St)}
                      Write={(K, Val) =>
                      {
                        if (K === "FillEnabled") PatchLayer({ FillEnabled: Val, FillColour: Val ? (Layer.FillColour === "transparent" ? "#3b82f6" : Layer.FillColour || "#3b82f6") : "transparent" });
                        else PatchLayer({ FillSource: { ...FillSource, Mode: Val } });
                      }}
                    />
                    {Layer.FillEnabled !== false && Layer.FillColour !== "transparent" && (
                      FillSource.Mode === "solid" ? (
                        <Fields
                          Compact
                          List={[Tint("FillColour", "Solid fill colour", Layer.FillColour || "#3b82f6")]}
                          Read={ReadLayer}
                          Write={(K, Val) => PatchLayer({ [K]: Val, FillSource: { ...FillSource, Colour: Val } })}
                        />
                      ) : (
                        <>
                          <MultiStopStrip
                            Label="Fill gradient stops"
                            Stops={(FillSource.Stops || [{ Offset: 0, Colour: "#3b82f6" }, { Offset: 100, Colour: "#0f172a" }]).map((S) => S.Colour)}
                            AssignStops={(HexList) =>
                              PatchLayer({
                                FillSource: {
                                  ...FillSource,
                                  Stops: HexList.map((Colour, Idx) => ({ Offset: Math.round((Idx / Math.max(1, HexList.length - 1)) * 100), Colour })),
                                },
                              })
                            }
                          />
                          {FillSource.Mode === "linear" && (
                            <Fields
                              Compact
                              List={[Slide("Angle", "Gradient angle", 0, 360, FillSource.Angle ?? 45, "°")]}
                              Read={(K, St) => FillSource[K] ?? St}
                              Write={(K, Val) => PatchLayer({ FillSource: { ...FillSource, [K]: Val } })}
                            />
                          )}
                        </>
                      )
                    )}
                  </PropertyGroup>

                  <PropertyGroup Title="Stroke & stitch contour" RightNote={`${Layer.StrokeThickness ?? 2}px`}>
                    <Fields
                      Compact
                      List={[
                        Flip("StrokeEnabled", "Enable stroke", Layer.StrokeEnabled !== false),
                        Slide("StrokeThickness", "Stroke width", 0, 16, Layer.StrokeThickness ?? 2.2, "px", 0.2),
                        Pick("LineCap", "Line cap", ["round", "butt", "square"], Layer.LineCap || "round"),
                        Pick("LineJoin", "Line join", ["round", "miter", "bevel"], Layer.LineJoin || "round"),
                        Tint("StrokeColour", "Stroke colour", Layer.StrokeColour || "#dbeafe"),
                      ]}
                      Read={ReadLayer}
                      Write={(K, Val) => PatchLayer({ [K]: Val, ...(K === "StrokeColour" ? { StrokeSource: { ...StrokeSource, Colour: Val } } : {}) })}
                    />

                    <Fields
                      Compact
                      List={[
                        Flip("Enabled", "Overlay running stitch", !!Layer.StitchSpec?.Enabled),
                        ...(Layer.StitchSpec?.Enabled
                          ? [
                            Slide("Length", "Stitch dash length", 2, 20, Layer.StitchSpec?.Length ?? 6, "px"),
                            Slide("Gap", "Thread gap", 1, 16, Layer.StitchSpec?.Gap ?? 4, "px"),
                            Tint("Colour", "Stitch thread colour", Layer.StitchSpec?.Colour || "#dbeafe"),
                          ]
                          : []),
                      ]}
                      Read={(K, St) => Layer.StitchSpec?.[K] ?? St}
                      Write={(K, Val) => PatchLayer({ StitchSpec: { ...(Layer.StitchSpec || { Length: 6, Gap: 4, Colour: "#dbeafe" }), [K]: Val } })}
                    />
                  </PropertyGroup>
                </>
              )}
            </>
          )}

          {/* ======================================================== STAMP · TAB 1: MULTI-RUN RICH TEXT, VECTOR, PATH & SVG */}
          {WorkspaceKey === "Stamp" && Tab === "Component" && (
            <>
              <PropertyGroup Title="Component transform & alignment" RightNote={Layer.Kind}>
                <div className="li-align-strip" role="group" aria-label="Align component to decal canvas">
                  <button type="button" title="Align left" aria-label="Align left" onClick={() => AlignLayerInCanvas("left")}><AlignStartVertical size={13} /></button>
                  <button type="button" title="Center horizontally" aria-label="Center horizontally" onClick={() => AlignLayerInCanvas("centerX")}><AlignCenterVertical size={13} /></button>
                  <button type="button" title="Align right" aria-label="Align right" onClick={() => AlignLayerInCanvas("right")}><AlignEndVertical size={13} /></button>
                  <button type="button" title="Align top" aria-label="Align top" onClick={() => AlignLayerInCanvas("top")}><AlignStartHorizontal size={13} /></button>
                  <button type="button" title="Center vertically" aria-label="Center vertically" onClick={() => AlignLayerInCanvas("centerY")}><AlignCenterHorizontal size={13} /></button>
                  <button type="button" title="Align bottom" aria-label="Align bottom" onClick={() => AlignLayerInCanvas("bottom")}><AlignEndHorizontal size={13} /></button>
                </div>

                <Fields
                  Compact
                  List={[
                    Entry("Name", "Component name", Layer.Name),
                    ...(Layer.Kind !== "Folder"
                      ? [
                        Drop("Kind", "Component category", ["Vector", "Path", "Text", "SVG", "Image"], Layer.Kind || "Vector"),
                        Drop("Blend", "Blend mode", BlendModes, Layer.Blend || "Normal"),
                        Slide("Opacity", "Opacity", 0, 100, Layer.Opacity ?? 100, "%"),
                        Slide("OffsetX", "Position X", -100, 100, Layer.OffsetX ?? 0, "px"),
                        Slide("OffsetY", "Position Y", -100, 100, Layer.OffsetY ?? 0, "px"),
                        Slide("Scale", "Scale", 10, 200, Layer.Scale ?? 92, "%"),
                        Slide("Rotation", "Rotation", -180, 180, Layer.Rotation ?? 0, "°"),
                      ]
                      : []),
                  ]}
                  Read={ReadLayer}
                  Write={WriteLayer}
                />
              </PropertyGroup>

              {/* Multi-Run Rich Text Component */}
              {Layer.Kind === "Text" && (
                <PropertyGroup Title="Multi-run rich typography" RightNote={`${(Layer.TextRuns || []).length || 1} runs`}>
                  {(Array.isArray(Layer.TextRuns) && Layer.TextRuns.length
                    ? Layer.TextRuns
                    : [{ Id: "tr-0", Text: Layer.StampText ?? "74", Font: Layer.Font || "DM Sans", Size: Layer.FontSize || 44, Weight: 800, Colour: "#f8fafc" }]
                  ).map((Run, Idx, Arr) => (
                    <div key={Run.Id || Idx} className="li-point-card">
                      <div className="li-point-head">
                        <span>Text run {Idx + 1}</span>
                        {Arr.length > 1 && (
                          <button
                            type="button"
                            onClick={() => PatchLayer({ TextRuns: Arr.filter((_, At) => At !== Idx) })}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <Fields
                        Compact
                        List={[
                          Entry("Text", "Characters", Run.Text ?? ""),
                          Drop("Font", "Typeface", ["DM Sans", "Monospace", "Serif"], Run.Font || "DM Sans"),
                          Slide("Size", "Size", 10, 88, Run.Size ?? 38, "px"),
                          Pick("Weight", "Weight", [400, 600, 800], Run.Weight || 800),
                          Tint("Colour", "Run colour", Run.Colour || "#f8fafc"),
                        ]}
                        Read={(K, St) => Run[K] ?? St}
                        Write={(K, Val) =>
                        {
                          const NextRuns = Arr.map((Item, At) => (At === Idx ? { ...Item, [K]: Val } : Item));
                          PatchLayer({ TextRuns: NextRuns, StampText: NextRuns.map((R) => R.Text).join("") });
                        }}
                      />
                    </div>
                  ))}

                  <button
                    type="button"
                    className="li-wide-btn"
                    onClick={() =>
                    {
                      const Cur = Array.isArray(Layer.TextRuns) && Layer.TextRuns.length
                        ? Layer.TextRuns
                        : [{ Id: "tr-0", Text: Layer.StampText ?? "74", Font: "DM Sans", Size: 44, Weight: 800, Colour: "#f8fafc" }];
                      PatchLayer({ TextRuns: [...Cur, { Id: `tr-${Date.now().toString(36).slice(-3)}`, Text: "·R", Font: "Monospace", Size: 22, Weight: 700, Colour: "#60a5fa" }] });
                    }}
                  >
                    <Plus size={11} />Add styled text run
                  </button>

                  <Fields
                    Compact
                    List={[
                      Slide("Tracking", "Letter tracking", -4, 20, Layer.Tracking ?? 2, "px"),
                      Slide("ArcBend", "Curved baseline arc", -80, 80, Layer.ArcBend ?? 0, "°"),
                      Drop("Shape", "Optional backing plate", ["None", ...MotifPrimitiveRegistry.map((M) => M.Key)], Layer.Shape || "None"),
                      ...(Layer.Shape && Layer.Shape !== "None"
                        ? [
                          Tint("FillColour", "Backing fill", Layer.FillColour || "#2563eb"),
                          Tint("StrokeColour", "Backing border", Layer.StrokeColour || "#93c5fd"),
                        ]
                        : []),
                    ]}
                    Read={ReadLayer}
                    Write={WriteLayer}
                  />
                </PropertyGroup>
              )}

              {/* Vector Shape / Plate Component */}
              {(Layer.Kind === "Vector" || Layer.Kind === "Image") && (
                <>
                  <PropertyGroup Title="Vector geometry (18 primitives)" RightNote={Layer.Shape || Layer.Motif || "hexagon"}>
                    <FilterSelect
                      Label="Vector shape"
                      Current={Layer.Motif || Layer.Shape || "hexagon"}
                      AssignCurrent={(NextShape) => PatchLayer({ Shape: NextShape, Motif: NextShape })}
                      Options={MotifPrimitiveRegistry.map((P) => ({ Key: P.Key, Label: P.Label }))}
                    />
                    <Fields
                      Compact
                      List={[
                        Slide("CornerRadius", "Corner radius", 0, 40, Layer.CornerRadius ?? 10, "px"),
                        Slide("Sides", "Polygon / star points", 3, 20, Layer.Sides ?? 6),
                      ]}
                      Read={ReadLayer}
                      Write={(K, Val) => PatchLayer({ [K]: Val, ...(K === "Sides" ? { StarPoints: Val } : {}) })}
                    />
                    <button
                      type="button"
                      className="li-wide-btn"
                      onClick={() =>
                        PatchLayer({
                          Kind: "Path",
                          ClosedPath: true,
                          CurveVertices: PrimitiveSeedVertices(Layer.Motif || Layer.Shape),
                        })
                      }
                    >
                      <Spline size={12} />Convert to editable spline contour
                    </button>
                  </PropertyGroup>

                  <PropertyGroup Title="Fill & stroke colour sources" RightNote={FillSource.Mode}>
                    <Fields
                      Compact
                      List={[
                        Flip("FillEnabled", "Enable fill", Layer.FillEnabled !== false),
                        Pick("Mode", "Fill source", ["solid", "linear", "radial"], FillSource.Mode || "solid"),
                      ]}
                      Read={(K, St) => (K === "FillEnabled" ? Layer.FillEnabled !== false : FillSource[K] ?? St)}
                      Write={(K, Val) =>
                      {
                        if (K === "FillEnabled") PatchLayer({ FillEnabled: Val });
                        else PatchLayer({ FillSource: { ...FillSource, Mode: Val } });
                      }}
                    />
                    {Layer.FillEnabled !== false && (
                      FillSource.Mode === "solid" ? (
                        <Fields
                          Compact
                          List={[Tint("FillColour", "Fill colour", Layer.FillColour || "#3b82f6")]}
                          Read={ReadLayer}
                          Write={(K, Val) => PatchLayer({ FillColour: Val, FillSource: { ...FillSource, Colour: Val } })}
                        />
                      ) : (
                        <MultiStopStrip
                          Label="Fill gradient stops"
                          Stops={(FillSource.Stops || [{ Offset: 0, Colour: "#60a5fa" }, { Offset: 100, Colour: "#1e3a8a" }]).map((S) => S.Colour)}
                          AssignStops={(HexList) =>
                            PatchLayer({
                              FillSource: {
                                ...FillSource,
                                Stops: HexList.map((Colour, Idx) => ({ Offset: Math.round((Idx / Math.max(1, HexList.length - 1)) * 100), Colour })),
                              },
                            })
                          }
                        />
                      )
                    )}
                    <Fields
                      Compact
                      List={[
                        Slide("StrokeThickness", "Border stroke width", 0, 14, Layer.StrokeThickness ?? 3, "px", 0.5),
                        Tint("StrokeColour", "Border stroke colour", Layer.StrokeColour || "#dbeafe"),
                        Flip("StrokeDash", "Dashed stencil border", !!Layer.StrokeDash),
                      ]}
                      Read={ReadLayer}
                      Write={WriteLayer}
                    />
                  </PropertyGroup>
                </>
              )}

              {/* Stamp Editable Path */}
              {Layer.Kind === "Path" && (
                <PropertyGroup Title="Editable spline contour" RightNote="PATH">
                  <Fields
                    Compact
                    List={[
                      Flip("ClosedPath", "Closed contour", Layer.ClosedPath !== false),
                      Slide("Smoothness", "Curve tension", 0, 100, Layer.Smoothness ?? 50, "%"),
                      Tint("FillColour", "Interior fill", Layer.FillColour || "#3b82f6"),
                      Tint("StrokeColour", "Contour stroke", Layer.StrokeColour || "#dbeafe"),
                      Slide("StrokeThickness", "Stroke width", 0.5, 14, Layer.StrokeThickness ?? 3, "px", 0.5),
                    ]}
                    Read={ReadLayer}
                    Write={WriteLayer}
                  />
                  <label className="li-code-field">
                    <span>SVG path d (0–120 local coordinates)</span>
                    <textarea
                      rows={2}
                      value={Layer.PathData || ""}
                      placeholder="M 24 30 L 96 30 L 84 92 L 36 92 Z"
                      onChange={(E) => PatchLayer({ PathData: E.target.value })}
                    />
                  </label>
                </PropertyGroup>
              )}

              {/* Stamp Custom SVG */}
              {Layer.Kind === "SVG" && (
                <PropertyGroup Title="Custom self-contained SVG" RightNote="SVG">
                  <label className="li-code-field">
                    <span>SVG source markup</span>
                    <textarea
                      rows={5}
                      aria-label="Stamp SVG markup"
                      value={Layer.SvgMarkup || ""}
                      onChange={(E) => PatchLayer({ SvgMarkup: E.target.value })}
                    />
                  </label>
                </PropertyGroup>
              )}
            </>
          )}

          {/* ======================================================== PATTERN & STAMP · TAB 2: NON-DESTRUCTIVE MODIFIERS & ARRAY */}
          {(WorkspaceKey === "Pattern" || WorkspaceKey === "Stamp") && Tab === "Modifiers" && (
            <>
              <PropertyGroup Title="Add non-destructive modifier" RightNote={`${Modifiers.length} active`} Hint="Stack arrays, symmetry, seeded scale variation, concentric echoes, and spatial warps in any order.">
                <div className="li-mod-registry">
                  {NonDestructiveModifierRegistry.map((Def) => (
                    <button key={Def.Key} type="button" onClick={() => AddModifier(Def.Key)}>
                      <Plus size={10} />
                      <span>{Def.Label}</span>
                    </button>
                  ))}
                </div>
              </PropertyGroup>

              {Modifiers.map((Mod, Idx) =>
              {
                const Def = NonDestructiveModifierRegistry.find((D) => D.Key === Mod.Type);
                return (
                  <PropertyGroup key={Mod.Id || Idx} Title={`${Idx + 1}. ${Def?.Label || Mod.Type}`} RightNote={Mod.Enabled === false ? "Muted" : "Live"}>
                    <div className="li-mod-card-bar">
                      <label>
                        <input
                          type="checkbox"
                          checked={Mod.Enabled !== false}
                          onChange={(E) => PatchModifier(Mod.Id, { Enabled: E.target.checked })}
                        />
                        <span>Enabled</span>
                      </label>
                      <button type="button" onClick={() => RemoveModifier(Mod.Id)} aria-label={`Remove ${Def?.Label || Mod.Type}`}>
                        <Trash2 size={11} />Remove
                      </button>
                    </div>

                    {Mod.Type === "array-grid" && (
                      <Fields
                        Compact
                        List={[
                          Pick("Layout", "Lattice", ["Grid", "Brick", "Hex", "HalfDrop"], Mod.Layout || "Grid"),
                          Slide("Columns", "Columns", 1, 6, Mod.Columns ?? 3),
                          Slide("Rows", "Rows", 1, 6, Mod.Rows ?? 3),
                        ]}
                        Read={(K, St) => Mod[K] ?? St}
                        Write={(K, Val) => PatchModifier(Mod.Id, { [K]: Val })}
                      />
                    )}

                    {Mod.Type === "array-radial" && (
                      <Fields
                        Compact
                        List={[
                          Slide("Count", "Copies per ring", 2, 24, Mod.Count ?? 8),
                          Slide("Radius", "Orbit radius", 6, 54, Mod.Radius ?? 34, "px"),
                          Slide("Rings", "Concentric rings", 1, 4, Mod.Rings ?? 1),
                          Slide("StartAngle", "Start angle", -180, 180, Mod.StartAngle ?? 0, "°"),
                          Slide("Sweep", "Arc sweep", 45, 360, Mod.Sweep ?? 360, "°"),
                          Flip("RotateCopies", "Orient copies to centre", Mod.RotateCopies !== false),
                        ]}
                        Read={(K, St) => Mod[K] ?? St}
                        Write={(K, Val) => PatchModifier(Mod.Id, { [K]: Val })}
                      />
                    )}

                    {Mod.Type === "mirror" && (
                      <Fields
                        Compact
                        List={[Pick("Axis", "Symmetry axis", ["X", "Y", "Quad4", "Kaleido8"], Mod.Axis || "Quad4")]}
                        Read={(K, St) => Mod[K] ?? St}
                        Write={(K, Val) => PatchModifier(Mod.Id, { [K]: Val })}
                      />
                    )}

                    {Mod.Type === "noise-scale" && (
                      <Fields
                        Compact
                        List={[
                          Slide("MinScale", "Minimum scale", 20, 150, Mod.MinScale ?? 65, "%"),
                          Slide("MaxScale", "Maximum scale", 40, 220, Mod.MaxScale ?? 120, "%"),
                          Slide("Seed", "Variation seed", 1, 999, Mod.Seed ?? 19),
                          Tint("TintTarget", "Alternate instance tint", Mod.TintTarget || "#60a5fa"),
                        ]}
                        Read={(K, St) => Mod[K] ?? St}
                        Write={(K, Val) => PatchModifier(Mod.Id, { [K]: Val })}
                      />
                    )}

                    {Mod.Type === "inset-echo" && (
                      <Fields
                        Compact
                        List={[
                          Slide("Copies", "Concentric echoes", 2, 6, Mod.Copies ?? 3),
                          Slide("InsetStep", "Inset step", 6, 35, Mod.InsetStep ?? 18, "%"),
                          Tint("AlternateColour", "Alternating echo colour", Mod.AlternateColour || "#93c5fd"),
                        ]}
                        Read={(K, St) => Mod[K] ?? St}
                        Write={(K, Val) => PatchModifier(Mod.Id, { [K]: Val })}
                      />
                    )}

                    {Mod.Type === "noise-jitter" && (
                      <Fields
                        Compact
                        List={[
                          Slide("PosJitter", "Position scatter", 0, 30, Mod.PosJitter ?? 8, "px"),
                          Slide("RotJitter", "Angle jitter", 0, 90, Mod.RotJitter ?? 18, "°"),
                          Slide("Dropout", "Random dropout", 0, 75, Mod.Dropout ?? 12, "%"),
                          Slide("Seed", "Random seed", 1, 999, Mod.Seed ?? 41),
                        ]}
                        Read={(K, St) => Mod[K] ?? St}
                        Write={(K, Val) => PatchModifier(Mod.Id, { [K]: Val })}
                      />
                    )}

                    {Mod.Type === "warp" && (
                      <Fields
                        Compact
                        List={[
                          Slide("Amplitude", "Wave amplitude", 0, 36, Mod.Amplitude ?? 10, "px"),
                          Slide("Frequency", "Spatial frequency", 1, 6, Mod.Frequency ?? 2, "×"),
                        ]}
                        Read={(K, St) => Mod[K] ?? St}
                        Write={(K, Val) => PatchModifier(Mod.Id, { [K]: Val })}
                      />
                    )}

                    {Mod.Type === "edge-wear" && (
                      <Fields
                        Compact
                        List={[
                          Slide("Amount", "Distress chipping", 0, 100, Mod.Amount ?? 32, "%"),
                          Slide("Seed", "Wear seed", 1, 999, Mod.Seed ?? 73),
                        ]}
                        Read={(K, St) => Mod[K] ?? St}
                        Write={(K, Val) => PatchModifier(Mod.Id, { [K]: Val })}
                      />
                    )}
                  </PropertyGroup>
                );
              })}

              {Modifiers.some((M) => M.Enabled !== false && (M.Type === "array-grid" || M.Type === "array-radial")) && ChangeLayers && (
                <button type="button" className="li-wide-btn primary" onClick={ExpandArrayToEditableLayers}>
                  <Copy size={12} />
                  <span>Expand array copies into individual editable layers</span>
                </button>
              )}
            </>
          )}

          {/* ======================================================== SHARED CHANNELS TAB (19 OPENPBR CHANNELS + FINISH / PROJECTION) */}
          {Tab === "Channels" && (
            <>
              <PropertyGroup Title="OpenPBR channel routing" RightNote={`${ActiveChannelKeys.length}/19`} Hint="Disable Surface Colour to create pure normal/height emboss stamps, or enable Metallic & Coat for foil inlays.">
                <ChannelSelector
                  Label="Enabled surface channels"
                  Channels={PaintOpenPbrChannels}
                  ActiveKeys={ActiveChannelKeys}
                  AssignActiveKeys={AssignChannelKeys}
                />
              </PropertyGroup>

              {WorkspaceKey === "Pattern" && (
                <PropertyGroup Title="Material finish & height-derived normals" RightNote={Layer.FinishKey || "custom"}>
                  <FilterSelect
                    Label="Seed from physical finish"
                    Current={Layer.FinishKey || "cotton"}
                    AssignCurrent={(Key) =>
                    {
                    const Found = SurfaceFinishProfiles.find((F) => F.Key === Key);
                      if (Found)
                      {
                        PatchLayer({ FinishKey: Key, Roughness: Found.Roughness, Metallic: Found.Metallic, Relief: Found.Relief, Coat: Found.Coat });
                      }
                    }}
                    Options={SurfaceFinishProfiles.map((F) => ({ Key: F.Key, Label: F.Label, Sub: `Rough ${F.Roughness}% · Relief ${F.Relief}` }))}
                  />
                  {ChangeLayers && (
                    <button
                      type="button"
                      className="li-wide-btn"
                      onClick={() =>
                        ReplaceDocumentStack(
                          Layers.map((L) => (L.Locked ? L : { ...L, FinishKey: Layer.FinishKey, Roughness: Layer.Roughness, Metallic: Layer.Metallic, Relief: Layer.Relief })),
                          `Assigned finish across unlocked pattern layers`,
                        )
                      }
                    >
                      Assign finish to all unlocked layers
                    </button>
                  )}
                </PropertyGroup>
              )}

              <PropertyGroup Title="Channel scalar values" RightNote="OpenPBR">
                <Fields
                  Compact
                  List={[
                    Slide("Roughness", "Roughness", 0, 100, Layer.Roughness ?? 36, "%"),
                    Slide("Metallic", "Metallic", 0, 100, Layer.Metallic ?? 0, "%"),
                    ...(WorkspaceKey === "Pattern"
                      ? [
                        Slide("Relief", "Height / relief", -100, 100, Layer.Relief ?? 45, "%"),
                        Slide("NormalStrength", "Height-derived normal gain", 0, 200, Layer.NormalStrength ?? 100, "%"),
                      ]
                      : WorkspaceKey === "Stamp"
                        ? [
                          Slide("Emboss", "Height / emboss", -100, 100, Layer.Emboss ?? 16, "%"),
                        ]
                        : [
                          Slide("Height", "Height / relief", -100, 100, Layer.Height ?? 8, "%"),
                        ]),
                    Slide("Coat", "Clearcoat weight", 0, 100, Layer.Coat ?? 20, "%"),
                    Slide("EmissiveGain", "Emissive luminance", 0, 50, Layer.EmissiveGain ?? 0, "nits"),
                  ]}
                  Read={ReadLayer}
                  Write={WriteLayer}
                />
              </PropertyGroup>

              {WorkspaceKey === "Stamp" && (
                <PropertyGroup Title="3D surface decal projection" RightNote={Layer.Projection || "Planar"}>
                  <Fields
                    Compact
                    List={[
                      Drop("Projection", "Projection space", ["Tangent planar", "UV0", "Cylindrical", "Triplanar"], Layer.Projection || "Tangent planar"),
                      Slide("PlaceU", "Surface U", 0, 100, Layer.PlaceU ?? 50, "%"),
                      Slide("PlaceV", "Surface V", 0, 100, Layer.PlaceV ?? 50, "%"),
                      Slide("GrazingLimit", "Normal grazing cutoff", 10, 90, Layer.GrazingLimit ?? 68, "°"),
                      Slide("Feather", "Edge feather", 0, 24, Layer.Feather ?? 2, "px"),
                    ]}
                    Read={ReadLayer}
                    Write={WriteLayer}
                  />
                </PropertyGroup>
              )}
            </>
          )}

          {/* ======================================================== SHARED NON-DESTRUCTIVE MASK TAB */}
          {Tab === "Mask" && (
            <PropertyGroup Title="Non-destructive layer mask" RightNote={Layer.Mask ? Layer.Mask.Mode.toUpperCase() : "UNMASKED"}>
              {!Layer.Mask ? (
                <>
                  <p className="ic-hint">Attach a procedural noise, radial vignette, stripe stencil, painted mask, or baked curvature generator.</p>
                  <OperationRow
                    Buttons={[
                      {
                        Label: "+ Procedural Noise Mask",
                        Tone: "accent",
                        Symbol: Plus,
                        Run: () =>
                        {
                          PatchLayer({ Mask: { Mode: "Noise", Threshold: 36, Softness: 28, Frequency: 6, Seed: 17, Balance: 50, Contrast: 55, Blur: 1, Invert: false, Strokes: 0 } }, `Added noise mask to ${Layer.Name}`);
                          SelectTarget("mask");
                        },
                      },
                      {
                        Label: "+ Smart Curvature",
                        Symbol: Sparkles,
                        Run: () =>
                        {
                          PatchLayer({ Mask: { Mode: "Generator", Generator: "Curvature", Threshold: 44, Balance: 46, Contrast: 68, Blur: 1, Invert: false, Strokes: 0 } }, `Added curvature mask to ${Layer.Name}`);
                          SelectTarget("mask");
                        },
                      },
                    ]}
                  />
                </>
              ) : (
                <>
                  <FilterSelect
                    Label="Mask evaluation mode"
                    Prefix="Mode:"
                    Options={[
                      { Key: "Noise", Label: "Procedural Noise", Sub: "Organic wear, chipping & breakup" },
                      { Key: "Radial", Label: "Radial Vignette", Sub: "Smooth centre-to-edge falloff" },
                      { Key: "Stripe", Label: "Directional Stripe", Sub: "Angled stencil bands" },
                      { Key: "Coverage", Label: "Painted Mask", Sub: "Hand-brushed grayscale mask" },
                      { Key: "Generator", Label: "Baked Support Map", Sub: "AO, Curvature, Cavity, Thickness, Dust" },
                    ]}
                    Current={Layer.Mask.Mode || "Noise"}
                    AssignCurrent={(Mode) => WriteMask("Mode", Mode)}
                  />

                  {Layer.Mask.Mode === "Generator" && (
                    <Fields
                      Compact
                      List={[
                        Drop("Generator", "Support output", ["Curvature", "Occlusion · dirt", "Cavity", "Top-down dust", "Thickness"], Layer.Mask.Generator || "Curvature"),
                      ]}
                      Read={ReadMask}
                      Write={WriteMask}
                    />
                  )}

                  <Fields
                    Compact
                    List={[
                      Slide("Threshold", "Mask threshold", 0, 100, Layer.Mask.Threshold ?? Layer.Mask.Balance ?? 42, "%"),
                      Slide("Softness", "Feather softness", 0, 100, Layer.Mask.Softness ?? Layer.Mask.Contrast ?? 32, "%"),
                      Slide("Frequency", "Spatial frequency", 1, 24, Layer.Mask.Frequency ?? 6, "×"),
                      Slide("Seed", "Random seed", 1, 999, Layer.Mask.Seed ?? 17),
                      Flip("Invert", "Invert mask output", Boolean(Layer.Mask.Invert)),
                    ]}
                    Read={ReadMask}
                    Write={WriteMask}
                  />

                  <OperationRow
                    Buttons={[
                      {
                        Label: `+ Stroke Mask (${Layer.Mask.Strokes ?? 0})`,
                        Tone: "accent",
                        Symbol: Paintbrush,
                        Run: () => PatchMask({ Strokes: (Layer.Mask.Strokes || 0) + 1 }),
                      },
                      {
                        Label: "Delete Mask",
                        Tone: "danger",
                        Symbol: Trash2,
                        Run: () =>
                        {
                          PatchLayer({ Mask: null }, `Removed mask from ${Layer.Name}`);
                          SelectTarget("layer");
                        },
                      },
                    ]}
                  />
                </>
              )}
            </PropertyGroup>
          )}
        </>
      )}
    </div>
  );
}
