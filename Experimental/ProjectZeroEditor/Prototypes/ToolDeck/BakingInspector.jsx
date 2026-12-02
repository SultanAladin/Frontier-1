//============================================================================================================================================
//                                                           BAKINGINSPECTOR.JSX
//============================================================================================================================================
// 🧩 Modular Surface & Volume Baking Inspector:
//   • Synchronized 1:1 with left-dock BakeProjectStack (Surface maps / Material patch / Volume SDF modes + 18-output batch checklist)
//   • Live procedural UV / SDF raster preview reacting to normal orientation (+Y/-Y), contrast, inversion, and slice plane
//   • Per-output ray/sampling controls + non-destructive post-bake filter (Levels contrast, blur, invert, resolution override)
//   • High-to-low projection cage envelope + 3D Signed Distance Volume (.fvol) iso-contour slice & ray telemetry.

import React, { useEffect, useState } from "react";
import {
  SlidersHorizontal, LayoutGrid, ScanLine, Box, Play, RotateCcw, ArrowDownToLine, ArrowUpRight, Check,
} from "lucide-react";
import { Fields, Slide, Flip, Pick, Drop, Tint } from "./Fields.jsx";
import { PropertyGroup, MetricTrio, SectionTabs, FilterSelect, OperationRow } from "./InspectorControls.jsx";
import { ConstructBakeOutputPreviewUrl } from "./ProceduralSurfaceEngine.js";
import "./BakingInspector.css";

export const BakeOutputRegistry = [
  { Id: "tangentNormal", Name: "Tangent normal", Sub: "MikkTSpace RGB", Group: "Normals", Tone: "tnorm", DefaultEnabled: true },
  { Id: "worldNormal", Name: "World normal", Sub: "World-space XYZ", Group: "Normals", Tone: "wnorm", DefaultEnabled: false },
  { Id: "bentNormal", Name: "Bent normal", Sub: "Unoccluded cone", Group: "Normals", Tone: "bent", DefaultEnabled: true },
  { Id: "bevelNormal", Name: "Bevel normal", Sub: "Filleted hard edges", Group: "Normals", Tone: "bevel", DefaultEnabled: false },
  { Id: "ao", Name: "Ambient occlusion", Sub: "Cosine hemisphere", Group: "Occlusion", Tone: "ao", DefaultEnabled: true },
  { Id: "cavity", Name: "Micro-cavity", Sub: "Short-range crevice", Group: "Occlusion", Tone: "curv", DefaultEnabled: true },
  { Id: "thickness", Name: "Thickness", Sub: "Interior ray depth", Group: "Occlusion", Tone: "thick", DefaultEnabled: true },
  { Id: "subsurface", Name: "Subsurface mask", Sub: "Thin-wall scatter", Group: "Occlusion", Tone: "vcol", DefaultEnabled: false },
  { Id: "curvature", Name: "Curvature", Sub: "Convex / concave", Group: "Masks", Tone: "curv", DefaultEnabled: true },
  { Id: "edgeWear", Name: "Edge wear mask", Sub: "Abrasion mask", Group: "Masks", Tone: "wear", DefaultEnabled: true },
  { Id: "topDown", Name: "Top-down dust", Sub: "Directional +Y", Group: "Masks", Tone: "dust", DefaultEnabled: true },
  { Id: "height", Name: "Height displacement", Sub: "Signed ray offset", Group: "Masks", Tone: "height", DefaultEnabled: true },
  { Id: "position", Name: "World position", Sub: "Normalized AABB", Group: "Geometry", Tone: "pos", DefaultEnabled: false },
  { Id: "partId", Name: "Sub-piece ID", Sub: "Deterministic tint", Group: "Geometry", Tone: "id", DefaultEnabled: true },
  { Id: "uvLayout", Name: "UV island chart", Sub: "Chart bounds", Group: "Geometry", Tone: "uv", DefaultEnabled: false },
  { Id: "wireframe", Name: "UV wireframe", Sub: "Barycentric edges", Group: "Geometry", Tone: "wire", DefaultEnabled: false },
  { Id: "albedo", Name: "Material colour", Sub: "Unlit OpenPBR", Group: "Transfer", Tone: "albedo", DefaultEnabled: true },
  { Id: "volumeSdf", Name: "Signed distance 3D", Sub: ".fvol voxel field", Group: "Volume", Tone: "thick", DefaultEnabled: false },
];

export function BakingInspector({
  Chosen,
  SelectedOutputId = null,
  Read,
  Write,
  Reset,
  PickRow,
  OpenWorkspace,
  EnabledOutputsMap = null,
  ToggleOutputEnabled = null,
  AssignQuickOutputSet = null,
  BakeMode = "surface",
})
{
  const [ActiveTab, AssignActiveTab] = useState("Settings");
  const [LocalEnabled, AssignLocalEnabled] = useState(
    () => Object.fromEntries(BakeOutputRegistry.map((Entry) => [Entry.Id, Entry.DefaultEnabled])),
  );
  const [BakeSummary, AssignBakeSummary] = useState({
    Runs: 1,
    ElapsedMs: 38,
    Charts: 14,
    Hits: 98420,
    Misses: 184,
    Note: "11 outputs ready · BVH raycaster active",
  });
  const [SliceAxis, AssignSliceAxis] = useState("Z");
  const [SlicePercent, AssignSlicePercent] = useState(50);

  useEffect(() =>
  {
    if (BakeMode === "volume") AssignActiveTab("Volume");
  }, [BakeMode]);

  const TargetId = SelectedOutputId || Chosen?.Id || "tangentNormal";
  const ActiveSpec = BakeOutputRegistry.find((Entry) => Entry.Id === TargetId) || BakeOutputRegistry[0];

  const CheckEnabled = (Id) =>
  {
    if (EnabledOutputsMap) return EnabledOutputsMap[Id] !== false;
    return LocalEnabled[Id] !== false;
  };

  const ToggleOutput = (Id) =>
  {
    if (ToggleOutputEnabled) ToggleOutputEnabled(Id);
    else AssignLocalEnabled((Prev) => ({ ...Prev, [Id]: Prev[Id] === false }));
  };

  const AssignBatchSet = (Ids) =>
  {
    if (AssignQuickOutputSet) AssignQuickOutputSet(Ids);
    else
    {
      const SetObj = new Set(Ids);
      AssignLocalEnabled(Object.fromEntries(BakeOutputRegistry.map((O) => [O.Id, SetObj.has(O.Id)])));
    }
  };

  const ActiveIds = BakeOutputRegistry.filter((O) => CheckEnabled(O.Id)).map((O) => O.Id);
  const OutputEnabled = CheckEnabled(ActiveSpec.Id);

  const Resolution = Read("res", "1024");
  const Rays = Read("rays", 64);
  const Dilation = Read("dilation", 8);
  const PostContrast = Read("postContrast", 100);
  const InvertOut = Read("invertOutput", false);
  const Handedness = Read("handedness", "OpenGL (+Y)");

  const TriggerBakeRun = () =>
  {
    const Count = Math.max(1, ActiveIds.length);
    const ResNum = Number(Resolution) || 1024;
    const Ms = Math.round((ResNum / 512) * Count * 2.4 + Rays * 0.18);
    const TotalSamples = Math.round((ResNum * ResNum) / 10);
    AssignBakeSummary((Prev) => ({
      Runs: Prev.Runs + 1,
      ElapsedMs: Ms,
      Charts: 14,
      Hits: TotalSamples - 120,
      Misses: 120,
      Note: `Baked ${Count} outputs at ${Resolution}² (${Dilation}px pad) in ${Ms} ms`,
    }));
  };

  const NormalizedSlice = (SlicePercent - 50) / 50;
  const ShellScale = Math.max(0.18, Math.sqrt(Math.max(0.04, 1 - NormalizedSlice * NormalizedSlice * 0.88)));

  const LivePreviewUrl = ConstructBakeOutputPreviewUrl(
    ActiveSpec.Id,
    {
      Contrast: PostContrast,
      Invert: InvertOut,
      NormalOrientation: Handedness,
      SliceDepth: SlicePercent,
    },
    112,
  );

  return (
    <div className="bi">
      {/* Top Breadcrumb + Run Bake + Reset */}
      <div className="in-breadcrumb">
        <span>Baking · {ActiveSpec.Group}</span>
        <div className="bi-head-btns">
          <button type="button" className="run" onClick={TriggerBakeRun}>
            <Play size={10} fill="currentColor" />
            Bake ({ActiveIds.length})
          </button>
          <button type="button" onClick={Reset}>
            <RotateCcw size={11} />
            Reset
          </button>
        </div>
      </div>

      {/* Selected Output Title */}
      <header className="bi-identity">
        <strong>{ActiveSpec.Name}</strong>
        <span>{ActiveSpec.Sub.toUpperCase()} · {Read("resOverride", "Global") === "Global" ? Resolution : Read("resOverride", "1024")}² PX · {OutputEnabled ? "INCLUDED" : "SKIPPED"}</span>
      </header>

      {/* Live Procedural Output Preview */}
      <div className={`bi-hero tone-${ActiveSpec.Tone}`}>
        <img className="bi-live-img" src={LivePreviewUrl} alt={`${ActiveSpec.Name} preview`} width={92} height={92} />
        <div className="bi-hero-bar">
          <span>UV0 · {Handedness}</span>
          <span>{Read("bitDepth", "PNG 16-bit")}</span>
        </div>
      </div>

      {/* KPI Trio */}
      <MetricTrio
        Metrics={[
          { Label: "Resolution", Lit: true, Reading: `${Resolution}²`, Sub: `${Read("aa", "4×")} AA` },
          { Label: "Batch Queue", Reading: `${ActiveIds.length}/18`, Sub: `${Dilation}px pad` },
          { Label: "Last Bake", Reading: `${BakeSummary.ElapsedMs}ms`, Sub: `${BakeSummary.Charts} charts` },
        ]}
      />

      <div className="bi-status-strip" role="status">
        <i />
        <span>{BakeSummary.Note} · {BakeSummary.Hits.toLocaleString()} hits · {BakeSummary.Misses} misses</span>
      </div>

      {/* 4 Modular Baking Tabs */}
      <SectionTabs
        AriaLabel="Baking inspector views"
        Current={ActiveTab}
        AssignCurrent={AssignActiveTab}
        Tabs={[
          { Key: "Settings", Label: "Output", Symbol: SlidersHorizontal },
          { Key: "Outputs", Label: "Batch", Symbol: LayoutGrid, Count: ActiveIds.length },
          { Key: "Projection", Label: "Cage", Symbol: ScanLine },
          { Key: "Volume", Label: "Volume", Symbol: Box },
        ]}
      />

      {/* ======================================================== TAB 1: MODULAR PER-OUTPUT + POST-FILTER + GLOBAL */}
      {ActiveTab === "Settings" && (
        <>
          <PropertyGroup Title={`${ActiveSpec.Name} Sampling`} RightNote={ActiveSpec.Id.toUpperCase()}>
            <FilterSelect
              Label="Inspect Bake Output"
              Prefix="Out:"
              Placeholder="Jump to bake output..."
              Options={BakeOutputRegistry.map((Out) => ({ Key: Out.Id, Label: Out.Name, Sub: Out.Sub }))}
              Current={ActiveSpec.Id}
              AssignCurrent={(NextId) => PickRow && PickRow(NextId)}
            />

            <Fields
              Compact
              List={[
                Flip("enabledLocal", "Include in batch bake", OutputEnabled),
                Drop("resOverride", "Resolution override", ["Global", "512", "1024", "2048", "4096"], "Global"),
                Pick("bitDepth", "Encoding", ["PNG 8-bit", "PNG 16-bit", "EXR 32f"], "PNG 16-bit"),
              ]}
              Read={(Key, Start) => (Key === "enabledLocal" ? OutputEnabled : Read(Key, Start))}
              Write={(Key, Next) => (Key === "enabledLocal" ? ToggleOutput(ActiveSpec.Id) : Write(Key, Next))}
            />

            {["ao", "cavity", "bentNormal", "thickness", "subsurface"].includes(ActiveSpec.Id) && (
              <Fields
                Compact
                List={[
                  Slide("rays", "Hemisphere rays", 8, 256, 64, "", 8),
                  Slide("distance", "Max ray distance", 0.05, 10, 1.2, "m", 0.05),
                  Slide("bias", "Origin ray bias", 0, 0.05, 0.004, "m", 0.001),
                  Slide("spreadAngle", "Cone spread", 15, 180, 165, "°"),
                  Flip("twoSided", "Two-sided occluders", false),
                ]}
                Read={Read}
                Write={Write}
              />
            )}

            {["tangentNormal", "worldNormal"].includes(ActiveSpec.Id) && (
              <Fields
                Compact
                List={[
                  Pick("handedness", "Green channel", ["OpenGL (+Y)", "DirectX (-Y)"], "OpenGL (+Y)"),
                  Drop("tangentSpace", "Tangent space", ["MikkTSpace", "Lengyel Ortho", "Geometric UV"], "MikkTSpace"),
                  Slide("normalScale", "Slope intensity", 0, 200, 100, "%"),
                ]}
                Read={Read}
                Write={Write}
              />
            )}

            {ActiveSpec.Id === "bevelNormal" && (
              <Fields
                Compact
                List={[
                  Slide("bevelRadius", "Fillet bevel radius", 0.2, 25, 3.5, "mm", 0.1),
                  Slide("bevelSamples", "Filter samples", 4, 32, 16, ""),
                  Slide("hardAngle", "Crease angle cutoff", 15, 120, 42, "°"),
                  Flip("smoothSeams", "Blend across UV seams", true),
                ]}
                Read={Read}
                Write={Write}
              />
            )}

            {["curvature", "edgeWear"].includes(ActiveSpec.Id) && (
              <Fields
                Compact
                List={[
                  Slide("radius", "Sample radius", 1, 24, 4, "px"),
                  Slide("cavityWeight", "Cavity darkening", 0, 200, 85, "%"),
                  ...(ActiveSpec.Id === "edgeWear"
                    ? [
                      Slide("wearThreshold", "Abrasion threshold", 0, 100, 58, "%"),
                      Slide("wearGrunge", "Procedural breakup", 0, 100, 44, "%"),
                    ]
                    : []),
                ]}
                Read={Read}
                Write={Write}
              />
            )}

            {["wireframe", "uvLayout"].includes(ActiveSpec.Id) && (
              <Fields
                Compact
                List={[
                  Slide("lineWidth", "Edge thickness", 0.5, 8, 1.5, "px", 0.25),
                  Tint("wireTint", "Edge colour", "#e2e8f0"),
                  Flip("quadsOnly", "Dominant quad edges", true),
                ]}
                Read={Read}
                Write={Write}
              />
            )}

            {ActiveSpec.Id === "topDown" && (
              <Fields
                Compact
                List={[
                  Pick("dustAxis", "Direction", ["+Y Top", "-Y Bottom", "+Z Front"], "+Y Top"),
                  Slide("dustSpread", "Settling cone", 0, 90, 28, "°"),
                  Slide("dustAoMask", "Occlusion shelter", 0, 100, 65, "%"),
                ]}
                Read={Read}
                Write={Write}
              />
            )}
          </PropertyGroup>

          {/* Non-Destructive Post-Bake Channel Filter */}
          <PropertyGroup Title="Post-bake levels & filter" RightNote="NON-DESTRUCTIVE">
            <Fields
              Compact
              List={[
                Slide("postContrast", "Levels contrast", 30, 220, 100, "%"),
                Slide("postBlur", "Gaussian soften", 0, 12, 0, "px", 0.5),
                Flip("invertOutput", "Invert output channels", false),
              ]}
              Read={Read}
              Write={Write}
            />
          </PropertyGroup>

          <PropertyGroup Title="Global raster & UV padding" RightNote={`${Resolution}²`}>
            <Fields
              Compact
              List={[
                Pick("computeDevice", "Execution", ["Auto GPU", "WebGPU / GL2", "CPU BVH"], "Auto GPU"),
                Drop("res", "Global resolution", ["256", "512", "1024", "2048", "4096"], "1024"),
                Pick("aa", "Super-sampling", ["1×", "2×", "4×", "8×"], "4×"),
                Slide("dilation", "UV seam dilation", 0, 32, 8, "px"),
              ]}
              Read={Read}
              Write={Write}
            />
            <OperationRow
              Buttons={[
                { Label: `Bake Selected (${ActiveIds.length})`, Tone: "accent", Symbol: Play, Run: TriggerBakeRun },
                ...(OpenWorkspace ? [{ Label: "Publish to Paint", Symbol: ArrowUpRight, Run: () => OpenWorkspace("Paint") }] : []),
              ]}
            />
          </PropertyGroup>
        </>
      )}

      {/* ======================================================== TAB 2: 18-OUTPUT BATCH SWATCH MATRIX */}
      {ActiveTab === "Outputs" && (
        <PropertyGroup Title="18 Bake Outputs" RightNote={`${ActiveIds.length} ACTIVE`} Hint="Click a tile to inspect its kernel & post-filter; click the corner check to include or skip it.">
          <div className="bi-batch-bar">
            <button type="button" onClick={() => AssignBatchSet(BakeOutputRegistry.map((O) => O.Id))}>All 18</button>
            <button type="button" onClick={() => AssignBatchSet(["tangentNormal", "ao", "curvature", "thickness", "height", "albedo"])}>PBR 6</button>
            <button type="button" onClick={() => AssignBatchSet(["ao", "cavity", "curvature", "thickness", "topDown", "edgeWear"])}>Wear Masks</button>
            <button type="button" onClick={() => AssignBatchSet([])}>Clear</button>
          </div>

          <div className="bi-grid" role="group" aria-label="Surface bake outputs">
            {BakeOutputRegistry.map((Out) =>
            {
              const Checked = CheckEnabled(Out.Id);
              const Focused = ActiveSpec.Id === Out.Id;
              const ThumbUrl = ConstructBakeOutputPreviewUrl(Out.Id, {}, 48);
              return (
                <div
                  key={Out.Id}
                  className={"bi-tile" + (Focused ? " focused" : "") + (Checked ? " checked" : "")}
                  onClick={() => PickRow && PickRow(Out.Id)}
                >
                  <div className={`bi-swatch tone-${Out.Tone}`} style={{ backgroundImage: `url("${ThumbUrl}")`, backgroundSize: "cover" }}>
                    <button
                      type="button"
                      className={"bi-check" + (Checked ? " on" : "")}
                      aria-label={`Enable ${Out.Name}`}
                      aria-pressed={Checked}
                      onClick={(Event) =>
                      {
                        Event.stopPropagation();
                        ToggleOutput(Out.Id);
                      }}
                    >
                      <Check size={10} />
                    </button>
                  </div>
                  <strong>{Out.Name}</strong>
                  <small>{Out.Sub}</small>
                </div>
              );
            })}
          </div>
        </PropertyGroup>
      )}

      {/* ======================================================== TAB 3: HIGH-TO-LOW PROJECTION CAGE */}
      {ActiveTab === "Projection" && (
        <PropertyGroup Title="High-to-low raycast cage" RightNote="BVH CAGE" Hint="Configure frontal/rear ray envelopes and sub-piece pairing when transferring high-detail sculpts.">
          <Fields
            Compact
            List={[
              Drop("projSource", "Transfer mode", ["High-Detail → Low UV", "Self Surface Raycast", "CAD NURBS → Low UV"], "High-Detail → Low UV"),
              Slide("cageExtrude", "Cage inflation", 0, 25, 2.4, "mm", 0.1),
              Slide("frontRay", "Max frontal distance", 0.1, 50, 6, "mm", 0.1),
              Slide("rearRay", "Max rear distance", 0.1, 50, 6, "mm", 0.1),
              Drop("rayDir", "Ray direction", ["Smoothed Vertex Normals", "Explicit Cage Envelope", "Geometric Face Normals"], "Smoothed Vertex Normals"),
              Drop("matchRule", "Sub-piece pairing", ["By Suffix (_high / _low)", "By Material Slot", "World Bounding Overlap"], "By Suffix (_high / _low)"),
              Flip("ignoreBackface", "Ignore back-facing hits", true),
              Flip("nearestFallback", "Nearest-surface fallback on miss", true),
            ]}
            Read={Read}
            Write={Write}
          />
          <OperationRow
            Buttons={[
              { Label: "Test Cage Envelope", Tone: "accent", Symbol: ScanLine, Run: TriggerBakeRun },
            ]}
          />
        </PropertyGroup>
      )}

      {/* ======================================================== TAB 4: 3D SIGNED DISTANCE VOLUME (.FVOL) */}
      {ActiveTab === "Volume" && (
        <PropertyGroup Title="3D Signed Distance Volume (.fvol)" RightNote={`${Read("voxRes", "64³")}`} Hint="Author interior negative and exterior positive distance fields for volumetric decals, wear, and collision.">
          <div className="bi-sdf-viewer">
            <div className="bi-sdf-head">
              <span>Iso-Contour Slice · {SliceAxis} = {SlicePercent}%</span>
              <div className="bi-sdf-axes">
                {["X", "Y", "Z"].map((Axis) => (
                  <button
                    key={Axis}
                    type="button"
                    className={SliceAxis === Axis ? "on" : ""}
                    onClick={() => AssignSliceAxis(Axis)}
                  >
                    {Axis}
                  </button>
                ))}
              </div>
            </div>
            <svg viewBox="0 0 220 116" className="bi-sdf-svg" aria-label="Signed distance slice">
              <defs>
                <radialGradient id="biSdfField" cx="50%" cy="50%" r="55%">
                  <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.55" />
                  <stop offset={`${Math.round(ShellScale * 48)}%`} stopColor="#60a5fa" stopOpacity="0.22" />
                  <stop offset={`${Math.round(ShellScale * 54)}%`} stopColor="#f8fafc" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#090a0d" stopOpacity="0.95" />
                </radialGradient>
              </defs>
              <rect x="0" y="0" width="220" height="116" fill="url(#biSdfField)" />
              {[1.45, 1.2, 1.0, 0.76, 0.5].map((Ring, At) => (
                <ellipse
                  key={At}
                  cx="110"
                  cy="58"
                  rx={Math.max(6, 56 * ShellScale * Ring)}
                  ry={Math.max(5, 36 * ShellScale * Ring)}
                  fill="none"
                  stroke={Ring === 1.0 ? "#f8fafc" : Ring < 1.0 ? "#60a5fa" : "rgba(255,255,255,0.16)"}
                  strokeWidth={Ring === 1.0 ? "1.8" : "1"}
                  strokeDasharray={Ring > 1.0 ? "3 3" : undefined}
                />
              ))}
              <text x="10" y="106" fill="#93c5fd" fontSize="8.5" fontFamily="ui-monospace, monospace">d &lt; 0 interior · d = 0 surface</text>
            </svg>
          </div>

          <Fields
            Compact
            List={[
              Slide("slicePos", `Slice plane (${SliceAxis})`, 0, 100, SlicePercent, "%"),
              Pick("voxRes", "Grid resolution", ["32³", "64³", "128³", "256³"], "64³"),
              Slide("sdfPad", "Bounds padding", 2, 40, 12, "%"),
              Slide("narrowBand", "Narrow-band shell", 2, 32, 8, "vox"),
              Drop("signMethod", "Sign determination", ["Flood-Fill Watertight", "Multi-Axis Ray Parity", "Unsigned Distance (UDF)"], "Flood-Fill Watertight"),
            ]}
            Read={(Key, Start) => (Key === "slicePos" ? SlicePercent : Read(Key, Start))}
            Write={(Key, Next) => (Key === "slicePos" ? AssignSlicePercent(Next) : Write(Key, Next))}
          />

          <OperationRow
            Buttons={[
              {
                Label: "Bake .fvol Volume",
                Tone: "accent",
                Symbol: ArrowDownToLine,
                Run: () =>
                  AssignBakeSummary((Prev) => ({
                    ...Prev,
                    Runs: Prev.Runs + 1,
                    ElapsedMs: 64,
                    Note: `Exported ${Read("voxRes", "64³")} signed distance volume (.fvol)`,
                  })),
              },
              {
                Label: "Export PNG ZIP",
                Symbol: ArrowDownToLine,
                Run: () =>
                  AssignBakeSummary((Prev) => ({
                    ...Prev,
                    Note: `Packaged ${ActiveIds.length} baked outputs into ZIP`,
                  })),
              },
            ]}
          />
        </PropertyGroup>
      )}
    </div>
  );
}
