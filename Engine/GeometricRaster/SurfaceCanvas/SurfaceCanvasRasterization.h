/*========================================================================================================================================
                                                    SURFACECANVASRASTERIZATION.H
========================================================================================================================================*/
// 🧩 Post-world Vulkan 1.2/1.3 instanced GPU rasterizer for 3D planar surfaces and 2D viewport overlays with zero GI coupling

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/GeometricRaster/SurfaceCanvas/SurfaceCanvasTypes.h"
#include "Engine/GeometricRaster/SurfaceCanvas/TypefaceDistanceSheet.h"
#include "Engine/GeometricRaster/VulkanInterchange.h"

#include <array>
#include <cstdint>
#include <filesystem>
#include <span>
#include <vector>

namespace Frontier::GeometricRaster::SurfaceCanvas
{

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct SurfaceCanvasViewportRequest
{
    VkImageView                                          WorldSourceView     = VK_NULL_HANDLE; // [-] - Upstream world RGBA8 view (optional)
    VkImageView                                          SceneDepthView      = VK_NULL_HANDLE; // [-] - Reversed-Z D32 view in DEPTH_STENCIL_READ_ONLY_OPTIMAL
    bool                                                 DepthOcclusionReady = false;          // [-] - Enables hardware Reversed-Z occlusion
    float                                                DepthNearMeters     = 0.04f;          // [m] - Near plane matching SceneDepthView
    float                                                DepthFarMeters      = 4000.0f;        // [m] - Far plane matching SceneDepthView
    uint32_t                                             TargetWidthPx       = 0u;             // [px] - Viewport width
    uint32_t                                             TargetHeightPx      = 0u;             // [px] - Viewport height
    float                                                ElapsedSeconds      = 0.0f;           // [s]  - Monotonic animation clock
    SurfaceCameraBasis                                   Camera              {};               // [-] - Orthonormal camera basis
    std::array<PlanarSurfacePlane, kMaxPlanarSurfaces>   Surfaces            {};               // [-] - Up to 8 3D/2D planar surfaces
    std::span<const GpuSurfaceQuad64>                    Quads               {};               // [-] - Instanced GPU vector/typography quads
};

struct SurfaceCanvasViewportResult
{
    VkImageView ColorImageView  = VK_NULL_HANDLE; // [-]     - Output RGBA8 image view in SHADER_READ_ONLY_OPTIMAL
    uint64_t    ImageGeneration = 0ull;           // [count] - Increments on target reallocation
    uint64_t    TimelineSignal  = 0ull;           // [tick]  - Submitted timeline semaphore tick
    uint32_t    WidthPx         = 0u;             // [px]    - Output width
    uint32_t    HeightPx        = 0u;             // [px]    - Output height
    uint32_t    QuadCount       = 0u;             // [count] - Instanced quads rasterized
};

//------------------------------------------------------------------------------------------------------------------------
//                                                   CAMERA BASIS BUILDER
//------------------------------------------------------------------------------------------------------------------------

[[nodiscard]] SurfaceCameraBasis ConstructSurfaceCameraFromLookAt(
    const Mathematics::Axis3D& CameraOrigin,
    const Mathematics::Axis3D& TargetPoint,
    const Mathematics::Axis3D& WorldUpAxis,
    float                      VerticalFovRadians,
    float                      AspectRatio,
    float                      NearClipMeters = 0.04f,
    float                      FarClipMeters  = 4000.0f) noexcept;

//------------------------------------------------------------------------------------------------------------------------
//                                                  RASTERIZATION UNIT
//------------------------------------------------------------------------------------------------------------------------

class SurfaceCanvasRasterization
{
public:
    static constexpr std::size_t kAsyncRingSlots = 3u;

    SurfaceCanvasRasterization() = default;
    ~SurfaceCanvasRasterization();

    SurfaceCanvasRasterization(const SurfaceCanvasRasterization&)            = delete;
    SurfaceCanvasRasterization& operator=(const SurfaceCanvasRasterization&) = delete;

    [[nodiscard]] bool InitializeRasterizer(
        VulkanInterchange*           BoundDevice,
        const std::filesystem::path& RepositoryRootPath,
        const std::filesystem::path& CompiledShaderDirectory);

    void TeardownRasterizer() noexcept;

    [[nodiscard]] bool                         QueryReady() const noexcept { return Ready; }
    [[nodiscard]] const TypefaceDistanceSheet& InspectTypefaceSheet() const noexcept { return TypefaceSheet; }

    [[nodiscard]] bool RasterizeOntoGpuViewport(
        const SurfaceCanvasViewportRequest& Request,
        SurfaceCanvasViewportResult&        OutResult);

    [[nodiscard]] bool ReadbackLatestTargetRgba8(
        std::vector<uint8_t>& OutRgba8,
        uint32_t&             OutWidthPx,
        uint32_t&             OutHeightPx);

private:
    struct GraphicsProgramHandles
    {
        VkShaderModule VertexBinary   = VK_NULL_HANDLE;
        VkShaderModule FragmentBinary = VK_NULL_HANDLE;
        VkPipeline     ProgramHandle  = VK_NULL_HANDLE;
    };

    struct AsyncRingSlot
    {
        VkDescriptorPool     DescriptorAllocator = VK_NULL_HANDLE;
        DeviceBufferResource UniformBuffer       {};
        DeviceBufferResource QuadBuffer          {};
        VkCommandBuffer      CommandBuffer       = VK_NULL_HANDLE;
        uint64_t             TimelineSignal      = 0ull;
    };

    struct RetiredTargetEntry
    {
        DeviceImageResource ColorImage      {};
        PooledMemoryPool    BackingAllocation {};
        VkFramebuffer       Framebuffer     = VK_NULL_HANDLE;
        uint64_t            TimelineSignal  = 0ull;
        uint64_t            RetireAfterTick = 0ull;
    };

    [[nodiscard]] bool UploadTypefaceSheetTexture();
    [[nodiscard]] bool UploadFallbackTextures();
    [[nodiscard]] bool ConstructGraphicsProgram(
        const std::filesystem::path& VertexSpirvPath,
        const char*                  VertexEntryName,
        const std::filesystem::path& FragmentSpirvPath,
        const char*                  FragmentEntryName,
        bool                         EnablePremultipliedBlend,
        GraphicsProgramHandles&      OutProgram);
    [[nodiscard]] bool EnsureColorTarget(uint32_t WidthPx, uint32_t HeightPx);
    void               RetireRingSlot(std::size_t SlotIndex, bool WaitIfInFlight) noexcept;
    void               ReapRetiredTargets(bool DrainAll) noexcept;

    VulkanInterchange*                         DeviceInterchange       = nullptr;
    TypefaceDistanceSheet                      TypefaceSheet           {};
    DeviceImageResource                        TypefaceSheetImage      {};
    DeviceImageResource                        FallbackWorldColorImage {};
    DeviceImageResource                        FallbackSceneDepthImage {};
    VkSampler                                  LinearClampSampler      = VK_NULL_HANDLE;
    VkSampler                                  NearestDepthSampler     = VK_NULL_HANDLE;
    VkRenderPass                               TargetRenderFormat      = VK_NULL_HANDLE;
    VkRenderPass                               ClearRenderFormat       = VK_NULL_HANDLE;
    VkDescriptorSetLayout                      SharedDescriptorLayout  = VK_NULL_HANDLE;
    VkPipelineLayout                           SharedProgramLayout     = VK_NULL_HANDLE;
    GraphicsProgramHandles                     WorldBlitProgram        {};
    GraphicsProgramHandles                     SurfaceQuadProgram      {};
    DeviceImageResource                        ActiveColorTarget       {};
    PooledMemoryPool                           ActiveTargetAllocation  {};
    VkFramebuffer                              ActiveTargetFramebuffer = VK_NULL_HANDLE;
    DeviceBufferResource                       OfflineReadbackStaging  {};
    std::array<AsyncRingSlot, kAsyncRingSlots> RingSlots               {};
    std::vector<RetiredTargetEntry>            RetiredTargets          {};
    std::size_t                                RingCursor              = 0u;
    uint64_t                                   DispatchOrdinal         = 0ull;
    uint64_t                                   TargetGeneration        = 0ull;
    uint64_t                                   LatestSubmittedSignal   = 0ull;
    bool                                       Ready                   = false;
};

} // namespace Frontier::GeometricRaster::SurfaceCanvas
