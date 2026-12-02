//============================================================================================================================================
//                                                           BAKINGINSPECTOR.JSX
//============================================================================================================================================
// 🧩 Texture Studio Mesh & Volume Baking Inspector ported in layout, 18-output swatch checklist, per-output ray/kernel controls,
// high-to-low projection cage, and 3D Signed Distance Volume (.fvol) iso-contour slice preview — monochrome + #3b82f6 blue theme.

import React, { useState } from "react";
import {
  SlidersHorizontal, LayoutGrid, ScanLine, Box, Play, RotateCcw, ArrowDownToLine, ArrowUpRight, Check,
} from "lucide-react";
import { Fields, Slide, Flip, Pick, Drop, Tint } from "./Fields.jsx";
import { PropertyGroup, MetricTrio, SectionTabs, FilterSelect, OperationRow } from "./InspectorControls.jsx";
import "./BakingInspector.css";

export const BakeOutputCatalogue = [
  { Id: "ao", Name: "Ambient occlusion", Sub: "Hemisphere rays", Group: "Lighting", Tone: "ao", DefaultOn: true },
  { Id: "bentNormal", Name: "Bent normal", Sub: "Unoccluded cone", Group: "Lighting", Tone: "bent", DefaultOn: true },
  { Id: "curvature", Name: "Curvature", Sub: "Convex / concave", Group: "Masks", Tone: "curv", DefaultOn: true },
  { Id: "thickness", Name: "Thickness", Sub: "Interior ray depth", Group: "Lighting", Tone: "thick", DefaultOn: true },
  { Id: "height", Name: "Height", Sub: "Displacement range", Group: "Geometry", Tone: "height", DefaultOn: true },
  { Id: "position", Name: "World position", Sub: "Normalized XYZ", Group: "Geometry", Tone: "pos", DefaultOn: true },
  { Id: "worldNormal", Name: "World normal", Sub: "Object-space N", Group: "Normals", Tone: "wnorm", DefaultOn: false },
  { Id: "tangentNormal", Name: "Tangent normal", Sub: "MikkTSpace RGB", Group: "Normals", Tone: "tnorm", DefaultOn: true },
  { Id: "bevelNormal", Name: "Bevel normal", Sub: "Rounded hard edges", Group: "Normals", Tone: "bevel", DefaultOn: false },
  { Id: "uvLayout", Name: "UV layout", Sub: "Island bounds", Group: "Utility", Tone: "uv", DefaultOn: false },
  { Id: "wireframe", Name: "Wireframe", Sub: "Barycentric edges", Group: "Utility", Tone: "wire", DefaultOn: false },
  { Id: "partId", Name: "Part ID", Sub: "Sub-piece hash", Group: "Utility", Tone: "id", DefaultOn: true },
  { Id: "vertexColour", Name: "Vertex colour", Sub: "Interpolated RGBA", Group: "Material", Tone: "vcol", DefaultOn: false },
  { Id: "albedo", Name: "Material albedo", Sub: "Unlit diffuse", Group: "Material", Tone: "albedo", DefaultOn: false },
  { Id: "roughness", Name: "Material roughness", Sub: "Microfacet scalar", Group: "Material", Tone: "rough", DefaultOn: false },
  { Id: "metallic", Name: "Material metallic", Sub: "Conductor mask", Group: "Material", Tone: "metal", DefaultOn: false },
  { Id: "topDown", Name: "Top dust mask", Sub: "Directional +Y", Group: "Masks", Tone: "dust", DefaultOn: true },
  { Id: "edgeWear", Name: "Edge wear mask", Sub: "Convex abrasion", Group: "Masks", Tone: "wear", DefaultOn: true },
];

export function BakingInspector({ Chosen, Read, Write, Reset, PickRow, OpenWorkspace })
{
  const [ActiveTab, AssignActiveTab] = useState("Settings");
  const [EnabledOutputs, AssignEnabledOutputs] = useState(
    () => BakeOutputCatalogue.filter((Entry) => Entry.DefaultOn).map((Entry) => Entry.Id),
  );
  const [BakeSummary, AssignBakeSummary] = useState({ Runs: 1, ElapsedMs: 38, Note: "10 outputs cached at 1024²" });
  const [SliceAxis, AssignSliceAxis] = useState("Z");
  const [SlicePercent, AssignSlicePercent] = useState(50);

  const ActiveSpec = BakeOutputCatalogue.find((Entry) => Entry.Id === Chosen?.Id) || BakeOutputCatalogue[0];
  const Resolution = Read("res", "1024");
  const Rays = Read("rays", 64);
  const Dilation = Read("dilation", 8);
  const OutputEnabled = EnabledOutputs.includes(ActiveSpec.Id);

  const ToggleOutput = (Id) =>
  {
    AssignEnabledOutputs((Prev) =>
      Prev.includes(Id) ? Prev.filter((Key) => Key !== Id) : [...Prev, Id],
    );
  };

  const TriggerBakeRun = () =>
  {
    const Count = Math.max(1, EnabledOutputs.length);
    const ResNum = Number(Resolution) || 1024;
    const Ms = Math.round((ResNum / 512) * Count * 2.4 + Rays * 0.18);
    AssignBakeSummary((Prev) => ({
      Runs: Prev.Runs + 1,
      ElapsedMs: Ms,
      Note: `Baked ${Count} outputs at ${Resolution}² (${Dilation}px dilation) in ${Ms} ms`,
    }));
  };

  // Iso-contour radius responds to slice depth (0..100 -> -1..+1)
  const NormalizedSlice = (SlicePercent - 50) / 50;
  const ShellScale = Math.max(0.18, Math.sqrt(Math.max(0.04, 1 - NormalizedSlice * NormalizedSlice * 0.88)));

  return (
    <div className="bi">
      {/* Top Breadcrumb + Run Bake + Reset */}
      <div className="in-breadcrumb">
        <span>Baking Inspector · {ActiveSpec.Group}</span>
        <div className="bi-head-btns">
          <button type="button" className="run" onClick={TriggerBakeRun}>
            <Play size={10} fill="currentColor" />
            Bake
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
        <span>{ActiveSpec.Sub.toUpperCase()} · {Resolution} × {Resolution} PX · {OutputEnabled ? "ENABLED" : "SKIPPED"}</span>
      </header>

      {/* Live Output Swatch Hero */}
      <div className={`bi-hero tone-${ActiveSpec.Tone}`}>
        <div className="bi-hero-uv" />
        <div className="bi-hero-bar">
          <span>UV0 · {Read("previewMode", "Unlit Map")}</span>
          <span>{Read("bitDepth", "PNG 16-bit")}</span>
        </div>
      </div>

      {/* KPI Trio */}
      <MetricTrio
        Metrics={[
          { Label: "Resolution", Lit: true, Reading: `${Resolution}²`, Sub: `${Read("aa", "4×")} AA` },
          { Label: "Active Outputs", Reading: `${EnabledOutputs.length}/18`, Sub: `${Dilation}px pad` },
          { Label: "Last Bake", Reading: `${BakeSummary.ElapsedMs}ms`, Sub: `Run #${BakeSummary.Runs}` },
        ]}
      />

      <div className="bi-status-strip" role="status">
        <i />
        <span>{BakeSummary.Note}</span>
      </div>

      {/* 4 Texture Studio Baking Tabs */}
      <SectionTabs
        AriaLabel="Baking inspector views"
        Current={ActiveTab}
        AssignCurrent={AssignActiveTab}
        Tabs={[
          { Key: "Settings", Label: "Settings", Symbol: SlidersHorizontal },
          { Key: "Outputs", Label: "Outputs", Symbol: LayoutGrid, Count: EnabledOutputs.length },
          { Key: "Projection", Label: "Projection", Symbol: ScanLine },
          { Key: "Volume", Label: "Volume SDF", Symbol: Box },
        ]}
      />

      {/* ======================================================== TAB 1: OUTPUT + GLOBAL SETTINGS */}
      {ActiveTab === "Settings" && (
        <>
          <PropertyGroup Title={`${ActiveSpec.Name} Parameters`} RightNote={ActiveSpec.Id.toUpperCase()}>
            <FilterSelect
              Label="Inspect Bake Output"
              Prefix="Map:"
              Placeholder="Jump to bake output..."
              Options={BakeOutputCatalogue.map((Out) => ({ Key: Out.Id, Label: Out.Name, Sub: Out.Sub }))}
              Current={ActiveSpec.Id}
              AssignCurrent={(NextId) => PickRow && PickRow(NextId)}
            />

            <Fields
              List={[
                Flip(
                  "enabledLocal",
                  "Include in batch bake",
                  OutputEnabled,
                ),
                Pick("bitDepth", "Bit depth", ["PNG 8-bit", "PNG 16-bit", "EXR 32f"], "PNG 16-bit"),
              ]}
              Read={(Key, Start) => (Key === "enabledLocal" ? OutputEnabled : Read(Key, Start))}
              Write={(Key, Next) => (Key === "enabledLocal" ? ToggleOutput(ActiveSpec.Id) : Write(Key, Next))}
            />

            {["ao", "bentNormal", "thickness"].includes(ActiveSpec.Id) && (
              <Fields
                List={[
                  Slide("rays", "Hemisphere rays", 8, 256, 64, "", 8),
                  Slide("distance", "Max ray distance", 0.05, 10, 1.2, "m", 0.05),
                  Slide("bias", "Ray origin bias", 0, 0.05, 0.004, "m", 0.001),
                  Slide("aoPower", "Occlusion contrast", 25, 250, 100, "%"),
                  Flip("twoSided", "Two-sided occluders", false),
                ]}
                Read={Read}
                Write={Write}
              />
            )}

            {["tangentNormal", "worldNormal"].includes(ActiveSpec.Id) && (
              <Fields
                List={[
                  Pick("handedness", "Green channel", ["OpenGL +Y", "DirectX -Y"], "OpenGL +Y"),
                  Drop("tangentBasis", "Tangent basis", ["MikkTSpace", "Lengyel Ortho", "Geometric UV"], "MikkTSpace"),
                  Slide("normalScale", "Slope intensity", 0, 200, 100, "%"),
                ]}
                Read={Read}
                Write={Write}
              />
            )}

            {ActiveSpec.Id === "bevelNormal" && (
              <Fields
                List={[
                  Slide("bevelRadius", "Bevel radius", 0.2, 25, 3.5, "mm", 0.1),
                  Slide("bevelSamples", "Filter samples", 4, 32, 16, ""),
                  Slide("hardAngle", "Crease threshold", 15, 120, 42, "°"),
                  Flip("smoothSeams", "Blend across UV seams", true),
                ]}
                Read={Read}
                Write={Write}
              />
            )}

            {["curvature", "edgeWear"].includes(ActiveSpec.Id) && (
              <Fields
                List={[
                  Slide("radius", "Kernel radius", 1, 24, 4, "px"),
                  Slide("contrast", "Edge boost", 0, 200, 125, "%"),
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
                List={[
                  Slide("lineWidth", "Edge thickness", 0.5, 8, 1.5, "px", 0.25),
                  Slide("lineFeather", "Anti-alias feather", 0, 4, 1, "px", 0.25),
                  Tint("wireTint", "Edge colour", "#e2e8f0"),
                  Tint("wireBg", "Background fill", "#090a0d"),
                  Flip("quadsOnly", "Dominant quad edges only", true),
                ]}
                Read={Read}
                Write={Write}
              />
            )}

            {ActiveSpec.Id === "topDown" && (
              <Fields
                List={[
                  Pick("dustAxis", "Axis", ["+Y Top", "-Y Bottom", "+Z Front"], "+Y Top"),
                  Slide("dustSpread", "Settling cone", 0, 90, 28, "°"),
                  Slide("dustAoMask", "Shelter by AO", 0, 100, 65, "%"),
                ]}
                Read={Read}
                Write={Write}
              />
            )}

            {["height", "position", "partId", "vertexColour", "albedo", "roughness", "metallic"].includes(ActiveSpec.Id) && (
              <Fields
                List={[
                  Pick("rangeFit", "Range normalization", ["Auto Bounds", "Unit [-1,1]", "Manual"], "Auto Bounds"),
                  Slide("gammaAdjust", "Midtone balance", 25, 200, 100, "%"),
                  Flip("invertOutput", "Invert scalar output", false),
                ]}
                Read={Read}
                Write={Write}
              />
            )}
          </PropertyGroup>

          <PropertyGroup Title="Global Raster · UV Padding" RightNote={`${Resolution}²`}>
            <Fields
              List={[
                Drop("res", "Output resolution", ["256", "512", "1024", "2048", "4096"], "1024"),
                Pick("aa", "Super-sampling", ["1×", "2×", "4×", "8×"], "4×"),
                Slide("dilation", "UV seam dilation", 0, 32, 8, "px"),
                Drop("uvSet", "Target UV channel", ["UV0 · Primary", "UV1 · Lightmap", "Auto-Atlas Unwrap"], "UV0 · Primary"),
                Pick("previewMode", "Viewport shading", ["Unlit Map", "Lit PBR", "Split"], "Unlit Map"),
              ]}
              Read={Read}
              Write={Write}
            />
            <OperationRow
              Buttons={[
                { Label: `Run Bake (${EnabledOutputs.length})`, Tone: "accent", Symbol: Play, Run: TriggerBakeRun },
                ...(OpenWorkspace ? [{ Label: "Send to Paint", Symbol: ArrowUpRight, Run: () => OpenWorkspace("Paint") }] : []),
              ]}
            />
          </PropertyGroup>
        </>
      )}

      {/* ======================================================== TAB 2: 18-OUTPUT VISUAL SWATCH GRID */}
      {ActiveTab === "Outputs" && (
        <PropertyGroup Title="18 Bake Outputs" RightNote={`${EnabledOutputs.length} ACTIVE`} Hint="Click a swatch to inspect its settings; click the corner check to include or exclude it from batch bakes.">
          <div className="bi-batch-bar">
            <button type="button" onClick={() => AssignEnabledOutputs(BakeOutputCatalogue.map((O) => O.Id))}>All 18</button>
            <button type="button" onClick={() => AssignEnabledOutputs(["ao", "curvature", "thickness", "tangentNormal", "height", "partId"])}>Core PBR 6</button>
            <button type="button" onClick={() => AssignEnabledOutputs(["ao", "curvature", "thickness", "topDown", "edgeWear"])}>Smart Masks</button>
            <button type="button" onClick={() => AssignEnabledOutputs([])}>None</button>
          </div>

          <div className="bi-grid" role="group" aria-label="Mesh bake outputs">
            {BakeOutputCatalogue.map((Out) =>
            {
              const Checked = EnabledOutputs.includes(Out.Id);
              const Focused = ActiveSpec.Id === Out.Id;
              return (
                <div
                  key={Out.Id}
                  className={"bi-tile" + (Focused ? " focused" : "") + (Checked ? " checked" : "")}
                  onClick={() => PickRow && PickRow(Out.Id)}
                >
                  <div className={`bi-swatch tone-${Out.Tone}`}>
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
        <PropertyGroup Title="High-to-Low Raycast Cage" RightNote="RAYCASTER" Hint="Configure ray envelopes when transferring sculpted detail onto low-poly game topology.">
          <Fields
            List={[
              Drop("projSource", "Transfer mode", ["Self (Single Surface)", "High-Poly → Low-Poly", "CAD NURBS → Game Cage"], "Self (Single Surface)"),
              Slide("cageExtrude", "Cage inflation", 0, 25, 2.4, "mm", 0.1),
              Slide("frontRay", "Max frontal distance", 0.1, 50, 6, "mm", 0.1),
              Slide("rearRay", "Max rear distance", 0.1, 50, 6, "mm", 0.1),
              Drop("rayDir", "Ray direction", ["Smoothed Vertex Normals", "Explicit Cage Mesh", "Geometric Face Normals"], "Smoothed Vertex Normals"),
              Drop("matchRule", "Sub-piece matching", ["By Suffix (_high / _low)", "By Material Slot", "World Bounding Overlap"], "By Suffix (_high / _low)"),
              Flip("ignoreBackface", "Ignore back-facing hits", true),
              Flip("markMisses", "Highlight ray misses", false),
              ...(Read("markMisses", false) ? [Tint("missTint", "Miss indicator tint", "#ef4444")] : []),
            ]}
            Read={Read}
            Write={Write}
          />
          <OperationRow
            Buttons={[
              { Label: "Test Cage Rays", Tone: "accent", Symbol: ScanLine, Run: TriggerBakeRun },
            ]}
          />
        </PropertyGroup>
      )}

      {/* ======================================================== TAB 4: 3D SIGNED DISTANCE VOLUME (.FVOL) */}
      {ActiveTab === "Volume" && (
        <PropertyGroup Title="3D Signed Distance Field (.fvol)" RightNote={`${Read("voxRes", "64³")}`} Hint="Evaluate interior negative and exterior positive iso-contours for volumetric decals, wear, and collision.">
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
              <text x="10" y="106" fill="#93c5fd" fontSize="8.5" fontFamily="ui-monospace, monospace">d &lt; 0 inside · d = 0 surface</text>
            </svg>
          </div>

          <Fields
            List={[
              Slide("slicePos", `Slice plane (${SliceAxis})`, 0, 100, SlicePercent, "%"),
              Pick("voxRes", "Voxel resolution", ["32³", "64³", "128³", "256³"], "64³"),
              Slide("sdfPad", "Bounds padding", 2, 40, 12, "%"),
              Slide("narrowBand", "Narrow-band shell", 2, 32, 8, "vox"),
              Drop("signMethod", "Sign classification", ["Flood-Fill Watertight", "Multi-Axis Ray Parity", "Unsigned Distance (UDF)"], "Flood-Fill Watertight"),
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
                    Note: `Packaged ${EnabledOutputs.length} baked textures into ZIP`,
                  })),
              },
            ]}
          />
        </PropertyGroup>
      )}
    </div>
  );
}
