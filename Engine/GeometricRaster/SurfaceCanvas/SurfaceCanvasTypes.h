/*========================================================================================================================================
                                                         SURFACECANVASTYPES.H
========================================================================================================================================*/
// 🧩 Generic GPU-aligned planar surface descriptors, vector/typography instance primitives, spring dynamics, and 3D ray hit regions

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Mathematics/AxisCoordinates.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <span>

namespace Frontier::GeometricRaster::SurfaceCanvas
{

//------------------------------------------------------------------------------------------------------------------------
//                                                       CONSTANTS
//------------------------------------------------------------------------------------------------------------------------

inline constexpr uint32_t kMaxPlanarSurfaces = 8u;    // [count] - Simultaneous 3D world planes or 2D viewport overlays per pass
inline constexpr uint32_t kMaxSurfaceQuads   = 4096u; // [count] - Instanced GPU vector/typography primitive capacity per dispatch

//------------------------------------------------------------------------------------------------------------------------
//                                                      ENUMERATIONS
//------------------------------------------------------------------------------------------------------------------------

enum class SurfaceShapeOrdinal : uint8_t
{
    RoundedPanel       = 0u,
    RadialArcRing      = 1u,
    RadialTickRing     = 2u,
    TaperedCapsule     = 3u,
    SegmentedRibbon    = 4u,
    VectorSymbol       = 5u,
    SignedDistanceText = 6u
};

enum class VectorSymbolOrdinal : uint8_t
{
    DirectionalChevron     = 0u,
    CautionSign            = 1u,
    DirectionalHullOutline = 2u,
    PolarReticle           = 3u
};

enum class SurfaceBlendMode : uint8_t
{
    PremultipliedAlpha  = 0u,
    CollimatedOptical   = 1u,
    AdditiveLuminance   = 2u
};

enum class TypefaceSlotOrdinal : uint8_t
{
    DisplayBold = 0u, // SpaceGrotesk-Bold: primary numerals, gauges, and headings
    UiSemiBold  = 1u, // Archivo-SemiBold: interactive controls, tabs, and prompts
    TabularMono = 2u, // JetBrainsMono-Bold: fixed-width engineering and diagnostic readouts
    Count       = 3u
};

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct RgbaColor
{
    float R = 1.0f; // [0-1] - Display-referred red channel
    float G = 1.0f; // [0-1] - Display-referred green channel
    float B = 1.0f; // [0-1] - Display-referred blue channel
    float A = 1.0f; // [0-1] - Opacity channel

    [[nodiscard]] constexpr uint32_t PackRgba8() const noexcept
    {
        const auto Quantize = [](float Channel) constexpr noexcept -> uint32_t
        {
            const float Clamped = Channel < 0.0f ? 0.0f : (Channel > 1.0f ? 1.0f : Channel);
            return static_cast<uint32_t>(Clamped * 255.0f + 0.5f) & 0xFFu;
        };
        return Quantize(R) | (Quantize(G) << 8u) | (Quantize(B) << 16u) | (Quantize(A) << 24u);
    }

    [[nodiscard]] constexpr RgbaColor ScaleOpacity(float Factor) const noexcept
    {
        return { R, G, B, A * Factor };
    }
};

struct SurfaceCameraBasis
{
    Mathematics::Axis3D Origin        { 0.0f, -4.0f, 1.4f };
    Mathematics::Axis3D Right         { 1.0f,  0.0f, 0.0f };
    Mathematics::Axis3D Up            { 0.0f,  0.0f, 1.0f };
    Mathematics::Axis3D Forward       { 0.0f,  1.0f, 0.0f };
    float               VerticalFovDeg = 55.0f; // [deg] - Vertical field of view
    float               AspectRatio    = 1.7777778f;
    float               NearClipMeters = 0.04f; // [m]   - Reversed-Z near plane
    float               FarClipMeters  = 4000.0f;
};

struct PlanarSurfacePlane
{
    bool                SurfaceActive      = false;                   // [-]   - Enables rasterization of primitives targeting this slot
    bool                ScreenSpaceOverlay = false;                   // [-]   - True for 2D normalized viewport overlay; false for 3D world plane
    bool                CollimatedOptical  = false;                   // [-]   - True for dual-sided optical glass combiner projection
    Mathematics::Axis3D OriginWorld        { 0.0f, 0.0f, 0.0f };      // [m]   - Bottom-left world corner of oriented planar rectangle
    Mathematics::Axis3D RightAxisWorld     { 1.0f, 0.0f, 0.0f };      // [-]   - Unit horizontal axis (u = 0 -> 1)
    Mathematics::Axis3D UpAxisWorld        { 0.0f, 0.0f, 1.0f };      // [-]   - Unit vertical axis (v = 0 -> 1)
    float               WidthMeters        = 0.36f;                   // [m]   - Physical width along RightAxisWorld (or virtual width for 2D overlay)
    float               HeightMeters       = 0.16f;                   // [m]   - Physical height along UpAxisWorld (or virtual height for 2D overlay)
    float               LuminanceGain      = 1.0f;                    // [-]   - Radiance / brightness multiplier
    float               DepthBiasMeters    = 0.006f;                  // [m]   - Forward depth tolerance against hardware depth buffer
};

struct alignas(16) GpuSurfaceQuad64
{
    float    BoundsUv[4]         {}; // [0-1] - (MinU, MinV, MaxU, MaxV) on target surface plane
    uint32_t PackedColorsMeta[4] {}; // [bit] - [0]=PrimaryRgba8, [1]=SecondaryRgba8, [2]=Shape|Surface|Blend|Sub, [3]=PadMmX100
    float    ShapeParams0[4]     {}; // [-]   - Analytical SDF / sheet UV parameters 0
    float    ShapeParams1[4]     {}; // [-]   - Analytical SDF / sheet UV parameters 1
};
static_assert(sizeof(GpuSurfaceQuad64) == 64u, "GpuSurfaceQuad64 must equal 64 bytes.");

struct SpringScalarIntegrator
{
    float Position = 0.0f;  // [-]     - Current integrated scalar reading
    float Velocity = 0.0f;  // [1/s]   - Current scalar rate of change
    float Omega    = 24.0f; // [rad/s] - Natural angular frequency
    float Zeta     = 0.82f; // [-]     - Damping ratio (<1 slight overshoot, 1 critical)
    bool  Seeded   = false; // [-]     - True once initial reading has been latched

    void Reset(float InitialReading) noexcept
    {
        Position = InitialReading;
        Velocity = 0.0f;
        Seeded   = true;
    }

    float Advance(float TargetReading, float DeltaSeconds) noexcept
    {
        if (!Seeded || DeltaSeconds <= 0.0f || DeltaSeconds > 0.5f)
        {
            Reset(TargetReading);
            return Position;
        }
        const uint32_t SubSteps = (DeltaSeconds > 0.016f) ? 3u : 2u;
        const float    StepDt   = DeltaSeconds / static_cast<float>(SubSteps);
        for (uint32_t Step = 0u; Step < SubSteps; ++Step)
        {
            const float Accel = Omega * Omega * (TargetReading - Position) - 2.0f * Zeta * Omega * Velocity;
            Velocity += Accel * StepDt;
            Position += Velocity * StepDt;
        }
        return Position;
    }
};

struct SurfaceHitRegion
{
    uint32_t RegionToken = 0u;   // [-]  - Application-defined non-zero identifier for an interactive control
    float    MinXMm      = 0.0f; // [mm] - Left edge in physical surface millimeters
    float    MinYMm      = 0.0f; // [mm] - Bottom edge in physical surface millimeters
    float    MaxXMm      = 0.0f; // [mm] - Right edge in physical surface millimeters
    float    MaxYMm      = 0.0f; // [mm] - Top edge in physical surface millimeters
};

struct PlanarRayIntersection
{
    bool     SurfaceHit         = false; // [-]   - True when ray intersects the active front face of the plane
    float    RayDistanceMeters  = 0.0f;  // [m]   - Ray parameter along unit RayDirectionWorld
    float    SurfaceU           = 0.0f;  // [0-1] - Normalized horizontal coordinate
    float    SurfaceV           = 0.0f;  // [0-1] - Normalized vertical coordinate
    float    LocalXMm           = 0.0f;  // [mm]  - Physical horizontal coordinate on plane
    float    LocalYMm           = 0.0f;  // [mm]  - Physical vertical coordinate on plane
    uint32_t HoveredRegionToken = 0u;    // [-]   - Topmost hit interactive region token (0 if none)
};

//------------------------------------------------------------------------------------------------------------------------
//                                              3D PLANAR SURFACE RAY INTERSECTION
//------------------------------------------------------------------------------------------------------------------------

[[nodiscard]] inline PlanarRayIntersection EvaluatePlanarSurfaceRayIntersection(
    const PlanarSurfacePlane&           Plane,
    const Mathematics::Axis3D&          RayOriginWorld,
    const Mathematics::Axis3D&          RayDirectionWorld,
    std::span<const SurfaceHitRegion>   InteractiveRegions = {}) noexcept
{
    PlanarRayIntersection Result {};
    if (!Plane.SurfaceActive || Plane.ScreenSpaceOverlay || Plane.WidthMeters <= 1.0e-4f || Plane.HeightMeters <= 1.0e-4f)
    {
        return Result;
    }

    const Mathematics::Axis3D Normal = Mathematics::NormalizeAxis(
        Mathematics::EvaluateCross(Plane.RightAxisWorld, Plane.UpAxisWorld));
    const float Denom = Mathematics::EvaluateDot(Normal, RayDirectionWorld);
    if (Denom >= -1.0e-5f)
    {
        return Result;
    }

    const Mathematics::Axis3D Delta = Plane.OriginWorld - RayOriginWorld;
    const float RayT = Mathematics::EvaluateDot(Delta, Normal) / Denom;
    if (RayT <= 0.01f || RayT > 50.0f)
    {
        return Result;
    }

    const Mathematics::Axis3D HitWorld = RayOriginWorld + RayDirectionWorld * RayT;
    const Mathematics::Axis3D Rel      = HitWorld - Plane.OriginWorld;
    const float U = Mathematics::EvaluateDot(Rel, Plane.RightAxisWorld) / Plane.WidthMeters;
    const float V = Mathematics::EvaluateDot(Rel, Plane.UpAxisWorld) / Plane.HeightMeters;
    if (U < 0.0f || U > 1.0f || V < 0.0f || V > 1.0f)
    {
        return Result;
    }

    Result.SurfaceHit        = true;
    Result.RayDistanceMeters = RayT;
    Result.SurfaceU          = U;
    Result.SurfaceV          = V;
    Result.LocalXMm          = U * Plane.WidthMeters * 1000.0f;
    Result.LocalYMm          = V * Plane.HeightMeters * 1000.0f;

    // Reverse scan so later-authored overlay controls take priority over background regions
    for (std::size_t Idx = InteractiveRegions.size(); Idx > 0u; --Idx)
    {
        const SurfaceHitRegion& Reg = InteractiveRegions[Idx - 1u];
        if (Reg.RegionToken != 0u &&
            Result.LocalXMm >= Reg.MinXMm && Result.LocalXMm <= Reg.MaxXMm &&
            Result.LocalYMm >= Reg.MinYMm && Result.LocalYMm <= Reg.MaxYMm)
        {
            Result.HoveredRegionToken = Reg.RegionToken;
            break;
        }
    }
    return Result;
}

[[nodiscard]] inline PlanarRayIntersection EvaluateViewportCursorRayIntersection(
    const PlanarSurfacePlane&         Plane,
    const SurfaceCameraBasis&         Camera,
    float                             NormalizedCursorX,
    float                             NormalizedCursorY,
    std::span<const SurfaceHitRegion> InteractiveRegions = {}) noexcept
{
    constexpr float kDegToRad = 3.14159265358979323846f / 180.0f;
    const float TanHalfY = std::tan(0.5f * std::clamp(Camera.VerticalFovDeg, 10.0f, 150.0f) * kDegToRad);
    const float TanHalfX = TanHalfY * std::max(0.1f, Camera.AspectRatio);
    const float NdcX     = NormalizedCursorX * 2.0f - 1.0f;
    const float NdcY     = 1.0f - NormalizedCursorY * 2.0f;

    const Mathematics::Axis3D RayDir = Mathematics::NormalizeAxis(
        Camera.Forward +
        Camera.Right * (NdcX * TanHalfX) +
        Camera.Up * (NdcY * TanHalfY));

    return EvaluatePlanarSurfaceRayIntersection(Plane, Camera.Origin, RayDir, InteractiveRegions);
}

} // namespace Frontier::GeometricRaster::SurfaceCanvas
