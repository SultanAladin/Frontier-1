/*============================================================================================================================================
                                                    COCKPITSURFACEREGISTER.CPP
============================================================================================================================================*/
// 🧩 Implementation of post-world 3D cockpit surface projection register & exact 3D ray-quad touch hit solver

#include "Engine/GeometricRaster/Instrumentation/CockpitSurfaceRegister.h"

#include <algorithm>
#include <cmath>

namespace Frontier::GeometricRaster::Instrumentation
{

namespace
{

[[nodiscard]] SpatialVector3D NormalizeVec(const SpatialVector3D& V) noexcept
{
    const float Len = std::sqrt(V.X * V.X + V.Y * V.Y + V.Z * V.Z);
    if (Len < 1.0e-6f)
    {
        return { 0.0f, 0.0f, 1.0f };
    }
    const float Inv = 1.0f / Len;
    return { V.X * Inv, V.Y * Inv, V.Z * Inv };
}

[[nodiscard]] SpatialVector3D CrossVec(const SpatialVector3D& A, const SpatialVector3D& B) noexcept
{
    return {
        A.Y * B.Z - A.Z * B.Y,
        A.Z * B.X - A.X * B.Z,
        A.X * B.Y - A.Y * B.X,
    };
}

[[nodiscard]] float DotVec(const SpatialVector3D& A, const SpatialVector3D& B) noexcept
{
    return A.X * B.X + A.Y * B.Y + A.Z * B.Z;
}

[[nodiscard]] SpatialVector3D RotateYawZUp(const SpatialVector3D& Local, float CosY, float SinY) noexcept
{
    return {
        Local.X * CosY - Local.Y * SinY,
        Local.X * SinY + Local.Y * CosY,
        Local.Z,
    };
}

} // namespace

void CockpitSurfaceRegister::ConfigureControlVehicleDefaults() noexcept
{
    // Surface 0: Collimated Windshield Optical HUD (parallel to ControlVehicle windshield rake)
    {
        LocalCockpitSurfaceMount& Hud = Mounts_[0u];
        const SpatialVector3D Center  { 0.97f, 0.34f, 1.355f };
        Hud.RightAxisLocal            = { 0.0f, -1.0f, 0.0f };
        Hud.UpAxisLocal               = NormalizeVec({ -0.55470f, 0.0f, 0.83205f });
        Hud.PhysicalWidthMeters       = 0.38f;
        Hud.PhysicalHeightMeters      = 0.16f;
        Hud.LuminanceGain             = 1.45f;
        Hud.CollimatedDistanceMeters  = 2.25f;
        Hud.CollimatedSpanScale       = 1.85f;
        Hud.CollimatedOpticalCombiner = true;
        Hud.SurfaceEnabled            = true;
        Hud.OriginLocal = {
            Center.X - Hud.RightAxisLocal.X * (0.5f * Hud.PhysicalWidthMeters) - Hud.UpAxisLocal.X * (0.5f * Hud.PhysicalHeightMeters),
            Center.Y - Hud.RightAxisLocal.Y * (0.5f * Hud.PhysicalWidthMeters) - Hud.UpAxisLocal.Y * (0.5f * Hud.PhysicalHeightMeters),
            Center.Z - Hud.RightAxisLocal.Z * (0.5f * Hud.PhysicalWidthMeters) - Hud.UpAxisLocal.Z * (0.5f * Hud.PhysicalHeightMeters),
        };
    }

    // Surface 1: Recessed Dashboard Digital Instrument Cluster behind flat-bottom GT steering wheel
    {
        LocalCockpitSurfaceMount& Cluster = Mounts_[1u];
        const SpatialVector3D Center      { 0.72f, 0.34f, 1.155f };
        Cluster.RightAxisLocal            = { 0.0f, -1.0f, 0.0f };
        Cluster.UpAxisLocal               = NormalizeVec({ 0.20791f, 0.0f, 0.97815f });
        Cluster.PhysicalWidthMeters       = 0.36f;
        Cluster.PhysicalHeightMeters      = 0.135f;
        Cluster.LuminanceGain             = 1.22f;
        Cluster.CollimatedOpticalCombiner = false;
        Cluster.SurfaceEnabled            = true;
        Cluster.OriginLocal = {
            Center.X - Cluster.RightAxisLocal.X * (0.5f * Cluster.PhysicalWidthMeters) - Cluster.UpAxisLocal.X * (0.5f * Cluster.PhysicalHeightMeters),
            Center.Y - Cluster.RightAxisLocal.Y * (0.5f * Cluster.PhysicalWidthMeters) - Cluster.UpAxisLocal.Y * (0.5f * Cluster.PhysicalHeightMeters),
            Center.Z - Cluster.RightAxisLocal.Z * (0.5f * Cluster.PhysicalWidthMeters) - Cluster.UpAxisLocal.Z * (0.5f * Cluster.PhysicalHeightMeters),
        };
    }

    // Surface 2: Floating Center-Console Automotive HMI Tablet (angled 20 deg toward driver)
    {
        LocalCockpitSurfaceMount& Hmi = Mounts_[2u];
        const SpatialVector3D Center  { 0.65f, -0.07f, 1.115f };
        Hmi.RightAxisLocal            = NormalizeVec({ -0.34202f, -0.93969f, 0.0f });
        Hmi.UpAxisLocal               = NormalizeVec({ 0.13156f, -0.04788f, 0.99015f });
        Hmi.PhysicalWidthMeters       = 0.37f;
        Hmi.PhysicalHeightMeters      = 0.21f;
        Hmi.LuminanceGain             = 1.25f;
        Hmi.CollimatedOpticalCombiner = false;
        Hmi.SurfaceEnabled            = true;
        Hmi.OriginLocal = {
            Center.X - Hmi.RightAxisLocal.X * (0.5f * Hmi.PhysicalWidthMeters) - Hmi.UpAxisLocal.X * (0.5f * Hmi.PhysicalHeightMeters),
            Center.Y - Hmi.RightAxisLocal.Y * (0.5f * Hmi.PhysicalWidthMeters) - Hmi.UpAxisLocal.Y * (0.5f * Hmi.PhysicalHeightMeters),
            Center.Z - Hmi.RightAxisLocal.Z * (0.5f * Hmi.PhysicalWidthMeters) - Hmi.UpAxisLocal.Z * (0.5f * Hmi.PhysicalHeightMeters),
        };
    }
}

void CockpitSurfaceRegister::AssignSurfaceEnabled(CockpitSurfaceOrdinal Ordinal, bool Enabled) noexcept
{
    const uint32_t Idx = static_cast<uint32_t>(Ordinal);
    if (Idx < Mounts_.size())
    {
        Mounts_[Idx].SurfaceEnabled = Enabled;
    }
}

void CockpitSurfaceRegister::AssignHmiTouchFeedback(
    float NormalizedU,
    float NormalizedV,
    bool  HoverActive,
    float PressPulse01) noexcept
{
    TouchU_      = std::clamp(NormalizedU, 0.0f, 1.0f);
    TouchV_      = std::clamp(NormalizedV, 0.0f, 1.0f);
    HoverActive_ = HoverActive;
    PressPulse_  = std::clamp(PressPulse01, 0.0f, 1.0f);
}

std::array<GpuCockpitSurfaceDescriptorStd140, 3u> CockpitSurfaceRegister::ConstructWorldSurfaceDescriptors(
    const SpatialVector3D& VehiclePositionWorld,
    float                  VehicleYawRadians,
    const SpatialVector3D& DriverEyeWorld) const noexcept
{
    const float CosY = std::cos(VehicleYawRadians);
    const float SinY = std::sin(VehicleYawRadians);
    const SpatialVector3D ForwardWorld { CosY, SinY, 0.0f };

    std::array<GpuCockpitSurfaceDescriptorStd140, 3u> Out {};
    for (uint32_t Idx = 0u; Idx < 3u; ++Idx)
    {
        const LocalCockpitSurfaceMount& Src = Mounts_[Idx];
        GpuCockpitSurfaceDescriptorStd140& Dst = Out[Idx];

        const SpatialVector3D RelOrigin = RotateYawZUp(Src.OriginLocal, CosY, SinY);
        const SpatialVector3D RightW    = RotateYawZUp(Src.RightAxisLocal, CosY, SinY);
        const SpatialVector3D UpW       = RotateYawZUp(Src.UpAxisLocal, CosY, SinY);

        Dst.OriginLuminanceGain[0] = VehiclePositionWorld.X + RelOrigin.X;
        Dst.OriginLuminanceGain[1] = VehiclePositionWorld.Y + RelOrigin.Y;
        Dst.OriginLuminanceGain[2] = VehiclePositionWorld.Z + RelOrigin.Z;
        Dst.OriginLuminanceGain[3] = Src.LuminanceGain;

        Dst.RightAxisWidthMeters[0] = RightW.X;
        Dst.RightAxisWidthMeters[1] = RightW.Y;
        Dst.RightAxisWidthMeters[2] = RightW.Z;
        Dst.RightAxisWidthMeters[3] = Src.PhysicalWidthMeters;

        Dst.UpAxisHeightMeters[0] = UpW.X;
        Dst.UpAxisHeightMeters[1] = UpW.Y;
        Dst.UpAxisHeightMeters[2] = UpW.Z;
        Dst.UpAxisHeightMeters[3] = Src.PhysicalHeightMeters;

        // Collimated virtual image sits CollimatedDistanceMeters ahead of nominal sightline along vehicle forward axis
        const SpatialVector3D ApertureCenter {
            Dst.OriginLuminanceGain[0] + RightW.X * (0.5f * Src.PhysicalWidthMeters) + UpW.X * (0.5f * Src.PhysicalHeightMeters),
            Dst.OriginLuminanceGain[1] + RightW.Y * (0.5f * Src.PhysicalWidthMeters) + UpW.Y * (0.5f * Src.PhysicalHeightMeters),
            Dst.OriginLuminanceGain[2] + RightW.Z * (0.5f * Src.PhysicalWidthMeters) + UpW.Z * (0.5f * Src.PhysicalHeightMeters),
        };
        const SpatialVector3D EyeToAperture = NormalizeVec({
            ApertureCenter.X - DriverEyeWorld.X,
            ApertureCenter.Y - DriverEyeWorld.Y,
            ApertureCenter.Z - DriverEyeWorld.Z,
        });
        const float SightDot = DotVec(EyeToAperture, ForwardWorld);
        const SpatialVector3D CollimatedRay = (SightDot > 0.25f) ? EyeToAperture : ForwardWorld;

        Dst.VirtualPlaneOriginDist[0] = ApertureCenter.X + CollimatedRay.X * Src.CollimatedDistanceMeters;
        Dst.VirtualPlaneOriginDist[1] = ApertureCenter.Y + CollimatedRay.Y * Src.CollimatedDistanceMeters;
        Dst.VirtualPlaneOriginDist[2] = ApertureCenter.Z + CollimatedRay.Z * Src.CollimatedDistanceMeters;
        Dst.VirtualPlaneOriginDist[3] = Src.CollimatedSpanScale;

        if (Idx == static_cast<uint32_t>(CockpitSurfaceOrdinal::CenterConsoleHmi))
        {
            Dst.TouchCursorPacked[0] = TouchU_;
            Dst.TouchCursorPacked[1] = TouchV_;
            Dst.TouchCursorPacked[2] = HoverActive_ ? 1.0f : 0.0f;
            Dst.TouchCursorPacked[3] = PressPulse_;
        }

        Dst.SurfaceModePacked[0] = Idx;
        Dst.SurfaceModePacked[1] = Src.CollimatedOpticalCombiner ? 1u : 0u;
        Dst.SurfaceModePacked[2] = Src.SurfaceEnabled ? 1u : 0u;
        Dst.SurfaceModePacked[3] = 0u;
    }
    return Out;
}

CockpitRayTouchResult CockpitSurfaceRegister::EvaluateTouchRayIntersection(
    const SpatialVector3D& RayOriginWorld,
    const SpatialVector3D& RayDirectionWorld,
    const SpatialVector3D& VehiclePositionWorld,
    float                  VehicleYawRadians) const noexcept
{
    CockpitRayTouchResult Result {};
    const uint32_t HmiIdx = static_cast<uint32_t>(CockpitSurfaceOrdinal::CenterConsoleHmi);
    const LocalCockpitSurfaceMount& Hmi = Mounts_[HmiIdx];
    if (!Hmi.SurfaceEnabled)
    {
        return Result;
    }

    const float CosY = std::cos(VehicleYawRadians);
    const float SinY = std::sin(VehicleYawRadians);
    const SpatialVector3D RelOrigin = RotateYawZUp(Hmi.OriginLocal, CosY, SinY);
    const SpatialVector3D OriginW {
        VehiclePositionWorld.X + RelOrigin.X,
        VehiclePositionWorld.Y + RelOrigin.Y,
        VehiclePositionWorld.Z + RelOrigin.Z,
    };
    const SpatialVector3D RightW  = RotateYawZUp(Hmi.RightAxisLocal, CosY, SinY);
    const SpatialVector3D UpW     = RotateYawZUp(Hmi.UpAxisLocal, CosY, SinY);
    const SpatialVector3D NormalW = NormalizeVec(CrossVec(RightW, UpW));
    const SpatialVector3D UnitRay = NormalizeVec(RayDirectionWorld);

    const float Denom = DotVec(UnitRay, NormalW);
    if (std::fabs(Denom) < 1.0e-5f)
    {
        return Result;
    }

    const SpatialVector3D Delta {
        OriginW.X - RayOriginWorld.X,
        OriginW.Y - RayOriginWorld.Y,
        OriginW.Z - RayOriginWorld.Z,
    };
    const float HitT = DotVec(Delta, NormalW) / Denom;
    if (HitT <= 0.02f)
    {
        return Result;
    }

    const SpatialVector3D HitRel {
        RayOriginWorld.X + UnitRay.X * HitT - OriginW.X,
        RayOriginWorld.Y + UnitRay.Y * HitT - OriginW.Y,
        RayOriginWorld.Z + UnitRay.Z * HitT - OriginW.Z,
    };
    const float U = DotVec(HitRel, RightW) / std::max(1.0e-3f, Hmi.PhysicalWidthMeters);
    const float VFromBottom = DotVec(HitRel, UpW) / std::max(1.0e-3f, Hmi.PhysicalHeightMeters);
    if (U < 0.0f || U > 1.0f || VFromBottom < 0.0f || VFromBottom > 1.0f)
    {
        return Result;
    }

    Result.SurfaceHit   = true;
    Result.HitSurface   = CockpitSurfaceOrdinal::CenterConsoleHmi;
    Result.NormalizedU  = U;
    Result.NormalizedV  = 1.0f - VFromBottom;
    Result.HitDistanceM = HitT;
    return Result;
}

} // namespace Frontier::GeometricRaster::Instrumentation
