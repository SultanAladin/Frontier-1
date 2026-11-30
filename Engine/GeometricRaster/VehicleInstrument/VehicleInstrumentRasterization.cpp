/*========================================================================================================================================
                                                 VEHICLEINSTRUMENTRASTERIZATION.CPP
========================================================================================================================================*/
// 🧩 Implementation of post-world Vulkan 1.2/1.3 instanced GPU rasterizer for vehicle HUD, Instrument Cluster, and HMI Tablet surfaces

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/GeometricRaster/VehicleInstrument/VehicleInstrumentRasterization.h"

#include "Engine/Constants/MathConstants.h"
#include "Engine/Mathematics/CoordinateSpace.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstring>

namespace Frontier::GeometricRaster::VehicleInstrument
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

struct alignas(16) GpuInstrumentUniformStd140
{
    float                 CamOriginTanX[4]       {};
    float                 CamRightTanY[4]        {};
    float                 CamUpNearZ[4]          {};
    float                 CamForwardFarZ[4]      {};
    float                 ViewportSheetExtent[4] {};
    float                 DepthOcclusionRange[4] {};
    GpuSurfaceBlockStd140 Surfaces[kMaxInstrumentSurfaces] {};
};
static_assert(sizeof(GpuInstrumentUniformStd140) == 352u, "GpuInstrumentUniformStd140 must equal 352 bytes.");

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
    if (Handles.VertexModule != VK_NULL_HANDLE)
    {
        vkDestroyShaderModule(DeviceHandle, Handles.VertexModule, nullptr);
        Handles.VertexModule = VK_NULL_HANDLE;
    }
    if (Handles.FragmentModule != VK_NULL_HANDLE)
    {
        vkDestroyShaderModule(DeviceHandle, Handles.FragmentModule, nullptr);
        Handles.FragmentModule = VK_NULL_HANDLE;
    }
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                      LIFECYCLE
//------------------------------------------------------------------------------------------------------------------------

VehicleInstrumentRasterization::~VehicleInstrumentRasterization()
{
    TeardownRasterizer();
}

bool VehicleInstrumentRasterization::InitializeRasterizer(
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

    if (!CharacterSheet.ConstructSheet(RepositoryRootPath))
    {
        TeardownRasterizer();
        return false;
    }

    if (!UploadCharacterSheetTexture() || !UploadFallbackTextures())
    {
        TeardownRasterizer();
        return false;
    }

    // Single color attachment render pass outputting SHADER_READ_ONLY_OPTIMAL for downstream presentation / gizmos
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

    VkSubpassDescription Subpass {};
    Subpass.pipelineBindPoint    = VK_PIPELINE_BIND_POINT_GRAPHICS;
    Subpass.colorAttachmentCount = 1u;
    Subpass.pColorAttachments    = &ColorRef;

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

    VkRenderPassCreateInfo RenderPassInfo {};
    RenderPassInfo.sType           = VK_STRUCTURE_TYPE_RENDER_PASS_CREATE_INFO;
    RenderPassInfo.attachmentCount = 1u;
    RenderPassInfo.pAttachments    = &ColorAttachment;
    RenderPassInfo.subpassCount    = 1u;
    RenderPassInfo.pSubpasses      = &Subpass;
    RenderPassInfo.dependencyCount = static_cast<uint32_t>(Dependencies.size());
    RenderPassInfo.pDependencies   = Dependencies.data();
    if (vkCreateRenderPass(DeviceHandle, &RenderPassInfo, nullptr, &TargetRenderFormat) != VK_SUCCESS)
    {
        TeardownRasterizer();
        return false;
    }

    // Compatible clear-backed render pass used when WorldSourceView == VK_NULL_HANDLE (eliminates fullscreen blit draw)
    ColorAttachment.loadOp = VK_ATTACHMENT_LOAD_OP_CLEAR;
    if (vkCreateRenderPass(DeviceHandle, &RenderPassInfo, nullptr, &ClearRenderFormat) != VK_SUCCESS)
    {
        TeardownRasterizer();
        return false;
    }

    // Unified 5-binding descriptor layout shared by WorldBlitProgram and InstrumentQuadProgram
    const VkShaderStageFlags AllGfxStages = VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT;
    const std::array<VkDescriptorSetLayoutBinding, 5u> LayoutBindings {{
        { 0u, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER,         1u, AllGfxStages, nullptr },
        { 1u, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER,         1u, AllGfxStages, nullptr },
        { 2u, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, 1u, VK_SHADER_STAGE_FRAGMENT_BIT, nullptr },
        { 3u, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, 1u, VK_SHADER_STAGE_FRAGMENT_BIT, nullptr },
        { 4u, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, 1u, VK_SHADER_STAGE_FRAGMENT_BIT, nullptr },
    }};

    VkDescriptorSetLayoutCreateInfo SetLayoutInfo {};
    SetLayoutInfo.sType        = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO;
    SetLayoutInfo.bindingCount = static_cast<uint32_t>(LayoutBindings.size());
    SetLayoutInfo.pBindings    = LayoutBindings.data();
    if (vkCreateDescriptorSetLayout(DeviceHandle, &SetLayoutInfo, nullptr, &SharedDescriptorLayout) != VK_SUCCESS)
    {
        TeardownRasterizer();
        return false;
    }

    VkPipelineLayoutCreateInfo PipeLayoutInfo {};
    PipeLayoutInfo.sType          = VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO;
    PipeLayoutInfo.setLayoutCount = 1u;
    PipeLayoutInfo.pSetLayouts    = &SharedDescriptorLayout;
    if (vkCreatePipelineLayout(DeviceHandle, &PipeLayoutInfo, nullptr, &SharedProgramLayout) != VK_SUCCESS)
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

    const auto BlitVertSpv = CompiledShaderDirectory / "VehicleInstrumentBlit.vert.spv";
    const auto BlitFragSpv = CompiledShaderDirectory / "VehicleInstrumentBlit.frag.spv";
    const auto QuadVertSpv = CompiledShaderDirectory / "VehicleInstrumentRasterization.vert.spv";
    const auto QuadFragSpv = CompiledShaderDirectory / "VehicleInstrumentRasterization.frag.spv";

    // Note: frontier_compile_slang_shader uses -fvk-use-entrypoint-name, preserving exact Slang entry names
    if (!ConstructGraphicsProgram(BlitVertSpv, "BlitVertexEntry", BlitFragSpv, "BlitFragmentEntry", false, WorldBlitProgram) ||
        !ConstructGraphicsProgram(QuadVertSpv, "InstrumentVertexEntry", QuadFragSpv, "InstrumentFragmentEntry", true, InstrumentQuadProgram))
    {
        TeardownRasterizer();
        return false;
    }

    const std::array<VkDescriptorPoolSize, 3u> PoolCapacities {{
        { VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER,         8u  },
        { VK_DESCRIPTOR_TYPE_STORAGE_BUFFER,         8u  },
        { VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, 24u },
    }};
    VkDescriptorPoolCreateInfo PoolInfo {};
    PoolInfo.sType         = VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO;
    PoolInfo.maxSets       = 8u;
    PoolInfo.poolSizeCount = static_cast<uint32_t>(PoolCapacities.size());
    PoolInfo.pPoolSizes    = PoolCapacities.data();

    for (AsyncRingSlot& Slot : RingSlots)
    {
        if (vkCreateDescriptorPool(DeviceHandle, &PoolInfo, nullptr, &Slot.DescriptorAllocator) != VK_SUCCESS)
        {
            TeardownRasterizer();
            return false;
        }
        Slot.UniformBuffer = DeviceInterchange->AllocateBuffer(
            sizeof(GpuInstrumentUniformStd140),
            VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT,
            VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT);
        Slot.QuadBuffer = DeviceInterchange->AllocateBuffer(
            static_cast<uint64_t>(kMaxInstrumentQuads) * sizeof(GpuInstrumentQuad64),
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

void VehicleInstrumentRasterization::TeardownRasterizer() noexcept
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
    DestroyProgramHandles(DeviceHandle, InstrumentQuadProgram);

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

    DeviceInterchange->ReleaseImage2D(CharacterSheetImage);
    DeviceInterchange->ReleaseImage2D(FallbackWorldColorImage);
    DeviceInterchange->ReleaseImage2D(FallbackSceneDepthImage);
    DeviceInterchange = nullptr;
}

//------------------------------------------------------------------------------------------------------------------------
//                                           TEXTURE UPLOAD & PIPELINE CONSTRUCTION
//------------------------------------------------------------------------------------------------------------------------

bool VehicleInstrumentRasterization::UploadCharacterSheetTexture()
{
    const uint32_t W = CharacterSheet.QueryWidthPx();
    const uint32_t H = CharacterSheet.QueryHeightPx();
    const uint64_t ByteSize = CharacterSheet.QueryTexelByteSize();
    if (W == 0u || H == 0u || ByteSize == 0ull)
    {
        return false;
    }

    CharacterSheetImage = DeviceInterchange->AllocateImage2D(
        W,
        H,
        VK_FORMAT_R8_UNORM,
        VK_IMAGE_USAGE_TRANSFER_DST_BIT | VK_IMAGE_USAGE_SAMPLED_BIT,
        VK_IMAGE_ASPECT_COLOR_BIT);
    if (CharacterSheetImage.ViewHandle == VK_NULL_HANDLE)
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
    std::memcpy(Staging.HostAddress, CharacterSheet.InspectTexelsR8(), static_cast<std::size_t>(ByteSize));

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    if (Cmd == VK_NULL_HANDLE)
    {
        DeviceInterchange->ReleaseBuffer(Staging);
        return false;
    }

    VkImageMemoryBarrier ToDst {};
    ToDst.sType                           = VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER;
    ToDst.oldLayout                       = VK_IMAGE_LAYOUT_UNDEFINED;
    ToDst.newLayout                       = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL;
    ToDst.srcQueueFamilyIndex             = VK_QUEUE_FAMILY_IGNORED;
    ToDst.dstQueueFamilyIndex             = VK_QUEUE_FAMILY_IGNORED;
    ToDst.image                           = CharacterSheetImage.ImageHandle;
    ToDst.subresourceRange.aspectMask     = VK_IMAGE_ASPECT_COLOR_BIT;
    ToDst.subresourceRange.levelCount     = 1u;
    ToDst.subresourceRange.layerCount     = 1u;
    ToDst.dstAccessMask                   = VK_ACCESS_TRANSFER_WRITE_BIT;
    vkCmdPipelineBarrier(Cmd, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT, 0u, 0u, nullptr, 0u, nullptr, 1u, &ToDst);

    VkBufferImageCopy CopyRegion {};
    CopyRegion.imageSubresource.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
    CopyRegion.imageSubresource.layerCount = 1u;
    CopyRegion.imageExtent                 = { W, H, 1u };
    vkCmdCopyBufferToImage(Cmd, Staging.BufferHandle, CharacterSheetImage.ImageHandle, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, 1u, &CopyRegion);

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

bool VehicleInstrumentRasterization::UploadFallbackTextures()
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

bool VehicleInstrumentRasterization::ConstructGraphicsProgram(
    const std::filesystem::path& VertexSpirvPath,
    const char*                  VertexEntryName,
    const std::filesystem::path& FragmentSpirvPath,
    const char*                  FragmentEntryName,
    bool                         EnablePremultipliedBlend,
    GraphicsProgramHandles&      OutProgram)
{
    VkDevice DeviceHandle = DeviceInterchange->AccessDevice();
    OutProgram.VertexModule   = DeviceInterchange->LoadShaderBinary(VertexSpirvPath);
    OutProgram.FragmentModule = DeviceInterchange->LoadShaderBinary(FragmentSpirvPath);
    if (OutProgram.VertexModule == VK_NULL_HANDLE || OutProgram.FragmentModule == VK_NULL_HANDLE)
    {
        DestroyProgramHandles(DeviceHandle, OutProgram);
        return false;
    }

    std::array<VkPipelineShaderStageCreateInfo, 2u> ShaderStages {};
    ShaderStages[0].sType  = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO;
    ShaderStages[0].stage  = VK_SHADER_STAGE_VERTEX_BIT;
    ShaderStages[0].module = OutProgram.VertexModule;
    ShaderStages[0].pName  = VertexEntryName;

    ShaderStages[1].sType  = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO;
    ShaderStages[1].stage  = VK_SHADER_STAGE_FRAGMENT_BIT;
    ShaderStages[1].module = OutProgram.FragmentModule;
    ShaderStages[1].pName  = FragmentEntryName;

    VkPipelineVertexInputStateCreateInfo VertexInput {};
    VertexInput.sType = VK_STRUCTURE_TYPE_PIPELINE_VERTEX_INPUT_STATE_CREATE_INFO;

    VkPipelineInputAssemblyStateCreateInfo InputAssembly {};
    InputAssembly.sType    = VK_STRUCTURE_TYPE_PIPELINE_INPUT_ASSEMBLY_STATE_CREATE_INFO;
    InputAssembly.topology = VK_PRIMITIVE_TOPOLOGY_TRIANGLE_LIST;

    VkPipelineViewportStateCreateInfo ViewportInfo {};
    ViewportInfo.sType         = VK_STRUCTURE_TYPE_PIPELINE_VIEWPORT_STATE_CREATE_INFO;
    ViewportInfo.viewportCount = 1u;
    ViewportInfo.scissorCount  = 1u;

    VkPipelineRasterizationStateCreateInfo RasterInfo {};
    RasterInfo.sType       = VK_STRUCTURE_TYPE_PIPELINE_RASTERIZATION_STATE_CREATE_INFO;
    RasterInfo.polygonMode = VK_POLYGON_MODE_FILL;
    RasterInfo.cullMode    = VK_CULL_MODE_NONE; // Fragment shader handles exact analytical surface normal orientation
    RasterInfo.frontFace   = VK_FRONT_FACE_COUNTER_CLOCKWISE;
    RasterInfo.lineWidth   = 1.0f;

    VkPipelineMultisampleStateCreateInfo Multisample {};
    Multisample.sType                = VK_STRUCTURE_TYPE_PIPELINE_MULTISAMPLE_STATE_CREATE_INFO;
    Multisample.rasterizationSamples = VK_SAMPLE_COUNT_1_BIT;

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

    VkPipelineColorBlendStateCreateInfo BlendInfo {};
    BlendInfo.sType           = VK_STRUCTURE_TYPE_PIPELINE_COLOR_BLEND_STATE_CREATE_INFO;
    BlendInfo.attachmentCount = 1u;
    BlendInfo.pAttachments    = &BlendAttachment;

    const std::array<VkDynamicState, 2u> DynamicStates { VK_DYNAMIC_STATE_VIEWPORT, VK_DYNAMIC_STATE_SCISSOR };
    VkPipelineDynamicStateCreateInfo DynamicInfo {};
    DynamicInfo.sType             = VK_STRUCTURE_TYPE_PIPELINE_DYNAMIC_STATE_CREATE_INFO;
    DynamicInfo.dynamicStateCount = static_cast<uint32_t>(DynamicStates.size());
    DynamicInfo.pDynamicStates    = DynamicStates.data();

    VkGraphicsPipelineCreateInfo PipeInfo {};
    PipeInfo.sType               = VK_STRUCTURE_TYPE_GRAPHICS_PIPELINE_CREATE_INFO;
    PipeInfo.stageCount          = static_cast<uint32_t>(ShaderStages.size());
    PipeInfo.pStages             = ShaderStages.data();
    PipeInfo.pVertexInputState   = &VertexInput;
    PipeInfo.pInputAssemblyState = &InputAssembly;
    PipeInfo.pViewportState      = &ViewportInfo;
    PipeInfo.pRasterizationState = &RasterInfo;
    PipeInfo.pMultisampleState   = &Multisample;
    PipeInfo.pColorBlendState    = &BlendInfo;
    PipeInfo.pDynamicState       = &DynamicInfo;
    PipeInfo.layout              = SharedProgramLayout;
    PipeInfo.renderPass          = TargetRenderFormat;
    PipeInfo.subpass             = 0u;

    if (vkCreateGraphicsPipelines(
            DeviceHandle,
            DeviceInterchange->AccessSharedPipelineCache(),
            1u,
            &PipeInfo,
            nullptr,
            &OutProgram.ProgramHandle) != VK_SUCCESS)
    {
        DestroyProgramHandles(DeviceHandle, OutProgram);
        return false;
    }
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                              RING RETIREMENT & TARGET MANAGEMENT
//------------------------------------------------------------------------------------------------------------------------

void VehicleInstrumentRasterization::RetireRingSlot(std::size_t SlotIndex, bool WaitIfInFlight) noexcept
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

void VehicleInstrumentRasterization::ReapRetiredTargets(bool DrainAll) noexcept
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

bool VehicleInstrumentRasterization::EnsureColorTarget(uint32_t WidthPx, uint32_t HeightPx)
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
        Retired.ColorImage      = ActiveColorTarget;
        Retired.Framebuffer     = ActiveTargetFramebuffer;
        Retired.TimelineSignal  = LatestSubmittedSignal;
        Retired.RetireAfterTick = DispatchOrdinal + 4ull;
        RetiredTargets.push_back(Retired);
        ActiveColorTarget       = {};
        ActiveTargetFramebuffer = VK_NULL_HANDLE;
    }

    ActiveColorTarget = DeviceInterchange->AllocateImage2D(
        WidthPx,
        HeightPx,
        VK_FORMAT_R8G8B8A8_UNORM,
        VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_SAMPLED_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT,
        VK_IMAGE_ASPECT_COLOR_BIT);
    if (ActiveColorTarget.ViewHandle == VK_NULL_HANDLE)
    {
        return false;
    }

    VkFramebufferCreateInfo FbInfo {};
    FbInfo.sType           = VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO;
    FbInfo.renderPass      = TargetRenderFormat;
    FbInfo.attachmentCount = 1u;
    FbInfo.pAttachments    = &ActiveColorTarget.ViewHandle;
    FbInfo.width           = WidthPx;
    FbInfo.height          = HeightPx;
    FbInfo.layers          = 1u;
    if (vkCreateFramebuffer(DeviceInterchange->AccessDevice(), &FbInfo, nullptr, &ActiveTargetFramebuffer) != VK_SUCCESS)
    {
        DeviceInterchange->ReleaseImage2D(ActiveColorTarget);
        return false;
    }

    ++TargetGeneration;
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                           PER-TICK INSTANCED GPU RASTERIZATION
//------------------------------------------------------------------------------------------------------------------------

bool VehicleInstrumentRasterization::RasterizeOntoGpuViewport(
    const InstrumentViewportRequest& Request,
    InstrumentViewportResult&        OutResult)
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

    Mathematics::Axis3D CamRight {};
    Mathematics::Axis3D CamUp {};
    Mathematics::Axis3D CamForward {};
    Mathematics::EvaluateOrthonormalCameraBasis(
        Request.Camera.CameraOrigin,
        Request.Camera.TargetPoint,
        Request.Camera.WorldUpAxis,
        CamRight,
        CamUp,
        CamForward);

    const float Aspect   = static_cast<float>(Request.TargetWidthPx) / static_cast<float>(Request.TargetHeightPx);
    const float TanHalfY = std::tan(0.5f * Request.Camera.VerticalFovRadians);
    const float TanHalfX = TanHalfY * Aspect;

    GpuInstrumentUniformStd140 Uniforms {};
    Uniforms.CamOriginTanX[0]       = Request.Camera.CameraOrigin.X;
    Uniforms.CamOriginTanX[1]       = Request.Camera.CameraOrigin.Y;
    Uniforms.CamOriginTanX[2]       = Request.Camera.CameraOrigin.Z;
    Uniforms.CamOriginTanX[3]       = std::max(1.0e-4f, TanHalfX);
    Uniforms.CamRightTanY[0]        = CamRight.X;
    Uniforms.CamRightTanY[1]        = CamRight.Y;
    Uniforms.CamRightTanY[2]        = CamRight.Z;
    Uniforms.CamRightTanY[3]        = std::max(1.0e-4f, TanHalfY);
    Uniforms.CamUpNearZ[0]          = CamUp.X;
    Uniforms.CamUpNearZ[1]          = CamUp.Y;
    Uniforms.CamUpNearZ[2]          = CamUp.Z;
    Uniforms.CamUpNearZ[3]          = std::max(0.02f, Request.Camera.NearClipMeters);
    Uniforms.CamForwardFarZ[0]      = CamForward.X;
    Uniforms.CamForwardFarZ[1]      = CamForward.Y;
    Uniforms.CamForwardFarZ[2]      = CamForward.Z;
    Uniforms.CamForwardFarZ[3]      = std::max(100.0f, Request.Camera.FarClipMeters);
    Uniforms.ViewportSheetExtent[0] = static_cast<float>(Request.TargetWidthPx);
    Uniforms.ViewportSheetExtent[1] = static_cast<float>(Request.TargetHeightPx);
    Uniforms.ViewportSheetExtent[2] = static_cast<float>(CharacterSheet.QueryWidthPx());
    Uniforms.ViewportSheetExtent[3] = static_cast<float>(CharacterSheet.QueryHeightPx());

    const bool UseSceneDepth = Request.DepthOcclusionReady && (Request.SceneDepthView != VK_NULL_HANDLE);
    Uniforms.DepthOcclusionRange[0] = std::max(0.02f, Request.DepthNearMeters);
    Uniforms.DepthOcclusionRange[1] = std::max(Uniforms.DepthOcclusionRange[0] + 10.0f, Request.DepthFarMeters);
    Uniforms.DepthOcclusionRange[2] = UseSceneDepth ? 1.0f : 0.0f;
    Uniforms.DepthOcclusionRange[3] = Request.ElapsedSeconds;

    for (std::size_t SIdx = 0u; SIdx < kMaxInstrumentSurfaces; ++SIdx)
    {
        const InstrumentSurfacePlane& Src = Request.Surfaces[SIdx];
        GpuSurfaceBlockStd140&        Dst = Uniforms.Surfaces[SIdx];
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
        Dst.SurfaceControl[3] = Src.OpticalGlassDual ? 1.0f : 0.0f;
    }
    std::memcpy(Slot.UniformBuffer.HostAddress, &Uniforms, sizeof(Uniforms));

    const uint32_t ClampedQuadCount = static_cast<uint32_t>(
        std::min<std::size_t>(Request.Quads.size(), kMaxInstrumentQuads));
    if (ClampedQuadCount > 0u)
    {
        std::memcpy(
            Slot.QuadBuffer.HostAddress,
            Request.Quads.data(),
            static_cast<std::size_t>(ClampedQuadCount) * sizeof(GpuInstrumentQuad64));
    }

    VkDevice DeviceHandle = DeviceInterchange->AccessDevice();
    vkResetDescriptorPool(DeviceHandle, Slot.DescriptorAllocator, 0u);

    VkDescriptorSet SharedSet = VK_NULL_HANDLE;
    VkDescriptorSetAllocateInfo AllocInfo {
        VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO,
        nullptr,
        Slot.DescriptorAllocator,
        1u,
        &SharedDescriptorLayout
    };
    if (vkAllocateDescriptorSets(DeviceHandle, &AllocInfo, &SharedSet) != VK_SUCCESS || SharedSet == VK_NULL_HANDLE)
    {
        return false;
    }

    const VkDescriptorBufferInfo UboInfo { Slot.UniformBuffer.BufferHandle, 0ull, sizeof(GpuInstrumentUniformStd140) };
    const VkDescriptorBufferInfo QuadInfo {
        Slot.QuadBuffer.BufferHandle,
        0ull,
        std::max<uint64_t>(sizeof(GpuInstrumentQuad64), static_cast<uint64_t>(ClampedQuadCount) * sizeof(GpuInstrumentQuad64))
    };
    const VkDescriptorImageInfo SheetInfo {
        LinearClampSampler,
        CharacterSheetImage.ViewHandle,
        VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL
    };
    const VkDescriptorImageInfo DepthInfo {
        NearestDepthSampler,
        UseSceneDepth ? Request.SceneDepthView : FallbackSceneDepthImage.ViewHandle,
        UseSceneDepth ? VK_IMAGE_LAYOUT_DEPTH_STENCIL_READ_ONLY_OPTIMAL : VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL
    };
    const VkDescriptorImageInfo WorldColorInfo {
        LinearClampSampler,
        (Request.WorldSourceView != VK_NULL_HANDLE) ? Request.WorldSourceView : FallbackWorldColorImage.ViewHandle,
        VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL
    };

    std::array<VkWriteDescriptorSet, 5u> Writes {};
    Writes[0] = { VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, nullptr, SharedSet, 0u, 0u, 1u, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, nullptr, &UboInfo, nullptr };
    Writes[1] = { VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, nullptr, SharedSet, 1u, 0u, 1u, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, nullptr, &QuadInfo, nullptr };
    Writes[2] = { VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, nullptr, SharedSet, 2u, 0u, 1u, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, &SheetInfo, nullptr, nullptr };
    Writes[3] = { VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, nullptr, SharedSet, 3u, 0u, 1u, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, &DepthInfo, nullptr, nullptr };
    Writes[4] = { VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, nullptr, SharedSet, 4u, 0u, 1u, VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, &WorldColorInfo, nullptr, nullptr };
    vkUpdateDescriptorSets(DeviceHandle, static_cast<uint32_t>(Writes.size()), Writes.data(), 0u, nullptr);

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    if (Cmd == VK_NULL_HANDLE)
    {
        return false;
    }

    const bool HasWorldSource = (Request.WorldSourceView != VK_NULL_HANDLE);
    VkClearValue ClearVal {};
    ClearVal.color.float32[0] = 10.0f / 255.0f;
    ClearVal.color.float32[1] = 13.0f / 255.0f;
    ClearVal.color.float32[2] = 20.0f / 255.0f;
    ClearVal.color.float32[3] = 1.0f;

    VkRenderPassBeginInfo PassBegin {};
    PassBegin.sType             = VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO;
    PassBegin.renderPass        = HasWorldSource ? TargetRenderFormat : ClearRenderFormat;
    PassBegin.framebuffer       = ActiveTargetFramebuffer;
    PassBegin.renderArea.extent = { Request.TargetWidthPx, Request.TargetHeightPx };
    PassBegin.clearValueCount   = HasWorldSource ? 0u : 1u;
    PassBegin.pClearValues      = HasWorldSource ? nullptr : &ClearVal;

    vkCmdBeginRenderPass(Cmd, &PassBegin, VK_SUBPASS_CONTENTS_INLINE);

    const VkViewport Viewport { 0.0f, 0.0f, static_cast<float>(Request.TargetWidthPx), static_cast<float>(Request.TargetHeightPx), 0.0f, 1.0f };
    const VkRect2D   Scissor  { { 0, 0 }, { Request.TargetWidthPx, Request.TargetHeightPx } };
    vkCmdSetViewport(Cmd, 0u, 1u, &Viewport);
    vkCmdSetScissor(Cmd, 0u, 1u, &Scissor);

    vkCmdBindDescriptorSets(Cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, SharedProgramLayout, 0u, 1u, &SharedSet, 0u, nullptr);

    // ① Fullscreen world viewport copy (skipped when rendering onto a fresh clear target)
    if (HasWorldSource)
    {
        vkCmdBindPipeline(Cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, WorldBlitProgram.ProgramHandle);
        vkCmdDraw(Cmd, 3u, 1u, 0u, 0u);
    }

    // ② Single instanced draw rasterizing all active 3D & 2D vehicle instrument quads
    if (ClampedQuadCount > 0u)
    {
        vkCmdBindPipeline(Cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, InstrumentQuadProgram.ProgramHandle);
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

bool VehicleInstrumentRasterization::ReadbackLatestTargetRgba8(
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

    const uint32_t W = ActiveColorTarget.WidthPx;
    const uint32_t H = ActiveColorTarget.HeightPx;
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

} // namespace Frontier::GeometricRaster::VehicleInstrument
