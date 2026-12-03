/*==========================================================================================================================================
                                                  CONTROLVEHICLETURNTABLERASTERIZATION.CPP
==========================================================================================================================================*/
// 🧩 2x2 SSAA ISO C++20 3D ControlVehicle turntable rasterizer feeding the tablet HMI AuxiliaryCameraRegion (Workbench turntable parity)

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/GeometricRaster/Instrumentation/ControlVehicleTurntableRasterization.h"

#include <algorithm>
#include <array>
#include <cstring>
#include <fstream>

namespace Frontier::GeometricRaster::Instrumentation
{

using namespace Frontier::Components::Instrumentation;
using Vec3f = TurntableVector3;

namespace
{

TurntableVector3 Add3(TurntableVector3 A, TurntableVector3 B) noexcept { return { A.X + B.X, A.Y + B.Y, A.Z + B.Z }; }
TurntableVector3 Sub3(TurntableVector3 A, TurntableVector3 B) noexcept { return { A.X - B.X, A.Y - B.Y, A.Z - B.Z }; }
TurntableVector3 Scale3(TurntableVector3 A, float S) noexcept { return { A.X * S, A.Y * S, A.Z * S }; }
float Dot3(TurntableVector3 A, TurntableVector3 B) noexcept { return A.X * B.X + A.Y * B.Y + A.Z * B.Z; }
TurntableVector3 Cross3(TurntableVector3 A, TurntableVector3 B) noexcept
{
    return {
        A.Y * B.Z - A.Z * B.Y,
        A.Z * B.X - A.X * B.Z,
        A.X * B.Y - A.Y * B.X
    };
}
TurntableVector3 Normalize3(TurntableVector3 V) noexcept
{
    const float L = std::sqrt(Dot3(V, V));
    return (L > 1.0e-7f) ? Scale3(V, 1.0f / L) : TurntableVector3 { 0.0f, 0.0f, 1.0f };
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  FACE BINARY DECODER
//------------------------------------------------------------------------------------------------------------------------

bool DecodeFaceBinarySurface(const std::filesystem::path& FilePath, Vec3f PositionOffset, float UniformScale, TurntableSurface& OutSurface)
{
    std::ifstream In(FilePath, std::ios::binary | std::ios::ate);
    if (!In) return false;
    const std::streamsize TotalBytes = In.tellg();
    if (TotalBytes < 48) return false;
    In.seekg(0, std::ios::beg);
    std::vector<uint8_t> Bytes(static_cast<std::size_t>(TotalBytes));
    if (!In.read(reinterpret_cast<char*>(Bytes.data()), TotalBytes)) return false;

    if (Bytes[0] != 'F' || Bytes[1] != 'C' || Bytes[2] != 'T' || Bytes[3] != '1') return false;

    auto ReadU32 = [&](std::size_t Off) -> uint32_t
    {
        uint32_t V = 0u;
        std::memcpy(&V, Bytes.data() + Off, sizeof(uint32_t));
        return V;
    };
    auto ReadF32 = [&](std::size_t Off) -> float
    {
        float V = 0.0f;
        std::memcpy(&V, Bytes.data() + Off, sizeof(float));
        return V;
    };

    const uint32_t VertexCount = ReadU32(4u);
    const uint32_t FaceCount   = ReadU32(8u);
    const uint32_t HeaderBits       = ReadU32(12u);

    std::size_t Cursor = 48u;
    const std::size_t PosBytes = static_cast<std::size_t>(VertexCount) * 12u;
    const std::size_t IdxBytes = static_cast<std::size_t>(FaceCount) * 12u;
    const std::size_t MaterialCodeBytes = static_cast<std::size_t>(FaceCount) * 4u;
    if (Cursor + PosBytes + IdxBytes + MaterialCodeBytes > Bytes.size()) return false;

    std::vector<Vec3f> Positions(VertexCount);
    for (uint32_t V = 0u; V < VertexCount; ++V)
    {
        Positions[V] = {
            ReadF32(Cursor + V * 12u + 0u) * UniformScale + PositionOffset.X,
            ReadF32(Cursor + V * 12u + 4u) * UniformScale + PositionOffset.Y,
            ReadF32(Cursor + V * 12u + 8u) * UniformScale + PositionOffset.Z
        };
    }
    Cursor += PosBytes;

    std::vector<std::array<uint32_t, 3>> Faces(FaceCount);
    for (uint32_t F = 0u; F < FaceCount; ++F)
    {
        Faces[F][0] = ReadU32(Cursor + F * 12u + 0u);
        Faces[F][1] = ReadU32(Cursor + F * 12u + 4u);
        Faces[F][2] = ReadU32(Cursor + F * 12u + 8u);
    }
    Cursor += IdxBytes;

    std::vector<uint32_t> MaterialCodes(FaceCount);
    for (uint32_t F = 0u; F < FaceCount; ++F)
    {
        MaterialCodes[F] = ReadU32(Cursor + F * 4u);
    }
    Cursor += MaterialCodeBytes;

    const bool CornerNormalsPresent = ((HeaderBits & 1u) != 0u) && (Cursor + static_cast<std::size_t>(FaceCount) * 36u <= Bytes.size());

    std::vector<Vec3f> FaceNormals(FaceCount);
    std::vector<std::vector<uint32_t>> VertexAdj(VertexCount);
    if (!CornerNormalsPresent)
    {
        for (uint32_t F = 0u; F < FaceCount; ++F)
        {
            const Vec3f A = Positions[Faces[F][0]];
            const Vec3f B = Positions[Faces[F][1]];
            const Vec3f C = Positions[Faces[F][2]];
            FaceNormals[F] = Normalize3(Cross3(Sub3(B, A), Sub3(C, A)));
            VertexAdj[Faces[F][0]].push_back(F);
            VertexAdj[Faces[F][1]].push_back(F);
            VertexAdj[Faces[F][2]].push_back(F);
        }
    }

    const float CosCrease = std::cos(38.0f * 3.14159265f / 180.0f);
    OutSurface.Triangles.resize(FaceCount);
    for (uint32_t F = 0u; F < FaceCount; ++F)
    {
        TurntableTriangle Tri {};
        Tri.MaterialCode = MaterialCodes[F];
        for (int C = 0; C < 3; ++C)
        {
            const uint32_t Vi = Faces[F][static_cast<std::size_t>(C)];
            Tri.P[C] = Positions[Vi];
            if (CornerNormalsPresent)
            {
                const std::size_t Noff = Cursor + (static_cast<std::size_t>(F) * 3u + static_cast<std::size_t>(C)) * 12u;
                Tri.N[C] = Normalize3({ ReadF32(Noff + 0u), ReadF32(Noff + 4u), ReadF32(Noff + 8u) });
            }
            else
            {
                const Vec3f RefN = FaceNormals[F];
                Vec3f Sum {};
                for (uint32_t Other : VertexAdj[Vi])
                {
                    if (MaterialCodes[Other] == Tri.MaterialCode && Dot3(RefN, FaceNormals[Other]) >= CosCrease)
                    {
                        Sum = Add3(Sum, FaceNormals[Other]);
                    }
                }
                Tri.N[C] = Normalize3((Dot3(Sum, Sum) > 1.0e-6f) ? Sum : RefN);
            }
        }
        OutSurface.Triangles[F] = Tri;
    }
    return true;
}

void AppendRoundedBoxTriangles(
    std::vector<TurntableTriangle>& Out,
    float Cx, float Cy, float Cz,
    float Hx, float Hy, float Hz,
    float TiltPitchRad,
    uint32_t MaterialCode)
{
    const float Cp = std::cos(TiltPitchRad);
    const float Sp = std::sin(TiltPitchRad);
    auto Xform = [&](float X, float Y, float Z) -> Vec3f
    {
        return { Cx + (X * Cp - Z * Sp), Cy + Y, Cz + (X * Sp + Z * Cp) };
    };
    auto Nform = [&](float Nx, float Ny, float Nz) -> Vec3f
    {
        return Normalize3({ Nx * Cp - Nz * Sp, Ny, Nx * Sp + Nz * Cp });
    };
    struct FaceDef { float N[3]; float C[4][3]; };
    const FaceDef BoxFaces[6] = {
        { {  0,  0,  1 }, { { -Hx, -Hy,  Hz }, {  Hx, -Hy,  Hz }, {  Hx,  Hy,  Hz }, { -Hx,  Hy,  Hz } } },
        { {  0,  0, -1 }, { { -Hx,  Hy, -Hz }, {  Hx,  Hy, -Hz }, {  Hx, -Hy, -Hz }, { -Hx, -Hy, -Hz } } },
        { {  1,  0,  0 }, { {  Hx, -Hy, -Hz }, {  Hx,  Hy, -Hz }, {  Hx,  Hy,  Hz }, {  Hx, -Hy,  Hz } } },
        { { -1,  0,  0 }, { { -Hx,  Hy, -Hz }, { -Hx, -Hy, -Hz }, { -Hx, -Hy,  Hz }, { -Hx,  Hy,  Hz } } },
        { {  0,  1,  0 }, { { -Hx,  Hy, -Hz }, { -Hx,  Hy,  Hz }, {  Hx,  Hy,  Hz }, {  Hx,  Hy, -Hz } } },
        { {  0, -1,  0 }, { { -Hx, -Hy,  Hz }, { -Hx, -Hy, -Hz }, {  Hx, -Hy, -Hz }, {  Hx, -Hy,  Hz } } },
    };
    for (const auto& F : BoxFaces)
    {
        const Vec3f N = Nform(F.N[0], F.N[1], F.N[2]);
        const Vec3f P0 = Xform(F.C[0][0], F.C[0][1], F.C[0][2]);
        const Vec3f P1 = Xform(F.C[1][0], F.C[1][1], F.C[1][2]);
        const Vec3f P2 = Xform(F.C[2][0], F.C[2][1], F.C[2][2]);
        const Vec3f P3 = Xform(F.C[3][0], F.C[3][1], F.C[3][2]);
        Out.push_back({ { P0, P1, P2 }, { N, N, N }, MaterialCode });
        Out.push_back({ { P0, P2, P3 }, { N, N, N }, MaterialCode });
    }
}


} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                   TURNTABLE SURFACES
//------------------------------------------------------------------------------------------------------------------------

bool ControlVehicleTurntableSurfaces::LoadFromRepositoryRoot(const std::filesystem::path& RepositoryRoot)
{
    constexpr float BodyZOffset   = 0.41715f;
    constexpr float RimToHubScale = 0.34460f / 0.344818f;
    if (!DecodeFaceBinarySurface(RepositoryRoot / "Content/Geometry/Vehicles/ControlVehicleBody.face", { 0.0f, 0.0f, BodyZOffset }, 1.0f, Body)) return false;
    if (!DecodeFaceBinarySurface(RepositoryRoot / "Content/Geometry/Vehicles/ControlVehicleRim.face",  { 0.0f, 0.0f, 0.0f }, RimToHubScale, Rim)) return false;
    if (!DecodeFaceBinarySurface(RepositoryRoot / "Content/Geometry/Vehicles/ControlVehicleTyre.face", { 0.0f, 0.0f, 0.0f }, 1.0f, Tyre)) return false;

    AppendRoundedBoxTriangles(SeatCushion.Triangles,  0.0f,  0.0f,   0.07f, 0.27f, 0.25f, 0.065f, -0.06f, 20u);
    AppendRoundedBoxTriangles(SeatCushion.Triangles,  0.02f,  0.235f, 0.12f, 0.24f, 0.045f, 0.055f, -0.06f, 21u);
    AppendRoundedBoxTriangles(SeatCushion.Triangles,  0.02f, -0.235f, 0.12f, 0.24f, 0.045f, 0.055f, -0.06f, 21u);

    AppendRoundedBoxTriangles(SeatBackrest.Triangles, 0.0f,  0.0f,   0.31f, 0.062f, 0.235f, 0.29f, 0.0f, 20u);
    AppendRoundedBoxTriangles(SeatBackrest.Triangles, 0.03f,  0.225f, 0.27f, 0.065f, 0.048f, 0.21f, 0.0f, 21u);
    AppendRoundedBoxTriangles(SeatBackrest.Triangles, 0.03f, -0.225f, 0.27f, 0.065f, 0.048f, 0.21f, 0.0f, 21u);
    AppendRoundedBoxTriangles(SeatBackrest.Triangles, 0.01f,  0.0f,   0.69f, 0.050f, 0.125f, 0.095f, 0.08f, 21u);

    AppendRoundedBoxTriangles(CabinTub.Triangles, -0.15f, 0.0f, 0.45f, 1.32f, 0.90f, 0.035f, 0.0f, 22u);
    AppendRoundedBoxTriangles(CabinTub.Triangles, -0.05f, 0.0f, 0.59f, 0.84f, 0.12f, 0.115f, 0.0f, 22u);
    AppendRoundedBoxTriangles(CabinTub.Triangles,  0.76f, 0.0f, 0.92f, 0.22f, 0.86f, 0.15f, -0.16f, 22u);

    AppendRoundedBoxTriangles(UnitBoxMetal.Triangles, 0.0f, 0.0f, 0.0f, 0.08f, 0.08f, 0.14f, 0.0f, 10u);
    AppendRoundedBoxTriangles(UnitBoxEmber.Triangles, 0.0f, 0.0f, 0.0f, 0.10f, 0.10f, 0.14f, 0.0f, 23u);
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                TURNTABLE RASTERIZATION
//------------------------------------------------------------------------------------------------------------------------

void RasterizeControlVehicleTurntableRgba8(
    const ControlVehicleTurntableSurfaces& Assets,
    const VehicleInstrumentReading&        Reading,
    const HmiInteractiveConfiguration&     Interactive,
    uint32_t                           OutW,
    uint32_t                           OutH,
    std::vector<uint8_t>&              OutRgba8)
{
    const uint32_t SsW = OutW * 2u;
    const uint32_t SsH = OutH * 2u;
    const std::size_t TotalSs = static_cast<std::size_t>(SsW) * SsH;
    std::vector<float> ColorSs(TotalSs * 4u, 0.0f);
    std::vector<float> DepthSs(TotalSs, 1.0e9f);

    static constexpr float AmbientPalette[6][3] = {
        { 0.95f, 0.35f, 0.16f }, // 0: Obsidian Ember
        { 0.40f, 0.80f, 1.00f }, // 1: Ice Cyan
        { 0.98f, 0.80f, 0.40f }, // 2: Champagne Gold
        { 0.30f, 0.90f, 0.68f }, // 3: Emerald Mint
        { 0.74f, 0.52f, 1.00f }, // 4: Ultraviolet
        { 0.68f, 0.46f, 1.00f },
    };
    const uint32_t AmbIdx = std::min<uint32_t>(Interactive.CabinAmbientColorIndex, 5u);
    const Vec3f AmbientCol { AmbientPalette[AmbIdx][0], AmbientPalette[AmbIdx][1], AmbientPalette[AmbIdx][2] };

    float RideHeightM = Interactive.SuspensionHeaveMeters;
    if (std::fabs(RideHeightM) < 1.0e-4f && std::fabs(Interactive.RideHeightMillimeters) > 0.5f)
    {
        RideHeightM = (Interactive.RideHeightMillimeters / 45.0f) * 0.21f;
    }

    float HeadPower = 0.72f;
    if (Interactive.HeadlampMode == ExteriorHeadlampMode::Off)             HeadPower = 0.0f;
    else if (Interactive.HeadlampMode == ExteriorHeadlampMode::LowBeam)    HeadPower = 0.42f;
    else if (Interactive.HeadlampMode == ExteriorHeadlampMode::MatrixAuto) HeadPower = 0.78f;
    else if (Interactive.HeadlampMode == ExteriorHeadlampMode::LaserHigh)  HeadPower = 1.18f;

    int   FloorMode  = 2;
    bool  XrayCabin  = false;
    float Yaw        = 0.58f + Interactive.VehicleStudioYawRad;
    float Pitch      = 0.22f + Interactive.VehicleStudioPitchRad;
    float Dist       = 8.65f;
    Vec3f Target     { 0.06f, 0.0f, 0.74f };
    float FovDeg     = 25.0f;
    float ViewAspect = static_cast<float>(OutW) / static_cast<float>(OutH);

    if (Interactive.ActivePage == HmiPageCategory::AppLauncherHome)
    {
        FloorMode  = 1; // Transparent alpha-composited backdrop over the launcher wallpaper
        Yaw        = 0.58f + Interactive.VehicleStudioYawRad;
        Pitch      = std::clamp(0.18f + Interactive.VehicleStudioPitchRad, 0.05f, 0.68f);
        Dist       = 8.65f;
        Target     = { 0.06f, 0.0f, 0.74f };
        FovDeg     = 25.0f;
        ViewAspect = 1060.0f / 424.0f;
    }
    else if (Interactive.ActivePage == HmiPageCategory::VehicleCustomizerApp)
    {
        ViewAspect = 952.0f / 304.0f;
        if (Interactive.CustomizerSection == VehicleCustomizerSection::ExteriorCabinLighting)
        {
            FloorMode = 2;
            Yaw       = 0.56f + Interactive.VehicleStudioYawRad;
            Pitch     = std::clamp(0.34f + Interactive.VehicleStudioPitchRad, 0.08f, 0.82f);
            Dist      = 9.60f;
            Target    = { 0.95f, 0.0f, 0.62f };
            FovDeg    = 22.0f;
        }
        else if (Interactive.CustomizerSection == VehicleCustomizerSection::AdaptiveAirSuspension)
        {
            FloorMode = 3;
            Yaw       = 1.38f + Interactive.VehicleStudioYawRad;
            Pitch     = std::clamp(0.09f + Interactive.VehicleStudioPitchRad, 0.03f, 0.58f);
            Dist      = 7.95f;
            Target    = { 0.04f, 0.0f, 0.78f };
            FovDeg    = 21.0f;
        }
        else
        {
            FloorMode = 6;
            XrayCabin = true;
            Yaw       = 1.18f + Interactive.VehicleStudioYawRad;
            Pitch     = std::clamp(0.31f + Interactive.VehicleStudioPitchRad, 0.10f, 0.85f);
            Dist      = 7.45f;
            Target    = { -0.08f, 0.0f, 0.82f };
            FovDeg    = 22.5f;
        }
    }
    else if (Interactive.ActivePage == HmiPageCategory::CabinClimate)
    {
        FloorMode  = 6;
        XrayCabin  = true;
        Yaw        = 1.32f + Interactive.VehicleStudioYawRad;
        Pitch      = 0.42f;
        Dist       = 7.40f;
        Target     = { -0.02f, 0.0f, 0.88f };
        FovDeg     = 22.5f;
        ViewAspect = 600.0f / 332.0f;
    }
    else if (Interactive.ActivePage == HmiPageCategory::CameraTelemetry)
    {
        FloorMode  = 4;
        Yaw        = 3.14159265f - 0.42f;
        Pitch      = 0.24f;
        Dist       = 8.20f;
        Target     = { -0.40f, 0.0f, 0.72f };
        FovDeg     = 28.0f;
        ViewAspect = 836.0f / 456.0f;
    }
    else if (Interactive.ActivePage == HmiPageCategory::ArcadeRacerApp)
    {
        if (Interactive.ArcadeSelectedGame == ArcadeGameSelection::TougeDriftArena)       FloorMode = 7;
        else if (Interactive.ArcadeSelectedGame == ArcadeGameSelection::ParktronicSlalom) FloorMode = 8;
        else                                                                         FloorMode = 5;
        FovDeg     = (FloorMode == 5) ? 38.0f : 34.0f;
        ViewAspect = 1232.0f / 608.0f;
    }

    Vec3f Eye {};
    if (FloorMode == 5)
    {
        const float PlayerY = Interactive.ArcadeLateralMeters;
        Eye    = { -9.40f, PlayerY * 0.55f, 3.35f };
        Target = { 10.50f, PlayerY * 0.28f, 0.75f };
    }
    else if (FloorMode == 7)
    {
        const float VelAng = std::atan2(Interactive.ArcadeDriftVelY, Interactive.ArcadeDriftVelX);
        Eye    = { Interactive.ArcadeDriftPosX - std::cos(VelAng - 0.32f) * 11.8f, Interactive.ArcadeDriftPosY - std::sin(VelAng - 0.32f) * 11.8f, 5.40f };
        Target = { Interactive.ArcadeDriftPosX + std::cos(VelAng) * 3.2f,          Interactive.ArcadeDriftPosY + std::sin(VelAng) * 3.2f,          0.75f };
    }
    else if (FloorMode == 8)
    {
        Eye    = { Interactive.ArcadeSlalomPosX - 10.6f, Interactive.ArcadeSlalomPosY * 0.55f - 4.2f, 6.80f };
        Target = { Interactive.ArcadeSlalomPosX +  4.8f, Interactive.ArcadeSlalomPosY * 0.35f,        0.65f };
    }
    else
    {
        Eye = {
            Target.X + Dist * std::cos(Pitch) * std::cos(Yaw),
            Target.Y + Dist * std::cos(Pitch) * std::sin(Yaw),
            Target.Z + Dist * std::sin(Pitch)
        };
    }

    const Vec3f CamFwd   = Normalize3(Sub3(Target, Eye));
    const Vec3f CamRight = Normalize3(Cross3(CamFwd, { 0.0f, 0.0f, 1.0f }));
    const Vec3f CamUp    = Cross3(CamRight, CamFwd);
    const float TanHalfFovY = std::tan(0.5f * FovDeg * 3.14159265f / 180.0f);
    const float TanHalfFovX = TanHalfFovY * ViewAspect;

    // 1. Analytic ray-traced turntable backdrop + floor ground plane (Z = 0.0) in 2x2 SSAA!
    for (uint32_t Py = 0u; Py < SsH; ++Py)
    {
        // OpenGL bottom-up convention (row 0 = bottom, row SsH-1 = top) to match InstrumentPrimitiveShaders!
        const float NdcY = ((static_cast<float>(Py) + 0.5f) / static_cast<float>(SsH)) * 2.0f - 1.0f;
        for (uint32_t Px = 0u; Px < SsW; ++Px)
        {
            const float NdcX = ((static_cast<float>(Px) + 0.5f) / static_cast<float>(SsW)) * 2.0f - 1.0f;
            const std::size_t Idx = static_cast<std::size_t>(Py) * SsW + Px;

            const Vec3f RayDir = Normalize3(Add3(CamFwd, Add3(Scale3(CamRight, NdcX * TanHalfFovX), Scale3(CamUp, NdcY * TanHalfFovY))));

            float BgR = 0.0f, BgG = 0.0f, BgB = 0.0f, BgA = 0.0f;
            if (FloorMode != 1)
            {
                const float SkyT = std::clamp(NdcY * 0.5f + 0.5f, 0.0f, 1.0f);
                if (FloorMode == 5)
                {
                    BgR = 0.020f + 0.035f * (1.0f - SkyT);
                    BgG = 0.042f + 0.095f * (1.0f - SkyT);
                    BgB = 0.095f + 0.165f * (1.0f - SkyT);
                }
                else
                {
                    BgR = 0.024f + 0.032f * SkyT;
                    BgG = 0.034f + 0.048f * SkyT;
                    BgB = 0.052f + 0.074f * SkyT;
                }
                BgA = 1.0f;
            }

            // Intersect Z = 0 turntable floor / highway asphalt
            if (RayDir.Z < -1.0e-4f && Eye.Z > 0.0f)
            {
                const float HitT = -Eye.Z / RayDir.Z;
                if (HitT > 0.1f && HitT < 90.0f)
                {
                    const float Wx = Eye.X + RayDir.X * HitT;
                    const float Wy = Eye.Y + RayDir.Y * HitT;
                    const float R  = std::hypot(Wx, Wy);

                    if (FloorMode == 1)
                    {
                        // Transparent launcher plinth + soft ambient contact shadow + welcome carpet!
                        const float Shadow = std::exp(-std::pow(Wx / 2.75f, 2.0f) - std::pow(Wy / 1.18f, 2.0f));
                        const float Ring1  = std::clamp(1.0f - std::fabs(R - 3.38f) / 0.055f, 0.0f, 1.0f);
                        const float Ring2  = std::clamp(1.0f - std::fabs(R - 2.68f) / 0.035f, 0.0f, 1.0f);
                        const float Disc   = std::clamp(1.0f - (R - 2.8f) / 1.4f, 0.0f, 1.0f) * 0.24f;
                        float Carpet = 0.0f;
                        if (Interactive.WelcomeLightCarpetActive)
                        {
                            const float SdX = std::fabs(Wx + 0.10f) - 1.55f;
                            const float SdY = std::fabs(std::fabs(Wy) - 1.55f) - 0.34f;
                            if (SdX < 0.0f && SdY < 0.0f)
                            {
                                const float Chev = 0.55f + 0.45f * std::sin(Wx * 9.0f - std::fabs(Wy) * 4.0f);
                                Carpet = Chev * 0.46f;
                            }
                        }
                        float HeadPool = 0.0f;
                        if (HeadPower > 0.05f && Wx > 2.6f)
                        {
                            const float Dx = Wx - 2.95f;
                            const float Spread = 0.45f + Dx * 0.32f;
                            HeadPool = (std::exp(-std::pow((Wy - 0.84f) / Spread, 2.0f)) + std::exp(-std::pow((Wy + 0.84f) / Spread, 2.0f)))
                                     * std::exp(-Dx * 0.30f) * HeadPower * 0.40f;
                        }
                        const float Alpha = std::clamp(Shadow * 0.68f + Disc + Ring1 * 0.55f + Ring2 * 0.32f + Carpet + HeadPool * 0.72f, 0.0f, 0.90f);
                        if (Alpha > 1.0e-3f)
                        {
                            const float GlowW = Ring1 * 0.62f + Ring2 * 0.34f + Carpet;
                            const float Pr = 0.015f * Shadow + AmbientCol.X * GlowW + 0.90f * HeadPool;
                            const float Pg = 0.022f * Shadow + AmbientCol.Y * GlowW + 0.96f * HeadPool;
                            const float Pb = 0.036f * Shadow + AmbientCol.Z * GlowW + 1.00f * HeadPool;
                            BgR = Pr;
                            BgG = Pg;
                            BgB = Pb;
                            BgA = Alpha; // Premultiplied RGB!
                        }
                    }
                    else if (FloorMode == 5 && std::fabs(Wy) < 8.4f && Wx > -14.0f && Wx < 72.0f)
                    {
                        DepthSs[Idx] = HitT;
                        const float RoadMask = std::clamp((6.6f - std::fabs(Wy)) * 3.0f, 0.0f, 1.0f);
                        float Fr = 0.055f * RoadMask + 0.022f * (1.0f - RoadMask);
                        float Fg = 0.068f * RoadMask + 0.032f * (1.0f - RoadMask);
                        float Fb = 0.092f * RoadMask + 0.048f * (1.0f - RoadMask);
                        const float EdgeLine = std::clamp(1.0f - std::fabs(std::fabs(Wy) - 6.30f) / 0.10f, 0.0f, 1.0f);
                        Fr += 0.22f * EdgeLine; Fg += 0.74f * EdgeLine; Fb += 0.96f * EdgeLine;
                        const float ScrollX = Wx + Interactive.ArcadeRoadScroll01 * 5.0f;
                        const float DashOn = (std::fmod(std::fabs(ScrollX), 5.0f) < 2.2f) ? 1.0f : 0.0f;
                        for (float Ly : { -1.68f, 1.68f })
                        {
                            const float Lm = std::clamp(1.0f - std::fabs(Wy - Ly) / 0.075f, 0.0f, 1.0f) * DashOn;
                            Fr += 0.62f * Lm; Fg += 0.72f * Lm; Fb += 0.86f * Lm;
                        }
                        const float Fog = std::clamp((HitT - 24.0f) / 54.0f, 0.0f, 1.0f);
                        BgR = Fr * (1.0f - Fog) + BgR * Fog;
                        BgG = Fg * (1.0f - Fog) + BgG * Fog;
                        BgB = Fb * (1.0f - Fog) + BgB * Fog;
                        BgA = 1.0f;
                    }
                    else if (FloorMode == 7 && R < 28.0f)
                    {
                        DepthSs[Idx] = HitT;
                        float Fr = 0.038f, Fg = 0.040f, Fb = 0.048f;
                        if (R > 6.0f && R < 15.2f)
                        {
                            Fr = 0.062f; Fg = 0.065f; Fb = 0.076f;
                            const float Groove = std::exp(-std::pow((R - 9.85f) * 3.0f, 2.0f)) * 0.35f
                                               + std::exp(-std::pow((R - 11.25f) * 3.0f, 2.0f)) * 0.35f;
                            Fr *= (1.0f - Groove); Fg *= (1.0f - Groove); Fb *= (1.0f - Groove);
                            const float Kerb = std::max(std::clamp(1.0f - std::fabs(R - 6.2f) / 0.24f, 0.0f, 1.0f),
                                                        std::clamp(1.0f - std::fabs(R - 14.8f) / 0.24f, 0.0f, 1.0f));
                            Fr += AmbientCol.X * Kerb * 0.85f; Fg += AmbientCol.Y * Kerb * 0.85f; Fb += AmbientCol.Z * Kerb * 0.85f;
                        }
                        for (int Z = 0; Z < 4; ++Z)
                        {
                            const float Za = static_cast<float>(Z) * 1.5707963f;
                            const float Zd = std::hypot(Wx - std::cos(Za) * 10.6f, Wy - std::sin(Za) * 10.6f);
                            const float Ring = std::clamp(1.0f - std::fabs(Zd - 2.35f) / 0.16f, 0.0f, 1.0f);
                            const bool Act = (static_cast<int>(Interactive.ArcadeDriftTargetZone % 4u) == Z);
                            const float Fill = Act ? (std::clamp(1.0f - Zd / 2.35f, 0.0f, 1.0f) * 0.36f) : 0.0f;
                            Fr += (Act ? AmbientCol.X : 0.42f) * (Ring + Fill);
                            Fg += (Act ? AmbientCol.Y : 0.45f) * (Ring + Fill);
                            Fb += (Act ? AmbientCol.Z : 0.52f) * (Ring + Fill);
                        }
                        BgR = std::min(1.0f, Fr); BgG = std::min(1.0f, Fg); BgB = std::min(1.0f, Fb); BgA = 1.0f;
                    }
                    else if (FloorMode == 8 && std::fabs(Wy) < 12.0f && Wx > -22.0f && Wx < 24.0f)
                    {
                        DepthSs[Idx] = HitT;
                        float Fr = 0.056f, Fg = 0.060f, Fb = 0.070f;
                        const float Gx = std::fabs(Wx * 0.5f - std::round(Wx * 0.5f));
                        const float Gy = std::fabs(Wy * 0.5f - std::round(Wy * 0.5f));
                        const float Grid = std::max(std::clamp(1.0f - Gx / 0.02f, 0.0f, 1.0f), std::clamp(1.0f - Gy / 0.02f, 0.0f, 1.0f)) * 0.14f;
                        Fr += Grid; Fg += Grid; Fb += Grid * 1.2f;
                        const float Wall = std::clamp(1.0f - std::fabs(std::fabs(Wy) - 6.5f) / 0.16f, 0.0f, 1.0f);
                        Fr += AmbientCol.X * Wall * 0.8f; Fg += AmbientCol.Y * Wall * 0.8f; Fb += AmbientCol.Z * Wall * 0.8f;
                        const float BayBox = std::max(std::fabs(Wx - 12.8f) - 3.3f, std::fabs(Wy) - 1.75f);
                        const float BayEdge = std::clamp(1.0f - std::fabs(BayBox) / 0.16f, 0.0f, 1.0f);
                        const float BayFill = (BayBox < 0.0f) ? 0.24f : 0.0f;
                        Fr += 0.24f * (BayEdge + BayFill); Fg += 0.94f * (BayEdge + BayFill); Fb += 0.64f * (BayEdge + BayFill);
                        BgR = std::min(1.0f, Fr); BgG = std::min(1.0f, Fg); BgB = std::min(1.0f, Fb); BgA = 1.0f;
                    }
                    else if (FloorMode != 5 && R < 16.0f)
                    {
                        DepthSs[Idx] = HitT;
                        const float Falloff = std::clamp(1.0f - (R - 3.5f) / 11.5f, 0.0f, 1.0f);
                        const float Shadow  = std::exp(-std::pow(Wx / 2.75f, 2.0f) - std::pow(Wy / 1.18f, 2.0f));
                        float Fr = (0.046f + 0.022f * Falloff) * (1.0f - 0.68f * Shadow);
                        float Fg = (0.058f + 0.030f * Falloff) * (1.0f - 0.68f * Shadow);
                        float Fb = (0.080f + 0.044f * Falloff) * (1.0f - 0.68f * Shadow);

                        const float Gx = std::fabs(Wx - std::round(Wx));
                        const float Gy = std::fabs(Wy - std::round(Wy));
                        const float Grid = std::max(std::clamp(1.0f - Gx / 0.018f, 0.0f, 1.0f), std::clamp(1.0f - Gy / 0.018f, 0.0f, 1.0f)) * Falloff * 0.22f;
                        Fr += AmbientCol.X * Grid; Fg += AmbientCol.Y * Grid; Fb += AmbientCol.Z * Grid;

                        if (FloorMode == 3)
                        {
                            // Ride height ground laser datum line
                            const float Laser = std::clamp(1.0f - std::fabs(Wy + 1.30f) / 0.032f, 0.0f, 1.0f) * std::clamp(1.0f - std::fabs(Wx) / 3.4f, 0.0f, 1.0f);
                            Fr += 0.20f * Laser; Fg += 0.88f * Laser; Fb += 1.00f * Laser;
                        }
                        if (HeadPower > 0.05f && Wx > 2.7f)
                        {
                            const float Dx = Wx - 2.95f;
                            const float Spread = 0.42f + Dx * (Interactive.HeadlampMode == ExteriorHeadlampMode::LaserHigh ? 0.24f : 0.36f);
                            const float Pool = (std::exp(-std::pow((Wy - 0.84f) / Spread, 2.0f)) + std::exp(-std::pow((Wy + 0.84f) / Spread, 2.0f)))
                                             * std::exp(-Dx * (Interactive.HeadlampMode == ExteriorHeadlampMode::LaserHigh ? 0.15f : 0.28f)) * HeadPower;
                            Fr += 0.78f * Pool; Fg += 0.91f * Pool; Fb += 1.00f * Pool;
                        }
                        if (Wx < -2.75f)
                        {
                            const float Dx = -2.95f - Wx;
                            const float Tail = std::exp(-std::pow(Wy / (0.85f + Dx * 0.35f), 2.0f)) * std::exp(-Dx * 0.55f) * 0.42f;
                            Fr += 0.95f * Tail; Fg += 0.12f * Tail; Fb += 0.16f * Tail;
                        }
                        if (Interactive.WelcomeLightCarpetActive && FloorMode == 2)
                        {
                            const float SdX = std::fabs(Wx + 0.10f) - 1.55f;
                            const float SdY = std::fabs(std::fabs(Wy) - 1.55f) - 0.34f;
                            if (SdX < 0.0f && SdY < 0.0f)
                            {
                                const float Chev = (0.55f + 0.45f * std::sin(Wx * 9.5f - std::fabs(Wy) * 4.0f)) * 0.55f;
                                Fr += AmbientCol.X * Chev; Fg += AmbientCol.Y * Chev; Fb += AmbientCol.Z * Chev;
                            }
                        }
                        BgR = std::min(1.0f, Fr);
                        BgG = std::min(1.0f, Fg);
                        BgB = std::min(1.0f, Fb);
                        BgA = 1.0f;
                    }
                }
            }

            ColorSs[Idx * 4u + 0u] = BgR;
            ColorSs[Idx * 4u + 1u] = BgG;
            ColorSs[Idx * 4u + 2u] = BgB;
            ColorSs[Idx * 4u + 3u] = BgA;
        }
    }

    // 2. Rasterize 3D triangles with perspective-correct depth + PBR clearcoat turntable shading!
    const Vec3f KeyDir  = Normalize3({ 0.48f, 0.52f, 0.71f });
    const Vec3f FillDir = Normalize3({ -0.62f, -0.44f, 0.65f });

    auto RasterizeSurfaceInstance = [&](
        const TurntableSurface& Surface,
        Vec3f Translate,
        float YawInst,
        float RollSpin,
        float MirrorY,
        float PitchInst,
        Vec3f BodyPaintOverride,
        bool  UseBodyOverride,
        bool  ApplyXrayCutaway)
    {
        const float Cy = std::cos(YawInst), Sy = std::sin(YawInst);
        const float Cr = std::cos(RollSpin), Sr = std::sin(RollSpin);
        const float Cp = std::cos(PitchInst), Sp = std::sin(PitchInst);

        auto TransformPos = [&](Vec3f P) -> Vec3f
        {
            P.Y *= MirrorY;
            // Pitch around Y (for seat recline or wheel spin!)
            const float X1 = P.X * Cp + P.Z * Sp;
            const float Z1 = -P.X * Sp + P.Z * Cp;
            // Wheel spin around Y if RollSpin != 0
            const float X2 = X1 * Cr - Z1 * Sr;
            const float Z2 = X1 * Sr + Z1 * Cr;
            // Yaw around Z
            const float X3 = X2 * Cy - P.Y * Sy;
            const float Y3 = X2 * Sy + P.Y * Cy;
            return { X3 + Translate.X, Y3 + Translate.Y, Z2 + Translate.Z };
        };
        auto TransformNrm = [&](Vec3f N) -> Vec3f
        {
            N.Y *= MirrorY;
            const float X1 = N.X * Cp + N.Z * Sp;
            const float Z1 = -N.X * Sp + N.Z * Cp;
            const float X2 = X1 * Cr - Z1 * Sr;
            const float Z2 = X1 * Sr + Z1 * Cr;
            const float X3 = X2 * Cy - N.Y * Sy;
            const float Y3 = X2 * Sy + N.Y * Cy;
            return Normalize3({ X3, Y3, Z2 });
        };

        for (const TurntableTriangle& SrcTri : Surface.Triangles)
        {
            const uint32_t MaterialCode = SrcTri.MaterialCode;
            if (ApplyXrayCutaway && (MaterialCode == 6u || MaterialCode == 7u || MaterialCode == 9u))
            {
                const float AvgZ = (SrcTri.P[0].Z + SrcTri.P[1].Z + SrcTri.P[2].Z) / 3.0f;
                const float AvgX = (SrcTri.P[0].X + SrcTri.P[1].X + SrcTri.P[2].X) / 3.0f;
                const float AvgY = (SrcTri.P[0].Y + SrcTri.P[1].Y + SrcTri.P[2].Y) / 3.0f;
                if (AvgZ > 1.06f && AvgX > -1.30f && AvgX < 1.15f) continue;
                if (AvgY > 0.36f && AvgZ > 0.56f && AvgX > -1.10f && AvgX < 0.98f) continue;
            }

            Vec3f Wp[3];
            Vec3f Wn[3];
            float CamZ[3];
            float Sx[3], SyPx[3];
            bool Behind = false;
            for (int K = 0; K < 3; ++K)
            {
                const int Idx = (MirrorY < 0.0f) ? (K == 1 ? 2 : (K == 2 ? 1 : 0)) : K;
                Wp[K] = TransformPos(SrcTri.P[Idx]);
                Wn[K] = TransformNrm(SrcTri.N[Idx]);
                const Vec3f Rel = Sub3(Wp[K], Eye);
                const float Cz  = Dot3(Rel, CamFwd);
                if (Cz <= 0.18f) { Behind = true; break; }
                CamZ[K] = Cz;
                const float NdcX = Dot3(Rel, CamRight) / (Cz * TanHalfFovX);
                const float NdcY = Dot3(Rel, CamUp)    / (Cz * TanHalfFovY);
                Sx[K]   = (NdcX * 0.5f + 0.5f) * static_cast<float>(SsW);
                SyPx[K] = (NdcY * 0.5f + 0.5f) * static_cast<float>(SsH);
            }
            if (Behind) continue;

            const float Area2 = (Sx[1] - Sx[0]) * (SyPx[2] - SyPx[0]) - (SyPx[1] - SyPx[0]) * (Sx[2] - Sx[0]);
            if (std::fabs(Area2) < 1.0e-4f) continue;
            // Allow double-sided rendering in X-ray cutaway so inner B-pillar/door shell shades cleanly; cull backfaces otherwise
            if (!ApplyXrayCutaway && Area2 < 0.0f) continue;
            const float InvArea2 = 1.0f / Area2;

            const int MinX = std::max(0, static_cast<int>(std::floor(std::min({ Sx[0], Sx[1], Sx[2] }))));
            const int MaxX = std::min(static_cast<int>(SsW) - 1, static_cast<int>(std::ceil(std::max({ Sx[0], Sx[1], Sx[2] }))));
            const int MinY = std::max(0, static_cast<int>(std::floor(std::min({ SyPx[0], SyPx[1], SyPx[2] }))));
            const int MaxY = std::min(static_cast<int>(SsH) - 1, static_cast<int>(std::ceil(std::max({ SyPx[0], SyPx[1], SyPx[2] }))));
            if (MinX > MaxX || MinY > MaxY) continue;

            for (int Py = MinY; Py <= MaxY; ++Py)
            {
                const float Fy = static_cast<float>(Py) + 0.5f;
                for (int Px = MinX; Px <= MaxX; ++Px)
                {
                    const float Fx = static_cast<float>(Px) + 0.5f;
                    const float W0 = ((Sx[1] - Fx) * (SyPx[2] - Fy) - (SyPx[1] - Fy) * (Sx[2] - Fx)) * InvArea2;
                    const float W1 = ((Sx[2] - Fx) * (SyPx[0] - Fy) - (SyPx[2] - Fy) * (Sx[0] - Fx)) * InvArea2;
                    const float W2 = 1.0f - W0 - W1;
                    if (W0 < 0.0f || W1 < 0.0f || W2 < 0.0f) continue;

                    const float InvZ = W0 / CamZ[0] + W1 / CamZ[1] + W2 / CamZ[2];
                    const float HitDist = 1.0f / InvZ;
                    const std::size_t PIdx = static_cast<std::size_t>(Py) * SsW + static_cast<std::size_t>(Px);
                    if (HitDist >= DepthSs[PIdx]) continue;
                    DepthSs[PIdx] = HitDist;

                    const float B0 = (W0 / CamZ[0]) * HitDist;
                    const float B1 = (W1 / CamZ[1]) * HitDist;
                    const float B2 = (W2 / CamZ[2]) * HitDist;

                    const Vec3f WorldP = Add3(Scale3(Wp[0], B0), Add3(Scale3(Wp[1], B1), Scale3(Wp[2], B2)));
                    Vec3f N = Normalize3(Add3(Scale3(Wn[0], B0), Add3(Scale3(Wn[1], B1), Scale3(Wn[2], B2))));
                    const Vec3f V = Normalize3(Sub3(Eye, WorldP));
                    if (Dot3(N, V) < 0.0f) N = Scale3(N, -1.0f);

                    Vec3f Albedo { 0.18f, 0.24f, 0.34f };
                    float Rough = 0.28f;
                    float Metal = 0.65f;
                    float Coat  = 0.85f;
                    Vec3f Emiss {};

                    if (MaterialCode == 6u) // Liquid Titanium-Sapphire Body Coat
                    {
                        Albedo = UseBodyOverride ? BodyPaintOverride : Vec3f { 0.16f, 0.29f, 0.48f };
                        Rough  = 0.16f; Metal = 0.78f; Coat = 1.0f;
                    }
                    else if (MaterialCode == 7u) // Smoked Acoustic Glass Canopy
                    {
                        Albedo = { 0.03f, 0.06f, 0.10f };
                        Rough  = 0.06f; Metal = 0.10f; Coat = 1.0f;
                        Emiss  = Scale3(AmbientCol, 0.08f);
                    }
                    else if (MaterialCode == 8u || MaterialCode == 15u) // Carbon Aero Splitters & Diffuser
                    {
                        Albedo = { 0.048f, 0.055f, 0.068f };
                        Rough  = 0.36f; Metal = 0.35f; Coat = 0.38f;
                    }
                    else if (MaterialCode == 9u) // Satin Graphite / Tyre Sidewall
                    {
                        const bool TyreSurface = (&Surface == &Assets.Tyre);
                        Albedo = TyreSurface ? Vec3f { 0.032f, 0.035f, 0.040f } : Vec3f { 0.085f, 0.100f, 0.125f };
                        Rough  = TyreSurface ? 0.72f : 0.32f;
                        Metal  = TyreSurface ? 0.08f : 0.65f;
                        Coat   = TyreSurface ? 0.05f : 0.35f;
                    }
                    else if (MaterialCode == 10u || MaterialCode == 12u) // Machined Forged Alloy Rims & Grille Trim
                    {
                        Albedo = { 0.66f, 0.71f, 0.79f };
                        Rough  = 0.18f; Metal = 0.92f; Coat = 0.65f;
                    }
                    else if (MaterialCode == 13u) // Matrix / Laser Headlight LEDs
                    {
                        Albedo = { 0.12f, 0.16f, 0.22f };
                        Rough  = 0.08f; Coat = 1.0f;
                        Emiss  = Scale3({ 0.84f, 0.95f, 1.00f }, HeadPower * 1.45f);
                    }
                    else if (MaterialCode == 14u) // Full-Width Crimson Taillight Bar
                    {
                        Albedo = { 0.22f, 0.03f, 0.04f };
                        Rough  = 0.10f; Coat = 1.0f;
                        Emiss  = { 1.00f, 0.14f, 0.18f };
                    }
                    else if (MaterialCode == 20u) // Perforated Nappa Leather Seat Center + Massage/Thermal Glow
                    {
                        Albedo = { 0.15f, 0.18f, 0.24f };
                        Rough  = 0.44f; Metal = 0.08f; Coat = 0.16f;
                        if (Interactive.SeatMassageMode > 0u)
                        {
                            const float Wave = 0.5f + 0.5f * std::sin(WorldP.Z * 22.0f - static_cast<float>(Reading.ElapsedSeconds) * 4.0f);
                            Emiss = Scale3(AmbientCol, 0.18f * Wave * (static_cast<float>(Interactive.SeatMassageMode) / 2.0f));
                        }
                        if (Interactive.LeftSeatHeatLevel > 0u)
                        {
                            Emiss = Add3(Emiss, Scale3({ 0.96f, 0.42f, 0.22f }, 0.06f * static_cast<float>(Interactive.LeftSeatHeatLevel)));
                        }
                    }
                    else if (MaterialCode == 21u) // Seat Bolster + Ambient Piping
                    {
                        Albedo = { 0.22f, 0.26f, 0.34f };
                        Rough  = 0.38f; Metal = 0.12f; Coat = 0.22f;
                        Emiss  = Scale3(AmbientCol, 0.09f);
                    }
                    else if (MaterialCode == 22u) // Cabin Tub & Ambient Footwell Wash
                    {
                        Albedo = { 0.048f, 0.056f, 0.072f };
                        Rough  = 0.55f; Metal = 0.18f; Coat = 0.12f;
                        const float Wash = std::clamp(1.0f - std::fabs(WorldP.Z - 0.54f) * 2.6f, 0.0f, 1.0f);
                        Emiss  = Scale3(AmbientCol, 0.24f * Wash);
                    }
                    else if (MaterialCode == 23u) // Glowing Pneumatic Air-Spring Sleeve & Pylon Beacon
                    {
                        Albedo = AmbientCol;
                        Rough  = 0.12f; Metal = 0.25f; Coat = 1.0f;
                        Emiss  = Scale3(AmbientCol, 1.15f);
                    }

                    const float NdL1  = std::max(Dot3(N, KeyDir), 0.0f);
                    const float NdL2  = std::max(Dot3(N, FillDir), 0.0f);
                    const float NdV   = std::max(Dot3(N, V), 0.02f);
                    const float Fres  = std::pow(1.0f - NdV, 4.0f);
                    const Vec3f H1    = Normalize3(Add3(KeyDir, V));
                    const Vec3f H2    = Normalize3(Add3(FillDir, V));
                    const float SpecP = 18.0f + (1.0f - Rough) * 140.0f;
                    const float Spec1 = std::pow(std::max(Dot3(N, H1), 0.0f), SpecP) * (0.35f + 0.95f * Coat);
                    const float Spec2 = std::pow(std::max(Dot3(N, H2), 0.0f), SpecP * 0.55f) * 0.38f;

                    // Overhead softbox reflection strip on clearcoat!
                    const Vec3f Refl  = Sub3(Scale3(N, 2.0f * Dot3(N, V)), V);
                    const float Strip1 = std::clamp((Refl.Z - 0.36f) / 0.42f, 0.0f, 1.0f)
                                       * std::clamp(1.0f - std::fabs(Refl.Y) / 0.68f, 0.0f, 1.0f) * Coat;
                    const float Strip2 = std::clamp(1.0f - std::fabs(Refl.Z - 0.16f) / 0.11f, 0.0f, 1.0f) * Coat * 0.52f;

                    const float Hemi = 0.5f + 0.5f * N.Z;
                    const Vec3f SkyAmb = {
                        0.06f + (0.20f - 0.06f) * Hemi,
                        0.08f + (0.28f - 0.08f) * Hemi,
                        0.12f + (0.42f - 0.12f) * Hemi
                    };
                    const Vec3f Diff = Scale3(Albedo, 1.0f - 0.55f * Metal);
                    Vec3f Col {};
                    Col.X = Diff.X * (SkyAmb.X + 0.95f * NdL1 + 0.34f * NdL2) + (Albedo.X * Metal + 0.38f) * (Spec1 + Spec2) + (0.78f * Strip1 + 0.55f * Strip2) + AmbientCol.X * Fres * 0.42f + Emiss.X;
                    Col.Y = Diff.Y * (SkyAmb.Y + 0.97f * NdL1 + 0.38f * NdL2) + (Albedo.Y * Metal + 0.40f) * (Spec1 + Spec2) + (0.88f * Strip1 + 0.72f * Strip2) + AmbientCol.Y * Fres * 0.42f + Emiss.Y;
                    Col.Z = Diff.Z * (SkyAmb.Z + 1.00f * NdL1 + 0.46f * NdL2) + (Albedo.Z * Metal + 0.44f) * (Spec1 + Spec2) + (1.00f * Strip1 + 0.95f * Strip2) + AmbientCol.Z * Fres * 0.42f + Emiss.Z;

                    // Soft Filmic ACES-like tone map so highlights stay crisp without clipping
                    auto Tone = [](float X) -> float { return std::clamp((X * (2.51f * X + 0.03f)) / (X * (2.43f * X + 0.59f) + 0.14f), 0.0f, 1.0f); };
                    ColorSs[PIdx * 4u + 0u] = Tone(Col.X);
                    ColorSs[PIdx * 4u + 1u] = Tone(Col.Y);
                    ColorSs[PIdx * 4u + 2u] = Tone(Col.Z);
                    ColorSs[PIdx * 4u + 3u] = 1.0f;
                }
            }
        }
    };

    auto EmitCompleteVehicle = [&](Vec3f Pos, float CarYaw, float RideZ, float WheelSpin, Vec3f PaintCol, bool UseOverride, bool Cutaway, float BodyPitch = 0.0f, bool ShowStruts = false)
    {
        RasterizeSurfaceInstance(Assets.Body, { Pos.X, Pos.Y, Pos.Z + RideZ }, CarYaw, 0.0f, 1.0f, BodyPitch, PaintCol, UseOverride, Cutaway);

        static constexpr struct { float X; float Y; float Z; float MirrorY; } Hubs[4] = {
            {  1.7274f,  1.0475f, 0.50855f,  1.0f },
            {  1.7274f, -1.0475f, 0.50855f, -1.0f },
            { -1.6686f,  1.0475f, 0.50855f,  1.0f },
            { -1.6686f, -1.0475f, 0.50855f, -1.0f },
        };
        const float Cy = std::cos(CarYaw), Sy = std::sin(CarYaw);
        for (const auto& H : Hubs)
        {
            const Vec3f HubWorld {
                Pos.X + (H.X * Cy - H.Y * Sy),
                Pos.Y + (H.X * Sy + H.Y * Cy),
                Pos.Z + H.Z
            };
            RasterizeSurfaceInstance(Assets.Tyre, HubWorld, CarYaw, WheelSpin, H.MirrorY, 0.0f, PaintCol, false, false);
            RasterizeSurfaceInstance(Assets.Rim,  HubWorld, CarYaw, WheelSpin, H.MirrorY, 0.0f, PaintCol, false, false);

            if (ShowStruts)
            {
                const float StrutY = H.Y - H.MirrorY * 0.18f;
                const Vec3f StrutBase {
                    Pos.X + (H.X * Cy - StrutY * Sy),
                    Pos.Y + (H.X * Sy + StrutY * Cy),
                    Pos.Z + H.Z + 0.14f
                };
                const Vec3f StrutTop {
                    StrutBase.X,
                    StrutBase.Y,
                    std::max(Pos.Z + H.Z + 0.22f, Pos.Z + 0.82f + RideZ)
                };
                RasterizeSurfaceInstance(Assets.UnitBoxMetal, StrutBase, CarYaw, 0.0f, 1.0f, 0.0f, PaintCol, false, false);
                RasterizeSurfaceInstance(Assets.UnitBoxEmber, StrutTop,  CarYaw, 0.0f, 1.0f, 0.0f, PaintCol, false, false);
            }
        }

        if (Cutaway)
        {
            RasterizeSurfaceInstance(Assets.CabinTub, { Pos.X, Pos.Y, Pos.Z + RideZ }, CarYaw, 0.0f, 1.0f, 0.0f, PaintCol, false, false);
            const float SlideM     = (Interactive.SeatSlideNormalized - 0.5f) * 0.22f;
            const float ReclineRad = -(Interactive.SeatReclineDegrees * 3.14159265f / 180.0f);
            const float FrontX     = 0.08f - SlideM;
            for (float SideY : { 0.43f, -0.43f })
            {
                RasterizeSurfaceInstance(Assets.SeatCushion,  { Pos.X + FrontX,        Pos.Y + SideY, Pos.Z + RideZ + 0.50f }, CarYaw, 0.0f, 1.0f, 0.0f,       PaintCol, false, false);
                RasterizeSurfaceInstance(Assets.SeatBackrest, { Pos.X + FrontX - 0.21f, Pos.Y + SideY, Pos.Z + RideZ + 0.55f }, CarYaw, 0.0f, 1.0f, ReclineRad, PaintCol, false, false);
            }
            const float RearRec = -0.30f;
            for (float SideY : { 0.42f, -0.42f })
            {
                RasterizeSurfaceInstance(Assets.SeatCushion,  { Pos.X - 0.84f, Pos.Y + SideY, Pos.Z + RideZ + 0.53f }, CarYaw, 0.0f, 1.0f, 0.0f,    PaintCol, false, false);
                RasterizeSurfaceInstance(Assets.SeatBackrest, { Pos.X - 1.05f, Pos.Y + SideY, Pos.Z + RideZ + 0.58f }, CarYaw, 0.0f, 1.0f, RearRec, PaintCol, false, false);
            }
        }
    };

    if (FloorMode == 5)
    {
        const float PlayerY   = Interactive.ArcadeLateralMeters;
        const float SpinAngle = Interactive.ArcadeRoadScroll01 * 6.2831853f;
        EmitCompleteVehicle({ 0.0f, PlayerY, 0.0f }, 0.0f, -0.04f, SpinAngle, { 0.82f, 0.84f, 0.88f }, true, false);

        static constexpr Vec3f RivalPaints[3] = {
            { 0.92f, 0.24f, 0.18f },
            { 0.24f, 0.62f, 0.94f },
            { 0.92f, 0.72f, 0.22f },
        };
        for (std::size_t R = 0u; R < 3u; ++R)
        {
            const float Prog = Interactive.ArcadeTrafficProgress01[R];
            if (Prog < 0.0f || Prog > 1.08f) continue;
            const float RivalX = 54.0f * (0.90f - Prog);
            const float RivalY = -(static_cast<float>(Interactive.ArcadeTrafficLane[R]) - 1.0f) * 3.35f;
            EmitCompleteVehicle({ RivalX, RivalY, 0.0f }, 0.0f, 0.0f, SpinAngle * 0.8f, RivalPaints[R], true, false);
        }
    }
    else if (FloorMode == 7)
    {
        const float SpinAngle = Interactive.ArcadeRoadScroll01 * 6.2831853f;
        EmitCompleteVehicle(
            { Interactive.ArcadeDriftPosX, Interactive.ArcadeDriftPosY, 0.0f },
            Interactive.ArcadeDriftHeadingRad, -0.05f, SpinAngle,
            { 0.95f, 0.35f, 0.16f }, true, false, -0.015f, false);
    }
    else if (FloorMode == 8)
    {
        const float SlalomShift = static_cast<float>(Interactive.ArcadeSlalomStageIndex % 3u) * 0.85f;
        const std::array<std::pair<float, float>, 3u> Pylons {{
            { -5.0f,  2.1f - SlalomShift },
            {  1.2f, -2.2f + SlalomShift },
            {  7.2f,  1.9f - SlalomShift * 0.5f },
        }};
        for (const auto& Pyl : Pylons)
        {
            for (int Stack = 0; Stack < 4; ++Stack)
            {
                RasterizeSurfaceInstance(
                    (Stack == 3) ? Assets.UnitBoxEmber : Assets.UnitBoxMetal,
                    { Pyl.first, Pyl.second, 0.20f + static_cast<float>(Stack) * 0.30f },
                    0.0f, 0.0f, 1.0f, 0.0f, {}, false, false);
            }
        }
        const float SpinAngle = Interactive.ArcadeRoadScroll01 * 6.2831853f;
        EmitCompleteVehicle(
            { Interactive.ArcadeSlalomPosX, Interactive.ArcadeSlalomPosY, 0.0f },
            Interactive.ArcadeSlalomHeadingRad, 0.0f, SpinAngle,
            { 0.78f, 0.82f, 0.88f }, true, false);
    }
    else
    {
        EmitCompleteVehicle(
            { 0.0f, 0.0f, 0.0f }, 0.0f, RideHeightM, 0.0f,
            {}, false, XrayCabin, Interactive.SuspensionPitchRad, (FloorMode == 3));
    }

    // 3. 2x2 SSAA Box Downsample into OutRgba8 (OpenGL bottom-up row order)
    OutRgba8.resize(static_cast<std::size_t>(OutW) * OutH * 4u);
    for (uint32_t Y = 0u; Y < OutH; ++Y)
    {
        for (uint32_t X = 0u; X < OutW; ++X)
        {
            float Sum[4] { 0.0f, 0.0f, 0.0f, 0.0f };
            for (uint32_t Dy = 0u; Dy < 2u; ++Dy)
            {
                for (uint32_t Dx = 0u; Dx < 2u; ++Dx)
                {
                    const std::size_t SIdx = (static_cast<std::size_t>(Y * 2u + Dy) * SsW + (X * 2u + Dx)) * 4u;
                    Sum[0] += ColorSs[SIdx + 0u];
                    Sum[1] += ColorSs[SIdx + 1u];
                    Sum[2] += ColorSs[SIdx + 2u];
                    Sum[3] += ColorSs[SIdx + 3u];
                }
            }
            const std::size_t DIdx = (static_cast<std::size_t>(Y) * OutW + X) * 4u;
            for (int C = 0; C < 4; ++C)
            {
                OutRgba8[DIdx + static_cast<std::size_t>(C)] = static_cast<uint8_t>(std::lround(std::clamp(Sum[C] * 0.25f, 0.0f, 1.0f) * 255.0f));
            }
        }
    }
}

bool QueryTurntableViewportRequired(const HmiInteractiveConfiguration& Interactive) noexcept
{
    const HmiPageCategory Page = Interactive.ActivePage;
    if (Page == HmiPageCategory::AppLauncherHome && !Interactive.LauncherAllAppsOpen)
    {
        return true;
    }
    return Page == HmiPageCategory::VehicleCustomizerApp ||
           Page == HmiPageCategory::CabinClimate ||
           Page == HmiPageCategory::ArcadeRacerApp;
}

} // namespace Frontier::GeometricRaster::Instrumentation
