//============================================================================================================================================
//                                                        PROCEDURALSURFACEENGINE.JS
//============================================================================================================================================
// 🧩 Deterministic procedural 2D field synthesis, OpenPBR multi-layer material resolution, and 18-output surface baker preview synthesis.

export const OpenPbrChannelGroups = [
  {
    GroupKey: "Surface",
    Caption: "Surface scattering",
    Channels: [
      { Key: "colour", Short: "Col", Label: "Surface colour", KindType: "colour", DefaultReading: "#1f4f9c" },
      { Key: "roughness", Short: "Rgh", Label: "Roughness", KindType: "scalar", Min: 0, Max: 100, Step: 1, Unit: "%", DefaultReading: 28 },
      { Key: "metallic", Short: "Met", Label: "Metallic", KindType: "scalar", Min: 0, Max: 100, Step: 1, Unit: "%", DefaultReading: 0 },
      { Key: "specular", Short: "Spc", Label: "Specular weight", KindType: "scalar", Min: 0, Max: 100, Step: 1, Unit: "%", DefaultReading: 50 },
      { Key: "specularColour", Short: "SpC", Label: "Specular tint", KindType: "colour", DefaultReading: "#ffffff" },
      { Key: "ior", Short: "IOR", Label: "Refractive IOR", KindType: "scalar", Min: 1.0, Max: 2.6, Step: 0.01, Unit: "", DefaultReading: 1.5 },
    ],
  },
  {
    GroupKey: "Relief",
    Caption: "Micro-relief & occlusion",
    Channels: [
      { Key: "normal", Short: "Nrm", Label: "Tangent normal", KindType: "scalar", Min: 0, Max: 200, Step: 1, Unit: "%", DefaultReading: 100 },
      { Key: "microNormal", Short: "mNr", Label: "Detail micro-normal", KindType: "scalar", Min: 0, Max: 200, Step: 1, Unit: "%", DefaultReading: 45 },
      { Key: "height", Short: "Hgt", Label: "Height displacement", KindType: "scalar", Min: -100, Max: 100, Step: 1, Unit: "%", DefaultReading: 0 },
      { Key: "occlusion", Short: "AO", Label: "Ambient occlusion", KindType: "scalar", Min: 0, Max: 100, Step: 1, Unit: "%", DefaultReading: 100 },
    ],
  },
  {
    GroupKey: "Coating",
    Caption: "Clearcoat & metallic flakes",
    Channels: [
      { Key: "coat", Short: "Ct", Label: "Clearcoat weight", KindType: "scalar", Min: 0, Max: 100, Step: 1, Unit: "%", DefaultReading: 0 },
      { Key: "coatRoughness", Short: "CtR", Label: "Coat roughness", KindType: "scalar", Min: 0, Max: 100, Step: 1, Unit: "%", DefaultReading: 6 },
      { Key: "coatIor", Short: "CtI", Label: "Coat IOR", KindType: "scalar", Min: 1.0, Max: 2.4, Step: 0.01, Unit: "", DefaultReading: 1.5 },
      { Key: "coatNormal", Short: "CtN", Label: "Orange-peel normal", KindType: "scalar", Min: 0, Max: 100, Step: 1, Unit: "%", DefaultReading: 8 },
      { Key: "flakeDensity", Short: "Flk", Label: "Flake density", KindType: "scalar", Min: 0, Max: 100, Step: 1, Unit: "%", DefaultReading: 45 },
      { Key: "flakeTilt", Short: "FlT", Label: "Flake tilt spread", KindType: "scalar", Min: 0, Max: 100, Step: 1, Unit: "%", DefaultReading: 22 },
    ],
  },
  {
    GroupKey: "Grazing",
    Caption: "Sheen, anisotropy & thin-film",
    Channels: [
      { Key: "sheen", Short: "Shn", Label: "Fuzz / sheen weight", KindType: "scalar", Min: 0, Max: 100, Step: 1, Unit: "%", DefaultReading: 0 },
      { Key: "sheenRoughness", Short: "ShR", Label: "Sheen roughness", KindType: "scalar", Min: 0, Max: 100, Step: 1, Unit: "%", DefaultReading: 45 },
      { Key: "sheenColour", Short: "ShC", Label: "Sheen grazing tint", KindType: "colour", DefaultReading: "#dbeafe" },
      { Key: "anisotropy", Short: "Ani", Label: "Anisotropy", KindType: "scalar", Min: 0, Max: 100, Step: 1, Unit: "%", DefaultReading: 0 },
      { Key: "anisotropyRotation", Short: "AnR", Label: "Anisotropy angle", KindType: "scalar", Min: 0, Max: 360, Step: 1, Unit: "°", DefaultReading: 0 },
      { Key: "iridescence", Short: "Iri", Label: "Thin-film weight", KindType: "scalar", Min: 0, Max: 100, Step: 1, Unit: "%", DefaultReading: 0 },
      { Key: "iridescenceThickness", Short: "IrT", Label: "Film thickness", KindType: "scalar", Min: 100, Max: 1200, Step: 10, Unit: "nm", DefaultReading: 420 },
    ],
  },
  {
    GroupKey: "Volume",
    Caption: "Transmission, subsurface & emission",
    Channels: [
      { Key: "transmission", Short: "Trn", Label: "Transmission", KindType: "scalar", Min: 0, Max: 100, Step: 1, Unit: "%", DefaultReading: 0 },
      { Key: "thickness", Short: "Thk", Label: "Volume depth", KindType: "scalar", Min: 0, Max: 100, Step: 1, Unit: "mm", DefaultReading: 12 },
      { Key: "attenuationColour", Short: "AtC", Label: "Absorption tint", KindType: "colour", DefaultReading: "#93c5fd" },
      { Key: "opacity", Short: "Opa", Label: "Cutout opacity", KindType: "scalar", Min: 0, Max: 100, Step: 1, Unit: "%", DefaultReading: 100 },
      { Key: "emissive", Short: "Emi", Label: "Emissive colour", KindType: "colour", DefaultReading: "#3b82f6" },
      { Key: "emissiveIntensity", Short: "EmI", Label: "Emission luminance", KindType: "scalar", Min: 0, Max: 100, Step: 1, Unit: "nit", DefaultReading: 0 },
    ],
  },
];

export const OpenPbrChannelList = OpenPbrChannelGroups.flatMap((Group) => Group.Channels);
export const OpenPbrChannelByKey = Object.fromEntries(OpenPbrChannelList.map((Ch) => [Ch.Key, Ch]));

export const MaterialLayerCategories = [
  { Key: "Surface", Label: "Surface body", Note: "Full OpenPBR scattering layer", DefaultChannels: ["colour", "roughness", "metallic", "specular", "ior", "normal"] },
  { Key: "Coat", Label: "Dielectric clearcoat", Note: "Transparent protective lacquer", DefaultChannels: ["coat", "coatRoughness", "coatIor", "coatNormal"] },
  { Key: "Flakes", Label: "Metallic flake field", Note: "Sparkle orientation & density", DefaultChannels: ["colour", "roughness", "metallic", "flakeDensity", "flakeTilt"] },
  { Key: "Detail", Label: "Procedural detail", Note: "Weathering, grain or breakup", DefaultChannels: ["colour", "roughness", "height", "microNormal"] },
  { Key: "Sheen", Label: "Microfibre sheen", Note: "Velvet, cloth or Alcantara nap", DefaultChannels: ["sheen", "sheenRoughness", "sheenColour", "roughness"] },
  { Key: "ThinFilm", Label: "Thin-film interference", Note: "Heat temper or soap-film shift", DefaultChannels: ["iridescence", "iridescenceThickness", "specular"] },
  { Key: "Volume", Label: "Refractive volume", Note: "Glass, resin or subsurface", DefaultChannels: ["transmission", "thickness", "attenuationColour", "ior", "roughness"] },
  { Key: "PatternOverlay", Label: "Tileable pattern link", Note: "Live Pattern workspace projection", DefaultChannels: ["colour", "roughness", "height", "normal"] },
];

export const ProceduralGeneratorProcedures = [
  { Key: "noise", Label: "Fractal noise (FBM)", Note: "Multi-octave organic cloud breakup" },
  { Key: "cells", Label: "Cellular Voronoi", Note: "Pores, leather grain, cracked stone" },
  { Key: "ridged", Label: "Ridged multifractal", Note: "Sharp veins, marble, weld seams" },
  { Key: "stripes", Label: "Directional grain", Note: "Brushed metal, wood or machined lines" },
  { Key: "scratches", Label: "Anisotropic scratches", Note: "Crisscross surface micro-scratches" },
  { Key: "rings", Label: "Concentric growth rings", Note: "Turned alloy, wood rings, ripples" },
  { Key: "checker", Label: "Precision checker", Note: "Calibration, carbon block or tile" },
  { Key: "weave", Label: "Interlaced yarn draft", Note: "Twill / plain warp & weft relief" },
  { Key: "granular", Label: "Granular deposit", Note: "Cast iron, sand, asphalt aggregate" },
  { Key: "camouflageSmooth", Label: "Organic blotch", Note: "Multi-stop smooth contoured regions" },
  { Key: "camouflagePixel", Label: "Digital grid blotch", Note: "Quantized tactical / mosaic cells" },
  { Key: "bricks", Label: "Running bond grid", Note: "Panels, pavers, staggered tiles" },
  { Key: "dimples", Label: "Hex dimple field", Note: "Perforations, knurling, grip dots" },
  { Key: "flakes", Label: "Sparkle flake cells", Note: "Randomly tilted metallic platelets" },
];

export const ChannelSourceOptions = [
  { Key: "direct", Label: "Direct" },
  { Key: "field", Label: "Procedural field" },
  { Key: "linear", Label: "Linear grad" },
  { Key: "radial", Label: "Radial grad" },
  { Key: "ramp", Label: "Colour ramp" },
  { Key: "pattern", Label: "Pattern link" },
  { Key: "texture", Label: "Texture UV" },
];

export function ConstructGeneratorEntry(Procedure = "noise", Index = 1, Overrides = {})
{
  return {
    Id: Overrides.Id || `gen-${Date.now().toString(36)}-${Index}`,
    Name: Overrides.Name || `${ProceduralGeneratorProcedures.find((P) => P.Key === Procedure)?.Label.split(" ")[0] || "Field"} ${Index}`,
    Procedure,
    Scale: Overrides.Scale ?? 6,
    Seed: Overrides.Seed ?? (Index * 37 + 11),
    Angle: Overrides.Angle ?? 0,
    Octaves: Overrides.Octaves ?? 4,
    Contrast: Overrides.Contrast ?? 58,
    Warp: Overrides.Warp ?? 14,
    Softness: Overrides.Softness ?? 35,
    Amount: Overrides.Amount ?? 85,
    Stops: Overrides.Stops || [
      { Offset: 0, Colour: "#0f172a" },
      { Offset: 52, Colour: "#3b82f6" },
      { Offset: 100, Colour: "#e2e8f0" },
    ],
  };
}

// Fast deterministic hash & 2D value/cellular noise
function Hash2D(X, Y, Seed)
{
  let H = (Math.imul(X | 0, 374761393) + Math.imul(Y | 0, 668265263) + Math.imul(Seed | 0, 1442695041)) | 0;
  H = Math.imul(H ^ (H >>> 13), 1274126177);
  return ((H ^ (H >>> 16)) >>> 0) / 4294967295;
}

function SmoothValueNoise(U, V, Seed)
{
  const X0 = Math.floor(U);
  const Y0 = Math.floor(V);
  const Fx = U - X0;
  const Fy = V - Y0;
  const Sx = Fx * Fx * (3 - 2 * Fx);
  const Sy = Fy * Fy * (3 - 2 * Fy);
  const N00 = Hash2D(X0, Y0, Seed);
  const N10 = Hash2D(X0 + 1, Y0, Seed);
  const N01 = Hash2D(X0, Y0 + 1, Seed);
  const N11 = Hash2D(X0 + 1, Y0 + 1, Seed);
  return (N00 * (1 - Sx) + N10 * Sx) * (1 - Sy) + (N01 * (1 - Sx) + N11 * Sx) * Sy;
}

function Fbm2D(U, V, Octaves, Seed)
{
  let Sum = 0;
  let Amp = 0.5;
  let Freq = 1;
  let Norm = 0;
  const Count = Math.max(1, Math.min(6, Octaves | 0));
  for (let Step = 0; Step < Count; Step++)
  {
    Sum += Amp * SmoothValueNoise(U * Freq, V * Freq, Seed + Step * 31);
    Norm += Amp;
    Freq *= 2.03;
    Amp *= 0.5;
  }
  return Sum / (Norm || 1);
}

function Voronoi2D(U, V, Seed)
{
  const Cx = Math.floor(U);
  const Cy = Math.floor(V);
  let Best = 8;
  let CellHash = 0;
  for (let Dy = -1; Dy <= 1; Dy++)
  {
    for (let Dx = -1; Dx <= 1; Dx++)
    {
      const Nx = Cx + Dx;
      const Ny = Cy + Dy;
      const Px = Nx + Hash2D(Nx, Ny, Seed);
      const Py = Ny + Hash2D(Nx, Ny, Seed + 97);
      const Dist = Math.hypot(U - Px, V - Py);
      if (Dist < Best)
      {
        Best = Dist;
        CellHash = Hash2D(Nx, Ny, Seed + 211);
      }
    }
  }
  return { Dist: Math.min(1, Best), CellHash };
}

export function SampleProceduralScalar(Gen, NormX, NormY)
{
  if (!Gen) return 0.5;
  const Scale = Math.max(0.5, Number(Gen.Scale ?? 6));
  const Seed = Number(Gen.Seed ?? 17);
  const Rad = ((Gen.Angle ?? 0) * Math.PI) / 180;
  const Cos = Math.cos(Rad);
  const Sin = Math.sin(Rad);
  const Cx = NormX - 0.5;
  const Cy = NormY - 0.5;
  let U = (Cx * Cos - Cy * Sin + 0.5) * Scale;
  let V = (Cx * Sin + Cy * Cos + 0.5) * Scale;

  const WarpAmt = ((Gen.Warp ?? 0) / 100) * 1.35;
  if (WarpAmt > 0.001)
  {
    const Wx = SmoothValueNoise(U * 0.8, V * 0.8, Seed + 503) - 0.5;
    const Wy = SmoothValueNoise(U * 0.8 + 7.3, V * 0.8 - 3.1, Seed + 709) - 0.5;
    U += Wx * WarpAmt * 2.2;
    V += Wy * WarpAmt * 2.2;
  }

  let T = 0.5;
  switch (Gen.Procedure)
  {
    case "cells":
      T = 1 - Voronoi2D(U, V, Seed).Dist * 0.95;
      break;
    case "flakes":
      T = Voronoi2D(U * 1.8, V * 1.8, Seed).CellHash;
      break;
    case "ridged":
    {
      const Raw = Fbm2D(U, V, Gen.Octaves ?? 4, Seed);
      T = Math.pow(1 - Math.abs(Raw * 2 - 1), 1.8);
      break;
    }
    case "stripes":
    {
      const Grain = Fbm2D(U * 0.35, V * 5.5, 3, Seed);
      const Bands = 0.5 + 0.5 * Math.sin(V * Math.PI * 3.2 + Grain * 3.4);
      T = Grain * 0.58 + Bands * 0.42;
      break;
    }
    case "scratches":
    {
      const S1 = Math.max(0, 1 - Math.abs(Math.sin(V * 5.2 + SmoothValueNoise(U, V, Seed) * 2.2)) * 9);
      const S2 = Math.max(0, 1 - Math.abs(Math.sin((U * 0.8 + V * 0.6) * 6.4 + SmoothValueNoise(V, U, Seed + 19) * 2.5)) * 10);
      T = Math.min(1, S1 + S2 * 0.85 + Fbm2D(U, V, 2, Seed) * 0.18);
      break;
    }
    case "rings":
    {
      const R = Math.hypot(Cx * Scale * 1.5, Cy * Scale * 1.5) + Fbm2D(U, V, 3, Seed) * 0.65;
      T = 0.5 + 0.5 * Math.sin(R * Math.PI * 2.5);
      break;
    }
    case "checker":
      T = ((Math.floor(U) + Math.floor(V)) & 1) ? 0.88 : 0.14;
      break;
    case "weave":
    {
      const Ix = Math.floor(U * 2);
      const Iy = Math.floor(V * 2);
      const Fx = (U * 2) - Ix;
      const Fy = (V * 2) - Iy;
      const WarpOver = ((Ix + Iy) % 3) !== 0;
      const Profile = WarpOver ? Math.sin(Fx * Math.PI) * (0.72 + 0.28 * Math.sin(Fy * Math.PI)) : Math.sin(Fy * Math.PI) * 0.68;
      T = Math.max(0, Math.min(1, Profile));
      break;
    }
    case "granular":
      T = SmoothValueNoise(U * 4.2, V * 4.2, Seed) * 0.62 + Voronoi2D(U * 2.6, V * 2.6, Seed + 41).CellHash * 0.38;
      break;
    case "camouflageSmooth":
    {
      const Raw = Fbm2D(U * 0.85, V * 0.85, 3, Seed);
      T = Raw < 0.36 ? 0.12 : Raw < 0.56 ? 0.48 : Raw < 0.74 ? 0.78 : 0.96;
      break;
    }
    case "camouflagePixel":
    {
      const Qx = Math.floor(U * 2.5) / 2.5;
      const Qy = Math.floor(V * 2.5) / 2.5;
      const Raw = Fbm2D(Qx, Qy, 2, Seed);
      T = Raw < 0.38 ? 0.14 : Raw < 0.64 ? 0.52 : 0.9;
      break;
    }
    case "bricks":
    {
      const RowIndex = Math.floor(V);
      const ShiftU = U + (RowIndex & 1 ? 0.5 : 0);
      const Bu = ShiftU - Math.floor(ShiftU);
      const Bv = V - RowIndex;
      const Mortar = Bu < 0.07 || Bv < 0.11;
      T = Mortar ? 0.1 : 0.58 + 0.32 * Hash2D(Math.floor(ShiftU), RowIndex, Seed);
      break;
    }
    case "dimples":
    {
      const RowIndex = Math.floor(V * 1.15);
      const ShiftU = U + (RowIndex & 1 ? 0.5 : 0);
      const Du = (ShiftU - Math.floor(ShiftU)) - 0.5;
      const Dv = (V * 1.15 - RowIndex) - 0.5;
      const D = Math.hypot(Du, Dv);
      T = D < 0.34 ? 0.18 + (0.34 - D) * 1.9 : 0.72;
      break;
    }
    default:
      T = Fbm2D(U, V, Gen.Octaves ?? 4, Seed);
      break;
  }

  const Contrast = ((Gen.Contrast ?? 50) - 50) / 50;
  if (Math.abs(Contrast) > 0.01)
  {
    const Factor = Math.pow(2.4, Contrast);
    T = (T - 0.5) * Factor + 0.5;
  }
  const Amt = Math.max(0, Math.min(1, (Gen.Amount ?? 100) / 100));
  return Math.max(0, Math.min(1, 0.5 * (1 - Amt) + T * Amt));
}

function ParseHexRgb(Hex)
{
  const Clean = String(Hex || "#808080").replace("#", "").trim();
  const Full = Clean.length === 3 ? Clean.split("").map((Ch) => Ch + Ch).join("") : Clean.padEnd(6, "8");
  const Num = parseInt(Full.slice(0, 6), 16);
  if (Number.isNaN(Num)) return [128, 128, 128];
  return [(Num >> 16) & 255, (Num >> 8) & 255, Num & 255];
}

export function SampleColourStops(Stops, T)
{
  if (!Array.isArray(Stops) || Stops.length === 0)
  {
    const V = Math.round(T * 255);
    return [V, V, V];
  }
  const Ordered = [...Stops].sort((A, B) => (A.Offset ?? 0) - (B.Offset ?? 0));
  const Pct = Math.max(0, Math.min(100, T * 100));
  if (Pct <= (Ordered[0].Offset ?? 0)) return ParseHexRgb(Ordered[0].Colour);
  const Last = Ordered[Ordered.length - 1];
  if (Pct >= (Last.Offset ?? 100)) return ParseHexRgb(Last.Colour);
  for (let Index = 0; Index < Ordered.length - 1; Index++)
  {
    const Left = Ordered[Index];
    const Right = Ordered[Index + 1];
    const Span = Math.max(0.001, (Right.Offset ?? 100) - (Left.Offset ?? 0));
    if (Pct >= (Left.Offset ?? 0) && Pct <= (Right.Offset ?? 100))
    {
      const Alpha = (Pct - (Left.Offset ?? 0)) / Span;
      const A = ParseHexRgb(Left.Colour);
      const B = ParseHexRgb(Right.Colour);
      return [
        Math.round(A[0] + (B[0] - A[0]) * Alpha),
        Math.round(A[1] + (B[1] - A[1]) * Alpha),
        Math.round(A[2] + (B[2] - A[2]) * Alpha),
      ];
    }
  }
  return ParseHexRgb(Ordered[0].Colour);
}

function RgbToHex([R, G, B])
{
  const Clamp = (N) => Math.max(0, Math.min(255, Math.round(N))).toString(16).padStart(2, "0");
  return `#${Clamp(R)}${Clamp(G)}${Clamp(B)}`;
}

// Synthesizes a live data URL for a procedural field generator (2D canvas in browser, deterministic SVG fallback in headless DOM).
export function ConstructFieldRasterUrl(Gen, Size = 64, GrayscaleOnly = false)
{
  if (!Gen) return "";
  try
  {
    if (typeof document !== "undefined")
    {
      const Canvas = document.createElement("canvas");
      Canvas.width = Size;
      Canvas.height = Size;
      const Context = Canvas.getContext?.("2d");
      if (Context && typeof Context.createImageData === "function")
      {
        const Buffer = Context.createImageData(Size, Size);
        const Pixels = Buffer.data;
        for (let Y = 0; Y < Size; Y++)
        {
          for (let X = 0; X < Size; X++)
          {
            const T = SampleProceduralScalar(Gen, X / Size, Y / Size);
            const [R, G, B] = GrayscaleOnly ? [T * 255, T * 255, T * 255] : SampleColourStops(Gen.Stops, T);
            const Offset = (Y * Size + X) * 4;
            Pixels[Offset] = R;
            Pixels[Offset + 1] = G;
            Pixels[Offset + 2] = B;
            Pixels[Offset + 3] = 255;
          }
        }
        Context.putImageData(Buffer, 0, 0);
        const DataUrl = Canvas.toDataURL("image/png");
        if (DataUrl && DataUrl.startsWith("data:image/")) return DataUrl;
      }
    }
  }
  catch
  {
    // Fall through to deterministic SVG grid below when headless DOM omits 2D canvas.
  }

  const Grid = 8;
  const Cell = Size / Grid;
  const Rects = [];
  for (let Y = 0; Y < Grid; Y++)
  {
    for (let X = 0; X < Grid; X++)
    {
      const T = SampleProceduralScalar(Gen, (X + 0.5) / Grid, (Y + 0.5) / Grid);
      const Fill = GrayscaleOnly ? RgbToHex([T * 255, T * 255, T * 255]) : RgbToHex(SampleColourStops(Gen.Stops, T));
      Rects.push(`<rect x="${(X * Cell).toFixed(1)}" y="${(Y * Cell).toFixed(1)}" width="${(Cell + 0.4).toFixed(1)}" height="${(Cell + 0.4).toFixed(1)}" fill="${Fill}"/>`);
    }
  }
  const Svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Size} ${Size}">${Rects.join("")}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(Svg)}`;
}

// Resolves Outside -> Inside modular Material LayerStack + shared Variables + shared Generators into unified optical metrics.
export function ResolveMaterialStackSummary(Layers = [], Generators = [], Variables = [])
{
  const VarById = Object.fromEntries((Variables || []).map((V) => [V.Id, V]));
  const GenById = Object.fromEntries((Generators || []).map((G) => [G.Id, G]));

  const Result = {
    colour: "#2454a8",
    roughness: 28,
    metallic: 0,
    specular: 55,
    specularColour: "#ffffff",
    ior: 1.5,
    normal: 100,
    microNormal: 0,
    height: 0,
    occlusion: 100,
    coat: 0,
    coatRoughness: 8,
    coatIor: 1.5,
    coatNormal: 0,
    flakeDensity: 0,
    flakeTilt: 18,
    sheen: 0,
    sheenRoughness: 45,
    sheenColour: "#dbeafe",
    anisotropy: 0,
    anisotropyRotation: 0,
    iridescence: 0,
    iridescenceThickness: 420,
    transmission: 0,
    thickness: 12,
    attenuationColour: "#93c5fd",
    opacity: 100,
    emissive: "#3b82f6",
    emissiveIntensity: 0,
    ActiveLayerTotal: 0,
    ActiveChannelTotal: 0,
    FieldLinkTotal: 0,
  };

  // Stack is ordered TOP (outside) -> BOTTOM (inside); composite bottom-up so outer layers override/blend over inner layers.
  const VisibleLayers = (Layers || []).filter((Layer) => Layer && Layer.Visible !== false && Layer.Kind !== "Folder");
  Result.ActiveLayerTotal = VisibleLayers.length;

  const BottomUp = [...VisibleLayers].reverse();
  for (const Layer of BottomUp)
  {
    const LayerWeight = Math.max(0, Math.min(1, (Layer.Opacity ?? 100) / 100));
    const EnabledChannels = Layer.Channels || {};
    for (const Ch of OpenPbrChannelList)
    {
      if (!EnabledChannels[Ch.Key]) continue;
      Result.ActiveChannelTotal += 1;
      const Spec = Layer.ChannelSpecs?.[Ch.Key] || {};
      if (Spec.Source && Spec.Source !== "direct") Result.FieldLinkTotal += 1;

      let Resolved = Spec.Reading ?? Layer[Ch.Key] ?? Ch.DefaultReading;
      if (Spec.VariableId && VarById[Spec.VariableId])
      {
        Resolved = VarById[Spec.VariableId].Reading;
      }
      else if (Spec.Source === "field" && Spec.GeneratorId && GenById[Spec.GeneratorId])
      {
        const Gen = GenById[Spec.GeneratorId];
        const Mid = SampleProceduralScalar(Gen, 0.37, 0.61);
        if (Ch.KindType === "colour") Resolved = RgbToHex(SampleColourStops(Gen.Stops, Mid));
        else Resolved = Math.round((Ch.Min ?? 0) + Mid * ((Ch.Max ?? 100) - (Ch.Min ?? 0)));
      }
      else if ((Spec.Source === "ramp" || Spec.Source === "linear" || Spec.Source === "radial") && Array.isArray(Spec.Stops) && Spec.Stops.length)
      {
        if (Ch.KindType === "colour") Resolved = RgbToHex(SampleColourStops(Spec.Stops, 0.5));
      }

      if (Spec.Invert && Ch.KindType === "scalar")
      {
        const Span = (Ch.Max ?? 100) - (Ch.Min ?? 0);
        Resolved = (Ch.Max ?? 100) - (Number(Resolved) - (Ch.Min ?? 0));
        if (Span <= 3) Resolved = Number(Resolved.toFixed(2));
      }

      if (Ch.KindType === "colour")
      {
        const Under = ParseHexRgb(Result[Ch.Key]);
        const Over = ParseHexRgb(Resolved);
        Result[Ch.Key] = RgbToHex([
          Under[0] + (Over[0] - Under[0]) * LayerWeight,
          Under[1] + (Over[1] - Under[1]) * LayerWeight,
          Under[2] + (Over[2] - Under[2]) * LayerWeight,
        ]);
      }
      else
      {
        const PrevNum = Number(Result[Ch.Key] ?? Ch.DefaultReading);
        const NextNum = Number(Resolved ?? Ch.DefaultReading);
        if (Number.isFinite(NextNum))
        {
          Result[Ch.Key] = PrevNum + (NextNum - PrevNum) * LayerWeight;
        }
      }
    }
  }

  return Result;
}

// Synthesizes a live procedural UV / Volume slice preview URL for any of the 18 bake outputs.
export function ConstructBakeOutputPreviewUrl(OutputKey, Params = {}, Size = 68)
{
  const Contrast = Math.max(0.3, Math.min(2.4, (Params.Contrast ?? 100) / 100));
  const Invert = !!Params.Invert;
  const FlipGreen = Params.NormalOrientation === "DirectX (-Y)";
  const SlicePos = (Params.SliceDepth ?? 50) / 100;

  const PixelAt = (U, V) =>
  {
    const InIsland = (U > 0.08 && U < 0.46 && V > 0.1 && V < 0.88) || (U > 0.54 && U < 0.92 && V > 0.14 && V < 0.52) || (U > 0.54 && U < 0.92 && V > 0.58 && V < 0.9);
    const EdgeDist = Math.min(
      Math.abs(U - 0.08), Math.abs(U - 0.46), Math.abs(V - 0.1), Math.abs(V - 0.88),
      Math.abs(U - 0.54), Math.abs(U - 0.92),
    );
    const Ridge = Math.sin(U * 14) * Math.cos(V * 11);

    let R = 24;
    let G = 26;
    let B = 32;

    switch (OutputKey)
    {
      case "tangentNormal":
      case "bevelNormal":
      {
        const BevelBoost = OutputKey === "bevelNormal" && EdgeDist < 0.045 ? (0.045 - EdgeDist) * 14 : 0;
        const Nx = InIsland ? 0.5 + (Ridge * 0.24 + BevelBoost * 0.35) * Contrast : 0.5;
        const NyRaw = InIsland ? 0.5 + (Math.cos(V * 16) * 0.22 - BevelBoost * 0.3) * Contrast : 0.5;
        const Ny = FlipGreen ? 1 - NyRaw : NyRaw;
        R = Nx * 255; G = Ny * 255; B = 242;
        break;
      }
      case "worldNormal":
      case "objectNormal":
        R = InIsland ? (0.2 + U * 0.75) * 255 : 22;
        G = InIsland ? (0.85 - V * 0.65) * 255 : 24;
        B = InIsland ? (0.45 + 0.4 * Math.sin(U * 6)) * 255 : 30;
        break;
      case "bentNormal":
        R = InIsland ? (0.42 + Ridge * 0.18) * 255 : 38;
        G = InIsland ? (0.64 + 0.2 * (1 - V)) * 255 : 44;
        B = InIsland ? 228 : 52;
        break;
      case "ao":
      case "cavity":
      {
        const Occ = InIsland ? Math.max(0.1, Math.min(1, (0.82 - (EdgeDist < 0.06 ? (0.06 - EdgeDist) * 7 : 0) + Ridge * (OutputKey === "cavity" ? 0.28 : 0.12)) * Contrast)) : 0.08;
        R = G = B = Occ * 255;
        break;
      }
      case "thickness":
      case "subsurface":
      {
        const Thk = InIsland ? Math.max(0.08, Math.min(1, (0.25 + EdgeDist * 2.8) * Contrast)) : 0.05;
        R = Thk * 255;
        G = OutputKey === "subsurface" ? Thk * 175 : Thk * 255;
        B = OutputKey === "subsurface" ? Thk * 135 : Thk * 255;
        break;
      }
      case "curvature":
      {
        const Curv = InIsland ? Math.max(0, Math.min(1, 0.5 + ((EdgeDist < 0.04 ? 0.36 : 0) + Ridge * 0.26) * Contrast)) : 0.5;
        R = G = B = Curv * 255;
        break;
      }
      case "edgeWear":
      {
        const Noise = SmoothValueNoise(U * 18, V * 18, 29);
        const Wear = InIsland && EdgeDist < 0.055 && Noise > 0.36 ? Math.min(1, (0.55 + Noise * 0.5) * Contrast) : 0.06;
        R = G = B = Wear * 255;
        break;
      }
      case "topDown":
      {
        const Dust = InIsland ? Math.max(0, Math.min(1, (1 - V) * 0.92 * Contrast)) : 0.05;
        R = G = B = Dust * 255;
        break;
      }
      case "height":
      {
        const H = InIsland ? (0.5 + Ridge * 0.38 * Contrast) * 255 : 28;
        R = G = B = H;
        break;
      }
      case "position":
        R = InIsland ? U * 255 : 18;
        G = InIsland ? (1 - V) * 255 : 20;
        B = InIsland ? (0.35 + 0.35 * Ridge) * 255 : 24;
        break;
      case "partId":
      case "materialId":
        if (U > 0.08 && U < 0.46 && V > 0.1 && V < 0.88) { R = 59; G = 130; B = 246; }
        else if (U > 0.54 && U < 0.92 && V > 0.14 && V < 0.52) { R = 16; G = 185; B = 129; }
        else if (U > 0.54 && U < 0.92 && V > 0.58 && V < 0.9) { R = 245; G = 158; B = 11; }
        break;
      case "uvLayout":
      case "wireframe":
      {
        const GridLine = Math.abs((U * 10) - Math.round(U * 10)) < 0.07 || Math.abs((V * 10) - Math.round(V * 10)) < 0.07;
        if (InIsland && (EdgeDist < 0.018 || GridLine)) { R = 147; G = 197; B = 253; }
        else if (InIsland) { R = 28; G = 42; B = 68; }
        break;
      }
      case "albedo":
        if (InIsland) { R = 37; G = 88; B = 178; }
        break;
      case "roughness":
        R = G = B = InIsland ? 74 : 20;
        break;
      case "metallic":
        R = G = B = InIsland ? 196 : 16;
        break;
      case "volumeSdf":
      {
        const Radius = 0.28 + 0.12 * Math.sin(SlicePos * Math.PI);
        const D = Math.hypot(U - 0.5, V - 0.5) - Radius;
        const Band = Math.abs(Math.sin(D * 44)) < 0.18 ? 36 : 0;
        if (D < 0)
        {
          R = 32 + Band; G = 116 + Band; B = 238;
        }
        else
        {
          const Fall = Math.max(0.08, 1 - D * 1.9);
          R = 28 * Fall + Band; G = 32 * Fall + Band; B = 44 * Fall + Band;
        }
        break;
      }
      default:
        R = G = B = InIsland ? 164 : 24;
        break;
    }

    if (Invert) { R = 255 - R; G = 255 - G; B = 255 - B; }
    return [Math.max(0, Math.min(255, R)), Math.max(0, Math.min(255, G)), Math.max(0, Math.min(255, B))];
  };

  try
  {
    if (typeof document !== "undefined")
    {
      const Canvas = document.createElement("canvas");
      Canvas.width = Size;
      Canvas.height = Size;
      const Context = Canvas.getContext?.("2d");
      if (Context && typeof Context.createImageData === "function")
      {
        const Buffer = Context.createImageData(Size, Size);
        const Pixels = Buffer.data;
        for (let Y = 0; Y < Size; Y++)
        {
          for (let X = 0; X < Size; X++)
          {
            const [R, G, B] = PixelAt(X / Size, Y / Size);
            const Offset = (Y * Size + X) * 4;
            Pixels[Offset] = R;
            Pixels[Offset + 1] = G;
            Pixels[Offset + 2] = B;
            Pixels[Offset + 3] = 255;
          }
        }
        Context.putImageData(Buffer, 0, 0);
        const Url = Canvas.toDataURL("image/png");
        if (Url && Url.startsWith("data:image/")) return Url;
      }
    }
  }
  catch
  {
    // Fall back to compact SVG preview in headless DOM.
  }

  const Grid = 8;
  const Cell = Size / Grid;
  const Rects = [];
  for (let Y = 0; Y < Grid; Y++)
  {
    for (let X = 0; X < Grid; X++)
    {
      const [R, G, B] = PixelAt((X + 0.5) / Grid, (Y + 0.5) / Grid);
      Rects.push(`<rect x="${(X * Cell).toFixed(1)}" y="${(Y * Cell).toFixed(1)}" width="${(Cell + 0.4).toFixed(1)}" height="${(Cell + 0.4).toFixed(1)}" fill="${RgbToHex([R, G, B])}"/>`);
    }
  }
  return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Size} ${Size}">${Rects.join("")}</svg>`)}`;
}

//============================================================================================================================================
//  COMPOSABLE LAYER MASK EVALUATION & LIVE PREVIEW SYNTHESIS
//============================================================================================================================================

export const MaskEvaluationModes = [
  { Key: "Generator", Label: "Smart Curvature & AO", Sub: "Edge wear, cavity crevices, occlusion dirt & thickness" },
  { Key: "Noise", Label: "Procedural 2D Field", Sub: "14 algorithms: Perlin fBM, Voronoi cracks, scratches, splatter" },
  { Key: "Position", Label: "3D Position Gradient", Sub: "Top-down snow/dust, bottom-up mud, directional axis" },
  { Key: "Coverage", Label: "Brush & Stencil Paint", Sub: "Hand-brushed reveal/conceal dabs with stroke counter" },
  { Key: "Radial", Label: "Radial Vignette", Sub: "Smooth centre-to-edge circular or elliptical falloff" },
  { Key: "Stripe", Label: "Repeating Stripe Stencil", Sub: "Angled masking bands with adjustable duty cycle" },
  { Key: "ColourPick", Label: "Colour / Surface ID", Sub: "Isolate underlying pigment or region by tolerance" },
];

export const MaskSubModifierTypes = [
  { Key: "grunge", Label: "Grunge Breakup", DefaultBlend: "Multiply", DefaultWeight: 55 },
  { Key: "levels", Label: "Levels Clamp", DefaultBlend: "Normal", DefaultWeight: 100 },
  { Key: "feather", Label: "Gaussian Feather", DefaultBlend: "Normal", DefaultWeight: 45 },
  { Key: "edgeBoost", Label: "Edge Rim Boost", DefaultBlend: "Add", DefaultWeight: 40 },
];

function SampleMaskHermiteCurve(Points, T)
{
  const X = Math.max(0, Math.min(1, T));
  if (!Array.isArray(Points) || Points.length < 2) return X;
  const Sorted = [...Points].sort((A, B) => A[0] - B[0]);
  if (X <= Sorted[0][0]) return Math.max(0, Math.min(1, Sorted[0][1]));
  if (X >= Sorted[Sorted.length - 1][0]) return Math.max(0, Math.min(1, Sorted[Sorted.length - 1][1]));
  for (let At = 0; At < Sorted.length - 1; At++)
  {
    const [X0, Y0] = Sorted[At], [X1, Y1] = Sorted[At + 1];
    if (X >= X0 && X <= X1)
    {
      const Span = Math.max(1e-5, X1 - X0);
      const U = (X - X0) / Span;
      const P0 = Sorted[Math.max(0, At - 1)];
      const P3 = Sorted[Math.min(Sorted.length - 1, At + 2)];
      const M0 = ((Y1 - P0[1]) / Math.max(1e-4, X1 - P0[0])) * Span * 0.5;
      const M1 = ((P3[1] - Y0) / Math.max(1e-4, P3[0] - X0)) * Span * 0.5;
      const U2 = U * U, U3 = U2 * U;
      return Math.max(0, Math.min(1, (2 * U3 - 3 * U2 + 1) * Y0 + (U3 - 2 * U2 + U) * M0 + (-2 * U3 + 3 * U2) * Y1 + (U3 - U2) * M1));
    }
  }
  return X;
}

export function EvaluateLayerMaskAt(Mask, U, V)
{
  if (!Mask) return 1;
  const Mode = Mask.Mode || "Noise";
  const Seed = Number(Mask.Seed ?? 17);
  const Freq = Math.max(1, Number(Mask.Frequency ?? 6));
  const Threshold = Math.max(0, Math.min(1, Number(Mask.Threshold ?? Mask.Balance ?? 45) / 100));
  const Softness = Math.max(0.02, Math.min(1, Number(Mask.Softness ?? Mask.Contrast ?? 32) / 100));

  let Alpha = 0.5;

  if (Mode === "Generator")
  {
    const GenKind = Mask.Generator || "Curvature";
    const Grunge = Math.max(0, Math.min(1, Number(Mask.Grunge ?? 32) / 100));
    const Breakup = SampleProceduralScalar({ Procedure: "fbm-perlin", Scale: Freq, Octaves: 3, Seed }, U, V);
    const PanelX = Math.min(Math.abs(U - 0.14), Math.abs(U - 0.86), Math.abs(U - 0.5));
    const PanelY = Math.min(Math.abs(V - 0.14), Math.abs(V - 0.86), Math.abs(V - 0.5));
    const SeamDist = Math.min(PanelX, PanelY);
    if (GenKind === "Occlusion · dirt" || GenKind === "Cavity")
    {
      const Crevice = Math.max(0, 1 - SeamDist * 10);
      Alpha = Crevice * (1 - Grunge * 0.5) + Breakup * Grunge * 0.7;
    }
    else if (GenKind === "Top-down dust")
    {
      Alpha = Math.max(0, Math.min(1, (1 - V) * 1.15 - Grunge * 0.35 + Breakup * Grunge * 0.6));
    }
    else if (GenKind === "Thickness")
    {
      const CenterDist = Math.hypot(U - 0.5, V - 0.5);
      Alpha = Math.max(0, Math.min(1, 1 - CenterDist * 1.45 + (Breakup - 0.5) * Grunge * 0.4));
    }
    else
    {
      const EdgeSignal = Math.max(0, 1 - SeamDist * 9);
      Alpha = EdgeSignal * (0.7 + Breakup * 0.55) * (1 - Grunge * 0.25) + Breakup * Grunge * 0.25;
    }
  }
  else if (Mode === "Position")
  {
    const Axis = Mask.Axis || "Top-Down (+Y)";
    const TiltRad = (Number(Mask.Angle ?? 0) * Math.PI) / 180;
    const Ru = (U - 0.5) * Math.cos(TiltRad) - (V - 0.5) * Math.sin(TiltRad) + 0.5;
    const Rv = (U - 0.5) * Math.sin(TiltRad) + (V - 0.5) * Math.cos(TiltRad) + 0.5;
    if (Axis.startsWith("Bottom")) Alpha = Rv;
    else if (Axis.startsWith("Front")) Alpha = Ru;
    else if (Axis.startsWith("Radial")) Alpha = 1 - Math.min(1, Math.hypot(U - 0.5, V - 0.5) * 1.65);
    else Alpha = 1 - Rv;
    const Breakup = SampleProceduralScalar({ Procedure: "fbm-perlin", Scale: Freq, Octaves: 3, Seed }, U, V);
    const Grit = Math.max(0, Math.min(1, Number(Mask.Grunge ?? 20) / 100));
    Alpha = Alpha * (1 - Grit * 0.5) + Breakup * Grit * 0.65;
  }
  else if (Mode === "Radial")
  {
    const Dist = Math.hypot((U - 0.5) * 1.85, (V - 0.5) * 1.85);
    Alpha = Math.max(0, Math.min(1, 1 - Dist));
  }
  else if (Mode === "Stripe")
  {
    const AngleRad = (Number(Mask.Angle ?? 35) * Math.PI) / 180;
    const Proj = U * Math.cos(AngleRad) + V * Math.sin(AngleRad);
    const Phase = ((Proj * Freq) % 1 + 1) % 1;
    Alpha = 0.5 + 0.5 * Math.sin(Phase * Math.PI * 2);
  }
  else if (Mode === "Coverage")
  {
    const BaseFill = Mask.BaseFill === "black" ? 0.06 : Mask.BaseFill === "white" ? 0.94 : 0.22;
    const Strokes = Math.max(0, Number(Mask.Strokes ?? 2));
    let DabAcc = BaseFill;
    for (let S = 0; S < Math.min(10, Strokes); S++)
    {
      const Cx = 0.22 + ((S * 0.27 + Seed * 0.03) % 0.58);
      const Cy = 0.24 + ((S * 0.37 + Seed * 0.07) % 0.54);
      const D = Math.hypot(U - Cx, V - Cy);
      const Dab = Math.max(0, 1 - D / (0.16 + Softness * 0.18));
      DabAcc = Mask.BaseFill === "white" ? Math.min(1, Math.max(0, DabAcc - Dab * 0.72)) : Math.min(1, DabAcc + Dab * 0.72);
    }
    Alpha = DabAcc;
  }
  else if (Mode === "ColourPick")
  {
    const Field = SampleProceduralScalar({ Procedure: "voronoi", Scale: Math.max(2, Freq * 0.75), Octaves: 2, Seed }, U, V);
    const Tol = Math.max(0.05, Number(Mask.Tolerance ?? 35) / 100);
    Alpha = Math.max(0, 1 - Math.abs(Field - Threshold) / Tol);
  }
  else
  {
    // Procedural 2D Field (14 algorithms!)
    const Proc = Mask.Procedure || "fbm-perlin";
    Alpha = SampleProceduralScalar(
      {
        Procedure: Proc,
        Scale: Freq,
        Octaves: Number(Mask.Octaves ?? 4),
        Distortion: Number(Mask.Distortion ?? 16),
        Seed,
      },
      U,
      V,
    );
  }

  // Threshold / Softness windowing
  if (Mode !== "Coverage" && Mode !== "ColourPick")
  {
    const HalfSpan = Math.max(0.03, Softness * 0.55);
    Alpha = (Alpha - (1 - Threshold - HalfSpan)) / (HalfSpan * 2);
    Alpha = Math.max(0, Math.min(1, Alpha));
  }

  // Stackable sub-modifiers
  if (Array.isArray(Mask.Passes))
  {
    for (const Sub of Mask.Passes)
    {
      if (!Sub || Sub.Enabled === false) continue;
      const W = Math.max(0, Math.min(1, Number(Sub.Weight ?? 50) / 100));
      if (Sub.Type === "grunge")
      {
        const G = SampleProceduralScalar({ Procedure: "cell-cracks", Scale: Freq * 1.4, Seed: Seed + 31 }, U, V);
        const Blended = Sub.Blend === "Add" ? Math.min(1, Alpha + G * 0.65) : Alpha * (0.25 + G * 0.85);
        Alpha = Alpha * (1 - W) + Blended * W;
      }
      else if (Sub.Type === "levels")
      {
        const Contrasted = Math.max(0, Math.min(1, (Alpha - 0.5) * (1 + W * 2.2) + 0.5));
        Alpha = Contrasted;
      }
      else if (Sub.Type === "feather")
      {
        Alpha = Alpha * (1 - W * 0.45) + 0.5 * (W * 0.45);
      }
      else if (Sub.Type === "edgeBoost")
      {
        const Border = Math.max(0, 1 - Math.min(U, 1 - U, V, 1 - V) * 7);
        Alpha = Math.min(1, Alpha + Border * W * 0.75);
      }
    }
  }

  // Cubic Hermite transfer curve
  if (Array.isArray(Mask.CurvePoints) && Mask.CurvePoints.length >= 2)
  {
    Alpha = SampleMaskHermiteCurve(Mask.CurvePoints, Alpha);
  }

  // Choke / Expand (-50..+50)
  const Choke = Number(Mask.Choke ?? 0) / 100;
  if (Math.abs(Choke) > 0.005)
  {
    Alpha = Math.max(0, Math.min(1, Alpha + Choke * 0.55));
  }

  // Invert & Global Density
  if (Mask.Invert) Alpha = 1 - Alpha;
  const Density = Math.max(0, Math.min(1, Number(Mask.Density ?? 100) / 100));
  Alpha = 1 - Density + Alpha * Density;
  return Math.max(0, Math.min(1, Alpha));
}

export function ConstructMaskPreviewUrl(Mask, LayerHex = "#3b82f6", ViewMode = "alpha", Size = 96)
{
  const LayerRgb = ParseHexRgb(LayerHex || "#3b82f6");
  const PixelAt = (U, V) =>
  {
    const A = EvaluateLayerMaskAt(Mask, U, V);
    const Checker = ((Math.floor(U * 12) + Math.floor(V * 12)) % 2) === 0 ? 28 : 18;
    if (ViewMode === "rubylith")
    {
      // Classic rubylith red mask overlay where masked-out (A=0) shows red overlay and revealed (A=1) shows surface
      const MaskRed = 1 - A;
      return [
        Math.round(Checker * A + 225 * MaskRed * 0.78),
        Math.round(Checker * A + 36 * MaskRed * 0.25),
        Math.round(Checker * A + 56 * MaskRed * 0.3),
      ];
    }
    if (ViewMode === "result")
    {
      return [
        Math.round(Checker * (1 - A) + LayerRgb[0] * A),
        Math.round(Checker * (1 - A) + LayerRgb[1] * A),
        Math.round(Checker * (1 - A) + LayerRgb[2] * A),
      ];
    }
    const G = Math.round(A * 245 + 6);
    return [G, G, G];
  };

  try
  {
    if (typeof document !== "undefined")
    {
      const Canvas = document.createElement("canvas");
      Canvas.width = Size;
      Canvas.height = Size;
      const Context = Canvas.getContext?.("2d");
      if (Context && typeof Context.createImageData === "function")
      {
        const Buffer = Context.createImageData(Size, Size);
        const Pixels = Buffer.data;
        for (let Y = 0; Y < Size; Y++)
        {
          for (let X = 0; X < Size; X++)
          {
            const [R, G, B] = PixelAt(X / Size, Y / Size);
            const Offset = (Y * Size + X) * 4;
            Pixels[Offset] = R;
            Pixels[Offset + 1] = G;
            Pixels[Offset + 2] = B;
            Pixels[Offset + 3] = 255;
          }
        }
        Context.putImageData(Buffer, 0, 0);
        const Url = Canvas.toDataURL("image/png");
        if (Url && Url.startsWith("data:image/")) return Url;
      }
    }
  }
  catch
  {
    // Fall back to deterministic SVG preview in headless DOM.
  }

  const Grid = 10;
  const Cell = Size / Grid;
  const Rects = [];
  for (let Y = 0; Y < Grid; Y++)
  {
    for (let X = 0; X < Grid; X++)
    {
      const [R, G, B] = PixelAt((X + 0.5) / Grid, (Y + 0.5) / Grid);
      Rects.push(`<rect x="${(X * Cell).toFixed(1)}" y="${(Y * Cell).toFixed(1)}" width="${(Cell + 0.4).toFixed(1)}" height="${(Cell + 0.4).toFixed(1)}" fill="${RgbToHex([R, G, B])}"/>`);
    }
  }
  return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Size} ${Size}">${Rects.join("")}</svg>`)}`;
}
