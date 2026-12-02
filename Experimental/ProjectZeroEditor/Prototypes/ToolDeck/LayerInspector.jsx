//============================================================================================================================================
//                                                            LAYERINSPECTOR.JSX
//============================================================================================================================================
// 🧩 Texture Studio Paint, Pattern & Stamp Layer Inspector ported in layout, 5-tab Paint view (Layer / Channels / Brush / Mask / History),
// 19-channel OpenPBR mask selector, live Brush dab + Hermite FalloffCurve, 5-mode Smart Mask, and History stack — monochrome + #3b82f6 blue.

import React, { useEffect, useState } from "react";
import {
  Layers, SlidersHorizontal, Paintbrush, CircleDashed, History as HistoryIcon, Shapes, Grid2x2, Type, Crosshair,
  Plus, Trash2, Sparkles, RotateCcw,
} from "lucide-react";
import { Fields, Slide, Flip, Pick, Drop, Tint, Entry } from "./Fields.jsx";
import {
  PropertyGroup, MetricTrio, SectionTabs, FilterSelect, ChannelSelector, FalloffCurve, OperationRow,
} from "./InspectorControls.jsx";
import {
  BlendModes, PatternTemplates, StampTemplates, LayerSwatch, PatternMotifSvg, StampGraphicSvg,
} from "./PatternStampPreview.jsx";
import "./LayerInspector.css";

const PaintOpenPbrChannels = [
  { Key: "colour", Label: "Base Colour", Sub: "Diffuse sRGB" },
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
  { Key: "thickness", Label: "Thickness / SSS", Sub: "Subsurface depth" },
  { Key: "specular", Label: "Specular", Sub: "Dielectric F0" },
  { Key: "emissive", Label: "Emissive", Sub: "HDR luminance" },
  { Key: "emissiveStrength", Label: "Emissive Nits", Sub: "Self-glow gain" },
];

const BrushPresets = [
  { Key: "hard-round", Label: "Hard Round", Sub: "Crisp stencil edge", Size: 28, Hardness: 92, Flow: 100, Spacing: 10 },
  { Key: "soft-air", Label: "Soft Airbrush", Sub: "Feathered gradient", Size: 54, Hardness: 18, Flow: 55, Spacing: 14 },
  { Key: "chisel-flat", Label: "Chisel Flat", Sub: "Calligraphic rally stripe", Size: 34, Hardness: 84, Flow: 90, Spacing: 8 },
  { Key: "charcoal", Label: "Charcoal Grain", Sub: "Dry tooth breakup", Size: 42, Hardness: 48, Flow: 68, Spacing: 18 },
  { Key: "splatter", Label: "Road Mud Splatter", Sub: "Scattered droplets", Size: 64, Hardness: 76, Flow: 80, Spacing: 38 },
  { Key: "weld-bead", Label: "Weld Bead Relief", Sub: "Positive height ridge", Size: 22, Hardness: 70, Flow: 95, Spacing: 24 },
];

const EmbeddedMaterials = [
  { Key: "Car paint · cobalt", Label: "Car paint · cobalt", Sub: "Clearcoated metallic", Colour: "#1d3c78", Rough: 16, Metal: 68, Coat: 92 },
  { Key: "Painted alloy", Label: "Painted alloy", Sub: "Satin automotive", Colour: "#3b82f6", Rough: 28, Metal: 45, Coat: 60 },
  { Key: "Brushed structural steel", Label: "Brushed structural steel", Sub: "Raw conductor", Colour: "#94a3b8", Rough: 32, Metal: 100, Coat: 0 },
  { Key: "Anodized titanium", Label: "Anodized titanium", Sub: "Satin aerospace", Colour: "#56637a", Rough: 30, Metal: 95, Coat: 15 },
  { Key: "Carbon twill 2×2", Label: "Carbon twill 2×2", Sub: "Gloss composite", Colour: "#1f242d", Rough: 20, Metal: 22, Coat: 90 },
  { Key: "Cabin Alcantara", Label: "Cabin Alcantara", Sub: "Matte microfibre", Colour: "#33302c", Rough: 88, Metal: 0, Coat: 0 },
  { Key: "Weathered bronze", Label: "Weathered bronze", Sub: "Patina metal", Colour: "#9a6b3b", Rough: 46, Metal: 82, Coat: 0 },
];

const SmartGenerators = [
  { Key: "Edge wear", Label: "Edge Wear", Sub: "Curvature + grunge abrasion" },
  { Key: "Dirt · splashes", Label: "Lower Dirt & Splashes", Sub: "AO + ground proximity" },
  { Key: "Cavity dust", Label: "Cavity Dust", Sub: "Ambient occlusion crevices" },
  { Key: "Sun bleach", Label: "Top-Down Sun Fade", Sub: "+Y directional exposure" },
  { Key: "Rain streaks", Label: "Vertical Rain Streaks", Sub: "Gravity drip trails" },
  { Key: "Oxidation", Label: "Surface Oxidation", Sub: "Cellular rust / patina" },
];

const TabsByWorkspace = {
  Paint: [
    { Key: "Layer", Label: "Layer", Symbol: Layers },
    { Key: "Channels", Label: "Channels", Symbol: SlidersHorizontal },
    { Key: "Brush", Label: "Brush", Symbol: Paintbrush },
    { Key: "Mask", Label: "Mask", Symbol: CircleDashed },
    { Key: "History", Label: "History", Symbol: HistoryIcon },
  ],
  Pattern: [
    { Key: "Motif", Label: "Motif", Symbol: Shapes },
    { Key: "Tile", Label: "Weave", Symbol: Grid2x2 },
    { Key: "Channels", Label: "Channels", Symbol: SlidersHorizontal },
    { Key: "Mask", Label: "Mask", Symbol: CircleDashed },
  ],
  Stamp: [
    { Key: "Graphic", Label: "Graphic", Symbol: Type },
    { Key: "Place", Label: "Placement", Symbol: Crosshair },
    { Key: "Channels", Label: "Channels", Symbol: SlidersHorizontal },
    { Key: "Mask", Label: "Mask", Symbol: CircleDashed },
  ],
};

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
})
{
  const WorkspaceKey = ExplicitWorkspaceKey || Workspace?.Key || "Paint";
  const Layer = Selected || ExplicitLayer;
  const Tabs = TabsByWorkspace[WorkspaceKey] || TabsByWorkspace.Paint;
  const [Tab, AssignTab] = useState(Tabs[0].Key);
  const [TileMode, AssignTileMode] = useState("3x3");
  const [BrushPreset, AssignBrushPreset] = useState("chisel-flat");
  const [BrushCurve, AssignBrushCurve] = useState([[0, 0], [0.32, 0.22], [0.72, 0.84], [1, 1]]);
  const [LocalBrush, AssignLocalBrush] = useState({
    size: 34, hardness: 80, flow: 90, spacing: 12, jitter: 4, angle: 0, lazy: true, lazyRadius: 24, sym: "Off",
  });

  useEffect(() =>
  {
    AssignTab(Tabs[0].Key);
  }, [WorkspaceKey]);

  useEffect(() =>
  {
    if (SelectedTarget === "mask") AssignTab("Mask");
    else if (Tab === "Mask" && SelectedTarget === "layer") AssignTab(Tabs[0].Key);
  }, [SelectedTarget, Layer?.Key]);

  if (!Layer)
  {
    return (
      <div className="li-empty">
        <Layers size={22} strokeWidth={1.3} />
        <p>Select a layer in the stack to inspect its OpenPBR channels, brush tip, smart mask, or stroke history.</p>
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

  const SelectTarget = (Target) =>
  {
    if (PickTarget) PickTarget(Target);
    else if (PickLayer) PickLayer(Layer.Key, Target);
  };

  const PatchMask = (Patch) =>
  {
    const Base = Layer.Mask || {
      Mode: "Generator", Generator: "Curvature", Procedural: "Perlin", PickedTint: "#3b82f6",
      Tolerance: 24, Balance: 50, Contrast: 55, Blur: 1, Invert: false, Strokes: 0,
    };
    PatchLayer({ Mask: { ...Base, ...Patch } });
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
    .filter(([, On]) => Boolean(On))
    .map(([Key]) => Key);

  const AssignChannelKeys = (NextKeys) =>
  {
    const Updated = {};
    PaintOpenPbrChannels.forEach((Ch) => { Updated[Ch.Key] = NextKeys.includes(Ch.Key); });
    PatchLayer({ Channels: Updated }, `${Layer.Name}: ${NextKeys.length} PBR channels`);
  };

  const FolderMemberCount = Layer.Kind === "Folder"
    ? Layers.filter((Each) => Each.Parent === Layer.Key).length
    : 0;

  const DabSize = Math.max(8, Math.min(72, Number(ReadBrush("size", 34)) * 0.62));
  const DabHard = Number(ReadBrush("hardness", 80));

  return (
    <div className="li">
      {/* Breadcrumb */}
      <div className="in-breadcrumb">
        <span>{Workspace?.Label || WorkspaceKey} · {Layer.Kind}</span>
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
            <button type="button" onClick={ResetStack} title="Reset layer stack">
              <RotateCcw size={11} />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Layer Heading */}
      <header className="li-head">
        <strong>{Layer.Name}</strong>
        <span>
          {Piece?.Name || "Active piece"} · {Layer.Blend || "Normal"} · {Layer.Opacity ?? 100}%
          {Layer.Kind === "Folder" ? ` · ${FolderMemberCount} nested` : ""}
        </span>
      </header>

      {/* Live Workspace Hero Preview */}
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
              <span>Seamless Tile · {Layer.Weave || "Twill"}</span>
              <div className="psp-seg-toggle">
                <button type="button" className={TileMode === "1x1" ? "on" : ""} onClick={() => AssignTileMode("1x1")}>1×1</button>
                <button type="button" className={TileMode === "3x3" ? "on" : ""} onClick={() => AssignTileMode("3x3")}>3×3</button>
              </div>
            </div>
            <PatternMotifSvg Motif={Layer} Repeat={TileMode === "3x3" ? 3 : 1} Size={136} Rounded />
          </div>
        )}
        {WorkspaceKey === "Stamp" && (
          <div className="psp-hero">
            <div className="psp-hero-bar">
              <span>Projected Plate · {Layer.Projection || "Planar"}</span>
              <span>{Layer.Scale ?? 100}%</span>
            </div>
            <StampGraphicSvg Layers={Layers} Backdrop={Piece?.Swatch || "#1d3c78"} Size={136} Rounded />
          </div>
        )}
      </div>

      {/* KPI Trio */}
      <MetricTrio
        Metrics={[
          { Label: "Opacity", Lit: true, Reading: `${Layer.Opacity ?? 100}%`, Sub: Layer.Blend || "Normal" },
          { Label: "PBR Channels", Reading: `${ActiveChannelKeys.length}`, Sub: "OpenPBR targets" },
          {
            Label: Layer.Mask ? "Layer Mask" : "Strokes",
            Reading: Layer.Mask ? Layer.Mask.Mode : `${Layer.StrokeCount ?? 0}`,
            Sub: Layer.Mask ? `${Layer.Mask.Balance ?? 50}% bal` : Layer.Kind,
          },
        ]}
      />

      {/* Quick Template Strip for Pattern & Stamp */}
      {WorkspaceKey === "Pattern" && Tab === "Motif" && Layer.Kind !== "Folder" && (
        <div className="li-presets">
          <span className="fd-label">Seamless Motif Presets</span>
          <div className="li-preset-row">
            {PatternTemplates.map((Tpl) => (
              <button
                key={Tpl.Key}
                type="button"
                className="li-preset-chip"
                onClick={() =>
                  PatchLayer(
                    {
                      Motif: Tpl.Motif, FillColour: Tpl.FillColour, SecondaryColour: Tpl.SecondaryColour,
                      StrokeColour: Tpl.StrokeColour, StrokeThickness: Tpl.StrokeThickness, Weave: Tpl.Weave,
                      Scale: Tpl.Scale, Rotation: Tpl.Rotation, Sides: Tpl.Sides, Symmetry: Tpl.Symmetry,
                      Roughness: Tpl.Roughness, Relief: Tpl.Relief,
                    },
                    `Applied "${Tpl.Name}"`,
                  )
                }
              >
                <i style={{ background: Tpl.FillColour }} />
                <span>{Tpl.Name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {WorkspaceKey === "Stamp" && Tab === "Graphic" && Layer.Kind !== "Folder" && (
        <div className="li-presets">
          <span className="fd-label">Stamp Plate Presets</span>
          <div className="li-preset-row">
            {StampTemplates.map((Tpl) => (
              <button
                key={Tpl.Key}
                type="button"
                className="li-preset-chip"
                onClick={() =>
                  PatchLayer(
                    {
                      Kind: Tpl.Kind, StampText: Tpl.StampText, Font: Tpl.Font, FontSize: Tpl.FontSize,
                      FillColour: Tpl.FillColour, SecondaryColour: Tpl.SecondaryColour, StrokeColour: Tpl.StrokeColour,
                      StrokeThickness: Tpl.StrokeThickness, Shape: Tpl.Shape, Rotation: Tpl.Rotation,
                      Scale: Tpl.Scale, Emboss: Tpl.Emboss, ArrayMode: Tpl.ArrayMode || "Single", ArrayCount: Tpl.ArrayCount || 1,
                    },
                    `Applied "${Tpl.Name}"`,
                  )
                }
              >
                <i style={{ background: Tpl.FillColour }} />
                <span>{Tpl.Name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Inspector Section Tabs */}
      <SectionTabs
        AriaLabel={`${WorkspaceKey} inspector tabs`}
        Current={Tab}
        AssignCurrent={AssignTab}
        Tabs={Tabs.map((EntryTab) =>
          EntryTab.Key === "Channels"
            ? { ...EntryTab, Count: ActiveChannelKeys.length }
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
                  Tint("FillColour", "Fill albedo", Layer.FillColour || "#3b82f6"),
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
                Label="Material Asset"
                Prefix="Mat:"
                Placeholder="Filter OpenPBR materials..."
                Options={EmbeddedMaterials}
                Current={Layer.MaterialPreset || "Painted alloy"}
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
                  Tint("FillColour", "Albedo tint override", Layer.FillColour || "#1d3c78"),
                  Slide("Tiling", "Material tiling", 0.25, 16, Layer.Tiling ?? 1, "×", 0.25),
                  Flip("Triplanar", "Triplanar world projection", Boolean(Layer.Triplanar)),
                ]}
                Read={ReadLayer}
                Write={WriteLayer}
              />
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
                  Tint("FillColour", "Glyph colour", Layer.FillColour || "#f8fafc"),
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
              Label="Brush Tip Preset"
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
                  WriteBrush("flow", Spec.Flow);
                  WriteBrush("spacing", Spec.Spacing);
                }
              }}
            />

            <Fields
              List={[
                Slide("size", "Brush size", 1, 200, 34, "px"),
                Slide("hardness", "Edge hardness", 0, 100, 80, "%"),
                Slide("flow", "Stroke flow", 1, 100, 90, "%"),
                Slide("spacing", "Dab spacing", 2, 100, 12, "%"),
                Slide("jitter", "Scatter jitter", 0, 100, 4, "%"),
                Slide("angle", "Tip angle", -180, 180, 0, "°"),
                Pick("sym", "Mirror symmetry", ["Off", "Mirror X", "Mirror Z", "Radial 4"], "Off"),
                Flip("lazy", "Lazy-mouse stabilizer", true),
                ...(ReadBrush("lazy", true) ? [Slide("lazyRadius", "Stabilizer string", 4, 80, 24, "px")] : []),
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
                <strong>Current state · {Layer.Name}</strong>
                <small>{Layers.length} layers · {Layer.StrokeCount ?? 0} strokes</small>
              </div>
              <span>LIVE</span>
            </div>
            {History.map((EntryItem, Index) => (
              <button
                key={EntryItem.Id || Index}
                type="button"
                className="li-history-row"
                onClick={() =>
                {
                  if (JumpHistory) JumpHistory(EntryItem);
                  else if (RevertHistory) RevertHistory(Index);
                }}
              >
                <i />
                <div>
                  <strong>{EntryItem.Label || `Checkpoint ${Index + 1}`}</strong>
                  <small>{EntryItem.When || EntryItem.At || `Step #${Index + 1}`}</small>
                </div>
                <span>Revert</span>
              </button>
            ))}
            {!History.length && (
              <p className="ic-hint">Adjust channels, add layers, or press Record Checkpoint below to populate undo history.</p>
            )}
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

      {/* ======================================================== PATTERN · MOTIF & TILE TABS */}
      {WorkspaceKey === "Pattern" && Tab === "Motif" && (
        <PropertyGroup Title="Seamless Motif Geometry" RightNote={(Layer.Motif || "twill").toUpperCase()}>
          <Fields
            List={[
              Entry("Name", "Layer name", Layer.Name),
              Drop("Blend", "Blend mode", BlendModes, Layer.Blend || "Normal"),
              Slide("Opacity", "Layer opacity", 0, 100, Layer.Opacity ?? 100, "%"),
              ...(Layer.Kind !== "Folder"
                ? [
                  Drop("Motif", "Motif generator", ["twill", "perforated", "chevron", "star", "herringbone", "diamond"], Layer.Motif || "twill"),
                  Tint("FillColour", "Primary motif colour", Layer.FillColour === "transparent" ? "#252b36" : (Layer.FillColour || "#252b36")),
                  Tint("SecondaryColour", "Ground colour", Layer.SecondaryColour || "#12161f"),
                  Tint("StrokeColour", "Thread / stroke", Layer.StrokeColour || "#3b82f6"),
                  Slide("StrokeThickness", "Thread width", 0.5, 10, Layer.StrokeThickness ?? 2.5, "px", 0.5),
                  Slide("Scale", "Motif scale", 35, 160, Layer.Scale ?? 100, "%"),
                  Slide("Rotation", "Motif angle", -180, 180, Layer.Rotation ?? 0, "°"),
                  Slide("Sides", "Polygon / star points", 3, 12, Layer.Sides ?? 6, ""),
                  Drop("Symmetry", "Symmetry", ["None", "Mirror 4-way", "Hexagonal", "Radial 8"], Layer.Symmetry || "Mirror 4-way"),
                ]
                : []),
            ]}
            Read={ReadLayer}
            Write={WriteLayer}
          />
        </PropertyGroup>
      )}

      {WorkspaceKey === "Pattern" && Tab === "Tile" && (
        <PropertyGroup Title="Seamless Weave · Lattice" RightNote={Layer.TileRes || "2048"}>
          <Fields
            List={[
              Drop("Weave", "Weave construction", ["Carbon twill", "Plain weave", "Satin", "Herringbone", "Perforated leather", "Contrast stitch"], Layer.Weave || "Carbon twill"),
              Pick("Lattice", "Repeat lattice", ["Square", "Hexagonal", "Half-drop"], Layer.Lattice || "Square"),
              Pick("TileRes", "Export map size", ["512", "1024", "2048", "4096"], Layer.TileRes || "2048"),
              Slide("Relief", "Weave relief", 0, 100, Layer.Relief ?? 50, "%"),
              Slide("Roughness", "Yarn roughness", 0, 100, Layer.Roughness ?? 48, "%"),
              Slide("Metallic", "Metallic thread", 0, 100, Layer.Metallic ?? 10, "%"),
            ]}
            Read={ReadLayer}
            Write={WriteLayer}
          />
        </PropertyGroup>
      )}

      {/* ======================================================== STAMP · GRAPHIC & PLACEMENT TABS */}
      {WorkspaceKey === "Stamp" && Tab === "Graphic" && (
        <PropertyGroup Title="Stamp Plate · Typography" RightNote={Layer.Kind.toUpperCase()}>
          <Fields
            List={[
              Entry("Name", "Component name", Layer.Name),
              Drop("Blend", "Blend mode", BlendModes, Layer.Blend || "Normal"),
              Slide("Opacity", "Opacity", 0, 100, Layer.Opacity ?? 100, "%"),
              ...(Layer.Kind !== "Folder"
                ? [
                  Entry("StampText", "Text / number", Layer.StampText ?? ""),
                  Drop("Font", "Typeface", ["DM Sans", "Monospace", "Serif"], Layer.Font || "DM Sans"),
                  Slide("FontSize", "Font size", 10, 96, Layer.FontSize ?? 48, "pt"),
                  Slide("Tracking", "Letter spacing", -4, 18, Layer.Tracking ?? 2, "px"),
                  Drop("Shape", "Plate geometry", ["None", "Circle", "Rectangle", "Hexagon", "Triangle", "Star"], Layer.Shape || "Circle"),
                  Tint("FillColour", "Plate fill", Layer.FillColour || "#f8fafc"),
                  Tint("SecondaryColour", "Text / inner", Layer.SecondaryColour || "#111827"),
                  Tint("StrokeColour", "Rim stroke", Layer.StrokeColour || "#3b82f6"),
                  Slide("StrokeThickness", "Border width", 0, 12, Layer.StrokeThickness ?? 4, "px", 0.5),
                  Pick("ArrayMode", "Array", ["Single", "Radial"], Layer.ArrayMode || "Single"),
                  ...(Layer.ArrayMode === "Radial" ? [Slide("ArrayCount", "Radial count", 3, 16, Layer.ArrayCount ?? 8, "")] : []),
                ]
                : []),
            ]}
            Read={ReadLayer}
            Write={WriteLayer}
          />
        </PropertyGroup>
      )}

      {WorkspaceKey === "Stamp" && Tab === "Place" && (
        <PropertyGroup Title="Surface Projection · Emboss" RightNote={Layer.Projection || "PLANAR"}>
          <Fields
            List={[
              Drop("Projection", "Projection mode", ["Tangent planar", "UV0", "Triplanar", "Cylindrical"], Layer.Projection || "Tangent planar"),
              Slide("Scale", "Stamp scale", 20, 180, Layer.Scale ?? 100, "%"),
              Slide("Rotation", "Stamp angle", -180, 180, Layer.Rotation ?? 0, "°"),
              Slide("OffsetX", "Nudge X", -60, 60, Layer.OffsetX ?? 0, "px"),
              Slide("OffsetY", "Nudge Y", -60, 60, Layer.OffsetY ?? 0, "px"),
              Slide("Feather", "Edge feather", 0, 20, Layer.Feather ?? 2, "px"),
              Slide("Emboss", "Normal emboss", -100, 100, Layer.Emboss ?? 15, "%"),
            ]}
            Read={ReadLayer}
            Write={WriteLayer}
          />
        </PropertyGroup>
      )}

      {/* ======================================================== SHARED CHANNELS TAB (19 OPENPBR CHANNELS) */}
      {Tab === "Channels" && (
        <>
          <PropertyGroup Title="OpenPBR Channel Routing" RightNote={`${ActiveChannelKeys.length}/19`} Hint="Toggle which surface channels this layer contributes to during stack evaluation.">
            <ChannelSelector
              Label="Enabled Layer Channels"
              Channels={PaintOpenPbrChannels}
              ActiveKeys={ActiveChannelKeys}
              AssignActiveKeys={AssignChannelKeys}
            />
          </PropertyGroup>

          <PropertyGroup Title="Channel Scalar Overrides" RightNote="PBR">
            <Fields
              List={[
                Slide("Roughness", "Roughness", 0, 100, Layer.Roughness ?? 36, "%"),
                Slide("Metallic", "Metallic", 0, 100, Layer.Metallic ?? 0, "%"),
                Slide("Height", "Height / relief", -100, 100, Layer.Height ?? 8, "%"),
                Slide("Coat", "Clearcoat weight", 0, 100, Layer.Coat ?? 20, "%"),
                Slide("CoatRough", "Coat roughness", 0, 100, Layer.CoatRough ?? 8, "%"),
                Slide("EmissiveGain", "Emissive luminance", 0, 50, Layer.EmissiveGain ?? 0, "nits"),
              ]}
              Read={ReadLayer}
              Write={WriteLayer}
            />
          </PropertyGroup>
        </>
      )}

      {/* ======================================================== SHARED 5-MODE MASK TAB */}
      {Tab === "Mask" && (
        <PropertyGroup Title="Non-Destructive Layer Mask" RightNote={Layer.Mask ? Layer.Mask.Mode.toUpperCase() : "UNMASKED"}>
          {!Layer.Mask ? (
            <>
              <p className="ic-hint">Attach a paintable coverage mask, baked support-map generator, procedural noise mask, or Part-ID isolator.</p>
              <OperationRow
                Buttons={[
                  {
                    Label: "+ White Reveal",
                    Tone: "accent",
                    Symbol: Plus,
                    Run: () =>
                    {
                      PatchLayer({ Mask: { Mode: "Coverage", Generator: "None", Balance: 100, Contrast: 50, Blur: 0, Invert: false, Strokes: 0 } }, `Added white mask to ${Layer.Name}`);
                      SelectTarget("mask");
                    },
                  },
                  {
                    Label: "+ Smart Curvature",
                    Symbol: Sparkles,
                    Run: () =>
                    {
                      PatchLayer({ Mask: { Mode: "Generator", Generator: "Curvature", Balance: 46, Contrast: 68, Blur: 1, Invert: false, Strokes: 0 } }, `Added curvature mask to ${Layer.Name}`);
                      SelectTarget("mask");
                    },
                  },
                ]}
              />
            </>
          ) : (
            <>
              <FilterSelect
                Label="Mask Evaluation Mode"
                Prefix="Mode:"
                Options={[
                  { Key: "Coverage", Label: "Painted Coverage", Sub: "Hand-brushed grayscale mask" },
                  { Key: "Generator", Label: "Baked Support Map", Sub: "AO, Curvature, Cavity, Thickness, Dust" },
                  { Key: "Procedural", Label: "Procedural Noise", Sub: "Perlin, Voronoi, Scratches" },
                  { Key: "ColorRange", Label: "Colour Range Pick", Sub: "Isolate underlying albedo tint" },
                  { Key: "MaterialID", Label: "Part / Material ID", Sub: "Exact sub-piece colour hash" },
                ]}
                Current={Layer.Mask.Mode || "Coverage"}
                AssignCurrent={(Mode) => WriteMask("Mode", Mode)}
              />

              {Layer.Mask.Mode === "Generator" && (
                <Fields
                  List={[
                    Drop("Generator", "Support map", ["Curvature", "Occlusion · dirt", "Cavity", "Top-down dust", "Thickness"], Layer.Mask.Generator || "Curvature"),
                  ]}
                  Read={ReadMask}
                  Write={WriteMask}
                />
              )}

              {Layer.Mask.Mode === "Procedural" && (
                <Fields
                  List={[
                    Drop("Procedural", "Noise kernel", ["Perlin FBM", "Voronoi Cellular", "Anisotropic Scratches", "Splatter Dots"], Layer.Mask.Procedural || "Perlin FBM"),
                  ]}
                  Read={ReadMask}
                  Write={WriteMask}
                />
              )}

              {(Layer.Mask.Mode === "ColorRange" || Layer.Mask.Mode === "MaterialID") && (
                <Fields
                  List={[
                    Tint("PickedTint", Layer.Mask.Mode === "MaterialID" ? "Part ID colour" : "Target colour", Layer.Mask.PickedTint || "#3b82f6"),
                    Slide("Tolerance", "Match tolerance", 1, 100, Layer.Mask.Tolerance ?? 24, "%"),
                  ]}
                  Read={ReadMask}
                  Write={WriteMask}
                />
              )}

              <Fields
                List={[
                  Slide("Balance", "Mask balance", 0, 100, Layer.Mask.Balance ?? 50, "%"),
                  Slide("Contrast", "Mask contrast", 0, 100, Layer.Mask.Contrast ?? 55, "%"),
                  Slide("Blur", "Edge feather", 0, 16, Layer.Mask.Blur ?? 1, "px", 0.5),
                  Flip("Invert", "Invert mask output", Boolean(Layer.Mask.Invert)),
                ]}
                Read={ReadMask}
                Write={WriteMask}
              />

              <OperationRow
                Buttons={[
                  {
                    Label: `+ Paint Mask (${Layer.Mask.Strokes ?? 0})`,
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
    </div>
  );
}
