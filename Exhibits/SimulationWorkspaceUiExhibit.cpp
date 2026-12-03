/*============================================================================================================================================
                                                    SIMULATIONWORKSPACEUIEXHIBIT.CPP
============================================================================================================================================*/
// 🧩 Standalone C++20 Simulation Workspace UI Parity & Offscreen Render Exhibit (5 Full Workspace Views)

#include "Engine/Workspaces/Simulation/SimulationWorkspaceRenderer.h"
#include "Engine/Workspaces/Simulation/SimulationWorkspaceSession.h"

#include <cmath>
#include <cstdio>
#include <filesystem>
#include <iostream>
#include <string>

int main()
{
    using namespace Frontier::Workspaces::Simulation;

    SimulationWorkspaceSession session {};
    std::string loadError {};
    if (!session.Initialize("EngineContent/Simulation/ParticlePresets", &loadError))
    {
        std::cerr << "FAIL: Initialize failed: " << loadError << "\n";
        return 1;
    }

    if (session.QueryPresetRegistry().QueryPresetCount() != 102u)
    {
        std::cerr << "FAIL: Expected 102 presets, got " << session.QueryPresetRegistry().QueryPresetCount() << "\n";
        return 1;
    }

    std::filesystem::create_directories("/tmp/frontier_sim_ui");

    // Verify layout metrics match FluidEditor.css byte-for-byte
    const SimulationWorkspaceLayoutRects closedLayout = ComputeSimulationWorkspaceLayout(1440, 900, false);
    const SimulationWorkspaceLayoutRects openLayout   = ComputeSimulationWorkspaceLayout(1440, 900, true);
    if (closedLayout.Outliner.W != 284 ||
        closedLayout.Inspector.W != 358 ||
        closedLayout.TabStrip.H != 30 ||
        closedLayout.StatusBar.H != 26 ||
        openLayout.Drawer.H != 248)
    {
        std::cerr << "FAIL: Layout metrics deviated from FluidEditor.css\n";
        return 1;
    }

    // View 1: Main Fluid Region Stack Inspector + Outliner + Timeline + StatusBar
    session.StepSimulation(0.25f);
    session.Select(SelectionCategoryOrdinal::FluidRegion, session.QueryFluidRegion().RegionId);
    session.SetFluidInspectorPage(0u);
    session.SetDrawerOpen(false);
    const SimulationWorkspaceSurface view1 = RenderSimulationWorkspaceSurface(session, 1440, 900);
    if (!WriteSimulationWorkspaceSurfacePpm(view1, "/tmp/frontier_sim_ui/view1_fluid_stack.ppm"))
    {
        std::cerr << "FAIL: Could not write view1\n";
        return 1;
    }

    // View 2: Particle Cloud Inspector — Bokeh Stream Ribbons (Effect Page 1/4)
    session.Select(SelectionCategoryOrdinal::ParticleCloud, "particle-cloud-1");
    session.SetParticleInspectorPage(0u);
    session.StepSimulation(0.35f);
    const SimulationWorkspaceSurface view2 = RenderSimulationWorkspaceSurface(session, 1440, 900);
    if (!WriteSimulationWorkspaceSurfacePpm(view2, "/tmp/frontier_sim_ui/view2_particle_bokeh.ppm"))
    {
        std::cerr << "FAIL: Could not write view2\n";
        return 1;
    }

    // View 3: Mograph / Effector Grid Cubes — verify EFF A OFF -> 0 displaced & gizmo hidden, then EFF A ON while PAUSED -> live displacement + gizmo active
    session.SetPlaying(false);
    session.Select(SelectionCategoryOrdinal::ParticleCloud, "particle-cloud-3");
    session.SetParticleInspectorPage(0u);
    session.ToggleParticleEffectorA("particle-cloud-3", false, 0.0f);
    session.ToggleParticleEffectorB("particle-cloud-3", false, 0.0f);
    const auto gizmosBefore = session.QueryGizmoTargets();
    const WorkspaceParticleCloudEntry* gridCloud = session.FindParticleCloud("particle-cloud-3");
    const uint32_t displacedOff = (gridCloud != nullptr) ? gridCloud->Simulator.QuerySummary().DisplacedGridCount : 999u;
    if (displacedOff != 0u)
    {
        std::cerr << "FAIL: Expected 0 displaced grid cubes when EFF A/B OFF, got " << displacedOff << "\n";
        return 1;
    }

    session.ToggleParticleEffectorA("particle-cloud-3", true, 1.35f);
    session.MoveParticleEffectorA("particle-cloud-3", { 0.45f, 0.55f, 0.0f });
    const auto gizmosAfter = session.QueryGizmoTargets();
    if (gizmosAfter.size() != gizmosBefore.size() + 1u)
    {
        std::cerr << "FAIL: EFF A gizmo gating mismatch (before=" << gizmosBefore.size()
                  << ", after=" << gizmosAfter.size() << ")\n";
        return 1;
    }
    const uint32_t displacedCount = (gridCloud != nullptr) ? gridCloud->Simulator.QuerySummary().DisplacedGridCount : 0u;
    if (gridCloud == nullptr || displacedCount == 0u)
    {
        std::cerr << "FAIL: Paused Mograph/Grid Effector A did not displace live grid cubes\n";
        return 1;
    }
    const SimulationWorkspaceSurface view3 = RenderSimulationWorkspaceSurface(session, 1440, 900);
    if (!WriteSimulationWorkspaceSurfacePpm(view3, "/tmp/frontier_sim_ui/view3_mograph_effector.ppm"))
    {
        std::cerr << "FAIL: Could not write view3\n";
        return 1;
    }

    // View 4: Wind & Bounded Force Fields Inspector (Ambient Wind + 17 Models + Fluid Bridge)
    session.SetPlaying(true);
    session.SetParticleInspectorPage(1u);
    const SimulationWorkspaceSurface view4 = RenderSimulationWorkspaceSurface(session, 1440, 900);
    if (!WriteSimulationWorkspaceSurfacePpm(view4, "/tmp/frontier_sim_ui/view4_wind_forces.ppm"))
    {
        std::cerr << "FAIL: Could not write view4\n";
        return 1;
    }

    // View 5: Content Directory Drawer Open (102 Particle Presets Grid + Force Field Transform Inspector)
    session.Select(SelectionCategoryOrdinal::FluidForce, "force-wind-1");
    session.SetForceInspectorPage(1u);
    session.SetDrawerOpen(true);
    session.SetDrawerTab(1u);
    const SimulationWorkspaceSurface view5 = RenderSimulationWorkspaceSurface(session, 1440, 900);
    if (!WriteSimulationWorkspaceSurfacePpm(view5, "/tmp/frontier_sim_ui/view5_drawer_presets.ppm"))
    {
        std::cerr << "FAIL: Could not write view5\n";
        return 1;
    }

    std::printf(
        "PASS SimulationWorkspaceUiExhibit: presets=%u outliner=%dx%d inspector=%dx%d gizmos=%zu->%zu displaced=%u/576 views=5\n",
        session.QueryPresetRegistry().QueryPresetCount(),
        closedLayout.Outliner.W, closedLayout.Outliner.H,
        closedLayout.Inspector.W, closedLayout.Inspector.H,
        gizmosBefore.size(), gizmosAfter.size(),
        displacedCount);
    return 0;
}
