/*========================================================================================================================================
                                                   SURFACECANVASRASTERIZATION.CPP
========================================================================================================================================*/
// 🧩 Implementation of post-world Vulkan 1.2/1.3 instanced GPU rasterizer for 3D planar surfaces and 2D viewport overlays

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/GeometricRaster/SurfaceCanvas/SurfaceCanvasRasterization.h"

#include "Engine/Constants/MathConstants.h"
#include "Engine/Mathematics/CoordinateSpace.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstring>

namespace Frontier::GeometricRaster::SurfaceCanvas
{

namespace
{

struct alignas(16) GpuSurfaceBlockStd140
{
    float OriginWidth[4]    {};
    float RightHeight[4]    {};
    float UpLuminance[4]    {};
    float SurfaceControl[4] {};
};
static_assert(sizeof(GpuSurfaceBlockStd140) == 64u, "GpuSurfaceBlockStd140 must equal 64 bytes.");

struct alignas(16) GpuCanvasUniformStd140
{
    float                 CamOriginTanX[4]       {};
    float                 CamRightTanY[4]        {};
    float                 CamUpNearZ[4]          {};
    float                 CamForwardFarZ[4]      {};
    float                 ViewportSheetExtent[4] {};
    float                 DepthOcclusionRange[4] {};
    GpuSurfaceBlockStd140 Surfaces[kMaxPlanarSurfaces] {};
};
static_assert(sizeof(GpuCanvasUniformStd140) == 608u, "GpuCanvasUniformStd140 must equal 608 bytes.");

void DestroyProgramHandles(VkDevice DeviceHandle, auto& Handles) noexcept
{
    if (DeviceHandle == VK_NULL_HANDLE)
    {
        return;
    }
    if (Handles.ProgramHandle != VK_NULL_HANDLE)
    {
        vkDestroyPipeline(DeviceHandle, Handles.ProgramHandle, nullptr);
        Handles.ProgramHandle = VK_NULL_HANDLE;
    }
    if (Handles.VertexBinary != VK_NULL_HANDLE)
    {
        vkDestroyShaderModule(DeviceHandle, Handles.VertexBinary, nullptr);
        Handles.VertexBinary = VK_NULL_HANDLE;
    }
    if (Handles.FragmentBinary != VK_NULL_HANDLE)
    {
        vkDestroyShaderModule(DeviceHandle, Handles.FragmentBinary, nullptr);
        Handles.FragmentBinary = VK_NULL_HANDLE;
    }
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                   CAMERA BASIS BUILDER
//------------------------------------------------------------------------------------------------------------------------

SurfaceCameraBasis ConstructSurfaceCameraFromLookAt(
    const Mathematics::Axis3D& CameraOrigin,
    const Mathematics::Axis3D& TargetPoint,
    const Mathematics::Axis3D& WorldUpAxis,
    float                      VerticalFovRadians,
    float                      AspectRatio,
    float                      NearClipMeters,
    float                      FarClipMeters) noexcept
{
    SurfaceCameraBasis Basis {};
    Basis.Origin = CameraOrigin;
    Mathematics::EvaluateOrthonormalCameraBasis(
        CameraOrigin,
        TargetPoint,
        WorldUpAxis,
        Basis.Right,
        Basis.Up,
        Basis.Forward);
    Basis.VerticalFovDeg = VerticalFovRadians * Constants::RadToDegFloat;
    Basis.AspectRatio    = std::max(0.1f, AspectRatio);
    Basis.NearClipMeters = std::max(0.02f, NearClipMeters);
    Basis.FarClipMeters  = std::max(Basis.NearClipMeters + 10.0f, FarClipMeters);
    return Basis;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                      LIFECYCLE
//------------------------------------------------------------------------------------------------------------------------

SurfaceCanvasRasterization::~SurfaceCanvasRasterization()
{
    TeardownRasterizer();
}

bool SurfaceCanvasRasterization::InitializeRasterizer(
    VulkanInterchange*           BoundDevice,
    const std::filesystem::path& RepositoryRootPath,
    const std::filesystem::path& CompiledShaderDirectory)
{
    TeardownRasterizer();
    if (BoundDevice == nullptr || !BoundDevice->Ready())
    {
        return false;
    }
    DeviceInterchange = BoundDevice;
    VkDevice DeviceHandle = DeviceInterchange->AccessDevice();

    if (!TypefaceSheet.ConstructSheet(RepositoryRootPath))
    {
        TeardownRasterizer();
        return false;
    }

    if (!UploadTypefaceSheetTexture() || !UploadFallbackTextures())
    {
        TeardownRasterizer();
        return false;
    }

    VkAttachmentDescription ColorAttachment {};
    ColorAttachment.format         = VK_FORMAT_R8G8B8A8_UNORM;
    ColorAttachment.samples        = VK_SAMPLE_COUNT_1_BIT;
    ColorAttachment.loadOp         = VK_ATTACHMENT_LOAD_OP_DONT_CARE;
    ColorAttachment.storeOp        = VK_ATTACHMENT_STORE_OP_STORE;
    ColorAttachment.stencilLoadOp  = VK_ATTACHMENT_LOAD_OP_DONT_CARE;
    ColorAttachment.stencilStoreOp = VK_ATTACHMENT_STORE_OP_DONT_CARE;
    ColorAttachment.initialLayout  = VK_IMAGE_LAYOUT_UNDEFINED;
    ColorAttachment.finalLayout    = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL;

    VkAttachmentReference ColorRef { 0u, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL };

    VkSubpassDescription SubpassSpec {};
    SubpassSpec.pipelineBindPoint    = VK_PIPELINE_BIND_POINT_GRAPHICS;
    SubpassSpec.colorAttachmentCount = 1u;
    SubpassSpec.pColorAttachments    = &ColorRef;

    std::array<VkSubpassDependency, 2u> Dependencies {};
    Dependencies[0].srcSubpass      = VK_SUBPASS_EXTERNAL;
    Dependencies[0].dstSubpass      = 0u;
    Dependencies[0].srcStageMask    = VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT | VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT | VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT;
    Dependencies[0].dstStageMask    = VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT | VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT;
    Dependencies[0].srcAccessMask   = VK_ACCESS_SHADER_WRITE_BIT | VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT;
    Dependencies[0].dstAccessMask   = VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT | VK_ACCESS_SHADER_READ_BIT;
    Dependencies[0].dependencyFlags = VK_DEPENDENCY_BY_REGION_BIT;

    Dependencies[1].srcSubpass      = 0u;
    Dependencies[1].dstSubpass      = VK_SUBPASS_EXTERNAL;
    Dependencies[1].srcStageMask    = VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT;
    Dependencies[1].dstStageMask    = VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT | VK_PIPELINE_STAGE_TRANSFER_BIT;
    Dependencies[1].srcAccessMask   = VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT;
    Dependencies[1].dstAccessMask   = VK_ACCESS_SHADER_READ_BIT | VK_ACCESS_TRANSFER_READ_BIT;
    Dependencies[1].dependencyFlags = VK_DEPENDENCY_BY_REGION_BIT;

    VkRenderPassCreateInfo RenderFormatSpec {};
    RenderFormatSpec.sType           = VK_STRUCTURE_TYPE_RENDER_PASS_CREATE_INFO;
    RenderFormatSpec.attachmentCount = 1u;
    RenderFormatSpec.pAttachments    = &ColorAttachment;
    RenderFormatSpec.subpassCount    = 1u;
    RenderFormatSpec.pSubpasses      = &SubpassSpec;
    RenderFormatSpec.dependencyCount = static_cast<uint32_t>(Dependencies.size());
    RenderFormatSpec.pDependencies   = Dependencies.data();
    if (vkCreateRenderPass(DeviceHandle, &RenderFormatSpec, nullptr, &TargetRenderFormat) != VK_SUCCESS)
    {
        TeardownRasterizer();
        return false;
    }

    ColorAttachment.loadOp = VK_ATTACHMENT_LOAD_OP_CLEAR;
    if (vkCreateRenderPass(DeviceHandle, &RenderFormatSpec, nullptr, &ClearRenderFormat) != VK_SUCCESS)
    {
        TeardownRasterizer();
        return false;
    }

    const VkShaderStageFlags AllGfxStages = VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT;
    const std::array<VkDescriptorSetLayoutBinding, 5u> LayoutSlots {{
        { 0u, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER,         1u, AllGfxStages, nullptr },
        { 1u, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER,         1u, AllGfxStages, nullptr },
        { 2u, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, 1u, VK_SHADER_STAGE_FRAGMENT_BIT, nullptr },
        { 3u, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, 1u, VK_SHADER_STAGE_FRAGMENT_BIT, nullptr },
        { 4u, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, 1u, VK_SHADER_STAGE_FRAGMENT_BIT, nullptr },
    }};

    VkDescriptorSetLayoutCreateInfo SetLayoutSpec {};
    SetLayoutSpec.sType        = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO;
    SetLayoutSpec.bindingCount = static_cast<uint32_t>(LayoutSlots.size());
    SetLayoutSpec.pBindings    = LayoutSlots.data();
    if (vkCreateDescriptorSetLayout(DeviceHandle, &SetLayoutSpec, nullptr, &SharedDescriptorLayout) != VK_SUCCESS)
    {
        TeardownRasterizer();
        return false;
    }

    VkPipelineLayoutCreateInfo ProgramLayoutSpec {};
    ProgramLayoutSpec.sType          = VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO;
    ProgramLayoutSpec.setLayoutCount = 1u;
    ProgramLayoutSpec.pSetLayouts    = &SharedDescriptorLayout;
    if (vkCreatePipelineLayout(DeviceHandle, &ProgramLayoutSpec, nullptr, &SharedProgramLayout) != VK_SUCCESS)
    {
        TeardownRasterizer();
        return false;
    }

    {
        VkSamplerCreateInfo LinearSpec {};
        LinearSpec.sType        = VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO;
        LinearSpec.magFilter    = VK_FILTER_LINEAR;
        LinearSpec.minFilter    = VK_FILTER_LINEAR;
        LinearSpec.mipmapMode   = VK_SAMPLER_MIPMAP_MODE_NEAREST;
        LinearSpec.addressModeU = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE;
        LinearSpec.addressModeV = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE;
        LinearSpec.addressModeW = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE;
        LinearSpec.maxLod       = 1.0f;
        if (vkCreateSampler(DeviceHandle, &LinearSpec, nullptr, &LinearClampSampler) != VK_SUCCESS)
        {
            TeardownRasterizer();
            return false;
        }

        VkSamplerCreateInfo NearestSpec = LinearSpec;
        NearestSpec.magFilter = VK_FILTER_NEAREST;
        NearestSpec.minFilter = VK_FILTER_NEAREST;
        if (vkCreateSampler(DeviceHandle, &NearestSpec, nullptr, &NearestDepthSampler) != VK_SUCCESS)
        {
            TeardownRasterizer();
            return false;
        }
    }

    const auto BlitVertSpv = CompiledShaderDirectory / "SurfaceCanvasBlit.vert.spv";
    const auto BlitFragSpv = CompiledShaderDirectory / "SurfaceCanvasBlit.frag.spv";
    const auto QuadVertSpv = CompiledShaderDirectory / "SurfaceCanvasRasterization.vert.spv";
    const auto QuadFragSpv = CompiledShaderDirectory / "SurfaceCanvasRasterization.frag.spv";

    if (!ConstructGraphicsProgram(BlitVertSpv, "BlitVertexEntry", BlitFragSpv, "BlitFragmentEntry", false, WorldBlitProgram) ||
        !ConstructGraphicsProgram(QuadVertSpv, "SurfaceQuadVertexEntry", QuadFragSpv, "SurfaceQuadFragmentEntry", true, SurfaceQuadProgram))
    {
        TeardownRasterizer();
        return false;
    }

    const std::array<VkDescriptorPoolSize, 3u> AllocatorCapacities {{
        { VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER,         8u  },
        { VK_DESCRIPTOR_TYPE_STORAGE_BUFFER,         8u  },
        { VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, 24u },
    }};
    VkDescriptorPoolCreateInfo AllocatorSpec {};
    AllocatorSpec.sType         = VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO;
    AllocatorSpec.maxSets       = 8u;
    AllocatorSpec.poolSizeCount = static_cast<uint32_t>(AllocatorCapacities.size());
    AllocatorSpec.pPoolSizes    = AllocatorCapacities.data();

    for (AsyncRingSlot& Slot : RingSlots)
    {
        if (vkCreateDescriptorPool(DeviceHandle, &AllocatorSpec, nullptr, &Slot.DescriptorAllocator) != VK_SUCCESS)
        {
            TeardownRasterizer();
            return false;
        }
        Slot.UniformBuffer = DeviceInterchange->AllocateBuffer(
            sizeof(GpuCanvasUniformStd140),
            VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT,
            VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT);
        Slot.QuadBuffer = DeviceInterchange->AllocateBuffer(
            static_cast<uint64_t>(kMaxSurfaceQuads) * sizeof(GpuSurfaceQuad64),
            VK_BUFFER_USAGE_STORAGE_BUFFER_BIT,
            VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT);
        if (Slot.UniformBuffer.HostAddress == nullptr || Slot.QuadBuffer.HostAddress == nullptr)
        {
            TeardownRasterizer();
            return false;
        }
    }

    RingCursor            = 0u;
    DispatchOrdinal       = 0ull;
    TargetGeneration      = 0ull;
    LatestSubmittedSignal = 0ull;
    Ready                 = true;
    return true;
}

void SurfaceCanvasRasterization::TeardownRasterizer() noexcept
{
    Ready = false;
    if (DeviceInterchange == nullptr || !DeviceInterchange->Ready())
    {
        DeviceInterchange = nullptr;
        return;
    }

    VkDevice DeviceHandle = DeviceInterchange->AccessDevice();
    for (std::size_t Idx = 0u; Idx < RingSlots.size(); ++Idx)
    {
        RetireRingSlot(Idx, true);
    }
    if (LatestSubmittedSignal != 0ull)
    {
        (void)DeviceInterchange->AwaitTimelineTick(LatestSubmittedSignal, 180000000000ull);
        LatestSubmittedSignal = 0ull;
    }
    ReapRetiredTargets(true);

    if (ActiveTargetFramebuffer != VK_NULL_HANDLE)
    {
        vkDestroyFramebuffer(DeviceHandle, ActiveTargetFramebuffer, nullptr);
        ActiveTargetFramebuffer = VK_NULL_HANDLE;
    }
    DeviceInterchange->ReleaseImage2D(ActiveColorTarget);
    DeviceInterchange->ReleasePooledMemoryPool(ActiveTargetAllocation);
    DeviceInterchange->ReleaseBuffer(OfflineReadbackStaging);

    for (AsyncRingSlot& Slot : RingSlots)
    {
        DeviceInterchange->ReleaseBuffer(Slot.UniformBuffer);
        DeviceInterchange->ReleaseBuffer(Slot.QuadBuffer);
        if (Slot.DescriptorAllocator != VK_NULL_HANDLE)
        {
            vkDestroyDescriptorPool(DeviceHandle, Slot.DescriptorAllocator, nullptr);
            Slot.DescriptorAllocator = VK_NULL_HANDLE;
        }
    }

    DestroyProgramHandles(DeviceHandle, WorldBlitProgram);
    DestroyProgramHandles(DeviceHandle, SurfaceQuadProgram);

    if (SharedProgramLayout != VK_NULL_HANDLE)
    {
        vkDestroyPipelineLayout(DeviceHandle, SharedProgramLayout, nullptr);
        SharedProgramLayout = VK_NULL_HANDLE;
    }
    if (SharedDescriptorLayout != VK_NULL_HANDLE)
    {
        vkDestroyDescriptorSetLayout(DeviceHandle, SharedDescriptorLayout, nullptr);
        SharedDescriptorLayout = VK_NULL_HANDLE;
    }
    if (ClearRenderFormat != VK_NULL_HANDLE)
    {
        vkDestroyRenderPass(DeviceHandle, ClearRenderFormat, nullptr);
        ClearRenderFormat = VK_NULL_HANDLE;
    }
    if (TargetRenderFormat != VK_NULL_HANDLE)
    {
        vkDestroyRenderPass(DeviceHandle, TargetRenderFormat, nullptr);
        TargetRenderFormat = VK_NULL_HANDLE;
    }
    if (LinearClampSampler != VK_NULL_HANDLE)
    {
        vkDestroySampler(DeviceHandle, LinearClampSampler, nullptr);
        LinearClampSampler = VK_NULL_HANDLE;
    }
    if (NearestDepthSampler != VK_NULL_HANDLE)
    {
        vkDestroySampler(DeviceHandle, NearestDepthSampler, nullptr);
        NearestDepthSampler = VK_NULL_HANDLE;
    }

    DeviceInterchange->ReleaseImage2D(TypefaceSheetImage);
    DeviceInterchange->ReleaseImage2D(FallbackWorldColorImage);
    DeviceInterchange->ReleaseImage2D(FallbackSceneDepthImage);
    DeviceInterchange = nullptr;
}

//------------------------------------------------------------------------------------------------------------------------
//                                           TEXTURE UPLOAD & GRAPHICS PROGRAMS
//------------------------------------------------------------------------------------------------------------------------

bool SurfaceCanvasRasterization::UploadTypefaceSheetTexture()
{
    const uint32_t W        = TypefaceSheet.QueryWidthPx();
    const uint32_t H        = TypefaceSheet.QueryHeightPx();
    const uint64_t ByteSize = TypefaceSheet.QueryTexelByteSize();
    if (W == 0u || H == 0u || ByteSize == 0ull)
    {
        return false;
    }

    TypefaceSheetImage = DeviceInterchange->AllocateImage2D(
        W,
        H,
        VK_FORMAT_R8_UNORM,
        VK_IMAGE_USAGE_TRANSFER_DST_BIT | VK_IMAGE_USAGE_SAMPLED_BIT,
        VK_IMAGE_ASPECT_COLOR_BIT);
    if (TypefaceSheetImage.ViewHandle == VK_NULL_HANDLE)
    {
        return false;
    }

    DeviceBufferResource Staging = DeviceInterchange->AllocateBuffer(
        ByteSize,
        VK_BUFFER_USAGE_TRANSFER_SRC_BIT,
        VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT);
    if (Staging.HostAddress == nullptr)
    {
        return false;
    }
    std::memcpy(Staging.HostAddress, TypefaceSheet.InspectTexelsR8(), static_cast<std::size_t>(ByteSize));

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    if (Cmd == VK_NULL_HANDLE)
    {
        DeviceInterchange->ReleaseBuffer(Staging);
        return false;
    }

    VkImageMemoryBarrier ToDst {};
    ToDst.sType                       = VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER;
    ToDst.oldLayout                   = VK_IMAGE_LAYOUT_UNDEFINED;
    ToDst.newLayout                   = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL;
    ToDst.srcQueueFamilyIndex         = VK_QUEUE_FAMILY_IGNORED;
    ToDst.dstQueueFamilyIndex         = VK_QUEUE_FAMILY_IGNORED;
    ToDst.image                       = TypefaceSheetImage.ImageHandle;
    ToDst.subresourceRange.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
    ToDst.subresourceRange.levelCount = 1u;
    ToDst.subresourceRange.layerCount = 1u;
    ToDst.dstAccessMask               = VK_ACCESS_TRANSFER_WRITE_BIT;
    vkCmdPipelineBarrier(Cmd, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT, 0u, 0u, nullptr, 0u, nullptr, 1u, &ToDst);

    VkBufferImageCopy CopyRegion {};
    CopyRegion.imageSubresource.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
    CopyRegion.imageSubresource.layerCount = 1u;
    CopyRegion.imageExtent                 = { W, H, 1u };
    vkCmdCopyBufferToImage(Cmd, Staging.BufferHandle, TypefaceSheetImage.ImageHandle, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, 1u, &CopyRegion);

    VkImageMemoryBarrier ToSampled = ToDst;
    ToSampled.oldLayout     = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL;
    ToSampled.newLayout     = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL;
    ToSampled.srcAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT;
    ToSampled.dstAccessMask = VK_ACCESS_SHADER_READ_BIT;
    vkCmdPipelineBarrier(Cmd, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, 0u, 0u, nullptr, 0u, nullptr, 1u, &ToSampled);

    const uint64_t Tick = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
    (void)DeviceInterchange->AwaitTimelineTick(Tick, 180000000000ull);
    DeviceInterchange->FreeCommandBuffer(Cmd);
    DeviceInterchange->ReleaseBuffer(Staging);
    return true;
}

bool SurfaceCanvasRasterization::UploadFallbackTextures()
{
    FallbackWorldColorImage = DeviceInterchange->AllocateImage2D(
        1u, 1u, VK_FORMAT_R8G8B8A8_UNORM,
        VK_IMAGE_USAGE_TRANSFER_DST_BIT | VK_IMAGE_USAGE_SAMPLED_BIT,
        VK_IMAGE_ASPECT_COLOR_BIT);
    FallbackSceneDepthImage = DeviceInterchange->AllocateImage2D(
        1u, 1u, VK_FORMAT_R32_SFLOAT,
        VK_IMAGE_USAGE_TRANSFER_DST_BIT | VK_IMAGE_USAGE_SAMPLED_BIT,
        VK_IMAGE_ASPECT_COLOR_BIT);
    if (FallbackWorldColorImage.ViewHandle == VK_NULL_HANDLE || FallbackSceneDepthImage.ViewHandle == VK_NULL_HANDLE)
    {
        return false;
    }

    DeviceBufferResource Staging = DeviceInterchange->AllocateBuffer(
        16ull,
        VK_BUFFER_USAGE_TRANSFER_SRC_BIT,
        VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT);
    if (Staging.HostAddress == nullptr)
    {
        return false;
    }
    const uint32_t DarkPixelRgba8 = 0xFF18100Cu;
    const float    FarRevZ        = 0.0f;
    std::memcpy(Staging.HostAddress, &DarkPixelRgba8, sizeof(uint32_t));
    std::memcpy(static_cast<uint8_t*>(Staging.HostAddress) + 4u, &FarRevZ, sizeof(float));

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    if (Cmd == VK_NULL_HANDLE)
    {
        DeviceInterchange->ReleaseBuffer(Staging);
        return false;
    }

    std::array<VkImageMemoryBarrier, 2u> ToDst {};
    for (uint32_t Idx = 0u; Idx < 2u; ++Idx)
    {
        ToDst[Idx].sType                       = VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER;
        ToDst[Idx].oldLayout                   = VK_IMAGE_LAYOUT_UNDEFINED;
        ToDst[Idx].newLayout                   = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL;
        ToDst[Idx].srcQueueFamilyIndex         = VK_QUEUE_FAMILY_IGNORED;
        ToDst[Idx].dstQueueFamilyIndex         = VK_QUEUE_FAMILY_IGNORED;
        ToDst[Idx].image                       = (Idx == 0u) ? FallbackWorldColorImage.ImageHandle : FallbackSceneDepthImage.ImageHandle;
        ToDst[Idx].subresourceRange.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
        ToDst[Idx].subresourceRange.levelCount = 1u;
        ToDst[Idx].subresourceRange.layerCount = 1u;
        ToDst[Idx].dstAccessMask               = VK_ACCESS_TRANSFER_WRITE_BIT;
    }
    vkCmdPipelineBarrier(Cmd, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT, 0u, 0u, nullptr, 0u, nullptr, 2u, ToDst.data());

    VkBufferImageCopy CopyColor {};
    CopyColor.bufferOffset                = 0ull;
    CopyColor.imageSubresource.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
    CopyColor.imageSubresource.layerCount = 1u;
    CopyColor.imageExtent                 = { 1u, 1u, 1u };
    vkCmdCopyBufferToImage(Cmd, Staging.BufferHandle, FallbackWorldColorImage.ImageHandle, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, 1u, &CopyColor);

    VkBufferImageCopy CopyDepth = CopyColor;
    CopyDepth.bufferOffset = 4ull;
    vkCmdCopyBufferToImage(Cmd, Staging.BufferHandle, FallbackSceneDepthImage.ImageHandle, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, 1u, &CopyDepth);

    auto ToSampled = ToDst;
    for (uint32_t Idx = 0u; Idx < 2u; ++Idx)
    {
        ToSampled[Idx].oldLayout     = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL;
        ToSampled[Idx].newLayout     = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL;
        ToSampled[Idx].srcAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT;
        ToSampled[Idx].dstAccessMask = VK_ACCESS_SHADER_READ_BIT;
    }
    vkCmdPipelineBarrier(Cmd, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, 0u, 0u, nullptr, 0u, nullptr, 2u, ToSampled.data());

    const uint64_t Tick = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
    (void)DeviceInterchange->AwaitTimelineTick(Tick, 180000000000ull);
    DeviceInterchange->FreeCommandBuffer(Cmd);
    DeviceInterchange->ReleaseBuffer(Staging);
    return true;
}

bool SurfaceCanvasRasterization::ConstructGraphicsProgram(
    const std::filesystem::path& VertexSpirvPath,
    const char*                  VertexEntryName,
    const std::filesystem::path& FragmentSpirvPath,
    const char*                  FragmentEntryName,
    bool                         EnablePremultipliedBlend,
    GraphicsProgramHandles&      OutProgram)
{
    VkDevice DeviceHandle = DeviceInterchange->AccessDevice();
    OutProgram.VertexBinary   = DeviceInterchange->LoadShaderBinary(VertexSpirvPath);
    OutProgram.FragmentBinary = DeviceInterchange->LoadShaderBinary(FragmentSpirvPath);
    if (OutProgram.VertexBinary == VK_NULL_HANDLE || OutProgram.FragmentBinary == VK_NULL_HANDLE)
    {
        DestroyProgramHandles(DeviceHandle, OutProgram);
        return false;
    }

    std::array<VkPipelineShaderStageCreateInfo, 2u> ShaderEntries {};
    ShaderEntries[0].sType  = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO;
    ShaderEntries[0].stage  = VK_SHADER_STAGE_VERTEX_BIT;
    ShaderEntries[0].module = OutProgram.VertexBinary;
    ShaderEntries[0].pName  = VertexEntryName;

    ShaderEntries[1].sType  = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO;
    ShaderEntries[1].stage  = VK_SHADER_STAGE_FRAGMENT_BIT;
    ShaderEntries[1].module = OutProgram.FragmentBinary;
    ShaderEntries[1].pName  = FragmentEntryName;

    VkPipelineVertexInputStateCreateInfo VertexInput {};
    VertexInput.sType = VK_STRUCTURE_TYPE_PIPELINE_VERTEX_INPUT_STATE_CREATE_INFO;

    VkPipelineInputAssemblyStateCreateInfo InputList {};
    InputList.sType    = VK_STRUCTURE_TYPE_PIPELINE_INPUT_ASSEMBLY_STATE_CREATE_INFO;
    InputList.topology = VK_PRIMITIVE_TOPOLOGY_TRIANGLE_LIST;

    VkPipelineViewportStateCreateInfo ViewportSpec {};
    ViewportSpec.sType         = VK_STRUCTURE_TYPE_PIPELINE_VIEWPORT_STATE_CREATE_INFO;
    ViewportSpec.viewportCount = 1u;
    ViewportSpec.scissorCount  = 1u;

    VkPipelineRasterizationStateCreateInfo RasterSpec {};
    RasterSpec.sType       = VK_STRUCTURE_TYPE_PIPELINE_RASTERIZATION_STATE_CREATE_INFO;
    RasterSpec.polygonMode = VK_POLYGON_MODE_FILL;
    RasterSpec.cullMode    = VK_CULL_MODE_NONE;
    RasterSpec.frontFace   = VK_FRONT_FACE_COUNTER_CLOCKWISE;
    RasterSpec.lineWidth   = 1.0f;

    VkPipelineMultisampleStateCreateInfo MultisampleSpec {};
    MultisampleSpec.sType                = VK_STRUCTURE_TYPE_PIPELINE_MULTISAMPLE_STATE_CREATE_INFO;
    MultisampleSpec.rasterizationSamples = VK_SAMPLE_COUNT_1_BIT;

    VkPipelineColorBlendAttachmentState BlendAttachment {};
    BlendAttachment.colorWriteMask =
        VK_COLOR_COMPONENT_R_BIT | VK_COLOR_COMPONENT_G_BIT |
        VK_COLOR_COMPONENT_B_BIT | VK_COLOR_COMPONENT_A_BIT;
    if (EnablePremultipliedBlend)
    {
        BlendAttachment.blendEnable         = VK_TRUE;
        BlendAttachment.srcColorBlendFactor = VK_BLEND_FACTOR_ONE;
        BlendAttachment.dstColorBlendFactor = VK_BLEND_FACTOR_ONE_MINUS_SRC_ALPHA;
        BlendAttachment.colorBlendOp        = VK_BLEND_OP_ADD;
        BlendAttachment.srcAlphaBlendFactor = VK_BLEND_FACTOR_ONE;
        BlendAttachment.dstAlphaBlendFactor = VK_BLEND_FACTOR_ONE_MINUS_SRC_ALPHA;
        BlendAttachment.alphaBlendOp        = VK_BLEND_OP_ADD;
    }

    VkPipelineColorBlendStateCreateInfo BlendSpec {};
    BlendSpec.sType           = VK_STRUCTURE_TYPE_PIPELINE_COLOR_BLEND_STATE_CREATE_INFO;
    BlendSpec.attachmentCount = 1u;
    BlendSpec.pAttachments    = &BlendAttachment;

    const std::array<VkDynamicState, 2u> DynamicSlots { VK_DYNAMIC_STATE_VIEWPORT, VK_DYNAMIC_STATE_SCISSOR };
    VkPipelineDynamicStateCreateInfo DynamicSpec {};
    DynamicSpec.sType             = VK_STRUCTURE_TYPE_PIPELINE_DYNAMIC_STATE_CREATE_INFO;
    DynamicSpec.dynamicStateCount = static_cast<uint32_t>(DynamicSlots.size());
    DynamicSpec.pDynamicStates    = DynamicSlots.data();

    VkGraphicsPipelineCreateInfo ProgramSpec {};
    ProgramSpec.sType               = VK_STRUCTURE_TYPE_GRAPHICS_PIPELINE_CREATE_INFO;
    ProgramSpec.stageCount          = static_cast<uint32_t>(ShaderEntries.size());
    ProgramSpec.pStages             = ShaderEntries.data();
    ProgramSpec.pVertexInputState   = &VertexInput;
    ProgramSpec.pInputAssemblyState = &InputList;
    ProgramSpec.pViewportState      = &ViewportSpec;
    ProgramSpec.pRasterizationState = &RasterSpec;
    ProgramSpec.pMultisampleState   = &MultisampleSpec;
    ProgramSpec.pColorBlendState    = &BlendSpec;
    ProgramSpec.pDynamicState       = &DynamicSpec;
    ProgramSpec.layout              = SharedProgramLayout;
    ProgramSpec.renderPass          = TargetRenderFormat;
    ProgramSpec.subpass             = 0u;

    if (vkCreateGraphicsPipelines(
            DeviceHandle,
            DeviceInterchange->AccessSharedPipelineCache(),
            1u,
            &ProgramSpec,
            nullptr,
            &OutProgram.ProgramHandle) != VK_SUCCESS)
    {
        DestroyProgramHandles(DeviceHandle, OutProgram);
        return false;
    }
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                              RING RETIREMENT & TARGET ALLOCATION
//------------------------------------------------------------------------------------------------------------------------

void SurfaceCanvasRasterization::RetireRingSlot(std::size_t SlotIndex, bool WaitIfInFlight) noexcept
{
    if (DeviceInterchange == nullptr || !DeviceInterchange->Ready() || SlotIndex >= RingSlots.size())
    {
        return;
    }
    AsyncRingSlot& Slot = RingSlots[SlotIndex];
    if (Slot.CommandBuffer == VK_NULL_HANDLE)
    {
        return;
    }
    if (Slot.TimelineSignal != 0ull && !DeviceInterchange->QueryTimelineReached(Slot.TimelineSignal))
    {
        if (!WaitIfInFlight)
        {
            return;
        }
        (void)DeviceInterchange->AwaitTimelineTick(Slot.TimelineSignal, 180000000000ull);
    }
    DeviceInterchange->FreeCommandBuffer(Slot.CommandBuffer);
    Slot.CommandBuffer  = VK_NULL_HANDLE;
    Slot.TimelineSignal = 0ull;
}

void SurfaceCanvasRasterization::ReapRetiredTargets(bool DrainAll) noexcept
{
    if (DeviceInterchange == nullptr || !DeviceInterchange->Ready() || RetiredTargets.empty())
    {
        return;
    }
    VkDevice DeviceHandle = DeviceInterchange->AccessDevice();
    std::size_t WriteIdx = 0u;
    for (std::size_t ReadIdx = 0u; ReadIdx < RetiredTargets.size(); ++ReadIdx)
    {
        RetiredTargetEntry& Entry = RetiredTargets[ReadIdx];
        const bool TimelineDone = (Entry.TimelineSignal == 0ull) || DeviceInterchange->QueryTimelineReached(Entry.TimelineSignal);
        const bool GraceDone    = (DispatchOrdinal >= Entry.RetireAfterTick);
        if (DrainAll || (TimelineDone && GraceDone))
        {
            if (Entry.Framebuffer != VK_NULL_HANDLE)
            {
                vkDestroyFramebuffer(DeviceHandle, Entry.Framebuffer, nullptr);
            }
            DeviceInterchange->ReleaseImage2D(Entry.ColorImage);
            DeviceInterchange->ReleasePooledMemoryPool(Entry.BackingAllocation);
        }
        else
        {
            if (WriteIdx != ReadIdx)
            {
                RetiredTargets[WriteIdx] = Entry;
            }
            ++WriteIdx;
        }
    }
    RetiredTargets.resize(WriteIdx);
}

bool SurfaceCanvasRasterization::EnsureColorTarget(uint32_t WidthPx, uint32_t HeightPx)
{
    if (WidthPx == 0u || HeightPx == 0u)
    {
        return false;
    }
    if (ActiveColorTarget.ViewHandle != VK_NULL_HANDLE &&
        ActiveColorTarget.WidthPx == WidthPx &&
        ActiveColorTarget.HeightPx == HeightPx &&
        ActiveTargetFramebuffer != VK_NULL_HANDLE)
    {
        return true;
    }

    if (ActiveColorTarget.ImageHandle != VK_NULL_HANDLE || ActiveTargetFramebuffer != VK_NULL_HANDLE)
    {
        RetiredTargetEntry Retired {};
        Retired.ColorImage        = ActiveColorTarget;
        Retired.BackingAllocation = ActiveTargetAllocation;
        Retired.Framebuffer       = ActiveTargetFramebuffer;
        Retired.TimelineSignal    = LatestSubmittedSignal;
        Retired.RetireAfterTick   = DispatchOrdinal + 4ull;
        RetiredTargets.push_back(Retired);
        ActiveColorTarget       = {};
        ActiveTargetAllocation  = {};
        ActiveTargetFramebuffer = VK_NULL_HANDLE;
    }

    const std::array<PooledImage2DRequest, 1u> TargetRequests {{
        {
            &ActiveColorTarget,
            WidthPx,
            HeightPx,
            VK_FORMAT_R8G8B8A8_UNORM,
            VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_SAMPLED_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT,
            VK_IMAGE_ASPECT_COLOR_BIT,
            1u,
        },
    }};
    if (!DeviceInterchange->AllocateImage2DGroupPooled(TargetRequests, ActiveTargetAllocation) ||
        ActiveColorTarget.ViewHandle == VK_NULL_HANDLE)
    {
        DeviceInterchange->ReleaseImage2D(ActiveColorTarget);
        DeviceInterchange->ReleasePooledMemoryPool(ActiveTargetAllocation);
        return false;
    }

    VkFramebufferCreateInfo FbSpec {};
    FbSpec.sType           = VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO;
    FbSpec.renderPass      = TargetRenderFormat;
    FbSpec.attachmentCount = 1u;
    FbSpec.pAttachments    = &ActiveColorTarget.ViewHandle;
    FbSpec.width           = WidthPx;
    FbSpec.height          = HeightPx;
    FbSpec.layers          = 1u;
    if (vkCreateFramebuffer(DeviceInterchange->AccessDevice(), &FbSpec, nullptr, &ActiveTargetFramebuffer) != VK_SUCCESS)
    {
        DeviceInterchange->ReleaseImage2D(ActiveColorTarget);
        DeviceInterchange->ReleasePooledMemoryPool(ActiveTargetAllocation);
        return false;
    }

    ++TargetGeneration;
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                           PER-TICK INSTANCED GPU RASTERIZATION
//------------------------------------------------------------------------------------------------------------------------

bool SurfaceCanvasRasterization::RasterizeOntoGpuViewport(
    const SurfaceCanvasViewportRequest& Request,
    SurfaceCanvasViewportResult&        OutResult)
{
    OutResult = {};
    if (!Ready || DeviceInterchange == nullptr || !DeviceInterchange->Ready() ||
        Request.TargetWidthPx == 0u || Request.TargetHeightPx == 0u)
    {
        return false;
    }

    ++DispatchOrdinal;
    ReapRetiredTargets(false);

    if (!EnsureColorTarget(Request.TargetWidthPx, Request.TargetHeightPx))
    {
        return false;
    }

    const std::size_t SlotIdx = RingCursor;
    RingCursor = (RingCursor + 1u) % RingSlots.size();
    RetireRingSlot(SlotIdx, true);
    AsyncRingSlot& Slot = RingSlots[SlotIdx];

    const float Aspect   = static_cast<float>(Request.TargetWidthPx) / static_cast<float>(Request.TargetHeightPx);
    const float TanHalfY = std::tan(0.5f * std::clamp(Request.Camera.VerticalFovDeg, 10.0f, 150.0f) * Constants::DegToRadFloat);
    const float TanHalfX = TanHalfY * Aspect;

    GpuCanvasUniformStd140 Uniforms {};
    Uniforms.CamOriginTanX[0]       = Request.Camera.Origin.X;
    Uniforms.CamOriginTanX[1]       = Request.Camera.Origin.Y;
    Uniforms.CamOriginTanX[2]       = Request.Camera.Origin.Z;
    Uniforms.CamOriginTanX[3]       = std::max(1.0e-4f, TanHalfX);
    Uniforms.CamRightTanY[0]        = Request.Camera.Right.X;
    Uniforms.CamRightTanY[1]        = Request.Camera.Right.Y;
    Uniforms.CamRightTanY[2]        = Request.Camera.Right.Z;
    Uniforms.CamRightTanY[3]        = std::max(1.0e-4f, TanHalfY);
    Uniforms.CamUpNearZ[0]          = Request.Camera.Up.X;
    Uniforms.CamUpNearZ[1]          = Request.Camera.Up.Y;
    Uniforms.CamUpNearZ[2]          = Request.Camera.Up.Z;
    Uniforms.CamUpNearZ[3]          = std::max(0.02f, Request.Camera.NearClipMeters);
    Uniforms.CamForwardFarZ[0]      = Request.Camera.Forward.X;
    Uniforms.CamForwardFarZ[1]      = Request.Camera.Forward.Y;
    Uniforms.CamForwardFarZ[2]      = Request.Camera.Forward.Z;
    Uniforms.CamForwardFarZ[3]      = std::max(100.0f, Request.Camera.FarClipMeters);
    Uniforms.ViewportSheetExtent[0] = static_cast<float>(Request.TargetWidthPx);
    Uniforms.ViewportSheetExtent[1] = static_cast<float>(Request.TargetHeightPx);
    Uniforms.ViewportSheetExtent[2] = static_cast<float>(TypefaceSheet.QueryWidthPx());
    Uniforms.ViewportSheetExtent[3] = static_cast<float>(TypefaceSheet.QueryHeightPx());

    const bool UseSceneDepth = Request.DepthOcclusionReady && (Request.SceneDepthView != VK_NULL_HANDLE);
    Uniforms.DepthOcclusionRange[0] = std::max(0.02f, Request.DepthNearMeters);
    Uniforms.DepthOcclusionRange[1] = std::max(Uniforms.DepthOcclusionRange[0] + 10.0f, Request.DepthFarMeters);
    Uniforms.DepthOcclusionRange[2] = UseSceneDepth ? 1.0f : 0.0f;
    Uniforms.DepthOcclusionRange[3] = Request.ElapsedSeconds;

    for (std::size_t SIdx = 0u; SIdx < kMaxPlanarSurfaces; ++SIdx)
    {
        const PlanarSurfacePlane& Src = Request.Surfaces[SIdx];
        GpuSurfaceBlockStd140&    Dst = Uniforms.Surfaces[SIdx];
        Dst.OriginWidth[0]    = Src.OriginWorld.X;
        Dst.OriginWidth[1]    = Src.OriginWorld.Y;
        Dst.OriginWidth[2]    = Src.OriginWorld.Z;
        Dst.OriginWidth[3]    = std::max(1.0e-3f, Src.WidthMeters);
        Dst.RightHeight[0]    = Src.RightAxisWorld.X;
        Dst.RightHeight[1]    = Src.RightAxisWorld.Y;
        Dst.RightHeight[2]    = Src.RightAxisWorld.Z;
        Dst.RightHeight[3]    = std::max(1.0e-3f, Src.HeightMeters);
        Dst.UpLuminance[0]    = Src.UpAxisWorld.X;
        Dst.UpLuminance[1]    = Src.UpAxisWorld.Y;
        Dst.UpLuminance[2]    = Src.UpAxisWorld.Z;
        Dst.UpLuminance[3]    = std::max(0.1f, Src.LuminanceGain);
        Dst.SurfaceControl[0] = Src.DepthBiasMeters;
        Dst.SurfaceControl[1] = Src.SurfaceActive ? 1.0f : 0.0f;
        Dst.SurfaceControl[2] = Src.ScreenSpaceOverlay ? 1.0f : 0.0f;
        Dst.SurfaceControl[3] = Src.CollimatedOptical ? 1.0f : 0.0f;
    }
    std::memcpy(Slot.UniformBuffer.HostAddress, &Uniforms, sizeof(Uniforms));

    const uint32_t ClampedQuadCount = static_cast<uint32_t>(
        std::min<std::size_t>(Request.Quads.size(), kMaxSurfaceQuads));
    if (ClampedQuadCount > 0u)
    {
        std::memcpy(
            Slot.QuadBuffer.HostAddress,
            Request.Quads.data(),
            static_cast<std::size_t>(ClampedQuadCount) * sizeof(GpuSurfaceQuad64));
    }

    VkDevice DeviceHandle = DeviceInterchange->AccessDevice();
    vkResetDescriptorPool(DeviceHandle, Slot.DescriptorAllocator, 0u);

    VkDescriptorSet SharedSet = VK_NULL_HANDLE;
    VkDescriptorSetAllocateInfo AllocSpec {
        VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO,
        nullptr,
        Slot.DescriptorAllocator,
        1u,
        &SharedDescriptorLayout
    };
    if (vkAllocateDescriptorSets(DeviceHandle, &AllocSpec, &SharedSet) != VK_SUCCESS || SharedSet == VK_NULL_HANDLE)
    {
        return false;
    }

    const VkDescriptorBufferInfo UboSpec { Slot.UniformBuffer.BufferHandle, 0ull, sizeof(GpuCanvasUniformStd140) };
    const VkDescriptorBufferInfo QuadSpec {
        Slot.QuadBuffer.BufferHandle,
        0ull,
        std::max<uint64_t>(sizeof(GpuSurfaceQuad64), static_cast<uint64_t>(ClampedQuadCount) * sizeof(GpuSurfaceQuad64))
    };
    const VkDescriptorImageInfo SheetSpec {
        LinearClampSampler,
        TypefaceSheetImage.ViewHandle,
        VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL
    };
    const VkDescriptorImageInfo DepthSpec {
        NearestDepthSampler,
        UseSceneDepth ? Request.SceneDepthView : FallbackSceneDepthImage.ViewHandle,
        UseSceneDepth ? VK_IMAGE_LAYOUT_DEPTH_STENCIL_READ_ONLY_OPTIMAL : VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL
    };
    const bool WorldBackdropBound = (Request.WorldSourceView != VK_NULL_HANDLE);
    const VkDescriptorImageInfo WorldColorSpec {
        LinearClampSampler,
        WorldBackdropBound ? Request.WorldSourceView : FallbackWorldColorImage.ViewHandle,
        VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL
    };

    std::array<VkWriteDescriptorSet, 5u> Writes {};
    Writes[0] = { VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, nullptr, SharedSet, 0u, 0u, 1u, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, nullptr, &UboSpec, nullptr };
    Writes[1] = { VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, nullptr, SharedSet, 1u, 0u, 1u, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, nullptr, &QuadSpec, nullptr };
    Writes[2] = { VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, nullptr, SharedSet, 2u, 0u, 1u, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, &SheetSpec, nullptr, nullptr };
    Writes[3] = { VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, nullptr, SharedSet, 3u, 0u, 1u, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, &DepthSpec, nullptr, nullptr };
    Writes[4] = { VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, nullptr, SharedSet, 4u, 0u, 1u, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, &WorldColorSpec, nullptr, nullptr };
    vkUpdateDescriptorSets(DeviceHandle, static_cast<uint32_t>(Writes.size()), Writes.data(), 0u, nullptr);

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    if (Cmd == VK_NULL_HANDLE)
    {
        return false;
    }

    VkClearValue ClearColor {};
    ClearColor.color.float32[0] = 10.0f / 255.0f;
    ClearColor.color.float32[1] = 13.0f / 255.0f;
    ClearColor.color.float32[2] = 20.0f / 255.0f;
    ClearColor.color.float32[3] = 1.0f;

    VkRenderPassBeginInfo TargetBegin {};
    TargetBegin.sType             = VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO;
    TargetBegin.renderPass        = WorldBackdropBound ? TargetRenderFormat : ClearRenderFormat;
    TargetBegin.framebuffer       = ActiveTargetFramebuffer;
    TargetBegin.renderArea.extent = { Request.TargetWidthPx, Request.TargetHeightPx };
    TargetBegin.clearValueCount   = WorldBackdropBound ? 0u : 1u;
    TargetBegin.pClearValues      = WorldBackdropBound ? nullptr : &ClearColor;

    vkCmdBeginRenderPass(Cmd, &TargetBegin, VK_SUBPASS_CONTENTS_INLINE);

    const VkViewport Viewport { 0.0f, 0.0f, static_cast<float>(Request.TargetWidthPx), static_cast<float>(Request.TargetHeightPx), 0.0f, 1.0f };
    const VkRect2D   Scissor  { { 0, 0 }, { Request.TargetWidthPx, Request.TargetHeightPx } };
    vkCmdSetViewport(Cmd, 0u, 1u, &Viewport);
    vkCmdSetScissor(Cmd, 0u, 1u, &Scissor);

    vkCmdBindDescriptorSets(Cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, SharedProgramLayout, 0u, 1u, &SharedSet, 0u, nullptr);

    if (WorldBackdropBound)
    {
        vkCmdBindPipeline(Cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, WorldBlitProgram.ProgramHandle);
        vkCmdDraw(Cmd, 3u, 1u, 0u, 0u);
    }

    if (ClampedQuadCount > 0u)
    {
        vkCmdBindPipeline(Cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, SurfaceQuadProgram.ProgramHandle);
        vkCmdDraw(Cmd, 6u, ClampedQuadCount, 0u, 0u);
    }

    vkCmdEndRenderPass(Cmd);

    Slot.CommandBuffer    = Cmd;
    Slot.TimelineSignal   = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
    LatestSubmittedSignal = Slot.TimelineSignal;

    OutResult.ColorImageView  = ActiveColorTarget.ViewHandle;
    OutResult.ImageGeneration = TargetGeneration;
    OutResult.TimelineSignal  = Slot.TimelineSignal;
    OutResult.WidthPx         = Request.TargetWidthPx;
    OutResult.HeightPx        = Request.TargetHeightPx;
    OutResult.QuadCount       = ClampedQuadCount;
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                             OFFLINE VALIDATION READBACK
//------------------------------------------------------------------------------------------------------------------------

bool SurfaceCanvasRasterization::ReadbackLatestTargetRgba8(
    std::vector<uint8_t>& OutRgba8,
    uint32_t&             OutWidthPx,
    uint32_t&             OutHeightPx)
{
    OutRgba8.clear();
    OutWidthPx  = 0u;
    OutHeightPx = 0u;
    if (!Ready || DeviceInterchange == nullptr || ActiveColorTarget.ImageHandle == VK_NULL_HANDLE)
    {
        return false;
    }

    if (LatestSubmittedSignal != 0ull)
    {
        (void)DeviceInterchange->AwaitTimelineTick(LatestSubmittedSignal, 180000000000ull);
    }

    const uint32_t W         = ActiveColorTarget.WidthPx;
    const uint32_t H         = ActiveColorTarget.HeightPx;
    const uint64_t ByteCount = static_cast<uint64_t>(W) * H * 4ull;
    if (OfflineReadbackStaging.ByteCapacity < ByteCount)
    {
        DeviceInterchange->ReleaseBuffer(OfflineReadbackStaging);
        OfflineReadbackStaging = DeviceInterchange->AllocateBuffer(
            ByteCount,
            VK_BUFFER_USAGE_TRANSFER_DST_BIT,
            VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT,
            VK_MEMORY_PROPERTY_HOST_CACHED_BIT);
        if (OfflineReadbackStaging.HostAddress == nullptr)
        {
            return false;
        }
    }

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    if (Cmd == VK_NULL_HANDLE)
    {
        return false;
    }

    VkImageMemoryBarrier ToSrc {};
    ToSrc.sType                       = VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER;
    ToSrc.oldLayout                   = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL;
    ToSrc.newLayout                   = VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL;
    ToSrc.srcQueueFamilyIndex         = VK_QUEUE_FAMILY_IGNORED;
    ToSrc.dstQueueFamilyIndex         = VK_QUEUE_FAMILY_IGNORED;
    ToSrc.image                       = ActiveColorTarget.ImageHandle;
    ToSrc.subresourceRange.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
    ToSrc.subresourceRange.levelCount = 1u;
    ToSrc.subresourceRange.layerCount = 1u;
    ToSrc.srcAccessMask               = VK_ACCESS_SHADER_READ_BIT;
    ToSrc.dstAccessMask               = VK_ACCESS_TRANSFER_READ_BIT;
    vkCmdPipelineBarrier(Cmd, VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT, 0u, 0u, nullptr, 0u, nullptr, 1u, &ToSrc);

    VkBufferImageCopy Copy {};
    Copy.imageSubresource.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
    Copy.imageSubresource.layerCount = 1u;
    Copy.imageExtent                 = { W, H, 1u };
    vkCmdCopyImageToBuffer(Cmd, ActiveColorTarget.ImageHandle, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, OfflineReadbackStaging.BufferHandle, 1u, &Copy);

    VkImageMemoryBarrier Restore = ToSrc;
    Restore.oldLayout     = VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL;
    Restore.newLayout     = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL;
    Restore.srcAccessMask = VK_ACCESS_TRANSFER_READ_BIT;
    Restore.dstAccessMask = VK_ACCESS_SHADER_READ_BIT;
    vkCmdPipelineBarrier(Cmd, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, 0u, 0u, nullptr, 0u, nullptr, 1u, &Restore);

    const uint64_t ReadTick = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
    (void)DeviceInterchange->AwaitTimelineTick(ReadTick, 180000000000ull);
    DeviceInterchange->FreeCommandBuffer(Cmd);

    OutRgba8.resize(static_cast<std::size_t>(ByteCount));
    std::memcpy(OutRgba8.data(), OfflineReadbackStaging.HostAddress, static_cast<std::size_t>(ByteCount));
    OutWidthPx  = W;
    OutHeightPx = H;
    return true;
}

} // namespace Frontier::GeometricRaster::SurfaceCanvas
