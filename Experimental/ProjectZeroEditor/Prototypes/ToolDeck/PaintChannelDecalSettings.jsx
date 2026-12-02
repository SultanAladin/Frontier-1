//============================================================================================================================================
//                                                   PAINTCHANNELDECALSETTINGS.JSX
//============================================================================================================================================
// 🧩 Texture Paint modular extensions:
//   1. PaintSettingsPanel       — Global Texture Set + Active Layer + Active Mask + Stencil/Decal buffer resolution, bit depth, UV/UDIM,
//                                 seam dilation, normal orientation, live VRAM budget estimator.
//   2. PaintChannelBoxesPanel   — Renders EVERY enabled channel (Surface Colour, Roughness, Metallic, Height, Normal, AO, Clearcoat, etc.)
//                                 in its OWN individual PropertyGroup box + full Custom Channel creation (Wetness, Wear, TeamTint, etc.).
//   3. PaintDecalLayerPanel     — 3-mode Decal Layer authoring:
//                                 • Stamp Workspace Decal (live StampGraphicSvg + full Stamp shape/rich-text/modifier/emboss settings)
//                                 • Pattern Workspace Patch (live PatternMotifSvg + full Pattern motif/loom/repeat/stitch/relief settings)
//                                 • Image / Imported Graphic (file upload + built-in plates + basic image manipulation: Crop, Flip H/V,
//                                   Rotate, Exposure/Brightness/Contrast/Gamma, Hue/Saturation/Tint/Invert/Grayscale, Chroma/Luma Alpha,
//                                   Blur/Sharpen/Feather, 3D Surface Projection).

import React, { useMemo, useRef, useState } from "react";
import {
  ArrowUpRight, FlipHorizontal2, FlipVertical2, Grid2x2, HardDrive, Image as ImageIcon,
  Layers as LayersIcon, Orbit, Plus, RotateCcw, RotateCw, Shapes, SlidersHorizontal, Sticker, Trash2, Upload, X,
} from "lucide-react";
import { Fields, Slide, Flip, Pick, Drop, Tint, Entry } from "./Fields.jsx";
import {
  PropertyGroup, MetricTrio, ChannelSelector, FilterSelect, MultiStopStrip,
} from "./InspectorControls.jsx";
import {
  BlendModes, PatternMotifSvg, StampGraphicSvg, MotifPrimitiveRegistry,
  LoomDraftSeeds, SurfaceFinishProfiles, NonDestructiveModifierRegistry,
} from "./PatternStampPreview.jsx";
import {
  ProceduralGeneratorProcedures, ConstructFieldRasterUrl,
} from "./ProceduralSurfaceEngine.js";
import "./PaintChannelDecalSettings.css";

export const StandardPaintChannels = [
  { Key: "colour", Label: "Surface Colour", Short: "Col", KindType: "colour", DefaultReading: "#3b82f6", Sub: "Diffuse / metallic albedo" },
  { Key: "roughness", Label: "Roughness", Short: "Rgh", KindType: "scalar", Min: 0, Max: 100, Unit: "%", DefaultReading: 36, Sub: "Microfacet specular spread" },
  { Key: "metallic", Label: "Metallic", Short: "Met", KindType: "scalar", Min: 0, Max: 100, Unit: "%", DefaultReading: 0, Sub: "Dielectric → metallic" },
  { Key: "height", Label: "Height / Relief", Short: "Hgt", KindType: "signed", Min: -100, Max: 100, Unit: "%", DefaultReading: 8, Sub: "Signed bump displacement" },
  { Key: "normal", Label: "Tangent Normal", Short: "Nrm", KindType: "scalar", Min: 0, Max: 200, Unit: "%", DefaultReading: 100, Sub: "RNM tangent normal strength" },
  { Key: "ao", Label: "Ambient Occlusion", Short: "AO", KindType: "scalar", Min: 0, Max: 100, Unit: "%", DefaultReading: 100, Sub: "Micro-cavity shadowing" },
  { Key: "coat", Label: "Clearcoat Weight", Short: "Ct", KindType: "scalar", Min: 0, Max: 100, Unit: "%", DefaultReading: 25, Sub: "Dielectric topcoat lacquer" },
  { Key: "coatRoughness", Label: "Clearcoat Roughness", Short: "CtR", KindType: "scalar", Min: 0, Max: 100, Unit: "%", DefaultReading: 8, Sub: "Lacquer glossiness" },
  { Key: "specular", Label: "Specular Weight", Short: "Spc", KindType: "scalar", Min: 0, Max: 100, Unit: "%", DefaultReading: 55, Sub: "Dielectric F0 reflectance" },
  { Key: "sheen", Label: "Sheen Weight", Short: "Shn", KindType: "scalar", Min: 0, Max: 100, Unit: "%", DefaultReading: 0, Sub: "Cloth / microfibre nap" },
  { Key: "anisotropy", Label: "Anisotropy", Short: "Ani", KindType: "scalar", Min: 0, Max: 100, Unit: "%", DefaultReading: 0, Sub: "Brushed directional highlight" },
  { Key: "subsurface", Label: "Subsurface", Short: "SSS", KindType: "scalar", Min: 0, Max: 100, Unit: "%", DefaultReading: 0, Sub: "Translucent scatter weight" },
  { Key: "transmission", Label: "Transmission", Short: "Trn", KindType: "scalar", Min: 0, Max: 100, Unit: "%", DefaultReading: 0, Sub: "Refractive glass clarity" },
  { Key: "opacity", Label: "Cutout Opacity", Short: "Opa", KindType: "scalar", Min: 0, Max: 100, Unit: "%", DefaultReading: 100, Sub: "Surface cutout alpha" },
  { Key: "emissive", Label: "Emissive Colour", Short: "Emi", KindType: "colour", DefaultReading: "#60a5fa", Sub: "Self-illuminated radiance" },
];

export const ResolutionSteps = ["256", "512", "1024", "2048", "4096", "8192"];

export const DefaultPaintSettings = {
  SetResolution: "2048",
  Aspect: "1:1",
  BitDepth: "RGBA16F (16-bit Half)",
  UvTarget: "UV0 · Primary",
  ColorSpace: "ACEScg Linear",
  DefaultMaskScale: "1× Match Set",
  MaskPrecision: "L8 (8-bit Linear)",
  StencilBufferRes: "2048",
  TileBufferPx: "256",
  SeamDilation: 8,
  NormalFormat: "+Y OpenGL",
  MipFilter: "Anisotropic 16×",
  RebakeOnResize: true,
};

// Built-in procedural SVG data-URI decal graphics so Image / Graphic manipulation works immediately even before uploading a local file!
const BuiltInDecalGraphics = [
  {
    Key: "hazard-chevron",
    Label: "Hazard Warning Chevron",
    Sub: "512×512 · RGBA crisp graphic",
    Url: `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect x="12" y="28" width="136" height="104" rx="14" fill="#eab308" stroke="#111827" stroke-width="8"/><path d="M24 120 L58 40 L82 40 L48 120 Z M74 120 L108 40 L132 40 L98 120 Z" fill="#111827"/><rect x="20" y="36" width="120" height="88" rx="8" fill="none" stroke="#fef08a" stroke-width="2"/></svg>`)}`,
  },
  {
    Key: "race-plate",
    Label: "Competition Door Plate",
    Sub: "1024×1024 · RGBA layered plate",
    Url: `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><circle cx="80" cy="80" r="64" fill="#f8fafc" stroke="#1d4ed8" stroke-width="10"/><rect x="28" y="24" width="104" height="24" rx="6" fill="#dc2626"/><text x="80" y="40" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="12" font-weight="800">FRONTIER</text><text x="80" y="108" text-anchor="middle" fill="#0f172a" font-family="sans-serif" font-size="56" font-weight="900">74</text></svg>`)}`,
  },
  {
    Key: "inspection-stencil",
    Label: "Tow & Pressure Stencil",
    Sub: "512×512 · Monochrome alpha stencil",
    Url: `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect x="18" y="34" width="124" height="92" rx="10" fill="none" stroke="#f8fafc" stroke-width="5" stroke-dasharray="12 6"/><polygon points="80,48 108,82 90,82 90,112 70,112 70,82 52,82" fill="#38bdf8"/><text x="80" y="26" text-anchor="middle" fill="#f8fafc" font-family="monospace" font-size="13" font-weight="700">TOW RING · 2.4 BAR</text></svg>`)}`,
  },
  {
    Key: "spec-plate",
    Label: "Riveted Chassis Spec Plate",
    Sub: "1024×512 · Metallic plate",
    Url: `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect x="14" y="42" width="132" height="76" rx="8" fill="#1e293b" stroke="#94a3b8" stroke-width="4"/><circle cx="24" cy="52" r="4" fill="#cbd5e1"/><circle cx="136" cy="52" r="4" fill="#cbd5e1"/><circle cx="24" cy="108" r="4" fill="#cbd5e1"/><circle cx="136" cy="108" r="4" fill="#cbd5e1"/><text x="80" y="74" text-anchor="middle" fill="#93c5fd" font-family="monospace" font-size="13" font-weight="700">PZ-CHASSIS REV 4</text><text x="80" y="96" text-anchor="middle" fill="#e2e8f0" font-family="monospace" font-size="11">1180 KG · AWD</text></svg>`)}`,
  },
];

//============================================================================================================================================
//  1. TEXTURE PAINT SETTINGS PANEL (Set / Layer / Mask / Stencil Resolution + Bit Depth + VRAM)
//============================================================================================================================================

export function PaintSettingsPanel({
  PaintSettings,
  Settings,
  UpdatePaintSettings,
  UpdateSettings,
  Layer,
  Layers = [],
  CustomChannels = [],
  PatchLayer,
  DirectGroundTarget = false,
  ReturnToLayer,
})
{
  const Safe = { ...DefaultPaintSettings, ...(PaintSettings || Settings || {}) };
  const HandleWriteSettings = UpdatePaintSettings || UpdateSettings;
  const TargetRes = Number(Safe.SetResolution) || 2048;
  const AspectFactor = Safe.Aspect === "2:1" || Safe.Aspect === "1:2" ? 0.5 : 1;
  const BytesPerCh = Safe.BitDepth.includes("32") ? 16 : Safe.BitDepth.includes("16") ? 8 : 4;

  // Estimate live VRAM across active layers + masks + custom channels
  const VramMb = useMemo(() =>
  {
    let TotalBytes = 0;
    for (const L of Layers)
    {
      if (!L || L.Kind === "Folder") continue;
      const LRes = L.ResolutionOverride && L.ResolutionOverride !== "Inherit" ? Number(L.ResolutionOverride) : TargetRes;
      const Pixels = LRes * (LRes * AspectFactor);
      const EnabledCount = Math.max(1, Object.values(L.Channels || {}).filter(Boolean).length);
      TotalBytes += Pixels * Math.min(enabledCap(EnabledCount), 6) * (BytesPerCh / 2);
      if (L.Mask)
      {
        const MRes = L.Mask.ResolutionOverride && L.Mask.ResolutionOverride !== "Inherit"
          ? Number(L.Mask.ResolutionOverride)
          : Safe.DefaultMaskScale.startsWith("0.5")
            ? TargetRes * 0.5
            : Safe.DefaultMaskScale.startsWith("0.25")
              ? TargetRes * 0.25
              : TargetRes;
        TotalBytes += MRes * (MRes * AspectFactor) * (Safe.MaskPrecision.includes("16") ? 2 : 1);
      }
    }
    return Math.max(2, Math.round((TotalBytes * 1.33) / (1024 * 1024)));
  }, [Layers, TargetRes, AspectFactor, BytesPerCh, Safe.DefaultMaskScale, Safe.MaskPrecision]);

  function enabledCap(N) { return N; }

  const EffectiveLayerRes = Layer?.ResolutionOverride && Layer.ResolutionOverride !== "Inherit"
    ? `${Layer.ResolutionOverride}²`
    : `${Safe.SetResolution}² (Set)`;
  const EffectiveMaskRes = Layer?.Mask
    ? (Layer.Mask.ResolutionOverride && Layer.Mask.ResolutionOverride !== "Inherit"
      ? `${Layer.Mask.ResolutionOverride}²`
      : Safe.DefaultMaskScale.startsWith("0.5")
        ? `${Math.round(TargetRes / 2)}²`
        : `${Safe.SetResolution}²`)
    : "No mask";

  const ReadSet = (K, St) => Safe[K] ?? St;
  const WriteSet = (K, Val) => HandleWriteSettings?.({ ...Safe, [K]: Val }, `Paint setting ${K} -> ${Val}`);

  return (
    <div className="pcs-stack">
      <MetricTrio
        Metrics={[
          { Label: "TEXTURE SET", Lit: true, Reading: `${Safe.SetResolution}²`, Sub: Safe.BitDepth.split(" ")[0] },
          { Label: "ACTIVE LAYER / MASK", Reading: EffectiveLayerRes.split(" ")[0], Sub: `Mask: ${EffectiveMaskRes}` },
          { Label: "VRAM FOOTPRINT", Reading: `${VramMb} MB`, Sub: `${Layers.length}L · ${CustomChannels.length} custom ch` },
        ]}
      />

      <PropertyGroup Title="Texture set resolution & precision" Symbol={HardDrive} RightNote={`${Safe.SetResolution} PX`}>
        <span className="fd-label">Texture set resolution</span>
        <div className="pcs-res-grid" role="radiogroup" aria-label="Texture set resolution">
          {ResolutionSteps.map((Res) => (
            <button
              key={Res}
              type="button"
              role="radio"
              aria-checked={Safe.SetResolution === Res}
              className={"pcs-res-chip" + (Safe.SetResolution === Res ? " on" : "")}
              onClick={() => WriteSet("SetResolution", Res)}
            >
              {Res} × {Res}
            </button>
          ))}
        </div>

        <Fields
          Compact
          List={[
            Pick("Aspect", "Aspect ratio", ["1:1", "2:1", "1:2"], Safe.Aspect),
            Drop("BitDepth", "Channel bit depth", ["RGBA8 (8-bit sRGB)", "RGBA16F (16-bit Half)", "RGBA32F (32-bit Float)"], Safe.BitDepth),
            Drop("UvTarget", "UV / UDIM target", ["UV0 · Primary", "UV1 · Decal sheet", "UDIM 1001–1004"], Safe.UvTarget),
            Drop("ColorSpace", "Working colour space", ["ACEScg Linear", "Linear sRGB", "Display sRGB"], Safe.ColorSpace),
            Flip("RebakeOnResize", "Non-destructive re-rasterize on resize", Boolean(Safe.RebakeOnResize)),
          ]}
          Read={ReadSet}
          Write={WriteSet}
        />
      </PropertyGroup>

      {/* Active Layer, Mask & Stencil Buffer Resolution */}
      <PropertyGroup
        Title={`Active target resolution${Layer ? ` · ${Layer.Name}` : ""}`}
        Symbol={LayersIcon}
        RightNote={EffectiveLayerRes}
        Hint="Override resolution individually for the selected layer, its mask, or the live brush/decal buffer."
      >
        {Layer && (
          <Fields
            Compact
            List={[
              Drop(
                "ResolutionOverride",
                `Selected ${Layer.Kind.toLowerCase()} layer resolution`,
                ["Inherit", ...ResolutionSteps],
                Layer.ResolutionOverride || "Inherit",
              ),
              Drop(
                "LayerFilter",
                "Layer texel filter",
                ["Bicubic crisp", "Bilinear smooth", "Nearest pixel"],
                Layer.LayerFilter || "Bicubic crisp",
              ),
            ]}
            Read={(K, St) => Layer[K] ?? St}
            Write={(K, Val) => PatchLayer?.({ [K]: Val }, `Set ${Layer.Name} ${K} -> ${Val}`)}
          />
        )}

        {Layer?.Mask && (
          <Fields
            Compact
            List={[
              Drop(
                "ResolutionOverride",
                `Selected layer mask resolution`,
                ["Inherit", "512", "1024", "2048", "4096"],
                Layer.Mask.ResolutionOverride || "Inherit",
              ),
            ]}
            Read={(K, St) => Layer.Mask?.[K] ?? St}
            Write={(K, Val) => PatchLayer?.({ Mask: { ...Layer.Mask, [K]: Val } }, `Set ${Layer.Name} mask resolution -> ${Val}`)}
          />
        )}

        <Fields
          Compact
          List={[
            Drop("DefaultMaskScale", "Default mask resolution", ["1× Match Set", "0.5× Half Res", "0.25× Quarter Res"], Safe.DefaultMaskScale),
            Drop("MaskPrecision", "Mask bit depth", ["L8 (8-bit Linear)", "L16 (16-bit Linear)"], Safe.MaskPrecision),
            Drop("StencilBufferRes", "Decal / stencil buffer", ["512", "1024", "2048", "4096"], Safe.StencilBufferRes),
            Drop("TileBufferPx", "Brush stroke tile size", ["128", "256", "512"], Safe.TileBufferPx),
          ]}
          Read={ReadSet}
          Write={WriteSet}
        />
      </PropertyGroup>

      <PropertyGroup Title="Seam dilation, normals & mip filtering" RightNote={Safe.NormalFormat}>
        <Fields
          Compact
          List={[
            Slide("SeamDilation", "UV seam padding", 0, 32, Safe.SeamDilation ?? 8, "px"),
            Pick("NormalFormat", "Normal green channel", ["+Y OpenGL", "-Y DirectX"], Safe.NormalFormat),
            Drop("MipFilter", "Viewport mip filtering", ["Anisotropic 16×", "Trilinear", "Bilinear", "Nearest"], Safe.MipFilter),
          ]}
          Read={ReadSet}
          Write={WriteSet}
        />
      </PropertyGroup>

      {DirectGroundTarget && ReturnToLayer && Layer && (
        <button type="button" className="li-wide-btn" onClick={ReturnToLayer}>
          Return to {Layer.Name}
        </button>
      )}
    </div>
  );
}

//============================================================================================================================================
//  2. INDIVIDUAL CHANNEL BOXES + CUSTOM USER CHANNELS FOR TEXTURE PAINT
//============================================================================================================================================

const ChannelInputSources = [
  { Key: "direct", Label: "Direct / Brush Value", Sub: "Uniform channel target or brush colour" },
  { Key: "field", Label: "Procedural 2D Field", Sub: "14 noise, Voronoi, scratch & weave generators" },
  { Key: "ramp", Label: "Multi-Stop Gradient Ramp", Sub: "Editable colour or tonal gradient stops" },
  { Key: "texture", Label: "Projected UV / Triplanar Map", Sub: "Tiled surface map projection" },
];

export function PaintChannelBoxesPanel({
  Layer,
  PatchLayer,
  CustomChannels = [],
  UpdateCustomChannels,
})
{
  const [DraftName, AssignDraftName] = useState("");
  const [DraftKind, AssignDraftKind] = useState("scalar");

  const AllChannelDefs = useMemo(() =>
  {
    const CustomDefs = (CustomChannels || []).map((C) => ({
      Key: C.Key,
      Label: C.Label,
      Short: C.Short || C.Label.slice(0, 3),
      KindType: C.KindType || "scalar",
      Min: C.KindType === "signed" ? -100 : 0,
      Max: 100,
      Unit: C.KindType === "colour" ? "" : "%",
      DefaultReading: C.DefaultReading ?? (C.KindType === "colour" ? "#38bdf8" : 50),
      Sub: `Custom · ${C.Packing || "R8 Linear"}`,
      Custom: true,
      Packing: C.Packing || "R8 Linear",
    }));
    return [...StandardPaintChannels, ...CustomDefs];
  }, [CustomChannels]);

  const DefByKey = useMemo(
    () => Object.fromEntries(AllChannelDefs.map((D) => [D.Key, D])),
    [AllChannelDefs],
  );

  const EnabledKeys = useMemo(() =>
  {
    const MapObj = Layer.Channels || { colour: true, roughness: true, metallic: false, height: true, normal: true };
    return AllChannelDefs.filter((D) => Boolean(MapObj[D.Key])).map((D) => D.Key);
  }, [Layer.Channels, AllChannelDefs]);

  const AssignEnabledKeys = (NextKeys) =>
  {
    const NextMap = {};
    const NextSpecs = { ...(Layer.ChannelSpecs || {}) };
    for (const Key of NextKeys)
    {
      NextMap[Key] = true;
      const Def = DefByKey[Key];
      if (!NextSpecs[Key] && Def)
      {
        const SeedReading = Key === "colour"
          ? (Layer.FillColour || Def.DefaultReading)
          : Key === "roughness"
            ? (Layer.Roughness ?? Def.DefaultReading)
            : Key === "metallic"
              ? (Layer.Metallic ?? Def.DefaultReading)
              : Key === "height"
                ? (Layer.Height ?? Def.DefaultReading)
                : Key === "coat"
                  ? (Layer.Coat ?? Def.DefaultReading)
                  : Def.DefaultReading;
        NextSpecs[Key] = {
          Source: "direct",
          Reading: SeedReading,
          Blend: Key === "height" ? "Linear Dodge" : "Normal",
          Weight: 100,
          Invert: false,
          Procedure: "fbm-perlin",
          Scale: 6,
          Contrast: 55,
          Seed: 21,
        };
      }
    }
    PatchLayer({ Channels: NextMap, ChannelSpecs: NextSpecs }, `Updated ${Layer.Name} active channels`);
  };

  const PatchSingleChannel = (ChKey, SpecPatch) =>
  {
    const Def = DefByKey[ChKey];
    const CurSpecs = Layer.ChannelSpecs || {};
    const Cur = CurSpecs[ChKey] || {
      Source: "direct",
      Reading: ChKey === "colour"
        ? (Layer.FillColour || "#3b82f6")
        : ChKey === "roughness"
          ? (Layer.Roughness ?? 36)
          : ChKey === "metallic"
            ? (Layer.Metallic ?? 0)
            : ChKey === "height"
              ? (Layer.Height ?? 8)
              : ChKey === "coat"
                ? (Layer.Coat ?? 25)
                : (Def?.DefaultReading ?? 50),
      Blend: ChKey === "height" ? "Linear Dodge" : "Normal",
      Weight: 100,
    };
    const NextSpec = { ...Cur, ...SpecPatch };
    const TopLevelSync = {};
    if (NextSpec.Source === "direct" && SpecPatch.Reading !== undefined)
    {
      if (ChKey === "colour") TopLevelSync.FillColour = NextSpec.Reading;
      else if (ChKey === "roughness") TopLevelSync.Roughness = NextSpec.Reading;
      else if (ChKey === "metallic") TopLevelSync.Metallic = NextSpec.Reading;
      else if (ChKey === "height") TopLevelSync.Height = NextSpec.Reading;
      else if (ChKey === "coat") TopLevelSync.Coat = NextSpec.Reading;
    }
    PatchLayer(
      {
        ...TopLevelSync,
        ChannelSpecs: { ...CurSpecs, [ChKey]: NextSpec },
      },
      `Edited ${Layer.Name} · ${Def?.Label || ChKey}`,
    );
  };

  const AddCustomChannel = (ExplicitLabel = null, ExplicitKind = null) =>
  {
    const RawLabel = (ExplicitLabel ?? DraftName).trim();
    if (!RawLabel) return;
    const KindType = ExplicitKind || DraftKind || "scalar";
    const Slug = "custom_" + RawLabel.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") + "_" + ((CustomChannels.length + 1));
    const Packing = KindType === "colour" ? "RGB8 sRGB" : KindType === "signed" ? "R16F Signed" : "R8 Linear";
    const DefaultReading = KindType === "colour" ? "#38bdf8" : KindType === "signed" ? 0 : 50;
    const FreshCustom = {
      Key: Slug,
      Label: RawLabel,
      Short: RawLabel.slice(0, 3),
      KindType,
      Packing,
      DefaultReading,
    };
    UpdateCustomChannels?.([...CustomChannels, FreshCustom]);
    AssignDraftName("");
    // Also immediately enable this custom channel on the active layer!
    const NextMap = { ...(Layer.Channels || {}), [Slug]: true };
    const NextSpecs = {
      ...(Layer.ChannelSpecs || {}),
      [Slug]: { Source: "direct", Reading: DefaultReading, Blend: "Normal", Weight: 100 },
    };
    PatchLayer({ Channels: NextMap, ChannelSpecs: NextSpecs }, `Created custom channel "${RawLabel}"`);
  };

  const RemoveCustomChannelCompletely = (ChKey) =>
  {
    UpdateCustomChannels?.(CustomChannels.filter((C) => C.Key !== ChKey));
    const NextMap = { ...(Layer.Channels || {}) };
    delete NextMap[ChKey];
    PatchLayer({ Channels: NextMap }, `Removed custom channel ${ChKey}`);
  };

  return (
    <div className="pcs-stack">
      {/* Top Routing & Custom Channel Builder */}
      <PropertyGroup
        Title="Active channels & custom AOVs"
        Symbol={SlidersHorizontal}
        RightNote={`${EnabledKeys.length} / ${AllChannelDefs.length}`}
        Hint="Each enabled channel renders in its own dedicated box below. Add standard OpenPBR targets or create custom shader channels."
      >
        <ChannelSelector
          Label="Enabled layer channels"
          Channels={AllChannelDefs.map((D) => ({ Key: D.Key, Label: D.Label, Sub: D.Sub }))}
          ActiveKeys={EnabledKeys}
          AssignActiveKeys={AssignEnabledKeys}
          AddLabel="Channel"
        />

        {/* Custom Channel Creator */}
        <div className="pcs-custom-creator">
          <div className="pcs-custom-head">
            <strong>Custom shader / mask channels</strong>
            <span>{CustomChannels.length} defined</span>
          </div>
          <div className="pcs-quick-starters" role="group" aria-label="Quick custom channels">
            <button type="button" onClick={() => AddCustomChannel("Wetness", "scalar")}>+ Wetness</button>
            <button type="button" onClick={() => AddCustomChannel("Wear Mask", "scalar")}>+ Wear Mask</button>
            <button type="button" onClick={() => AddCustomChannel("Team Tint", "colour")}>+ Team Tint</button>
            <button type="button" onClick={() => AddCustomChannel("Damage Relief", "signed")}>+ Damage Relief</button>
          </div>
          <div className="pcs-custom-form">
            <input
              type="text"
              value={DraftName}
              placeholder="Custom channel name (e.g. DirtAOV)..."
              aria-label="Custom channel name"
              onChange={(Ev) => AssignDraftName(Ev.target.value)}
              onKeyDown={(Ev) => { if (Ev.key === "Enter") { Ev.preventDefault(); AddCustomChannel(); } }}
            />
            <select
              value={DraftKind}
              aria-label="Custom channel data type"
              onChange={(Ev) => AssignDraftKind(Ev.target.value)}
            >
              <option value="scalar">Scalar (0–100%)</option>
              <option value="colour">Colour (RGB)</option>
              <option value="signed">Signed (-100..+100%)</option>
            </select>
            <button type="button" onClick={() => AddCustomChannel()}>
              <Plus size={11} />
              <span>Add</span>
            </button>
          </div>
        </div>
      </PropertyGroup>

      {/* Individual PropertyGroup Box per Enabled Channel */}
      {EnabledKeys.map((ChKey) =>
      {
        const Def = DefByKey[ChKey];
        if (!Def) return null;
        const FallbackVal = ChKey === "colour"
          ? (Layer.FillColour || Def.DefaultReading)
          : ChKey === "roughness"
            ? (Layer.Roughness ?? Def.DefaultReading)
            : ChKey === "metallic"
              ? (Layer.Metallic ?? Def.DefaultReading)
              : ChKey === "height"
                ? (Layer.Height ?? Def.DefaultReading)
                : ChKey === "coat"
                  ? (Layer.Coat ?? Def.DefaultReading)
                  : Def.DefaultReading;

        const Spec = Layer.ChannelSpecs?.[ChKey] || {
          Source: "direct",
          Reading: FallbackVal,
          Blend: ChKey === "height" ? "Linear Dodge" : "Normal",
          Weight: 100,
          Procedure: "fbm-perlin",
          Scale: 6,
          Contrast: 55,
          Seed: 21,
        };
        const Source = Spec.Source || "direct";
        const ReadingVal = Spec.Reading ?? FallbackVal;
        const RightNoteText = Def.Custom
          ? `CUSTOM · ${Def.KindType === "colour" ? String(ReadingVal).toUpperCase() : `${ReadingVal}%`}`
          : Source !== "direct"
            ? Source.toUpperCase()
            : Def.KindType === "colour"
              ? String(ReadingVal).toUpperCase()
              : `${ReadingVal}${Def.Unit || "%"}`;

        const InlineGen = Source === "field"
          ? {
            Procedure: Spec.Procedure || "fbm-perlin",
            Scale: Spec.Scale ?? 6,
            Octaves: Spec.Octaves ?? 4,
            Distortion: Spec.Distortion ?? 14,
            Contrast: Spec.Contrast ?? 55,
            Seed: Spec.Seed ?? 21,
            Stops: Spec.Stops || [{ Offset: 0, Colour: "#0f172a" }, { Offset: 100, Colour: "#3b82f6" }],
          }
          : null;

        return (
          <PropertyGroup
            key={ChKey}
            Title={Def.Label}
            RightNote={RightNoteText}
            DefaultOpen
          >
            <div className="pcs-ch-top-row">
              <FilterSelect
                Label="Channel input source"
                Current={Source}
                AssignCurrent={(NextSrc) =>
                {
                  const Extra = {};
                  if (NextSrc === "ramp" && !Array.isArray(Spec.Stops))
                  {
                    Extra.Stops = [
                      { Offset: 0, Colour: "#0f172a" },
                      { Offset: 100, Colour: Def.KindType === "colour" ? String(ReadingVal) : "#e2e8f0" },
                    ];
                  }
                  PatchSingleChannel(ChKey, { Source: NextSrc, ...Extra });
                }}
                Options={ChannelInputSources}
              />

              <div className="pcs-ch-actions">
                <button
                  type="button"
                  className="pcs-mini-btn"
                  title={`Disable ${Def.Label} on this layer`}
                  aria-label={`Disable ${Def.Label}`}
                  onClick={() => AssignEnabledKeys(EnabledKeys.filter((K) => K !== ChKey))}
                >
                  <X size={11} />
                  <span>Mute</span>
                </button>
                {Def.Custom && (
                  <button
                    type="button"
                    className="pcs-mini-btn danger"
                    title={`Delete custom channel ${Def.Label}`}
                    aria-label={`Delete custom channel ${Def.Label}`}
                    onClick={() => RemoveCustomChannelCompletely(ChKey)}
                  >
                    <Trash2 size={11} />
                  </button>
                )}
              </div>
            </div>

            {/* 1. Direct Value / Brush Target */}
            {Source === "direct" && (
              <Fields
                Compact
                List={[
                  Def.KindType === "colour"
                    ? Tint("Reading", `${Def.Label} colour`, String(ReadingVal || "#3b82f6"))
                    : Slide("Reading", Def.Label, Def.Min ?? 0, Def.Max ?? 100, Number(ReadingVal ?? 50), Def.Unit ?? "%"),
                ]}
                Read={(_, St) => ReadingVal ?? St}
                Write={(_, Val) => PatchSingleChannel(ChKey, { Reading: Val })}
              />
            )}

            {/* 2. Procedural 2D Field */}
            {Source === "field" && InlineGen && (
              <>
                <FilterSelect
                  Label="Procedural generator"
                  Prefix="Gen:"
                  Current={InlineGen.Procedure}
                  AssignCurrent={(Proc) => PatchSingleChannel(ChKey, { Procedure: Proc })}
                  Options={ProceduralGeneratorProcedures.map((P) => ({ Key: P.Key, Label: P.Label, Sub: P.Group }))}
                />
                <div className="pcs-field-preview">
                  <img
                    src={ConstructFieldRasterUrl(InlineGen, 54, Def.KindType !== "colour")}
                    alt={`${Def.Label} field preview`}
                  />
                  <Fields
                    Compact
                    List={[
                      Slide("Scale", "Scale", 1, 32, InlineGen.Scale, "×", 0.5),
                      Slide("Contrast", "Contrast", 0, 100, InlineGen.Contrast, "%"),
                      Slide("Seed", "Seed", 1, 999, InlineGen.Seed),
                    ]}
                    Read={(K, St) => Spec[K] ?? St}
                    Write={(K, Val) => PatchSingleChannel(ChKey, { [K]: Val })}
                  />
                </div>
              </>
            )}

            {/* 3. Multi-Stop Gradient Ramp */}
            {Source === "ramp" && (
              <MultiStopStrip
                Label={`${Def.Label} ramp stops`}
                Stops={(Spec.Stops || [{ Offset: 0, Colour: "#0f172a" }, { Offset: 100, Colour: "#3b82f6" }]).map((S) => S.Colour)}
                AssignStops={(HexList) =>
                {
                  const Stops = HexList.map((Colour, Idx) => ({
                    Offset: Math.round((Idx / Math.max(1, HexList.length - 1)) * 100),
                    Colour,
                  }));
                  PatchSingleChannel(ChKey, { Stops });
                }}
              />
            )}

            {/* 4. Projected UV / Triplanar Texture */}
            {Source === "texture" && (
              <Fields
                Compact
                List={[
                  Slide("UvTiling", "UV tiling", 0.25, 16, Spec.UvTiling ?? 1, "×", 0.25),
                  Flip("Triplanar", "Seamless triplanar box", Boolean(Spec.Triplanar)),
                ]}
                Read={(K, St) => Spec[K] ?? St}
                Write={(K, Val) => PatchSingleChannel(ChKey, { [K]: Val })}
              />
            )}

            {/* Per-Channel Blend Mode, Weight & Remap */}
            <Fields
              Compact
              List={[
                Drop("Blend", "Channel blend", BlendModes, Spec.Blend || (ChKey === "height" ? "Linear Dodge" : "Normal")),
                Slide("Weight", "Channel opacity", 0, 100, Spec.Weight ?? 100, "%"),
                ...(ChKey === "normal"
                  ? [Pick("NormalCombine", "Normal combine", ["RNM Reoriented", "Whiteout", "Overlay"], Spec.NormalCombine || "RNM Reoriented")]
                  : []),
                ...(Def.KindType !== "colour"
                  ? [Flip("Invert", "Invert channel values", Boolean(Spec.Invert))]
                  : []),
              ]}
              Read={(K, St) => Spec[K] ?? St}
              Write={(K, Val) => PatchSingleChannel(ChKey, { [K]: Val })}
            />
          </PropertyGroup>
        );
      })}
    </div>
  );
}

//============================================================================================================================================
//  3. MULTI-SOURCE DECAL LAYER INSPECTOR (Stamp Workspace | Pattern Workspace | Image Manipulation)
//============================================================================================================================================

function DefaultImageAdjustments()
{
  return {
    SourceKey: "race-plate",
    CustomDataUrl: "",
    CustomFileName: "",
    CropLeft: 0,
    CropRight: 0,
    CropTop: 0,
    CropBottom: 0,
    FlipH: false,
    FlipV: false,
    QuarterTurns: 0,
    Exposure: 0,
    Brightness: 0,
    Contrast: 0,
    Gamma: 1.0,
    Saturation: 0,
    HueShift: 0,
    TintColour: "#ffffff",
    Grayscale: false,
    InvertColours: false,
    AlphaMode: "Image Alpha",
    KeyColour: "#000000",
    KeyTolerance: 24,
    BlurPx: 0,
    Sharpen: 0,
    HeightFromLuma: 15,
  };
}

export function PaintDecalLayerPanel({
  Layer,
  PatchLayer,
  StampWorkspaceLayers = [],
  PatternWorkspaceLayers = [],
  OpenWorkspace,
})
{
  const FileInputRef = useRef(null);
  const SourceMode = Layer.DecalSourceMode || "stamp"; // "stamp" | "pattern" | "image"
  const ImgSpec = { ...DefaultImageAdjustments(), ...(Layer.ImageAdjust || {}) };
  const PatchImg = (Patch) =>
    PatchLayer(
      (PrevLayer) => ({ ImageAdjust: { ...DefaultImageAdjustments(), ...(PrevLayer.ImageAdjust || {}), ...Patch } }),
      `Adjusted image decal ${Layer.Name}`,
    );

  const ReadLayer = (K, St) => Layer[K] ?? St;
  const WriteLayer = (K, Val) => PatchLayer({ [K]: Val }, `Edited decal ${Layer.Name} · ${K}`);

  // Build embedded or workspace-synced Stamp/Pattern preview layers
  const EmbeddedStampLayer = useMemo(() => ({
    Key: `${Layer.Key}-emb-st`,
    Name: Layer.Name,
    Kind: Layer.StampSubKind || "Vector",
    Visible: true,
    Opacity: Layer.Opacity ?? 100,
    Shape: Layer.Motif || Layer.Shape || "hexagon",
    Motif: Layer.Motif || Layer.Shape || "hexagon",
    FillEnabled: Layer.FillEnabled !== false,
    FillColour: Layer.FillColour || "#2563eb",
    FillSource: Layer.FillSource || { Mode: "solid", Colour: Layer.FillColour || "#2563eb" },
    StrokeEnabled: Layer.StrokeEnabled !== false,
    StrokeColour: Layer.StrokeColour || "#f8fafc",
    StrokeThickness: Layer.StrokeThickness ?? 4,
    CornerRadius: Layer.CornerRadius ?? 10,
    StampText: Layer.StampText ?? "74",
    TextRuns: Array.isArray(Layer.TextRuns) && Layer.TextRuns.length
      ? Layer.TextRuns
      : [{ Id: "dr-1", Text: Layer.StampText || "74", Font: Layer.Font || "DM Sans", Size: Layer.FontSize || 42, Weight: 800, Colour: Layer.StrokeColour || "#f8fafc" }],
    ArcBend: Layer.ArcBend ?? 0,
    Scale: Layer.DecalScale ?? 88,
    Rotation: Layer.DecalAngle ?? 0,
    OffsetX: 0,
    OffsetY: 0,
    Modifiers: Array.isArray(Layer.Modifiers) ? Layer.Modifiers : [],
  }), [Layer]);

  const EmbeddedPatternLayer = useMemo(() => ({
    Key: `${Layer.Key}-emb-pat`,
    Name: Layer.Name,
    Kind: Layer.PatternSubKind || "Motif",
    Visible: true,
    Opacity: Layer.Opacity ?? 100,
    Motif: Layer.Motif || "hexagon",
    FillEnabled: Layer.FillEnabled !== false,
    FillColour: Layer.FillColour || "#3b82f6",
    StrokeEnabled: Boolean(Layer.StrokeEnabled),
    StrokeColour: Layer.StrokeColour || "#dbeafe",
    StrokeThickness: Layer.StrokeThickness ?? 2.4,
    Scale: Layer.DecalScale ?? 84,
    Rotation: Layer.DecalAngle ?? 0,
    PosX: 60,
    PosY: 60,
    LoomMatrix: Layer.LoomMatrix || LoomDraftSeeds.Twill2x2.Matrix,
    WarpColour: Layer.WarpColour || "#253042",
    WeftColour: Layer.WeftColour || "#121722",
    YarnWidth: Layer.YarnWidth ?? 84,
    StitchSpec: Layer.StitchSpec || { Enabled: false, Length: 6, Gap: 4, Colour: "#dbeafe" },
    Modifiers: Array.isArray(Layer.Modifiers) ? Layer.Modifiers : [],
  }), [Layer]);

  const ActiveImageEntry = BuiltInDecalGraphics.find((G) => G.Key === ImgSpec.SourceKey) || BuiltInDecalGraphics[0];
  const DisplayImageUrl = ImgSpec.CustomDataUrl || ActiveImageEntry.Url;

  // CSS filter + transform for live image manipulation preview
  const Bright = Math.max(0.05, 1 + (Number(ImgSpec.Brightness || 0) + Number(ImgSpec.Exposure || 0) * 0.85) / 100);
  const Contr = Math.max(0.1, 1 + Number(ImgSpec.Contrast || 0) / 100);
  const Sat = ImgSpec.Grayscale ? 0 : Math.max(0, 1 + Number(ImgSpec.Saturation || 0) / 100);
  const CssFilter = [
    `brightness(${Bright.toFixed(2)})`,
    `contrast(${Contr.toFixed(2)})`,
    `saturate(${Sat.toFixed(2)})`,
    `hue-rotate(${Number(ImgSpec.HueShift || 0)}deg)`,
    ImgSpec.InvertColours ? "invert(1)" : "",
    Number(ImgSpec.BlurPx || 0) > 0 ? `blur(${Number(ImgSpec.BlurPx).toFixed(1)}px)` : "",
  ].filter(Boolean).join(" ");

  const FlipSx = (ImgSpec.FlipH ? -1 : 1) * ((Layer.DecalScale ?? 100) / 100);
  const FlipSy = (ImgSpec.FlipV ? -1 : 1) * ((Layer.DecalScale ?? 100) / 100);
  const TotalRot = (Number(ImgSpec.QuarterTurns || 0) * 90) + Number(Layer.DecalAngle || 0);
  const ClipInset = `inset(${ImgSpec.CropTop || 0}% ${ImgSpec.CropRight || 0}% ${ImgSpec.CropBottom || 0}% ${ImgSpec.CropLeft || 0}%)`;

  const Modifiers = Array.isArray(Layer.Modifiers) ? Layer.Modifiers : [];

  return (
    <div className="pcs-stack">
      <PropertyGroup Title="Decal source & workspace link" Symbol={Sticker} RightNote={SourceMode.toUpperCase()}>
        <div className="pcs-source-tabs" role="tablist" aria-label="Decal input source">
          {[
            { Key: "stamp", Label: "Stamp Decal", Symbol: Sticker },
            { Key: "pattern", Label: "Pattern Patch", Symbol: Grid2x2 },
            { Key: "image", Label: "Image / Graphic", Symbol: ImageIcon },
          ].map((Opt) =>
          {
            const Icon = Opt.Symbol;
            return (
              <button
                key={Opt.Key}
                type="button"
                role="tab"
                aria-selected={SourceMode === Opt.Key}
                className={SourceMode === Opt.Key ? "on" : ""}
                onClick={() => PatchLayer({ DecalSourceMode: Opt.Key }, `Decal source -> ${Opt.Label}`)}
              >
                <Icon size={11} />
                <span>{Opt.Label}</span>
              </button>
            );
          })}
        </div>

        {/* ========================================= MODE A: STAMP WORKSPACE DECAL ========================================= */}
        {SourceMode === "stamp" && (
          <>
            <div className="pcs-decal-hero">
              <div className="pcs-decal-hero-bar">
                <span>{Layer.SyncLiveStamp && StampWorkspaceLayers.length ? "Linked · Live Stamp Stack" : "Embedded Stamp Decal"}</span>
                {OpenWorkspace && (
                  <button type="button" className="pcs-mini-btn" onClick={() => OpenWorkspace("Stamp")}>
                    <span>Edit in Stamp</span>
                    <ArrowUpRight size={11} />
                  </button>
                )}
              </div>
              <StampGraphicSvg
                Layers={Layer.SyncLiveStamp && StampWorkspaceLayers.length ? StampWorkspaceLayers : [EmbeddedStampLayer]}
                Backdrop="#1a2744"
                Size={132}
                Rounded
              />
            </div>

            <Fields
              Compact
              List={[
                Flip("SyncLiveStamp", "Link live Stamp workspace stack", Boolean(Layer.SyncLiveStamp)),
                ...(Layer.SyncLiveStamp
                  ? []
                  : [
                    Pick("StampSubKind", "Component kind", ["Vector", "Text"], Layer.StampSubKind || "Vector"),
                  ]),
              ]}
              Read={ReadLayer}
              Write={WriteLayer}
            />

            {!Layer.SyncLiveStamp && (Layer.StampSubKind || "Vector") === "Vector" && (
              <>
                <FilterSelect
                  Label="Stamp vector shape (18 primitives)"
                  Current={Layer.Motif || Layer.Shape || "hexagon"}
                  AssignCurrent={(Sh) => PatchLayer({ Motif: Sh, Shape: Sh })}
                  Options={MotifPrimitiveRegistry.map((P) => ({ Key: P.Key, Label: P.Label, Sub: P.Group }))}
                />
                <Fields
                  Compact
                  List={[
                    Flip("FillEnabled", "Enable plate fill", Layer.FillEnabled !== false),
                    Tint("FillColour", "Fill colour", Layer.FillColour || "#2563eb"),
                    Flip("StrokeEnabled", "Enable outline stroke", Layer.StrokeEnabled !== false),
                    Tint("StrokeColour", "Stroke colour", Layer.StrokeColour || "#f8fafc"),
                    Slide("StrokeThickness", "Stroke width", 0.5, 16, Layer.StrokeThickness ?? 4, "px", 0.5),
                    Slide("CornerRadius", "Corner radius", 0, 32, Layer.CornerRadius ?? 10, "px"),
                  ]}
                  Read={ReadLayer}
                  Write={WriteLayer}
                />
              </>
            )}

            {!Layer.SyncLiveStamp && Layer.StampSubKind === "Text" && (
              <Fields
                Compact
                List={[
                  Entry("StampText", "Decal lettering", Layer.StampText ?? "74"),
                  Drop("Font", "Typeface", ["DM Sans", "Monospace", "Serif"], Layer.Font || "DM Sans"),
                  Slide("FontSize", "Font size", 12, 96, Layer.FontSize ?? 44, "pt"),
                  Tint("StrokeColour", "Text colour", Layer.StrokeColour || "#f8fafc"),
                  Slide("ArcBend", "Curved baseline arc", -100, 100, Layer.ArcBend ?? 0, "%"),
                ]}
                Read={ReadLayer}
                Write={WriteLayer}
              />
            )}
          </>
        )}

        {/* ========================================= MODE B: PATTERN WORKSPACE PATCH ========================================= */}
        {SourceMode === "pattern" && (
          <>
            <div className="pcs-decal-hero">
              <div className="pcs-decal-hero-bar">
                <span>{Layer.SyncLivePattern && PatternWorkspaceLayers.length ? "Linked · Live Pattern Stack" : "Embedded Pattern Patch"}</span>
                {OpenWorkspace && (
                  <button type="button" className="pcs-mini-btn" onClick={() => OpenWorkspace("Pattern")}>
                    <span>Edit in Pattern</span>
                    <ArrowUpRight size={11} />
                  </button>
                )}
              </div>
              <PatternMotifSvg
                Layers={Layer.SyncLivePattern && PatternWorkspaceLayers.length ? PatternWorkspaceLayers : [EmbeddedPatternLayer]}
                Repeat={Layer.PatternRepeatPreview || 2}
                Size={132}
                Rounded
              />
            </div>

            <Fields
              Compact
              List={[
                Flip("SyncLivePattern", "Link live Pattern workspace stack", Boolean(Layer.SyncLivePattern)),
                Slide("Tiling", "Surface tile repeat", 1, 24, Layer.Tiling ?? 4, "×"),
                ...(Layer.SyncLivePattern
                  ? []
                  : [Pick("PatternSubKind", "Pattern generator", ["Motif", "Weave"], Layer.PatternSubKind || "Motif")]),
              ]}
              Read={ReadLayer}
              Write={WriteLayer}
            />

            {!Layer.SyncLivePattern && (Layer.PatternSubKind || "Motif") === "Motif" && (
              <>
                <FilterSelect
                  Label="Pattern motif primitive"
                  Current={Layer.Motif || "hexagon"}
                  AssignCurrent={(Sh) => PatchLayer({ Motif: Sh })}
                  Options={MotifPrimitiveRegistry.map((P) => ({ Key: P.Key, Label: P.Label, Sub: P.Group }))}
                />
                <Fields
                  Compact
                  List={[
                    Tint("FillColour", "Motif fill", Layer.FillColour || "#3b82f6"),
                    Flip("StrokeEnabled", "Motif stroke", Boolean(Layer.StrokeEnabled)),
                    Tint("StrokeColour", "Stroke colour", Layer.StrokeColour || "#dbeafe"),
                  ]}
                  Read={ReadLayer}
                  Write={WriteLayer}
                />
              </>
            )}

            {!Layer.SyncLivePattern && Layer.PatternSubKind === "Weave" && (
              <Fields
                Compact
                List={[
                  Tint("WarpColour", "Warp yarn colour", Layer.WarpColour || "#253042"),
                  Tint("WeftColour", "Weft yarn colour", Layer.WeftColour || "#121722"),
                  Slide("YarnWidth", "Yarn packing width", 40, 98, Layer.YarnWidth ?? 84, "%"),
                ]}
                Read={ReadLayer}
                Write={WriteLayer}
              />
            )}

            <FilterSelect
              Label="Surface finish profile"
              Current={Layer.FinishKey || "cotton"}
              AssignCurrent={(Key) =>
              {
                const Found = SurfaceFinishProfiles.find((F) => F.Key === Key);
                if (Found) PatchLayer({ FinishKey: Key, Roughness: Found.Roughness, Metallic: Found.Metallic, Height: Found.Relief });
              }}
              Options={SurfaceFinishProfiles.map((F) => ({ Key: F.Key, Label: F.Label, Sub: `Rough ${F.Roughness}% · Relief ${F.Relief}` }))}
            />
          </>
        )}

        {/* ========================================= MODE C: IMPORTED IMAGE / GRAPHIC MANIPULATION ========================================= */}
        {SourceMode === "image" && (
          <>
            <div className="pcs-decal-hero">
              <div className="pcs-decal-hero-bar">
                <span>{ImgSpec.CustomFileName ? `Uploaded · ${ImgSpec.CustomFileName}` : ActiveImageEntry.Label}</span>
                <button
                  type="button"
                  className="pcs-mini-btn"
                  onClick={() => PatchLayer({ ImageAdjust: DefaultImageAdjustments() }, `Reset image adjustments on ${Layer.Name}`)}
                >
                  <RotateCcw size={10} />
                  <span>Reset</span>
                </button>
              </div>

              <div className="pcs-img-viewport">
                <div className="pcs-img-crop-window" style={{ clipPath: ClipInset }}>
                  <img
                    src={DisplayImageUrl}
                    alt="Decal image manipulation preview"
                    style={{
                      filter: CssFilter,
                      transform: `rotate(${TotalRot}deg) scale(${FlipSx.toFixed(2)}, ${FlipSy.toFixed(2)})`,
                    }}
                  />
                </div>
              </div>

              <div className="pcs-upload-bar">
                <input
                  ref={FileInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={(Ev) =>
                  {
                    const FileObj = Ev.target.files?.[0];
                    if (!FileObj) return;
                    const Reader = new FileReader();
                    Reader.onload = () =>
                    {
                      if (typeof Reader.result === "string")
                      {
                        PatchImg({ CustomDataUrl: Reader.result, CustomFileName: FileObj.name });
                      }
                    };
                    Reader.readAsDataURL(FileObj);
                  }}
                />
                <button type="button" className="pcs-upload-btn" onClick={() => FileInputRef.current?.click()}>
                  <Upload size={11} />
                  <span>{ImgSpec.CustomDataUrl ? "Replace Uploaded Image…" : "Upload Image (PNG / JPG / SVG)…"}</span>
                </button>
              </div>
            </div>

            <FilterSelect
              Label="Built-in decal graphic"
              Current={ImgSpec.SourceKey}
              AssignCurrent={(Key) => PatchImg({ SourceKey: Key, CustomDataUrl: "", CustomFileName: "" })}
              Options={BuiltInDecalGraphics.map((G) => ({ Key: G.Key, Label: G.Label, Sub: G.Sub }))}
            />

            {/* Quick Flip & 90° Rotate Strip */}
            <div className="pcs-transform-strip" role="group" aria-label="Image orientation controls">
              <button
                type="button"
                className={ImgSpec.FlipH ? "on" : ""}
                title="Flip horizontally"
                onClick={() => PatchImg({ FlipH: !ImgSpec.FlipH })}
              >
                <FlipHorizontal2 size={11} />
                <span>Flip H</span>
              </button>
              <button
                type="button"
                className={ImgSpec.FlipV ? "on" : ""}
                title="Flip vertically"
                onClick={() => PatchImg({ FlipV: !ImgSpec.FlipV })}
              >
                <FlipVertical2 size={11} />
                <span>Flip V</span>
              </button>
              <button
                type="button"
                title="Rotate 90° counter-clockwise"
                onClick={() => PatchImg({ QuarterTurns: ((ImgSpec.QuarterTurns || 0) - 1) % 4 })}
              >
                <RotateCcw size={11} />
                <span>-90°</span>
              </button>
              <button
                type="button"
                title="Rotate 90° clockwise"
                onClick={() => PatchImg({ QuarterTurns: ((ImgSpec.QuarterTurns || 0) + 1) % 4 })}
              >
                <RotateCw size={11} />
                <span>+90°</span>
              </button>
              <button
                type="button"
                className={ImgSpec.Grayscale ? "on" : ""}
                title="Convert to grayscale"
                onClick={() => PatchImg({ Grayscale: !ImgSpec.Grayscale })}
              >
                <span>Mono</span>
              </button>
            </div>
          </>
        )}
      </PropertyGroup>

      {/* Stamp / Pattern Non-Destructive Modifiers when in Stamp or Pattern Decal mode */}
      {(SourceMode === "stamp" || SourceMode === "pattern") && !Layer.SyncLiveStamp && !Layer.SyncLivePattern && (
        <PropertyGroup Title="Decal array & symmetry modifiers" Symbol={Orbit} RightNote={`${Modifiers.length} ACTIVE`} DefaultOpen>
          {Modifiers.map((Mod, Idx) => (
            <div key={Mod.Id || Idx} className="mk-pass-box">
              <div className="mk-pass-head">
                <strong>{Mod.Label || Mod.Type}</strong>
                <div className="mk-pass-btns">
                  <button
                    type="button"
                    onClick={() => PatchLayer({ Modifiers: Modifiers.filter((_, At) => At !== Idx) })}
                  >
                    ×
                  </button>
                </div>
              </div>
              <Fields
                Compact
                List={[
                  ...(Mod.Type === "array-radial" ? [Slide("Count", "Radial copies", 2, 24, Mod.Count ?? 6), Slide("Radius", "Ring radius", 4, 52, Mod.Radius ?? 32, "px")] : []),
                  ...(Mod.Type === "array-grid" ? [Slide("Cols", "Columns", 1, 8, Mod.Cols ?? 2), Slide("Rows", "Rows", 1, 8, Mod.Rows ?? 2)] : []),
                  ...(Mod.Type === "mirror" ? [Pick("Axis", "Mirror axis", ["X", "Y", "XY"], Mod.Axis || "X")] : []),
                  ...(Mod.Type === "echo" ? [Slide("Steps", "Echo rings", 1, 8, Mod.Steps ?? 3)] : []),
                ]}
                Read={(K, St) => Mod[K] ?? St}
                Write={(K, Val) => PatchLayer({ Modifiers: Modifiers.map((M, At) => (At === Idx ? { ...M, [K]: Val } : M)) })}
              />
            </div>
          ))}
          <div className="mk-add-passes">
            {NonDestructiveModifierRegistry.slice(0, 4).map((Def) => (
              <button
                key={Def.Key}
                type="button"
                onClick={() =>
                {
                  const Fresh = { Id: `dm-${Date.now().toString(36).slice(-3)}`, Type: Def.Key, Label: Def.Label, Enabled: true, ...Def.Defaults };
                  PatchLayer({ Modifiers: [...Modifiers, Fresh] }, `Added ${Def.Label} to decal`);
                }}
              >
                <Plus size={10} />
                <span>{Def.Label}</span>
              </button>
            ))}
          </div>
        </PropertyGroup>
      )}

      {/* Image Manipulation Panels when in Image mode */}
      {SourceMode === "image" && (
        <>
          <PropertyGroup Title="Image crop & framing" RightNote="CROP %">
            <Fields
              Compact
              List={[
                Slide("CropLeft", "Crop left", 0, 45, ImgSpec.CropLeft ?? 0, "%"),
                Slide("CropRight", "Crop right", 0, 45, ImgSpec.CropRight ?? 0, "%"),
                Slide("CropTop", "Crop top", 0, 45, ImgSpec.CropTop ?? 0, "%"),
                Slide("CropBottom", "Crop bottom", 0, 45, ImgSpec.CropBottom ?? 0, "%"),
              ]}
              Read={(K, St) => ImgSpec[K] ?? St}
              Write={(K, Val) => PatchImg({ [K]: Val })}
            />
          </PropertyGroup>

          <PropertyGroup Title="Tone, colour & levels adjustment" RightNote="NON-DESTRUCTIVE">
            <Fields
              Compact
              List={[
                Slide("Exposure", "Exposure", -100, 100, ImgSpec.Exposure ?? 0, "%"),
                Slide("Brightness", "Brightness", -100, 100, ImgSpec.Brightness ?? 0, "%"),
                Slide("Contrast", "Contrast", -100, 100, ImgSpec.Contrast ?? 0, "%"),
                Slide("Gamma", "Gamma", 0.2, 3.0, ImgSpec.Gamma ?? 1.0, "", 0.05),
                Slide("Saturation", "Saturation", -100, 100, ImgSpec.Saturation ?? 0, "%"),
                Slide("HueShift", "Hue shift", -180, 180, ImgSpec.HueShift ?? 0, "°"),
                Tint("TintColour", "Multiply colour tint", ImgSpec.TintColour || "#ffffff"),
                Flip("InvertColours", "Invert image colours", Boolean(ImgSpec.InvertColours)),
              ]}
              Read={(K, St) => ImgSpec[K] ?? St}
              Write={(K, Val) => PatchImg({ [K]: Val })}
            />
          </PropertyGroup>

          <PropertyGroup Title="Alpha keying, blur & height bump" RightNote={ImgSpec.AlphaMode}>
            <Fields
              Compact
              List={[
                Drop("AlphaMode", "Transparency source", ["Image Alpha", "Luminance → Alpha", "Chroma Colour Key"], ImgSpec.AlphaMode || "Image Alpha"),
                ...(ImgSpec.AlphaMode === "Chroma Colour Key"
                  ? [
                    Tint("KeyColour", "Key background colour", ImgSpec.KeyColour || "#000000"),
                    Slide("KeyTolerance", "Key tolerance", 1, 100, ImgSpec.KeyTolerance ?? 24, "%"),
                  ]
                  : []),
                Slide("BlurPx", "Gaussian blur", 0, 20, ImgSpec.BlurPx ?? 0, "px", 0.5),
                Slide("Sharpen", "Sharpen crispness", 0, 100, ImgSpec.Sharpen ?? 0, "%"),
                Slide("HeightFromLuma", "Luminance → height emboss", -100, 100, ImgSpec.HeightFromLuma ?? 15, "%"),
              ]}
              Read={(K, St) => ImgSpec[K] ?? St}
              Write={(K, Val) => PatchImg({ [K]: Val })}
            />
          </PropertyGroup>
        </>
      )}

      {/* Shared 3D Surface Decal Projection & Emboss (applies to Stamp, Pattern, and Image Decals!) */}
      <PropertyGroup Title="3D surface decal projection & emboss" Symbol={Shapes} RightNote={Layer.Projection || "Planar"}>
        <Fields
          Compact
          List={[
            Drop("Projection", "3D projection mode", ["Tangent planar", "Camera view", "Cylindrical", "Triplanar", "UV0"], Layer.Projection || "Tangent planar"),
            Slide("PlaceU", "Surface anchor U", 0, 100, Layer.PlaceU ?? 50, "%"),
            Slide("PlaceV", "Surface anchor V", 0, 100, Layer.PlaceV ?? 50, "%"),
            Slide("DecalScale", "Decal scale", 10, 250, Layer.DecalScale ?? 92, "%"),
            Slide("DecalAngle", "Surface rotation", -180, 180, Layer.DecalAngle ?? 0, "°"),
            Slide("DepthLimit", "Normal grazing cutoff", 5, 90, Layer.DepthLimit ?? 62, "°"),
            Slide("Feather", "Boundary feather", 0, 24, Layer.Feather ?? 2, "px"),
            Slide("Emboss", "Height / emboss relief", -100, 100, Layer.Emboss ?? Layer.Height ?? 14, "%"),
          ]}
          Read={ReadLayer}
          Write={WriteLayer}
        />
      </PropertyGroup>
    </div>
  );
}
