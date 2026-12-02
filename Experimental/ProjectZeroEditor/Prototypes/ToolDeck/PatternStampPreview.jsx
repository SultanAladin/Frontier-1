//============================================================================================================================================
//                                                        PATTERNSTAMPPREVIEW.JSX
//============================================================================================================================================
// 🧩 Modular vector/loom/modifier/rich-text/SVG synthesis and default layer stacks for Material, Paint, Pattern, and Stamp workspaces.

import React from "react";
import { Folder } from "lucide-react";
import { ConstructFieldRasterUrl, ConstructGeneratorEntry } from "./ProceduralSurfaceEngine.js";

export const BlendModes = ["Normal", "Pass Through", "Multiply", "Screen", "Overlay", "Soft Light", "Linear Dodge"];

export const SurfaceChannelDefs = [
  { Key: "colour", Label: "Surface colour", Short: "Col" },
  { Key: "roughness", Label: "Roughness", Short: "Rgh" },
  { Key: "metallic", Label: "Metallic", Short: "Met" },
  { Key: "height", Label: "Height", Short: "Hgt" },
  { Key: "normal", Label: "Normal", Short: "Nrm" },
  { Key: "ao", Label: "Occlusion", Short: "AO" },
  { Key: "coat", Label: "Clearcoat", Short: "Ct" },
  { Key: "emissive", Label: "Emissive", Short: "Ems" },
];

// All 18 parametric vector primitives from the Surface Authoring Workbench
export const MotifPrimitiveRegistry = [
  { Key: "circle", Label: "Circle" },
  { Key: "ring", Label: "Ring / annulus" },
  { Key: "square", Label: "Square" },
  { Key: "roundedRect", Label: "Rounded box" },
  { Key: "polygon", Label: "Regular polygon" },
  { Key: "star", Label: "Star" },
  { Key: "arc", Label: "Circular arc / pie" },
  { Key: "diamond", Label: "Diamond" },
  { Key: "hexagon", Label: "Hexagon" },
  { Key: "triangle", Label: "Triangle" },
  { Key: "cross", Label: "Cross / plus" },
  { Key: "chevron", Label: "Chevron" },
  { Key: "stripe", Label: "Bar / stripe" },
  { Key: "teardrop", Label: "Teardrop" },
  { Key: "leaf", Label: "Botanical leaf" },
  { Key: "flower", Label: "Petal rosette" },
  { Key: "gear", Label: "Cog / gear" },
  { Key: "line", Label: "Segment line" },
];

// Standard loom interlace matrices (1 = warp over weft, 0 = weft over warp) — editable cell-by-cell in Inspector!
export const LoomDraftSeeds = {
  Plain2x2: { Label: "Plain 2×2", Matrix: [[1, 0], [0, 1]] },
  Twill2x2: { Label: "Twill 2/2", Matrix: [[1, 1, 0, 0], [0, 1, 1, 0], [0, 0, 1, 1], [1, 0, 0, 1]] },
  Twill3x1: { Label: "Twill 3/1", Matrix: [[1, 1, 1, 0], [0, 1, 1, 1], [1, 0, 1, 1], [1, 1, 0, 1]] },
  Basket4x4: { Label: "Basket 2×2", Matrix: [[1, 1, 0, 0], [1, 1, 0, 0], [0, 0, 1, 1], [0, 0, 1, 1]] },
  Satin5: {
    Label: "5-Harness satin",
    Matrix: [
      [1, 0, 0, 0, 0],
      [0, 0, 1, 0, 0],
      [0, 0, 0, 0, 1],
      [0, 1, 0, 0, 0],
      [0, 0, 0, 1, 0],
    ],
  },
  Herringbone6: {
    Label: "Herringbone",
    Matrix: [
      [1, 1, 0, 0, 1, 0],
      [0, 1, 1, 0, 0, 1],
      [0, 0, 1, 1, 1, 0],
      [1, 0, 0, 1, 0, 1],
      [1, 1, 0, 0, 1, 1],
      [0, 1, 1, 1, 0, 0],
    ],
  },
};

export const SurfaceFinishProfiles = [
  { Key: "ink", Label: "Printed dye", Roughness: 48, Metallic: 0, Relief: 4, Coat: 0 },
  { Key: "cotton", Label: "Woven cotton", Roughness: 78, Metallic: 0, Relief: 38, Coat: 0 },
  { Key: "wool", Label: "Cut-pile wool", Roughness: 88, Metallic: 0, Relief: 64, Coat: 0 },
  { Key: "ceramic", Label: "Glazed ceramic", Roughness: 12, Metallic: 0, Relief: 52, Coat: 85 },
  { Key: "foil", Label: "Metallic foil", Roughness: 18, Metallic: 96, Relief: 22, Coat: 35 },
  { Key: "rubber", Label: "Embossed elastomer", Roughness: 72, Metallic: 0, Relief: 58, Coat: 8 },
];

export const NonDestructiveModifierRegistry = [
  {
    Key: "array-grid",
    Label: "Grid / hex / brick array",
    DefaultParams: { Layout: "Grid", Columns: 3, Rows: 3, Offset: 50 },
  },
  {
    Key: "array-radial",
    Label: "Radial / mandala rings",
    DefaultParams: { Count: 8, Radius: 34, Rings: 1, RotateCopies: true, StartAngle: 0, Sweep: 360 },
  },
  {
    Key: "mirror",
    Label: "Mirror symmetry",
    DefaultParams: { Axis: "Quad4" },
  },
  {
    Key: "noise-scale",
    Label: "Seeded scale & tint",
    DefaultParams: { MinScale: 65, MaxScale: 118, Seed: 19, TintTarget: "#60a5fa", TintMix: 40 },
  },
  {
    Key: "inset-echo",
    Label: "Concentric inset echo",
    DefaultParams: { Copies: 3, InsetStep: 18, AlternateColour: "#93c5fd" },
  },
  {
    Key: "noise-jitter",
    Label: "Scatter & dropout",
    DefaultParams: { PosJitter: 8, RotJitter: 18, Dropout: 12, Seed: 41 },
  },
  {
    Key: "warp",
    Label: "Spatial wave / swirl",
    DefaultParams: { Mode: "Wave", Amplitude: 10, Frequency: 2 },
  },
  {
    Key: "edge-wear",
    Label: "Chipped edge distress",
    DefaultParams: { Amount: 32, Seed: 73 },
  },
];

// Optional starter libraries (seed real editable modular layers, never lock parameters!)
export const PatternTemplates = [
  {
    Key: "loom-twill", Name: "Loom 2/2 twill layer", Kind: "Weave",
    LoomMatrix: LoomDraftSeeds.Twill2x2.Matrix, WarpColour: "#27303f", WeftColour: "#141923",
    YarnWidth: 84, CrimpShadow: 48, Roughness: 30, Metallic: 18, Relief: 58,
  },
  {
    Key: "hex-array", Name: "Hexagon array motif", Kind: "Motif", Motif: "hexagon",
    FillColour: "#253042", StrokeColour: "#60a5fa", StrokeThickness: 2.2, Scale: 72,
    Modifiers: [{ Id: "m-hex", Type: "array-grid", Enabled: true, Layout: "Hex", Columns: 3, Rows: 3, Offset: 50 }],
    Roughness: 46, Metallic: 10, Relief: 44,
  },
  {
    Key: "rosette-mandala", Name: "Radial petal mandala", Kind: "Motif", Motif: "leaf",
    FillColour: "#3b82f6", StrokeColour: "#dbeafe", StrokeThickness: 1.8, Scale: 38,
    Modifiers: [{ Id: "m-rad", Type: "array-radial", Enabled: true, Count: 8, Radius: 32, Rings: 1, RotateCopies: true, StartAngle: 0, Sweep: 360 }],
    Roughness: 38, Metallic: 0, Relief: 36,
  },
  {
    Key: "spline-wave", Name: "Editable Bézier ribbon", Kind: "Path",
    ClosedPath: false, Smoothness: 55, FillEnabled: false, StrokeColour: "#93c5fd", StrokeThickness: 5,
    CurveVertices: [{ X: 14, Y: 60, Smooth: true }, { X: 42, Y: 24, Smooth: true }, { X: 78, Y: 96, Smooth: true }, { X: 106, Y: 60, Smooth: true }],
    Roughness: 40, Metallic: 0, Relief: 52,
  },
];

export const StampTemplates = [
  {
    Key: "rich-code", Name: "Multi-run stencil text", Kind: "Text",
    TextRuns: [
      { Id: "r1", Text: "UNIT ", Font: "Monospace", Size: 20, Weight: 600, Colour: "#93c5fd" },
      { Id: "r2", Text: "74", Font: "DM Sans", Size: 42, Weight: 800, Colour: "#f8fafc" },
    ],
    ArcBend: 0, Tracking: 2, Emboss: 18, Roughness: 26, Metallic: 0,
  },
  {
    Key: "bolt-flange", Name: "Radial bolt ring", Kind: "Vector", Shape: "hexagon",
    FillColour: "#94a3b8", StrokeColour: "#e2e8f0", StrokeThickness: 2, Scale: 26,
    Modifiers: [{ Id: "sm-rad", Type: "array-radial", Enabled: true, Count: 8, Radius: 38, Rings: 1, RotateCopies: true, StartAngle: 0, Sweep: 360 }],
    Emboss: -28, Roughness: 24, Metallic: 88,
  },
  {
    Key: "shield-plate", Name: "Rounded backing plate", Kind: "Vector", Shape: "roundedRect",
    FillColour: "#1e293b", StrokeColour: "#3b82f6", StrokeThickness: 4, CornerRadius: 14, Scale: 88,
    Emboss: 14, Roughness: 32, Metallic: 12,
  },
  {
    Key: "custom-svg", Name: "Custom SVG crest", Kind: "SVG",
    SvgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><polygon points="60,12 104,38 88,98 32,98 16,38" fill="#1d4ed8" stroke="#dbeafe" stroke-width="4"/><circle cx="60" cy="58" r="18" fill="none" stroke="#f8fafc" stroke-width="4"/></svg>`,
    Scale: 86, Emboss: 20, Roughness: 22, Metallic: 35,
  },
];

// ============================================================================
//  DEFAULT MODULAR SEED STACKS (100% composable, zero preset lock-in!)
// ============================================================================

export function SeedMaterialDocument(Piece, SlotKey = "slot-0")
{
  const Vehicle = (Piece?.Category || Piece?.Type || "Vehicle") === "Vehicle";
  const GenFlake = ConstructGeneratorEntry("flakes", 1, {
    Id: "gen-flake-1",
    Name: "Metallic platelet field",
    Scale: 14,
    Seed: 23,
    Contrast: 64,
    Stops: [{ Offset: 0, Colour: "#172554" }, { Offset: 55, Colour: "#2563eb" }, { Offset: 100, Colour: "#bfdbfe" }],
  });
  const GenBreakup = ConstructGeneratorEntry(Vehicle ? "scratches" : "noise", 2, {
    Id: "gen-breakup-2",
    Name: Vehicle ? "Polishing micro-swirl" : "Surface roughness breakup",
    Scale: 9,
    Seed: 61,
    Contrast: 52,
    Stops: [{ Offset: 0, Colour: "#18181b" }, { Offset: 100, Colour: "#71717a" }],
  });

  if (SlotKey === "glass")
  {
    return {
      Generators: [GenBreakup],
      Variables: [
        { Id: "var-ior", Name: "Glass IOR", KindType: "scalar", Reading: 1.52, Min: 1.1, Max: 2.2, Step: 0.01, Exposed: true },
        { Id: "var-tint", Name: "Absorption tint", KindType: "colour", Reading: "#93c5fd", Exposed: true },
      ],
      Layers: [
        {
          Key: "mat-glass-coat", Name: "Hydrophobic outer film", Kind: "Coat", Category: "Coat",
          Blend: "Normal", Opacity: 100, Visible: true, Locked: false, Parent: null,
          Channels: { coat: true, coatRoughness: true, coatIor: true },
          ChannelSpecs: {
            coat: { Source: "direct", Reading: 65 },
            coatRoughness: { Source: "direct", Reading: 3 },
            coatIor: { Source: "direct", Reading: 1.46 },
          },
          Mask: null,
        },
        {
          Key: "mat-glass-vol", Name: "Silicate refractive body", Kind: "Volume", Category: "Volume",
          Blend: "Normal", Opacity: 100, Visible: true, Locked: false, Parent: null,
          Channels: { colour: true, roughness: true, ior: true, transmission: true, thickness: true, attenuationColour: true },
          ChannelSpecs: {
            colour: { Source: "direct", Reading: "#e2f1ff" },
            roughness: { Source: "direct", Reading: 4 },
            ior: { Source: "direct", Reading: 1.52, VariableId: "var-ior" },
            transmission: { Source: "direct", Reading: 94 },
            thickness: { Source: "direct", Reading: 8 },
            attenuationColour: { Source: "direct", Reading: "#93c5fd", VariableId: "var-tint" },
          },
          Mask: null,
        },
      ],
    };
  }

  return {
    Generators: [GenFlake, GenBreakup],
    Variables: [
      { Id: "var-primary-tint", Name: "Primary finish tint", KindType: "colour", Reading: Piece?.Swatch || "#1e4fa3", Exposed: true },
      { Id: "var-coat-gloss", Name: "Clearcoat roughness", KindType: "scalar", Reading: 6, Min: 0, Max: 45, Step: 1, Unit: "%", Exposed: true },
      { Id: "var-flake-density", Name: "Flake sparkle density", KindType: "scalar", Reading: Vehicle ? 58 : 12, Min: 0, Max: 100, Step: 1, Unit: "%", Exposed: true },
    ],
    Layers: [
      {
        Key: "mat-clearcoat", Name: "Dielectric polyurethane coat", Kind: "Coat", Category: "Coat",
        Blend: "Normal", Opacity: 100, Visible: true, Locked: false, Parent: null,
        Channels: { coat: true, coatRoughness: true, coatIor: true, coatNormal: true },
        ChannelSpecs: {
          coat: { Source: "direct", Reading: Vehicle ? 92 : 28 },
          coatRoughness: { Source: "direct", Reading: 6, VariableId: "var-coat-gloss" },
          coatIor: { Source: "direct", Reading: 1.52 },
          coatNormal: { Source: "field", GeneratorId: "gen-breakup-2", Reading: 10 },
        },
        Mask: null,
      },
      {
        Key: "mat-flakes", Name: "Suspended metallic flake layer", Kind: "Flakes", Category: "Flakes",
        Blend: "Normal", Opacity: Vehicle ? 85 : 35, Visible: Vehicle, Locked: false, Parent: null,
        Channels: { colour: true, roughness: true, metallic: true, flakeDensity: true, flakeTilt: true },
        ChannelSpecs: {
          colour: { Source: "field", GeneratorId: "gen-flake-1", Reading: "#60a5fa" },
          roughness: { Source: "direct", Reading: 18 },
          metallic: { Source: "direct", Reading: 92 },
          flakeDensity: { Source: "direct", Reading: 58, VariableId: "var-flake-density" },
          flakeTilt: { Source: "direct", Reading: 22 },
        },
        Mask: null,
      },
      {
        Key: "mat-detail", Name: "Micro-roughness breakup", Kind: "Detail", Category: "Detail",
        Blend: "Overlay", Opacity: 42, Visible: true, Locked: false, Parent: null,
        Channels: { roughness: true, microNormal: true },
        ChannelSpecs: {
          roughness: { Source: "field", GeneratorId: "gen-breakup-2", Reading: 34 },
          microNormal: { Source: "field", GeneratorId: "gen-breakup-2", Reading: 28 },
        },
        Mask: { Mode: "Noise", Threshold: 48, Softness: 32, Frequency: 6, Seed: 19, Invert: false },
      },
      {
        Key: "mat-surface", Name: "Primary pigment surface", Kind: "Surface", Category: "Surface",
        Blend: "Normal", Opacity: 100, Visible: true, Locked: false, Parent: null,
        Channels: { colour: true, roughness: true, metallic: true, specular: true, ior: true, normal: true, occlusion: true },
        ChannelSpecs: {
          colour: { Source: "direct", Reading: Piece?.Swatch || "#1e4fa3", VariableId: "var-primary-tint" },
          roughness: { Source: "direct", Reading: Vehicle ? 26 : 58 },
          metallic: { Source: "direct", Reading: Vehicle ? 52 : 18 },
          specular: { Source: "direct", Reading: 55 },
          ior: { Source: "direct", Reading: 1.5 },
          normal: { Source: "direct", Reading: 100 },
          occlusion: { Source: "direct", Reading: 100 },
        },
        Mask: null,
      },
    ],
  };
}

export function SeedMaterialStack(Piece, SlotKey = "slot-0")
{
  return SeedMaterialDocument(Piece, SlotKey).Layers;
}

export function SeedPaintStack(Piece)
{
  const SurfaceTint = Piece?.Swatch || "#1d3c78";
  const Vehicle = (Piece?.Category || Piece?.Type || "Vehicle") === "Vehicle";
  return [
    {
      Key: "pl-weather-group", Name: Vehicle ? "Weathering · road grime" : "Surface weathering", Kind: "Folder",
      Blend: "Pass Through", Opacity: 90, Visible: true, Locked: false, Expanded: true, Parent: null,
      Channels: { colour: true, roughness: true, metallic: false, height: true, normal: false, ao: false, coat: false, emissive: false },
      Mask: null,
    },
    {
      Key: "pl-dust", Name: Vehicle ? "Lower sill mud splatter" : "Crevice dust", Kind: "Generator",
      Blend: "Normal", Opacity: 62, Visible: true, Locked: false, Parent: "pl-weather-group",
      FillColour: "#5b4838", Roughness: 88, Metallic: 0, Height: 14, Coat: 0, Tiling: 2.5, Triplanar: true,
      GeneratorType: "Dirt · splashes", Balance: 46, Contrast: 58, Grunge: 42,
      Channels: { colour: true, roughness: true, metallic: false, height: true, normal: false, ao: false, coat: false, emissive: false },
      Mask: { Mode: "Generator", Generator: "Occlusion · dirt", Balance: 48, Contrast: 60, Blur: 2, Invert: false, Strokes: 4 },
    },
    {
      Key: "pl-chip", Name: "Stone-chip edge wear", Kind: "Generator",
      Blend: "Normal", Opacity: 74, Visible: true, Locked: false, Parent: "pl-weather-group",
      FillColour: "#cbd5e1", Roughness: 34, Metallic: 85, Height: -18, Coat: 0, Tiling: 4, Triplanar: true,
      GeneratorType: "Edge wear", Balance: 38, Contrast: 72, Grunge: 35,
      Channels: { colour: true, roughness: true, metallic: true, height: true, normal: false, ao: false, coat: false, emissive: false },
      Mask: { Mode: "Generator", Generator: "Curvature", Balance: 42, Contrast: 74, Blur: 1, Invert: false, Strokes: 2 },
    },
    {
      Key: "pl-stripes", Name: Vehicle ? "Hand-painted rally stripes" : "Accent brushwork", Kind: "Paint",
      Blend: "Normal", Opacity: 100, Visible: true, Locked: false, Parent: null,
      FillColour: "#f8fafc", SecondaryColour: "#ef4444", Roughness: 22, Metallic: 0, Height: 6, Coat: 75, Tiling: 1, Triplanar: false,
      StrokeCount: 19, BrushUsed: "Chisel flat",
      Channels: { colour: true, roughness: true, metallic: false, height: true, normal: false, ao: false, coat: true, emissive: false },
      Mask: { Mode: "Coverage", Generator: "None", Balance: 50, Contrast: 50, Blur: 0, Invert: false, Strokes: 7 },
    },
    {
      Key: "pl-decal", Name: Vehicle ? "Sponsor wing decal" : "Warning stencil", Kind: "Decal",
      Blend: "Normal", Opacity: 95, Visible: true, Locked: false, Parent: null,
      FillColour: "#f59e0b", SecondaryColour: "#111827", Roughness: 28, Metallic: 10, Height: 10, Coat: 50,
      Projection: "Tangent planar", DecalScale: 85, DecalAngle: -4, DepthLimit: 55,
      Channels: { colour: true, roughness: true, metallic: false, height: true, normal: true, ao: false, coat: false, emissive: false },
      Mask: null,
    },
    {
      Key: "pl-substrate", Name: Vehicle ? "Linked OpenPBR finish" : "Primer fill", Kind: "Material",
      Blend: "Normal", Opacity: 100, Visible: true, Locked: false, Parent: null,
      MaterialPreset: Vehicle ? "Body finish · slot 0" : "Structural steel · slot 0",
      FillColour: SurfaceTint, SecondaryColour: "#0f172a", Roughness: 18, Metallic: Vehicle ? 68 : 42, Height: 0, Coat: Vehicle ? 88 : 10, Tiling: 1, Triplanar: false,
      Channels: { colour: true, roughness: true, metallic: true, height: false, normal: true, ao: true, coat: true, emissive: false },
      Mask: null,
    },
  ];
}

export function SeedPatternStack(Piece)
{
  const Vehicle = (Piece?.Category || Piece?.Type || "Vehicle") === "Vehicle";
  return [
    {
      Key: "pat-group", Name: Vehicle ? "Quilted bolster motif" : "Modular surface motifs", Kind: "Folder",
      Blend: "Pass Through", Opacity: 100, Visible: true, Locked: false, Expanded: true, Parent: null,
      Channels: { colour: true, roughness: true, metallic: false, height: true, normal: true, ao: true, coat: false, emissive: false },
    },
    {
      Key: "pat-echo", Name: Vehicle ? "Diamond top-stitch grid" : "Stepped chevron band", Kind: "Motif",
      Blend: "Normal", Opacity: 94, Visible: true, Locked: false, Parent: "pat-group",
      Motif: Vehicle ? "diamond" : "chevron",
      PosX: 60, PosY: 60, WidthPx: 86, HeightPx: 86, Rotation: 0, Scale: 84,
      FillEnabled: !Vehicle, FillSource: { Mode: "solid", Colour: "#3b82f6", Angle: 45, Stops: [{ Offset: 0, Colour: "#3b82f6" }, { Offset: 100, Colour: "#1d4ed8" }] },
      FillColour: Vehicle ? "transparent" : "#3b82f6",
      StrokeEnabled: true, StrokeColour: "#93c5fd", StrokeThickness: 2.2, LineCap: "round", LineJoin: "round",
      StrokeSource: { Mode: "solid", Colour: "#93c5fd" },
      Sides: 6, StarPoints: 6, InnerRadius: 46, CornerRadius: 6, ArcStart: 0, ArcSweep: 240, ArcClosure: "open",
      Modifiers: [
        { Id: "mod-grid-1", Type: "array-grid", Enabled: true, Layout: Vehicle ? "Hex" : "Grid", Columns: 2, Rows: 2, Offset: 50 },
      ],
      StitchSpec: { Enabled: Vehicle, Style: "Running", Length: 6, Gap: 4, Colour: "#dbeafe" },
      FinishKey: "cotton", Roughness: 54, Metallic: 0, Relief: 68, NormalStrength: 110,
      Channels: { colour: true, roughness: true, metallic: false, height: true, normal: true, ao: true, coat: false, emissive: false },
      Mask: null,
    },
    {
      Key: "pat-center-star", Name: "Perforated centre Pip", Kind: "Motif",
      Blend: "Normal", Opacity: 88, Visible: true, Locked: false, Parent: "pat-group",
      Motif: "ring",
      PosX: 60, PosY: 60, WidthPx: 30, HeightPx: 30, Rotation: 0, Scale: 36,
      FillEnabled: true, FillColour: "#0f172a", FillSource: { Mode: "radial", Colour: "#0f172a", Stops: [{ Offset: 0, Colour: "#090b10" }, { Offset: 100, Colour: "#334155" }] },
      StrokeEnabled: true, StrokeColour: "#60a5fa", StrokeThickness: 1.6, LineCap: "round", LineJoin: "round",
      Modifiers: [
        { Id: "mod-grid-2", Type: "array-grid", Enabled: true, Layout: "Hex", Columns: 2, Rows: 2, Offset: 50 },
      ],
      FinishKey: "rubber", Roughness: 62, Metallic: 12, Relief: -42, NormalStrength: 100,
      Channels: { colour: true, roughness: true, metallic: false, height: true, normal: true, ao: true, coat: false, emissive: false },
      Mask: null,
    },
    {
      Key: "pat-loom", Name: Vehicle ? "2/2 Twill loom draft" : "Basketweave loom draft", Kind: "Weave",
      Blend: "Normal", Opacity: 100, Visible: true, Locked: false, Parent: null,
      PosX: 60, PosY: 60, WidthPx: 120, HeightPx: 120, Rotation: 0, Scale: 100,
      LoomMatrix: Vehicle ? LoomDraftSeeds.Twill2x2.Matrix : LoomDraftSeeds.Basket4x4.Matrix,
      WarpColour: "#1f2633", WeftColour: "#121722", YarnWidth: 84, CrimpShadow: 46,
      FillColour: "#1f2633", SecondaryColour: "#121722", StrokeColour: "#334155", StrokeThickness: 1.5,
      Modifiers: [],
      FinishKey: "wool", Roughness: 34, Metallic: 20, Relief: 54, NormalStrength: 120,
      Channels: { colour: true, roughness: true, metallic: true, height: true, normal: true, ao: true, coat: true, emissive: false },
      Mask: null,
    },
  ];
}

export function SeedStampStack(Piece)
{
  const Vehicle = (Piece?.Category || Piece?.Type || "Vehicle") === "Vehicle";
  return [
    {
      Key: "st-group", Name: Vehicle ? "Door competition graphic" : "Inspection stencil", Kind: "Folder",
      Blend: "Pass Through", Opacity: 100, Visible: true, Locked: false, Expanded: true, Parent: null,
      Channels: { colour: true, roughness: true, metallic: false, height: true, normal: true, ao: false, coat: true, emissive: false },
    },
    {
      Key: "st-num", Name: Vehicle ? "Multi-run race number" : "Bay identifier", Kind: "Text",
      Blend: "Normal", Opacity: 100, Visible: true, Locked: false, Parent: "st-group",
      StampText: Vehicle ? "74" : "B·04", Font: "DM Sans", FontSize: 52, Tracking: 2, ArcBend: 0,
      TextRuns: Vehicle
        ? [
          { Id: "tr-1", Text: "74", Font: "DM Sans", Size: 50, Weight: 800, Colour: "#0f172a" },
        ]
        : [
          { Id: "tr-1", Text: "BAY ", Font: "Monospace", Size: 18, Weight: 600, Colour: "#93c5fd" },
          { Id: "tr-2", Text: "04", Font: "DM Sans", Size: 38, Weight: 800, Colour: "#f8fafc" },
        ],
      Shape: "None", FillColour: "#0f172a", StrokeColour: "#3b82f6", StrokeThickness: 1.2,
      OffsetX: 0, OffsetY: 8, WidthPx: 92, HeightPx: 54, Rotation: 0, Scale: 100,
      Modifiers: [],
      Projection: "Tangent planar", PlaceU: 52, PlaceV: 48, GrazingLimit: 68, Feather: 2,
      Emboss: 18, Roughness: 24, Metallic: 0,
      Channels: { colour: true, roughness: true, metallic: false, height: true, normal: true, ao: false, coat: true, emissive: false },
      Mask: null,
    },
    {
      Key: "st-header", Name: Vehicle ? "Category header banner" : "Caution bar", Kind: "Text",
      Blend: "Normal", Opacity: 96, Visible: true, Locked: false, Parent: "st-group",
      StampText: Vehicle ? "GT · PRO" : "CAUTION", Font: "Monospace", FontSize: 13, Tracking: 3, ArcBend: 0,
      TextRuns: [
        { Id: "tr-h1", Text: Vehicle ? "GT · PRO" : "CAUTION", Font: "Monospace", Size: 13, Weight: 700, Colour: "#f8fafc" },
      ],
      Shape: "roundedRect", FillColour: "#2563eb", StrokeColour: "#93c5fd", StrokeThickness: 1.5, CornerRadius: 6,
      OffsetX: 0, OffsetY: -32, WidthPx: 78, HeightPx: 22, Rotation: 0, Scale: 96,
      Modifiers: [],
      Projection: "Tangent planar", PlaceU: 52, PlaceV: 34, GrazingLimit: 68, Feather: 1,
      Emboss: 10, Roughness: 30, Metallic: 0,
      Channels: { colour: true, roughness: true, metallic: false, height: true, normal: false, ao: false, coat: true, emissive: false },
      Mask: null,
    },
    {
      Key: "st-bolts", Name: "Perimeter fastener ring", Kind: "Vector",
      Blend: "Normal", Opacity: 90, Visible: true, Locked: false, Parent: "st-group",
      Shape: "hexagon", Motif: "hexagon",
      FillEnabled: true, FillColour: "#cbd5e1", StrokeEnabled: true, StrokeColour: "#475569", StrokeThickness: 1.5,
      OffsetX: 0, OffsetY: 0, WidthPx: 14, HeightPx: 14, Rotation: 0, Scale: 18,
      Modifiers: [
        { Id: "st-mod-rad", Type: "array-radial", Enabled: true, Count: 8, Radius: 46, Rings: 1, RotateCopies: true, StartAngle: 22.5, Sweep: 360 },
      ],
      Projection: "Tangent planar", PlaceU: 52, PlaceV: 48, GrazingLimit: 68, Feather: 1,
      Emboss: 26, Roughness: 20, Metallic: 90,
      Channels: { colour: true, roughness: true, metallic: true, height: true, normal: true, ao: true, coat: false, emissive: false },
      Mask: null,
    },
    {
      Key: "st-plate", Name: "Backed vector plate", Kind: "Vector",
      Blend: "Normal", Opacity: 100, Visible: true, Locked: false, Parent: null,
      Shape: Vehicle ? "circle" : "hexagon", Motif: Vehicle ? "circle" : "hexagon",
      FillEnabled: true,
      FillColour: Vehicle ? "#f8fafc" : "#1e293b",
      FillSource: {
        Mode: "linear",
        Angle: 135,
        Colour: Vehicle ? "#f8fafc" : "#1e293b",
        Stops: Vehicle
          ? [{ Offset: 0, Colour: "#ffffff" }, { Offset: 100, Colour: "#dbeafe" }]
          : [{ Offset: 0, Colour: "#273449" }, { Offset: 100, Colour: "#0f172a" }],
      },
      StrokeEnabled: true, StrokeColour: "#1e293b", StrokeThickness: 5, CornerRadius: 14,
      OffsetX: 0, OffsetY: 0, WidthPx: 104, HeightPx: 104, Rotation: 0, Scale: 96,
      Modifiers: [],
      Projection: "Tangent planar", PlaceU: 52, PlaceV: 48, GrazingLimit: 68, Feather: 2,
      Emboss: 12, Roughness: 26, Metallic: 8,
      Channels: { colour: true, roughness: true, metallic: false, height: true, normal: true, ao: true, coat: true, emissive: false },
      Mask: { Mode: "Noise", Threshold: 18, Softness: 30, Frequency: 8, Seed: 14, Invert: false },
    },
  ];
}

// ============================================================================
//  PARAMETRIC PRIMITIVE + SPLINE + LOOM + MODIFIER SVG SYNTHESIS
// ============================================================================

function RegularPolygonPoints(Sides, Radius = 44, PhaseDeg = -90, Cx = 60, Cy = 60)
{
  const Count = Math.max(3, Math.min(24, Math.round(Sides || 6)));
  const Out = [];
  for (let Index = 0; Index < Count; Index++)
  {
    const Angle = ((PhaseDeg + (360 * Index) / Count) * Math.PI) / 180;
    Out.push(`${(Cx + Math.cos(Angle) * Radius).toFixed(1)},${(Cy + Math.sin(Angle) * Radius).toFixed(1)}`);
  }
  return Out.join(" ");
}

function StarPolygonPoints(Points, OuterR = 46, InnerRatio = 0.45, Cx = 60, Cy = 60)
{
  const Count = Math.max(3, Math.min(20, Math.round(Points || 5)));
  const InnerR = OuterR * Math.max(0.1, Math.min(0.92, InnerRatio));
  const Out = [];
  for (let Index = 0; Index < Count * 2; Index++)
  {
    const Radius = Index % 2 === 0 ? OuterR : InnerR;
    const Angle = ((-90 + (180 * Index) / Count) * Math.PI) / 180;
    Out.push(`${(Cx + Math.cos(Angle) * Radius).toFixed(1)},${(Cy + Math.sin(Angle) * Radius).toFixed(1)}`);
  }
  return Out.join(" ");
}

function ConstructArcPath(StartDeg = 0, SweepDeg = 240, Closure = "open", Radius = 42, Cx = 60, Cy = 60)
{
  const ClampedSweep = Math.max(-359.5, Math.min(359.5, Number(SweepDeg || 220)));
  const A0 = ((StartDeg - 90) * Math.PI) / 180;
  const A1 = ((StartDeg + ClampedSweep - 90) * Math.PI) / 180;
  const X0 = Cx + Math.cos(A0) * Radius;
  const Y0 = Cy + Math.sin(A0) * Radius;
  const X1 = Cx + Math.cos(A1) * Radius;
  const Y1 = Cy + Math.sin(A1) * Radius;
  const LargeArc = Math.abs(ClampedSweep) > 180 ? 1 : 0;
  const SweepDir = ClampedSweep >= 0 ? 1 : 0;
  const Core = `M ${X0.toFixed(1)} ${Y0.toFixed(1)} A ${Radius} ${Radius} 0 ${LargeArc} ${SweepDir} ${X1.toFixed(1)} ${Y1.toFixed(1)}`;
  if (Closure === "pie") return `${Core} L ${Cx} ${Cy} Z`;
  if (Closure === "chord") return `${Core} Z`;
  return Core;
}

function ConstructSplinePathFromVertices(Vertices = [], Closed = false, Smoothness = 50)
{
  if (!Array.isArray(Vertices) || Vertices.length < 2) return "M 20 60 L 100 60";
  const Tension = Math.max(0, Math.min(1, (Smoothness ?? 50) / 100)) * 0.28;
  const Pts = Vertices.map((V) => ({ X: Number(V.X ?? 60), Y: Number(V.Y ?? 60), Smooth: V.Smooth !== false }));
  let D = `M ${Pts[0].X.toFixed(1)} ${Pts[0].Y.toFixed(1)}`;
  const Total = Closed ? Pts.length : Pts.length - 1;
  for (let Index = 0; Index < Total; Index++)
  {
    const P0 = Pts[(Index - 1 + Pts.length) % Pts.length];
    const P1 = Pts[Index];
    const P2 = Pts[(Index + 1) % Pts.length];
    const P3 = Pts[(Index + 2) % Pts.length];
    if (!P1.Smooth && !P2.Smooth)
    {
      D += ` L ${P2.X.toFixed(1)} ${P2.Y.toFixed(1)}`;
    }
    else
    {
      const C1x = P1.X + (P2.X - (Closed || Index > 0 ? P0.X : P1.X)) * Tension;
      const C1y = P1.Y + (P2.Y - (Closed || Index > 0 ? P0.Y : P1.Y)) * Tension;
      const C2x = P2.X - ((Closed || Index + 2 < Pts.length ? P3.X : P2.X) - P1.X) * Tension;
      const C2y = P2.Y - ((Closed || Index + 2 < Pts.length ? P3.Y : P2.Y) - P1.Y) * Tension;
      D += ` C ${C1x.toFixed(1)} ${C1y.toFixed(1)}, ${C2x.toFixed(1)} ${C2y.toFixed(1)}, ${P2.X.toFixed(1)} ${P2.Y.toFixed(1)}`;
    }
  }
  if (Closed) D += " Z";
  return D;
}

function NormalizeShapeKey(RawShape)
{
  if (!RawShape || RawShape === "None") return "none";
  const Lower = String(RawShape).trim();
  const Map = {
    Circle: "circle",
    Rectangle: "roundedRect",
    Square: "square",
    Hexagon: "hexagon",
    Triangle: "triangle",
    Star: "star",
    Diamond: "diamond",
    Chevron: "chevron",
    Ring: "ring",
    twill: "square",
    perforated: "hexagon",
    herringbone: "chevron",
  };
  return Map[Lower] || Lower;
}

function DetHash(Seed, Index)
{
  let H = Math.imul((Seed | 0) + 17, 374761393) + Math.imul((Index | 0) + 1, 668265263);
  H = Math.imul(H ^ (H >>> 13), 1274126177);
  return ((H ^ (H >>> 16)) >>> 0) / 4294967295;
}

// Expands non-destructive modifiers into positioned/scaled/rotated/tinted copy descriptors in 120×120 tile coordinates!
function ExpandModifierInstances(Layer)
{
  let Instances = [{ X: Number(Layer.PosX ?? (60 + Number(Layer.OffsetX ?? 0) * 0.5)), Y: Number(Layer.PosY ?? (60 + Number(Layer.OffsetY ?? 0) * 0.5)), ScaleMul: 1, RotAdd: 0, TintOverride: null }];

  const LegacyRadial = Layer.ArrayMode === "Radial" && (!Layer.Modifiers || Layer.Modifiers.length === 0);
  const ActiveModifiers = [
    ...(Layer.Modifiers || []).filter((M) => M && M.Enabled !== false),
    ...(LegacyRadial ? [{ Type: "array-radial", Count: Layer.ArrayCount || 8, Radius: 36, Rings: 1, RotateCopies: true, StartAngle: 0, Sweep: 360 }] : []),
  ];

  for (const Mod of ActiveModifiers)
  {
    if (Mod.Type === "array-grid")
    {
      const Cols = Math.max(1, Math.min(6, Number(Mod.Columns || 2)));
      const Rows = Math.max(1, Math.min(6, Number(Mod.Rows || 2)));
      const Layout = Mod.Layout || "Grid";
      const Next = [];
      for (let R = 0; R < Rows; R++)
      {
        for (let C = 0; C < Cols; C++)
        {
          let ShiftX = 0;
          let ShiftY = 0;
          if ((Layout === "Brick" || Layout === "Hex") && (R % 2 === 1)) ShiftX = 0.5;
          if (Layout === "HalfDrop" && (C % 2 === 1)) ShiftY = 0.5;
          const CellX = (((C + 0.5 + ShiftX) % Cols) / Cols) * 120;
          const CellY = (((R + 0.5 + ShiftY) % Rows) / Rows) * 120;
          Next.push({
            X: CellX,
            Y: CellY,
            ScaleMul: 1 / Math.max(Cols, Rows) * 1.35,
            RotAdd: 0,
            TintOverride: null,
          });
        }
      }
      Instances = Next;
    }
    else if (Mod.Type === "array-radial")
    {
      const Count = Math.max(2, Math.min(24, Number(Mod.Count || 8)));
      const Rings = Math.max(1, Math.min(4, Number(Mod.Rings || 1)));
      const Radius = Number(Mod.Radius ?? 34);
      const Start = Number(Mod.StartAngle ?? 0);
      const Sweep = Number(Mod.Sweep ?? 360);
      const Next = [];
      for (let Ring = 0; Ring < Rings; Ring++)
      {
        const RDist = Radius * ((Ring + 1) / Rings);
        for (let At = 0; At < Count; At++)
        {
          const Deg = Start + (Sweep * At) / (Math.abs(Sweep) >= 359 ? Count : Math.max(1, Count - 1));
          const Rad = ((Deg - 90) * Math.PI) / 180;
          Next.push({
            X: 60 + Math.cos(Rad) * RDist,
            Y: 60 + Math.sin(Rad) * RDist,
            ScaleMul: Rings > 1 ? 0.85 : 1,
            RotAdd: Mod.RotateCopies !== false ? Deg : 0,
            TintOverride: null,
          });
        }
      }
      Instances = Next;
    }
    else if (Mod.Type === "mirror")
    {
      const Axis = Mod.Axis || "Quad4";
      const Next = [];
      for (const Inst of Instances)
      {
        Next.push(Inst);
        if (Axis === "X" || Axis === "Quad4" || Axis === "Kaleido8")
          Next.push({ ...Inst, X: 120 - Inst.X, RotAdd: -Inst.RotAdd });
        if (Axis === "Y" || Axis === "Quad4" || Axis === "Kaleido8")
          Next.push({ ...Inst, Y: 120 - Inst.Y, RotAdd: 180 - Inst.RotAdd });
        if (Axis === "Quad4" || Axis === "Kaleido8")
          Next.push({ ...Inst, X: 120 - Inst.X, Y: 120 - Inst.Y, RotAdd: Inst.RotAdd + 180 });
      }
      Instances = Next.slice(0, 48);
    }
    else if (Mod.Type === "inset-echo")
    {
      const Copies = Math.max(2, Math.min(6, Number(Mod.Copies || 3)));
      const Step = Number(Mod.InsetStep ?? 18) / 100;
      const Next = [];
      for (const Inst of Instances)
      {
        for (let CopyIdx = 0; CopyIdx < Copies; CopyIdx++)
        {
          Next.push({
            ...Inst,
            ScaleMul: Math.max(0.18, Inst.ScaleMul * (1 - CopyIdx * Step)),
            TintOverride: CopyIdx % 2 === 1 && Mod.AlternateColour ? Mod.AlternateColour : Inst.TintOverride,
          });
        }
      }
      Instances = Next.slice(0, 48);
    }
    else if (Mod.Type === "noise-scale")
    {
      const MinS = Number(Mod.MinScale ?? 65) / 100;
      const MaxS = Number(Mod.MaxScale ?? 120) / 100;
      const Seed = Number(Mod.Seed ?? 19);
      Instances = Instances.map((Inst, Idx) =>
      {
        const H = DetHash(Seed, Idx);
        return {
          ...Inst,
          ScaleMul: Inst.ScaleMul * (MinS + (MaxS - MinS) * H),
          TintOverride: H > 0.58 && Mod.TintTarget ? Mod.TintTarget : Inst.TintOverride,
        };
      });
    }
    else if (Mod.Type === "noise-jitter")
    {
      const PosJ = Number(Mod.PosJitter ?? 8);
      const RotJ = Number(Mod.RotJitter ?? 18);
      const Drop = Number(Mod.Dropout ?? 0) / 100;
      const Seed = Number(Mod.Seed ?? 41);
      Instances = Instances.filter((_, Idx) => DetHash(Seed + 7, Idx) >= Drop).map((Inst, Idx) => ({
        ...Inst,
        X: Inst.X + (DetHash(Seed + 13, Idx) - 0.5) * PosJ * 2,
        Y: Inst.Y + (DetHash(Seed + 29, Idx) - 0.5) * PosJ * 2,
        RotAdd: Inst.RotAdd + (DetHash(Seed + 53, Idx) - 0.5) * RotJ * 2,
      }));
    }
    else if (Mod.Type === "warp")
    {
      const Amp = Number(Mod.Amplitude ?? 10);
      const Freq = Number(Mod.Frequency ?? 2);
      Instances = Instances.map((Inst) => ({
        ...Inst,
        X: Inst.X + Math.sin((Inst.Y / 120) * Math.PI * 2 * Freq) * Amp * 0.45,
        Y: Inst.Y + Math.cos((Inst.X / 120) * Math.PI * 2 * Freq) * Amp * 0.45,
      }));
    }
  }

  return Instances.length ? Instances : [{ X: 60, Y: 60, ScaleMul: 1, RotAdd: 0, TintOverride: null }];
}

function ResolveChannelPaint(Layer, RawColour, ChannelView = "composite")
{
  if (ChannelView === "composite" || ChannelView === "colour") return RawColour;
  if (ChannelView === "roughness")
  {
    const V = Math.round(((Layer.Roughness ?? 45) / 100) * 255);
    return `rgb(${V},${V},${V})`;
  }
  if (ChannelView === "metallic")
  {
    const V = Math.round(((Layer.Metallic ?? 0) / 100) * 255);
    return `rgb(${V},${V},${V})`;
  }
  if (ChannelView === "height")
  {
    const H = Number(Layer.Relief ?? Layer.Emboss ?? 0);
    const V = Math.max(0, Math.min(255, Math.round(128 + H * 1.2)));
    return `rgb(${V},${V},${V})`;
  }
  if (ChannelView === "normal")
  {
    const H = Number(Layer.Relief ?? Layer.Emboss ?? 25) / 100;
    const R = Math.round(128 + H * 52);
    const G = Math.round(128 - H * 48);
    return `rgb(${R},${G},245)`;
  }
  if (ChannelView === "ao")
  {
    const H = Math.abs(Number(Layer.Relief ?? Layer.Emboss ?? 30));
    const V = Math.max(70, Math.round(240 - H * 1.3));
    return `rgb(${V},${V},${V})`;
  }
  if (ChannelView === "opacity")
  {
    const V = Math.round(((Layer.Opacity ?? 100) / 100) * 255);
    return `rgb(${V},${V},${V})`;
  }
  return RawColour;
}

function RenderPrimitiveGeometry(ShapeKey, Layer, FillPaint, StrokePaint, StrokeW)
{
  const Cap = Layer.LineCap || "round";
  const Join = Layer.LineJoin || "round";
  const Dash = Layer.StrokeDash ? "5 3.5" : Layer.StitchSpec?.Enabled ? `${Layer.StitchSpec.Length || 6} ${Layer.StitchSpec.Gap || 4}` : undefined;
  const EffectiveStroke = Layer.StitchSpec?.Enabled ? (Layer.StitchSpec.Colour || StrokePaint) : StrokePaint;

  switch (ShapeKey)
  {
    case "none":
      return null;
    case "circle":
      return <circle cx="60" cy="60" r="42" fill={FillPaint} stroke={EffectiveStroke} strokeWidth={StrokeW} strokeDasharray={Dash} />;
    case "ring":
      return (
        <>
          <circle cx="60" cy="60" r="42" fill="none" stroke={FillPaint === "none" ? EffectiveStroke : FillPaint} strokeWidth={Math.max(6, StrokeW * 4.2)} />
          <circle cx="60" cy="60" r="42" fill="none" stroke={EffectiveStroke} strokeWidth={StrokeW} strokeDasharray={Dash} />
        </>
      );
    case "square":
      return <rect x="18" y="18" width="84" height="84" fill={FillPaint} stroke={EffectiveStroke} strokeWidth={StrokeW} strokeLinejoin={Join} strokeDasharray={Dash} />;
    case "roundedRect":
      return <rect x="16" y="20" width="88" height="80" rx={Layer.CornerRadius ?? 12} fill={FillPaint} stroke={EffectiveStroke} strokeWidth={StrokeW} strokeDasharray={Dash} />;
    case "polygon":
      return <polygon points={RegularPolygonPoints(Layer.Sides || 5, 44)} fill={FillPaint} stroke={EffectiveStroke} strokeWidth={StrokeW} strokeLinejoin={Join} strokeDasharray={Dash} />;
    case "hexagon":
      return <polygon points={RegularPolygonPoints(6, 44, -90)} fill={FillPaint} stroke={EffectiveStroke} strokeWidth={StrokeW} strokeLinejoin={Join} strokeDasharray={Dash} />;
    case "triangle":
      return <polygon points="60,14 104,96 16,96" fill={FillPaint} stroke={EffectiveStroke} strokeWidth={StrokeW} strokeLinejoin={Join} strokeDasharray={Dash} />;
    case "diamond":
      return <polygon points="60,12 104,60 60,108 16,60" fill={FillPaint} stroke={EffectiveStroke} strokeWidth={StrokeW} strokeLinejoin={Join} strokeDasharray={Dash} />;
    case "star":
      return <polygon points={StarPolygonPoints(Layer.StarPoints || Layer.Sides || 5, 45, (Layer.InnerRadius ?? 45) / 100)} fill={FillPaint} stroke={EffectiveStroke} strokeWidth={StrokeW} strokeLinejoin={Join} strokeDasharray={Dash} />;
    case "arc":
      return <path d={ConstructArcPath(Layer.ArcStart ?? 0, Layer.ArcSweep ?? 240, Layer.ArcClosure || "open", 40)} fill={Layer.ArcClosure === "open" ? "none" : FillPaint} stroke={EffectiveStroke} strokeWidth={Math.max(2, StrokeW * 1.6)} strokeLinecap={Cap} strokeDasharray={Dash} />;
    case "cross":
      return <path d="M46,16 H74 V46 H104 V74 H74 V104 H46 V74 H16 V46 H46 Z" fill={FillPaint} stroke={EffectiveStroke} strokeWidth={StrokeW} strokeLinejoin={Join} strokeDasharray={Dash} />;
    case "chevron":
      return <path d="M16,78 L60,30 L104,78 L90,92 L60,60 L30,92 Z" fill={FillPaint === "none" ? EffectiveStroke : FillPaint} stroke={EffectiveStroke} strokeWidth={StrokeW} strokeLinejoin={Join} strokeDasharray={Dash} />;
    case "stripe":
      return <rect x="10" y="44" width="100" height="32" rx={Layer.CornerRadius ?? 4} fill={FillPaint} stroke={EffectiveStroke} strokeWidth={StrokeW} strokeDasharray={Dash} />;
    case "teardrop":
      return <path d="M60,14 C82,42 96,60 96,76 A36,36 0 1,1 24,76 C24,60 38,42 60,14 Z" fill={FillPaint} stroke={EffectiveStroke} strokeWidth={StrokeW} strokeDasharray={Dash} />;
    case "leaf":
      return (
        <>
          <path d="M60,12 C94,30 98,78 60,108 C22,78 26,30 60,12 Z" fill={FillPaint} stroke={EffectiveStroke} strokeWidth={StrokeW} strokeDasharray={Dash} />
          <line x1="60" y1="22" x2="60" y2="98" stroke={EffectiveStroke} strokeWidth={Math.max(1, StrokeW * 0.8)} />
        </>
      );
    case "flower":
      return (
        <g>
          {[0, 60, 120, 180, 240, 300].map((Deg) => (
            <ellipse key={Deg} cx="60" cy="34" rx="13" ry="22" fill={FillPaint} stroke={EffectiveStroke} strokeWidth={StrokeW * 0.85} transform={`rotate(${Deg} 60 60)`} />
          ))}
          <circle cx="60" cy="60" r="12" fill={EffectiveStroke} />
        </g>
      );
    case "gear":
      return (
        <g>
          <polygon points={StarPolygonPoints(10, 46, 0.78)} fill={FillPaint} stroke={EffectiveStroke} strokeWidth={StrokeW} strokeLinejoin="bevel" />
          <circle cx="60" cy="60" r="15" fill="#0d1017" stroke={EffectiveStroke} strokeWidth={StrokeW} />
        </g>
      );
    case "line":
      return <line x1="16" y1="60" x2="104" y2="60" stroke={EffectiveStroke} strokeWidth={Math.max(2, StrokeW * 2)} strokeLinecap={Cap} strokeDasharray={Dash} />;
    default:
      return <circle cx="60" cy="60" r="40" fill={FillPaint} stroke={EffectiveStroke} strokeWidth={StrokeW} />;
  }
}

function RenderSingleVectorLayer(Layer, DefPrefix, ChannelView = "composite")
{
  if (!Layer || Layer.Visible === false || Layer.Kind === "Folder") return null;
  const Opacity = Math.max(0, Math.min(1, Number(Layer.Opacity ?? 100) / 100));
  const MaskPenalty = Layer.Mask ? Math.max(0.28, 1 - (Layer.Mask.Threshold ?? 25) * 0.004) : 1;

  // 1. Loom Weave layer: renders real N×N warp-over-weft / weft-over-warp interlaced yarns!
  if (Layer.Kind === "Weave")
  {
    const Matrix = Array.isArray(Layer.LoomMatrix) && Layer.LoomMatrix.length ? Layer.LoomMatrix : LoomDraftSeeds.Twill2x2.Matrix;
    const Rows = Matrix.length;
    const Cols = Matrix[0]?.length || Rows;
    const CellW = 120 / Cols;
    const CellH = 120 / Rows;
    const YarnFrac = Math.max(0.45, Math.min(0.96, Number(Layer.YarnWidth ?? 84) / 100));
    const WarpPaint = ResolveChannelPaint(Layer, Layer.WarpColour || Layer.FillColour || "#232b3a", ChannelView);
    const WeftPaint = ResolveChannelPaint({ ...Layer, Relief: (Layer.Relief ?? 50) * 0.7 }, Layer.WeftColour || Layer.SecondaryColour || "#131822", ChannelView);
    const CrimpAlpha = Math.max(0, Math.min(0.65, Number(Layer.CrimpShadow ?? 45) / 100));

    return (
      <g key={Layer.Key} opacity={Opacity * MaskPenalty}>
        <rect width="120" height="120" fill="#090b10" />
        {Matrix.map((RowCells, R) =>
          RowCells.map((WarpOver, C) =>
          {
            const X = C * CellW;
            const Y = R * CellH;
            const WPad = (CellW * (1 - YarnFrac)) / 2;
            const HPad = (CellH * (1 - YarnFrac)) / 2;
            return WarpOver ? (
              <g key={`${R}-${C}`}>
                <rect x={X} y={Y + HPad} width={CellW} height={CellH * YarnFrac} fill={WeftPaint} opacity={1 - CrimpAlpha * 0.5} />
                <rect x={X + WPad} y={Y} width={CellW * YarnFrac} height={CellH} rx="1.6" fill={WarpPaint} stroke="#00000055" strokeWidth="0.6" />
              </g>
            ) : (
              <g key={`${R}-${C}`}>
                <rect x={X + WPad} y={Y} width={CellW * YarnFrac} height={CellH} fill={WarpPaint} opacity={1 - CrimpAlpha * 0.5} />
                <rect x={X} y={Y + HPad} width={CellW} height={CellH * YarnFrac} rx="1.6" fill={WeftPaint} stroke="#00000055" strokeWidth="0.6" />
              </g>
            );
          }),
        )}
      </g>
    );
  }

  // 2. Full-tile 2D Gradient / Point-Field layer
  if (Layer.Kind === "Gradient")
  {
    const GradId = `${DefPrefix}-grad-${Layer.Key}`;
    const Source = Layer.FillSource || { Mode: "point", Points: [{ X: 30, Y: 32, Radius: 56, Colour: "#3b82f6" }, { X: 86, Y: 82, Radius: 62, Colour: "#0f172a" }] };
    if (Source.Mode === "point" && Array.isArray(Source.Points))
    {
      return (
        <g key={Layer.Key} opacity={Opacity * MaskPenalty}>
          <rect width="120" height="120" fill={ResolveChannelPaint(Layer, Source.Colour || "#0d111a", ChannelView)} />
          {Source.Points.map((Pt, Idx) =>
          {
            const Pid = `${GradId}-pt-${Idx}`;
            return (
              <g key={Pid}>
                <defs>
                  <radialGradient id={Pid} cx={`${Pt.X ?? 50}%`} cy={`${Pt.Y ?? 50}%`} r={`${Pt.Radius ?? 55}%`}>
                    <stop offset="0%" stopColor={ResolveChannelPaint(Layer, Pt.Colour || "#3b82f6", ChannelView)} stopOpacity="0.95" />
                    <stop offset="100%" stopColor={ResolveChannelPaint(Layer, Pt.Colour || "#3b82f6", ChannelView)} stopOpacity="0" />
                  </radialGradient>
                </defs>
                <rect width="120" height="120" fill={`url(#${Pid})`} />
              </g>
            );
          })}
        </g>
      );
    }
  }

  // Resolve Fill & Stroke sources (Solid / Linear / Radial / 2D Point)
  const FillDefId = `${DefPrefix}-fill-${Layer.Key}`;
  const StrokeDefId = `${DefPrefix}-stroke-${Layer.Key}`;
  const FillSrc = Layer.FillSource;
  const StrokeSrc = Layer.StrokeSource;
  const FillDisabled = Layer.FillEnabled === false || Layer.FillColour === "transparent";
  const StrokeDisabled = Layer.StrokeEnabled === false || Number(Layer.StrokeThickness ?? 2) <= 0;
  const RawFill = FillDisabled ? "none" : ResolveChannelPaint(Layer, FillSrc?.Colour || Layer.FillColour || "#3b82f6", ChannelView);
  const RawStroke = StrokeDisabled ? "none" : ResolveChannelPaint(Layer, StrokeSrc?.Colour || Layer.StrokeColour || "#dbeafe", ChannelView);

  const UseFillGrad = !FillDisabled && ChannelView === "composite" && FillSrc && (FillSrc.Mode === "linear" || FillSrc.Mode === "radial") && Array.isArray(FillSrc.Stops) && FillSrc.Stops.length >= 2;
  const UseStrokeGrad = !StrokeDisabled && ChannelView === "composite" && StrokeSrc && (StrokeSrc.Mode === "linear" || StrokeSrc.Mode === "radial") && Array.isArray(StrokeSrc.Stops) && StrokeSrc.Stops.length >= 2;
  const FillPaint = UseFillGrad ? `url(#${FillDefId})` : RawFill;
  const StrokePaint = UseStrokeGrad ? `url(#${StrokeDefId})` : RawStroke;
  const StrokeW = StrokeDisabled ? 0 : Math.max(0.4, Number(Layer.StrokeThickness ?? 2));
  const BaseScale = Math.max(0.12, Number(Layer.Scale ?? 100) / 100);
  const BaseRot = Number(Layer.Rotation ?? 0);

  const Instances = ExpandModifierInstances(Layer);

  return (
    <g key={Layer.Key} opacity={Opacity * MaskPenalty}>
      {(UseFillGrad || UseStrokeGrad) && (
        <defs>
          {UseFillGrad && FillSrc.Mode === "linear" && (
            <linearGradient id={FillDefId} gradientTransform={`rotate(${FillSrc.Angle ?? 45} 0.5 0.5)`}>
              {FillSrc.Stops.map((St, At) => <stop key={At} offset={`${St.Offset ?? 0}%`} stopColor={St.Colour || "#3b82f6"} />)}
            </linearGradient>
          )}
          {UseFillGrad && FillSrc.Mode === "radial" && (
            <radialGradient id={FillDefId} cx="50%" cy="50%" r="55%">
              {FillSrc.Stops.map((St, At) => <stop key={At} offset={`${St.Offset ?? 0}%`} stopColor={St.Colour || "#3b82f6"} />)}
            </radialGradient>
          )}
          {UseStrokeGrad && (
            <linearGradient id={StrokeDefId} gradientTransform={`rotate(${StrokeSrc.Angle ?? 0} 0.5 0.5)`}>
              {StrokeSrc.Stops.map((St, At) => <stop key={At} offset={`${St.Offset ?? 0}%`} stopColor={St.Colour || "#dbeafe"} />)}
            </linearGradient>
          )}
        </defs>
      )}

      {Instances.map((Inst, At) =>
      {
        const InstFill = Inst.TintOverride && ChannelView === "composite" && FillPaint !== "none" ? Inst.TintOverride : FillPaint;
        const Transform = `translate(${Inst.X.toFixed(1)} ${Inst.Y.toFixed(1)}) rotate(${(BaseRot + Inst.RotAdd).toFixed(1)}) scale(${(BaseScale * Inst.ScaleMul).toFixed(3)}) translate(-60 -60)`;

        if (Layer.Kind === "Path")
        {
          const D = Layer.PathData || ConstructSplinePathFromVertices(Layer.CurveVertices, Layer.ClosedPath, Layer.Smoothness ?? 50);
          return (
            <g key={At} transform={Transform}>
              <path d={D} fill={Layer.ClosedPath ? InstFill : "none"} stroke={StrokePaint === "none" ? InstFill : StrokePaint} strokeWidth={Math.max(1.2, StrokeW)} strokeLinecap={Layer.LineCap || "round"} strokeLinejoin={Layer.LineJoin || "round"} />
            </g>
          );
        }

        if (Layer.Kind === "SVG" && Layer.SvgMarkup)
        {
          const Encoded = `data:image/svg+xml;utf8,${encodeURIComponent(Layer.SvgMarkup)}`;
          return (
            <g key={At} transform={Transform}>
              <image href={Encoded} x="14" y="14" width="92" height="92" preserveAspectRatio="xMidYMid meet" />
            </g>
          );
        }

        if (Layer.Kind === "Text")
        {
          const BackingShape = NormalizeShapeKey(Layer.Shape);
          const Runs = Array.isArray(Layer.TextRuns) && Layer.TextRuns.length
            ? Layer.TextRuns
            : [{ Id: "r0", Text: Layer.StampText ?? "74", Font: Layer.Font || "DM Sans", Size: Layer.FontSize || 38, Weight: 800, Colour: Layer.SecondaryColour || "#f8fafc" }];
          const Bend = Number(Layer.ArcBend ?? 0);
          const ArcId = `${DefPrefix}-txtarc-${Layer.Key}-${At}`;

          return (
            <g key={At} transform={Transform}>
              {BackingShape !== "none" && RenderPrimitiveGeometry(BackingShape, Layer, InstFill, StrokePaint, StrokeW)}
              {Bend !== 0 && (
                <defs>
                  <path id={ArcId} d={`M 14 ${64 + Bend * 0.25} Q 60 ${60 - Bend * 0.75} 106 ${64 + Bend * 0.25}`} />
                </defs>
              )}
              <text
                x={Bend !== 0 ? undefined : "60"}
                y={Bend !== 0 ? undefined : "64"}
                textAnchor="middle"
                dominantBaseline="middle"
                letterSpacing={Layer.Tracking ?? 1}
              >
                {Bend !== 0 ? (
                  <textPath href={`#${ArcId}`} startOffset="50%">
                    {Runs.map((Run, RIdx) => (
                      <tspan
                        key={Run.Id || RIdx}
                        fill={ResolveChannelPaint(Layer, Run.Colour || "#f8fafc", ChannelView)}
                        fontFamily={Run.Font === "Monospace" ? "monospace" : "sans-serif"}
                        fontSize={Math.max(8, Math.min(54, Number(Run.Size || 28) * 0.56))}
                        fontWeight={Run.Weight || 700}
                      >
                        {Run.Text}
                      </tspan>
                    ))}
                  </textPath>
                ) : (
                  Runs.map((Run, RIdx) => (
                    <tspan
                      key={Run.Id || RIdx}
                      fill={ResolveChannelPaint(Layer, Run.Colour || "#f8fafc", ChannelView)}
                      fontFamily={Run.Font === "Monospace" ? "monospace" : "sans-serif"}
                      fontSize={Math.max(8, Math.min(56, Number(Run.Size || 28) * 0.58))}
                      fontWeight={Run.Weight || 700}
                    >
                      {Run.Text}
                    </tspan>
                  ))
                )}
              </text>
            </g>
          );
        }

        const ShapeKey = NormalizeShapeKey(Layer.Motif || Layer.Shape || "circle");
        return (
          <g key={At} transform={Transform}>
            {RenderPrimitiveGeometry(ShapeKey, Layer, InstFill, StrokePaint, StrokeW)}
          </g>
        );
      })}
    </g>
  );
}

// 36×36 (or custom size) live thumbnail for Material / Paint / Pattern / Stamp layers and masks.
export function LayerSwatch({ WorkspaceKey, Layer, Generators = [], MaskView = false, Size = 36 })
{
  if (MaskView && Layer?.Mask)
  {
    const Inv = Layer.Mask.Invert;
    const Bal = Layer.Mask.Threshold ?? Layer.Mask.Balance ?? 50;
    return (
      <svg className="ls-thumb-svg" width={Size} height={Size} viewBox="0 0 36 36" aria-hidden="true">
        <defs>
          <linearGradient id={"mg-" + Layer.Key} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={Inv ? "#18181b" : "#f4f4f5"} />
            <stop offset={Bal + "%"} stopColor="#71717a" />
            <stop offset="100%" stopColor={Inv ? "#f4f4f5" : "#18181b"} />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="8" fill={`url(#mg-${Layer.Key})`} />
        <circle cx="18" cy="18" r="9" fill="none" stroke="#ffffff55" strokeWidth="1.5" strokeDasharray="2 2" />
      </svg>
    );
  }

  if (Layer?.Kind === "Folder")
  {
    return (
      <span className="ls-thumb-folder" style={{ width: Size, height: Size }}>
        <Folder size={Math.round(Size * 0.48)} strokeWidth={1.6} />
      </span>
    );
  }

  if (WorkspaceKey === "Material")
  {
    const ColSpec = Layer?.ChannelSpecs?.colour || {};
    const LinkedGen = Generators.find((G) => G.Id === (ColSpec.GeneratorId || Layer?.ChannelSpecs?.roughness?.GeneratorId));
    if (LinkedGen && (Layer?.Kind === "Detail" || ColSpec.Source === "field"))
    {
      const Url = ConstructFieldRasterUrl(LinkedGen, 36, false);
      return <img className="ls-thumb-svg" src={Url} alt="" width={Size} height={Size} style={{ borderRadius: 7 }} />;
    }
    const Tint = ColSpec.Reading || Layer?.ChannelSpecs?.attenuationColour?.Reading || Layer?.ChannelSpecs?.sheenColour?.Reading || (Layer?.Kind === "Coat" ? "#dbeafe" : "#3b82f6");
    const Rough = Number(Layer?.ChannelSpecs?.roughness?.Reading ?? Layer?.ChannelSpecs?.coatRoughness?.Reading ?? 24);
    const SpecSize = Math.max(18, 62 - Rough * 0.45);
    return (
      <svg className="ls-thumb-svg" width={Size} height={Size} viewBox="0 0 36 36" aria-hidden="true">
        <rect width="36" height="36" rx="8" fill="#101216" />
        <defs>
          <radialGradient id={"mth-" + Layer.Key} cx="34%" cy="30%" r="66%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity={Layer?.Kind === "Coat" ? "0.95" : "0.78"} />
            <stop offset={`${SpecSize}%`} stopColor={Tint} />
            <stop offset="100%" stopColor="#07090e" />
          </radialGradient>
        </defs>
        <circle cx="18" cy="18" r="13" fill={`url(#mth-${Layer.Key})`} stroke="#ffffff1f" strokeWidth="0.8" />
        {Layer?.Kind === "Flakes" && (
          <>
            <circle cx="13" cy="15" r="1.2" fill="#e0f2fe" />
            <circle cx="21" cy="14" r="1" fill="#93c5fd" />
            <circle cx="17" cy="22" r="1.3" fill="#dbeafe" />
            <circle cx="23" cy="20" r="0.9" fill="#ffffff" />
          </>
        )}
      </svg>
    );
  }

  if (WorkspaceKey === "Pattern")
    return <PatternMotifSvg Layers={[Layer]} Repeat={1} Size={Size} Rounded />;

  if (WorkspaceKey === "Stamp")
    return <StampGraphicSvg Layers={[Layer]} Backdrop="#181b22" Size={Size} Rounded />;

  // Paint layer swatch
  const C1 = Layer?.FillColour || "#3b82f6";
  const C2 = Layer?.SecondaryColour || "#111827";
  const Category = Layer?.Kind || "Paint";
  return (
    <svg className="ls-thumb-svg" width={Size} height={Size} viewBox="0 0 36 36" aria-hidden="true">
      <rect width="36" height="36" rx="8" fill="#151515" />
      <path d="M0 0h18v18H0zM18 18h18v18H18z" fill="#1e1e1e" />
      {Category === "Material" && (
        <>
          <defs>
            <radialGradient id={"mat-" + Layer.Key} cx="35%" cy="30%" r="65%">
              <stop offset="0%" stopColor="#ffffffcc" />
              <stop offset="32%" stopColor={C1} />
              <stop offset="100%" stopColor="#090d16" />
            </radialGradient>
          </defs>
          <circle cx="18" cy="18" r="13" fill={`url(#mat-${Layer.Key})`} />
        </>
      )}
      {Category === "Paint" && <path d="M6 25 C 12 11, 22 27, 30 11" fill="none" stroke={C1} strokeWidth="6.5" strokeLinecap="round" />}
      {Category === "Generator" && (
        <>
          <rect x="3" y="3" width="30" height="30" rx="6" fill={C1} fillOpacity="0.32" />
          <path d="M4 26 L12 18 L19 23 L28 11 L32 15 L32 32 L4 32 Z" fill={C1} fillOpacity="0.88" />
        </>
      )}
      {Category === "Decal" && (
        <>
          <rect x="6" y="9" width="24" height="18" rx="4" fill={C1} stroke={C2} strokeWidth="2" transform="rotate(-6 18 18)" />
          <line x1="10" y1="18" x2="26" y2="18" stroke="#fff" strokeWidth="2" transform="rotate(-6 18 18)" />
        </>
      )}
      {Category === "Fill" && <rect x="3" y="3" width="30" height="30" rx="6" fill={C1} />}
      {Category === "Filter" && (
        <>
          <rect x="3" y="3" width="30" height="30" rx="6" fill="#0d0f15" stroke={C1} strokeWidth="1.4" />
          <path d="M5 31 L31 5 L31 31 Z" fill={C1} fillOpacity="0.42" />
          <path d="M7 27 Q 17 25 18 18 T 29 9" fill="none" stroke="#f8fafc" strokeWidth="2.1" strokeLinecap="round" />
        </>
      )}
      {Category === "Text" && (
        <>
          <rect x="3" y="3" width="30" height="30" rx="6" fill="#101218" stroke={C1} strokeWidth="1.5" />
          <text x="18" y="22.5" textAnchor="middle" fill={C1} fontSize="13" fontWeight="700" fontFamily="sans-serif">
            {(Layer?.StampText || "Aa").slice(0, 3)}
          </text>
        </>
      )}
    </svg>
  );
}

// Live seamless SVG tile renderer for Pattern stacks (composites all visible layers bottom -> top, with 1×1 or N×N repeat & channel inspection!).
export function PatternMotifSvg({
  Motif,
  Layers,
  Ground = null,
  Repeat = 1,
  Size = 188,
  Rounded = false,
  ChannelView = "composite",
})
{
  const Stack = Array.isArray(Layers) && Layers.length ? Layers : (Motif ? [Motif] : [SeedPatternStack(null)[1]]);
  const BottomToTop = [...Stack].filter((L) => L && L.Visible !== false && L.Kind !== "Folder").reverse();
  const GroundFill = ChannelView === "roughness"
    ? "#7a7a7a"
    : ChannelView === "metallic"
      ? "#141414"
      : ChannelView === "normal"
        ? "#8080ff"
        : ChannelView === "height"
          ? "#808080"
          : (Ground?.Colour || Stack[Stack.length - 1]?.SecondaryColour || "#10141d");

  const PatId = `ptile-${Stack[0]?.Key || "p"}-${Repeat}-${Size}-${ChannelView}`;
  const Cell = 120 / Math.max(1, Repeat);

  return (
    <svg
      className={"psp-svg" + (Rounded ? " rounded" : "")}
      width={Size}
      height={Size}
      viewBox="0 0 120 120"
      aria-label="Pattern seamless tile preview"
    >
      <defs>
        <pattern id={PatId} width={Cell} height={Cell} patternUnits="userSpaceOnUse">
          <svg width={Cell} height={Cell} viewBox="0 0 120 120">
            <rect width="120" height="120" fill={GroundFill} />
            {BottomToTop.map((Layer) => RenderSingleVectorLayer(Layer, PatId, ChannelView))}
          </svg>
        </pattern>
      </defs>
      <rect width="120" height="120" rx={Rounded ? 22 : 6} fill={`url(#${PatId})`} />
      {Repeat > 1 && (
        <g stroke="#ffffff1c" strokeWidth="0.6" strokeDasharray="2 2">
          {Array.from({ length: Repeat - 1 }, (_, At) =>
          {
            const Pos = ((At + 1) * 120) / Repeat;
            return (
              <React.Fragment key={At}>
                <line x1={Pos} y1="0" x2={Pos} y2="120" />
                <line x1="0" y1={Pos} x2="120" y2={Pos} />
              </React.Fragment>
            );
          })}
        </g>
      )}
    </svg>
  );
}

// Live composite SVG preview for Stamp decal component stacks (supports transparent checkerboard, multi-run text, vectors, paths, SVG & channel inspection).
export function StampGraphicSvg({ Layers = [], Backdrop = "#181d28", Size = 188, Rounded = false, ChannelView = "composite" })
{
  const Ordered = [...Layers].filter((Each) => Each && Each.Visible !== false && Each.Kind !== "Folder").reverse();
  const DefPrefix = `st-${Ordered[0]?.Key || "s"}-${Size}-${ChannelView}`;
  const BgFill = ChannelView === "normal"
    ? "#8080ff"
    : ChannelView === "height"
      ? "#808080"
      : ChannelView === "roughness"
        ? "#666666"
        : ChannelView === "metallic"
          ? "#0f0f0f"
          : Backdrop;

  return (
    <svg
      className={"psp-svg" + (Rounded ? " rounded" : "")}
      width={Size}
      height={Size}
      viewBox="0 0 120 120"
      aria-label="Stamp decal preview"
    >
      <defs>
        <pattern id={`${DefPrefix}-chk`} width="12" height="12" patternUnits="userSpaceOnUse">
          <rect width="12" height="12" fill="#13151a" />
          <path d="M0 0h6v6H0zM6 6h6v6H6z" fill="#1c1f26" />
        </pattern>
      </defs>
      <rect width="120" height="120" rx={Rounded ? 22 : 8} fill={ChannelView === "composite" ? `url(#${DefPrefix}-chk)` : BgFill} />
      {ChannelView === "composite" && Backdrop && Backdrop !== "transparent" && (
        <rect width="120" height="120" rx={Rounded ? 22 : 8} fill={Backdrop} fillOpacity="0.58" />
      )}
      {Ordered.map((Layer) => RenderSingleVectorLayer(Layer, DefPrefix, ChannelView))}
    </svg>
  );
}
