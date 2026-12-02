//============================================================================================================================================
//                                                        MASKINSPECTORPANEL.JSX
//============================================================================================================================================
// 🧩 Unified non-destructive Mask Inspector shared across Material, Texture Paint, Pattern, and Stamp workspaces:
//   • Live procedural grayscale / rubylith / masked-result preview with real-time coverage telemetry
//   • 7 evaluation modes (Smart Curvature & AO, 14-algorithm Procedural 2D Field, 3D Position Gradient, Brush Coverage,
//     Radial Vignette, Repeating Stripe Stencil, and Colour / Surface ID Tolerance)
//   • Stackable non-destructive Mask Sub-Modifiers (Grunge Breakup, Levels Clamp, Gaussian Feather, Edge Rim Boost)
//   • Interactive cubic Hermite Transfer Curve (<FalloffCurve />) + Density, Choke/Expand, Feather, and Invert controls.

import React, { useMemo, useState } from "react";
import {
  ArrowLeft, CircleDashed, FlipHorizontal2, Paintbrush, Plus, RotateCcw, Shuffle, Sparkles, Trash2,
} from "lucide-react";
import { Fields, Slide, Flip, Pick, Drop, Tint } from "./Fields.jsx";
import { PropertyGroup, FilterSelect, FalloffCurve, OperationRow } from "./InspectorControls.jsx";
import {
  ProceduralGeneratorProcedures, MaskEvaluationModes, MaskSubModifierTypes,
  EvaluateLayerMaskAt, ConstructMaskPreviewUrl,
} from "./ProceduralSurfaceEngine.js";
import "./MaskInspectorPanel.css";

export function ConstructFreshMask(Preset = "smart-edge")
{
  if (Preset === "white")
  {
    return {
      Mode: "Coverage", BaseFill: "white", Strokes: 0, Softness: 35, Threshold: 50,
      Frequency: 6, Seed: 17, Density: 100, Choke: 0, Blur: 0, Invert: false, Passes: [],
      CurvePoints: [[0, 0], [1, 1]],
    };
  }
  if (Preset === "black")
  {
    return {
      Mode: "Coverage", BaseFill: "black", Strokes: 1, Softness: 35, Threshold: 50,
      Frequency: 6, Seed: 17, Density: 100, Choke: 0, Blur: 0, Invert: false, Passes: [],
      CurvePoints: [[0, 0], [1, 1]],
    };
  }
  if (Preset === "ao-dirt")
  {
    return {
      Mode: "Generator", Generator: "Occlusion · dirt", Threshold: 52, Softness: 34, Grunge: 42,
      Frequency: 7, Seed: 29, Density: 100, Choke: 0, Blur: 1, Invert: false, Passes: [],
      CurvePoints: [[0, 0], [0.35, 0.22], [0.75, 0.86], [1, 1]],
    };
  }
  if (Preset === "top-dust")
  {
    return {
      Mode: "Position", Axis: "Top-Down (+Y)", Threshold: 54, Softness: 38, Angle: 0, Grunge: 28,
      Frequency: 6, Seed: 41, Density: 100, Choke: 0, Blur: 2, Invert: false, Passes: [],
      CurvePoints: [[0, 0], [1, 1]],
    };
  }
  if (Preset === "field-noise")
  {
    return {
      Mode: "Noise", Procedure: "voronoi", Octaves: 4, Distortion: 18, Threshold: 46, Softness: 30,
      Frequency: 6, Seed: 19, Density: 100, Choke: 0, Blur: 1, Invert: false, Passes: [],
      CurvePoints: [[0, 0], [1, 1]],
    };
  }
  return {
    Mode: "Generator", Generator: "Curvature", Threshold: 48, Softness: 28, Grunge: 34,
    Frequency: 6, Seed: 23, Density: 100, Choke: 0, Blur: 1, Invert: false, Passes: [],
    CurvePoints: [[0, 0], [0.26, 0.68], [0.7, 0.94], [1, 1]],
  };
}

export function MaskInspectorPanel({
  Layer,
  LayerColour = "#3b82f6",
  DirectMaskTarget = false,
  AssignMask,
  ReturnToLayer,
})
{
  const [PreviewView, AssignPreviewView] = useState("alpha");
  const Mask = Layer?.Mask || null;

  const CoveragePct = useMemo(() =>
  {
    if (!Mask) return 100;
    let Sum = 0;
    const Samples = 8;
    for (let Y = 0; Y < Samples; Y++)
    {
      for (let X = 0; X < Samples; X++)
      {
        Sum += EvaluateLayerMaskAt(Mask, (X + 0.5) / Samples, (Y + 0.5) / Samples);
      }
    }
    return Math.round((Sum / (Samples * Samples)) * 100);
  }, [Mask]);

  const PreviewUrl = useMemo(
    () => (Mask ? ConstructMaskPreviewUrl(Mask, LayerColour, PreviewView, 108) : ""),
    [Mask, LayerColour, PreviewView],
  );

  if (!Layer) return null;

  const PatchMask = (Patch, Note) =>
  {
    const Next = { ...(Mask || ConstructFreshMask("smart-edge")), ...Patch };
    AssignMask(Next, Note || `Updated ${Layer.Name} mask`);
  };

  if (!Mask)
  {
    return (
      <div className="mk">
        <PropertyGroup
          Title={`Add Mask · ${Layer.Name}`}
          Symbol={CircleDashed}
          RightNote="UNMASKED"
          Hint="Choose a non-destructive starting mask. Every mask supports smart curvature/AO, 14 procedural fields, stackable modifiers, and a live transfer curve."
        >
          <div className="mk-seed-grid">
            <button type="button" className="mk-seed-tile" onClick={() => AssignMask(ConstructFreshMask("white"), `Added white mask to ${Layer.Name}`)}>
              <strong><Paintbrush size={11} />White Mask</strong>
              <small>Reveal all · paint black to conceal</small>
            </button>
            <button type="button" className="mk-seed-tile" onClick={() => AssignMask(ConstructFreshMask("black"), `Added black mask to ${Layer.Name}`)}>
              <strong><Paintbrush size={11} />Black Mask</strong>
              <small>Conceal all · paint white to reveal</small>
            </button>
            <button type="button" className="mk-seed-tile" onClick={() => AssignMask(ConstructFreshMask("smart-edge"), `Added edge-wear mask to ${Layer.Name}`)}>
              <strong><Sparkles size={11} />Smart Edge Wear</strong>
              <small>Curvature + procedural breakup</small>
            </button>
            <button type="button" className="mk-seed-tile" onClick={() => AssignMask(ConstructFreshMask("ao-dirt"), `Added AO crevice mask to ${Layer.Name}`)}>
              <strong><Sparkles size={11} />AO Crevice Dirt</strong>
              <small>Recessed seams & cavity grit</small>
            </button>
            <button type="button" className="mk-seed-tile" onClick={() => AssignMask(ConstructFreshMask("field-noise"), `Added procedural field mask to ${Layer.Name}`)}>
              <strong><CircleDashed size={11} />Procedural Field</strong>
              <small>Voronoi, Perlin fBM, cracks, scratches</small>
            </button>
            <button type="button" className="mk-seed-tile" onClick={() => AssignMask(ConstructFreshMask("top-dust"), `Added top-down mask to ${Layer.Name}`)}>
              <strong><Sparkles size={11} />Top-Down Gradient</strong>
              <small>World +Y dust, sunbleach or snow</small>
            </button>
          </div>
        </PropertyGroup>
      </div>
    );
  }

  const Mode = Mask.Mode || "Noise";
  const Passes = Array.isArray(Mask.Passes) ? Mask.Passes : [];
  const ReadMask = (Key, Start) => Mask[Key] ?? Start;
  const WriteMask = (Key, NextVal) => PatchMask({ [Key]: NextVal }, `Mask ${Key} on ${Layer.Name}`);

  return (
    <div className="mk">
      {DirectMaskTarget && ReturnToLayer && (
        <div className="mk-banner">
          <span>Editing mask on <strong>{Layer.Name}</strong></span>
          <button type="button" onClick={ReturnToLayer}>
            <ArrowLeft size={11} />
            <span>Back to layer</span>
          </button>
        </div>
      )}

      {/* Live Mask Preview Hero */}
      <div className="mk-hero">
        <div className="mk-hero-bar">
          <span className="mk-hero-meta">
            <span>Mask Preview · {Mode}</span>
            {Mask.Invert && <em className="mk-inv-tag">INVERTED</em>}
          </span>
          <div className="mk-view-tabs" role="group" aria-label="Mask preview mode">
            {[
              { Key: "alpha", Label: "Alpha" },
              { Key: "rubylith", Label: "Overlay" },
              { Key: "result", Label: "Result" },
            ].map((Entry) => (
              <button
                key={Entry.Key}
                type="button"
                className={PreviewView === Entry.Key ? "on" : ""}
                onClick={() => AssignPreviewView(Entry.Key)}
              >
                {Entry.Label}
              </button>
            ))}
          </div>
        </div>

        <div className="mk-hero-body">
          <div className="mk-preview-box">
            <img src={PreviewUrl} alt={`${Layer.Name} live mask preview`} />
          </div>
          <div className="mk-telemetry">
            <div className="mk-stat-line">
              <span>Active reveal coverage</span>
              <strong>{CoveragePct}%</strong>
            </div>
            <div className="mk-meter"><i style={{ width: `${CoveragePct}%` }} /></div>
            <div className="mk-stat-line">
              <span>Density · Sub-passes</span>
              <strong>{Mask.Density ?? 100}% · {Passes.length} mod</strong>
            </div>

            <div className="mk-quick-actions">
              <button
                type="button"
                onClick={() => PatchMask({ Invert: !Mask.Invert }, `Inverted ${Layer.Name} mask`)}
              >
                <FlipHorizontal2 size={11} />
                <span>{Mask.Invert ? "Un-invert" : "Invert"}</span>
              </button>
              <button
                type="button"
                onClick={() => PatchMask({ Seed: ((Number(Mask.Seed ?? 17) * 37 + 19) % 997) + 1 }, `Reseeded ${Layer.Name} mask`)}
              >
                <Shuffle size={11} />
                <span>Seed</span>
              </button>
              <button
                type="button"
                onClick={() => AssignMask(ConstructFreshMask("smart-edge"), `Reset ${Layer.Name} mask`)}
              >
                <RotateCcw size={11} />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 1. Primary Mask Evaluation Source */}
      <PropertyGroup Title="Primary mask source" Symbol={CircleDashed} RightNote={Mode.toUpperCase()}>
        <FilterSelect
          Label="Mask evaluation mode"
          Prefix="Mode:"
          Options={MaskEvaluationModes}
          Current={Mode}
          AssignCurrent={(NextMode) => PatchMask({ Mode: NextMode }, `Mask mode -> ${NextMode}`)}
        />

        {Mode === "Generator" && (
          <Fields
            Compact
            List={[
              Drop("Generator", "Baked support channel", ["Curvature", "Occlusion · dirt", "Cavity", "Top-down dust", "Thickness"], Mask.Generator || "Curvature"),
              Slide("Threshold", "Wear balance", 0, 100, Mask.Threshold ?? Mask.Balance ?? 48, "%"),
              Slide("Softness", "Transition softness", 2, 100, Mask.Softness ?? Mask.Contrast ?? 30, "%"),
              Slide("Grunge", "Organic breakup", 0, 100, Mask.Grunge ?? 34, "%"),
              Slide("Frequency", "Breakup scale", 1, 24, Mask.Frequency ?? 6, "×"),
              Slide("Seed", "Breakup seed", 1, 999, Mask.Seed ?? 23),
            ]}
            Read={ReadMask}
            Write={WriteMask}
          />
        )}

        {Mode === "Noise" && (
          <>
            <FilterSelect
              Label="Procedural 2D field"
              Prefix="Field:"
              Options={ProceduralGeneratorProcedures.map((P) => ({ Key: P.Key, Label: P.Label, Sub: P.Group }))}
              Current={Mask.Procedure || "fbm-perlin"}
              AssignCurrent={(Proc) => PatchMask({ Procedure: Proc }, `Mask field -> ${Proc}`)}
            />
            <Fields
              Compact
              List={[
                Slide("Frequency", "Spatial scale", 1, 32, Mask.Frequency ?? 6, "×"),
                Slide("Octaves", "Detail octaves", 1, 8, Mask.Octaves ?? 4),
                Slide("Distortion", "Domain warp", 0, 100, Mask.Distortion ?? 16, "%"),
                Slide("Threshold", "Mask threshold", 0, 100, Mask.Threshold ?? 46, "%"),
                Slide("Softness", "Edge feather", 2, 100, Mask.Softness ?? 30, "%"),
                Slide("Seed", "Random seed", 1, 999, Mask.Seed ?? 19),
              ]}
              Read={ReadMask}
              Write={WriteMask}
            />
          </>
        )}

        {Mode === "Position" && (
          <Fields
            Compact
            List={[
              Drop("Axis", "Projection axis", ["Top-Down (+Y)", "Bottom-Up (-Y)", "Front-Back (+Z)", "Radial 3D"], Mask.Axis || "Top-Down (+Y)"),
              Slide("Threshold", "Height balance", 0, 100, Mask.Threshold ?? 54, "%"),
              Slide("Softness", "Gradient spread", 2, 100, Mask.Softness ?? 38, "%"),
              Slide("Angle", "Axis tilt", -180, 180, Mask.Angle ?? 0, "°"),
              Slide("Grunge", "Edge breakup", 0, 100, Mask.Grunge ?? 28, "%"),
            ]}
            Read={ReadMask}
            Write={WriteMask}
          />
        )}

        {Mode === "Coverage" && (
          <>
            <Fields
              Compact
              List={[
                Pick("BaseFill", "Initial matte", [{ Key: "black", Label: "Black (conceal)" }, { Key: "white", Label: "White (reveal)" }], Mask.BaseFill || "black"),
                Slide("Softness", "Brush feather", 2, 100, Mask.Softness ?? 35, "%"),
              ]}
              Read={ReadMask}
              Write={WriteMask}
            />
            <OperationRow
              Buttons={[
                {
                  Label: `+ Brush Dab (${Mask.Strokes ?? 0})`,
                  Tone: "accent",
                  Symbol: Paintbrush,
                  Run: () => PatchMask({ Strokes: (Mask.Strokes || 0) + 1 }, `Painted mask dab on ${Layer.Name}`),
                },
                {
                  Label: "Clear Dabs",
                  Symbol: RotateCcw,
                  Run: () => PatchMask({ Strokes: 0 }, `Cleared mask dabs on ${Layer.Name}`),
                },
              ]}
            />
          </>
        )}

        {(Mode === "Radial" || Mode === "Stripe") && (
          <Fields
            Compact
            List={[
              Slide("Threshold", "Mask threshold", 0, 100, Mask.Threshold ?? 46, "%"),
              Slide("Softness", "Edge softness", 2, 100, Mask.Softness ?? 32, "%"),
              ...(Mode === "Stripe"
                ? [
                  Slide("Frequency", "Stripe count", 1, 24, Mask.Frequency ?? 6, "×"),
                  Slide("Angle", "Stripe angle", -180, 180, Mask.Angle ?? 35, "°"),
                ]
                : []),
            ]}
            Read={ReadMask}
            Write={WriteMask}
          />
        )}

        {Mode === "ColourPick" && (
          <Fields
            Compact
            List={[
              Tint("PickColour", "Target surface colour", Mask.PickColour || "#3b82f6"),
              Slide("Tolerance", "Colour tolerance", 2, 100, Mask.Tolerance ?? 35, "%"),
              Slide("Threshold", "Sample phase", 0, 100, Mask.Threshold ?? 45, "%"),
            ]}
            Read={ReadMask}
            Write={WriteMask}
          />
        )}
      </PropertyGroup>

      {/* 2. Stackable Mask Sub-Modifiers */}
      <PropertyGroup Title="Mask modifiers" RightNote={`${Passes.length} ACTIVE`} DefaultOpen>
        {Passes.length > 0 && (
          <div className="mk-pass-list">
            {Passes.map((Sub, Idx) => (
              <div key={Sub.Id || Idx} className="mk-pass-box">
                <div className="mk-pass-head">
                  <strong>{Sub.Label || Sub.Type}</strong>
                  <div className="mk-pass-btns">
                    <button
                      type="button"
                      className={Sub.Enabled !== false ? "on" : ""}
                      onClick={() =>
                      {
                        const Next = Passes.map((P, At) => (At === Idx ? { ...P, Enabled: P.Enabled === false } : P));
                        PatchMask({ Passes: Next });
                      }}
                    >
                      {Sub.Enabled !== false ? "On" : "Muted"}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${Sub.Label || Sub.Type}`}
                      onClick={() => PatchMask({ Passes: Passes.filter((_, At) => At !== Idx) })}
                    >
                      ×
                    </button>
                  </div>
                </div>
                <Fields
                  Compact
                  List={[
                    ...(Sub.Type === "grunge" ? [Pick("Blend", "Blend", ["Multiply", "Add"], Sub.Blend || "Multiply")] : []),
                    Slide("Weight", "Modifier strength", 0, 100, Sub.Weight ?? 50, "%"),
                  ]}
                  Read={(K, St) => Sub[K] ?? St}
                  Write={(K, Val) =>
                  {
                    const Next = Passes.map((P, At) => (At === Idx ? { ...P, [K]: Val } : P));
                    PatchMask({ Passes: Next });
                  }}
                />
              </div>
            ))}
          </div>
        )}
        <div className="mk-add-passes">
          {MaskSubModifierTypes.map((Def) => (
            <button
              key={Def.Key}
              type="button"
              onClick={() =>
              {
                const Fresh = {
                  Id: `mp-${Date.now().toString(36).slice(-4)}-${Passes.length}`,
                  Type: Def.Key,
                  Label: Def.Label,
                  Blend: Def.DefaultBlend,
                  Weight: Def.DefaultWeight,
                  Enabled: true,
                };
                PatchMask({ Passes: [...Passes, Fresh] }, `Added ${Def.Label} to ${Layer.Name} mask`);
              }}
            >
              <Plus size={10} />
              <span>{Def.Label}</span>
            </button>
          ))}
        </div>
      </PropertyGroup>

      {/* 3. Transfer Curve & Global Refinement */}
      <PropertyGroup Title="Transfer curve & refinement" RightNote={`${Mask.Density ?? 100}%`}>
        <FalloffCurve
          Label="Mask tonal response"
          Detail="Right-click point to remove"
          Points={Array.isArray(Mask.CurvePoints) && Mask.CurvePoints.length >= 2 ? Mask.CurvePoints : [[0, 0], [1, 1]]}
          AssignPoints={(Pts) => PatchMask({ CurvePoints: Pts }, `Adjusted ${Layer.Name} mask curve`)}
        />
        <Fields
          Compact
          List={[
            Pick("ResolutionOverride", "Mask resolution", ["Inherit", "256", "512", "1024", "2048", "4096"], Mask.ResolutionOverride || "Inherit"),
            Slide("Density", "Global mask density", 0, 100, Mask.Density ?? 100, "%"),
            Slide("Choke", "Expand / choke", -50, 50, Mask.Choke ?? 0, "%"),
            Slide("Blur", "Post-feather blur", 0, 24, Mask.Blur ?? 1, "px"),
            Flip("Invert", "Invert final mask", Boolean(Mask.Invert)),
          ]}
          Read={ReadMask}
          Write={WriteMask}
        />
        <OperationRow
          Buttons={[
            {
              Label: "Remove Mask",
              Tone: "danger",
              Symbol: Trash2,
              Run: () =>
              {
                AssignMask(null, `Removed mask from ${Layer.Name}`);
                ReturnToLayer?.();
              },
            },
          ]}
        />
      </PropertyGroup>
    </div>
  );
}
