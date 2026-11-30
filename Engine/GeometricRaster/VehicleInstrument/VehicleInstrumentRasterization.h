/*========================================================================================================================================
                                                  VEHICLEINSTRUMENTRASTERIZATION.H
========================================================================================================================================*/
// 🧩 Post-world Vulkan 1.2/1.3 instanced GPU rasterizer for 3D cockpit displays (HUD, Cluster, HMI Tablet) with zero GI coupling

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/GeometricRaster/GlobalIllumination/TieredWorldRenderSequence.h"
#include "Engine/GeometricRaster/VehicleInstrument/CharacterDistanceSheet.h"
#include "Engine/GeometricRaster/VehicleInstrument/VehicleInstrumentTypes.h"
#include "Engine/GeometricRaster/VulkanInterchange.h"

#include <array>
#include <cstdint>
#include <filesystem>
#include <span>
#include <vector>

namespace Frontier::GeometricRaster::VehicleInstrument
{

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct InstrumentViewportRequest
{
    VkImageView                                                WorldSourceView    = VK_NULL_HANDLE; // [-] - Upstream world RGBA8 view (optional)
    VkImageView                                                SceneDepthView     = VK_NULL_HANDLE; // [-] - Reversed-Z D32 view in DEPTH_STENCIL_READ_ONLY_OPTIMAL
    bool                                                       DepthOcclusionReady= false;          // [-] - Enables hardware Reversed-Z occlusion
    float                                                      DepthNearMeters    = 0.08f;          // [m] - Near plane matching SceneDepthView
    float                                                      DepthFarMeters     = 600.0f;         // [m] - Far plane matching SceneDepthView
    uint32_t                                                   TargetWidthPx      = 0u;             // [px] - Viewport width
    uint32_t                                                   TargetHeightPx     = 0u;             // [px] - Viewport height
    float                                                      ElapsedSeconds     = 0.0f;           // [s] - Monotonic animation clock
    PerspectiveCameraBasis                                     Camera             {};               // [-] - Active viewport camera
    std::array<InstrumentSurfacePlane, kMaxInstrumentSurfaces> Surfaces           {};               // [-] - 3D & 2D display surfaces
    std::span<const GpuInstrumentQuad64>                       Quads              {};               // [-] - Instanced GPU vector/text quads
};

struct InstrumentViewportResult
{
    VkImageView ColorImageView  = VK_NULL_HANDLE; // [-]     - Output RGBA8 image view in SHADER_READ_ONLY_OPTIMAL
    uint64_t    ImageGeneration = 0ull;           // [count] - Increments on target reallocation
    uint64_t    TimelineSignal  = 0ull;           // [tick]  - Submitted timeline semaphore value
    uint32_t    WidthPx         = 0u;             // [px]    - Output width
    uint32_t    HeightPx        = 0u;             // [px]    - Output height
    uint32_t    QuadCount       = 0u;             // [count] - Instanced quads rasterized
};

//------------------------------------------------------------------------------------------------------------------------
//                                                  RASTERIZATION UNIT
//------------------------------------------------------------------------------------------------------------------------

class VehicleInstrumentRasterization
{
public:
    static constexpr std::size_t kAsyncRingSlots = 3u;

    VehicleInstrumentRasterization() = default;
    ~VehicleInstrumentRasterization();

    VehicleInstrumentRasterization(const VehicleInstrumentRasterization&)            = delete;
    VehicleInstrumentRasterization& operator=(const VehicleInstrumentRasterization&) = delete;

    [[nodiscard]] bool InitializeRasterizer(
        VulkanInterchange*           BoundDevice,
        const std::filesystem::path& RepositoryRootPath,
        const std::filesystem::path& CompiledShaderDirectory);

    void TeardownRasterizer() noexcept;

    [[nodiscard]] bool                          QueryReady() const noexcept { return Ready; }
    [[nodiscard]] const CharacterDistanceSheet& InspectCharacterSheet() const noexcept { return CharacterSheet; }

    [[nodiscard]] bool RasterizeOntoGpuViewport(
        const InstrumentViewportRequest& Request,
        InstrumentViewportResult&        OutResult);

    // Offline validation / screenshot helper awaiting the latest timeline tick and copying RGBA8 to host memory
    [[nodiscard]] bool ReadbackLatestTargetRgba8(
        std::vector<uint8_t>& OutRgba8,
        uint32_t&             OutWidthPx,
        uint32_t&             OutHeightPx);

private:
    struct GraphicsProgramHandles
    {
        VkShaderModule VertexModule   = VK_NULL_HANDLE;
        VkShaderModule FragmentModule = VK_NULL_HANDLE;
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
        VkFramebuffer       Framebuffer     = VK_NULL_HANDLE;
        uint64_t            TimelineSignal  = 0ull;
        uint64_t            RetireAfterTick = 0ull;
    };

    [[nodiscard]] bool UploadCharacterSheetTexture();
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

    VulkanInterchange*                   DeviceInterchange          = nullptr;
    CharacterDistanceSheet               CharacterSheet             {};
    DeviceImageResource                  CharacterSheetImage        {};
    DeviceImageResource                  FallbackWorldColorImage    {};
    DeviceImageResource                  FallbackSceneDepthImage    {};
    VkSampler                            LinearClampSampler         = VK_NULL_HANDLE;
    VkSampler                            NearestDepthSampler        = VK_NULL_HANDLE;
    VkRenderPass                         TargetRenderFormat         = VK_NULL_HANDLE;
    VkRenderPass                         ClearRenderFormat          = VK_NULL_HANDLE;
    VkDescriptorSetLayout                SharedDescriptorLayout     = VK_NULL_HANDLE;
    VkPipelineLayout                     SharedProgramLayout        = VK_NULL_HANDLE;
    GraphicsProgramHandles               WorldBlitProgram           {};
    GraphicsProgramHandles               InstrumentQuadProgram      {};
    DeviceImageResource                  ActiveColorTarget          {};
    VkFramebuffer                        ActiveTargetFramebuffer    = VK_NULL_HANDLE;
    DeviceBufferResource                 OfflineReadbackStaging     {};
    std::array<AsyncRingSlot, kAsyncRingSlots> RingSlots            {};
    std::vector<RetiredTargetEntry>      RetiredTargets             {};
    std::size_t                          RingCursor                 = 0u;
    uint64_t                             DispatchOrdinal            = 0ull;
    uint64_t                             TargetGeneration           = 0ull;
    uint64_t                             LatestSubmittedSignal      = 0ull;
    bool                                 Ready                      = false;
};

} // namespace Frontier::GeometricRaster::VehicleInstrument
