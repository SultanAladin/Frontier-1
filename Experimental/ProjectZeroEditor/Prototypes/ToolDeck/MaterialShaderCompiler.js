// ============================================================================
// MaterialShaderCompiler.js — Real WebGL GLSL ES 3.00 Procedural OpenPBR
// Material Compiler, Offscreen GPU ShaderBall Baker, Pure-JS Procedural Ray
// Baker (PNG), and Live Interactive Compiled Material Viewport
// ============================================================================

import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  EXTENDED_SURFACE_GLSL,
  EXTENDED_SURFACE_COLOR,
  ARCHITECTURAL_GLSL,
  ARCHITECTURAL_COLOR,
  SAND_GLSL,
  SAND_COLOR,
  BOTANICAL_GLSL,
  BOTANICAL_COLOR,
  ANIMATED_VFX_GLSL,
  ANIMATED_VFX_COLOR,
} from "./ProceduralGlslUnits.js";

// ============================================================================
// Pure-JS Uncompressed PNG Encoder (Zero Canvas2D / DOM Dependency)
// Guarantees crisp RGBA PNG encoded URIs in both browsers and headless test DOMs.
// ============================================================================
const CrcLookup = (() =>
{
  const Arr = new Uint32Array(256);
  for (let N = 0; N < 256; N++)
  {
    let C = N;
    for (let K = 0; K < 8; K++)
    {
      C = (C & 1) ? (0xedb88320 ^ (C >>> 1)) : (C >>> 1);
    }
    Arr[N] = C >>> 0;
  }
  return Arr;
})();

function ComputeCrc32(Bytes, Start, End)
{
  let C = 0xffffffff;
  for (let I = Start; I < End; I++)
  {
    C = CrcLookup[(C ^ Bytes[I]) & 0xff] ^ (C >>> 8);
  }
  return (C ^ 0xffffffff) >>> 0;
}

function WriteU32Be(Buf, Offset, Val)
{
  Buf[Offset] = (Val >>> 24) & 0xff;
  Buf[Offset + 1] = (Val >>> 16) & 0xff;
  Buf[Offset + 2] = (Val >>> 8) & 0xff;
  Buf[Offset + 3] = Val & 0xff;
}

function BytesToBase64(Bytes)
{
  if (typeof Buffer !== "undefined")
  {
    return Buffer.from(Bytes.buffer, Bytes.byteOffset, Bytes.byteLength).toString("base64");
  }
  let Binary = "";
  const Step = 0x8000;
  for (let I = 0; I < Bytes.length; I += Step)
  {
    Binary += String.fromCharCode.apply(null, Bytes.subarray(I, I + Step));
  }
  return btoa(Binary);
}

export function EncodeRgbaToPngUrl(Pixels, Width, Height)
{
  const RowStride = Width * 4 + 1;
  const RawLen = RowStride * Height;
  const BlockCount = Math.ceil(RawLen / 65535) || 1;
  const ZlibLen = 2 + RawLen + BlockCount * 5 + 4;
  // 8 sig + (12+13 IHDR) + (12+ZlibLen IDAT) + 12 IEND
  const TotalLen = 8 + 25 + (12 + ZlibLen) + 12;
  const Out = new Uint8Array(TotalLen);

  // PNG Signature
  Out.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  let Pos = 8;

  // IHDR Chunk
  WriteU32Be(Out, Pos, 13);
  Out.set([73, 72, 68, 82], Pos + 4);
  WriteU32Be(Out, Pos + 8, Width);
  WriteU32Be(Out, Pos + 12, Height);
  Out[Pos + 16] = 8; // bit depth
  Out[Pos + 17] = 6; // RGBA
  Out[Pos + 18] = 0;
  Out[Pos + 19] = 0;
  Out[Pos + 20] = 0;
  WriteU32Be(Out, Pos + 21, ComputeCrc32(Out, Pos + 4, Pos + 21));
  Pos += 25;

  // IDAT Chunk
  WriteU32Be(Out, Pos, ZlibLen);
  const IdatTypeStart = Pos + 4;
  Out.set([73, 68, 65, 84], IdatTypeStart);
  let ZPos = Pos + 8;
  Out[ZPos++] = 0x78;
  Out[ZPos++] = 0x01;

  // Build scanlines and Adler-32 in single pass
  let S1 = 1;
  let S2 = 0;
  let BlockRem = 0;
  let RemainingRaw = RawLen;

  const PushRawByte = (B) =>
  {
    if (BlockRem === 0)
    {
      const ChunkSize = Math.min(65535, RemainingRaw);
      const IsLast = RemainingRaw <= 65535 ? 1 : 0;
      Out[ZPos++] = IsLast;
      Out[ZPos++] = ChunkSize & 0xff;
      Out[ZPos++] = (ChunkSize >>> 8) & 0xff;
      const NLen = (~ChunkSize) & 0xffff;
      Out[ZPos++] = NLen & 0xff;
      Out[ZPos++] = (NLen >>> 8) & 0xff;
      BlockRem = ChunkSize;
    }
    Out[ZPos++] = B;
    BlockRem--;
    RemainingRaw--;
    S1 = (S1 + B) % 65521;
    S2 = (S2 + S1) % 65521;
  };

  for (let Y = 0; Y < Height; Y++)
  {
    PushRawByte(0); // filter type 0 (None)
    const RowBase = Y * Width * 4;
    for (let X = 0; X < Width * 4; X++)
    {
      PushRawByte(Pixels[RowBase + X]);
    }
  }

  const Adler = ((S2 << 16) | S1) >>> 0;
  WriteU32Be(Out, ZPos, Adler);
  ZPos += 4;
  WriteU32Be(Out, ZPos, ComputeCrc32(Out, IdatTypeStart, ZPos));
  Pos = ZPos + 4;

  // IEND Chunk
  WriteU32Be(Out, Pos, 0);
  Out.set([73, 69, 78, 68], Pos + 4);
  WriteU32Be(Out, Pos + 8, ComputeCrc32(Out, Pos + 4, Pos + 8));

  return `data:image/png;base64,${BytesToBase64(Out)}`;
}

// ============================================================================
// Colour & Deterministic Procedural Math Utilities
// ============================================================================
const Clamp = (V, Lo, Hi) => (V < Lo ? Lo : V > Hi ? Hi : V);
const Fract = (V) => V - Math.floor(V);
const Mix = (A, B, T) => A + (B - A) * T;
const Smoothstep = (E0, E1, X) =>
{
  const T = Clamp((X - E0) / Math.max(1e-6, E1 - E0), 0, 1);
  return T * T * (3 - 2 * T);
};

export function ParseLinearRgb(Hex, Fallback = [0.22, 0.45, 0.85])
{
  const Clean = String(Hex || "").trim().replace(/^#/, "");
  let R = NaN;
  let G = NaN;
  let B = NaN;
  if (Clean.length === 3)
  {
    R = parseInt(Clean[0] + Clean[0], 16) / 255;
    G = parseInt(Clean[1] + Clean[1], 16) / 255;
    B = parseInt(Clean[2] + Clean[2], 16) / 255;
  }
  else if (Clean.length >= 6)
  {
    R = parseInt(Clean.slice(0, 2), 16) / 255;
    G = parseInt(Clean.slice(2, 4), 16) / 255;
    B = parseInt(Clean.slice(4, 6), 16) / 255;
  }
  if (Number.isNaN(R + G + B)) return Fallback;
  return [Math.pow(R, 2.2), Math.pow(G, 2.2), Math.pow(B, 2.2)];
}

function Hash31Cpu(X, Y, Z)
{
  let Px = Fract(X * 0.1031);
  let Py = Fract(Y * 0.1031);
  let Pz = Fract(Z * 0.1031);
  const D = Px * (Py + 33.33) + Py * (Pz + 33.33) + Pz * (Px + 33.33);
  Px += D;
  Py += D;
  Pz += D;
  return Fract((Px + Py) * Pz);
}

function Noise3Cpu(X, Y, Z)
{
  const Ix = Math.floor(X);
  const Iy = Math.floor(Y);
  const Iz = Math.floor(Z);
  let Fx = X - Ix;
  let Fy = Y - Iy;
  let Fz = Z - Iz;
  Fx = Fx * Fx * (3 - 2 * Fx);
  Fy = Fy * Fy * (3 - 2 * Fy);
  Fz = Fz * Fz * (3 - 2 * Fz);

  const N000 = Hash31Cpu(Ix, Iy, Iz);
  const N100 = Hash31Cpu(Ix + 1, Iy, Iz);
  const N010 = Hash31Cpu(Ix, Iy + 1, Iz);
  const N110 = Hash31Cpu(Ix + 1, Iy + 1, Iz);
  const N001 = Hash31Cpu(Ix, Iy, Iz + 1);
  const N101 = Hash31Cpu(Ix + 1, Iy, Iz + 1);
  const N011 = Hash31Cpu(Ix, Iy + 1, Iz + 1);
  const N111 = Hash31Cpu(Ix + 1, Iy + 1, Iz + 1);

  const Nx00 = Mix(N000, N100, Fx);
  const Nx10 = Mix(N010, N110, Fx);
  const Nx01 = Mix(N001, N101, Fx);
  const Nx11 = Mix(N011, N111, Fx);
  return Mix(Mix(Nx00, Nx10, Fy), Mix(Nx01, Nx11, Fy), Fz);
}

function Cellular2Cpu(Ux, Uy, Seed = 0)
{
  const Cx = Math.floor(Ux);
  const Cy = Math.floor(Uy);
  const Fx = Ux - Cx;
  const Fy = Uy - Cy;
  let F1 = 1e8;
  let F2 = 1e8;
  let NearId = 0;
  for (let Dy = -1; Dy <= 1; Dy++)
  {
    for (let Dx = -1; Dx <= 1; Dx++)
    {
      const Idx = Cx + Dx;
      const Idy = Cy + Dy;
      const Sx = Dx + 0.12 + 0.76 * Hash31Cpu(Idx + Seed, Idy + Seed, 13.7);
      const Sy = Dy + 0.12 + 0.76 * Hash31Cpu(Idx + Seed, Idy + Seed, 47.3);
      const Dist = (Sx - Fx) * (Sx - Fx) + (Sy - Fy) * (Sy - Fy);
      if (Dist < F1)
      {
        F2 = F1;
        F1 = Dist;
        NearId = Hash31Cpu(Idx * 1.7 + Seed, Idy * 2.3 + Seed, 91.1);
      }
      else if (Dist < F2)
      {
        F2 = Dist;
      }
    }
  }
  return [Math.max(0, Math.sqrt(F2) - Math.sqrt(F1)), NearId, Math.sqrt(F1)];
}

function AcesFilmic(X)
{
  const V = Math.max(0, X);
  return Clamp((V * (2.51 * V + 0.03)) / (V * (2.43 * V + 0.59) + 0.14), 0, 1);
}

export function ComputeMaterialSignature(P = {})
{
  const Parts = [
    P.id || "m",
    P.surfaceCode ?? 0,
    P.color || "",
    P.secondaryColor || "",
    P.tertiaryColor || "",
    (P.colors || []).slice(0, 4).join(","),
    Number(P.roughness ?? 0.3).toFixed(3),
    Number(P.metalness ?? 0).toFixed(3),
    Number(P.ior ?? 1.5).toFixed(2),
    Number(P.coat ?? 0).toFixed(2),
    Number(P.coatRoughness ?? 0.08).toFixed(2),
    Number(P.orangePeel ?? 0).toFixed(2),
    Number(P.flakes ?? 0).toFixed(2),
    Math.round(P.flakeSize ?? 380),
    P.iridescent ? 1 : 0,
    Number(P.iridescence ?? 0).toFixed(2),
    Math.round(P.filmThickness ?? 320),
    Number(P.sheen ?? 0).toFixed(2),
    P.sheenColor || "",
    P.woven ? 1 : 0,
    P.weavePattern || "",
    P.warpColor || "",
    P.weftColor || "",
    Number(P.anisotropy ?? 0).toFixed(2),
    Number(P.translucency ?? 0).toFixed(2),
    Number(P.scattering ?? 0).toFixed(2),
    Number(P.radianceStrength ?? 0).toFixed(2),
    P.radianceColour || "",
    Number(P.detailScale ?? 28).toFixed(1),
    Number(P.oxidation ?? 0).toFixed(2),
    Number(P.moisture ?? 0).toFixed(2),
    Number(P.wear ?? 0).toFixed(2),
    P.metalScratches ? 1 : 0,
    P.camouflage ? 1 : 0,
    Number(P.panelMode ?? 0).toFixed(1),
    P.surfaceSeed ?? 17,
    P.compiledLayerCount ?? "",
  ];
  return Parts.join("|");
}

// ============================================================================
// CPU Procedural Unit + Cook-Torrance GGX ShaderBall + Pedestal Compiler
// Produces real pixel-compiled PNG previews synchronously on Frame 0 & Node.
// ============================================================================
const CpuPngLookupBuffer = new Map();

function EvaluateCpuProceduralSurface(P, Px, Py, Pz, U, V)
{
  const Code = Math.max(0, Math.min(59, Math.floor(Number(P.surfaceCode) || 0)));
  const Scale = Math.max(1.5, Math.min(90, Number(P.detailScale ?? 28))) * 0.22;
  const Seed = Number(P.surfaceSeed ?? 17) * 0.13;

  let Base = ParseLinearRgb(P.color, [0.24, 0.48, 0.85]);
  const Sec = ParseLinearRgb(P.secondaryColor || P.colors?.[0] || P.color, Base);
  const Ter = ParseLinearRgb(P.tertiaryColor || P.colors?.[1] || P.secondaryColor || P.color, Sec);
  const Palette = (Array.isArray(P.colors) && P.colors.length ? P.colors : [P.color, P.secondaryColor || P.color])
    .slice(0, 6)
    .map((Hex) => ParseLinearRgb(Hex, Base));

  let Rough = Clamp(Number(P.roughness ?? 0.32), 0.025, 1);
  let Metal = Clamp(Number(P.metalness ?? 0), 0, 1);
  let Coat = Clamp(Number(P.coat ?? 0), 0, 1);
  let BumpX = 0;
  let BumpY = 0;
  let Emit = [0, 0, 0];

  if ((P.radianceStrength ?? 0) > 0.02)
  {
    const EmCol = ParseLinearRgb(P.radianceColour || "#60a5fa", [0.2, 0.6, 1.0]);
    const Str = Math.min(3.5, Number(P.radianceStrength));
    Emit = [EmCol[0] * Str * 0.35, EmCol[1] * Str * 0.35, EmCol[2] * Str * 0.35];
  }

  // Multi-stop woodland camouflage overlay
  if (P.camouflage && Palette.length >= 2)
  {
    const W1 = Noise3Cpu(Px * 2.8 + Seed, Py * 2.8, Pz * 2.8);
    const W2 = Noise3Cpu(Px * 5.7 + W1 * 1.4, Py * 5.7 - W1, Pz * 5.7);
    const Idx = Math.min(Palette.length - 1, Math.floor(Clamp(W1 * 0.62 + W2 * 0.38, 0, 0.999) * Palette.length));
    Base = [...Palette[Idx]];
  }

  // Cellular metallic flakes (Code 0 or flakes > 0.04)
  const FlakeAmt = Clamp(Number(P.flakes ?? 0), 0, 1);
  if ((Code === 0 && FlakeAmt > 0.02) || FlakeAmt > 0.06)
  {
    const FScale = Clamp(9000 / Math.max(110, Number(P.flakeSize ?? 380)), 8, 42);
    const [Edge, CellRnd] = Cellular2Cpu(U * FScale, V * FScale, Seed + 3.1);
    const Occupied = CellRnd > (1 - FlakeAmt * 0.72) ? Smoothstep(0.03, 0.14, Edge) : 0;
    if (Occupied > 0.01)
    {
      const Pick = Palette[Math.floor(CellRnd * Palette.length) % Palette.length] || Sec;
      const W = Occupied * Clamp(Number(P.flakeWeight ?? 1), 0.2, 1);
      Base = [Mix(Base[0], Pick[0], W * 0.85), Mix(Base[1], Pick[1], W * 0.85), Mix(Base[2], Pick[2], W * 0.85)];
      Metal = Mix(Metal, 0.94, W);
      Rough = Mix(Rough, Clamp(Number(P.flakeRoughnessMin ?? 0.12), 0.04, 0.5), W);
      const TiltAng = CellRnd * 6.28318;
      const Tilt = Number(P.flakeTilt ?? 0.24) * W;
      BumpX += Math.cos(TiltAng) * Tilt;
      BumpY += Math.sin(TiltAng) * Tilt;
    }
  }

  // Procedural Surface Units 1..59
  if (Code === 1)
  {
    // Anisotropic wood / directional timber rings
    const Ring = Math.sin((Px * 7.5 + Noise3Cpu(Px * 3, Py * 1.6, Pz * 3) * 2.4) * 3.14159) * 0.5 + 0.5;
    Base = [Base[0] * (0.72 + 0.42 * Ring), Base[1] * (0.72 + 0.42 * Ring), Base[2] * (0.72 + 0.42 * Ring)];
    BumpX += (Ring - 0.5) * 0.14;
  }
  else if (Code === 2 || Code === 3 || Code === 6)
  {
    // Brushed / cast / radial lathe grain
    const Freq = Code === 6 ? Math.hypot(Px, Py) * 36 : (U * 48);
    const Streak = Code === 6
      ? (Math.sin(Freq) * 0.5 + 0.5)
      : Noise3Cpu(Px * 34, Py * 3.5, Pz * 34);
    const Mod = 0.78 + 0.36 * Streak;
    Base = [Base[0] * Mod, Base[1] * Mod, Base[2] * Mod];
    BumpY += (Streak - 0.5) * 0.16;
  }
  else if (Code === 4 || Code === 7 || Code === 19 || P.woven)
  {
    // Woven twill / plain / herringbone / carbon tow / knit
    const WScale = Clamp(Scale * 2.6, 7, 26);
    const Gu = U * WScale;
    const Gv = V * WScale;
    const Cx = Math.floor(Gu);
    const Cy = Math.floor(Gv);
    const Fx = Fract(Gu);
    const Fy = Fract(Gv);
    const Pat = P.weavePattern || "twill";
    const Over = Code === 19
      ? ((Math.sin(Gu * 3.14159) * Math.cos(Gv * 3.14159)) > 0 ? 1 : 0)
      : Pat === "plain"
        ? ((Cx + Cy) & 1)
        : Pat === "herringbone"
          ? (((((Cx & 7) < 4 ? (Cx & 3) : (7 - (Cx & 7))) - Cy) & 3) >= 2 ? 1 : 0)
          : (((Cx - Cy) & 3) >= 2 ? 1 : 0);
    const Across = Over ? Fy : Fx;
    const Bundle = Math.sqrt(Math.max(0, 1 - Math.pow(Across * 2 - 1, 2)));
    const Warp = ParseLinearRgb(P.warpColor || P.color, Base);
    const Weft = ParseLinearRgb(P.weftColor || P.secondaryColor || P.color, Sec);
    const Yarn = Code === 7 ? Base : (Over ? Warp : Weft);
    const Shade = Code === 7 ? (0.24 + 0.86 * Bundle) : (0.52 + 0.58 * Bundle);
    if (!P.camouflage) Base = [Yarn[0] * Shade, Yarn[1] * Shade, Yarn[2] * Shade];
    else Base = [Base[0] * Shade, Base[1] * Shade, Base[2] * Shade];
    const Slope = (Across * 2 - 1) * 0.28;
    if (Over) BumpY += Slope;
    else BumpX += Slope;
  }
  else if (Code === 11 || Code === 30)
  {
    // Hide leather cellular grain & crease network
    const [Edge, CellId] = Cellular2Cpu(U * 18, V * 18, Seed + 5.4);
    const Crease = Smoothstep(0.0, 0.14, Edge);
    const Shade = 0.76 + 0.28 * Crease + (CellId - 0.5) * 0.08;
    Base = [Base[0] * Shade, Base[1] * Shade, Base[2] * Shade];
    Rough = Clamp(Rough + (1 - Crease) * 0.14, 0.12, 0.95);
    BumpX += (1 - Crease) * 0.22 * (CellId - 0.5);
    BumpY += (1 - Crease) * 0.22;
  }
  else if (Code === 12 || Code === 25 || Code === 26)
  {
    // Concrete / porous travertine / plaster
    const Agg = Noise3Cpu(Px * 9 + Seed, Py * 9, Pz * 9);
    const Pit = Noise3Cpu(Px * 24, Py * 24, Pz * 24);
    const Pore = Pit < 0.22 ? 0.58 : 1.0;
    Base = [Mix(Base[0], Sec[0], Agg * 0.35) * Pore, Mix(Base[1], Sec[1], Agg * 0.35) * Pore, Mix(Base[2], Sec[2], Agg * 0.35) * Pore];
    Rough = Clamp(Rough + (1 - Pore) * 0.25, 0.15, 0.98);
    BumpX += (Agg - 0.5) * 0.18;
    BumpY += (Pit - 0.5) * 0.18;
  }
  else if (Code === 13 || Code === 24)
  {
    // Veined crystalline marble
    const Warp = Noise3Cpu(Px * 3.4 + Seed, Py * 3.4, Pz * 3.4) * 2.6 + Noise3Cpu(Px * 7.8, Py * 7.8, Pz * 7.8) * 0.9;
    const Vein = Math.pow(1 - Math.abs(Math.sin(Px * 4.2 + Py * 2.6 + Warp)), 5.0);
    Base = [Mix(Base[0], Sec[0], Vein * 0.85), Mix(Base[1], Sec[1], Vein * 0.85), Mix(Base[2], Sec[2], Vein * 0.85)];
    BumpX += Vein * 0.08;
  }
  else if (Code === 14 || Code === 15)
  {
    // Epidermal pores / cellulose paper ribs
    const Micro = Noise3Cpu(Px * 22 + Seed, Py * 22, Pz * 22);
    const Rib = Code === 15 && (P.paperRibs ?? 0) > 0.1 ? (Math.sin(V * 52) * 0.08) : 0;
    Base = [Mix(Base[0], Sec[0], Micro * 0.22) + Rib, Mix(Base[1], Sec[1], Micro * 0.22) + Rib, Mix(Base[2], Sec[2], Micro * 0.22) + Rib];
    BumpY += (Micro - 0.5) * 0.12 + Rib;
  }
  else if (Code === 16)
  {
    // Oxidized metal & verdigris patina
    const OxMask = Smoothstep(0.35, 0.72, Noise3Cpu(Px * 5.5 + Seed, Py * 5.5, Pz * 5.5));
    const Patina = OxMask * Clamp(Number(P.oxidation ?? 0.65), 0.15, 1);
    Base = [Mix(Base[0], Sec[0], Patina), Mix(Base[1], Sec[1], Patina), Mix(Base[2], Sec[2], Patina)];
    Metal *= (1 - Patina * 0.92);
    Rough = Mix(Rough, 0.92, Patina);
    BumpX += Patina * 0.18;
  }
  else if (Code === 17)
  {
    // Photovoltaic solar cell + silver busbars + fine grid fingers
    const Cu = Fract(U * 3.5);
    const Cv = Fract(V * 3.5);
    const Busbar = (Math.abs(Cu - 0.25) < 0.032 || Math.abs(Cu - 0.75) < 0.032) ? 1 : 0;
    const Finger = Fract(Cv * 9) < 0.09 ? 1 : 0;
    const Contact = Math.max(Busbar, Finger * 0.85);
    const Sil = [0.025, 0.065, 0.22];
    const Ag = [0.85, 0.88, 0.92];
    Base = [Mix(Sil[0], Ag[0], Contact), Mix(Sil[1], Ag[1], Contact), Mix(Sil[2], Ag[2], Contact)];
    Metal = Mix(0.28, 0.96, Contact);
    Rough = Mix(0.14, 0.24, Contact);
    Coat = 0.85;
  }
  else if (Code === 18)
  {
    // Aerodynamic hex dimples
    const [, , Dist] = Cellular2Cpu(U * 14, V * 14, 1.5);
    const Rim = Smoothstep(0.28, 0.42, Dist);
    BumpX += (Rim - 0.5) * 0.34;
    BumpY += (0.5 - Rim) * 0.34;
  }
  else if (Code === 20)
  {
    // SMD LED package, gold contacts & emitter dome
    const Cu = Fract(U * 4) - 0.5;
    const Cv = Fract(V * 4) - 0.5;
    const Rad = Math.hypot(Cu, Cv);
    const Dome = Rad < 0.28 ? 1 : 0;
    const Pad = (Math.abs(Cu) > 0.34 && Math.abs(Cv) < 0.24) ? 1 : 0;
    if (Dome)
    {
      const DieCol = ParseLinearRgb(P.radianceColour || P.tertiaryColor || "#38bdf8", [0.2, 0.8, 1.0]);
      Base = DieCol;
      Emit = [DieCol[0] * 0.85, DieCol[1] * 0.85, DieCol[2] * 0.85];
      Coat = 0.95;
      Rough = 0.06;
    }
    else if (Pad)
    {
      Base = [0.92, 0.72, 0.24];
      Metal = 0.95;
      Rough = 0.2;
    }
  }
  else if (Code === 21)
  {
    // Corrugated / spangled sheet metal
    const Rib = Math.sin(U * 26);
    BumpX += Math.cos(U * 26) * 0.38;
    const Spangle = P.sheetFinish === "galvanized" ? (Cellular2Cpu(U * 16, V * 16, Seed)[1] * 0.28 + 0.82) : (0.88 + 0.12 * Rib);
    Base = [Base[0] * Spangle, Base[1] * Spangle, Base[2] * Spangle];
  }
  else if (Code === 22)
  {
    // Staggered glazed ceramic tile / architectural brick + recessed grout
    const Rows = V * 7.5;
    const RowIdx = Math.floor(Rows);
    const Stagger = (RowIdx & 1) * Number(P.tileStagger ?? 0.5);
    const Cols = U * 5.5 + Stagger;
    const Fu = Fract(Cols);
    const Fv = Fract(Rows);
    const Gw = Clamp(Number(P.groutWidth ?? 0.06) * 1.35, 0.04, 0.18);
    const IsGrout = (Fu < Gw || Fu > 1 - Gw || Fv < Gw || Fv > 1 - Gw) ? 1 : 0;
    const TileRnd = Hash31Cpu(Math.floor(Cols), RowIdx, Seed);
    if (IsGrout)
    {
      Base = Sec;
      Rough = 0.92;
      Coat = 0;
      BumpY -= 0.28;
    }
    else
    {
      const Var = 0.86 + TileRnd * 0.28 * Number(P.tileVariation ?? 0.3);
      Base = [Base[0] * Var, Base[1] * Var, Base[2] * Var];
    }
  }
  else if (Code === 23)
  {
    // Cellular feldspar-quartz-biotite granite
    const [, CellId] = Cellular2Cpu(U * 22, V * 22, Seed + 2.2);
    const Mineral = CellId < 0.28 ? Ter : CellId < 0.65 ? Sec : Base;
    Base = [...Mineral];
    Rough = CellId < 0.28 ? 0.18 : 0.42;
    BumpX += (CellId - 0.5) * 0.18;
  }
  else if ((Code >= 27 && Code <= 28) || (Code >= 31 && Code <= 36))
  {
    // Botanical leaf veins, monocot ribs, petals, citrus peel, cactus ribs, cork bark
    const Vein = Code === 35
      ? Math.abs(Math.sin(U * 18))
      : Code === 36
        ? Noise3Cpu(Px * 5, Py * 18, Pz * 5)
        : Math.pow(Math.abs(Math.sin((U - Math.abs(V - 0.5) * 0.45) * 24)), 0.45);
    Base = [Mix(Sec[0], Base[0], Vein), Mix(Sec[1], Base[1], Vein), Mix(Sec[2], Base[2], Vein)];
    BumpX += (Vein - 0.5) * 0.24;
  }
  else if (Code === 37 || Code === 38)
  {
    // 4-Bed mineral sand ripples & glinting silicate facets
    const Ripple = Math.sin(V * 28 + Math.sin(U * 7) * 1.4) * 0.5 + 0.5;
    const [, GrainId] = Cellular2Cpu(U * 38, V * 38, Seed + 8.1);
    const BedCols = Array.isArray(P.sandBeds) && P.sandBeds.length
      ? P.sandBeds.map((B) => ParseLinearRgb(B.color, Base))
      : [Base, Sec, Ter];
    const Bed = BedCols[Math.floor(GrainId * BedCols.length) % BedCols.length];
    const Shade = 0.8 + 0.26 * Ripple;
    Base = [Bed[0] * Shade, Bed[1] * Shade, Bed[2] * Shade];
    Rough = Clamp(0.32 + GrainId * 0.38, 0.18, 0.85);
    BumpY += Math.cos(V * 28) * 0.22 + (GrainId - 0.5) * 0.26;
  }
  else if (Code >= 39 && Code <= 42)
  {
    // Confectionery: sour sugar facets, ribbon stripes, honeycomb pores, confetti beads
    if (Code === 40)
    {
      const Stripe = Math.sin((U * 9 + V * 4) * 3.14159) > 0 ? 1 : 0;
      Base = Stripe ? Base : Sec;
    }
    else
    {
      const [Edge, Cid, Dist] = Cellular2Cpu(U * (Code === 42 ? 15 : 26), V * (Code === 42 ? 15 : 26), Seed + 4.7);
      if (Code === 42 && Dist < 0.26)
      {
        const Pick = Palette[Math.floor(Cid * Palette.length) % Palette.length] || Sec;
        Base = Pick;
        Rough = 0.08;
        BumpX += (0.26 - Dist) * 0.6;
      }
      else if (Code === 39)
      {
        Rough = Mix(Rough, 0.06, Smoothstep(0.05, 0.2, Edge));
        BumpX += (Cid - 0.5) * 0.35;
      }
      else if (Code === 41 && Dist < 0.3)
      {
        Base = [Base[0] * 0.68, Base[1] * 0.68, Base[2] * 0.68];
        BumpY -= 0.25;
      }
    }
  }
  else if (Code === 43)
  {
    // FR-4 PCB Solder Mask + Etched Copper Traces + Gold ENIG Annular Via Rings
    const Gu = U * 9;
    const Gv = V * 9;
    const Cu = Fract(Gu) - 0.5;
    const Cv = Fract(Gv) - 0.5;
    const CellH = Hash31Cpu(Math.floor(Gu), Math.floor(Gv), Seed);
    const ViaR = Math.hypot(Cu, Cv);
    const IsDrill = CellH > 0.62 && ViaR < 0.13;
    const IsGoldPad = CellH > 0.62 && ViaR >= 0.13 && ViaR < 0.29;
    const Trace = !IsDrill && !IsGoldPad && (
      (CellH > 0.3 && Math.abs(Cv) < 0.09) ||
      (CellH <= 0.3 && Math.abs(Cu) < 0.09) ||
      (Math.abs(Cu + Cv) < 0.07 && CellH > 0.45)
    );
    if (IsDrill)
    {
      Base = [0.015, 0.02, 0.025];
      Rough = 0.9;
      Metal = 0;
    }
    else if (IsGoldPad)
    {
      Base = [0.95, 0.74, 0.22];
      Metal = 0.96;
      Rough = 0.15;
      BumpX += Cu * 0.3;
    }
    else if (Trace)
    {
      Base = [Mix(Base[0], Sec[0], 0.55) * 1.35, Mix(Base[1], Sec[1], 0.55) * 1.35, Mix(Base[2], Sec[2], 0.55) * 1.35];
      Metal = 0.45;
      Rough = 0.22;
      BumpY += 0.16;
    }
  }
  else if (Code === 44)
  {
    // Stepped Silicon Lithography Wafer Dies + Rainbow Diffraction + Scribe Lanes
    const Gu = Fract(U * 6.5);
    const Gv = Fract(V * 6.5);
    const Scribe = (Gu < 0.08 || Gv < 0.08) ? 1 : 0;
    const DiffAngle = (U + V) * 14;
    const Diff = [
      0.5 + 0.5 * Math.cos(DiffAngle),
      0.5 + 0.5 * Math.cos(DiffAngle + 2.094),
      0.5 + 0.5 * Math.cos(DiffAngle + 4.188),
    ];
    if (Scribe)
    {
      Base = [0.68, 0.72, 0.78];
      Metal = 0.92;
      Rough = 0.22;
    }
    else
    {
      Base = [Mix(Base[0], Diff[0], 0.38), Mix(Base[1], Diff[1], 0.38), Mix(Base[2], Diff[2], 0.38)];
      Metal = 0.88;
      Rough = 0.06;
    }
  }
  else if (Code === 45 || Code === 46)
  {
    // Subpixel RGB / Extruded Fins / Perforated Hex Screen
    if (Code === 45 && Number(P.panelMode ?? 0) < 0.5)
    {
      const Sub = Math.floor(Fract(U * 14) * 3);
      const Mask = Fract(V * 14) < 0.82 && Fract(U * 42) < 0.78 ? 1 : 0;
      const Rgb = Sub === 0 ? [1, 0.08, 0.08] : Sub === 1 ? [0.08, 1, 0.18] : [0.1, 0.35, 1];
      Base = [Rgb[0] * 0.25 * Mask, Rgb[1] * 0.25 * Mask, Rgb[2] * 0.25 * Mask];
      Emit = [Rgb[0] * 0.65 * Mask, Rgb[1] * 0.65 * Mask, Rgb[2] * 0.65 * Mask];
      Rough = 0.08;
    }
    else
    {
      const [, , Dist] = Cellular2Cpu(U * 18, V * 18, 0.5);
      const Hole = Code === 46 && Dist < 0.3 ? 1 : 0;
      if (Hole)
      {
        Base = [0.02, 0.025, 0.035];
        Metal = 0;
        Rough = 0.88;
      }
      else
      {
        BumpX += Math.sin(U * 40) * 0.28;
      }
    }
  }
  else if (Code >= 47 && Code <= 59)
  {
    // Animated / VFX Units (Magma, Hex Shield, Lidar, Frost, Caustics, Liquid Chrome, Thin-Film, Ocean)
    if (Code === 48)
    {
      // Pahoehoe Basalt & Blackbody Magma Fissures
      const [Edge] = Cellular2Cpu(U * 7.5, V * 7.5, Seed + 1.9);
      const Crack = 1 - Smoothstep(0.02, 0.15, Edge);
      const Lava = [1.0, 0.28, 0.02];
      Base = [Mix(0.03, Lava[0], Crack), Mix(0.03, Lava[1], Crack), Mix(0.035, Lava[2], Crack)];
      Emit = [Lava[0] * Crack * 1.6, Lava[1] * Crack * 1.1, Lava[2] * Crack * 0.4];
      Rough = Mix(0.86, 0.18, Crack);
    }
    else if (Code === 49 || Code === 47 || Code === 58)
    {
      // Hex Energy Shield / Voxel Dissolve / Lidar Scanlines
      const [Edge] = Cellular2Cpu(U * 11, V * 11, 0.2);
      const Line = Code === 58
        ? (Fract(V * 16) < 0.14 ? 1 : 0)
        : (1 - Smoothstep(0.03, 0.12, Edge));
      const GlowCol = ParseLinearRgb(P.radianceColour || P.secondaryColor || "#38bdf8", [0.15, 0.78, 1.0]);
      Base = [Mix(Base[0] * 0.35, GlowCol[0], Line), Mix(Base[1] * 0.35, GlowCol[1], Line), Mix(Base[2] * 0.35, GlowCol[2], Line)];
      Emit = [GlowCol[0] * Line * 1.15, GlowCol[1] * Line * 1.15, GlowCol[2] * Line * 1.15];
    }
    else if (Code === 54 || Code === 59)
    {
      // Submerged Caustics / Gerstner Ocean Waves
      const [Edge] = Cellular2Cpu(U * 9, V * 9, 2.7);
      const Caustic = Math.pow(1 - Smoothstep(0.0, 0.35, Edge), 2.5);
      Base = [Base[0] + Caustic * 0.45, Base[1] + Caustic * 0.65, Base[2] + Caustic * 0.75];
      BumpX += Math.sin(U * 22 + V * 9) * 0.22;
      BumpY += Math.cos(V * 19 - U * 7) * 0.22;
      Rough = Code === 59 ? 0.05 : Rough;
    }
    else
    {
      // Liquid Chrome / Obsidian / Frost / Wet Asphalt / Thin-Film
      const Wave = Noise3Cpu(Px * 7 + Seed, Py * 7, Pz * 7);
      BumpX += (Wave - 0.5) * 0.22;
      if (Code === 55) { Metal = 1.0; Rough = 0.03; }
      if (Code === 52) { Rough = Mix(0.75, 0.05, Smoothstep(0.45, 0.6, Wave)); }
    }
  }

  // Optional directional scratches overlay
  if (P.metalScratches || Code === 29)
  {
    const Scr = Noise3Cpu(U * 65, V * 5.5, Seed + 6.3);
    if (Scr > 0.74)
    {
      const Cut = (Scr - 0.74) * 3.8;
      Rough = Clamp(Rough + Cut * 0.28, 0.04, 1);
      Metal = Math.max(Metal, 0.75);
      BumpX += Cut * 0.25;
    }
  }

  return { Base, Rough, Metal, Coat, BumpX, BumpY, Emit };
}

export function BakeCpuCompiledShaderBallPngUrl(RawParams = {}, Size = 72)
{
  const Dim = Math.max(32, Math.min(192, Math.round(Size)));
  const Sig = `${ComputeMaterialSignature(RawParams)}@${Dim}`;
  if (CpuPngLookupBuffer.has(Sig)) return CpuPngLookupBuffer.get(Sig);

  const P = RawParams || {};
  const Pixels = new Uint8Array(Dim * Dim * 4);

  const CoatRough = Clamp(Number(P.coatRoughness ?? 0.08), 0.03, 1);
  const CoatIor = Clamp(Number(P.coatIor ?? 1.52), 1.05, 2.6);
  const BaseIor = Clamp(Number(P.ior ?? 1.5), 1.05, 2.8);
  const SpecWeight = Clamp(Number(P.specular ?? 1), 0, 1);
  const BaseDielectricF0 = Math.pow((BaseIor - 1) / (BaseIor + 1), 2) * SpecWeight;
  const CoatF0 = Math.pow((CoatIor - 1) / (CoatIor + 1), 2);
  const Iridescence = (P.iridescent || Number(P.iridescence ?? 0) > 0.05 || P.surfaceCode === 56)
    ? Clamp(Math.max(0.4, Number(P.iridescence || 0.85)), 0, 1)
    : 0;
  const FilmNm = Number(P.filmThickness ?? 340);
  const SheenAmt = Clamp(Number(P.sheen ?? 0), 0, 1);
  const SheenCol = ParseLinearRgb(P.sheenColor || "#ffffff", [1, 1, 1]);
  const Subsurface = Clamp(Math.max(Number(P.scattering ?? 0), Number(P.translucency ?? 0) * 0.65), 0, 1);
  const Translucency = Clamp(Number(P.translucency ?? 0), 0, 1);

  // Tilted AlloyStudio ShaderBall rotation basis (matches MaterialIconBaker.js)
  const Cx = Math.cos(0.28), Sx = Math.sin(0.28);
  const Cy = Math.cos(0.44), Sy = Math.sin(0.44);
  const Cz = Math.cos(-0.34), Sz = Math.sin(-0.34);

  const RotateToBall = (Vx, Vy, Vz) =>
  {
    const X1 = Vx * Cz + Vy * Sz;
    const Y1 = -Vx * Sz + Vy * Cz;
    const X2 = X1 * Cy - Vz * Sy;
    const Z2 = X1 * Sy + Vz * Cy;
    const Y3 = Y1 * Cx + Z2 * Sx;
    const Z3 = -Y1 * Sx + Z2 * Cx;
    return [X2, Y3, Z3];
  };

  // Studio 3-point softbox directions (normalized)
  const Norm3 = (X, Y, Z) =>
  {
    const L = Math.hypot(X, Y, Z) || 1;
    return [X / L, Y / L, Z / L];
  };
  const Lights = [
    { Dir: Norm3(2.8, 3.8, 3.2), Col: [2.75, 2.7, 2.62] },
    { Dir: Norm3(-3.2, 1.4, 1.8), Col: [0.85, 0.96, 1.18] },
    { Dir: Norm3(-0.6, 2.5, -3.5), Col: [1.35, 1.4, 1.52] },
  ];

  // Sphere center & radius in normalized [-1, 1] icon space (leaves bottom room for gunmetal pedestal)
  const SphereCy = -0.06;
  const SphereR = 0.74;

  for (let Py = 0; Py < Dim; Py++)
  {
    const NyScreen = ((Py + 0.5) / Dim) * 2 - 1; // -1 top .. +1 bottom
    for (let Px = 0; Px < Dim; Px++)
    {
      const NxScreen = ((Px + 0.5) / Dim) * 2 - 1;
      const OutIdx = (Py * Dim + Px) * 4;

      const Dx = NxScreen;
      const Dy = -(NyScreen - SphereCy); // +Y up
      const R2 = Dx * Dx + Dy * Dy;
      const SphereR2 = SphereR * SphereR;

      // 1. Check ShaderBall intersection
      const SphereEdgeDist = SphereR - Math.sqrt(R2);
      if (SphereEdgeDist > -0.025)
      {
        const AlphaBall = Clamp((SphereEdgeDist + 0.025) / 0.045, 0, 1);
        const ClampedR2 = Math.min(SphereR2 * 0.998, R2);
        const Dz = Math.sqrt(SphereR2 - ClampedR2);
        let WNx = Dx / SphereR;
        let WNy = Dy / SphereR;
        let WNz = Dz / SphereR;

        // Rotate into tilted ShaderBall local coordinates for lathe grooves & procedural UV
        const [Lx, Ly, Lz] = RotateToBall(WNx, WNy, WNz);

        // Signature AlloyStudio Upper Double + Lower Triple Lathe Grooves
        let GrooveDepth = 0;
        let GrooveSlope = 0;
        const EvalGroove = (Lat, Width, Amp) =>
        {
          const D = (Ly - Lat) / Width;
          if (Math.abs(D) < 2.4)
          {
            const G = Math.exp(-D * D * 1.8);
            GrooveDepth += G * Amp;
            GrooveSlope += (-2 * 1.8 * D / Width) * G * Amp;
          }
        };
        EvalGroove(0.56, 0.042, 0.22);
        EvalGroove(0.45, 0.036, 0.16);
        EvalGroove(-0.46, 0.034, 0.15);
        EvalGroove(-0.56, 0.038, 0.18);
        EvalGroove(-0.66, 0.034, 0.15);

        // Equatorial flat calibration band bevel
        const EqBand = Smoothstep(0.075, 0.045, Math.abs(Ly)) * 0.06;

        // Spherical UV in ball space
        const U = Math.atan2(Lx, Lz) / (2 * Math.PI) + 0.5;
        const V = Math.asin(Clamp(Ly, -1, 1)) / Math.PI + 0.5;

        const Surf = EvaluateCpuProceduralSurface(P, Lx * 1.35, Ly * 1.35, Lz * 1.35, U, V);

        // Perturb normal by lathe grooves + procedural bump
        WNx += Surf.BumpX * 0.65;
        WNy += Surf.BumpY * 0.65 - GrooveSlope * 0.09;
        WNz += (GrooveDepth + EqBand) * 0.15;
        const NLen = Math.hypot(WNx, WNy, WNz) || 1;
        WNx /= NLen;
        WNy /= NLen;
        WNz /= NLen;

        const NoV = Math.max(0.001, WNz); // View is (0, 0, 1)
        const GrooveAo = 1 - GrooveDepth * 0.72;

        // Thin-film spectral tint at grazing/viewing angle
        let BaseAlb = Surf.Base;
        let F0Rgb = [
          Mix(BaseDielectricF0, BaseAlb[0], Surf.Metal),
          Mix(BaseDielectricF0, BaseAlb[1], Surf.Metal),
          Mix(BaseDielectricF0, BaseAlb[2], Surf.Metal),
        ];

        if (Iridescence > 0.02)
        {
          const Phase = (FilmNm * 0.018) * NoV * 6.28318;
          const IriCol = [
            0.5 + 0.5 * Math.cos(Phase),
            0.5 + 0.5 * Math.cos(Phase + 2.094),
            0.5 + 0.5 * Math.cos(Phase + 4.188),
          ];
          F0Rgb = [
            Mix(F0Rgb[0], IriCol[0], Iridescence * 0.75),
            Mix(F0Rgb[1], IriCol[1], Iridescence * 0.75),
            Mix(F0Rgb[2], IriCol[2], Iridescence * 0.75),
          ];
          BaseAlb = [
            Mix(BaseAlb[0], IriCol[0] * 0.75, Iridescence * 0.35),
            Mix(BaseAlb[1], IriCol[1] * 0.75, Iridescence * 0.35),
            Mix(BaseAlb[2], IriCol[2] * 0.75, Iridescence * 0.35),
          ];
        }

        const AlphaRough = Math.max(0.03, Surf.Rough * Surf.Rough);
        const AlphaRough2 = AlphaRough * AlphaRough;
        const CoatAlpha = Math.max(0.02, CoatRough * CoatRough);
        const CoatAlpha2 = CoatAlpha * CoatAlpha;

        // Studio environment hemisphere + horizon reflection
        const SkyMix = WNy * 0.5 + 0.5;
        const EnvDiff = [
          Mix(0.055, 0.26, SkyMix) * GrooveAo,
          Mix(0.06, 0.28, SkyMix) * GrooveAo,
          Mix(0.075, 0.34, SkyMix) * GrooveAo,
        ];

        // Reflected vector R = 2*(N.V)*N - V where V=(0,0,1)
        const Ry = 2 * WNz * WNy;
        const Rx = 2 * WNz * WNx;
        const StudioBand = Smoothstep(-0.15, 0.55, Ry) * (0.65 + 0.55 * Smoothstep(0.2, 0.85, Rx * 0.5 + Ry * 0.7));
        const EnvSpec = (1 - Surf.Rough * 0.75) * (0.22 + 0.95 * StudioBand) * GrooveAo;

        const FresnelView = Math.pow(1 - NoV, 5);
        const FrRgb = [
          F0Rgb[0] + (Math.max(1 - Surf.Rough, F0Rgb[0]) - F0Rgb[0]) * FresnelView,
          F0Rgb[1] + (Math.max(1 - Surf.Rough, F0Rgb[1]) - F0Rgb[1]) * FresnelView,
          F0Rgb[2] + (Math.max(1 - Surf.Rough, F0Rgb[2]) - F0Rgb[2]) * FresnelView,
        ];

        let RLin = BaseAlb[0] * (1 - Surf.Metal) * EnvDiff[0] + FrRgb[0] * EnvSpec + Surf.Emit[0];
        let GLin = BaseAlb[1] * (1 - Surf.Metal) * EnvDiff[1] + FrRgb[1] * EnvSpec + Surf.Emit[1];
        let BLin = BaseAlb[2] * (1 - Surf.Metal) * EnvDiff[2] + FrRgb[2] * EnvSpec + Surf.Emit[2];

        // Evaluate 3 studio softbox lights (Cook-Torrance GGX + Clearcoat + Subsurface)
        for (const Lt of Lights)
        {
          const [LxDir, LyDir, LzDir] = Lt.Dir;
          const RawNoL = WNx * LxDir + WNy * LyDir + WNz * LzDir;
          const NoL = Math.max(0, RawNoL);
          const WrapNoL = Subsurface > 0.02 ? Math.max(0, (RawNoL + Subsurface * 0.55) / (1 + Subsurface * 0.55)) : NoL;

          if (WrapNoL > 0.0001)
          {
            const Hx = LxDir;
            const Hy = LyDir;
            const Hz = LzDir + 1;
            const HLen = Math.hypot(Hx, Hy, Hz) || 1;
            const NoH = Math.max(0, (WNx * Hx + WNy * Hy + WNz * Hz) / HLen);
            const VoH = Math.max(0, Hz / HLen);

            // GGX Normal Distribution
            const Denom = NoH * NoH * (AlphaRough2 - 1) + 1;
            const D = AlphaRough2 / Math.max(1e-5, Math.PI * Denom * Denom);
            const K = (Surf.Rough + 1) * (Surf.Rough + 1) / 8;
            const GVis = (NoL / (NoL * (1 - K) + K)) * (NoV / (NoV * (1 - K) + K));
            const FTerm = Math.pow(1 - VoH, 5);
            const SpecScale = (D * GVis) / Math.max(0.001, 4 * NoV);

            const CoatFresnel = Surf.Coat * (CoatF0 + (1 - CoatF0) * FTerm);
            const BaseAtten = 1 - CoatFresnel * 0.75;

            const DiffR = BaseAlb[0] * (1 - Surf.Metal) * (WrapNoL / Math.PI) * BaseAtten;
            const DiffG = BaseAlb[1] * (1 - Surf.Metal) * (WrapNoL / Math.PI) * BaseAtten;
            const DiffB = BaseAlb[2] * (1 - Surf.Metal) * (WrapNoL / Math.PI) * BaseAtten;

            const SpecR = (F0Rgb[0] + (1 - F0Rgb[0]) * FTerm) * SpecScale * BaseAtten;
            const SpecG = (F0Rgb[1] + (1 - F0Rgb[1]) * FTerm) * SpecScale * BaseAtten;
            const SpecB = (F0Rgb[2] + (1 - F0Rgb[2]) * FTerm) * SpecScale * BaseAtten;

            // Clearcoat GGX lobe
            let CoatSpec = 0;
            if (Surf.Coat > 0.01 && NoL > 0)
            {
              const CDen = NoH * NoH * (CoatAlpha2 - 1) + 1;
              const CD = CoatAlpha2 / Math.max(1e-5, Math.PI * CDen * CDen);
              CoatSpec = CoatFresnel * (CD * 0.25) / Math.max(0.05, NoV);
            }

            RLin += (DiffR + SpecR + CoatSpec) * Lt.Col[0] * GrooveAo;
            GLin += (DiffG + SpecG + CoatSpec) * Lt.Col[1] * GrooveAo;
            BLin += (DiffB + SpecB + CoatSpec) * Lt.Col[2] * GrooveAo;
          }
        }

        // Grazing microfibre sheen
        if (SheenAmt > 0.02)
        {
          const Grazing = Math.pow(1 - NoV, 3.2) * SheenAmt * 0.55;
          RLin += SheenCol[0] * Grazing;
          GLin += SheenCol[1] * Grazing;
          BLin += SheenCol[2] * Grazing;
        }

        // Refractive dielectric inner caustic glow when translucent
        if (Translucency > 0.15)
        {
          const Core = Math.pow(NoV, 1.8) * Translucency * 0.42;
          const RefrEdge = Math.pow(1 - NoV, 2.4) * Translucency * 0.35;
          RLin = Mix(RLin, BaseAlb[0] * (0.45 + Core) + RefrEdge, Translucency * 0.45);
          GLin = Mix(GLin, BaseAlb[1] * (0.45 + Core) + RefrEdge, Translucency * 0.45);
          BLin = Mix(BLin, BaseAlb[2] * (0.45 + Core) + RefrEdge, Translucency * 0.45);
        }

        Pixels[OutIdx] = Math.round(Math.pow(AcesFilmic(RLin), 1 / 2.2) * 255);
        Pixels[OutIdx + 1] = Math.round(Math.pow(AcesFilmic(GLin), 1 / 2.2) * 255);
        Pixels[OutIdx + 2] = Math.round(Math.pow(AcesFilmic(BLin), 1 / 2.2) * 255);
        Pixels[OutIdx + 3] = Math.round(AlphaBall * 255);
        continue;
      }

      // 2. Beveled Gunmetal AlloyStudio Pedestal beneath the ShaderBall
      // Elliptical stepped cylinder base at NyScreen in [0.58 .. 0.90]
      if (NyScreen > 0.52 && NyScreen < 0.93)
      {
        const PedT = (NyScreen - 0.56) / 0.34; // 0 top .. 1 bottom
        const HalfWidth = Mix(0.56, 0.66, Clamp(PedT, 0, 1));
        const EllipY = (NyScreen - 0.62) / 0.11;
        const TopCapDist = Math.hypot(NxScreen / 0.58, EllipY);
        const BodyMask = (PedT >= 0 && PedT <= 1 && Math.abs(NxScreen) <= HalfWidth) ? 1 : 0;
        const CapMask = TopCapDist <= 1.0 ? 1 : 0;
        const BottomCap = Math.hypot(NxScreen / 0.66, (NyScreen - 0.85) / 0.08) <= 1.0 && NyScreen >= 0.80 ? 1 : 0;

        if (CapMask || BodyMask || BottomCap)
        {
          // Soft contact shadow directly under sphere
          const ContactShadow = 1 - 0.68 * Math.exp(-(NxScreen * NxScreen) / 0.14 - Math.pow((NyScreen - 0.63) / 0.08, 2));
          // Brushed gunmetal specular gradient across cylinder X
          const CylSpec = Math.exp(-Math.pow((NxScreen + 0.22) / 0.26, 2)) * 0.42 + Math.exp(-Math.pow((NxScreen - 0.36) / 0.18, 2)) * 0.18;
          const RimBevel = CapMask && TopCapDist > 0.88 ? 0.22 : 0;
          const BaseVal = (0.045 + CylSpec * 0.16 + RimBevel * 0.14) * ContactShadow;

          // Subtle bounce reflection of the material's base colour onto the top pedestal cap
          const Bounce = CapMask ? Math.exp(-(NxScreen * NxScreen) / 0.22) * 0.09 : 0;
          const MatCol = ParseLinearRgb(P.radianceStrength > 0.1 ? P.radianceColour : P.color, [0.2, 0.4, 0.7]);

          const EdgeAa = CapMask && !BodyMask
            ? Clamp((1 - TopCapDist) * 14, 0, 1)
            : Clamp((HalfWidth - Math.abs(NxScreen)) * 18, 0, 1) * Clamp((0.92 - NyScreen) * 18, 0, 1);

          Pixels[OutIdx] = Math.round(Math.pow(Clamp(BaseVal + MatCol[0] * Bounce, 0, 1), 1 / 2.2) * 255);
          Pixels[OutIdx + 1] = Math.round(Math.pow(Clamp(BaseVal * 1.03 + MatCol[1] * Bounce, 0, 1), 1 / 2.2) * 255);
          Pixels[OutIdx + 2] = Math.round(Math.pow(Clamp(BaseVal * 1.08 + MatCol[2] * Bounce, 0, 1), 1 / 2.2) * 255);
          Pixels[OutIdx + 3] = Math.round(Clamp(EdgeAa, 0, 1) * 255);
        }
      }
    }
  }

  const Url = EncodeRgbaToPngUrl(Pixels, Dim, Dim);
  if (CpuPngLookupBuffer.size > 600)
  {
    const FirstKey = CpuPngLookupBuffer.keys().next().value;
    CpuPngLookupBuffer.delete(FirstKey);
  }
  CpuPngLookupBuffer.set(Sig, Url);
  return Url;
}

// ============================================================================
// Hardware WebGL2 GLSL ES 3.00 Procedural OpenPBR Shader Compiler & Shape Builder
// Compiles the full 60-unit GLSL source into GPU shader programs.
// ============================================================================
const WEAVE_INDEX_LOOKUP = {
  plain: 0,
  twill: 1,
  satin: 2,
  basket: 3,
  rib: 4,
  herringbone: 5,
  canvas: 6,
  houndstooth: 7,
  denim: 8,
};

function ConstructShaderBallGeometry(SegU = 72, SegV = 54)
{
  const Positions = [];
  const Normals = [];
  const Uvs = [];
  const Indices = [];

  const GrooveOffset = (Ly) =>
  {
    let D = 0;
    const G = (Lat, W, A) =>
    {
      const X = (Ly - Lat) / W;
      if (Math.abs(X) < 2.6) D -= Math.exp(-X * X * 1.9) * A;
    };
    G(0.56, 0.036, 0.042);
    G(0.45, 0.030, 0.032);
    G(-0.46, 0.030, 0.030);
    G(-0.56, 0.034, 0.036);
    G(-0.66, 0.030, 0.030);
    return D;
  };

  for (let Iv = 0; Iv <= SegV; Iv++)
  {
    const V = Iv / SegV;
    const Phi = (V - 0.5) * Math.PI;
    const SinPhi = Math.sin(Phi);
    const CosPhi = Math.cos(Phi);
    const RMod = 1.0 + GrooveOffset(SinPhi);
    const Eps = 0.006;
    const Slope = (GrooveOffset(Math.min(1, SinPhi + Eps)) - GrooveOffset(Math.max(-1, SinPhi - Eps))) / (2 * Eps);

    for (let Iu = 0; Iu <= SegU; Iu++)
    {
      const U = Iu / SegU;
      const Theta = U * Math.PI * 2;
      const Nx = CosPhi * Math.sin(Theta);
      const Ny = SinPhi;
      const Nz = CosPhi * Math.cos(Theta);

      Positions.push(Nx * RMod, Ny * RMod, Nz * RMod);
      let Bnx = Nx;
      let Bny = Ny - Slope * CosPhi * 0.65;
      let Bnz = Nz;
      const Len = Math.hypot(Bnx, Bny, Bnz) || 1;
      Normals.push(Bnx / Len, Bny / Len, Bnz / Len);
      Uvs.push(U, V);
    }
  }

  const Row = SegU + 1;
  for (let Iv = 0; Iv < SegV; Iv++)
  {
    for (let Iu = 0; Iu < SegU; Iu++)
    {
      const A = Iv * Row + Iu;
      const B = A + 1;
      const C = A + Row;
      const D = C + 1;
      Indices.push(A, C, B, B, C, D);
    }
  }

  return {
    Positions: new Float32Array(Positions),
    Normals: new Float32Array(Normals),
    Uvs: new Float32Array(Uvs),
    Indices: new Uint16Array(Indices),
  };
}

function ConstructPedestalGeometry(SegU = 56)
{
  const Positions = [];
  const Normals = [];
  const Uvs = [];
  const Indices = [];

  // Profile rings from top center -> bevel -> waist -> bottom rim
  const Rings = [
    [0.0, -0.96, 0, 1],
    [0.74, -0.96, 0.1, 0.99],
    [0.82, -1.02, 0.7, 0.7],
    [0.84, -1.24, 0.98, 0.15],
    [0.90, -1.32, 0.7, 0.7],
    [0.92, -1.42, 1.0, 0.0],
  ];

  for (let R = 0; R < Rings.length; R++)
  {
    const [Rad, Y, Nr, Ny] = Rings[R];
    for (let I = 0; I <= SegU; I++)
    {
      const U = I / SegU;
      const Th = U * Math.PI * 2;
      const S = Math.sin(Th);
      const C = Math.cos(Th);
      Positions.push(Rad * S, Y, Rad * C);
      const NLen = Math.hypot(Nr * S, Ny, Nr * C) || 1;
      Normals.push((Nr * S) / NLen, Ny / NLen, (Nr * C) / NLen);
      Uvs.push(U, R / (Rings.length - 1));
    }
  }

  const Row = SegU + 1;
  for (let R = 0; R < Rings.length - 1; R++)
  {
    for (let I = 0; I < SegU; I++)
    {
      const A = R * Row + I;
      const B = A + 1;
      const C = A + Row;
      const D = C + 1;
      Indices.push(A, B, C, B, D, C);
    }
  }

  return {
    Positions: new Float32Array(Positions),
    Normals: new Float32Array(Normals),
    Uvs: new Float32Array(Uvs),
    Indices: new Uint16Array(Indices),
  };
}

function ConstructDrapedClothGeometry(Seg = 48)
{
  const Positions = [];
  const Normals = [];
  const Uvs = [];
  const Indices = [];

  const HeightAt = (U, V) =>
  {
    const X = (U - 0.5) * 2.1;
    const Z = (V - 0.5) * 2.1;
    const Fold = 0.22 * Math.sin(X * 3.4 + Z * 1.8) + 0.11 * Math.cos(Z * 4.2 - X * 2.1);
    const Dome = 0.52 * Math.exp(-(X * X + Z * Z) * 0.95);
    return Dome + Fold - 0.22;
  };

  for (let Iv = 0; Iv <= Seg; Iv++)
  {
    const V = Iv / Seg;
    for (let Iu = 0; Iu <= Seg; Iu++)
    {
      const U = Iu / Seg;
      const X = (U - 0.5) * 2.1;
      const Z = (V - 0.5) * 2.1;
      const Y = HeightAt(U, V);
      const Eps = 0.01;
      const Dx = (HeightAt(Math.min(1, U + Eps), V) - HeightAt(Math.max(0, U - Eps), V)) / (2 * Eps * 2.1);
      const Dz = (HeightAt(U, Math.min(1, V + Eps)) - HeightAt(U, Math.max(0, V - Eps))) / (2 * Eps * 2.1);
      const NLen = Math.hypot(-Dx, 1, -Dz) || 1;
      Positions.push(X, Y, Z);
      Normals.push(-Dx / NLen, 1 / NLen, -Dz / NLen);
      Uvs.push(U, V);
    }
  }

  const Row = Seg + 1;
  for (let Iv = 0; Iv < Seg; Iv++)
  {
    for (let Iu = 0; Iu < Seg; Iu++)
    {
      const A = Iv * Row + Iu;
      const B = A + 1;
      const C = A + Row;
      const D = C + 1;
      Indices.push(A, C, B, B, C, D);
    }
  }
  return {
    Positions: new Float32Array(Positions),
    Normals: new Float32Array(Normals),
    Uvs: new Float32Array(Uvs),
    Indices: new Uint16Array(Indices),
  };
}

function ConstructRoundedBoxGeometry(Seg = 18)
{
  // Superellipsoid rounded calibration cube
  const Positions = [];
  const Normals = [];
  const Uvs = [];
  const Indices = [];
  const PowSign = (V, E) => Math.sign(V) * Math.pow(Math.abs(V), E);

  for (let Iv = 0; Iv <= Seg * 2; Iv++)
  {
    const V = Iv / (Seg * 2);
    const Phi = (V - 0.5) * Math.PI;
    for (let Iu = 0; Iu <= Seg * 3; Iu++)
    {
      const U = Iu / (Seg * 3);
      const Th = U * Math.PI * 2;
      const Cx = Math.cos(Phi) * Math.sin(Th);
      const Cy = Math.sin(Phi);
      const Cz = Math.cos(Phi) * Math.cos(Th);
      const Px = PowSign(Cx, 0.34) * 0.86;
      const Py = PowSign(Cy, 0.34) * 0.86;
      const Pz = PowSign(Cz, 0.34) * 0.86;
      const Nx = PowSign(Cx, 1.66);
      const Ny = PowSign(Cy, 1.66);
      const Nz = PowSign(Cz, 1.66);
      const NLen = Math.hypot(Nx, Ny, Nz) || 1;
      Positions.push(Px, Py, Pz);
      Normals.push(Nx / NLen, Ny / NLen, Nz / NLen);
      Uvs.push(U, V);
    }
  }

  const Row = Seg * 3 + 1;
  for (let Iv = 0; Iv < Seg * 2; Iv++)
  {
    for (let Iu = 0; Iu < Seg * 3; Iu++)
    {
      const A = Iv * Row + Iu;
      const B = A + 1;
      const C = A + Row;
      const D = C + 1;
      Indices.push(A, C, B, B, C, D);
    }
  }
  return {
    Positions: new Float32Array(Positions),
    Normals: new Float32Array(Normals),
    Uvs: new Float32Array(Uvs),
    Indices: new Uint16Array(Indices),
  };
}

function ConstructFlatPatchGeometry()
{
  return {
    Positions: new Float32Array([-1.05, -1.05, 0, 1.05, -1.05, 0, -1.05, 1.05, 0, 1.05, 1.05, 0]),
    Normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    Uvs: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    Indices: new Uint16Array([0, 1, 2, 1, 3, 2]),
  };
}

const VERTEX_SHADER_300 = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;

uniform mat4 uProjView;
uniform mat4 uWorld;
uniform mat3 uNormalMat;

out vec3 vProcPosition;
out vec3 vProcNormal;
out vec2 vProcUv;
out vec3 vProcWorldPos;
out vec3 vProcWorldNormal;

void main() {
  vProcPosition = aPosition;
  vProcNormal = normalize(aNormal);
  vProcUv = aUv;
  vec4 worldPos = uWorld * vec4(aPosition, 1.0);
  vProcWorldPos = worldPos.xyz;
  vProcWorldNormal = normalize(uNormalMat * aNormal);
  gl_Position = uProjView * worldPos;
}
`;

export function BuildProceduralFragmentShader300(SurfaceCode = 0, MetalScratches = false, PotterySurface = false)
{
  const SafeType = Math.max(0, Math.min(59, Math.floor(Number(SurfaceCode) || 0)));
  return `#version 300 es
precision highp float;
precision highp int;

#define uType ${SafeType}
#define uMetalScratches ${MetalScratches ? 1 : 0}
#define uPotterySurface ${PotterySurface ? 1 : 0}

in vec3 vProcPosition;
in vec3 vProcNormal;
in vec2 vProcUv;
in vec3 vProcWorldPos;
in vec3 vProcWorldNormal;

out vec4 fragColor;

uniform vec3 cameraPosition;
uniform vec3 uBaseColor;
uniform float uRoughness;
uniform float uMetalness;
uniform float uIor;
uniform float uSpecularWeight;
uniform float uClearcoat;
uniform float uClearcoatRoughness;
uniform float uCoatIor;
uniform float uIridescence;
uniform float uIridescenceIor;
uniform float uSheen;
uniform vec3 uSheenColor;
uniform float uSheenRoughness;
uniform float uTranslucency;
uniform vec3 uRadianceColor;
uniform float uRadianceStrength;
uniform int uCamouflage;
uniform int uRigIndex;
uniform int uChannelMode;
uniform int uIsPedestal;

uniform int uColorCount, uColorMode, uFabricMode, uFlakeLayers, uCloth, uWeave;
uniform float uFlakeWeight, uFlakeLayerDepth, uWearSoftness, uWornRoughness;
uniform float uFlakes, uFlakeFrequency, uFlakeRoughMin, uFlakeRoughMax, uFlakeMetalMin, uFlakeMetalMax, uFlakeTilt;
uniform float uScale, uDepth, uPeel, uPeelScale, uWeaveAngle, uRelief, uFiberDetail, uGrain, uWear, uScratchScale, uFuzz;
uniform vec3 uColors[12];
uniform vec3 uAverageFlakeColor;
uniform vec3 uWarpColor, uWeftColor;
uniform float uFilmThickness, uFilmVariation;
uniform float uStops[12];

float hash31(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float noise3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash31(i),hash31(i+vec3(1,0,0)),f.x),mix(hash31(i+vec3(0,1,0)),hash31(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash31(i+vec3(0,0,1)),hash31(i+vec3(1,0,1)),f.x),mix(hash31(i+vec3(0,1,1)),hash31(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 pickColor(float t){
  if(uColorMode==2)return uColors[0];
  if(uColorMode==0){vec3 c=uColors[0];for(int i=0;i<12;i++){if(i<uColorCount && t>=float(i)/float(uColorCount))c=uColors[i];}return c;}
  vec3 c=uColors[0];for(int i=1;i<12;i++){if(i<uColorCount)c=mix(c,uColors[i],clamp((t-uStops[i-1])/max(.0001,uStops[i]-uStops[i-1]),0.,1.));}return c;
}
vec3 projectionWeights(vec3 n){vec3 w=pow(abs(normalize(n)),vec3(8.));return w/max(dot(w,vec3(1.)),.0001);}
vec2 rotateUV(vec2 uv){float c=cos(uWeaveAngle),s=sin(uWeaveAngle);return mat2(c,-s,s,c)*uv;}
vec4 cellular3(vec3 p,float seed){
  vec3 cell=floor(p),local=fract(p),nearest=vec3(0.);
  float f1=1e8,f2=1e8;
  for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec3 offset=vec3(float(x),float(y),float(z)),id=cell+offset;
    vec3 site=.08+.84*vec3(hash31(id+seed),hash31(id+seed+17.31),hash31(id+seed+43.97));
    vec3 delta=offset+site-local;
    float d=dot(delta,delta);
    if(d<f1){f2=f1;f1=d;nearest=id;}else if(d<f2)f2=d;
  }
  return vec4(max(0.,sqrt(f2)-sqrt(f1)),hash31(nearest+seed+61.7),hash31(nearest+seed+127.3),hash31(nearest+seed+223.1));
}
float smoothMinimum(float a,float b,float k){float h=clamp(.5+.5*(b-a)/max(k,.0001),0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float polishHeight(float height,float wearField){
  float ceiling=mix(1.35,.22,pow(uWear*wearField,.55));
  return mix(height,smoothMinimum(height,ceiling,mix(.035,.24,uWearSoftness)),smoothstep(0.,.08,uWear));
}
vec4 twill(vec2 uv){
  uv=rotateUV(uv)*uScale;
  vec2 cell=floor(uv),f=fract(uv);
  float over=step(2.,mod(cell.x-cell.y,4.));
  if(uType==4){
    if(uWeave==0)over=mod(cell.x+cell.y,2.);
    if(uWeave==2)over=step(4.,mod(cell.x+2.*cell.y,5.));
    if(uWeave==3)over=mod(floor(cell.x*.5)+floor(cell.y*.5),2.);
    if(uWeave==4)over=mod(cell.x+floor(cell.y*.5),2.);
    if(uWeave==5){float reverse=mod(cell.x,16.);float chevron=reverse<8.?reverse:15.-reverse;over=step(2.,mod(chevron-cell.y,4.));}
    if(uWeave==6)over=mod(floor(cell.x*.5)+cell.y,2.);
    if(uWeave==8)over=step(3.,mod(cell.x-cell.y,4.));
  }
  float across=mix(f.x,f.y,over),coord=mix(uv.x,uv.y,over);
  float edge=min(across,1.-across);
  float bundle=sqrt(max(0.,1.-pow(across*2.-1.,2.)));
  float gap=smoothstep(.008,.045,edge);
  float along=mix(uv.y,uv.x,over);
  float floatLength=(uType==4 && uWeave==2)?5.:(uType==4 && uWeave==8)?3.:(uType==4 && uWeave==0)?1.:2.;
  float arch=.86+.14*cos((fract(along/floatLength)*2.-1.)*3.14159);
  float freq=coord*6.283*uFiberDetail;
  float fiber=(sin(freq)*.5+.5)*(1.-smoothstep(.5,3.1,fwidth(freq)));
  float height=bundle*gap*arch;
  float light=(.32+.68*bundle)*gap*(.86+.14*fiber);
  if(uType==4 && uFabricMode==3)light*=.88+.16*noise3(vec3(uv*.6,3.));
  if(uType==4 && uWeave==2)light=(.72+.28*bundle)*(.91+.09*fiber)*mix(.9,1.,gap);
  float yarnResolved=1.-smoothstep(.22,.95,max(fwidth(uv.x),fwidth(uv.y)));
  float meanLight=(uType==4 && uWeave==2)?.86:.69;
  return vec4(mix(meanLight,light,yarnResolved),mix(.63,height,yarnResolved),mix((uWeave==2 && uType==4)?.2:(uWeave==8 && uType==4)?.25:.5,over,yarnResolved),fiber*yarnResolved);
}
vec3 reliefNormal(float height,vec3 n,vec3 position){
  vec3 q0=dFdx(position),q1=dFdy(position);
  vec3 r1=cross(q1,n),r2=cross(n,q0);
  float det=dot(q0,r1);
  vec3 grad=sign(det)*(dFdx(height)*r1+dFdy(height)*r2);
  return normalize(max(abs(det),1e-10)*n-grad);
}

float flakeMask=0.,flakeRandom=.5,flakeResolved=1.,surfaceHeight=0.,peelHeight=0.,wearMask=0.;
${EXTENDED_SURFACE_GLSL}
${ARCHITECTURAL_GLSL}
${SAND_GLSL}
${BOTANICAL_GLSL}
${ANIMATED_VFX_GLSL}
vec2 yarnUV=vec2(0.);
float yarnDirection=0.;

float pow2(float x) { return x * x; }

vec3 evalGgxlobe(vec3 N, vec3 V, vec3 L, float rough, vec3 F0, out vec3 FOut) {
  vec3 H = normalize(V + L);
  float NoV = max(dot(N, V), 0.001);
  float NoL = max(dot(N, L), 0.0);
  float NoH = max(dot(N, H), 0.0);
  float VoH = max(dot(V, H), 0.0);
  float a = max(0.025, rough * rough);
  float a2 = a * a;
  float denom = NoH * NoH * (a2 - 1.0) + 1.0;
  float D = a2 / max(1e-6, 3.14159265 * denom * denom);
  float k = pow2(rough + 1.0) / 8.0;
  float G = (NoL / (NoL * (1.0 - k) + k)) * (NoV / (NoV * (1.0 - k) + k));
  FOut = F0 + (vec3(1.0) - F0) * pow(1.0 - VoH, 5.0);
  return (D * G * FOut) / max(0.001, 4.0 * NoV);
}

void main() {
  vec3 V = normalize(cameraPosition - vProcWorldPos);
  vec3 normal = normalize(vProcWorldNormal);

  // Gunmetal calibration pedestal shading
  if (uIsPedestal == 1) {
    float contactShadow = 1.0 - 0.62 * exp(-dot(vProcWorldPos.xz, vProcWorldPos.xz) * 2.4) * smoothstep(-1.25, -0.92, vProcWorldPos.y);
    vec3 pAlb = vec3(0.055, 0.058, 0.066);
    vec3 pF0 = vec3(0.48, 0.50, 0.54);
    vec3 L1 = normalize(vec3(2.8, 3.8, 3.2));
    vec3 L2 = normalize(vec3(-3.2, 1.6, 1.8));
    vec3 Ftmp;
    vec3 col = pAlb * (0.28 + 0.35 * max(normal.y, 0.0)) * contactShadow;
    col += (evalGgxlobe(normal, V, L1, 0.32, pF0, Ftmp) * max(dot(normal, L1), 0.0) * 2.2) * contactShadow;
    col += (evalGgxlobe(normal, V, L2, 0.38, pF0, Ftmp) * max(dot(normal, L2), 0.0) * 0.9) * contactShadow;
    col += uBaseColor * 0.07 * max(normal.y, 0.0) * exp(-dot(vProcWorldPos.xz, vProcWorldPos.xz) * 1.8);
    vec3 mapped = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);
    fragColor = vec4(pow(mapped, vec3(1.0 / 2.2)), 1.0);
    return;
  }

  vec4 diffuseColor = vec4(uBaseColor, 1.0);
  float roughnessFactor = uRoughness;
  float metalnessFactor = uMetalness;

  vec3 pp = uCloth == 1 ? vec3(vProcUv * 4.9, 0.0) : vProcPosition;
  vec3 weights = projectionWeights(vProcNormal);
  float grain = noise3(pp * uScale);
  peelHeight = (noise3(pp * uPeelScale) + 0.35 * noise3(pp * uPeelScale * 2.1)) * uPeel * 0.003;

  if (uCamouflage == 1 && uColorCount >= 2) {
    float cw1 = noise3(pp * 2.3 + 4.1);
    float cw2 = noise3(pp * 5.1 + vec3(cw1 * 1.6));
    float ct = clamp(cw1 * 0.62 + cw2 * 0.38, 0.0, 0.999);
    diffuseColor.rgb = pickColor(ct);
  }

  if(uType==0){
    vec3 base=diffuseColor.rgb*exp(-uDepth*.28);
    vec3 blended=base;
    float maskTotal=0.,randomTotal=0.;
    vec3 domain=pp*uFlakeFrequency;
    float footprint=max(length(dFdx(domain)),length(dFdy(domain)));
    float detail=1.-smoothstep(.55,1.6,footprint);
    if(detail>.001){
      vec3 warp=vec3(noise3(domain*.31),noise3(domain*.31+11.7),noise3(domain*.31+37.4))-.5;
      for(int layer=0;layer<4;layer++)if(layer<uFlakeLayers){
        float l=float(layer),depth=float(uFlakeLayers-1-layer)/max(float(uFlakeLayers-1),1.);
        vec3 q=domain*(.71+l*.37)+warp*.7+vec3(l*27.17,l*51.73,l*19.43);
        q=mat3(.80,.36,-.48,-.60,.48,-.64,0.,.80,.60)*q;
        vec4 cell=cellular3(q,l*97.3+4.1);
        float aa=max(fwidth(cell.x)*.65,.009);
        float inset=.018+cell.w*.07;
        float interior=smoothstep(inset-aa,inset+aa,cell.x);
        float occupied=step(1.-uFlakes*.55,cell.y);
        float opacity=interior*occupied;
        vec3 tint=pickColor(cell.z);
        tint=mix(tint,base,depth*uFlakeLayerDepth*.72);
        blended=mix(blended,tint,opacity);
        randomTotal=mix(randomTotal,cell.w,opacity);
        maskTotal=opacity+maskTotal*(1.-opacity);
      }
    }
    float meanMask=1.-pow(1.-uFlakes*.31,float(uFlakeLayers));
    vec3 farTint=mix(uAverageFlakeColor,base,uFlakeLayerDepth*.26);
    diffuseColor.rgb=mix(base,mix(mix(base,farTint,meanMask),blended,detail),uFlakeWeight);
    flakeMask=mix(meanMask,maskTotal,detail)*uFlakeWeight;
    flakeRandom=mix(.5,randomTotal,detail);flakeResolved=detail;
  }else if(uType==1){diffuseColor.rgb*=.92+.1*noise3(pp*vec3(uScale,5.,uScale));surfaceHeight=noise3(pp*uScale)*uGrain*.003;}
  else if(uType==2){diffuseColor.rgb*=.6+.65*grain;surfaceHeight=grain*.003*uDepth;}
  else if(uType==3){diffuseColor.rgb*=.84+.22*grain;surfaceHeight=grain*.002*uDepth;}
  else if(uType==4 || uType==7){
    vec4 tx=twill(pp.yz),ty=twill(pp.xz),tz=twill(pp.xy);
    vec4 weave=tx*weights.x+ty*weights.y+tz*weights.z;
    if(uCloth==1)weave=twill(vProcUv*4.9);
    if(uType==7){diffuseColor.rgb*=.18+weave.x*.82;}
    else if(uFabricMode==0 || uFabricMode==3 || uFabricMode==4){
      vec3 yarnColor=uCamouflage==1 ? diffuseColor.rgb : mix(uWarpColor,uWeftColor,weave.z);
      diffuseColor.rgb=yarnColor*(.48+weave.x*.58);
    }else{
      float nap=noise3(pp*vec3(uScale*18.,uScale*4.,uScale*18.));
      diffuseColor.rgb*=.68+.36*nap;
    }
    surfaceHeight=(uType==4 && (uFabricMode==1 || uFabricMode==2)?grain*.15:weave.y)*uRelief*.022/max(uScale,.01);
    if(uType==4){
      float fiberNap=noise3(pp*vec3(uScale*18.,uScale*4.,uScale*18.));
      surfaceHeight+=fiberNap*uFuzz*.0004;
      diffuseColor.rgb*=1.-uFuzz*.12+uFuzz*fiberNap*.24;
    }
  }else if(uType==6){
    float phase=length(pp.xy)*uScale*3.3;
    float lines=sin(phase)*.5*(1.-smoothstep(.5,3.1,fwidth(phase)))+.5;
    diffuseColor.rgb*=.84+lines*.14;surfaceHeight=lines*.0001*uDepth;
  }else if(uType>=8 && uType<=11){
    float micro=noise3(pp*uScale)+.3*noise3(pp*uScale*2.7);
    if(uType==11){
      vec3 hide=hideGrain(pp);
      micro=hide.x;
      leatherGrain=hide.x;leatherFold=hide.y;
      diffuseColor.rgb*=1.-hide.y*.035-hide.z*.02;
    }
    float patchNoise=noise3(pp*5.3)+.28*noise3(pp*11.7);
    float transition=mix(.035,.32,uWearSoftness);
    float wearField=smoothstep(.5-transition,.72+transition,patchNoise);
    float polished=polishHeight(micro,wearField);
    float removed=max(0.,micro-polished);
    wearMask=smoothstep(.005,.24,removed);
    surfaceHeight=polished*uGrain*(uType==11?.003:.004);
    diffuseColor.rgb*=1.-uGrain*.12+micro*uGrain*.15;
  }
  ${EXTENDED_SURFACE_COLOR}
  ${ARCHITECTURAL_COLOR}
  ${SAND_COLOR}
  if(uType==22 && uPotterySurface==1)surfaceHeight=(noise3(pp*220.)-.5)*.00004*(1.-smoothstep(.5,1.5,length(fwidth(pp*220.))));
  ${BOTANICAL_COLOR}
  ${ANIMATED_VFX_COLOR}
  #if uMetalScratches == 1
  vec3 metalCuts=scratchField(surfaceUV(pp,weights));
  scratchMask=metalCuts.x;surfaceHeight+=metalCuts.y;
  diffuseColor.rgb*=1.-scratchMask*.11;
  #endif

  // Roughness & Metalness modulation from procedural units
  if(uType==0)roughnessFactor=mix(roughnessFactor,mix(uFlakeRoughMin,uFlakeRoughMax,flakeRandom),flakeMask);
  if(uType>=8 && uType<=11)roughnessFactor=mix(clamp(roughnessFactor+uGrain*(grain-.5)*.16,.025,1.),uWornRoughness,wearMask);
  if(uType==12)roughnessFactor=mix(roughnessFactor,.24,uMoisture*.7);
  if(uType==16)roughnessFactor=mix(roughnessFactor,.94,oxideMask);
  if(uType==21 && uSheetFinish>0)roughnessFactor=mix(clamp(roughnessFactor+(sheetRoughness-.5)*uSheetSpangle*.24,.04,1.),.88,sheetOxide);
  #if uType == 37 || uType == 38
    roughnessFactor=sandRoughness;
  #endif
  if(uType==17)roughnessFactor=mix(roughnessFactor,.22,contactMask);
  if(uType==20)roughnessFactor=mix(mix(roughnessFactor,.08,ledLens),.22,ledContact);
  if(uType==22)roughnessFactor=mix(roughnessFactor,.93,groutMask);
  if(uType==30)roughnessFactor=clamp(roughnessFactor+bioJoint*.065+(leatherGrain-.5)*.035,.12,.95);
  if(uType==11)roughnessFactor=clamp(roughnessFactor+leatherFold*.06-(leatherGrain-.5)*.05,.18,.95);
  if(uType==34 || uType==35)roughnessFactor=mix(roughnessFactor,min(1.,roughnessFactor+.24),bioPore);
  if(uType==39)roughnessFactor=mix(roughnessFactor,.05,candyCrystalMask);
  if(uType==41)roughnessFactor=mix(roughnessFactor,.46,candyCrystalMask);
  if(uType==42)roughnessFactor=mix(roughnessFactor,.09,candySpeckleMask);
  if(uType==43){roughnessFactor=mix(roughnessFactor,.16,engPadMask);roughnessFactor=mix(roughnessFactor,.88,engHoleMask);}
  if(uType==44)roughnessFactor=mix(roughnessFactor,.22,engPadMask);
  if(uType==45 && uPanelMode>=0.5 && uPanelMode<1.5)roughnessFactor=mix(roughnessFactor,.62,engHoleMask);
  if(uType==46 && uPanelMode<0.5)roughnessFactor=mix(roughnessFactor,.85,engHoleMask);
  if(uType>=47 && uType<=59 && vfxRoughOverride>=0.0)roughnessFactor=vfxRoughOverride;
  if(uType==29 || uMetalScratches==1)roughnessFactor=mix(roughnessFactor,min(1.,roughnessFactor+.3),scratchMask);

  if(uType==0)metalnessFactor=mix(metalnessFactor,mix(uFlakeMetalMin,uFlakeMetalMax,flakeRandom),flakeMask);
  if(uType==16)metalnessFactor*=1.-oxideMask;
  if(uType==21 && uSheetFinish>0)metalnessFactor*=1.-sheetOxide;
  if(uType==17)metalnessFactor=mix(.25,.96,contactMask);
  if(uType==20)metalnessFactor=ledContact*.92;
  if(uType>=43 && uType<=46)metalnessFactor=clamp(max(metalnessFactor*(1.-engHoleMask),engMetalMask),0.,1.);
  if(uType>=47 && uType<=59 && vfxMetalOverride>=0.0)metalnessFactor=vfxMetalOverride;

  // Relief normal perturbation
  normal = reliefNormal(surfaceHeight + peelHeight * 0.2, normal, vProcWorldPos);
  #if uType == 37 || uType == 38
    vec3 sandT=normalize(cross(normal,abs(normal.y)<.95?vec3(0,1,0):vec3(1,0,0)));
    vec3 sandB=cross(normal,sandT);
    normal=normalize(normal+sandT*sandFacet.x+sandB*sandFacet.y);
  #endif
  if(uType==0){
    vec3 tangent=normalize(cross(normal,abs(normal.y)<.95?vec3(0,1,0):vec3(1,0,0)));
    vec3 bitangent=cross(normal,tangent);
    float angle=flakeRandom*6.283;
    normal=normalize(normal+(tangent*cos(angle)+bitangent*sin(angle))*uFlakeTilt*flakeMask*flakeResolved);
  }
  if(uType==39 && candyCrystalMask>.01){
    vec3 ct=normalize(cross(normal,abs(normal.y)<.95?vec3(0,1,0):vec3(1,0,0)));
    vec3 cb=cross(normal,ct);
    normal=normalize(mix(normal,normalize(ct*candyFacetDir.x+cb*candyFacetDir.y+normal*candyFacetDir.z),candyCrystalMask*.42));
  }

  float coatWeight = uClearcoat;
  if(uType==20)coatWeight *= ledLens;
  if(uType==22)coatWeight *= 1.0 - groutMask;

  // Diagnostic channel isolation modes
  if (uChannelMode == 1) { fragColor = vec4(pow(clamp(diffuseColor.rgb, 0.0, 1.0), vec3(1.0/2.2)), 1.0); return; }
  if (uChannelMode == 2) { fragColor = vec4(vec3(clamp(roughnessFactor, 0.0, 1.0)), 1.0); return; }
  if (uChannelMode == 3) { fragColor = vec4(vec3(clamp(metalnessFactor, 0.0, 1.0)), 1.0); return; }
  if (uChannelMode == 4) { fragColor = vec4(normal * 0.5 + 0.5, 1.0); return; }
  if (uChannelMode == 5) { fragColor = vec4(vec3(clamp(coatWeight, 0.0, 1.0)), 1.0); return; }
  if (uChannelMode == 6) { fragColor = vec4(vec3(clamp(max(uTranslucency, uScattering), 0.0, 1.0)), 1.0); return; }

  // Cutout / dissolve alpha masks
  float outAlpha = 1.0;
  if (uType == 27 || uType == 28) {
    if (surfaceCoverage < 0.001) discard;
    outAlpha = surfaceCoverage;
  }
  if (uType == 47 && vfxDiscardMask > 0.5) discard;
  if (uType == 49 && vfxAlphaOverride >= 0.0) outAlpha = max(0.25, vfxAlphaOverride);

  // OpenPBR Multi-Lobe Evaluation
  float NoV = max(dot(normal, V), 0.001);
  float baseF0Scalar = pow2((uIor - 1.0) / (uIor + 1.0)) * uSpecularWeight;
  vec3 F0 = mix(vec3(baseF0Scalar), diffuseColor.rgb, metalnessFactor);

  if (uIridescence > 0.01) {
    float filmNm = uFilmThickness + (noise3(pp * 3.7) - 0.5) * uFilmVariation;
    float phase = filmNm * 0.018 * NoV * 6.28318;
    vec3 iriCol = 0.5 + 0.5 * cos(phase + vec3(0.0, 2.094, 4.188));
    F0 = mix(F0, iriCol, uIridescence * 0.78);
    diffuseColor.rgb = mix(diffuseColor.rgb, iriCol * 0.8, uIridescence * 0.32);
  }

  vec3 coatNormal = reliefNormal(peelHeight, normalize(vProcWorldNormal), vProcWorldPos);
  vec3 coatF0 = vec3(pow2((uCoatIor - 1.0) / (uCoatIor + 1.0)));

  // Studio Rig Selection (0=Softbox, 1=Track, 2=Showroom, 3=Grazing)
  vec3 LDirs[3];
  vec3 LCols[3];
  if (uRigIndex == 1) {
    LDirs[0] = normalize(vec3(1.2, 4.2, 1.6)); LCols[0] = vec3(3.2, 3.0, 2.75);
    LDirs[1] = normalize(vec3(-2.6, 2.8, 2.2)); LCols[1] = vec3(1.1, 1.25, 1.5);
    LDirs[2] = normalize(vec3(0.0, 1.4, -3.5)); LCols[2] = vec3(1.5, 1.5, 1.65);
  } else if (uRigIndex == 2) {
    LDirs[0] = normalize(vec3(3.4, 2.6, 2.4)); LCols[0] = vec3(2.9, 2.85, 2.8);
    LDirs[1] = normalize(vec3(-3.4, 2.6, 2.4)); LCols[1] = vec3(2.1, 2.2, 2.4);
    LDirs[2] = normalize(vec3(0.0, 4.0, -2.0)); LCols[2] = vec3(1.6, 1.7, 1.9);
  } else if (uRigIndex == 3) {
    LDirs[0] = normalize(vec3(4.2, 0.8, 1.1)); LCols[0] = vec3(3.4, 3.1, 2.7);
    LDirs[1] = normalize(vec3(-3.8, 0.6, 1.4)); LCols[1] = vec3(1.1, 1.35, 1.75);
    LDirs[2] = normalize(vec3(0.0, 3.2, -2.8)); LCols[2] = vec3(1.2, 1.25, 1.35);
  } else {
    LDirs[0] = normalize(vec3(2.8, 3.8, 3.2)); LCols[0] = vec3(2.75, 2.7, 2.62);
    LDirs[1] = normalize(vec3(-3.2, 1.4, 1.8)); LCols[1] = vec3(0.9, 1.02, 1.24);
    LDirs[2] = normalize(vec3(-0.6, 2.5, -3.5)); LCols[2] = vec3(1.4, 1.45, 1.58);
  }

  // Indirect studio environment
  vec3 R = reflect(-V, normal);
  float sky = normal.y * 0.5 + 0.5;
  vec3 envDiff = mix(vec3(0.05, 0.055, 0.07), vec3(0.26, 0.28, 0.34), sky) * uAoIntensity;
  float studioStrip = smoothstep(-0.15, 0.6, R.y) * (0.62 + 0.58 * smoothstep(0.15, 0.85, R.x * 0.5 + R.y * 0.7));
  vec3 envSpec = vec3((1.0 - roughnessFactor * 0.74) * (0.24 + 0.96 * studioStrip)) * uAoIntensity;
  vec3 Fr = F0 + (max(vec3(1.0 - roughnessFactor), F0) - F0) * pow(1.0 - NoV, 5.0);

  vec3 totalRadiance = diffuseColor.rgb * (1.0 - metalnessFactor) * envDiff + Fr * envSpec;

  for (int i = 0; i < 3; i++) {
    vec3 L = LDirs[i];
    float rawNoL = dot(normal, L);
    float NoL = max(rawNoL, 0.0);
    float wrapNoL = uScattering > 0.02 ? max(0.0, (rawNoL + uScattering * 0.55) / (1.0 + uScattering * 0.55)) : NoL;
    if (wrapNoL > 0.0001) {
      vec3 Fbase;
      vec3 spec = evalGgxlobe(normal, V, L, roughnessFactor, F0, Fbase);
      vec3 Fcoat = vec3(0.0);
      vec3 coatSpec = vec3(0.0);
      if (coatWeight > 0.01 && NoL > 0.0) {
        coatSpec = evalGgxlobe(coatNormal, V, L, uClearcoatRoughness, coatF0, Fcoat) * coatWeight;
      }
      vec3 coatAtten = 1.0 - Fcoat * coatWeight * 0.75;
      vec3 diff = diffuseColor.rgb * (1.0 - metalnessFactor) * (wrapNoL / 3.14159265) * coatAtten;
      totalRadiance += (diff + spec * NoL * coatAtten + coatSpec * max(dot(coatNormal, L), 0.0)) * LCols[i] * uAoIntensity;
    }
  }

  if (uSheen > 0.01) {
    float sheenTerm = pow(1.0 - NoV, mix(2.2, 4.8, 1.0 - uSheenRoughness)) * uSheen * 0.58;
    totalRadiance += uSheenColor * sheenTerm;
  }

  if (uTranslucency > 0.12) {
    float core = pow(NoV, 1.8) * uTranslucency * 0.45;
    float edgeGlow = pow(1.0 - NoV, 2.4) * uTranslucency * 0.35;
    totalRadiance = mix(totalRadiance, diffuseColor.rgb * (0.45 + core) + vec3(edgeGlow), uTranslucency * 0.42);
  }

  // Emissive Radiance (Direct + LED + Subpixel + VFX)
  vec3 totalEmissiveRadiance = uRadianceColor * uRadianceStrength;
  if (uType == 20) totalEmissiveRadiance = max(totalEmissiveRadiance, uRadianceColor * 1.6) * emitterMask;
  if (uType == 45) totalEmissiveRadiance += engEmitColor * engEmitMask * max(0.8, uEmissionScale);
  if (uType >= 47 && uType <= 59) totalEmissiveRadiance += vfxEmitColor * vfxEmitMask * max(1.0, uEmissionScale);
  totalRadiance += totalEmissiveRadiance;

  vec3 mapped = clamp((totalRadiance * (2.51 * totalRadiance + 0.03)) / (totalRadiance * (2.43 * totalRadiance + 0.59) + 0.14), 0.0, 1.0);
  fragColor = vec4(pow(mapped, vec3(1.0 / 2.2)), outAlpha);
}
`;
}

// ============================================================================
// Shared Offscreen WebGL2 Compiler & Async GPU Preview Baker
// ============================================================================
let SharedBakerState = null;

function UploadMeshVao(Gl, Geo)
{
  const Vao = Gl.createVertexArray();
  Gl.bindVertexArray(Vao);

  const PosBuf = Gl.createBuffer();
  Gl.bindBuffer(Gl.ARRAY_BUFFER, PosBuf);
  Gl.bufferData(Gl.ARRAY_BUFFER, Geo.Positions, Gl.STATIC_DRAW);
  Gl.enableVertexAttribArray(0);
  Gl.vertexAttribPointer(0, 3, Gl.FLOAT, false, 0, 0);

  const NormBuf = Gl.createBuffer();
  Gl.bindBuffer(Gl.ARRAY_BUFFER, NormBuf);
  Gl.bufferData(Gl.ARRAY_BUFFER, Geo.Normals, Gl.STATIC_DRAW);
  Gl.enableVertexAttribArray(1);
  Gl.vertexAttribPointer(1, 3, Gl.FLOAT, false, 0, 0);

  const UvBuf = Gl.createBuffer();
  Gl.bindBuffer(Gl.ARRAY_BUFFER, UvBuf);
  Gl.bufferData(Gl.ARRAY_BUFFER, Geo.Uvs, Gl.STATIC_DRAW);
  Gl.enableVertexAttribArray(2);
  Gl.vertexAttribPointer(2, 2, Gl.FLOAT, false, 0, 0);

  const IdxBuf = Gl.createBuffer();
  Gl.bindBuffer(Gl.ELEMENT_ARRAY_BUFFER, IdxBuf);
  Gl.bufferData(Gl.ELEMENT_ARRAY_BUFFER, Geo.Indices, Gl.STATIC_DRAW);

  Gl.bindVertexArray(null);
  return { Vao, Count: Geo.Indices.length };
}

function InitWebGlContextState(Canvas)
{
  if (!Canvas || typeof Canvas.getContext !== "function") return null;
  let Gl = null;
  try
  {
    Gl = Canvas.getContext("webgl2", {
      alpha: true,
      antialias: true,
      depth: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    });
  }
  catch
  {
    Gl = null;
  }
  if (!Gl) return null;

  const VertShader = Gl.createShader(Gl.VERTEX_SHADER);
  Gl.shaderSource(VertShader, VERTEX_SHADER_300);
  Gl.compileShader(VertShader);
  if (!Gl.getShaderParameter(VertShader, Gl.COMPILE_STATUS))
  {
    return null;
  }

  return {
    Canvas,
    Gl,
    VertShader,
    Programs: new Map(),
    Shapes: {
      Sphere: UploadMeshVao(Gl, ConstructShaderBallGeometry()),
      Pedestal: UploadMeshVao(Gl, ConstructPedestalGeometry()),
      Cloth: UploadMeshVao(Gl, ConstructDrapedClothGeometry()),
      Box: UploadMeshVao(Gl, ConstructRoundedBoxGeometry()),
      Patch: UploadMeshVao(Gl, ConstructFlatPatchGeometry()),
    },
  };
}

function AcquireCompiledProgram(Ctx, P)
{
  const Code = Math.max(0, Math.min(59, Math.floor(Number(P.surfaceCode) || 0)));
  const Scr = P.metalScratches ? 1 : 0;
  const Pot = P.potterySurface ? 1 : 0;
  const Key = `${Code}_${Scr}_${Pot}`;
  if (Ctx.Programs.has(Key)) return Ctx.Programs.get(Key);

  const { Gl, VertShader } = Ctx;
  const FragSrc = BuildProceduralFragmentShader300(Code, Boolean(Scr), Boolean(Pot));
  const Frag = Gl.createShader(Gl.FRAGMENT_SHADER);
  Gl.shaderSource(Frag, FragSrc);
  Gl.compileShader(Frag);
  if (!Gl.getShaderParameter(Frag, Gl.COMPILE_STATUS))
  {
    Gl.deleteShader(Frag);
    Ctx.Programs.set(Key, null);
    return null;
  }

  const Prog = Gl.createProgram();
  Gl.attachShader(Prog, VertShader);
  Gl.attachShader(Prog, Frag);
  Gl.linkProgram(Prog);
  Gl.deleteShader(Frag);
  if (!Gl.getProgramParameter(Prog, Gl.LINK_STATUS))
  {
    Gl.deleteProgram(Prog);
    Ctx.Programs.set(Key, null);
    return null;
  }

  const Entry = { Prog, Locs: new Map() };
  Ctx.Programs.set(Key, Entry);
  return Entry;
}

function Loc(Gl, Entry, Name)
{
  if (Entry.Locs.has(Name)) return Entry.Locs.get(Name);
  const L = Gl.getUniformLocation(Entry.Prog, Name);
  Entry.Locs.set(Name, L);
  return L;
}

function BuildPerspectiveLookAt(Aspect, CamPos, Target = [0, -0.14, 0], FovDeg = 32)
{
  const F = 1.0 / Math.tan((FovDeg * Math.PI) / 360);
  const Near = 0.2;
  const Far = 20.0;
  const Nf = 1 / (Near - Far);
  const Proj = [
    F / Aspect, 0, 0, 0,
    0, F, 0, 0,
    0, 0, (Far + Near) * Nf, -1,
    0, 0, 2 * Far * Near * Nf, 0,
  ];

  let Zx = CamPos[0] - Target[0];
  let Zy = CamPos[1] - Target[1];
  let Zz = CamPos[2] - Target[2];
  const ZLen = Math.hypot(Zx, Zy, Zz) || 1;
  Zx /= ZLen; Zy /= ZLen; Zz /= ZLen;

  let Xx = Zy * 0 - Zz * 1; // cross([0,1,0], Z) -> [Zz, 0, -Zx]
  Xx = Zz;
  let Xy = 0;
  let Xz = -Zx;
  const XLen = Math.hypot(Xx, Xy, Xz) || 1;
  Xx /= XLen; Xz /= XLen;

  const Yx = Zy * Xz - Zz * Xy;
  const Yy = Zz * Xx - Zx * Xz;
  const Yz = Zx * Xy - Zy * Xx;

  const View = [
    Xx, Yx, Zx, 0,
    Xy, Yy, Zy, 0,
    Xz, Yz, Zz, 0,
    -(Xx * CamPos[0] + Xy * CamPos[1] + Xz * CamPos[2]),
    -(Yx * CamPos[0] + Yy * CamPos[1] + Yz * CamPos[2]),
    -(Zx * CamPos[0] + Zy * CamPos[1] + Zz * CamPos[2]),
    1,
  ];

  const Out = new Float32Array(16);
  for (let Col = 0; Col < 4; Col++)
  {
    for (let Row = 0; Row < 4; Row++)
    {
      Out[Col * 4 + Row] =
        Proj[0 * 4 + Row] * View[Col * 4 + 0] +
        Proj[1 * 4 + Row] * View[Col * 4 + 1] +
        Proj[2 * 4 + Row] * View[Col * 4 + 2] +
        Proj[3 * 4 + Row] * View[Col * 4 + 3];
    }
  }
  return Out;
}

function BuildEulerModelMatrix(Rx, Ry, Rz)
{
  const Cx = Math.cos(Rx), Sx = Math.sin(Rx);
  const Cy = Math.cos(Ry), Sy = Math.sin(Ry);
  const Cz = Math.cos(Rz), Sz = Math.sin(Rz);

  const M00 = Cy * Cz;
  const M01 = Sx * Sy * Cz + Cx * Sz;
  const M02 = -Cx * Sy * Cz + Sx * Sz;
  const M10 = -Cy * Sz;
  const M11 = -Sx * Sy * Sz + Cx * Cz;
  const M12 = Cx * Sy * Sz + Sx * Cz;
  const M20 = Sy;
  const M21 = -Sx * Cy;
  const M22 = Cx * Cy;

  return {
    World: new Float32Array([M00, M01, M02, 0, M10, M11, M12, 0, M20, M21, M22, 0, 0, 0, 0, 1]),
    NormalMat: new Float32Array([M00, M01, M02, M10, M11, M12, M20, M21, M22]),
  };
}

function BindMaterialUniforms(Gl, Entry, P, TimeSec, CamPos, GeometryName, RigIndex, ChannelMode)
{
  const Set1f = (N, V) => { const L = Loc(Gl, Entry, N); if (L) Gl.uniform1f(L, Number(V) || 0); };
  const Set1i = (N, V) => { const L = Loc(Gl, Entry, N); if (L) Gl.uniform1i(L, Math.round(Number(V) || 0)); };
  const Set3f = (N, Rgb) => { const L = Loc(Gl, Entry, N); if (L) Gl.uniform3f(L, Rgb[0], Rgb[1], Rgb[2]); };

  const BaseCol = ParseLinearRgb(P.color, [0.24, 0.48, 0.85]);
  const SecCol = ParseLinearRgb(P.secondaryColor || P.colors?.[0] || P.color, BaseCol);
  const TerCol = ParseLinearRgb(P.tertiaryColor || P.colors?.[1] || P.secondaryColor || P.color, SecCol);
  const Palette = (Array.isArray(P.colors) && P.colors.length ? P.colors : [P.color || "#cbd5e1"])
    .slice(0, 12)
    .map((Hex) => ParseLinearRgb(Hex, BaseCol));

  const FlatColors = new Float32Array(36);
  const AvgFlake = [0, 0, 0];
  for (let I = 0; I < 12; I++)
  {
    const C = Palette[I % Palette.length];
    FlatColors[I * 3] = C[0];
    FlatColors[I * 3 + 1] = C[1];
    FlatColors[I * 3 + 2] = C[2];
    if (I < Palette.length) { AvgFlake[0] += C[0]; AvgFlake[1] += C[1]; AvgFlake[2] += C[2]; }
  }
  AvgFlake[0] /= Palette.length; AvgFlake[1] /= Palette.length; AvgFlake[2] /= Palette.length;

  const StopsArr = new Float32Array(12);
  for (let I = 0; I < 12; I++)
  {
    StopsArr[I] = P.colorStops?.[I] ?? (I / Math.max(1, Palette.length - 1));
  }

  Set3f("cameraPosition", CamPos);
  Set3f("uBaseColor", BaseCol);
  Set3f("uSecondary", SecCol);
  Set3f("uTertiary", TerCol);
  Set1f("uRoughness", Clamp(Number(P.roughness ?? 0.3), 0.02, 1));
  Set1f("uMetalness", Clamp(Number(P.metalness ?? 0), 0, 1));
  Set1f("uIor", Clamp(Number(P.ior ?? 1.5), 1.02, 2.8));
  Set1f("uSpecularWeight", Clamp(Number(P.specular ?? 1), 0, 1));
  Set1f("uClearcoat", Clamp(Number(P.coat ?? 0), 0, 1));
  Set1f("uClearcoatRoughness", Clamp(Number(P.coatRoughness ?? 0.08), 0.02, 1));
  Set1f("uCoatIor", Clamp(Number(P.coatIor ?? 1.52), 1.02, 2.6));
  Set1f("uIridescence", (P.iridescent || Number(P.iridescence ?? 0) > 0.04) ? Clamp(Math.max(0.35, Number(P.iridescence || 0.85)), 0, 1) : 0);
  Set1f("uIridescenceIor", Number(P.iridescenceIOR ?? 1.35));
  Set1f("uFilmThickness", Number(P.filmThickness ?? 320));
  Set1f("uFilmVariation", Number(P.filmVariation ?? 40));
  Set1f("uSheen", Clamp(Number(P.sheen ?? 0), 0, 1));
  Set3f("uSheenColor", ParseLinearRgb(P.sheenColor || "#ffffff", [1, 1, 1]));
  Set1f("uSheenRoughness", Clamp(Number(P.sheenRoughness ?? 0.55), 0.05, 1));
  Set1f("uTranslucency", Clamp(Number(P.translucency ?? 0), 0, 1));
  Set1f("uScattering", Clamp(Number(P.scattering ?? 0), 0, 1));
  Set3f("uRadianceColor", ParseLinearRgb(P.radianceColour || "#60a5fa", [0.2, 0.6, 1.0]));
  Set1f("uRadianceStrength", Number(P.radianceStrength ?? 0));
  Set1f("uEmissionScale", Math.max(0.8, Number(P.radianceStrength || 1.0)));
  Set1f("uAoIntensity", Clamp(Number(P.aoIntensity ?? 1), 0.1, 1.5));
  Set1i("uCamouflage", P.camouflage ? 1 : 0);
  Set1i("uRigIndex", RigIndex);
  Set1i("uChannelMode", ChannelMode);

  Set1i("uColorCount", Palette.length);
  Set1i("uColorMode", P.colorBlend === "Smooth" ? 1 : Palette.length === 1 ? 2 : 0);
  Set1i("uFabricMode", Number(P.fabricMode ?? 0));
  Set1i("uFlakeLayers", Clamp(Number(P.flakeLayers ?? 2), 1, 4));
  Set1i("uCloth", GeometryName === "Cloth" || GeometryName === "Patch" ? 1 : 0);
  Set1i("uWeave", WEAVE_INDEX_LOOKUP[P.weavePattern] ?? 1);
  Set1f("uFlakes", Clamp(Number(P.flakes ?? 0), 0, 1));
  Set1f("uFlakeWeight", Clamp(Number(P.flakeWeight ?? 1), 0, 1));
  Set1f("uFlakeFrequency", Clamp(9000 / Math.max(80, Number(P.flakeSize ?? 380)), 6, 85));
  Set1f("uFlakeLayerDepth", Clamp(Number(P.flakeLayerDepth ?? 0.5), 0, 1));
  Set1f("uFlakeRoughMin", Clamp(Number(P.flakeRoughnessMin ?? 0.08), 0.02, 1));
  Set1f("uFlakeRoughMax", Clamp(Number(P.flakeRoughnessMax ?? 0.24), 0.02, 1));
  Set1f("uFlakeMetalMin", Clamp(Number(P.flakeMetalnessMin ?? 0.82), 0, 1));
  Set1f("uFlakeMetalMax", Clamp(Number(P.flakeMetalnessMax ?? 1.0), 0, 1));
  Set1f("uFlakeTilt", Clamp(Number(P.flakeTilt ?? 0.22), 0, 1));

  Set1f("uScale", Math.max(0.5, Number(P.detailScale ?? 28)));
  Set1f("uDepth", Number(P.depth ?? 0.25));
  Set1f("uPeel", Number(P.orangePeel ?? 0));
  Set1f("uPeelScale", Math.max(2, Number(P.peelScale ?? 24)));
  Set1f("uWeaveAngle", ((Number(P.weaveAngle ?? 0)) * Math.PI) / 180);
  Set1f("uRelief", Number(P.weaveRelief ?? P.reliefHeight ?? 0.5));
  Set1f("uFiberDetail", Math.max(1, Number(P.fiberDetail ?? 6)));
  Set1f("uGrain", Number(P.grain ?? 0.15));
  Set1f("uWear", Number(P.wear ?? 0));
  Set1f("uWearSoftness", Number(P.wearSoftness ?? 0.45));
  Set1f("uWornRoughness", Number(P.wornRoughness ?? 0.18));
  Set1f("uScratchScale", Number(P.scratchScale ?? 32));
  Set1f("uFuzz", Number(P.fuzz ?? 0));

  const ColorsLoc = Loc(Gl, Entry, "uColors[0]");
  if (ColorsLoc) Gl.uniform3fv(ColorsLoc, FlatColors);
  const StopsLoc = Loc(Gl, Entry, "uStops[0]");
  if (StopsLoc) Gl.uniform1fv(StopsLoc, StopsArr);
  Set3f("uAverageFlakeColor", AvgFlake);
  Set3f("uWarpColor", ParseLinearRgb(P.warpColor || P.color, BaseCol));
  Set3f("uWeftColor", ParseLinearRgb(P.weftColor || P.secondaryColor || P.color, SecCol));

  // Extended / Architectural / Botanical / Sand / VFX uniforms
  Set1f("uTime", TimeSec);
  Set1f("uAnimSpeed", Number(P.animationSpeed ?? 1));
  Set1i("uRibProfile", P.ribProfile === "trapezoid" ? 1 : P.ribProfile === "standing-seam" ? 2 : 0);
  Set1i("uSheetFinish", P.sheetFinish === "galvanized" ? 1 : P.sheetFinish === "weathered" ? 2 : 0);
  Set1f("uSheetOxidation", Number(P.oxidation ?? 0));
  Set1f("uSheetSpangle", Number(P.sheetSpangle ?? 0.45));
  Set1f("uRibDepth", Number(P.ribDepth ?? 0.09));
  Set1f("uGroutWidth", Number(P.groutWidth ?? 0.04));
  Set1f("uTileVariation", Number(P.tileVariation ?? 0.25));
  Set1f("uTileStagger", Number(P.tileStagger ?? 0));
  Set1f("uVeinWidth", Number(P.veinWidth ?? 0.3));
  Set1f("uPoreDensity", Number(P.poreDensity ?? 0.35));
  Set1f("uWallMode", Number(P.wallMode ?? 0));
  Set1f("uLeafAspect", Number(P.leafAspect ?? 0.4));
  Set1f("uBladeWidth", Number(P.bladeWidth ?? 0.13));
  Set1f("uBladeLean", Number(P.bladeLean ?? 0.4));
  Set1f("uSurfaceSeed", Number(P.surfaceSeed ?? 17));
  Set1f("uScratchAngle", ((Number(P.scratchAngle ?? 0)) * Math.PI) / 180);
  Set1f("uScratchDensity", Number(P.scratchDensity ?? 5));
  Set1f("uScratchLength", Number(P.scratchLength ?? 0.55));
  Set1f("uScratchWidth", Number(P.scratchWidth ?? 0.015));
  Set1f("uScratchDepth", Number(P.scratchDepth ?? 0.35));
  Set1f("uScratchSpread", Number(P.scratchSpread ?? 0.6));
  Set1f("uScratchBend", Number(P.scratchBend ?? 0.25));
  Set1f("uLensDome", Number(P.lensDome ?? 0.7));
  Set1f("uPackageDepth", Number(P.packageDepth ?? 0.6));
  Set1f("uCellLobing", Number(P.cellLobing ?? 0.65));
  Set1f("uStomataDensity", Number(P.stomataDensity ?? 0.22));
  Set1f("uVeinRelief", Number(P.veinRelief ?? 0.4));
  Set1f("uCellScale", Number(P.cellScale ?? 48));
  Set1f("uCellRelief", Number(P.cellRelief ?? 0.35));
  Set1f("uColorGradient", Number(P.colorGradient ?? 0.65));
  Set1f("uSpotDensity", Number(P.spotDensity ?? 0));
  Set1f("uSkinMode", Number(P.skinMode ?? 0));
  Set1f("uPlantRibs", Number(P.plantRibs ?? 10));
  Set1f("uMoisture", Number(P.moisture ?? 0));
  Set1f("uFreckles", Number(P.freckles ?? 0));
  Set1f("uPaperRibs", Number(P.paperRibs ?? 0));
  Set1f("uFiberContrast", Number(P.fiberContrast ?? 0.3));
  Set1f("uOxidation", Number(P.oxidation ?? 0));
  Set1f("uPanelMode", Number(P.panelMode ?? 0));
  Set1f("uBusbarWidth", Number(P.busbarWidth ?? 0.03));
  Set1f("uDimpleDepth", Number(P.dimpleDepth ?? 0.012));
  Set1f("uDenimFade", Number(P.denimFade ?? 0));
  Set1f("uSlub", Number(P.slub ?? 0));
  Set1f("uPixelFill", Number(P.pixelFill ?? 0.72));

  // Sand bed uniforms (for units 37..38)
  const Beds = Array.isArray(P.sandBeds) && P.sandBeds.length
    ? P.sandBeds.slice(0, 4)
    : [{ color: P.color, paleColor: P.secondaryColor, grainSize: 0.35, amount: 1, roughness: P.roughness ?? 0.45 }];
  Set1i("uSandCount", Beds.length);
  Set1i("uSandBandsMode", P.sandBands === "geological" ? 1 : P.sandBands === "rippled" ? 2 : 0);
  Set1f("uSandScale", Number(P.sandScale ?? 1));
  Set1f("uSandSeed", Number(P.surfaceSeed ?? 17));
  Set1f("uSandBandFrequency", Number(P.sandBandFrequency ?? 2.2));
  Set1f("uSandBandWarp", Number(P.sandBandWarp ?? 0.45));
  Set1f("uSandBandAngle", ((Number(P.sandBandAngle ?? 18)) * Math.PI) / 180);

  const SandCols = new Float32Array(12);
  const SandPales = new Float32Array(12);
  const SandSeeds = new Float32Array(4);
  const SandSizes = new Float32Array(16);
  const SandFinishes = new Float32Array(16);
  const SandShapes = new Float32Array(16);
  for (let I = 0; I < 4; I++)
  {
    const B = Beds[I % Beds.length];
    const C1 = ParseLinearRgb(B.color || P.color, BaseCol);
    const C2 = ParseLinearRgb(B.paleColor || P.secondaryColor || B.color, SecCol);
    SandCols.set(C1, I * 3);
    SandPales.set(C2, I * 3);
    SandSeeds[I] = (B.seed ?? (I * 19 + 7));
    SandSizes.set([B.grainSize ?? 0.35, B.sizeVariation ?? 0.5, B.amount ?? 1, B.bandWeight ?? 0.5], I * 4);
    SandFinishes.set([B.roughness ?? 0.45, B.roughnessVariation ?? 0.3, B.specular ?? 0.8, B.ior ?? 1.544], I * 4);
    SandShapes.set([B.roundness ?? 0.55, B.aspect ?? 0.78, B.tilt ?? 0.32, B.paleAmount ?? 0.3], I * 4);
  }
  const ScLoc = Loc(Gl, Entry, "uSandColors[0]"); if (ScLoc) Gl.uniform3fv(ScLoc, SandCols);
  const SpLoc = Loc(Gl, Entry, "uSandPale[0]"); if (SpLoc) Gl.uniform3fv(SpLoc, SandPales);
  const SsLoc = Loc(Gl, Entry, "uSandLayerSeeds[0]"); if (SsLoc) Gl.uniform1fv(SsLoc, SandSeeds);
  const SzLoc = Loc(Gl, Entry, "uSandSize[0]"); if (SzLoc) Gl.uniform4fv(SzLoc, SandSizes);
  const SfLoc = Loc(Gl, Entry, "uSandFinish[0]"); if (SfLoc) Gl.uniform4fv(SfLoc, SandFinishes);
  const ShLoc = Loc(Gl, Entry, "uSandShape[0]"); if (ShLoc) Gl.uniform4fv(ShLoc, SandShapes);
}

function RenderSceneWithCompiledShader(Ctx, P, Width, Height, Options = {})
{
  const Entry = AcquireCompiledProgram(Ctx, P);
  if (!Entry) return false;

  const { Gl, Shapes } = Ctx;
  if (Ctx.Canvas.width !== Width || Ctx.Canvas.height !== Height)
  {
    Ctx.Canvas.width = Width;
    Ctx.Canvas.height = Height;
  }

  Gl.viewport(0, 0, Width, Height);
  Gl.enable(Gl.DEPTH_TEST);
  Gl.enable(Gl.BLEND);
  Gl.blendFunc(Gl.SRC_ALPHA, Gl.ONE_MINUS_SRC_ALPHA);
  Gl.clearColor(0, 0, 0, 0);
  Gl.clear(Gl.COLOR_BUFFER_BIT | Gl.DEPTH_BUFFER_BIT);

  Gl.useProgram(Entry.Prog);

  const Yaw = Options.Yaw ?? 0.44;
  const Pitch = Options.Pitch ?? 0.24;
  const GeometryName = Options.Geometry || "Sphere";
  const RigIndex = Options.RigIndex ?? 0;
  const ChannelMode = Options.ChannelMode ?? 0;
  const TimeSec = Options.TimeSec ?? 1.35;

  const Dist = GeometryName === "Patch" ? 3.5 : 4.25;
  const CamPos = GeometryName === "Patch" ? [0, 0, Dist] : [0, 0.26, Dist];
  const Target = GeometryName === "Patch" ? [0, 0, 0] : [0, -0.18, 0];
  const ProjView = BuildPerspectiveLookAt(Width / Math.max(1, Height), CamPos, Target, 31);

  const PvLoc = Loc(Gl, Entry, "uProjView");
  if (PvLoc) Gl.uniformMatrix4fv(PvLoc, false, ProjView);

  BindMaterialUniforms(Gl, Entry, P, TimeSec, CamPos, GeometryName, RigIndex, ChannelMode);

  // 1. Render Pedestal (for Sphere / Box in Lit mode)
  if ((GeometryName === "Sphere" || GeometryName === "Box") && ChannelMode === 0)
  {
    const PedM = BuildEulerModelMatrix(0, Yaw * 0.25, 0);
    const ModLoc = Loc(Gl, Entry, "uWorld"); if (ModLoc) Gl.uniformMatrix4fv(ModLoc, false, PedM.World);
    const NrmLoc = Loc(Gl, Entry, "uNormalMat"); if (NrmLoc) Gl.uniformMatrix3fv(NrmLoc, false, PedM.NormalMat);
    const PedLoc = Loc(Gl, Entry, "uIsPedestal"); if (PedLoc) Gl.uniform1i(PedLoc, 1);
    Gl.bindVertexArray(Shapes.Pedestal.Vao);
    Gl.drawElements(Gl.TRIANGLES, Shapes.Pedestal.Count, Gl.UNSIGNED_SHORT, 0);
  }

  // 2. Render Primary Specimen Shape
  const Shape = Shapes[GeometryName] || Shapes.Sphere;
  const BallRot = GeometryName === "Patch"
    ? BuildEulerModelMatrix(Pitch * 0.35, Yaw * 0.35, 0)
    : BuildEulerModelMatrix(Pitch, Yaw, GeometryName === "Sphere" ? -0.32 : 0);
  const ModLoc = Loc(Gl, Entry, "uWorld"); if (ModLoc) Gl.uniformMatrix4fv(ModLoc, false, BallRot.World);
  const NrmLoc = Loc(Gl, Entry, "uNormalMat"); if (NrmLoc) Gl.uniformMatrix3fv(NrmLoc, false, BallRot.NormalMat);
  const PedLoc = Loc(Gl, Entry, "uIsPedestal"); if (PedLoc) Gl.uniform1i(PedLoc, 0);
  Gl.bindVertexArray(Shape.Vao);
  Gl.drawElements(Gl.TRIANGLES, Shape.Count, Gl.UNSIGNED_SHORT, 0);
  Gl.bindVertexArray(null);

  return true;
}

const GpuPngLookupBuffer = new Map();
const GpuBakeQueue = [];
let GpuBakeScheduled = false;

function EnsureSharedBaker()
{
  if (SharedBakerState !== null) return SharedBakerState || null;
  if (typeof document === "undefined") { SharedBakerState = false; return null; }
  const Canvas = document.createElement("canvas");
  Canvas.width = 112;
  Canvas.height = 112;
  const Ctx = InitWebGlContextState(Canvas);
  SharedBakerState = Ctx || false;
  return Ctx;
}

function FlushGpuBakeQueue()
{
  GpuBakeScheduled = false;
  const Baker = EnsureSharedBaker();
  if (!Baker)
  {
    GpuBakeQueue.length = 0;
    return;
  }

  let Budget = 4;
  while (Budget > 0 && GpuBakeQueue.length > 0)
  {
    const Job = GpuBakeQueue.shift();
    if (GpuPngLookupBuffer.has(Job.LookupBufferKey))
    {
      Job.Listeners.forEach((Fn) => Fn(GpuPngLookupBuffer.get(Job.LookupBufferKey)));
      continue;
    }
    const Ok = RenderSceneWithCompiledShader(Baker, Job.Params, Job.Dim, Job.Dim);
    if (Ok && typeof Baker.Canvas.toDataURL === "function")
    {
      const DataUrl = Baker.Canvas.toDataURL("image/png");
      if (DataUrl && DataUrl.startsWith("data:image/png") && DataUrl.length > 120)
      {
        GpuPngLookupBuffer.set(Job.LookupBufferKey, DataUrl);
        Job.Listeners.forEach((Fn) => Fn(DataUrl));
      }
    }
    Budget--;
  }

  if (GpuBakeQueue.length > 0 && typeof requestAnimationFrame === "function")
  {
    GpuBakeScheduled = true;
    requestAnimationFrame(FlushGpuBakeQueue);
  }
}

export function RequestCompiledPreviewUrl(Params = {}, Size = 96, OnGpuReady = null)
{
  const Dim = Math.max(48, Math.min(240, Math.round(Size)));
  const LookupBufferKey = `${ComputeMaterialSignature(Params)}@gpu${Dim}`;
  if (GpuPngLookupBuffer.has(LookupBufferKey))
  {
    return { Url: GpuPngLookupBuffer.get(LookupBufferKey), CompilerMode: "webgl2" };
  }

  // Schedule hardware WebGL2 compile & bake if in a WebGL-capable browser
  if (OnGpuReady && SharedBakerState !== false && typeof requestAnimationFrame === "function")
  {
    const Existing = GpuBakeQueue.find((J) => J.LookupBufferKey === LookupBufferKey);
    if (Existing)
    {
      Existing.Listeners.push(OnGpuReady);
    }
    else
    {
      GpuBakeQueue.push({ LookupBufferKey, Params, Dim, Listeners: [OnGpuReady] });
      if (!GpuBakeScheduled)
      {
        GpuBakeScheduled = true;
        requestAnimationFrame(FlushGpuBakeQueue);
      }
    }
  }

  // Return synchronous CPU-compiled procedural ShaderBall PNG immediately on Frame 0
  return {
    Url: BakeCpuCompiledShaderBallPngUrl(Params, Math.min(Dim, 96)),
    CompilerMode: "cpu-ray",
  };
}

// ============================================================================
// <CompiledMaterialThumb /> — Compiled ShaderBall + Pedestal Preview Image
// ============================================================================
export function CompiledMaterialThumb({
  Params,
  Size = 72,
  Alt = "",
  ClassName = "",
})
{
  const Sig = useMemo(() => ComputeMaterialSignature(Params || {}), [Params]);
  const Initial = useMemo(() => RequestCompiledPreviewUrl(Params || {}, Size, null), [Sig, Size]);
  const [SrcState, setSrcState] = useState(Initial);

  useEffect(() =>
  {
    let Alive = true;
    const Res = RequestCompiledPreviewUrl(Params || {}, Size, (GpuUrl) =>
    {
      if (Alive) setSrcState({ Url: GpuUrl, CompilerMode: "webgl2" });
    });
    setSrcState(Res);
    return () => { Alive = false; };
  }, [Sig, Size]);

  return React.createElement("img", {
    src: SrcState.Url,
    alt: Alt || Params?.name || "Compiled material preview",
    width: Size,
    height: Size,
    className: `compiled-mat-thumb ${ClassName}`.trim(),
    "data-compiler-mode": SrcState.CompilerMode,
    "data-surface-code": Params?.surfaceCode ?? 0,
    draggable: false,
  });
}

// ============================================================================
// <CompiledMaterialViewport /> — Live Interactive WebGL2 Compiled Shader Canvas
// Supports mouse orbit, animated VFX uTime, geometry & rig & channel switching,
// and automatic high-DPI CPU-compiled ShaderBall fallback in headless DOMs.
// ============================================================================
const RIG_INDICES = { Softbox: 0, Track: 1, Showroom: 2, Grazing: 3 };
const CHANNEL_INDICES = {
  "Lit PBR": 0,
  Colour: 1,
  Roughness: 2,
  Metallic: 3,
  Normal: 4,
  Coat: 5,
  Volume: 6,
};

export function CompiledMaterialViewport({
  Params = {},
  Geometry = "Sphere",
  Rig = "Softbox",
  ChannelMode = "Lit PBR",
  Width = 276,
  Height = 186,
  ClassName = "",
  ShowSign = true,
})
{
  const CanvasRef = useRef(null);
  const GlCtxRef = useRef(null);
  const OrbitRef = useRef({ Yaw: 0.44, Pitch: 0.24, Dragging: false, LastX: 0, LastY: 0 });
  const [WebGlEnabled, setWebGlEnabled] = useState(false);
  const [, ForceTick] = useState(0);

  const Sig = useMemo(() => ComputeMaterialSignature(Params), [Params]);
  const IsAnimatedVfx = (Params?.surfaceCode ?? 0) >= 47 && (Params?.surfaceCode ?? 0) <= 59;

  useEffect(() =>
  {
    const Canvas = CanvasRef.current;
    if (!Canvas) return;
    if (!GlCtxRef.current)
    {
      GlCtxRef.current = InitWebGlContextState(Canvas);
    }
    const Ctx = GlCtxRef.current;
    if (!Ctx)
    {
      setWebGlEnabled(false);
      return;
    }
    setWebGlEnabled(true);

    let RafId = 0;
    const StartMs = performance.now();

    const Frame = () =>
    {
      const Dpr = Math.min(2, typeof window !== "undefined" ? (window.devicePixelRatio || 1) : 1);
      const Elapsed = (performance.now() - StartMs) * 0.001;
      RenderSceneWithCompiledShader(
        Ctx,
        Params,
        Math.round(Width * Dpr),
        Math.round(Height * Dpr),
        {
          Yaw: OrbitRef.current.Yaw,
          Pitch: OrbitRef.current.Pitch,
          Geometry,
          RigIndex: RIG_INDICES[Rig] ?? 0,
          ChannelMode: CHANNEL_INDICES[ChannelMode] ?? 0,
          TimeSec: IsAnimatedVfx ? Elapsed : 1.35,
        },
      );
      if (IsAnimatedVfx)
      {
        RafId = requestAnimationFrame(Frame);
      }
    };

    Frame();
    return () =>
    {
      if (RafId) cancelAnimationFrame(RafId);
    };
  }, [Sig, Geometry, Rig, ChannelMode, Width, Height, IsAnimatedVfx]);

  const FallbackUrl = useMemo(
    () => (WebGlEnabled ? null : BakeCpuCompiledShaderBallPngUrl(Params, 112)),
    [WebGlEnabled, Sig],
  );

  const OnPointerDown = (Ev) =>
  {
    OrbitRef.current.Dragging = true;
    OrbitRef.current.LastX = Ev.clientX;
    OrbitRef.current.LastY = Ev.clientY;
    Ev.currentTarget.setPointerCapture?.(Ev.pointerId);
  };

  const OnPointerMove = (Ev) =>
  {
    if (!OrbitRef.current.Dragging) return;
    const Dx = Ev.clientX - OrbitRef.current.LastX;
    const Dy = Ev.clientY - OrbitRef.current.LastY;
    OrbitRef.current.LastX = Ev.clientX;
    OrbitRef.current.LastY = Ev.clientY;
    OrbitRef.current.Yaw += Dx * 0.012;
    OrbitRef.current.Pitch = Clamp(OrbitRef.current.Pitch + Dy * 0.01, -0.85, 1.05);
    if (GlCtxRef.current)
    {
      const Dpr = Math.min(2, typeof window !== "undefined" ? (window.devicePixelRatio || 1) : 1);
      RenderSceneWithCompiledShader(
        GlCtxRef.current,
        Params,
        Math.round(Width * Dpr),
        Math.round(Height * Dpr),
        {
          Yaw: OrbitRef.current.Yaw,
          Pitch: OrbitRef.current.Pitch,
          Geometry,
          RigIndex: RIG_INDICES[Rig] ?? 0,
          ChannelMode: CHANNEL_INDICES[ChannelMode] ?? 0,
          TimeSec: 1.35,
        },
      );
    }
    else
    {
      ForceTick((N) => N + 1);
    }
  };

  const OnPointerUp = () =>
  {
    OrbitRef.current.Dragging = false;
  };

  const LayerTotal = Params?.compiledLayerCount ?? Params?.totalLayerCount ?? null;

  return React.createElement(
    "div",
    {
      className: `compiled-mat-viewport ${ClassName}`.trim(),
      style: { position: "relative", width: "100%", height: `${Height}px`, overflow: "hidden", cursor: "grab" },
      onPointerDown: OnPointerDown,
      onPointerMove: OnPointerMove,
      onPointerUp: OnPointerUp,
      onPointerCancel: OnPointerUp,
      "data-compiled-shader": "true",
      "data-surface-code": Params?.surfaceCode ?? 0,
    },
    React.createElement("canvas", {
      ref: CanvasRef,
      width: Width,
      height: Height,
      style: {
        width: "100%",
        height: "100%",
        display: WebGlEnabled ? "block" : "none",
      },
    }),
    !WebGlEnabled && FallbackUrl
      ? React.createElement(
        "div",
        {
          style: {
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          },
        },
        React.createElement("img", {
          src: FallbackUrl,
          alt: Params?.name || "Compiled ShaderBall",
          style: { width: `${Math.min(Width, Height - 6)}px`, height: `${Math.min(Width, Height - 6)}px`, objectFit: "contain" },
          draggable: false,
        }),
      )
      : null,
    ShowSign
      ? React.createElement(
        "span",
        {
          className: "compiled-mat-sign",
          style: {
            position: "absolute",
            left: "8px",
            bottom: "7px",
            padding: "2px 6px",
            borderRadius: "4px",
            fontSize: "9.5px",
            fontFamily: "var(--font-mono, monospace)",
            letterSpacing: "0.03em",
            background: "rgba(9, 12, 18, 0.76)",
            border: "1px solid rgba(148, 163, 184, 0.22)",
            color: "#cbd5e1",
            pointerEvents: "none",
          },
        },
        `COMPILED #${Params?.surfaceCode ?? 0}${LayerTotal ? ` · ${LayerTotal} PBR` : ""}`,
      )
      : null,
  );
}
