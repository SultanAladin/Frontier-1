//============================================================================================================================================
//                                                          MATERIALINSPECTOR.JSX
//============================================================================================================================================
// 🧩 Texture Studio Material Inspector ported verbatim in layout, tabs, layer stack, procedural field generators, multi-stop ramps,
// shared designer variables, tileable pattern projection, and surface patch baker — styled in ToolDeck's monochrome + #3b82f6 blue theme.

import React, { useMemo, useState } from "react";
import {
  SlidersHorizontal, Layers, Grid2x2, ArrowDownToLine, RotateCcw, Star, Sun, Sparkles, Plus, Trash2, Check, ArrowUpRight,
} from "lucide-react";
import { Fields, Slide, Flip, Pick, Drop, Tint, Entry } from "./Fields.jsx";
import {
  PropertyGroup, MetricTrio, SectionTabs, FilterSelect, ChannelSelector, MultiStopStrip, OperationRow,
} from "./InspectorControls.jsx";
import { Thumb } from "./Outliner.jsx";
import "./MaterialInspector.css";

const MaterialPresets = [
  { Key: "candy-coat", Label: "Automotive Candy Coat", Sub: "Car paint · clearcoat", Albedo: "#1d3c78", Roughness: 18, Metallic: 68, Coat: 100, Ior: 1.52, Shading: "Car paint", Glow: 0, Sheen: 0 },
  { Key: "brushed-alu", Label: "Brushed Aluminium", Sub: "Conductor · anisotropic", Albedo: "#cfd4dc", Roughness: 24, Metallic: 100, Coat: 0, Ior: 1.44, Shading: "Standard", Glow: 0, Sheen: 0 },
  { Key: "anodized-ti", Label: "Anodized Titanium", Sub: "Conductor · satin", Albedo: "#56637a", Roughness: 32, Metallic: 95, Coat: 15, Ior: 1.6, Shading: "Standard", Glow: 0, Sheen: 0 },
  { Key: "windscreen", Label: "Tempered Windscreen", Sub: "Dielectric glass", Albedo: "#8aa3b5", Roughness: 3, Metallic: 0, Coat: 40, Ior: 1.52, Shading: "Glass", Glow: 0, Sheen: 0 },
  { Key: "alcantara", Label: "Cabin Alcantara", Sub: "Woven microfibre", Albedo: "#3b3833", Roughness: 90, Metallic: 0, Coat: 0, Ior: 1.46, Shading: "Cloth", Glow: 0, Sheen: 72 },
  { Key: "carbon-twill", Label: "Carbon 2×2 Twill", Sub: "Clearcoated weave", Albedo: "#1f242d", Roughness: 22, Metallic: 25, Coat: 92, Ior: 1.55, Shading: "Car paint", Glow: 0, Sheen: 0 },
  { Key: "tyre-rubber", Label: "Vulcanized Rubber", Sub: "Matte elastomer", Albedo: "#1a1a1c", Roughness: 88, Metallic: 0, Coat: 0, Ior: 1.51, Shading: "Standard", Glow: 0, Sheen: 0 },
  { Key: "aged-copper", Label: "Weathered Copper", Sub: "Oxidised metal", Albedo: "#b87333", Roughness: 44, Metallic: 84, Coat: 0, Ior: 1.48, Shading: "Standard", Glow: 0, Sheen: 0 },
  { Key: "concrete", Label: "Architectural Concrete", Sub: "Mineral aggregate", Albedo: "#73757a", Roughness: 82, Metallic: 0, Coat: 0, Ior: 1.49, Shading: "Standard", Glow: 0, Sheen: 0 },
  { Key: "porcelain", Label: "Ceramic Glaze", Sub: "Vitreous coat", Albedo: "#eceae4", Roughness: 9, Metallic: 0, Coat: 100, Ior: 1.54, Shading: "Standard", Glow: 0, Sheen: 0 },
  { Key: "pearl-film", Label: "Iridescent Pearl", Sub: "Thin-film interference", Albedo: "#dbeafe", Roughness: 16, Metallic: 35, Coat: 88, Ior: 1.62, Shading: "Iridescent", Glow: 0, Sheen: 0 },
  { Key: "ember-core", Label: "Headlight Filament", Sub: "Emissive glass", Albedo: "#f4f1e6", Roughness: 6, Metallic: 0, Coat: 30, Ior: 1.52, Shading: "Glass", Glow: 34, Sheen: 0 },
];

const OpenPbrChannels = [
  { Key: "colour", Label: "Colour", Sub: "Diffuse / Albedo", Kind: "colour", Default: "#1d3c78" },
  { Key: "roughness", Label: "Roughness", Sub: "Microfacet gloss", Kind: "scalar", Default: 28 },
  { Key: "metallic", Label: "Metallic", Sub: "Conductor weight", Kind: "scalar", Default: 60 },
  { Key: "normal", Label: "Normal", Sub: "Surface tangent", Kind: "scalar", Default: 100 },
  { Key: "microNormal", Label: "Micro normal", Sub: "Fine pore / grain", Kind: "scalar", Default: 35 },
  { Key: "height", Label: "Height / Relief", Sub: "Displacement depth", Kind: "scalar", Default: 50 },
  { Key: "occlusion", Label: "Ambient Occlusion", Sub: "Cavity indirect AO", Kind: "scalar", Default: 100 },
  { Key: "opacity", Label: "Opacity", Sub: "Cutout weight", Kind: "scalar", Default: 100 },
  { Key: "ior", Label: "IOR", Sub: "Fresnel index", Kind: "scalar", Default: 150 },
  { Key: "specular", Label: "Specular", Sub: "Dielectric reflection", Kind: "scalar", Default: 50 },
  { Key: "specularColour", Label: "Specular Colour", Sub: "Edge specular tint", Kind: "colour", Default: "#ffffff" },
  { Key: "coat", Label: "Clearcoat", Sub: "Lacquer topcoat", Kind: "scalar", Default: 100 },
  { Key: "coatRoughness", Label: "Coat Roughness", Sub: "Topcoat polish", Kind: "scalar", Default: 8 },
  { Key: "coatIor", Label: "Coat IOR", Sub: "Topcoat Fresnel", Kind: "scalar", Default: 150 },
  { Key: "coatNormal", Label: "Coat Normal", Sub: "Orange-peel relief", Kind: "scalar", Default: 12 },
  { Key: "sheen", Label: "Sheen", Sub: "Velvet / cloth grazing", Kind: "scalar", Default: 0 },
  { Key: "sheenRoughness", Label: "Sheen Roughness", Sub: "Grazing falloff", Kind: "scalar", Default: 45 },
  { Key: "sheenColour", Label: "Sheen Colour", Sub: "Grazing tint", Kind: "colour", Default: "#e2e8f0" },
  { Key: "anisotropy", Label: "Anisotropy", Sub: "Directional brushing", Kind: "scalar", Default: 0 },
  { Key: "anisotropyRotation", Label: "Anisotropy Angle", Sub: "Grain direction", Kind: "scalar", Default: 0 },
  { Key: "iridescence", Label: "Iridescence", Sub: "Thin-film interference", Kind: "scalar", Default: 0 },
  { Key: "iridescenceIor", Label: "Iridescence IOR", Sub: "Thin-film index", Kind: "scalar", Default: 130 },
  { Key: "iridescenceThickness", Label: "Iridescence NM", Sub: "Film thickness", Kind: "scalar", Default: 380 },
  { Key: "transmission", Label: "Transmission", Sub: "Refractive glass", Kind: "scalar", Default: 0 },
  { Key: "thickness", Label: "Thickness / SSS", Sub: "Volume depth", Kind: "scalar", Default: 25 },
  { Key: "attenuationColour", Label: "Attenuation Colour", Sub: "Interior absorption", Kind: "colour", Default: "#93c5fd" },
  { Key: "emissive", Label: "Emissive", Sub: "Self-glow colour", Kind: "colour", Default: "#60a5fa" },
  { Key: "emissiveIntensity", Label: "Emissive Strength", Sub: "HDR nits", Kind: "scalar", Default: 0 },
];

const ChannelSourceModes = [
  { Key: "constant", Label: "Scalar / Constant", Sub: "Direct channel parameter" },
  { Key: "field", Label: "Procedural Field", Sub: "Noise, Camo, Cells, Checker, Stripes" },
  { Key: "linear", Label: "Linear Gradient", Sub: "Directional UV ramp" },
  { Key: "radial", Label: "Radial Gradient", Sub: "Centre-to-edge falloff" },
  { Key: "conic", Label: "Conic Gradient", Sub: "Polar angular sweep" },
  { Key: "ramp", Label: "Multi-Stop Ramp", Sub: "Custom colour / scalar stops" },
  { Key: "texture", Label: "Image Tile", Sub: "Embedded 2D channel source" },
  { Key: "pattern", Label: "Applied Pattern", Sub: "Sample active tileable motif" },
];

const ProceduralGenerators = [
  { Key: "noise", Label: "Fractal Perlin Noise", Sub: "Multi-octave breakup" },
  { Key: "cells", Label: "Voronoi Cellular", Sub: "Mineral / grain cells" },
  { Key: "camouflage-smooth", Label: "Organic Camouflage", Sub: "Smooth 4-stop patches" },
  { Key: "camouflage-pixel", Label: "Tactical Pixel Camo", Sub: "Quantized digital blocks" },
  { Key: "checker", Label: "Precision Checker", Sub: "UV calibration tiles" },
  { Key: "rings", Label: "Concentric Rings", Sub: "Turned lathe ripples" },
  { Key: "stripes", Label: "Directional Grain", Sub: "Brushed / ribbed lines" },
  { Key: "scratches", Label: "Micro Scratches", Sub: "Anisotropic surface cuts" },
];

const PatternEntries = [
  { Key: "none", Label: "None (Unpatterned)", Sub: "Pure OpenPBR surface" },
  { Key: "carbon-twill", Label: "Carbon 2×2 Twill", Sub: "Structural weave" },
  { Key: "hex-perf", Label: "Perforated Hex", Sub: "Acoustic leather" },
  { Key: "chevron", Label: "Stepped Chevron", Sub: "Geometric trim" },
  { Key: "rosette", Label: "Shweshwe Rosette", Sub: "Indigo resist print" },
  { Key: "herringbone", Label: "Herringbone Stitch", Sub: "Tailored upholstery" },
  { Key: "diamond-quilt", Label: "Diamond Quilt", Sub: "Padded bolster stitch" },
];

const PatchBakeOutputs = [
  { Key: "albedo", Label: "Base Colour", Sub: "sRGB 8-bit", Tone: "albedo" },
  { Key: "roughness", Label: "Roughness", Sub: "Linear grayscale", Tone: "roughness" },
  { Key: "metallic", Label: "Metallic", Sub: "Conductor mask", Tone: "metallic" },
  { Key: "normal", Label: "Tangent Normal", Sub: "OpenGL +Y RGB", Tone: "normal" },
  { Key: "height", Label: "Height / Relief", Sub: "Linear 16-bit range", Tone: "height" },
  { Key: "occlusion", Label: "Ambient Occlusion", Sub: "Micro-cavity AO", Tone: "ao" },
  { Key: "coat", Label: "Clearcoat Mask", Sub: "Topcoat weight", Tone: "coat" },
  { Key: "emissive", Label: "Emissive", Sub: "HDR luminance", Tone: "emissive" },
];

function InitialMaterialLayers(Shading)
{
  const Stack = [];
  if (Shading === "Car paint" || Shading === "Iridescent")
  {
    Stack.push({
      Key: "layer-coat",
      Name: "Dielectric clearcoat",
      Model: "coat",
      Enabled: true,
      Opacity: 100,
      Channels: ["coat", "coatRoughness", "coatIor", "coatNormal"],
    });
    Stack.push({
      Key: "layer-flakes",
      Name: "Metallic flake field",
      Model: "flakes",
      Enabled: true,
      Opacity: 85,
      Channels: ["colour", "roughness", "metallic", "anisotropy"],
    });
  }
  Stack.push({
    Key: "layer-surface",
    Name: "Surface scattering body",
    Model: "surface",
    Enabled: true,
    Opacity: 100,
    Channels: Shading === "Glass"
      ? ["colour", "roughness", "ior", "transmission", "thickness", "attenuationColour"]
      : Shading === "Cloth"
        ? ["colour", "roughness", "sheen", "sheenRoughness", "sheenColour", "normal"]
        : ["colour", "roughness", "metallic", "ior", "normal", "occlusion"],
  });
  return Stack;
}

export function MaterialInspector({ Chosen, Read, Write, Reset, OpenWorkspace })
{
  const [ActiveTab, AssignActiveTab] = useState("Properties");
  const [Starred, AssignStarred] = useState(false);
  const [Specimen, AssignSpecimen] = useState("Shader Ball");
  const [StatusText, AssignStatusText] = useState("");

  // Physical PBR Layer Stack per material slot
  const Shading = Read("shading", Chosen.Start?.shading || "Standard");
  const [LayerStacksBySlot, AssignLayerStacksBySlot] = useState({});
  const SlotLayers = LayerStacksBySlot[Chosen.Id] || InitialMaterialLayers(Shading);
  const [PickedLayerKey, AssignPickedLayerKey] = useState(null);
  const [InspectedChannel, AssignInspectedChannel] = useState("colour");
  const [ChannelSources, AssignChannelSources] = useState({});
  const [SharedVariables, AssignSharedVariables] = useState([
    { Key: "var-polish", Name: "Master surface polish", Channel: "roughness", Exposed: true, Min: 0, Max: 100, Reading: 24 },
  ]);

  // Flake & Pattern & Patch-bake settings
  const [FlakeStops, AssignFlakeStops] = useState(["#60a5fa", "#93c5fd", "#e2e8f0"]);
  const [PatternChannels, AssignPatternChannels] = useState(["colour", "roughness", "height", "normal"]);
  const [SelectedPatchOutputs, AssignSelectedPatchOutputs] = useState(["albedo", "roughness", "metallic", "normal", "height"]);
  const [PatchDoneCount, AssignPatchDoneCount] = useState(0);

  const ActiveLayer = SlotLayers.find((Entry) => Entry.Key === PickedLayerKey) || SlotLayers[SlotLayers.length - 1] || SlotLayers[0];
  const SafeChannel = ActiveLayer?.Channels.includes(InspectedChannel) ? InspectedChannel : (ActiveLayer?.Channels[0] || "colour");
  const SourceKey = `${Chosen.Id}:${ActiveLayer?.Key}:${SafeChannel}`;
  const ActiveSource = ChannelSources[SourceKey] || {
    Mode: "constant",
    Procedure: "noise",
    Scale: 8,
    Seed: 12,
    Angle: 0,
    Contrast: 75,
    Direct: false,
    Stops: ["#14161b", "#60a5fa"],
  };

  const PatchSource = (Patch) =>
    AssignChannelSources((Prev) => ({ ...Prev, [SourceKey]: { ...ActiveSource, ...Patch } }));

  const UpdateSlotLayers = (NextList) =>
    AssignLayerStacksBySlot((Prev) => ({ ...Prev, [Chosen.Id]: NextList }));

  const PatchActiveLayer = (Patch) =>
  {
    if (!ActiveLayer) return;
    UpdateSlotLayers(SlotLayers.map((Entry) => (Entry.Key === ActiveLayer.Key ? { ...Entry, ...Patch } : Entry)));
  };

  const Albedo = Read("albedo", Chosen.Start?.albedo || "#1d3c78");
  const Roughness = Read("roughness", Chosen.Start?.roughness ?? 28);
  const Metallic = Read("metallic", Chosen.Start?.metallic ?? 0);
  const Coat = Read("coat", Chosen.Start?.coat ?? 0);
  const Ior = Read("ior", Chosen.Start?.ior ?? 1.5);
  const Glow = Read("glow", Chosen.Start?.glow ?? 0);
  const PatternId = Read("patternId", "none");

  const HeroLook = useMemo(
    () => ({
      Sphere: {
        Albedo,
        Roughness: Roughness / 100,
        Metallic: Metallic / 100,
        Coat: Coat / 100,
        Glow,
      },
    }),
    [Albedo, Roughness, Metallic, Coat, Glow],
  );

  const ApplyPreset = (PresetKey) =>
  {
    const Found = MaterialPresets.find((Entry) => Entry.Key === PresetKey);
    if (!Found) return;
    Write("presetKey", Found.Key);
    Write("albedo", Found.Albedo);
    Write("roughness", Found.Roughness);
    Write("metallic", Found.Metallic);
    Write("coat", Found.Coat);
    Write("ior", Found.Ior);
    Write("shading", Found.Shading);
    Write("glow", Found.Glow);
    Write("sheen", Found.Sheen);
    AssignStatusText(`Applied "${Found.Label}"`);
  };

  const ExposeChannelVariable = () =>
  {
    const ChDef = OpenPbrChannels.find((Entry) => Entry.Key === SafeChannel) || OpenPbrChannels[0];
    const VarKey = `${Chosen.Id}-${SafeChannel}`;
    const Exists = SharedVariables.find((Entry) => Entry.Key === VarKey);
    if (Exists)
    {
      AssignSharedVariables(
        SharedVariables.map((Entry) => (Entry.Key === VarKey ? { ...Entry, Exposed: !Entry.Exposed } : Entry)),
      );
      return;
    }
    AssignSharedVariables([
      ...SharedVariables,
      {
        Key: VarKey,
        Name: `${ActiveLayer?.Name || "Layer"} · ${ChDef.Label}`,
        Channel: SafeChannel,
        Exposed: true,
        Min: 0,
        Max: 100,
        Reading: ChDef.Default,
      },
    ]);
    AssignStatusText(`Exposed "${ChDef.Label}" to Properties`);
  };

  const ExposedVariables = SharedVariables.filter((Entry) => Entry.Exposed);

  return (
    <div className="mi">
      {/* Top breadcrumb + reset + preset star */}
      <div className="in-breadcrumb">
        <span>Material Inspector · OpenPBR</span>
        <div className="mi-head-btns">
          <button
            type="button"
            className={Starred ? "lit" : ""}
            title="Favourite material preset"
            onClick={() => AssignStarred(!Starred)}
          >
            <Star size={11} fill={Starred ? "currentColor" : "none"} />
            {Starred ? "Saved" : "Save"}
          </button>
          <button type="button" onClick={Reset} title="Reset material slot">
            <RotateCcw size={11} />
            Reset
          </button>
        </div>
      </div>

      {/* Material Identity Heading */}
      <header className="mi-identity">
        <div className="mi-identity-copy">
          <strong>{Chosen.Name} · {ActiveLayer?.Name || "Surface"}</strong>
          <span>{(ActiveLayer?.Model || "surface").toUpperCase()} LAYER · {Shading.toUpperCase()} · IOR {Number(Ior).toFixed(2)}</span>
        </div>
      </header>

      {/* Live Shader Ball Specimen Preview */}
      <div className="mi-specimen">
        <Thumb Look={HeroLook} Read={Read} Start={Chosen.Start} Size={114} />
        <div className="mi-specimen-bar">
          <span>{Specimen}</span>
          <div className="mi-specimen-picks">
            {["Shader Ball", "Sphere", "Cloth", "Box"].map((Shape) => (
              <button
                key={Shape}
                type="button"
                className={Specimen === Shape ? "on" : ""}
                onClick={() => AssignSpecimen(Shape)}
              >
                {Shape}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Texture Studio KPI Trio */}
      <MetricTrio
        Metrics={[
          { Label: "Roughness", Lit: true, Reading: `${Roughness}%`, Sub: "Microfacet" },
          { Label: "Metallic", Reading: `${Metallic}%`, Sub: "Conductor" },
          {
            Label: PatternId !== "none" ? "Pattern Tile" : "Layer Stack",
            Reading: PatternId !== "none" ? `${Read("tiling", 3)}×` : `${SlotLayers.filter((L) => L.Enabled).length}/${SlotLayers.length}`,
            Sub: PatternId !== "none" ? Read("patternProj", "UV") : `${ActiveLayer?.Channels.length || 0} ch`,
          },
        ]}
      />

      {StatusText && <div className="mi-toast" role="status">{StatusText}</div>}

      {/* Full Texture Studio Material Tabs */}
      <SectionTabs
        AriaLabel="Material inspector views"
        Current={ActiveTab}
        AssignCurrent={AssignActiveTab}
        Tabs={[
          { Key: "Properties", Label: "Properties", Symbol: SlidersHorizontal },
          { Key: "Layers", Label: "Layer Stack", Symbol: Layers, Count: SlotLayers.length },
          { Key: "Pattern", Label: "Pattern", Symbol: Grid2x2 },
          { Key: "Bake", Label: "Patch Bake", Symbol: ArrowDownToLine },
        ]}
      />

      {/* ======================================================== TAB 1: DESIGNER PROPERTIES */}
      {ActiveTab === "Properties" && (
        <>
          <PropertyGroup Title="Material Profile" RightNote={Shading} Hint="Range-balanced designer controls projected onto OpenPBR channels.">
            <FilterSelect
              Label="Frontier Material Preset"
              Prefix="Preset:"
              Placeholder="Filter OpenPBR presets..."
              Options={MaterialPresets}
              Current={Read("presetKey", "candy-coat")}
              AssignCurrent={ApplyPreset}
            />
            <Fields
              List={[
                Drop("shading", "Shading model", ["Standard", "Car paint", "Glass", "Cloth", "Iridescent", "Subsurface"], Shading),
              ]}
              Read={Read}
              Write={Write}
            />
          </PropertyGroup>

          <PropertyGroup Title="Surface Albedo · Microfacet" RightNote="BASE">
            <Fields
              List={[
                Tint("albedo", "Base albedo", "#1d3c78", ["#1d3c78", "#ef4444", "#f59e0b", "#10b981", "#cfd4dc", "#1a1a1c"]),
                Slide("roughness", "Roughness", 0, 100, 28, "%"),
                Slide("metallic", "Metallic", 0, 100, 0, "%"),
                Slide("ior", "Specular / IOR", 1, 2.8, 1.5, "", 0.02),
                Slide("aniso", "Anisotropy", 0, 100, 0, "%"),
                Slide("anisoAngle", "Anisotropy angle", -180, 180, 0, "°"),
                Slide("normal", "Normal strength", 0, 200, 100, "%"),
              ]}
              Read={Read}
              Write={Write}
            />
          </PropertyGroup>

          <PropertyGroup Title="Clearcoat Optical Properties" Symbol={Sparkles} RightNote={`${Coat}%`} DefaultOpen={Coat > 0 || Shading === "Car paint"}>
            <Fields
              List={[
                Slide("coat", "Clearcoat weight", 0, 100, 0, "%"),
                Slide("coatRough", "Coat roughness", 0, 100, 8, "%"),
                Slide("coatIor", "Coat IOR", 1, 2.5, 1.5, "", 0.02),
                Slide("orangePeel", "Orange-peel relief", 0, 100, 6, "%"),
              ]}
              Read={Read}
              Write={Write}
            />
          </PropertyGroup>

          <PropertyGroup Title="Metallic Flake Dispersion" DefaultOpen={Shading === "Car paint"}>
            <Fields
              List={[
                Pick("flakeMode", "Flake distribution", ["Swatches", "Colour ramp", "Single"], "Colour ramp"),
                Slide("flakeDensity", "Flake density", 0, 100, Shading === "Car paint" ? 45 : 0, "%"),
                Slide("flakeScale", "Flake frequency", 4, 120, 36, "×"),
                Slide("flakeTilt", "Flake orientation tilt", 0, 100, 22, "%"),
              ]}
              Read={Read}
              Write={Write}
            />
            <MultiStopStrip Label="Flake tint stops" Stops={FlakeStops} AssignStops={AssignFlakeStops} />
          </PropertyGroup>

          <PropertyGroup
            Title={Shading === "Cloth" ? "Weave · Grazing Sheen" : Shading === "Glass" || Shading === "Subsurface" ? "Transmission · Volume" : "Scratches · Thin-Film · Emission"}
            DefaultOpen={Shading === "Cloth" || Shading === "Glass" || Shading === "Iridescent"}
          >
            {Shading === "Cloth" && (
              <Fields
                List={[
                  Drop("weaveKind", "Weave construction", ["Plain weave", "2×2 Twill", "5-Harness Satin", "Herringbone", "Basketweave", "Ripstop"], "2×2 Twill"),
                  Tint("warpTint", "Warp yarn colour", Albedo),
                  Tint("weftTint", "Weft yarn colour", "#27272a"),
                  Slide("sheen", "Cloth sheen / fuzz", 0, 100, 65, "%"),
                  Slide("yarnTwist", "Yarn twist relief", 0, 100, 40, "%"),
                ]}
                Read={Read}
                Write={Write}
              />
            )}
            {(Shading === "Glass" || Shading === "Subsurface") && (
              <Fields
                List={[
                  Slide("transmission", "Transmission", 0, 100, Shading === "Glass" ? 94 : 42, "%"),
                  Slide("volumeDepth", "Volume thickness", 0.5, 100, 12, "mm", 0.5),
                  Tint("attenuationTint", "Attenuation colour", "#93c5fd"),
                ]}
                Read={Read}
                Write={Write}
              />
            )}
            <Fields
              List={[
                Flip("scratchesOn", "Enable micro-scratches", false, null, "Independent directional surface cuts"),
                ...(Read("scratchesOn", false)
                  ? [
                    Slide("scratchDensity", "Scratch density", 0, 100, 38, "%"),
                    Slide("scratchDepth", "Scratch depth", 0, 100, 25, "%"),
                    Slide("scratchAngle", "Scratch direction", -180, 180, 15, "°"),
                  ]
                  : []),
                Slide("iridescence", "Thin-film iridescence", 0, 100, Shading === "Iridescent" ? 80 : 0, "%"),
                ...(Read("iridescence", Shading === "Iridescent" ? 80 : 0) > 0
                  ? [Slide("filmNm", "Film thickness", 120, 800, 380, "nm", 5)]
                  : []),
                Slide("glow", "Emission luminance", 0, 50, 0, "nits"),
              ]}
              Read={Read}
              Write={Write}
            />
          </PropertyGroup>

          <PropertyGroup Title="Exposed Variables" RightNote={`${ExposedVariables.length}`} DefaultOpen={ExposedVariables.length > 0}>
            {!ExposedVariables.length ? (
              <p className="ic-hint">Open the Layer Stack tab and press ◇ Expose on any channel to surface a range-clamped designer slider here.</p>
            ) : (
              ExposedVariables.map((VarEntry) => (
                <Fields
                  key={VarEntry.Key}
                  List={[Slide(VarEntry.Key, VarEntry.Name, VarEntry.Min, VarEntry.Max, VarEntry.Reading, "%")]}
                  Read={Read}
                  Write={Write}
                />
              ))
            )}
          </PropertyGroup>

          <PropertyGroup Title="Turntable Lighting · Export" Symbol={Sun} DefaultOpen={false}>
            <Fields
              List={[
                Flip("turntable", "Auto-rotate specimen", false),
                Slide("lightAzimuth", "Key light azimuth", -180, 180, -37, "°"),
                Slide("exposureEv", "Stage exposure", 0.4, 2.2, 1.22, "EV", 0.02),
                Flip("twoSided", "Two-sided shading", false),
                Flip("shadows", "Cast shadows", true),
              ]}
              Read={Read}
              Write={Write}
            />
            <OperationRow
              Buttons={[
                { Label: ".material TOML", Tone: "accent", Symbol: ArrowDownToLine, Run: () => AssignStatusText(`Exported ${Chosen.Id}.material TOML`) },
                { Label: "Export JSON", Symbol: ArrowDownToLine, Run: () => AssignStatusText(`Exported ${Chosen.Id}.json`) },
              ]}
            />
            {OpenWorkspace && (
              <OperationRow
                Buttons={[
                  { Label: "Send Material to Texture Paint", Symbol: ArrowUpRight, Run: () => OpenWorkspace("Paint") },
                ]}
              />
            )}
          </PropertyGroup>
        </>
      )}

      {/* ======================================================== TAB 2: PHYSICAL OPENPBR LAYER STACK */}
      {ActiveTab === "Layers" && (
        <>
          <PropertyGroup Title="OpenPBR Layer Stack" RightNote="OUTSIDE → INSIDE" Hint="Select a physical layer or channel pill below to inspect its constant, gradient, or procedural generator.">
            <div className="mi-stack">
              {SlotLayers.map((Entry, Index) =>
              {
                const ChosenLayer = ActiveLayer?.Key === Entry.Key;
                return (
                  <div key={Entry.Key} className={"mi-stack-entry" + (ChosenLayer ? " on" : "")}>
                    <div className="mi-stack-row" onClick={() => AssignPickedLayerKey(Entry.Key)}>
                      <span className="mi-ordinal">{String(Index + 1).padStart(2, "0")}</span>
                      <div className="mi-stack-copy">
                        <strong>{Entry.Name}</strong>
                        <small>{Entry.Model.toUpperCase()} · {Entry.Opacity}%</small>
                      </div>
                      <button
                        type="button"
                        className={"mi-enable-btn" + (Entry.Enabled ? " on" : "")}
                        aria-label={`Toggle ${Entry.Name}`}
                        onClick={(Event) =>
                        {
                          Event.stopPropagation();
                          UpdateSlotLayers(SlotLayers.map((L) => (L.Key === Entry.Key ? { ...L, Enabled: !L.Enabled } : L)));
                        }}
                      >
                        <Check size={11} />
                      </button>
                      {Entry.Model === "detail" && (
                        <button
                          type="button"
                          className="mi-del-btn"
                          aria-label={`Remove ${Entry.Name}`}
                          onClick={(Event) =>
                          {
                            Event.stopPropagation();
                            UpdateSlotLayers(SlotLayers.filter((L) => L.Key !== Entry.Key));
                          }}
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>
                    <div className="mi-ch-tags">
                      {Entry.Channels.map((ChKey) =>
                      {
                        const Def = OpenPbrChannels.find((C) => C.Key === ChKey);
                        const Picked = ChosenLayer && SafeChannel === ChKey;
                        return (
                          <button
                            key={ChKey}
                            type="button"
                            className={Picked ? "on" : ""}
                            onClick={() =>
                            {
                              AssignPickedLayerKey(Entry.Key);
                              AssignInspectedChannel(ChKey);
                            }}
                          >
                            {Def?.Label || ChKey}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <OperationRow
              Buttons={[
                {
                  Label: "+ Add PBR detail layer",
                  Symbol: Plus,
                  Run: () =>
                  {
                    const FreshKey = `detail-${Date.now().toString(36).slice(-4)}`;
                    const NextLayer = {
                      Key: FreshKey,
                      Name: `PBR detail ${SlotLayers.length + 1}`,
                      Model: "detail",
                      Enabled: true,
                      Opacity: 75,
                      Channels: ["colour", "roughness", "height"],
                    };
                    UpdateSlotLayers([NextLayer, ...SlotLayers]);
                    AssignPickedLayerKey(FreshKey);
                  },
                },
              ]}
            />
          </PropertyGroup>

          {ActiveLayer && (
            <PropertyGroup Title={`Layer: ${ActiveLayer.Name}`} RightNote={ActiveLayer.Model.toUpperCase()}>
              <Fields
                List={[
                  Entry("Name", "Layer name", ActiveLayer.Name),
                  Flip("Enabled", "Layer enabled", ActiveLayer.Enabled),
                  Slide("Opacity", "Layer coverage", 0, 100, ActiveLayer.Opacity, "%"),
                ]}
                Read={(Key, Start) => (ActiveLayer[Key] !== undefined ? ActiveLayer[Key] : Start)}
                Write={(Key, Next) => PatchActiveLayer({ [Key]: Next })}
              />

              <ChannelSelector
                Label="Layer OpenPBR Channels"
                Channels={OpenPbrChannels}
                ActiveKeys={ActiveLayer.Channels}
                AssignActiveKeys={(NextKeys) => PatchActiveLayer({ Channels: NextKeys.length ? NextKeys : ["colour"] })}
              />

              <FilterSelect
                Label="Inspect Channel Field"
                Prefix="Ch:"
                Options={ActiveLayer.Channels.map((ChKey) =>
                {
                  const Found = OpenPbrChannels.find((C) => C.Key === ChKey);
                  return { Key: ChKey, Label: Found?.Label || ChKey, Sub: Found?.Sub || "" };
                })}
                Current={SafeChannel}
                AssignCurrent={(NextCh) => AssignInspectedChannel(NextCh)}
              />

              <FilterSelect
                Label="Input Source"
                Prefix="Src:"
                Options={ChannelSourceModes}
                Current={ActiveSource.Mode}
                AssignCurrent={(NextMode) => PatchSource({ Mode: NextMode })}
              />

              {ActiveSource.Mode === "constant" && (() =>
              {
                const Spec = OpenPbrChannels.find((C) => C.Key === SafeChannel) || OpenPbrChannels[0];
                return Spec.Kind === "colour" ? (
                  <Fields
                    List={[Tint(`ch:${ActiveLayer.Key}:${SafeChannel}`, `${Spec.Label} tint`, Spec.Default)]}
                    Read={Read}
                    Write={Write}
                  />
                ) : (
                  <Fields
                    List={[Slide(`ch:${ActiveLayer.Key}:${SafeChannel}`, `${Spec.Label} amount`, 0, Spec.Key === "iridescenceThickness" ? 800 : 100, Spec.Default, Spec.Key === "iridescenceThickness" ? "nm" : "%")]}
                    Read={Read}
                    Write={Write}
                  />
                );
              })()}

              {ActiveSource.Mode === "field" && (
                <>
                  <FilterSelect
                    Label="Field Generator"
                    Prefix="Gen:"
                    Options={ProceduralGenerators}
                    Current={ActiveSource.Procedure}
                    AssignCurrent={(Proc) => PatchSource({ Procedure: Proc })}
                  />
                  <Fields
                    List={[
                      Slide("Scale", "Field scale", 1, 64, ActiveSource.Scale, "×", 0.5),
                      Slide("Seed", "Random seed", 0, 200, ActiveSource.Seed, ""),
                      Slide("Angle", "Rotation angle", -180, 180, ActiveSource.Angle, "°"),
                      Slide("Contrast", "Field contrast", 0, 100, ActiveSource.Contrast, "%"),
                      Flip("Direct", "Direct output override", ActiveSource.Direct),
                    ]}
                    Read={(Key, Start) => (ActiveSource[Key] !== undefined ? ActiveSource[Key] : Start)}
                    Write={(Key, Next) => PatchSource({ [Key]: Next })}
                  />
                  <MultiStopStrip
                    Label={ActiveSource.Procedure.startsWith("camouflage") ? "Camouflage stops" : "Field gradient stops"}
                    Stops={ActiveSource.Stops}
                    AssignStops={(Stops) => PatchSource({ Stops })}
                  />
                </>
              )}

              {["linear", "radial", "conic", "ramp"].includes(ActiveSource.Mode) && (
                <>
                  <MultiStopStrip
                    Label="Gradient ramp stops"
                    Stops={ActiveSource.Stops}
                    AssignStops={(Stops) => PatchSource({ Stops })}
                  />
                  <Fields
                    List={[Slide("Angle", "Gradient angle", -180, 180, ActiveSource.Angle, "°")]}
                    Read={(Key, Start) => (ActiveSource[Key] !== undefined ? ActiveSource[Key] : Start)}
                    Write={(Key, Next) => PatchSource({ [Key]: Next })}
                  />
                </>
              )}

              <OperationRow
                Buttons={[
                  { Label: "◇ Expose channel to Properties", Run: ExposeChannelVariable },
                ]}
              />
            </PropertyGroup>
          )}

          <PropertyGroup Title="Shared Material Variables" RightNote={`${SharedVariables.length}`} DefaultOpen={false}>
            {SharedVariables.map((VarEntry) => (
              <div key={VarEntry.Key} className="mi-var-row">
                <div>
                  <strong>{VarEntry.Name}</strong>
                  <small>Channel · {VarEntry.Channel}</small>
                </div>
                <button
                  type="button"
                  className={VarEntry.Exposed ? "on" : ""}
                  onClick={() =>
                    AssignSharedVariables(
                      SharedVariables.map((V) => (V.Key === VarEntry.Key ? { ...V, Exposed: !V.Exposed } : V)),
                    )
                  }
                >
                  {VarEntry.Exposed ? "Exposed" : "Hidden"}
                </button>
              </div>
            ))}
          </PropertyGroup>
        </>
      )}

      {/* ======================================================== TAB 3: TILEABLE PATTERN */}
      {ActiveTab === "Pattern" && (
        <PropertyGroup Title="Tileable Pattern Texture" RightNote={PatternId === "none" ? "NONE" : PatternId.toUpperCase()}>
          <FilterSelect
            Label="Apply Pattern"
            Prefix="Pattern:"
            Placeholder="Filter seamless patterns..."
            Options={PatternEntries}
            Current={PatternId}
            AssignCurrent={(NextKey) => Write("patternId", NextKey)}
          />
          <Fields
            List={[
              Slide("tiling", "Tile repeats", 0.5, 16, 3, "×", 0.25),
              Slide("patternAngle", "Pattern rotation", -180, 180, 0, "°"),
              Pick("patternProj", "Projection", ["UV", "Triplanar", "Cylinder"], "UV"),
              Pick("patternAxes", "Tile axes", ["Both XY", "X Only", "Y Only", "Single"], "Both XY"),
              Slide("stitchRelief", "Stitch / bead relief", 0, 100, 28, "%"),
              Flip("triplanar", "Seamless triplanar blend", false),
            ]}
            Read={Read}
            Write={Write}
          />
          <ChannelSelector
            Label="Pattern OpenPBR Targets"
            Channels={OpenPbrChannels.slice(0, 12)}
            ActiveKeys={PatternChannels}
            AssignActiveKeys={AssignPatternChannels}
          />
          <OperationRow
            Buttons={[
              ...(OpenWorkspace ? [{ Label: "Open Pattern Workspace", Tone: "accent", Symbol: ArrowUpRight, Run: () => OpenWorkspace("Pattern") }] : []),
              { Label: "Clear Pattern", Run: () => Write("patternId", "none") },
            ]}
          />
        </PropertyGroup>
      )}

      {/* ======================================================== TAB 4: SURFACE PATCH BAKE */}
      {ActiveTab === "Bake" && (
        <PropertyGroup Title="Bake Surface Patch" RightNote="MATH → PNG" Hint="Sample unlit procedural OpenPBR channels across a flat XY patch.">
          <Fields
            List={[
              Pick("patchRes", "Patch resolution", ["256", "512", "1024", "2048"], "1024"),
              Slide("patchWidth", "Patch width", 10, 1000, 100, "mm", 5),
            ]}
            Read={Read}
            Write={Write}
          />

          <div className="mi-patch-presets">
            <button type="button" onClick={() => AssignSelectedPatchOutputs(PatchBakeOutputs.map((O) => O.Key))}>All outputs</button>
            <button type="button" onClick={() => AssignSelectedPatchOutputs(["roughness", "metallic", "height", "occlusion"])}>Scalar masks</button>
            <button type="button" onClick={() => AssignSelectedPatchOutputs([])}>Clear</button>
          </div>

          <div className="mi-patch-grid" role="group" aria-label="Surface patch outputs">
            {PatchBakeOutputs.map((Out) =>
            {
              const Picked = SelectedPatchOutputs.includes(Out.Key);
              return (
                <button
                  key={Out.Key}
                  type="button"
                  aria-pressed={Picked}
                  className={"mi-patch-tile" + (Picked ? " on" : "")}
                  onClick={() =>
                    AssignSelectedPatchOutputs(
                      Picked ? SelectedPatchOutputs.filter((K) => K !== Out.Key) : [...SelectedPatchOutputs, Out.Key],
                    )
                  }
                >
                  <span className={`mi-patch-swatch tone-${Out.Tone}`} style={{ "--slot-albedo": Albedo }}>
                    <i className="mi-patch-check"><Check size={10} /></i>
                  </span>
                  <strong>{Out.Label}</strong>
                  <small>{Out.Sub}</small>
                </button>
              );
            })}
          </div>

          {PatchDoneCount > 0 && (
            <div className="mi-toast" role="status">
              Baked {PatchDoneCount} procedural PNG outputs at {Read("patchRes", "1024")}² ({Read("patchWidth", 100)} mm).
            </div>
          )}

          <OperationRow
            Buttons={[
              {
                Label: `Bake ${SelectedPatchOutputs.length} Surface Outputs`,
                Tone: "accent",
                Symbol: ArrowDownToLine,
                Disabled: !SelectedPatchOutputs.length,
                Run: () => AssignPatchDoneCount(SelectedPatchOutputs.length),
              },
            ]}
          />
        </PropertyGroup>
      )}
    </div>
  );
}
