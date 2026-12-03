/*============================================================================================================================================
                                                    SIMULATIONWORKSPACERENDERER.H
============================================================================================================================================*/
// 🧩 1:1 C++20 Simulation Workspace Layout & Pixel-Accurate Surface Renderer mirroring Experimental/FluidEditor/Styles/FluidEditor.css

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Workspaces/Simulation/SimulationWorkspaceAppearance.h"
#include "Engine/Workspaces/Simulation/SimulationWorkspaceSession.h"

#include <cstdint>
#include <string>
#include <vector>

namespace Frontier::Workspaces::Simulation
{

//------------------------------------------------------------------------------------------------------------------------
//                                                      LAYOUT RECT
//------------------------------------------------------------------------------------------------------------------------

struct WorkspacePixelRect
{
    int32_t X = 0;
    int32_t Y = 0;
    int32_t W = 0;
    int32_t H = 0;
};

struct SimulationWorkspaceLayoutRects
{
    WorkspacePixelRect Root          {};
    WorkspacePixelRect Outliner      {};
    WorkspacePixelRect CentreColumn  {};
    WorkspacePixelRect TabStrip      {};
    WorkspacePixelRect Viewport      {};
    WorkspacePixelRect Drawer        {};
    WorkspacePixelRect Timeline      {};
    WorkspacePixelRect Inspector     {};
    WorkspacePixelRect StatusBar     {};
};

//------------------------------------------------------------------------------------------------------------------------
//                                                    SURFACE BUFFER
//------------------------------------------------------------------------------------------------------------------------

struct SimulationWorkspaceSurface
{
    int32_t              Width  = 0;
    int32_t              Height = 0;
    std::vector<uint8_t> Rgba8  {}; // Width * Height * 4
};

//------------------------------------------------------------------------------------------------------------------------
//                                                      PUBLIC API
//------------------------------------------------------------------------------------------------------------------------

/// Computes exact 1:1 dock rectangles matching Experimental/FluidEditor/Styles/FluidEditor.css.
[[nodiscard]] SimulationWorkspaceLayoutRects ComputeSimulationWorkspaceLayout(
    int32_t widthPx,
    int32_t heightPx,
    bool drawerOpen) noexcept;

/// Renders the full C++20 Simulation Workspace UI into an RGBA8 software surface matching FluidEditor.css 1:1.
[[nodiscard]] SimulationWorkspaceSurface RenderSimulationWorkspaceSurface(
    const SimulationWorkspaceSession& session,
    int32_t widthPx  = 1440,
    int32_t heightPx = 900);

/// Writes an RGBA8 surface as binary PPM (P6) for lossless conversion to PNG.
[[nodiscard]] bool WriteSimulationWorkspaceSurfacePpm(
    const SimulationWorkspaceSurface& surface,
    const std::string& filePath);

} // namespace Frontier::Workspaces::Simulation
