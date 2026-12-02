//============================================================================================================================================
//                                                            VIEWPORT3D.JSX
//============================================================================================================================================
// 🧩 Shared interactive 3D PBR + MatCap Viewport across all 17 ToolDeck workspaces:
//   • Hardware WebGL 3D renderer with GLSL physically based GGX + Clearcoat OpenPBR shading AND 6 procedural spherical MatCap rigs
//     (plus Clay, UV Checker, Wireframe overlay, Ground Grid, Orbit/Pan/Zoom, Camera Presets, Turntable, and 3D Click-to-Select)
//   • Deterministic SVG 3D projection fallback when WebGL is unavailable (headless DOM / restricted sandboxes)
//   • Workspace-Layer visibility filtering: all 17 workspaces share the exact same 3D scene & camera, dynamically enabling/disabling
//     scene objects based on which Workspace Layer(s), Isolation toggle, or Scene Outliner visibility rows are active!

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Focus, Grid2x2, Layers as LayersIcon, MousePointerClick, Orbit, RotateCw, Sparkles, Sun, Box,
} from "lucide-react";
import { PatternMotifSvg, StampGraphicSvg } from "./PatternStampPreview.jsx";
import { WorkspaceMeta } from "./WorkspaceCollections.js";
import { CompiledMaterialThumb } from "./MaterialShaderCompiler.js";
import "./Viewport3D.css";

export const MatCapDefinitions = [
  { Key: "slate", Index: 0, Label: "Neutral Slate", Css: "radial-gradient(circle at 36% 32%, #e2e8f0 0%, #64748b 52%, #0f172a 100%)" },
  { Key: "redwax", Index: 1, Label: "Sculpt Red Wax", Css: "radial-gradient(circle at 35% 30%, #fca5a5 0%, #991b1b 54%, #2a0707 100%)" },
  { Key: "ceramic", Index: 2, Label: "Gloss Ceramic", Css: "radial-gradient(circle at 34% 28%, #ffffff 0%, #cbd5e1 42%, #1e293b 100%)" },
  { Key: "chrome", Index: 3, Label: "Automotive Chrome", Css: "linear-gradient(180deg, #f8fafc 0%, #93c5fd 44%, #090d16 52%, #64748b 100%)" },
  { Key: "clay", Index: 4, Label: "Warm Alabaster", Css: "radial-gradient(circle at 36% 32%, #fef3c7 0%, #b45309 62%, #291507 100%)" },
  { Key: "normal", Index: 5, Label: "Normal Diagnostic", Css: "linear-gradient(135deg, #60a5fa 0%, #a78bfa 50%, #34d399 100%)" },
];

const LightingRigList = [
  { Key: "softbox", Index: 0, Label: "Softbox" },
  { Key: "sun", Index: 1, Label: "Daylight" },
  { Key: "night", Index: 2, Label: "Night" },
];

//============================================================================================================================================
//  3D PROCEDURAL GEOMETRY BUILDERS (Positions, Normals, UVs, Sub-Part Albedo/Rough/Metal Factors)
//============================================================================================================================================

function PushBox(Out, Cx, Cy, Cz, Sx, Sy, Sz, PartRole = 0)
{
  const Hx = Sx * 0.5, Hy = Sy * 0.5, Hz = Sz * 0.5;
  const Faces = [
    { N: [0, 1, 0], V: [[-Hx, Hy, -Hz], [-Hx, Hy, Hz], [Hx, Hy, Hz], [Hx, Hy, -Hz]] },
    { N: [0, -1, 0], V: [[-Hx, -Hy, Hz], [-Hx, -Hy, -Hz], [Hx, -Hy, -Hz], [Hx, -Hy, Hz]] },
    { N: [0, 0, 1], V: [[-Hx, -Hy, Hz], [Hx, -Hy, Hz], [Hx, Hy, Hz], [-Hx, Hy, Hz]] },
    { N: [0, 0, -1], V: [[Hx, -Hy, -Hz], [-Hx, -Hy, -Hz], [-Hx, Hy, -Hz], [Hx, Hy, -Hz]] },
    { N: [1, 0, 0], V: [[Hx, -Hy, Hz], [Hx, -Hy, -Hz], [Hx, Hy, -Hz], [Hx, Hy, Hz]] },
    { N: [-1, 0, 0], V: [[-Hx, -Hy, -Hz], [-Hx, -Hy, Hz], [-Hx, Hy, Hz], [-Hx, Hy, -Hz]] },
  ];
  const Uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (const F of Faces)
  {
    for (const Tri of [[0, 1, 2], [0, 2, 3]])
    {
      for (const Idx of Tri)
      {
        const P = F.V[Idx];
        const Uv = Uvs[Idx];
        Out.push(Cx + P[0], Cy + P[1], Cz + P[2], F.N[0], F.N[1], F.N[2], Uv[0], Uv[1], PartRole);
      }
    }
  }
}

function PushTaperedHull(Out, Cx, Cy, Cz, BottomW, BottomL, TopW, TopL, Height, TopOffsetZ = 0, PartRole = 0)
{
  const Hy = Height * 0.5;
  const B = [
    [-BottomW * 0.5, -Hy, -BottomL * 0.5],
    [BottomW * 0.5, -Hy, -BottomL * 0.5],
    [BottomW * 0.5, -Hy, BottomL * 0.5],
    [-BottomW * 0.5, -Hy, BottomL * 0.5],
  ];
  const T = [
    [-TopW * 0.5, Hy, -TopL * 0.5 + TopOffsetZ],
    [TopW * 0.5, Hy, -TopL * 0.5 + TopOffsetZ],
    [TopW * 0.5, Hy, TopL * 0.5 + TopOffsetZ],
    [-TopW * 0.5, Hy, TopL * 0.5 + TopOffsetZ],
  ];

  const EmitQuad = (P0, P1, P2, P3) =>
  {
    const Ux = P1[0] - P0[0], Uy = P1[1] - P0[1], Uz = P1[2] - P0[2];
    const Vx = P2[0] - P0[0], Vy = P2[1] - P0[1], Vz = P2[2] - P0[2];
    let Nx = Uy * Vz - Uz * Vy;
    let Ny = Uz * Vx - Ux * Vz;
    let Nz = Ux * Vy - Uy * Vx;
    const Len = Math.hypot(Nx, Ny, Nz) || 1;
    Nx /= Len; Ny /= Len; Nz /= Len;
    const Quad = [P0, P1, P2, P3];
    const Uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const Tri of [[0, 1, 2], [0, 2, 3]])
    {
      for (const Idx of Tri)
      {
        const P = Quad[Idx];
        Out.push(Cx + P[0], Cy + P[1], Cz + P[2], Nx, Ny, Nz, Uvs[Idx][0], Uvs[Idx][1], PartRole);
      }
    }
  };

  EmitQuad(T[0], T[3], T[2], T[1]); // Top
  EmitQuad(B[0], B[1], B[2], B[3]); // Bottom
  EmitQuad(B[3], B[2], T[2], T[3]); // Front (+Z)
  EmitQuad(B[1], B[0], T[0], T[1]); // Rear (-Z)
  EmitQuad(B[2], B[1], T[1], T[2]); // Right (+X)
  EmitQuad(B[0], B[3], T[3], T[0]); // Left (-X)
}

function PushCylinderX(Out, Cx, Cy, Cz, Radius, Width, Segs = 14, PartRole = 2)
{
  const Hx = Width * 0.5;
  for (let I = 0; I < Segs; I++)
  {
    const A0 = (I / Segs) * Math.PI * 2;
    const A1 = ((I + 1) / Segs) * Math.PI * 2;
    const Y0 = Math.sin(A0) * Radius, Z0 = Math.cos(A0) * Radius;
    const Y1 = Math.sin(A1) * Radius, Z1 = Math.cos(A1) * Radius;
    const Ny0 = Math.sin(A0), Nz0 = Math.cos(A0);
    const Ny1 = Math.sin(A1), Nz1 = Math.cos(A1);

    // Outer tread
    Out.push(Cx - Hx, Cy + Y0, Cz + Z0, 0, Ny0, Nz0, I / Segs, 0, PartRole);
    Out.push(Cx + Hx, Cy + Y0, Cz + Z0, 0, Ny0, Nz0, I / Segs, 1, PartRole);
    Out.push(Cx + Hx, Cy + Y1, Cz + Z1, 0, Ny1, Nz1, (I + 1) / Segs, 1, PartRole);

    Out.push(Cx - Hx, Cy + Y0, Cz + Z0, 0, Ny0, Nz0, I / Segs, 0, PartRole);
    Out.push(Cx + Hx, Cy + Y1, Cz + Z1, 0, Ny1, Nz1, (I + 1) / Segs, 1, PartRole);
    Out.push(Cx - Hx, Cy + Y1, Cz + Z1, 0, Ny1, Nz1, (I + 1) / Segs, 0, PartRole);

    // Side caps (rims = PartRole 3)
    Out.push(Cx + Hx, Cy, Cz, 1, 0, 0, 0.5, 0.5, 3);
    Out.push(Cx + Hx, Cy + Y1, Cz + Z1, 1, 0, 0, 1, 1, 3);
    Out.push(Cx + Hx, Cy + Y0, Cz + Z0, 1, 0, 0, 0, 1, 3);

    Out.push(Cx - Hx, Cy, Cz, -1, 0, 0, 0.5, 0.5, 3);
    Out.push(Cx - Hx, Cy + Y0, Cz + Z0, -1, 0, 0, 0, 1, 3);
    Out.push(Cx - Hx, Cy + Y1, Cz + Z1, -1, 0, 0, 1, 1, 3);
  }
}

function PushSphere(Out, Cx, Cy, Cz, Radius, Rings = 10, Slices = 14, ScaleY = 1, PartRole = 0)
{
  for (let R = 0; R < Rings; R++)
  {
    const V0 = R / Rings, V1 = (R + 1) / Rings;
    const Phi0 = (V0 - 0.5) * Math.PI, Phi1 = (V1 - 0.5) * Math.PI;
    for (let S = 0; S < Slices; S++)
    {
      const U0 = S / Slices, U1 = (S + 1) / Slices;
      const Th0 = U0 * Math.PI * 2, Th1 = U1 * Math.PI * 2;
      const Pt = (Phi, Th) =>
      {
        const Nx = Math.cos(Phi) * Math.cos(Th);
        const Ny = Math.sin(Phi);
        const Nz = Math.cos(Phi) * Math.sin(Th);
        return [Cx + Nx * Radius, Cy + Ny * Radius * ScaleY, Cz + Nz * Radius, Nx, Ny, Nz];
      };
      const P00 = Pt(Phi0, Th0), P10 = Pt(Phi0, Th1), P11 = Pt(Phi1, Th1), P01 = Pt(Phi1, Th0);
      for (const [P, U, V] of [[P00, U0, V0], [P10, U1, V0], [P11, U1, V1], [P00, U0, V0], [P11, U1, V1], [P01, U0, V1]])
      {
        Out.push(P[0], P[1], P[2], P[3], P[4], P[5], U, V, PartRole);
      }
    }
  }
}

// PartRole legend: 0 = Primary Painted Body, 1 = Dark Glass/Cabin, 2 = Dark Rubber Tyre, 3 = Alloy/Steel Trim
function ConstructPieceVertices(Piece)
{
  const Out = [];
  const Name = (Piece.Name || "").toLowerCase();
  const Cat = Piece.Category || "Prop";

  if (Cat === "Vehicle")
  {
    if (Name.includes("ferry"))
    {
      PushTaperedHull(Out, 0, 0.55, 0, 2.2, 5.2, 2.6, 5.8, 1.0, 0.1, 0);
      PushBox(Out, 0, 1.35, -0.2, 2.0, 0.7, 3.4, 3);
      PushTaperedHull(Out, 0, 1.95, 0.5, 1.7, 1.6, 1.4, 1.2, 0.55, 0, 1);
    }
    else if (Name.includes("pickup") || Name.includes("support"))
    {
      PushTaperedHull(Out, 0, 0.58, 0, 1.86, 4.3, 1.78, 4.15, 0.62, 0, 0);
      PushTaperedHull(Out, 0, 1.15, 0.45, 1.68, 1.85, 1.42, 1.4, 0.58, -0.1, 1);
      PushBox(Out, 0, 0.96, -1.35, 1.72, 0.28, 1.45, 3);
      for (const [Wx, Wz] of [[-0.92, 1.32], [0.92, 1.32], [-0.92, -1.28], [0.92, -1.28]])
        PushCylinderX(Out, Wx, 0.42, Wz, 0.42, 0.3, 14, 2);
    }
    else if (Name.includes("van") || Name.includes("forklift"))
    {
      PushTaperedHull(Out, 0, 0.82, 0, 1.78, 3.8, 1.68, 3.6, 1.12, 0, 0);
      PushTaperedHull(Out, 0, 1.12, 1.15, 1.64, 1.2, 1.52, 0.95, 0.52, 0.05, 1);
      for (const [Wx, Wz] of [[-0.88, 1.18], [0.88, 1.18], [-0.88, -1.18], [0.88, -1.18]])
        PushCylinderX(Out, Wx, 0.36, Wz, 0.36, 0.26, 12, 2);
    }
    else
    {
      // Sculpted Rally Hatchback / Cruiser / Sedan / Dune Buggy
      PushTaperedHull(Out, 0, 0.5, 0, 1.82, 3.9, 1.72, 3.72, 0.52, 0, 0);
      PushTaperedHull(Out, 0, 0.98, -0.18, 1.58, 2.15, 1.28, 1.55, 0.5, -0.12, 1);
      PushBox(Out, 0, 1.26, -1.18, 1.38, 0.08, 0.32, 0); // Rear rally wing
      PushBox(Out, 0, 0.34, 1.92, 1.68, 0.14, 0.22, 3); // Front splitter
      for (const [Wx, Wz] of [[-0.88, 1.22], [0.88, 1.22], [-0.88, -1.2], [0.88, -1.2]])
        PushCylinderX(Out, Wx, 0.36, Wz, 0.36, 0.28, 14, 2);
    }
  }
  else if (Cat === "Landscape")
  {
    PushBox(Out, 0, -0.14, 0, 18.0, 0.28, 18.0, 2);
    PushBox(Out, 0, 0.01, 0, 5.4, 0.03, 18.0, 3); // Road strip
  }
  else if (Cat === "Fluid")
  {
    PushBox(Out, 0, -0.06, 0, 16.0, 0.12, 10.0, 1);
  }
  else if (Cat === "Prop")
  {
    if (Name.includes("gantry") || Name.includes("arch") || Name.includes("crane"))
    {
      PushBox(Out, -3.1, 2.2, 0, 0.42, 4.4, 0.42, 3);
      PushBox(Out, 3.1, 2.2, 0, 0.42, 4.4, 0.42, 3);
      PushBox(Out, 0, 4.1, 0, 6.9, 0.78, 0.62, 0);
    }
    else if (Name.includes("grandstand") || Name.includes("garage") || Name.includes("container"))
    {
      PushBox(Out, 0, 1.1, 0, 4.4, 2.2, 2.4, 0);
      PushBox(Out, 0, 2.35, -0.2, 4.6, 0.3, 2.8, 3);
    }
    else
    {
      for (const [Dx, Dz] of [[-0.6, -0.4], [0.6, -0.4], [0, 0.55]])
        PushTaperedHull(Out, Dx, 0.45, Dz, 0.52, 0.52, 0.16, 0.16, 0.9, 0, 0);
    }
  }
  else if (Cat === "Foliage")
  {
    for (const [Fx, Fz, Fr] of [[-1.1, -0.5, 0.72], [0.9, 0.4, 0.85], [0.1, -0.9, 0.6]])
      PushSphere(Out, Fx, Fr * 0.75, Fz, Fr, 8, 10, 0.85, 0);
  }
  else if (Cat === "Camera")
  {
    PushBox(Out, 0, 0.25, 0, 0.45, 0.34, 0.62, 3);
    PushTaperedHull(Out, 0, 0.25, 0.52, 0.24, 0.24, 0.46, 0.46, 0.34, 0, 1);
  }
  else if (Cat === "Light" || Cat === "Sky")
  {
    PushSphere(Out, 0, 0.4, 0, 0.48, 10, 12, 1, 0);
  }
  else
  {
    PushBox(Out, 0, 0.35, 0, 2.8, 0.16, 0.45, 0);
  }

  return new Float32Array(Out);
}

// Deterministic 3D placement per Piece in the shared level space
function ComputeSceneLayout(Pieces = [])
{
  const Vehicles = Pieces.filter((P) => P.Category === "Vehicle");
  const Props = Pieces.filter((P) => P.Category === "Prop");
  const Others = Pieces.filter((P) => !["Vehicle", "Prop", "Landscape", "Fluid"].includes(P.Category));

  return Pieces.map((Piece) =>
  {
    const Cat = Piece.Category;
    if (Cat === "Landscape") return { Piece, Pos: [0, 0, 0], Yaw: 0, Radius: 6.5, BaseTint: [0.18, 0.2, 0.23] };
    if (Cat === "Fluid") return { Piece, Pos: [0, -0.04, -5.5], Yaw: 0, Radius: 5.0, BaseTint: [0.09, 0.32, 0.48] };

    if (Cat === "Vehicle")
    {
      const Idx = Vehicles.indexOf(Piece);
      const Offsets = [
        [0, 0, 0.4, 0.32, [0.16, 0.38, 0.78]],
        [-3.4, 0, -1.6, 0.48, [0.76, 0.28, 0.18]],
        [3.5, 0, -1.8, 0.18, [0.18, 0.56, 0.45]],
        [0, 0, -5.2, 0.0, [0.68, 0.54, 0.18]],
      ];
      const Pick = Offsets[Idx % Offsets.length];
      return { Piece, Pos: [Pick[0], Pick[1], Pick[2]], Yaw: Pick[3], Radius: 2.1, BaseTint: Pick[4] };
    }

    if (Cat === "Prop")
    {
      const Idx = Props.indexOf(Piece);
      const Name = Piece.Name.toLowerCase();
      if (Name.includes("gantry") || Name.includes("arch"))
        return { Piece, Pos: [0, 0, 3.6], Yaw: 0, Radius: 3.4, BaseTint: [0.82, 0.46, 0.14] };
      const Offsets = [
        [-5.2, 0, 2.2, 0.4],
        [5.2, 0, 1.8, -0.4],
        [-4.8, 0, -4.4, 0.2],
        [4.9, 0, -4.2, -0.25],
      ];
      const Pick = Offsets[Idx % Offsets.length];
      return { Piece, Pos: [Pick[0], Pick[1], Pick[2]], Yaw: Pick[3], Radius: 2.3, BaseTint: [0.46, 0.5, 0.58] };
    }

    const Idx = Others.indexOf(Piece);
    const Angle = (Idx / Math.max(1, Others.length)) * Math.PI * 1.6 - 1.2;
    const Y = Cat === "Sky" || Cat === "Light" ? 4.6 : Cat === "Camera" ? 1.5 : 0;
    const Dist = Cat === "Foliage" ? 5.6 : 6.2;
    const Tint = Cat === "Foliage"
      ? [0.2, 0.54, 0.28]
      : Cat === "Light"
        ? [0.96, 0.82, 0.42]
        : Cat === "Camera"
          ? [0.38, 0.62, 0.94]
          : [0.42, 0.58, 0.82];
    return {
      Piece,
      Pos: [Math.sin(Angle) * Dist, Y, Math.cos(Angle) * Dist],
      Yaw: -Angle,
      Radius: 1.3,
      BaseTint: Tint,
    };
  });
}

//============================================================================================================================================
//  MATRIX & PROJECTION MATH
//============================================================================================================================================

function PerspectiveMatrix(FovRad, Aspect, Near, Far)
{
  const F = 1 / Math.tan(FovRad * 0.5);
  const Nf = 1 / (Near - Far);
  return new Float32Array([
    F / Aspect, 0, 0, 0,
    0, F, 0, 0,
    0, 0, (Far + Near) * Nf, -1,
    0, 0, 2 * Far * Near * Nf, 0,
  ]);
}

function LookAtMatrix(Eye, Target, Up = [0, 1, 0])
{
  let Zx = Eye[0] - Target[0], Zy = Eye[1] - Target[1], Zz = Eye[2] - Target[2];
  let Len = Math.hypot(Zx, Zy, Zz) || 1;
  Zx /= Len; Zy /= Len; Zz /= Len;

  let Xx = Up[1] * Zz - Up[2] * Zy;
  let Xy = Up[2] * Zx - Up[0] * Zz;
  let Xz = Up[0] * Zy - Up[1] * Zx;
  Len = Math.hypot(Xx, Xy, Xz) || 1;
  Xx /= Len; Xy /= Len; Xz /= Len;

  const Yx = Zy * Xz - Zz * Xy;
  const Yy = Zz * Xx - Zx * Xz;
  const Yz = Zx * Xy - Zy * Xx;

  return new Float32Array([
    Xx, Yx, Zx, 0,
    Xy, Yy, Zy, 0,
    Xz, Yz, Zz, 0,
    -(Xx * Eye[0] + Xy * Eye[1] + Xz * Eye[2]),
    -(Yx * Eye[0] + Yy * Eye[1] + Yz * Eye[2]),
    -(Zx * Eye[0] + Zy * Eye[1] + Zz * Eye[2]),
    1,
  ]);
}

function ModelYawTranslate(Pos, Yaw)
{
  const C = Math.cos(Yaw), S = Math.sin(Yaw);
  return new Float32Array([
    C, 0, -S, 0,
    0, 1, 0, 0,
    S, 0, C, 0,
    Pos[0], Pos[1], Pos[2], 1,
  ]);
}

function ProjectPoint3D(WorldPt, View, Proj, Width, Height)
{
  const [X, Y, Z] = WorldPt;
  const Vx = View[0] * X + View[4] * Y + View[8] * Z + View[12];
  const Vy = View[1] * X + View[5] * Y + View[9] * Z + View[13];
  const Vz = View[2] * X + View[6] * Y + View[10] * Z + View[14];
  if (Vz >= -0.2) return null;
  const Cx = Proj[0] * Vx + Proj[8] * Vz;
  const Cy = Proj[5] * Vy + Proj[9] * Vz;
  const Cw = -Vz;
  return {
    Sx: (Cx / Cw * 0.5 + 0.5) * Width,
    Sy: (0.5 - Cy / Cw * 0.5) * Height,
    Depth: Cw,
  };
}

function ParseHexRgb01(Hex, Fallback = [0.23, 0.51, 0.96])
{
  if (typeof Hex !== "string" || !Hex.startsWith("#") || Hex.length < 7) return Fallback;
  const R = parseInt(Hex.slice(1, 3), 16) / 255;
  const G = parseInt(Hex.slice(3, 5), 16) / 255;
  const B = parseInt(Hex.slice(5, 7), 16) / 255;
  return Number.isFinite(R + G + B) ? [R, G, B] : Fallback;
}

//============================================================================================================================================
//  GLSL SHADERS (OpenPBR GGX + Clearcoat + 6 Spherical MatCaps + Clay + UV Checker + Grid)
//============================================================================================================================================

const VERT_SRC = `
attribute vec3 aPos;
attribute vec3 aNorm;
attribute vec2 aUv;
attribute float aRole;

uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;

varying vec3 vWorldPos;
varying vec3 vWorldNorm;
varying vec3 vViewNorm;
varying vec2 vUv;
varying float vRole;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  mat3 m3 = mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz);
  vec3 wn = normalize(m3 * aNorm);
  vWorldNorm = wn;
  mat3 v3 = mat3(uView[0].xyz, uView[1].xyz, uView[2].xyz);
  vViewNorm = normalize(v3 * wn);
  vUv = aUv;
  vRole = aRole;
  gl_Position = uProj * uView * wp;
}
`;

const FRAG_SRC = `
precision mediump float;

varying vec3 vWorldPos;
varying vec3 vWorldNorm;
varying vec3 vViewNorm;
varying vec2 vUv;
varying float vRole;

uniform vec3 uCamPos;
uniform vec3 uBaseColor;
uniform vec3 uSecondaryColor;
uniform float uRoughness;
uniform float uMetallic;
uniform float uClearcoat;
uniform int uSurfaceCode;
uniform float uDetailScale;
uniform float uFlakes;
uniform float uIridescence;
uniform float uSheen;
uniform vec3 uRadianceColor;
uniform float uRadianceStrength;
uniform int uMode;       // 0 = PBR, 1 = MatCap, 2 = Clay, 3 = UV Check, 4 = GridLine
uniform int uMatcapId;   // 0..5
uniform int uRig;        // 0 = Studio, 1 = Daylight, 2 = Night
uniform float uSelected; // 1.0 if selected piece

float hash31Vp(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3Vp(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31Vp(i), hash31Vp(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash31Vp(i + vec3(0.0, 1.0, 0.0)), hash31Vp(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(hash31Vp(i + vec3(0.0, 0.0, 1.0)), hash31Vp(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash31Vp(i + vec3(0.0, 1.0, 1.0)), hash31Vp(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z
  );
}

vec3 evalMatcap(vec3 vn, int id) {
  vec2 m = vn.xy;
  float r = clamp(length(m), 0.0, 1.0);
  float key = clamp(dot(normalize(vn), normalize(vec3(-0.42, 0.58, 0.70))), 0.0, 1.0);
  float rim = pow(clamp(1.0 - max(vn.z, 0.0), 0.0, 1.0), 2.4);
  if (id == 1) {
    // Sculpt Red Wax
    vec3 col = mix(vec3(0.18, 0.03, 0.03), vec3(0.68, 0.14, 0.12), pow(key, 0.85));
    col += vec3(0.95, 0.52, 0.42) * pow(key, 9.0) * 0.45;
    col += vec3(0.45, 0.09, 0.07) * rim * 0.55;
    return col;
  }
  if (id == 2) {
    // Gloss Ceramic
    vec3 col = mix(vec3(0.11, 0.14, 0.20), vec3(0.86, 0.90, 0.95), pow(key, 0.75));
    col += vec3(1.0) * pow(key, 28.0) * 0.9;
    col += vec3(0.38, 0.60, 0.95) * rim * 0.65;
    return col;
  }
  if (id == 3) {
    // Automotive Liquid Chrome
    float horizon = smoothstep(-0.08, 0.08, vn.y + 0.12 * sin(vn.x * 4.0));
    vec3 sky = mix(vec3(0.52, 0.72, 0.98), vec3(0.98, 0.99, 1.0), clamp(vn.y, 0.0, 1.0));
    vec3 ground = mix(vec3(0.05, 0.07, 0.11), vec3(0.36, 0.40, 0.48), clamp(-vn.y, 0.0, 1.0));
    vec3 col = mix(ground, sky, horizon);
    col += vec3(1.0) * pow(key, 36.0) * 0.85;
    return col;
  }
  if (id == 4) {
    // Warm Alabaster Clay
    vec3 col = mix(vec3(0.19, 0.13, 0.09), vec3(0.88, 0.76, 0.60), pow(key, 0.8));
    col += vec3(1.0, 0.94, 0.82) * pow(key, 14.0) * 0.3;
    return col;
  }
  if (id == 5) {
    // View-space Normal Diagnostic
    return normalize(vn) * 0.5 + 0.5;
  }
  // Default 0: Studio Slate
  vec3 base = mix(vec3(0.09, 0.11, 0.15), vec3(0.68, 0.74, 0.84), pow(key, 0.82));
  base += vec3(0.92, 0.96, 1.0) * pow(key, 18.0) * 0.42;
  base += vec3(0.28, 0.52, 0.92) * rim * 0.42;
  return base;
}

void main() {
  if (uMode == 4) {
    gl_FragColor = vec4(uBaseColor, 1.0);
    return;
  }

  vec3 N = normalize(vWorldNorm);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 VN = normalize(vViewNorm);

  // Resolve sub-part material (0 = body, 1 = glass, 2 = tyre/ground, 3 = alloy/road)
  vec3 albedo = uBaseColor;
  float rough = clamp(uRoughness, 0.04, 1.0);
  float metal = clamp(uMetallic, 0.0, 1.0);
  float coat = clamp(uClearcoat, 0.0, 1.0);
  vec3 emissiveTerm = uRadianceColor * uRadianceStrength * 0.45;

  // Evaluate compiled procedural surface kernel on primary surface (vRole < 0.5)
  if (vRole < 0.5) {
    float sc = max(2.0, min(48.0, uDetailScale * 0.25));
    vec3 pp = vWorldPos * (sc * 0.22);

    if (uFlakes > 0.04) {
      float fCell = hash31Vp(floor(vWorldPos * 22.0));
      if (fCell > (1.0 - uFlakes * 0.68)) {
        albedo = mix(albedo, uSecondaryColor, 0.65);
        metal = max(metal, 0.88);
        rough = min(rough, 0.14);
      }
    }

    if (uSurfaceCode == 4 || uSurfaceCode == 7 || uSurfaceCode == 19) {
      vec2 wuv = vUv * max(8.0, sc * 1.4);
      float over = mod(floor(wuv.x) + floor(wuv.y), 2.0);
      vec2 wf = fract(wuv);
      float bundle = 0.55 + 0.45 * sin((over > 0.5 ? wf.y : wf.x) * 3.14159);
      albedo = mix(albedo, uSecondaryColor, over * 0.45) * bundle;
    } else if (uSurfaceCode == 5) {
      float cam = noise3Vp(vWorldPos * 1.8);
      albedo = cam > 0.58 ? uSecondaryColor : cam < 0.34 ? albedo * 0.48 : albedo;
    } else if (uSurfaceCode == 13 || uSurfaceCode == 24) {
      float vein = pow(1.0 - abs(sin(vWorldPos.x * 3.2 + vWorldPos.z * 2.4 + noise3Vp(vWorldPos * 2.6) * 2.5)), 4.0);
      albedo = mix(albedo, uSecondaryColor, vein * 0.82);
    } else if (uSurfaceCode == 17) {
      vec2 cuv = fract(vUv * 4.0);
      float bus = (abs(cuv.x - 0.25) < 0.035 || abs(cuv.x - 0.75) < 0.035 || fract(cuv.y * 8.0) < 0.09) ? 1.0 : 0.0;
      albedo = mix(vec3(0.04, 0.09, 0.28), vec3(0.86, 0.89, 0.94), bus);
      metal = mix(0.25, 0.95, bus);
      rough = mix(0.12, 0.24, bus);
    } else if (uSurfaceCode == 22) {
      float row = floor(vUv.y * 9.0);
      vec2 tuv = fract(vec2(vUv.x * 6.0 + mod(row, 2.0) * 0.5, vUv.y * 9.0));
      float grout = (tuv.x < 0.07 || tuv.y < 0.09) ? 1.0 : 0.0;
      albedo = mix(albedo, uSecondaryColor, grout);
      rough = mix(rough, 0.92, grout);
      coat *= (1.0 - grout);
    } else if (uSurfaceCode == 23 || uSurfaceCode == 12 || uSurfaceCode == 37 || uSurfaceCode == 38) {
      float gran = noise3Vp(pp * 3.5);
      albedo = mix(albedo, uSecondaryColor, gran * 0.55);
    } else if (uSurfaceCode == 43) {
      vec2 puv = vUv * 10.0;
      vec2 pf = fract(puv) - 0.5;
      float ch = hash31Vp(vec3(floor(puv), 7.0));
      float via = (ch > 0.6 && length(pf) < 0.26 && length(pf) > 0.11) ? 1.0 : 0.0;
      float trc = (via < 0.5 && ((ch > 0.3 && abs(pf.y) < 0.09) || (ch <= 0.3 && abs(pf.x) < 0.09))) ? 1.0 : 0.0;
      albedo = via > 0.5 ? vec3(0.95, 0.76, 0.25) : trc > 0.5 ? mix(albedo, uSecondaryColor, 0.65) * 1.28 : albedo;
      metal = via > 0.5 ? 0.95 : trc > 0.5 ? 0.45 : metal;
    } else if (uSurfaceCode == 44) {
      vec2 suv = fract(vUv * 8.0);
      float lane = (suv.x < 0.08 || suv.y < 0.08) ? 1.0 : 0.0;
      vec3 diff = 0.5 + 0.5 * cos((vUv.x + vUv.y) * 16.0 + vec3(0.0, 2.1, 4.2));
      albedo = lane > 0.5 ? vec3(0.75, 0.78, 0.84) : mix(albedo, diff, 0.38);
      metal = 0.88;
      rough = 0.08;
    } else if (uSurfaceCode == 48) {
      float crk = pow(1.0 - abs(sin(vWorldPos.x * 3.8 + noise3Vp(vWorldPos * 2.5) * 3.2)), 6.0);
      albedo = mix(vec3(0.05, 0.05, 0.06), vec3(1.0, 0.32, 0.04), crk);
      emissiveTerm += vec3(1.2, 0.38, 0.04) * crk;
      rough = mix(0.86, 0.18, crk);
    } else if (uSurfaceCode >= 47 && uSurfaceCode <= 59) {
      float scan = pow(1.0 - abs(sin((vWorldPos.x + vWorldPos.z) * 5.0)), 6.0);
      emissiveTerm += uSecondaryColor * scan * 0.65;
    }

    if (uIridescence > 0.05) {
      float iriPhase = max(dot(N, V), 0.0) * 9.5;
      vec3 iriRgb = 0.5 + 0.5 * cos(iriPhase + vec3(0.0, 2.09, 4.18));
      albedo = mix(albedo, iriRgb, uIridescence * 0.52);
    }
  }

  if (vRole > 0.5 && vRole < 1.5) {
    albedo = vec3(0.08, 0.13, 0.21);
    rough = 0.08;
    metal = 0.1;
    coat = 0.95;
    emissiveTerm = vec3(0.0);
  } else if (vRole > 1.5 && vRole < 2.5) {
    albedo = uBaseColor * 0.55;
    rough = 0.82;
    metal = 0.04;
    coat = 0.0;
    emissiveTerm = vec3(0.0);
  } else if (vRole > 2.5) {
    albedo = vec3(0.62, 0.66, 0.72);
    rough = 0.32;
    metal = 0.75;
    coat = 0.2;
    emissiveTerm = vec3(0.0);
  }

  vec3 color = vec3(0.0);

  if (uMode == 1) {
    color = evalMatcap(VN, uMatcapId);
    if (vRole > 1.5 && vRole < 2.5) color *= 0.68;
  } else if (uMode == 2) {
    // Clay mode
    vec3 L = normalize(vec3(0.45, 0.78, 0.42));
    float ndl = clamp(dot(N, L), 0.0, 1.0);
    float hemi = N.y * 0.5 + 0.5;
    color = vec3(0.64, 0.66, 0.70) * (0.28 + 0.68 * ndl + 0.18 * hemi);
  } else if (uMode == 3) {
    // UV Checker mode
    vec2 gridUv = vUv * 8.0;
    float chk = mod(floor(gridUv.x) + floor(gridUv.y), 2.0);
    vec3 uvCol = mix(vec3(0.13, 0.16, 0.22), vec3(0.78, 0.84, 0.94), chk);
    uvCol = mix(uvCol, vec3(vUv.x, vUv.y, 0.55), 0.28);
    float shade = 0.45 + 0.55 * clamp(dot(N, normalize(vec3(0.4, 0.8, 0.4))), 0.0, 1.0);
    color = uvCol * shade;
  } else {
    // Physically Based OpenPBR GGX + Clearcoat
    vec3 L1 = uRig == 1 ? normalize(vec3(0.55, 0.82, 0.25)) : uRig == 2 ? normalize(vec3(-0.3, 0.65, 0.68)) : normalize(vec3(0.48, 0.74, 0.46));
    vec3 C1 = uRig == 1 ? vec3(1.25, 1.18, 1.06) : uRig == 2 ? vec3(0.52, 0.72, 1.15) : vec3(1.12, 1.14, 1.20);
    vec3 L2 = normalize(vec3(-0.68, 0.36, -0.58));
    vec3 C2 = uRig == 2 ? vec3(0.48, 0.28, 0.62) : vec3(0.36, 0.46, 0.64);

    vec3 F0 = mix(vec3(0.04), albedo, metal);
    float a = rough * rough;
    float a2 = a * a;

    // Key + Rim lights
    for (int i = 0; i < 2; i++) {
      vec3 L = i == 0 ? L1 : L2;
      vec3 Lcol = i == 0 ? C1 : C2;
      vec3 H = normalize(V + L);
      float NdotL = max(dot(N, L), 0.0);
      float NdotV = max(dot(N, V), 0.001);
      float NdotH = max(dot(N, H), 0.0);
      float VdotH = max(dot(V, H), 0.0);

      float denom = (NdotH * NdotH * (a2 - 1.0) + 1.0);
      float D = a2 / max(3.14159 * denom * denom, 0.0001);
      vec3 F = F0 + (1.0 - F0) * pow(1.0 - VdotH, 5.0);
      float k = (rough + 1.0) * (rough + 1.0) / 8.0;
      float G = (NdotV / (NdotV * (1.0 - k) + k)) * (NdotL / (NdotL * (1.0 - k) + k));
      vec3 spec = (D * F * G) / max(4.0 * NdotV * NdotL, 0.001);
      vec3 kD = (vec3(1.0) - F) * (1.0 - metal);
      color += (kD * albedo / 3.14159 + spec) * Lcol * NdotL;

      // Dielectric Clearcoat lobe
      if (coat > 0.01) {
        float ca = 0.06;
        float cd = (NdotH * NdotH * (ca * ca - 1.0) + 1.0);
        float cD = (ca * ca) / max(3.14159 * cd * cd, 0.0001);
        float cF = 0.04 + 0.96 * pow(1.0 - VdotH, 5.0);
        color += vec3(cD * cF * 0.25 * coat) * Lcol * NdotL;
      }
    }

    // Hemisphere ambient + Fresnel environment reflection + Grazing Sheen + Emissive
    float skyFac = N.y * 0.5 + 0.5;
    vec3 envAmb = mix(vec3(0.06, 0.07, 0.09), uRig == 2 ? vec3(0.10, 0.15, 0.28) : vec3(0.22, 0.27, 0.36), skyFac);
    float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
    vec3 envSpec = mix(F0, vec3(0.85, 0.92, 1.0), fres * (1.0 - rough * 0.75)) * (0.22 + 0.35 * coat);
    color += albedo * (1.0 - metal) * envAmb + envSpec * envAmb * 1.35 + emissiveTerm;
    if (uSheen > 0.02 && vRole < 0.5) {
      color += mix(albedo, vec3(1.0), 0.5) * pow(1.0 - max(dot(N, V), 0.0), 3.2) * uSheen * 0.45;
    }
  }

  // Subtle selection rim highlight on active object
  if (uSelected > 0.5) {
    float selRim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    color += vec3(0.23, 0.51, 0.96) * selRim * 0.42;
  }

  // ACES-inspired filmic tonemap + sRGB gamma
  color = (color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14);
  color = pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2));
  gl_FragColor = vec4(color, 1.0);
}
`;

function BuildGroundGridLines(Extent = 10, Step = 1)
{
  const Out = [];
  for (let I = -Extent; I <= Extent; I += Step)
  {
    const Major = I === 0 ? 1 : 0;
    Out.push(I, 0.005, -Extent, 0, 1, 0, Major, 0, 0);
    Out.push(I, 0.005, Extent, 0, 1, 0, Major, 0, 0);
    Out.push(-Extent, 0.005, I, 0, 1, 0, Major, 1, 0);
    Out.push(Extent, 0.005, I, 0, 1, 0, Major, 1, 0);
  }
  return new Float32Array(Out);
}

//============================================================================================================================================
//  VIEWPORT3D COMPONENT
//============================================================================================================================================

export function Viewport3D({
  Level,
  Workspace,
  Debug,
  Echo,
  Piece,
  LoadedPieces = [],
  HiddenHere = {},
  WorkspaceLayerBundle,
  Isolated = false,
  StackLayers = [],
  SelectedLayer = null,
  ActiveSurfaceSummary = null,
  ObjectMaterialsMap = {},
  AssignMaterialToObject = null,
  OpenContentBrowser = null,
  CameraPresetCommand = null,
  SelectPiece,
  OpenContextMenu,
})
{
  const ContainerRef = useRef(null);
  const CanvasRef = useRef(null);
  const GlBundleRef = useRef(null);
  const RightClickDownRef = useRef(null);
  const DragRef = useRef(null);

  const [ShadingMode, AssignShadingMode] = useState("pbr"); // "pbr" | "matcap" | "clay" | "uv"
  const [MatCapKey, AssignMatCapKey] = useState("slate");
  const [LightRig, AssignLightRig] = useState("softbox");
  const [ShowGrid, AssignShowGrid] = useState(true);
  const [ShowWire, AssignShowWire] = useState(false);
  const [Turntable, AssignTurntable] = useState(false);
  const [ShowPip, AssignShowPip] = useState(true);
  const [WebGlReady, AssignWebGlReady] = useState(false);
  const [ViewSize, AssignViewSize] = useState({ Width: 760, Height: 480 });
  const [DropHoverPiece, AssignDropHoverPiece] = useState(null);

  const [Cam, AssignCam] = useState({
    Yaw: 0.62,
    Pitch: 0.36,
    Dist: 8.6,
    Target: [0, 0.65, 0],
  });

  // Compute full 3D scene layout for the current Level
  const SceneNodes = useMemo(() => ComputeSceneLayout(Level?.Pieces || []), [Level]);

  // Determine EXACTLY which objects are enabled/visible based on active Workspace + active Workspace Layer(s) + Isolation + Eye flags!
  const VisibleNodes = useMemo(() =>
  {
    const LoadedNames = new Set((LoadedPieces || []).map((P) => P.Name));

    return SceneNodes.filter(({ Piece: P }) =>
    {
      if (Workspace.Key === "Scene")
      {
        const FolderName = P.Category === "Vehicle"
          ? "Vehicles"
          : P.Category === "Prop"
            ? "Props"
            : P.Category === "Camera"
              ? "Cameras"
              : "World";
        if (HiddenHere[`folder:${FolderName}`]) return false;
        if (HiddenHere[`piece:${P.Name}`]) return false;
        return true;
      }

      // Non-Scene workspaces: ONLY enable objects belonging to the currently active/shown Workspace Layer(s)!
      if (!LoadedNames.has(P.Name)) return false;
      if (Isolated && Piece && P.Name !== Piece.Name) return false;
      if (HiddenHere[`piece:${P.Name}`]) return false;
      return true;
    });
  }, [SceneNodes, Workspace.Key, LoadedPieces, Isolated, Piece, HiddenHere]);

  // Respond to external Fit / Camera preset triggers
  const FocusSelection = () =>
  {
    const ActiveNode = VisibleNodes.find((N) => N.Piece.Name === Piece?.Name) || VisibleNodes[0];
    if (ActiveNode)
    {
      AssignCam((Prev) => ({
        ...Prev,
        Target: [ActiveNode.Pos[0], ActiveNode.Pos[1] + 0.55, ActiveNode.Pos[2]],
        Dist: Math.max(4.4, ActiveNode.Radius * 3.1),
      }));
    }
    else
    {
      AssignCam((Prev) => ({ ...Prev, Target: [0, 0.6, 0], Dist: 9.0 }));
    }
  };

  useEffect(() =>
  {
    if (!CameraPresetCommand) return;
    if (CameraPresetCommand.Kind === "fit") FocusSelection();
    else if (CameraPresetCommand.Kind === "front") AssignCam((P) => ({ ...P, Yaw: 0, Pitch: 0.14 }));
    else if (CameraPresetCommand.Kind === "side") AssignCam((P) => ({ ...P, Yaw: Math.PI * 0.5, Pitch: 0.14 }));
    else if (CameraPresetCommand.Kind === "top") AssignCam((P) => ({ ...P, Yaw: 0, Pitch: 1.42 }));
    else if (CameraPresetCommand.Kind === "persp") AssignCam((P) => ({ ...P, Yaw: 0.62, Pitch: 0.36 }));
  }, [CameraPresetCommand]);

  // Observe viewport container dimensions
  useEffect(() =>
  {
    const El = ContainerRef.current;
    if (!El) return;
    const Measure = () =>
    {
      const Rect = El.getBoundingClientRect();
      if (Rect.width > 20 && Rect.height > 20)
      {
        AssignViewSize({ Width: Math.round(Rect.width), Height: Math.round(Rect.height) });
      }
    };
    Measure();
    if (typeof ResizeObserver !== "undefined")
    {
      const Ro = new ResizeObserver(Measure);
      Ro.observe(El);
      return () => Ro.disconnect();
    }
  }, []);

  // Optional turntable animation
  useEffect(() =>
  {
    if (!Turntable) return;
    let RafId = 0;
    const Step = () =>
    {
      AssignCam((Prev) => ({ ...Prev, Yaw: Prev.Yaw + 0.008 }));
      RafId = requestAnimationFrame(Step);
    };
    RafId = requestAnimationFrame(Step);
    return () => cancelAnimationFrame(RafId);
  }, [Turntable]);

  // Initialize WebGL shaders & mesh buffers once per Level
  useEffect(() =>
  {
    const Canvas = CanvasRef.current;
    if (!Canvas) return;
    let Gl = null;
    try
    {
      Gl = Canvas.getContext("webgl", { antialias: true, alpha: false }) || Canvas.getContext("experimental-webgl");
    }
    catch
    {
      Gl = null;
    }
    if (!Gl)
    {
      AssignWebGlReady(false);
      return;
    }

    const Compile = (Type, Src) =>
    {
      const Sh = Gl.createShader(Type);
      Gl.shaderSource(Sh, Src);
      Gl.compileShader(Sh);
      if (!Gl.getShaderParameter(Sh, Gl.COMPILE_STATUS))
      {
        Gl.deleteShader(Sh);
        return null;
      }
      return Sh;
    };

    const Vs = Compile(Gl.VERTEX_SHADER, VERT_SRC);
    const Fs = Compile(Gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!Vs || !Fs)
    {
      AssignWebGlReady(false);
      return;
    }

    const Prog = Gl.createProgram();
    Gl.attachShader(Prog, Vs);
    Gl.attachShader(Prog, Fs);
    Gl.linkProgram(Prog);
    if (!Gl.getProgramParameter(Prog, Gl.LINK_STATUS))
    {
      AssignWebGlReady(false);
      return;
    }

    const BuffersByName = new Map();
    for (const Node of SceneNodes)
    {
      const Verts = ConstructPieceVertices(Node.Piece);
      const Vbo = Gl.createBuffer();
      Gl.bindBuffer(Gl.ARRAY_BUFFER, Vbo);
      Gl.bufferData(Gl.ARRAY_BUFFER, Verts, Gl.STATIC_DRAW);
      BuffersByName.set(Node.Piece.Name, { Vbo, Count: Verts.length / 9 });
    }

    const GridVerts = BuildGroundGridLines(10, 1);
    const GridVbo = Gl.createBuffer();
    Gl.bindBuffer(Gl.ARRAY_BUFFER, GridVbo);
    Gl.bufferData(Gl.ARRAY_BUFFER, GridVerts, Gl.STATIC_DRAW);

    GlBundleRef.current = {
      Gl,
      Prog,
      BuffersByName,
      GridVbo,
      GridCount: GridVerts.length / 9,
      Loc: {
        aPos: Gl.getAttribLocation(Prog, "aPos"),
        aNorm: Gl.getAttribLocation(Prog, "aNorm"),
        aUv: Gl.getAttribLocation(Prog, "aUv"),
        aRole: Gl.getAttribLocation(Prog, "aRole"),
        uProj: Gl.getUniformLocation(Prog, "uProj"),
        uView: Gl.getUniformLocation(Prog, "uView"),
        uModel: Gl.getUniformLocation(Prog, "uModel"),
        uCamPos: Gl.getUniformLocation(Prog, "uCamPos"),
        uBaseColor: Gl.getUniformLocation(Prog, "uBaseColor"),
        uSecondaryColor: Gl.getUniformLocation(Prog, "uSecondaryColor"),
        uRoughness: Gl.getUniformLocation(Prog, "uRoughness"),
        uMetallic: Gl.getUniformLocation(Prog, "uMetallic"),
        uClearcoat: Gl.getUniformLocation(Prog, "uClearcoat"),
        uSurfaceCode: Gl.getUniformLocation(Prog, "uSurfaceCode"),
        uDetailScale: Gl.getUniformLocation(Prog, "uDetailScale"),
        uFlakes: Gl.getUniformLocation(Prog, "uFlakes"),
        uIridescence: Gl.getUniformLocation(Prog, "uIridescence"),
        uSheen: Gl.getUniformLocation(Prog, "uSheen"),
        uRadianceColor: Gl.getUniformLocation(Prog, "uRadianceColor"),
        uRadianceStrength: Gl.getUniformLocation(Prog, "uRadianceStrength"),
        uMode: Gl.getUniformLocation(Prog, "uMode"),
        uMatcapId: Gl.getUniformLocation(Prog, "uMatcapId"),
        uRig: Gl.getUniformLocation(Prog, "uRig"),
        uSelected: Gl.getUniformLocation(Prog, "uSelected"),
      },
    };
    AssignWebGlReady(true);
  }, [SceneNodes]);

  // Compute camera eye & matrices
  const CameraState = useMemo(() =>
  {
    const Cp = Math.cos(Cam.Pitch), Sp = Math.sin(Cam.Pitch);
    const Eye = [
      Cam.Target[0] + Math.sin(Cam.Yaw) * Cp * Cam.Dist,
      Cam.Target[1] + Sp * Cam.Dist,
      Cam.Target[2] + Math.cos(Cam.Yaw) * Cp * Cam.Dist,
    ];
    const Aspect = Math.max(0.25, ViewSize.Width / Math.max(1, ViewSize.Height));
    const Proj = PerspectiveMatrix((44 * Math.PI) / 180, Aspect, 0.15, 120);
    const View = LookAtMatrix(Eye, Cam.Target);
    return { Eye, Proj, View };
  }, [Cam, ViewSize]);

  // Draw WebGL frame whenever visible objects, shading mode, camera, or surface parameters change
  useEffect(() =>
  {
    const Bundle = GlBundleRef.current;
    const Canvas = CanvasRef.current;
    if (!WebGlReady || !Bundle || !Canvas) return;

    const { Gl, Prog, BuffersByName, GridVbo, GridCount, Loc } = Bundle;
    const Dpr = typeof window !== "undefined" ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const W = Math.max(1, Math.round(ViewSize.Width * Dpr));
    const H = Math.max(1, Math.round(ViewSize.Height * Dpr));
    if (Canvas.width !== W || Canvas.height !== H)
    {
      Canvas.width = W;
      Canvas.height = H;
    }

    Gl.viewport(0, 0, W, H);
    Gl.enable(Gl.DEPTH_TEST);
    Gl.clearColor(0.055, 0.062, 0.082, 1.0);
    Gl.clear(Gl.COLOR_BUFFER_BIT | Gl.DEPTH_BUFFER_BIT);

    Gl.useProgram(Prog);
    Gl.uniformMatrix4fv(Loc.uProj, false, CameraState.Proj);
    Gl.uniformMatrix4fv(Loc.uView, false, CameraState.View);
    Gl.uniform3fv(Loc.uCamPos, CameraState.Eye);

    const ModeInt = ShadingMode === "matcap" ? 1 : ShadingMode === "clay" ? 2 : ShadingMode === "uv" ? 3 : 0;
    const McEntry = MatCapDefinitions.find((M) => M.Key === MatCapKey) || MatCapDefinitions[0];
    const RigEntry = LightingRigList.find((R) => R.Key === LightRig) || LightingRigList[0];
    Gl.uniform1i(Loc.uMatcapId, McEntry.Index);
    Gl.uniform1i(Loc.uRig, RigEntry.Index);

    const BindVertexLayout = (Vbo) =>
    {
      Gl.bindBuffer(Gl.ARRAY_BUFFER, Vbo);
      const Stride = 9 * 4;
      Gl.enableVertexAttribArray(Loc.aPos);
      Gl.vertexAttribPointer(Loc.aPos, 3, Gl.FLOAT, false, Stride, 0);
      Gl.enableVertexAttribArray(Loc.aNorm);
      Gl.vertexAttribPointer(Loc.aNorm, 3, Gl.FLOAT, false, Stride, 12);
      Gl.enableVertexAttribArray(Loc.aUv);
      Gl.vertexAttribPointer(Loc.aUv, 2, Gl.FLOAT, false, Stride, 24);
      Gl.enableVertexAttribArray(Loc.aRole);
      Gl.vertexAttribPointer(Loc.aRole, 1, Gl.FLOAT, false, Stride, 32);
    };

    // Ground grid pass
    if (ShowGrid)
    {
      BindVertexLayout(GridVbo);
      Gl.uniformMatrix4fv(Loc.uModel, false, ModelYawTranslate([0, 0, 0], 0));
      Gl.uniform1i(Loc.uMode, 4);
      Gl.uniform3fv(Loc.uBaseColor, [0.16, 0.19, 0.25]);
      Gl.drawArrays(Gl.LINES, 0, GridCount);
    }

    // Active piece OpenPBR overrides from live Paint stack (when painting)
    const ActiveRgb = ActiveSurfaceSummary?.Colour
      ? ParseHexRgb01(ActiveSurfaceSummary.Colour)
      : null;

    // Render EVERY enabled/visible 3D object with its own compiled OpenPBR material!
    for (const Node of VisibleNodes)
    {
      const Entry = BuffersByName.get(Node.Piece.Name);
      if (!Entry) continue;
      BindVertexLayout(Entry.Vbo);

      const SelectedNode = Piece && Node.Piece.Name === Piece.Name;
      const ObjMat = ObjectMaterialsMap?.[Node.Piece.Name] || null;
      const UsePaintOverride = SelectedNode && Workspace.Key === "Paint" && ActiveRgb;

      const BaseColor = UsePaintOverride
        ? ActiveRgb
        : ObjMat?.color
          ? ParseHexRgb01(ObjMat.color, Node.BaseTint)
          : (SelectedNode && ActiveRgb ? ActiveRgb : Node.BaseTint);
      const SecColor = ObjMat?.secondaryColor
        ? ParseHexRgb01(ObjMat.secondaryColor, BaseColor)
        : BaseColor;
      const Rough = UsePaintOverride
        ? ActiveSurfaceSummary.Roughness
        : ObjMat
          ? (ObjMat.roughness ?? 0.3)
          : (SelectedNode && ActiveSurfaceSummary ? ActiveSurfaceSummary.Roughness : (Node.Piece.Category === "Vehicle" ? 0.24 : 0.56));
      const Metal = UsePaintOverride
        ? ActiveSurfaceSummary.Metallic
        : ObjMat
          ? (ObjMat.metalness ?? 0)
          : (SelectedNode && ActiveSurfaceSummary ? ActiveSurfaceSummary.Metallic : (Node.Piece.Category === "Vehicle" ? 0.18 : 0.08));
      const Coat = UsePaintOverride
        ? ActiveSurfaceSummary.Coat
        : ObjMat
          ? (ObjMat.coat ?? 0)
          : (SelectedNode && ActiveSurfaceSummary ? ActiveSurfaceSummary.Coat : (Node.Piece.Category === "Vehicle" ? 0.75 : 0.05));
      const RadCol = ObjMat?.radianceColour
        ? ParseHexRgb01(ObjMat.radianceColour, [0.24, 0.65, 1.0])
        : [0, 0, 0];

      Gl.uniformMatrix4fv(Loc.uModel, false, ModelYawTranslate(Node.Pos, Node.Yaw));
      Gl.uniform1i(Loc.uMode, ModeInt);
      Gl.uniform3fv(Loc.uBaseColor, BaseColor);
      if (Loc.uSecondaryColor) Gl.uniform3fv(Loc.uSecondaryColor, SecColor);
      Gl.uniform1f(Loc.uRoughness, Rough);
      Gl.uniform1f(Loc.uMetallic, Metal);
      Gl.uniform1f(Loc.uClearcoat, Coat);
      if (Loc.uSurfaceCode) Gl.uniform1i(Loc.uSurfaceCode, ObjMat ? (ObjMat.surfaceCode ?? 0) : 0);
      if (Loc.uDetailScale) Gl.uniform1f(Loc.uDetailScale, ObjMat ? (ObjMat.detailScale ?? 28) : 28);
      if (Loc.uFlakes) Gl.uniform1f(Loc.uFlakes, ObjMat ? (ObjMat.flakes ?? 0) : 0);
      if (Loc.uIridescence) Gl.uniform1f(Loc.uIridescence, ObjMat && (ObjMat.iridescent || ObjMat.iridescence > 0.04) ? Math.max(0.35, ObjMat.iridescence || 0.8) : 0);
      if (Loc.uSheen) Gl.uniform1f(Loc.uSheen, ObjMat ? (ObjMat.sheen ?? 0) : 0);
      if (Loc.uRadianceColor) Gl.uniform3fv(Loc.uRadianceColor, RadCol);
      if (Loc.uRadianceStrength) Gl.uniform1f(Loc.uRadianceStrength, ObjMat ? (ObjMat.radianceStrength ?? 0) : 0);
      Gl.uniform1f(Loc.uSelected, (SelectedNode || DropHoverPiece === Node.Piece.Name) ? 1.0 : 0.0);
      Gl.drawArrays(Gl.TRIANGLES, 0, Entry.Count);

      if (ShowWire)
      {
        Gl.uniform1i(Loc.uMode, 4);
        Gl.uniform3fv(Loc.uBaseColor, SelectedNode ? [0.38, 0.65, 0.98] : [0.22, 0.26, 0.34]);
        Gl.drawArrays(Gl.LINES, 0, Entry.Count);
      }
    }
  }, [WebGlReady, ViewSize, CameraState, VisibleNodes, Piece, ShadingMode, MatCapKey, LightRig, ShowGrid, ShowWire, ActiveSurfaceSummary, ObjectMaterialsMap, Workspace.Key, DropHoverPiece]);

  // Projected 2D anchors for click-picking AND headless SVG fallback
  const ProjectedNodes = useMemo(() =>
  {
    return VisibleNodes
      .map((Node) =>
      {
        const Center = ProjectPoint3D(
          [Node.Pos[0], Node.Pos[1] + 0.65, Node.Pos[2]],
          CameraState.View,
          CameraState.Proj,
          ViewSize.Width,
          ViewSize.Height,
        );
        if (!Center) return null;
        const ScreenRadius = Math.max(18, Math.min(130, (Node.Radius * ViewSize.Height * 0.65) / Math.max(1, Center.Depth)));
        return { ...Node, ScreenX: Center.Sx, ScreenY: Center.Sy, ScreenRadius, Depth: Center.Depth };
      })
      .filter(Boolean)
      .sort((A, B) => B.Depth - A.Depth);
  }, [VisibleNodes, CameraState, ViewSize]);

  const PrimaryLayer = WorkspaceLayerBundle?.Primary;
  const ShowPatternPip = Workspace.Key === "Pattern" && StackLayers.length > 0;
  const ShowStampPip = Workspace.Key === "Stamp" && StackLayers.length > 0;
  const EchoSymbol = Echo?.Symbol || Workspace.Symbol;

  return (
    <div
      ref={ContainerRef}
      className="vp3 pv-viewport"
      data-shading-mode={ShadingMode}
      data-matcap-key={MatCapKey}
      data-visible-count={VisibleNodes.length}
      data-visible-pieces={VisibleNodes.map((N) => N.Piece.Name).join("|")}
      onPointerDown={(Event) =>
      {
        if (Event.target.closest(".vp3-hud-top, .vp3-hud-bottom, .vp3-pip")) return;
        if (Event.button === 2)
        {
          RightClickDownRef.current = { X: Event.clientX, Y: Event.clientY };
          return;
        }
        DragRef.current = {
          StartX: Event.clientX,
          StartY: Event.clientY,
          LastX: Event.clientX,
          LastY: Event.clientY,
          Pan: Event.button === 1 || Event.shiftKey,
          Moved: false,
        };
        Event.currentTarget.setPointerCapture?.(Event.pointerId);
      }}
      onPointerMove={(Event) =>
      {
        const Drag = DragRef.current;
        if (!Drag) return;
        const Dx = Event.clientX - Drag.LastX;
        const Dy = Event.clientY - Drag.LastY;
        Drag.LastX = Event.clientX;
        Drag.LastY = Event.clientY;
        if (Math.hypot(Event.clientX - Drag.StartX, Event.clientY - Drag.StartY) > 4) Drag.Moved = true;

        if (Drag.Pan)
        {
          const Scale = Cam.Dist * 0.0022;
          const RightX = Math.cos(Cam.Yaw), RightZ = -Math.sin(Cam.Yaw);
          AssignCam((Prev) => ({
            ...Prev,
            Target: [
              Prev.Target[0] - Dx * RightX * Scale,
              Math.max(-1, Math.min(6, Prev.Target[1] + Dy * Scale)),
              Prev.Target[2] - Dx * RightZ * Scale,
            ],
          }));
        }
        else
        {
          AssignCam((Prev) => ({
            ...Prev,
            Yaw: Prev.Yaw - Dx * 0.0075,
            Pitch: Math.max(-0.08, Math.min(1.48, Prev.Pitch + Dy * 0.0065)),
          }));
        }
      }}
      onPointerUp={(Event) =>
      {
        const Drag = DragRef.current;
        DragRef.current = null;
        if (Drag && !Drag.Moved && Event.button === 0 && !Event.target.closest("button"))
        {
          const Rect = ContainerRef.current?.getBoundingClientRect();
          if (Rect)
          {
            const LocalX = Event.clientX - Rect.left;
            const LocalY = Event.clientY - Rect.top;
            // Front-to-back hit test on visible 3D objects
            const FrontToBack = [...ProjectedNodes].reverse();
            const Hit = FrontToBack.find((N) => Math.hypot(LocalX - N.ScreenX, LocalY - N.ScreenY) <= N.ScreenRadius);
            if (Hit) SelectPiece?.(Hit.Piece.Name);
          }
        }
      }}
      onWheel={(Event) =>
      {
        if (Event.target.closest(".vp3-pip")) return;
        Event.preventDefault();
        const Factor = Event.deltaY > 0 ? 1.09 : 0.91;
        AssignCam((Prev) => ({ ...Prev, Dist: Math.max(2.6, Math.min(28, Prev.Dist * Factor)) }));
      }}
      onContextMenu={(Event) =>
      {
        Event.preventDefault();
        if (RightClickDownRef.current && Math.hypot(Event.clientX - RightClickDownRef.current.X, Event.clientY - RightClickDownRef.current.Y) > 5) return;
        OpenContextMenu?.({ X: Event.clientX, Y: Event.clientY });
      }}
      onDragOver={(Event) =>
      {
        if (!AssignMaterialToObject) return;
        Event.preventDefault();
        Event.dataTransfer.dropEffect = "copy";
        const Rect = ContainerRef.current?.getBoundingClientRect();
        if (Rect)
        {
          const LocalX = Event.clientX - Rect.left;
          const LocalY = Event.clientY - Rect.top;
          const FrontToBack = [...ProjectedNodes].reverse();
          const Hit = FrontToBack.find((N) => Math.hypot(LocalX - N.ScreenX, LocalY - N.ScreenY) <= N.ScreenRadius * 1.15);
          AssignDropHoverPiece(Hit?.Piece.Name || Piece?.Name || VisibleNodes[0]?.Piece.Name || null);
        }
      }}
      onDragLeave={() => AssignDropHoverPiece(null)}
      onDrop={(Event) =>
      {
        if (!AssignMaterialToObject) return;
        const RawMat = Event.dataTransfer?.getData("application/x-frontier-material") || Event.dataTransfer?.getData("text/frontier-material");
        if (!RawMat) { AssignDropHoverPiece(null); return; }
        Event.preventDefault();
        const Rect = ContainerRef.current?.getBoundingClientRect();
        let TargetName = DropHoverPiece || Piece?.Name || VisibleNodes[0]?.Piece.Name;
        if (Rect && (Event.clientX || Event.clientY))
        {
          const LocalX = Event.clientX - Rect.left;
          const LocalY = Event.clientY - Rect.top;
          const FrontToBack = [...ProjectedNodes].reverse();
          const Hit = FrontToBack.find((N) => Math.hypot(LocalX - N.ScreenX, LocalY - N.ScreenY) <= N.ScreenRadius * 1.15);
          if (Hit) TargetName = Hit.Piece.Name;
        }
        AssignDropHoverPiece(null);
        if (TargetName)
        {
          try
          {
            const Parsed = JSON.parse(RawMat);
            AssignMaterialToObject(TargetName, Parsed, Event.shiftKey ? "add-stack" : "assign");
          }
          catch {}
        }
      }}
    >
      <canvas ref={CanvasRef} className="vp3-canvas" aria-label="Shared 3D PBR and MatCap viewport" />

      {DropHoverPiece && (
        <div
          className="vp3-drop-banner"
          style={{
            position: "absolute",
            top: "44px",
            left: "50%",
            transform: "translateX(-50%)",
            padding: "5px 12px",
            borderRadius: "6px",
            background: "rgba(15, 23, 42, 0.92)",
            border: "1px solid #3b82f6",
            color: "#f8fafc",
            fontSize: "11px",
            zIndex: 12,
            pointerEvents: "none",
          }}
        >
          {`Drop material onto ${DropHoverPiece} (Shift = +Add Full PBR LayerStack)`}
        </div>
      )}

      {/* Deterministic 3D-projected SVG fallback when WebGL is unavailable */}
      {!WebGlReady && (
        <svg
          className="vp3-fallback-svg"
          viewBox={`0 0 ${ViewSize.Width} ${ViewSize.Height}`}
          aria-label="3D scene projection"
        >
          {ShowGrid && (
            <g stroke="rgba(148, 163, 184, 0.14)" strokeWidth="1">
              {[-6, -3, 0, 3, 6].map((G) =>
              {
                const A = ProjectPoint3D([G, 0, -6], CameraState.View, CameraState.Proj, ViewSize.Width, ViewSize.Height);
                const B = ProjectPoint3D([G, 0, 6], CameraState.View, CameraState.Proj, ViewSize.Width, ViewSize.Height);
                const C = ProjectPoint3D([-6, 0, G], CameraState.View, CameraState.Proj, ViewSize.Width, ViewSize.Height);
                const D = ProjectPoint3D([6, 0, G], CameraState.View, CameraState.Proj, ViewSize.Width, ViewSize.Height);
                return (
                  <React.Fragment key={G}>
                    {A && B && <line x1={A.Sx} y1={A.Sy} x2={B.Sx} y2={B.Sy} />}
                    {C && D && <line x1={C.Sx} y1={C.Sy} x2={D.Sx} y2={D.Sy} />}
                  </React.Fragment>
                );
              })}
            </g>
          )}
          {ProjectedNodes.map((Node) =>
          {
            const SelectedNode = Piece && Node.Piece.Name === Piece.Name;
            const ObjMat = ObjectMaterialsMap?.[Node.Piece.Name] || null;
            const Rgb = (SelectedNode && Workspace.Key === "Paint" && ActiveSurfaceSummary?.Colour)
              ? ActiveSurfaceSummary.Colour
              : ObjMat?.color
                ? ObjMat.color
                : (SelectedNode && ActiveSurfaceSummary?.Colour
                  ? ActiveSurfaceSummary.Colour
                  : `rgb(${Math.round(Node.BaseTint[0] * 255)}, ${Math.round(Node.BaseTint[1] * 255)}, ${Math.round(Node.BaseTint[2] * 255)})`);
            const Fill = ShadingMode === "matcap"
              ? (MatCapKey === "redwax" ? "#b91c1c" : MatCapKey === "chrome" ? "#93c5fd" : "#64748b")
              : ShadingMode === "clay"
                ? "#9ca3af"
                : Rgb;
            return (
              <g
                key={Node.Piece.Name}
                className="vp3-fb-node"
                data-piece-name={Node.Piece.Name}
                data-assigned-material={ObjMat?.id || ""}
                data-surface-code={ObjMat?.surfaceCode ?? ""}
                onClick={(Ev) => { Ev.stopPropagation(); SelectPiece?.(Node.Piece.Name); }}
                style={{ cursor: "pointer" }}
              >
                <ellipse
                  cx={Node.ScreenX}
                  cy={Node.ScreenY + Node.ScreenRadius * 0.42}
                  rx={Node.ScreenRadius * 0.85}
                  ry={Node.ScreenRadius * 0.28}
                  fill="rgba(0,0,0,0.38)"
                />
                <circle
                  cx={Node.ScreenX}
                  cy={Node.ScreenY}
                  r={Node.ScreenRadius * 0.62}
                  fill={Fill}
                  stroke={SelectedNode ? "#3b82f6" : "rgba(255,255,255,0.22)"}
                  strokeWidth={SelectedNode ? 2.5 : 1}
                />
                <text
                  x={Node.ScreenX}
                  y={Node.ScreenY + Node.ScreenRadius * 0.85}
                  textAnchor="middle"
                  fill="#e4e4e7"
                  fontSize="10"
                >
                  {Node.Piece.Name}
                </text>
              </g>
            );
          })}
        </svg>
      )}

      {/* Top HUD: Shading Mode (PBR | MatCap | Clay | UV), MatCap Spheres / Lighting Rig, Wireframe / Grid / Turntable / Focus */}
      <div className="vp3-hud-top">
        <div className="vp3-hud-cluster">
          <div className="vp3-seg" role="tablist" aria-label="Viewport shading mode">
            {[
              { Key: "pbr", Label: "PBR", Symbol: Sparkles },
              { Key: "matcap", Label: "MatCap", Symbol: Orbit },
              { Key: "clay", Label: "Clay", Symbol: Box },
              { Key: "uv", Label: "UV", Symbol: Grid2x2 },
            ].map((Entry) =>
            {
              const Icon = Entry.Symbol;
              return (
                <button
                  key={Entry.Key}
                  type="button"
                  role="tab"
                  aria-selected={ShadingMode === Entry.Key}
                  className={ShadingMode === Entry.Key ? "on" : ""}
                  onClick={() => AssignShadingMode(Entry.Key)}
                >
                  <Icon size={11} />
                  <span>{Entry.Label}</span>
                </button>
              );
            })}
          </div>

          {ShadingMode === "matcap" && (
            <div className="vp3-matcaps" role="radiogroup" aria-label="MatCap sphere">
              {MatCapDefinitions.map((Mc) => (
                <button
                  key={Mc.Key}
                  type="button"
                  role="radio"
                  aria-checked={MatCapKey === Mc.Key}
                  aria-label={Mc.Label}
                  title={Mc.Label}
                  className={"vp3-mc-dot" + (MatCapKey === Mc.Key ? " on" : "")}
                  style={{ background: Mc.Css }}
                  onClick={() => AssignMatCapKey(Mc.Key)}
                />
              ))}
            </div>
          )}

          {ShadingMode === "pbr" && (
            <div className="vp3-seg" role="group" aria-label="PBR lighting rig">
              {LightingRigList.map((Rig) => (
                <button
                  key={Rig.Key}
                  type="button"
                  className={LightRig === Rig.Key ? "on" : ""}
                  onClick={() => AssignLightRig(Rig.Key)}
                >
                  <Sun size={10} />
                  <span>{Rig.Label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="vp3-hud-cluster">
          <div className="vp3-toggles" role="group" aria-label="Viewport overlays">
            <button type="button" className={ShowWire ? "on" : ""} aria-pressed={ShowWire} onClick={() => AssignShowWire((V) => !V)}>
              Wire
            </button>
            <button type="button" className={ShowGrid ? "on" : ""} aria-pressed={ShowGrid} onClick={() => AssignShowGrid((V) => !V)}>
              Grid
            </button>
            <button type="button" className={Turntable ? "on" : ""} aria-pressed={Turntable} title="Turntable orbit" onClick={() => AssignTurntable((V) => !V)}>
              <RotateCw size={10} />
              <span>Turn</span>
            </button>
            <button type="button" onClick={FocusSelection} title="Frame active selection">
              <Focus size={10} />
              <span>Frame</span>
            </button>
          </div>
        </div>
      </div>

      {/* Subtle Active Tool / Debug Toast */}
      {(Echo || Debug) && (
        <div className="vp3-tool-toast">
          <EchoSymbol size={12} />
          <strong>{Echo ? Echo.Label : Workspace.Label}</strong>
          <span>{Debug ? `· Debug: ${Debug}` : `· ${Workspace.Label}`}</span>
        </div>
      )}

      {/* Floating 2D Tile / Decal PiP for Pattern & Stamp (while keeping the shared 3D viewport active!) */}
      {(ShowPatternPip || ShowStampPip) && (
        <div className="vp3-pip pv-sheet">
          <div className="vp3-pip-head">
            <span>{ShowPatternPip ? "2D Tile Sheet" : "2D Decal Sheet"}</span>
            <button type="button" onClick={() => AssignShowPip((V) => !V)}>
              {ShowPip ? "Minimize" : "Expand"}
            </button>
          </div>
          {ShowPip && (
            ShowPatternPip ? (
              <PatternMotifSvg Layers={StackLayers} Repeat={Debug === "Design" ? 1 : 3} Size={124} Rounded />
            ) : (
              <StampGraphicSvg Layers={StackLayers} Backdrop="#1a2744" Size={124} Rounded />
            )
          )}
        </div>
      )}

      {/* Bottom HUD: Active Workspace Layer Visibility Status + Visible Object Chips + Right-Click Hint */}
      <div className="vp3-hud-bottom">
        <div className={"vp3-layer-tag" + (Isolated ? " isolated" : "")}>
          {Isolated ? <Focus size={11} /> : <LayersIcon size={11} />}
          <span>
            {Workspace.Key === "Scene"
              ? `Scene · All enabled`
              : WorkspaceLayerBundle?.Mode === "multi"
                ? `${WorkspaceLayerBundle.Shown.length} ${WorkspaceMeta(Workspace.Key).Short} layers`
                : (PrimaryLayer?.Name || Workspace.Label)}
          </span>
          <small>
            {VisibleNodes.length} / {SceneNodes.length} visible
            {Isolated ? " · Isolated" : ""}
          </small>
        </div>

        <div className="vp3-piece-chips" role="group" aria-label="Visible viewport objects">
          {VisibleNodes.map(({ Piece: P }) =>
          {
            const AssignedObjMat = ObjectMaterialsMap?.[P.Name] || null;
            return (
              <button
                key={P.Name}
                type="button"
                className={"vp3-piece-chip" + (Piece?.Name === P.Name ? " active" : "")}
                data-assigned-material={AssignedObjMat?.id || ""}
                onClick={() => SelectPiece?.(P.Name)}
              >
                {AssignedObjMat?.color && (
                  <i
                    style={{
                      display: "inline-block",
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: AssignedObjMat.color,
                      marginRight: 5,
                      border: "1px solid rgba(255,255,255,0.35)",
                    }}
                  />
                )}
                <span>{P.Name}</span>
              </button>
            );
          })}
        </div>

        {Piece && ObjectMaterialsMap?.[Piece.Name] && OpenContentBrowser ? (
          <button
            type="button"
            className="vp3-active-mat-chip"
            title="Click to browse or assign materials to this object"
            onClick={() => OpenContentBrowser("Materials")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "3px 8px",
              borderRadius: 6,
              background: "rgba(15, 23, 42, 0.85)",
              border: "1px solid rgba(148, 163, 184, 0.25)",
              color: "#e2e8f0",
              fontSize: 11,
              cursor: "pointer",
            }}
          >
            <CompiledMaterialThumb Params={ObjectMaterialsMap[Piece.Name]} Size={18} />
            <span>{ObjectMaterialsMap[Piece.Name].name}</span>
          </button>
        ) : (
          <div className="vp3-right-note">
            <MousePointerClick size={11} />
            <span>Drag orbit · Drop material · Right-click</span>
          </div>
        )}
      </div>
    </div>
  );
}
