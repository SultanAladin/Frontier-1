//============================================================================================================================================
//                                                        PATTERNSTAMPPREVIEW.JSX
//============================================================================================================================================
// 🧩 Live SVG/procedural thumbnails, hero previews and default layer stacks for Texture paint, Pattern and Stamp workspaces.

import React from "react";
import { Folder } from "lucide-react";

export const BlendModes = ["Normal", "Pass Through", "Multiply", "Screen", "Overlay", "Soft Light", "Linear Dodge"];

export const SurfaceChannelDefs = [
  { Key: "colour", Label: "Base colour", Short: "Col" },
  { Key: "roughness", Label: "Roughness", Short: "Rgh" },
  { Key: "metallic", Label: "Metallic", Short: "Met" },
  { Key: "height", Label: "Height", Short: "Hgt" },
  { Key: "normal", Label: "Normal", Short: "Nrm" },
  { Key: "ao", Label: "Occlusion", Short: "AO" },
  { Key: "coat", Label: "Clear coat", Short: "Coat" },
  { Key: "emissive", Label: "Emissive", Short: "Ems" },
];

export const PatternTemplates = [
  {
    Key: "carbon-twill", Name: "Carbon twill 2×2", Group: "Automotive", Motif: "twill",
    FillColour: "#252b36", SecondaryColour: "#13171e", StrokeColour: "#3f4a5c", StrokeThickness: 2,
    Weave: "Carbon twill", Scale: 100, Rotation: 0, Sides: 4, Symmetry: "Mirror 4-way", Roughness: 28, Relief: 58,
  },
  {
    Key: "alcantara-perf", Name: "Perforated Alcantara", Group: "Automotive", Motif: "perforated",
    FillColour: "#1f2228", SecondaryColour: "#0c0d10", StrokeColour: "#3b82f6", StrokeThickness: 1.5,
    Weave: "Perforated leather", Scale: 90, Rotation: 0, Sides: 6, Symmetry: "Hexagonal", Roughness: 76, Relief: 45,
  },
  {
    Key: "ndebele-step", Name: "Stepped chevron", Group: "Heritage", Motif: "chevron",
    FillColour: "#e05a2b", SecondaryColour: "#182438", StrokeColour: "#f4f1ea", StrokeThickness: 4,
    Weave: "Plain weave", Scale: 100, Rotation: 0, Sides: 4, Symmetry: "Mirror 4-way", Roughness: 62, Relief: 35,
  },
  {
    Key: "rosette-star", Name: "Twelve-point rosette", Group: "Geometric", Motif: "star",
    FillColour: "#3b82f6", SecondaryColour: "#141d2e", StrokeColour: "#dbeafe", StrokeThickness: 2.5,
    Weave: "Satin", Scale: 95, Rotation: 15, Sides: 8, Symmetry: "Radial 8", Roughness: 38, Relief: 40,
  },
  {
    Key: "herringbone", Name: "Herringbone weave", Group: "Textile", Motif: "herringbone",
    FillColour: "#3d4654", SecondaryColour: "#1b2028", StrokeColour: "#64748b", StrokeThickness: 3,
    Weave: "Herringbone", Scale: 100, Rotation: 0, Sides: 4, Symmetry: "None", Roughness: 68, Relief: 64,
  },
  {
    Key: "saddle-stitch", Name: "Double diamond stitch", Group: "Automotive", Motif: "diamond",
    FillColour: "#241d19", SecondaryColour: "#171210", StrokeColour: "#d97706", StrokeThickness: 2.5,
    Weave: "Contrast stitch", Scale: 100, Rotation: 0, Sides: 4, Symmetry: "Mirror 4-way", Roughness: 52, Relief: 72,
  },
];

export const StampTemplates = [
  {
    Key: "door-number", Name: "Door roundel 74", Kind: "Text", StampText: "74", Font: "DM Sans", FontSize: 64,
    FillColour: "#f8fafc", SecondaryColour: "#111827", StrokeColour: "#3b82f6", StrokeThickness: 5,
    Shape: "Circle", Opacity: 100, Rotation: 0, Scale: 100, Emboss: 18,
  },
  {
    Key: "tow-chevron", Name: "Tow hook chevron", Kind: "Vector", StampText: "TOW", Font: "DM Sans", FontSize: 24,
    FillColour: "#ef4444", SecondaryColour: "#18181b", StrokeColour: "#fafafa", StrokeThickness: 4,
    Shape: "Triangle", Opacity: 100, Rotation: 0, Scale: 92, Emboss: 8,
  },
  {
    Key: "class-crest", Name: "Hexagon scrutineer badge", Kind: "SVG", StampText: "FIA·R2", Font: "Monospace", FontSize: 22,
    FillColour: "#f59e0b", SecondaryColour: "#18181b", StrokeColour: "#fef3c7", StrokeThickness: 3.5,
    Shape: "Hexagon", Opacity: 100, Rotation: 0, Scale: 95, Emboss: 30,
  },
  {
    Key: "bolt-ring", Name: "Radial bolt flange", Kind: "Vector", StampText: "", Font: "DM Sans", FontSize: 20,
    FillColour: "#94a3b8", SecondaryColour: "#1e293b", StrokeColour: "#cbd5e1", StrokeThickness: 3,
    Shape: "Star", ArrayMode: "Radial", ArrayCount: 8, Opacity: 100, Rotation: 0, Scale: 88, Emboss: -35,
  },
];

// Seeds a TextureStudio-style layer stack for Texture paint on a given piece.
export function SeedPaintStack(Piece)
{
  const BaseTint = Piece?.Swatch || "#1d3c78";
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
      Key: "pl-base", Name: Vehicle ? "Metallic clearcoat base" : "Primer fill", Kind: "Material",
      Blend: "Normal", Opacity: 100, Visible: true, Locked: false, Parent: null,
      MaterialPreset: Vehicle ? "Car paint · cobalt" : "Brushed structural steel",
      FillColour: BaseTint, SecondaryColour: "#0f172a", Roughness: 18, Metallic: Vehicle ? 68 : 42, Height: 0, Coat: Vehicle ? 88 : 10, Tiling: 1, Triplanar: false,
      Channels: { colour: true, roughness: true, metallic: true, height: false, normal: true, ao: true, coat: true, emissive: false },
      Mask: null,
    },
  ];
}

// Seeds a Pattern motif layer stack.
export function SeedPatternStack(Piece)
{
  const Vehicle = (Piece?.Category || Piece?.Type || "Vehicle") === "Vehicle";
  return [
    {
      Key: "pat-group", Name: Vehicle ? "Bolster stitch · accent" : "Border trim", Kind: "Folder",
      Blend: "Pass Through", Opacity: 100, Visible: true, Locked: false, Expanded: true, Parent: null,
      Channels: { colour: true, roughness: true, metallic: false, height: true, normal: true, ao: false, coat: false, emissive: false },
    },
    {
      Key: "pat-stitch", Name: "Contrast top-stitch", Kind: "Stitch",
      Blend: "Normal", Opacity: 95, Visible: true, Locked: false, Parent: "pat-group",
      Motif: "diamond", FillColour: "transparent", SecondaryColour: "#18181b", StrokeColour: "#3b82f6", StrokeThickness: 2.5,
      CornerRadius: 6, Rotation: 0, Scale: 100, Sides: 4, Symmetry: "Mirror 4-way",
      Weave: "Contrast stitch", Lattice: "Square", TileRes: "2048", Roughness: 54, Metallic: 0, Relief: 72,
      Channels: { colour: true, roughness: true, metallic: false, height: true, normal: true, ao: false, coat: false, emissive: false },
      Mask: null,
    },
    {
      Key: "pat-motif", Name: Vehicle ? "Quilted hexagon crest" : "Chevron kerb motif", Kind: "Motif",
      Blend: "Normal", Opacity: 88, Visible: true, Locked: false, Parent: "pat-group",
      Motif: Vehicle ? "perforated" : "chevron",
      FillColour: Vehicle ? "#262d3b" : "#e05a2b", SecondaryColour: "#141821", StrokeColour: "#93c5fd", StrokeThickness: 2,
      CornerRadius: 8, Rotation: 0, Scale: 92, Sides: 6, Symmetry: "Hexagonal",
      Weave: Vehicle ? "Perforated leather" : "Plain weave", Lattice: "Hexagonal", TileRes: "2048", Roughness: 60, Metallic: 12, Relief: 48,
      Channels: { colour: true, roughness: true, metallic: false, height: true, normal: true, ao: true, coat: false, emissive: false },
      Mask: null,
    },
    {
      Key: "pat-weave", Name: Vehicle ? "Carbon 2×2 twill base" : "Heavy canvas weave", Kind: "Weave",
      Blend: "Normal", Opacity: 100, Visible: true, Locked: false, Parent: null,
      Motif: "twill", FillColour: "#1e2430", SecondaryColour: "#11151c", StrokeColour: "#364152", StrokeThickness: 2,
      CornerRadius: 2, Rotation: 0, Scale: 100, Sides: 4, Symmetry: "Mirror 4-way",
      Weave: "Carbon twill", Lattice: "Square", TileRes: "2048", Roughness: 30, Metallic: 25, Relief: 58,
      Channels: { colour: true, roughness: true, metallic: true, height: true, normal: true, ao: true, coat: true, emissive: false },
      Mask: null,
    },
  ];
}

// Seeds a Stamp component stack.
export function SeedStampStack(Piece)
{
  const Vehicle = (Piece?.Category || Piece?.Type || "Vehicle") === "Vehicle";
  return [
    {
      Key: "st-group", Name: Vehicle ? "Door competition roundel" : "Safety plate", Kind: "Folder",
      Blend: "Pass Through", Opacity: 100, Visible: true, Locked: false, Expanded: true, Parent: null,
      Channels: { colour: true, roughness: true, metallic: false, height: true, normal: true, ao: false, coat: true, emissive: false },
    },
    {
      Key: "st-num", Name: Vehicle ? "Race number 74" : "Bay code B-04", Kind: "Text",
      Blend: "Normal", Opacity: 100, Visible: true, Locked: false, Parent: "st-group",
      StampText: Vehicle ? "74" : "B·04", Font: "DM Sans", FontSize: 64, Tracking: 2,
      Shape: "None", FillColour: "#111827", SecondaryColour: "#3b82f6", StrokeColour: "#3b82f6", StrokeThickness: 2,
      CornerRadius: 4, Rotation: 0, Scale: 100, OffsetX: 0, OffsetY: 4,
      ArrayMode: "Single", ArrayCount: 1, ArraySpacing: 48,
      Projection: "Tangent planar", PlaceU: 52, PlaceV: 48, Feather: 2, Emboss: 18, Roughness: 24, Metallic: 0,
      Channels: { colour: true, roughness: true, metallic: false, height: true, normal: true, ao: false, coat: true, emissive: false },
      Mask: null,
    },
    {
      Key: "st-class", Name: Vehicle ? "RALLY·1 header bar" : "CAUTION header", Kind: "Text",
      Blend: "Normal", Opacity: 95, Visible: true, Locked: false, Parent: "st-group",
      StampText: Vehicle ? "RALLY · 1" : "CAUTION", Font: "Monospace", FontSize: 16, Tracking: 4,
      Shape: "Rectangle", FillColour: "#3b82f6", SecondaryColour: "#f8fafc", StrokeColour: "#93c5fd", StrokeThickness: 1.5,
      CornerRadius: 6, Rotation: 0, Scale: 92, OffsetX: 0, OffsetY: -44,
      ArrayMode: "Single", ArrayCount: 1, ArraySpacing: 40,
      Projection: "Tangent planar", PlaceU: 52, PlaceV: 34, Feather: 1, Emboss: 10, Roughness: 30, Metallic: 0,
      Channels: { colour: true, roughness: true, metallic: false, height: true, normal: false, ao: false, coat: true, emissive: false },
      Mask: null,
    },
    {
      Key: "st-plate", Name: "Backed roundel disc", Kind: "Vector",
      Blend: "Normal", Opacity: 100, Visible: true, Locked: false, Parent: null,
      StampText: "", Font: "DM Sans", FontSize: 28, Tracking: 0,
      Shape: Vehicle ? "Circle" : "Hexagon", FillColour: "#f8fafc", SecondaryColour: "#e2e8f0", StrokeColour: "#1e293b", StrokeThickness: 6,
      CornerRadius: 16, Rotation: 0, Scale: 100, OffsetX: 0, OffsetY: 0,
      ArrayMode: "Single", ArrayCount: 1, ArraySpacing: 60,
      Projection: "Tangent planar", PlaceU: 52, PlaceV: 48, Feather: 2, Emboss: 14, Roughness: 26, Metallic: 5,
      Channels: { colour: true, roughness: true, metallic: false, height: true, normal: true, ao: true, coat: true, emissive: false },
      Mask: { Mode: "Coverage", Generator: "Edge wear", Balance: 24, Contrast: 55, Blur: 1, Invert: false, Strokes: 3 },
    },
  ];
}

// 36×36 (or custom size) live thumbnail for Paint / Pattern / Stamp layers and masks.
export function LayerSwatch({ WorkspaceKey, Layer, MaskView = false, Size = 36 })
{
  if (MaskView && Layer?.Mask)
  {
    const Inv = Layer.Mask.Invert;
    const Bal = Layer.Mask.Balance ?? 50;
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

  if (WorkspaceKey === "Pattern")
    return <PatternMotifSvg Motif={Layer} Repeat={1} Size={Size} Rounded />;

  if (WorkspaceKey === "Stamp")
    return <StampGraphicSvg Layers={[Layer]} Backdrop="#181b22" Size={Size} Rounded />;

  // Paint layer swatch (Paint, Generator, Material, Decal, Fill)
  const C1 = Layer?.FillColour || "#3b82f6";
  const C2 = Layer?.SecondaryColour || "#111827";
  const Kind = Layer?.Kind || "Paint";
  return (
    <svg className="ls-thumb-svg" width={Size} height={Size} viewBox="0 0 36 36" aria-hidden="true">
      <rect width="36" height="36" rx="8" fill="#151515" />
      <path d="M0 0h18v18H0zM18 18h18v18H18z" fill="#1e1e1e" />
      {Kind === "Material" && (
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
      {Kind === "Paint" && (
        <path d="M6 25 C 12 11, 22 27, 30 11" fill="none" stroke={C1} strokeWidth="6.5" strokeLinecap="round" />
      )}
      {Kind === "Generator" && (
        <>
          <rect x="3" y="3" width="30" height="30" rx="6" fill={C1} fillOpacity="0.32" />
          <path d="M4 26 L12 18 L19 23 L28 11 L32 15 L32 32 L4 32 Z" fill={C1} fillOpacity="0.88" />
        </>
      )}
      {Kind === "Decal" && (
        <>
          <rect x="6" y="9" width="24" height="18" rx="4" fill={C1} stroke={C2} strokeWidth="2" transform="rotate(-6 18 18)" />
          <line x1="10" y1="18" x2="26" y2="18" stroke="#fff" strokeWidth="2" transform="rotate(-6 18 18)" />
        </>
      )}
      {Kind === "Fill" && <rect x="3" y="3" width="30" height="30" rx="6" fill={C1} />}
      {Kind === "Text" && (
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

// Live seamless SVG tile renderer for Pattern motifs (1×1 single tile or 3×3 seamless repeat).
export function PatternMotifSvg({ Motif, Repeat = 1, Size = 188, Rounded = false })
{
  const Safe = Motif || PatternTemplates[0];
  const Fill = Safe.FillColour === "transparent" ? "none" : (Safe.FillColour || "#252b36");
  const Secondary = Safe.SecondaryColour || "#12161f";
  const Stroke = Safe.StrokeColour || "#3b82f6";
  const Width = Math.max(0.5, Number(Safe.StrokeThickness ?? 2.5));
  const Turn = Number(Safe.Rotation ?? 0);
  const Scale = Math.max(0.35, Number(Safe.Scale ?? 100) / 100);
  const Kind = Safe.Motif || "twill";
  const PatId = `tile-${Safe.Key || "p"}-${Repeat}-${Size}`;
  const Cell = Math.round(120 / Math.max(1, Repeat));

  return (
    <svg
      className={"psp-svg" + (Rounded ? " rounded" : "")}
      width={Size}
      height={Size}
      viewBox="0 0 120 120"
      aria-label={(Safe.Name || "Pattern") + " preview"}
    >
      <defs>
        <pattern id={PatId} width={Cell} height={Cell} patternUnits="userSpaceOnUse">
          <rect width={Cell} height={Cell} fill={Secondary} />
          <g transform={`translate(${Cell / 2} ${Cell / 2}) rotate(${Turn}) scale(${(Cell / 120) * Scale}) translate(-60 -60)`}>
            {Kind === "twill" && (
              <>
                <rect x="6" y="6" width="50" height="24" rx="4" fill={Fill} stroke={Stroke} strokeWidth={Width} />
                <rect x="64" y="36" width="50" height="24" rx="4" fill={Fill} stroke={Stroke} strokeWidth={Width} />
                <rect x="34" y="66" width="50" height="24" rx="4" fill={Fill} stroke={Stroke} strokeWidth={Width} />
                <rect x="6" y="94" width="50" height="20" rx="4" fill={Fill} stroke={Stroke} strokeWidth={Width} />
                <rect x="66" y="6" width="24" height="50" rx="4" fill={Fill} fillOpacity="0.7" stroke={Stroke} strokeWidth={Width * 0.8} />
              </>
            )}
            {Kind === "perforated" && (
              <>
                <polygon points="60,12 102,36 102,84 60,108 18,84 18,36" fill={Fill} stroke={Stroke} strokeWidth={Width} />
                {[[60, 36], [39, 60], [81, 60], [60, 84], [60, 60]].map(([Cx, Cy], At) => (
                  <circle key={At} cx={Cx} cy={Cy} r="7.5" fill="#090b10" stroke={Stroke} strokeWidth={Width * 0.7} />
                ))}
              </>
            )}
            {Kind === "chevron" && (
              <>
                <polyline points="8,86 60,26 112,86" fill="none" stroke={Fill === "none" ? Stroke : Fill} strokeWidth={Width * 4.2} strokeLinejoin="miter" />
                <polyline points="8,104 60,44 112,104" fill="none" stroke={Stroke} strokeWidth={Width * 2} strokeLinejoin="miter" />
                <polygon points="60,58 78,80 60,102 42,80" fill={Fill} stroke={Stroke} strokeWidth={Width} />
              </>
            )}
            {Kind === "star" && (
              <>
                <polygon
                  points="60,8 73,42 110,42 80,64 91,100 60,78 29,100 40,64 10,42 47,42"
                  fill={Fill}
                  stroke={Stroke}
                  strokeWidth={Width}
                  strokeLinejoin="round"
                />
                <circle cx="60" cy="58" r="14" fill={Secondary} stroke={Stroke} strokeWidth={Width} />
              </>
            )}
            {Kind === "herringbone" && (
              <>
                <path d="M10 35 L60 10 L110 35 M10 68 L60 43 L110 68 M10 101 L60 76 L110 101" fill="none" stroke={Fill === "none" ? Stroke : Fill} strokeWidth={Width * 3.4} strokeLinecap="square" />
                <line x1="60" y1="0" x2="60" y2="120" stroke={Stroke} strokeWidth={Width} strokeDasharray="4 4" />
              </>
            )}
            {Kind === "diamond" && (
              <>
                <polygon points="60,8 112,60 60,112 8,60" fill={Fill} stroke={Stroke} strokeWidth={Width} strokeDasharray="7 4" />
                <polygon points="60,24 96,60 60,96 24,60" fill="none" stroke={Stroke} strokeWidth={Width * 0.85} strokeDasharray="5 4" />
              </>
            )}
          </g>
        </pattern>
      </defs>
      <rect width="120" height="120" rx={Rounded ? 24 : 0} fill={`url(#${PatId})`} />
    </svg>
  );
}

function RenderStampShape(Layer, KeySuffix = "")
{
  const Shape = Layer.Shape || "Circle";
  const Fill = Layer.FillColour || "#f8fafc";
  const Stroke = Layer.StrokeColour || "#3b82f6";
  const Sw = Number(Layer.StrokeThickness ?? 3);
  const Rx = Math.min(28, Number(Layer.CornerRadius ?? 8));
  const Text = Layer.StampText ?? "";
  const TextFill = Shape !== "None" && Layer.Kind === "Text" ? (Layer.SecondaryColour || "#f8fafc") : Fill;

  return (
    <g key={(Layer.Key || "s") + KeySuffix}>
      {Shape === "Circle" && <circle cx="60" cy="60" r="44" fill={Fill} stroke={Stroke} strokeWidth={Sw} />}
      {Shape === "Rectangle" && <rect x="16" y="40" width="88" height="40" rx={Rx} fill={Fill} stroke={Stroke} strokeWidth={Sw} />}
      {Shape === "Triangle" && <polygon points="60,14 106,98 14,98" fill={Fill} stroke={Stroke} strokeWidth={Sw} strokeLinejoin="round" />}
      {Shape === "Hexagon" && <polygon points="60,12 102,36 102,84 60,108 18,84 18,36" fill={Fill} stroke={Stroke} strokeWidth={Sw} strokeLinejoin="round" />}
      {Shape === "Star" && <polygon points="60,14 72,44 104,44 78,64 88,96 60,76 32,96 42,64 16,44 48,44" fill={Fill} stroke={Stroke} strokeWidth={Sw} strokeLinejoin="round" />}
      {Text && (
        <text
          x="60"
          y="60"
          dy="0.34em"
          textAnchor="middle"
          fontFamily={Layer.Font === "Monospace" ? "ui-monospace, monospace" : "'DM Sans', system-ui, sans-serif"}
          fontWeight="700"
          fontSize={Math.max(10, Math.min(64, Number(Layer.FontSize || 44) * 0.72))}
          letterSpacing={Number(Layer.Tracking || 0) * 0.5}
          fill={TextFill}
          stroke={Shape === "None" && Sw > 0 ? Stroke : "none"}
          strokeWidth={Shape === "None" ? Math.min(3, Sw * 0.45) : 0}
        >
          {Text}
        </text>
      )}
    </g>
  );
}

// Live stacked SVG decal preview for Stamp layers (evaluates bottom-to-top just like the surface stack).
export function StampGraphicSvg({ Layers = [], Backdrop = "#1d3c78", Size = 188, Rounded = false })
{
  const Ordered = [...Layers].filter((Each) => Each && Each.Visible !== false && Each.Kind !== "Folder").reverse();
  return (
    <svg className={"psp-svg" + (Rounded ? " rounded" : "")} width={Size} height={Size} viewBox="0 0 120 120" aria-label="Stamp preview">
      <rect width="120" height="120" rx={Rounded ? 24 : 0} fill={Backdrop} />
      <path d="M0 60 H120 M60 0 V120" stroke="#ffffff12" strokeWidth="0.75" strokeDasharray="3 3" />
      {Ordered.map((Layer) =>
      {
        const Opacity = Math.max(0, Math.min(1, Number(Layer.Opacity ?? 100) / 100));
        const Scale = Math.max(0.25, Number(Layer.Scale ?? 100) / 100);
        const Turn = Number(Layer.Rotation ?? 0);
        const Ox = Number(Layer.OffsetX ?? 0) * 0.55;
        const Oy = Number(Layer.OffsetY ?? 0) * 0.55;
        const Count = Layer.ArrayMode && Layer.ArrayMode !== "Single" ? Math.max(1, Math.min(12, Number(Layer.ArrayCount || 6))) : 1;

        if (Layer.ArrayMode === "Radial" && Count > 1)
        {
          const Copies = [];
          for (let I = 0; I < Count; I++)
          {
            const Deg = (360 / Count) * I + Turn;
            Copies.push(
              <g key={I} opacity={Opacity} transform={`translate(60 60) rotate(${Deg}) translate(0 -34) scale(${Scale * 0.28}) translate(-60 -60)`}>
                {RenderStampShape(Layer, "-" + I)}
              </g>,
            );
          }
          return <g key={Layer.Key}>{Copies}</g>;
        }
        return (
          <g key={Layer.Key} opacity={Opacity} transform={`translate(${60 + Ox} ${60 + Oy}) rotate(${Turn}) scale(${Scale}) translate(-60 -60)`}>
            {RenderStampShape(Layer)}
          </g>
        );
      })}
    </svg>
  );
}
