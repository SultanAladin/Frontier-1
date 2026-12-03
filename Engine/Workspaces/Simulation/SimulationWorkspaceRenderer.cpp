/*============================================================================================================================================
                                                   SIMULATIONWORKSPACERENDERER.CPP
============================================================================================================================================*/
// 🧩 1:1 C++20 Simulation Workspace Layout & Pixel-Accurate Surface Renderer mirroring Experimental/FluidEditor/Styles/FluidEditor.css

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Workspaces/Simulation/SimulationWorkspaceRenderer.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <fstream>
#include <string_view>

namespace Frontier::Workspaces::Simulation
{
namespace
{

//------------------------------------------------------------------------------------------------------------------------
//                                                 COMPACT 5x7 VECTOR GLYPHS
//------------------------------------------------------------------------------------------------------------------------

struct Glyph5x7
{
    char    Character;
    uint8_t Rows[7]; // lower 5 bits per row (bit4 = left .. bit0 = right)
};

constexpr std::array<Glyph5x7, 70> kFont5x7 {{
    {' ', {0x00,0x00,0x00,0x00,0x00,0x00,0x00}},
    {'A', {0x0E,0x11,0x11,0x1F,0x11,0x11,0x11}},
    {'B', {0x1E,0x11,0x11,0x1E,0x11,0x11,0x1E}},
    {'C', {0x0E,0x11,0x10,0x10,0x10,0x11,0x0E}},
    {'D', {0x1C,0x12,0x11,0x11,0x11,0x12,0x1C}},
    {'E', {0x1F,0x10,0x10,0x1E,0x10,0x10,0x1F}},
    {'F', {0x1F,0x10,0x10,0x1E,0x10,0x10,0x10}},
    {'G', {0x0E,0x11,0x10,0x17,0x11,0x11,0x0F}},
    {'H', {0x11,0x11,0x11,0x1F,0x11,0x11,0x11}},
    {'I', {0x0E,0x04,0x04,0x04,0x04,0x04,0x0E}},
    {'J', {0x07,0x02,0x02,0x02,0x12,0x12,0x0C}},
    {'K', {0x11,0x12,0x14,0x18,0x14,0x12,0x11}},
    {'L', {0x10,0x10,0x10,0x10,0x10,0x10,0x1F}},
    {'M', {0x11,0x1B,0x15,0x15,0x11,0x11,0x11}},
    {'N', {0x11,0x19,0x15,0x13,0x11,0x11,0x11}},
    {'O', {0x0E,0x11,0x11,0x11,0x11,0x11,0x0E}},
    {'P', {0x1E,0x11,0x11,0x1E,0x10,0x10,0x10}},
    {'Q', {0x0E,0x11,0x11,0x11,0x15,0x12,0x0D}},
    {'R', {0x1E,0x11,0x11,0x1E,0x14,0x12,0x11}},
    {'S', {0x0F,0x10,0x10,0x0E,0x01,0x01,0x1E}},
    {'T', {0x1F,0x04,0x04,0x04,0x04,0x04,0x04}},
    {'U', {0x11,0x11,0x11,0x11,0x11,0x11,0x0E}},
    {'V', {0x11,0x11,0x11,0x11,0x11,0x0A,0x04}},
    {'W', {0x11,0x11,0x11,0x15,0x15,0x1B,0x11}},
    {'X', {0x11,0x11,0x0A,0x04,0x0A,0x11,0x11}},
    {'Y', {0x11,0x11,0x0A,0x04,0x04,0x04,0x04}},
    {'Z', {0x1F,0x01,0x02,0x04,0x08,0x10,0x1F}},
    {'a', {0x00,0x00,0x0E,0x01,0x0F,0x11,0x0F}},
    {'b', {0x10,0x10,0x1E,0x11,0x11,0x11,0x1E}},
    {'c', {0x00,0x00,0x0E,0x11,0x10,0x11,0x0E}},
    {'d', {0x01,0x01,0x0F,0x11,0x11,0x11,0x0F}},
    {'e', {0x00,0x00,0x0E,0x11,0x1F,0x10,0x0E}},
    {'f', {0x06,0x08,0x1C,0x08,0x08,0x08,0x08}},
    {'g', {0x00,0x00,0x0F,0x11,0x0F,0x01,0x0E}},
    {'h', {0x10,0x10,0x1E,0x11,0x11,0x11,0x11}},
    {'i', {0x04,0x00,0x0C,0x04,0x04,0x04,0x0E}},
    {'j', {0x02,0x00,0x06,0x02,0x02,0x12,0x0C}},
    {'k', {0x10,0x10,0x12,0x14,0x18,0x14,0x12}},
    {'l', {0x0C,0x04,0x04,0x04,0x04,0x04,0x0E}},
    {'m', {0x00,0x00,0x1A,0x15,0x15,0x11,0x11}},
    {'n', {0x00,0x00,0x1E,0x11,0x11,0x11,0x11}},
    {'o', {0x00,0x00,0x0E,0x11,0x11,0x11,0x0E}},
    {'p', {0x00,0x00,0x1E,0x11,0x1E,0x10,0x10}},
    {'q', {0x00,0x00,0x0F,0x11,0x0F,0x01,0x01}},
    {'r', {0x00,0x00,0x16,0x19,0x10,0x10,0x10}},
    {'s', {0x00,0x00,0x0F,0x10,0x0E,0x01,0x1E}},
    {'t', {0x08,0x08,0x1C,0x08,0x08,0x09,0x06}},
    {'u', {0x00,0x00,0x11,0x11,0x11,0x11,0x0F}},
    {'v', {0x00,0x00,0x11,0x11,0x11,0x0A,0x04}},
    {'w', {0x00,0x00,0x11,0x11,0x15,0x15,0x0A}},
    {'x', {0x00,0x00,0x11,0x0A,0x04,0x0A,0x11}},
    {'y', {0x00,0x00,0x11,0x11,0x0F,0x01,0x0E}},
    {'z', {0x00,0x00,0x1F,0x02,0x04,0x08,0x1F}},
    {'0', {0x0E,0x11,0x13,0x15,0x19,0x11,0x0E}},
    {'1', {0x04,0x0C,0x04,0x04,0x04,0x04,0x0E}},
    {'2', {0x0E,0x11,0x01,0x06,0x08,0x10,0x1F}},
    {'3', {0x1E,0x01,0x01,0x0E,0x01,0x01,0x1E}},
    {'4', {0x02,0x06,0x0A,0x12,0x1F,0x02,0x02}},
    {'5', {0x1F,0x10,0x1E,0x01,0x01,0x11,0x0E}},
    {'6', {0x0E,0x10,0x1E,0x11,0x11,0x11,0x0E}},
    {'7', {0x1F,0x01,0x02,0x04,0x08,0x08,0x08}},
    {'8', {0x0E,0x11,0x11,0x0E,0x11,0x11,0x0E}},
    {'9', {0x0E,0x11,0x11,0x0F,0x01,0x02,0x0C}},
    {'.', {0x00,0x00,0x00,0x00,0x00,0x0C,0x0C}},
    {':', {0x00,0x0C,0x0C,0x00,0x0C,0x0C,0x00}},
    {'-', {0x00,0x00,0x00,0x1F,0x00,0x00,0x00}},
    {'+', {0x00,0x04,0x04,0x1F,0x04,0x04,0x00}},
    {'/', {0x01,0x02,0x02,0x04,0x08,0x08,0x10}},
    {'&', {0x0C,0x12,0x14,0x08,0x15,0x12,0x0D}},
    {'(', {0x02,0x04,0x08,0x08,0x08,0x04,0x02}},
}};

[[nodiscard]] const uint8_t* LookupGlyphRows(const char ch) noexcept
{
    static constexpr uint8_t kCloseParen[7] { 0x08,0x04,0x02,0x02,0x02,0x04,0x08 };
    static constexpr uint8_t kPercent[7]    { 0x19,0x19,0x02,0x04,0x08,0x13,0x13 };
    static constexpr uint8_t kComma[7]      { 0x00,0x00,0x00,0x00,0x00,0x04,0x08 };
    static constexpr uint8_t kHash[7]       { 0x0A,0x0A,0x1F,0x0A,0x1F,0x0A,0x0A };
    if (ch == ')') return kCloseParen;
    if (ch == '%') return kPercent;
    if (ch == ',') return kComma;
    if (ch == '#') return kHash;
    for (const auto& g : kFont5x7)
    {
        if (g.Character == ch) return g.Rows;
    }
    return kFont5x7[0].Rows;
}

//------------------------------------------------------------------------------------------------------------------------
//                                               2D SURFACE PAINTER HELPERS
//------------------------------------------------------------------------------------------------------------------------

class SurfacePainter
{
public:
    explicit SurfacePainter(SimulationWorkspaceSurface& target) noexcept : Surface(target) {}

    void BlendPixel(const int32_t x, const int32_t y, const WorkspaceRgba8 c, const float alphaScale = 1.0f) noexcept
    {
        if (x < 0 || y < 0 || x >= Surface.Width || y >= Surface.Height) return;
        const float a = std::clamp((static_cast<float>(c.A) / 255.0f) * alphaScale, 0.0f, 1.0f);
        if (a <= 0.001f) return;
        const size_t idx = static_cast<size_t>((y * Surface.Width + x) * 4);
        const float inv = 1.0f - a;
        Surface.Rgba8[idx + 0u] = static_cast<uint8_t>(std::clamp(c.R * a + Surface.Rgba8[idx + 0u] * inv, 0.0f, 255.0f));
        Surface.Rgba8[idx + 1u] = static_cast<uint8_t>(std::clamp(c.G * a + Surface.Rgba8[idx + 1u] * inv, 0.0f, 255.0f));
        Surface.Rgba8[idx + 2u] = static_cast<uint8_t>(std::clamp(c.B * a + Surface.Rgba8[idx + 2u] * inv, 0.0f, 255.0f));
        Surface.Rgba8[idx + 3u] = 255u;
    }

    void FillRect(const int32_t x, const int32_t y, const int32_t w, const int32_t h, const WorkspaceRgba8 c) noexcept
    {
        const int32_t x0 = std::max(0, x);
        const int32_t y0 = std::max(0, y);
        const int32_t x1 = std::min(Surface.Width, x + w);
        const int32_t y1 = std::min(Surface.Height, y + h);
        for (int32_t py = y0; py < y1; ++py)
        {
            for (int32_t px = x0; px < x1; ++px)
            {
                BlendPixel(px, py, c);
            }
        }
    }

    void FillRoundedRect(
        const int32_t x, const int32_t y, const int32_t w, const int32_t h,
        const int32_t radius, const WorkspaceRgba8 fill,
        const WorkspaceRgba8* stroke = nullptr) noexcept
    {
        if (w <= 0 || h <= 0) return;
        const float r  = static_cast<float>(std::min({ radius, w / 2, h / 2 }));
        const float cx = static_cast<float>(x) + static_cast<float>(w) * 0.5f;
        const float cy = static_cast<float>(y) + static_cast<float>(h) * 0.5f;
        const float bx = static_cast<float>(w) * 0.5f - r;
        const float by = static_cast<float>(h) * 0.5f - r;

        const int32_t x0 = std::max(0, x - 1);
        const int32_t y0 = std::max(0, y - 1);
        const int32_t x1 = std::min(Surface.Width, x + w + 1);
        const int32_t y1 = std::min(Surface.Height, y + h + 1);

        for (int32_t py = y0; py < y1; ++py)
        {
            const float qy = std::abs((static_cast<float>(py) + 0.5f) - cy) - by;
            for (int32_t px = x0; px < x1; ++px)
            {
                const float qx = std::abs((static_cast<float>(px) + 0.5f) - cx) - bx;
                const float ox = std::max(qx, 0.0f);
                const float oy = std::max(qy, 0.0f);
                const float sd = std::sqrt(ox * ox + oy * oy) + std::min(std::max(qx, qy), 0.0f) - r;
                if (sd < 0.75f)
                {
                    const float cov = std::clamp(0.75f - sd, 0.0f, 1.0f);
                    if (stroke != nullptr && sd > -1.25f)
                    {
                        BlendPixel(px, py, *stroke, cov);
                    }
                    else
                    {
                        BlendPixel(px, py, fill, cov);
                    }
                }
            }
        }
    }

    void FillCircle(const float cx, const float cy, const float r, const WorkspaceRgba8 c) noexcept
    {
        const int32_t x0 = std::max(0, static_cast<int32_t>(std::floor(cx - r - 1.0f)));
        const int32_t y0 = std::max(0, static_cast<int32_t>(std::floor(cy - r - 1.0f)));
        const int32_t x1 = std::min(Surface.Width, static_cast<int32_t>(std::ceil(cx + r + 1.0f)));
        const int32_t y1 = std::min(Surface.Height, static_cast<int32_t>(std::ceil(cy + r + 1.0f)));
        for (int32_t py = y0; py < y1; ++py)
        {
            for (int32_t px = x0; px < x1; ++px)
            {
                const float dx = (static_cast<float>(px) + 0.5f) - cx;
                const float dy = (static_cast<float>(py) + 0.5f) - cy;
                const float d  = std::sqrt(dx * dx + dy * dy) - r;
                if (d < 0.75f)
                {
                    BlendPixel(px, py, c, std::clamp(0.75f - d, 0.0f, 1.0f));
                }
            }
        }
    }

    void RenderText(
        const int32_t x, const int32_t y,
        const std::string_view text,
        const WorkspaceRgba8 c,
        const int32_t scale = 1,
        const int32_t maxWidthPx = 9999) noexcept
    {
        int32_t penX = x;
        const int32_t adv = 6 * scale;
        for (const char ch : text)
        {
            if (penX + adv > x + maxWidthPx) break;
            const uint8_t* rows = LookupGlyphRows(ch);
            for (int32_t r = 0; r < 7; ++r)
            {
                const uint8_t bits = rows[r];
                for (int32_t col = 0; col < 5; ++col)
                {
                    if ((bits & (1u << (4 - col))) != 0u)
                    {
                        FillRect(penX + col * scale, y + r * scale, scale, scale, c);
                    }
                }
            }
            penX += adv;
        }
    }

    void RenderSliderRow(
        const int32_t x, const int32_t y, const int32_t w,
        const std::string_view label,
        const std::string_view readout,
        const float fraction,
        const WorkspaceRgba8 accent) noexcept
    {
        RenderText(x, y, label, Appearance::kTextSecondary, 1, w - 70);
        const int32_t rx = x + w - static_cast<int32_t>(readout.size()) * 6;
        RenderText(std::max(x + 80, rx), y, readout, Appearance::kTextPrimary, 1, 74);

        const int32_t trackY = y + 13;
        FillRoundedRect(x, trackY, w, 6, 3, Appearance::kBackgroundInput, &Appearance::kBorderSoft);
        const int32_t fillW = std::clamp(static_cast<int32_t>(std::round(static_cast<float>(w) * std::clamp(fraction, 0.0f, 1.0f))), 6, w);
        FillRoundedRect(x, trackY, fillW, 6, 3, accent);
        FillCircle(static_cast<float>(x + fillW), static_cast<float>(trackY + 3), 5.0f, Appearance::kTextPrimary);
    }

    void RenderTogglePill(
        const int32_t x, const int32_t y, const int32_t w,
        const std::string_view label,
        const bool active,
        const WorkspaceRgba8 accent) noexcept
    {
        RenderText(x, y + 4, label, Appearance::kTextSecondary, 1, w - 44);
        const int32_t tx = x + w - 34;
        FillRoundedRect(tx, y, 34, 18, 9, active ? accent : Appearance::kBackgroundCardRaised, &Appearance::kBorderSoft);
        FillCircle(static_cast<float>(active ? tx + 25 : tx + 9), static_cast<float>(y + 9), 6.0f, Appearance::kTextPrimary);
    }

private:
    SimulationWorkspaceSurface& Surface;
};

[[nodiscard]] std::string FormatFloat2(const float v)
{
    char buf[32];
    std::snprintf(buf, sizeof(buf), "%.2f", static_cast<double>(v));
    return std::string(buf);
}

[[nodiscard]] std::string FormatFloat1(const float v)
{
    char buf[32];
    std::snprintf(buf, sizeof(buf), "%.1f", static_cast<double>(v));
    return std::string(buf);
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                  1:1 DOCK LAYOUT ENGINE
//------------------------------------------------------------------------------------------------------------------------

SimulationWorkspaceLayoutRects ComputeSimulationWorkspaceLayout(
    const int32_t widthPx,
    const int32_t heightPx,
    const bool drawerOpen) noexcept
{
    SimulationWorkspaceLayoutRects r {};
    r.Root         = { 0, 0, widthPx, heightPx };
    r.StatusBar    = { 0, heightPx - Appearance::kStatusBarHeightPx, widthPx, Appearance::kStatusBarHeightPx };
    const int32_t mainH = heightPx - Appearance::kStatusBarHeightPx;

    r.Outliner     = { 0, 0, Appearance::kOutlinerWidthPx, mainH };
    r.Inspector    = { widthPx - Appearance::kInspectorWidthPx, 0, Appearance::kInspectorWidthPx, mainH };

    const int32_t centreX = r.Outliner.W;
    const int32_t centreW = std::max(320, widthPx - r.Outliner.W - r.Inspector.W);
    r.CentreColumn = { centreX, 0, centreW, mainH };
    r.TabStrip     = { centreX, 0, centreW, Appearance::kTabStripHeightPx };
    r.Timeline     = { centreX, mainH - Appearance::kTimelineHeightPx, centreW, Appearance::kTimelineHeightPx };

    const int32_t drawerH = drawerOpen ? Appearance::kDrawerHeightPx : 0;
    const int32_t vpTop   = Appearance::kTabStripHeightPx;
    const int32_t vpH     = std::max(120, mainH - vpTop - Appearance::kTimelineHeightPx - drawerH);
    r.Viewport     = { centreX, vpTop, centreW, vpH };
    r.Drawer       = { centreX, vpTop + vpH, centreW, drawerH };
    return r;
}

//------------------------------------------------------------------------------------------------------------------------
//                                              OFFSCREEN RGBA8 WORKSPACE RENDER
//------------------------------------------------------------------------------------------------------------------------

SimulationWorkspaceSurface RenderSimulationWorkspaceSurface(
    const SimulationWorkspaceSession& session,
    const int32_t widthPx,
    const int32_t heightPx)
{
    SimulationWorkspaceSurface surface {};
    surface.Width  = widthPx;
    surface.Height = heightPx;
    surface.Rgba8.assign(static_cast<size_t>(widthPx) * static_cast<size_t>(heightPx) * 4u, 0u);

    SurfacePainter p(surface);
    const SimulationWorkspaceLayoutRects L = ComputeSimulationWorkspaceLayout(widthPx, heightPx, session.QueryDrawerOpen());

    // Root background (#09090b)
    p.FillRect(0, 0, widthPx, heightPx, Appearance::kBackgroundRoot);

    // ============================================================================================================
    // 1. LEFT OUTLINER DOCK (284px, #121214 — Project Zero Simulation Folders)
    // ============================================================================================================
    p.FillRect(L.Outliner.X, L.Outliner.Y, L.Outliner.W, L.Outliner.H, Appearance::kBackgroundOutliner);
    p.FillRect(L.Outliner.X + L.Outliner.W - 1, L.Outliner.Y, 1, L.Outliner.H, Appearance::kBorderSoft);

    // Outliner Heading (58px)
    p.RenderText(18, 22, "OUTLINER", Appearance::kTextPrimary, 2);
    p.FillRoundedRect(L.Outliner.W - 44, 15, 28, 28, 14, Appearance::kBackgroundCardRaised, &Appearance::kBorderSoft);
    p.RenderText(L.Outliner.W - 33, 25, "+", Appearance::kTextPrimary, 1);

    // Active / Inactive Stat Cards (60px tall, 20px radius, #191a1d)
    const int32_t statW = (L.Outliner.W - 42) / 2;
    p.FillRoundedRect(16, 62, statW, Appearance::kStatCardHeightPx, Appearance::kStatCardRadiusPx, Appearance::kBackgroundStatCard, &Appearance::kBorderSoft);
    p.FillCircle(34.0f, 82.0f, 5.5f, Appearance::kAccentGreen);
    p.RenderText(46, 77, "Active", Appearance::kTextSecondary, 1);
    p.RenderText(28, 96, std::to_string(session.QueryActiveEntryCount()), Appearance::kTextPrimary, 2);

    p.FillRoundedRect(26 + statW, 62, statW, Appearance::kStatCardHeightPx, Appearance::kStatCardRadiusPx, Appearance::kBackgroundStatCard, &Appearance::kBorderSoft);
    p.FillCircle(static_cast<float>(44 + statW), 82.0f, 5.5f, Appearance::kTextMuted);
    p.RenderText(56 + statW, 77, "Inactive", Appearance::kTextSecondary, 1);
    p.RenderText(38 + statW, 96, std::to_string(session.QueryInactiveEntryCount()), Appearance::kTextSecondary, 2);

    // Search Pill (36px tall, #0d0e11)
    p.FillRoundedRect(16, 134, L.Outliner.W - 32, Appearance::kSearchPillHeightPx, 18, Appearance::kBackgroundInput, &Appearance::kBorderSoft);
    p.RenderText(30, 148, "Search scene...", Appearance::kTextMuted, 1);

    // Outliner Folder Rows
    const std::vector<WorkspaceOutlinerRow> rows = session.BuildOutlinerRows();
    int32_t rowY = 184;
    for (const auto& row : rows)
    {
        if (rowY + 32 > L.Outliner.H - 12) break;
        const int32_t indent = static_cast<int32_t>(row.Depth) * 14;
        const int32_t rx     = 14 + indent;
        const int32_t rw     = L.Outliner.W - 28 - indent;
        if (row.Selected)
        {
            p.FillRoundedRect(rx, rowY, rw, 30, 10, Appearance::kBackgroundCardRaised, &Appearance::kAccentBlue);
        }
        else if (row.Category == SelectionCategoryOrdinal::Folder)
        {
            p.FillRoundedRect(rx, rowY, rw, 30, 10, Appearance::kBackgroundCard, &Appearance::kBorderSoft);
        }

        WorkspaceRgba8 dot = Appearance::kAccentGreen;
        if (row.Category == SelectionCategoryOrdinal::FluidRegion) dot = Appearance::kAccentAmber;
        else if (row.Category == SelectionCategoryOrdinal::FluidForce) dot = Appearance::kAccentBlue;
        else if (row.Category == SelectionCategoryOrdinal::ParticleCloud) dot = Appearance::kAccentPink;
        else if (row.Category == SelectionCategoryOrdinal::Folder) dot = row.GlobalScope ? Appearance::kAccentBlue : Appearance::kAccentGreen;

        p.FillCircle(static_cast<float>(rx + 14), static_cast<float>(rowY + 15), 4.0f, dot);
        p.RenderText(rx + 26, rowY + 11, row.Label, row.Selected ? Appearance::kTextPrimary : Appearance::kTextSecondary, 1, rw - 92);
        if (!row.Subtitle.empty())
        {
            p.RenderText(rx + rw - 56, rowY + 11, row.Subtitle, Appearance::kTextMuted, 1, 50);
        }
        rowY += 34;
    }

    // ============================================================================================================
    // 2. CENTRE TABSTRIP & TRAPEZOID NOTCH (30px, #151619)
    // ============================================================================================================
    p.FillRect(L.TabStrip.X, L.TabStrip.Y, L.TabStrip.W, L.TabStrip.H, Appearance::kBackgroundRoot);
    p.FillRoundedRect(L.TabStrip.X + 8, 4, 152, 24, 10, Appearance::kBackgroundCard, &Appearance::kBorderSoft);
    p.FillCircle(static_cast<float>(L.TabStrip.X + 20), 16.0f, 3.5f, Appearance::kAccentAmber);
    p.RenderText(L.TabStrip.X + 30, 12, "Simulation", Appearance::kTextPrimary, 1);

    // Centre Notch Pill
    const int32_t notchX = L.TabStrip.X + (L.TabStrip.W - Appearance::kNotchWidthPx) / 2;
    p.FillRoundedRect(notchX, 2, Appearance::kNotchWidthPx, 26, 12, Appearance::kBackgroundNotch, &Appearance::kBorderStrong);
    p.FillCircle(static_cast<float>(notchX + 16), 15.0f, 4.0f, Appearance::kAccentGreen);
    p.RenderText(notchX + 28, 11, "Frontier Simulation", Appearance::kTextPrimary, 1, Appearance::kNotchWidthPx - 36);

    // ============================================================================================================
    // 3. VIEWPORT AREA (Intentionally Decoupled Surface + Overlay Chrome & 3D Gizmo Target Badges)
    // ============================================================================================================
    p.FillRect(L.Viewport.X, L.Viewport.Y, L.Viewport.W, L.Viewport.H, Appearance::kBackgroundViewport);

    // Subtle viewport horizon grid lines (decoupled placeholder until Viewport wiring instructions)
    const int32_t gridStep = 44;
    for (int32_t gx = L.Viewport.X + gridStep; gx < L.Viewport.X + L.Viewport.W; gx += gridStep)
    {
        p.FillRect(gx, L.Viewport.Y, 1, L.Viewport.H, WorkspaceRgba8{ 0x15u, 0x17u, 0x1Cu, 0xFFu });
    }
    for (int32_t gy = L.Viewport.Y + gridStep; gy < L.Viewport.Y + L.Viewport.H; gy += gridStep)
    {
        p.FillRect(L.Viewport.X, gy, L.Viewport.W, 1, WorkspaceRgba8{ 0x15u, 0x17u, 0x1Cu, 0xFFu });
    }

    // Viewport Top-Left Toolbar (Scene + Gizmo Toggle + Drawer Button)
    const int32_t tbX = L.Viewport.X + 14;
    const int32_t tbY = L.Viewport.Y + 14;
    p.FillRoundedRect(tbX, tbY, 372, 34, 17, Appearance::kBackgroundCard, &Appearance::kBorderStrong);
    p.FillCircle(static_cast<float>(tbX + 18), static_cast<float>(tbY + 17), 4.0f, Appearance::kAccentGreen);
    p.RenderText(tbX + 28, tbY + 13, session.QueryActiveSceneName(), Appearance::kTextPrimary, 1, 150);
    p.FillRoundedRect(tbX + 186, tbY + 5, 78, 24, 12,
        session.QueryGizmoVisible() ? Appearance::kAccentBlue : Appearance::kBackgroundCardRaised);
    p.RenderText(tbX + 196, tbY + 13, "3D Gizmo", session.QueryGizmoVisible() ? Appearance::kBackgroundRoot : Appearance::kTextSecondary, 1);
    p.FillRoundedRect(tbX + 270, tbY + 5, 94, 24, 12,
        session.QueryDrawerOpen() ? Appearance::kAccentAmber : Appearance::kBackgroundCardRaised);
    p.RenderText(tbX + 280, tbY + 13, "Directory", session.QueryDrawerOpen() ? Appearance::kBackgroundRoot : Appearance::kTextSecondary, 1);

    // Decoupled Viewport Preview Card + Live C++20 Simulation Telemetry & Gizmo Badges
    const int32_t vpCx = L.Viewport.X + L.Viewport.W / 2;
    const int32_t vpCy = L.Viewport.Y + L.Viewport.H / 2 - 12;
    p.FillRoundedRect(vpCx - 210, vpCy - 72, 420, 144, 18, Appearance::kBackgroundCard, &Appearance::kBorderStrong);
    p.RenderText(vpCx - 188, vpCy - 52, "VIEWPORT HOST INTERFACE (DECOUPLED)", Appearance::kAccentBlue, 1);
    p.RenderText(vpCx - 188, vpCy - 32, "C++20 ParticleSpace + Fluid + ForceFields Live", Appearance::kTextPrimary, 1);

    // Live Gizmo Target Chips from QueryGizmoTargets()
    const std::vector<WorkspaceGizmoTarget> gizmos = session.QueryGizmoTargets();
    int32_t gx = vpCx - 188;
    int32_t gy = vpCy - 8;
    for (size_t i = 0u; i < std::min<size_t>(gizmos.size(), 6u); ++i)
    {
        const WorkspaceRgba8 chipCol = gizmos[i].Active ? Appearance::kAccentAmber : Appearance::kBackgroundCardRaised;
        p.FillRoundedRect(gx, gy, 88, 22, 11, chipCol, &Appearance::kBorderSoft);
        p.RenderText(gx + 10, gy + 7, gizmos[i].Label, gizmos[i].Active ? Appearance::kBackgroundRoot : Appearance::kTextSecondary, 1);
        gx += 96;
        if (i == 2u) { gx = vpCx - 188; gy += 28; }
    }
    p.RenderText(vpCx - 188, vpCy + 52, "102 ParticleSpace Presets | 20+17 Force Models", Appearance::kTextMuted, 1);

    // Viewport Bottom Transport Pill
    const int32_t trW = 316;
    const int32_t trX = L.Viewport.X + (L.Viewport.W - trW) / 2;
    const int32_t trY = L.Viewport.Y + L.Viewport.H - 44;
    p.FillRoundedRect(trX, trY, trW, 34, 17, Appearance::kBackgroundCard, &Appearance::kBorderStrong);
    p.FillRoundedRect(trX + 8, trY + 5, 60, 24, 12, session.QueryPlaying() ? Appearance::kAccentGreen : Appearance::kBackgroundCardRaised);
    p.RenderText(trX + 18, trY + 13, session.QueryPlaying() ? "Play" : "Pause",
        session.QueryPlaying() ? Appearance::kBackgroundRoot : Appearance::kTextPrimary, 1);
    p.FillRoundedRect(trX + 74, trY + 5, 48, 24, 12, Appearance::kBackgroundCardRaised);
    p.RenderText(trX + 84, trY + 13, "Step", Appearance::kTextSecondary, 1);
    p.FillRoundedRect(trX + 128, trY + 5, 52, 24, 12, Appearance::kBackgroundCardRaised);
    p.RenderText(trX + 136, trY + 13, "Reset", Appearance::kTextSecondary, 1);
    p.RenderText(trX + 190, trY + 13, FormatFloat2(session.QueryElapsedSeconds()) + "s  " + FormatFloat1(session.QueryTimeScale()) + "x", Appearance::kTextPrimary, 1);

    // ============================================================================================================
    // 4. OPTIONAL CONTENT DIRECTORY DRAWER (38 Scenes / 102 Particle Presets / 20 Forces / Sources / Flipbook)
    // ============================================================================================================
    if (session.QueryDrawerOpen() && L.Drawer.H > 0)
    {
        p.FillRect(L.Drawer.X, L.Drawer.Y, L.Drawer.W, L.Drawer.H, Appearance::kBackgroundPanel);
        p.FillRect(L.Drawer.X, L.Drawer.Y, L.Drawer.W, 1, Appearance::kBorderStrong);

        int32_t tabX = L.Drawer.X + 14;
        for (uint32_t ti = 0u; ti < Appearance::kDrawerTabs.size(); ++ti)
        {
            const int32_t tw = 114;
            const bool active = (session.QueryDrawerTab() == ti);
            p.FillRoundedRect(tabX, L.Drawer.Y + 10, tw, 26, 13,
                active ? Appearance::kAccentAmber : Appearance::kBackgroundCardRaised, &Appearance::kBorderSoft);
            p.RenderText(tabX + 10, L.Drawer.Y + 19, Appearance::kDrawerTabs[ti],
                active ? Appearance::kBackgroundRoot : Appearance::kTextSecondary, 1, tw - 16);
            tabX += tw + 8;
        }

        // Preset Cards Grid (showing real loaded ParticleUnifiedPresetRegistry entries)
        const auto presets = session.QueryPresetRegistry().QueryPresets();
        const int32_t cardW = 140;
        const int32_t cardH = 84;
        for (int32_t idx = 0; idx < 10 && idx < static_cast<int32_t>(presets.size()); ++idx)
        {
            const int32_t col = idx % 5;
            const int32_t row = idx / 5;
            const int32_t cx  = L.Drawer.X + 14 + col * (cardW + 10);
            const int32_t cy  = L.Drawer.Y + 46 + row * (cardH + 10);
            if (cx + cardW > L.Drawer.X + L.Drawer.W - 8) continue;
            p.FillRoundedRect(cx, cy, cardW, cardH, 12, Appearance::kBackgroundCard, &Appearance::kBorderSoft);
            // Thumbnail colour bar
            p.FillRoundedRect(cx + 8, cy + 8, cardW - 16, 38, 8, Appearance::kBackgroundCardInset);
            const auto& colA = presets[static_cast<size_t>(idx)].Parameters.ColourA;
            const WorkspaceRgba8 swatch {
                static_cast<uint8_t>(std::clamp(colA[0] * 255.0f, 0.0f, 255.0f)),
                static_cast<uint8_t>(std::clamp(colA[1] * 255.0f, 0.0f, 255.0f)),
                static_cast<uint8_t>(std::clamp(colA[2] * 255.0f, 0.0f, 255.0f)), 255u
            };
            p.FillCircle(static_cast<float>(cx + cardW / 2), static_cast<float>(cy + 27), 12.0f, swatch);
            p.RenderText(cx + 10, cy + 54, presets[static_cast<size_t>(idx)].Name, Appearance::kTextPrimary, 1, cardW - 20);
            p.RenderText(cx + 10, cy + 68, presets[static_cast<size_t>(idx)].Category, Appearance::kTextMuted, 1, cardW - 20);
        }
    }

    // ============================================================================================================
    // 5. TIMELINE DOCK (Dope Sheet + Time Ruler + Keyframe Bars)
    // ============================================================================================================
    p.FillRect(L.Timeline.X, L.Timeline.Y, L.Timeline.W, L.Timeline.H, Appearance::kBackgroundPanel);
    p.FillRect(L.Timeline.X, L.Timeline.Y, L.Timeline.W, 1, Appearance::kBorderStrong);
    p.RenderText(L.Timeline.X + 16, L.Timeline.Y + 12, "TIMELINE", Appearance::kTextPrimary, 1);
    p.FillRoundedRect(L.Timeline.X + 90, L.Timeline.Y + 7, 74, 20, 10, Appearance::kBackgroundCardRaised);
    p.RenderText(L.Timeline.X + 100, L.Timeline.Y + 13, "Dope Sheet", Appearance::kTextPrimary, 1);
    p.FillRoundedRect(L.Timeline.X + 170, L.Timeline.Y + 7, 56, 20, 10, Appearance::kBackgroundCard);
    p.RenderText(L.Timeline.X + 180, L.Timeline.Y + 13, "Curves", Appearance::kTextMuted, 1);

    // Time Ruler ticks
    const int32_t rulerX = L.Timeline.X + 148;
    const int32_t rulerW = L.Timeline.W - 166;
    p.FillRect(rulerX, L.Timeline.Y + 34, rulerW, 18, Appearance::kBackgroundInput);
    for (int32_t sec = 0; sec <= 12; sec += 2)
    {
        const int32_t tx = rulerX + (rulerW * sec) / 12;
        p.FillRect(tx, L.Timeline.Y + 34, 1, 18, Appearance::kBorderStrong);
        p.RenderText(tx + 4, L.Timeline.Y + 39, std::to_string(sec) + "s", Appearance::kTextMuted, 1);
    }

    // Timeline tracks
    const std::array<std::pair<std::string_view, WorkspaceRgba8>, 3> tracks {{
        {"Gas Region", Appearance::kAccentAmber},
        {"Directional Wind", Appearance::kAccentBlue},
        {"Particle Clouds", Appearance::kAccentPink}
    }};
    for (int32_t ti = 0; ti < 3; ++ti)
    {
        const int32_t ty = L.Timeline.Y + 60 + ti * 26;
        p.RenderText(L.Timeline.X + 16, ty + 6, tracks[static_cast<size_t>(ti)].first, Appearance::kTextSecondary, 1, 124);
        p.FillRoundedRect(rulerX, ty, rulerW, 20, 6, Appearance::kBackgroundCardInset);
        p.FillRoundedRect(rulerX + 12 + ti * 18, ty + 3, rulerW - 80 - ti * 24, 14, 5, tracks[static_cast<size_t>(ti)].second);
    }
    // Playhead vertical line
    const float playFrac = std::clamp(session.QueryElapsedSeconds() / std::max(0.1f, session.QueryTimelineDurationSeconds()), 0.0f, 1.0f);
    const int32_t playX  = rulerX + static_cast<int32_t>(playFrac * static_cast<float>(rulerW));
    p.FillRect(playX, L.Timeline.Y + 32, 2, L.Timeline.H - 36, Appearance::kAccentGreen);

    // ============================================================================================================
    // 6. RIGHT INSPECTOR DOCK (358px, #0f1012 — Fluid / Force / Particle 4-page Inspectors)
    // ============================================================================================================
    p.FillRect(L.Inspector.X, L.Inspector.Y, L.Inspector.W, L.Inspector.H, Appearance::kBackgroundPanel);
    p.FillRect(L.Inspector.X, L.Inspector.Y, 1, L.Inspector.H, Appearance::kBorderSoft);

    const int32_t ix = L.Inspector.X + 16;
    const int32_t iw = L.Inspector.W - 32;
    const auto selCat = session.QuerySelectionCategory();

    // Header
    std::string_view inspTitle = "FLUID INSPECTOR";
    WorkspaceRgba8   inspAccent = Appearance::kAccentAmber;
    if (selCat == SelectionCategoryOrdinal::ParticleCloud)
    {
        inspTitle  = "PARTICLE INSPECTOR";
        inspAccent = Appearance::kAccentPink;
    }
    else if (selCat == SelectionCategoryOrdinal::FluidForce || selCat == SelectionCategoryOrdinal::BoundedForce)
    {
        inspTitle  = "FORCE INSPECTOR";
        inspAccent = Appearance::kAccentBlue;
    }
    p.RenderText(ix, 20, inspTitle, Appearance::kTextPrimary, 2);

    // Lettered Pill Page Tabs
    int32_t iy = 54;
    const auto renderPageTabs = [&](const std::span<const std::string_view> labels, const uint32_t activePage)
    {
        const int32_t tabW = (iw - static_cast<int32_t>(labels.size() - 1u) * 6) / static_cast<int32_t>(labels.size());
        for (uint32_t pi = 0u; pi < labels.size(); ++pi)
        {
            const int32_t tx = ix + static_cast<int32_t>(pi) * (tabW + 6);
            const bool active = (pi == activePage);
            p.FillRoundedRect(tx, iy, tabW, 28, 14, active ? inspAccent : Appearance::kBackgroundCardRaised, &Appearance::kBorderSoft);
            p.RenderText(tx + 10, iy + 10, labels[pi], active ? Appearance::kBackgroundRoot : Appearance::kTextSecondary, 1, tabW - 14);
        }
        iy += 42;
    };

    if (selCat == SelectionCategoryOrdinal::ParticleCloud)
    {
        renderPageTabs(Appearance::kParticleInspectorPages, session.QueryParticleInspectorPage());
        const WorkspaceParticleCloudEntry* cloud = session.QuerySelectedParticleCloud();
        if (cloud != nullptr)
        {
            const auto& cp = cloud->Simulator.QueryParameters();
            const uint32_t page = session.QueryParticleInspectorPage();

            if (page == 0u) // Effect Page
            {
                // Card 1: Particle System & Shape + Bokeh/Ribbon
                p.FillRoundedRect(ix, iy, iw, 188, Appearance::kCardRadiusPx, Appearance::kBackgroundCard, &Appearance::kBorderSoft);
                p.RenderText(ix + 14, iy + 14, cloud->Name, Appearance::kTextPrimary, 1);
                p.RenderText(ix + 14, iy + 28, "Preset: " + cloud->PresetId, Appearance::kTextMuted, 1);
                p.RenderSliderRow(ix + 14, iy + 50, iw - 28, "Release Rate", FormatFloat1(cp.RatePerSecond) + "/s",
                    cp.RatePerSecond / 1200.0f, inspAccent);
                p.RenderSliderRow(ix + 14, iy + 84, iw - 28, "Speed Max", FormatFloat2(cp.SpeedMaxMps) + " m/s", cp.SpeedMaxMps / 12.0f, inspAccent);
                p.RenderSliderRow(ix + 14, iy + 118, iw - 28, "Head Scale (Bokeh)", FormatFloat2(cp.HeadScale), cp.HeadScale / 3.0f, Appearance::kAccentAmber);
                p.RenderSliderRow(ix + 14, iy + 152, iw - 28, "Lifetime Max", FormatFloat2(cp.LifeMaxSec) + " s", cp.LifeMaxSec / 8.0f, Appearance::kAccentBlue);
                iy += 202;

                // Card 2: Mograph / Grid Effectors A & B + Interactive 3D Ball
                p.FillRoundedRect(ix, iy, iw, 186, Appearance::kCardRadiusPx, Appearance::kBackgroundCard, &Appearance::kBorderSoft);
                p.RenderText(ix + 14, iy + 14, "EFFECTORS & 3D BALL", Appearance::kTextPrimary, 1);
                p.RenderTogglePill(ix + 14, iy + 36, iw - 28, "Effector A (Live 3D)", cp.EffectorA.Enabled, Appearance::kAccentGreen);
                p.RenderSliderRow(ix + 14, iy + 64, iw - 28, "Effector A Size", FormatFloat2(cp.EffectorA.SizeMeters) + "m", cp.EffectorA.SizeMeters / 4.0f, Appearance::kAccentGreen);
                p.RenderTogglePill(ix + 14, iy + 98, iw - 28, "Effector B", cp.EffectorB.Enabled, Appearance::kAccentBlue);
                p.RenderSliderRow(ix + 14, iy + 126, iw - 28, "Effector Blend", FormatFloat2(cp.EffectorBlend), cp.EffectorBlend, Appearance::kAccentBlue);
                p.FillRoundedRect(ix + 14, iy + 154, (iw - 36) / 2, 22, 11, Appearance::kAccentAmber);
                p.RenderText(ix + 24, iy + 161, "Throw 3D Ball", Appearance::kBackgroundRoot, 1);
                p.FillRoundedRect(ix + 22 + (iw - 36) / 2, iy + 154, (iw - 36) / 2, 22, 11, Appearance::kBackgroundCardRaised);
                p.RenderText(ix + 36 + (iw - 36) / 2, iy + 161, "Clear Ball", Appearance::kTextSecondary, 1);
                iy += 200;

                // Card 3: Colour Ramp Bar (15 Colour Drivers)
                p.FillRoundedRect(ix, iy, iw, 96, Appearance::kCardRadiusPx, Appearance::kBackgroundCard, &Appearance::kBorderSoft);
                p.RenderText(ix + 14, iy + 14, "COLOUR RAMP (DRIVER #" + std::to_string(static_cast<uint32_t>(cp.ColourRamp.Driver)) + ")", Appearance::kTextPrimary, 1);
                const int32_t barW = iw - 28;
                for (int32_t bx = 0; bx < barW; ++bx)
                {
                    const float t = static_cast<float>(bx) / static_cast<float>(std::max(1, barW - 1));
                    const WorkspaceRgba8 c {
                        static_cast<uint8_t>(std::clamp((cp.ColourA[0] * (1.0f - t) + cp.ColourB[0] * t) * 255.0f, 0.0f, 255.0f)),
                        static_cast<uint8_t>(std::clamp((cp.ColourA[1] * (1.0f - t) + cp.ColourB[1] * t) * 255.0f, 0.0f, 255.0f)),
                        static_cast<uint8_t>(std::clamp((cp.ColourA[2] * (1.0f - t) + cp.ColourB[2] * t) * 255.0f, 0.0f, 255.0f)),
                        255u
                    };
                    p.FillRect(ix + 14 + bx, iy + 36, 1, 22, c);
                }
                p.RenderText(ix + 14, iy + 68, "HeadStyle: " + std::to_string(cp.HeadStyle) + "   GridMode: " + std::to_string(cp.GridMode), Appearance::kTextSecondary, 1);
            }
            else if (page == 1u) // Wind & FX Page (Ambient Wind + 17 Bounded Forces + Fluid Bridge)
            {
                const auto& aw = session.QueryAmbientWind();
                p.FillRoundedRect(ix, iy, iw, 174, Appearance::kCardRadiusPx, Appearance::kBackgroundCard, &Appearance::kBorderSoft);
                p.RenderText(ix + 14, iy + 14, "AMBIENT WIND FIELD", Appearance::kTextPrimary, 1);
                p.RenderTogglePill(ix + 14, iy + 36, iw - 28, "Ambient Wind Active", aw.Enabled, Appearance::kAccentGreen);
                p.RenderSliderRow(ix + 14, iy + 66, iw - 28, "Wind Speed", FormatFloat2(aw.SpeedMps) + " m/s", aw.SpeedMps / 15.0f, Appearance::kAccentBlue);
                p.RenderSliderRow(ix + 14, iy + 100, iw - 28, "Bearing", FormatFloat1(aw.BearingDegrees) + " deg", aw.BearingDegrees / 360.0f, Appearance::kAccentBlue);
                p.RenderSliderRow(ix + 14, iy + 134, iw - 28, "Turbulence", FormatFloat2(aw.Turbulence), aw.Turbulence, Appearance::kAccentAmber);
                iy += 188;

                p.FillRoundedRect(ix, iy, iw, 220, Appearance::kCardRadiusPx, Appearance::kBackgroundCard, &Appearance::kBorderSoft);
                p.RenderText(ix + 14, iy + 14, "BOUNDED FORCE MODELS (17)", Appearance::kTextPrimary, 1);
                int32_t fy = iy + 40;
                for (const auto& bf : session.QueryBoundedForces())
                {
                    p.FillRoundedRect(ix + 14, fy, iw - 28, 34, 10, Appearance::kBackgroundCardInset, &Appearance::kBorderSoft);
                    p.FillCircle(static_cast<float>(ix + 28), static_cast<float>(fy + 17), 4.0f, Appearance::kAccentBlue);
                    p.RenderText(ix + 40, fy + 13, bf.Token + " (Str " + FormatFloat1(bf.Strength) + ")", Appearance::kTextPrimary, 1);
                    fy += 42;
                }
                p.RenderText(ix + 14, iy + 188, "Fluid->Particle Forces Linked: " + std::to_string(session.QueryFluidForces().size()), Appearance::kAccentGreen, 1);
            }
            else // Presets / Timing Page
            {
                p.FillRoundedRect(ix, iy, iw, 260, Appearance::kCardRadiusPx, Appearance::kBackgroundCard, &Appearance::kBorderSoft);
                p.RenderText(ix + 14, iy + 14, "102 PARTICLE PRESETS", Appearance::kTextPrimary, 1);
                const auto presets = session.QueryPresetRegistry().QueryPresets();
                for (int32_t pi = 0; pi < 7 && pi < static_cast<int32_t>(presets.size()); ++pi)
                {
                    const int32_t py = iy + 40 + pi * 28;
                    p.FillRoundedRect(ix + 14, py, iw - 28, 24, 8, Appearance::kBackgroundCardInset);
                    p.RenderText(ix + 24, py + 8, presets[static_cast<size_t>(pi)].Name, Appearance::kTextPrimary, 1, iw - 52);
                }
            }
        }
    }
    else if (selCat == SelectionCategoryOrdinal::FluidForce)
    {
        renderPageTabs(Appearance::kForceInspectorPages, session.QueryForceInspectorPage());
        if (!session.QueryFluidForces().empty())
        {
            const auto& f = session.QueryFluidForces()[0];
            p.FillRoundedRect(ix, iy, iw, 174, Appearance::kCardRadiusPx, Appearance::kBackgroundCard, &Appearance::kBorderSoft);
            p.RenderText(ix + 14, iy + 14, f.Name, Appearance::kTextPrimary, 1);
            p.RenderSliderRow(ix + 14, iy + 42, iw - 28, "Strength", FormatFloat2(f.Strength), f.Strength / 20.0f, Appearance::kAccentBlue);
            p.RenderSliderRow(ix + 14, iy + 78, iw - 28, "Radius", FormatFloat2(f.RadiusMeters) + "m", f.RadiusMeters / 10.0f, Appearance::kAccentBlue);
            p.RenderTogglePill(ix + 14, iy + 122, iw - 28, "Enabled", f.Enabled, Appearance::kAccentGreen);
            iy += 188;

            // Project Zero XYZ Transform Matrix Card
            p.FillRoundedRect(ix, iy, iw, 148, Appearance::kCardRadiusPx, Appearance::kBackgroundCard, &Appearance::kBorderSoft);
            p.RenderText(ix + 14, iy + 14, "TRANSFORM (PROJECT ZERO)", Appearance::kTextPrimary, 1);
            const std::array<std::pair<const char*, WorkspaceRgba8>, 3> axes {{
                {"X", Appearance::kAccentRed}, {"Y", Appearance::kAccentGreen}, {"Z", Appearance::kAccentBlue}
            }};
            for (int32_t a = 0; a < 3; ++a)
            {
                const int32_t ay = iy + 40 + a * 32;
                p.FillRoundedRect(ix + 14, ay, 24, 24, 8, axes[static_cast<size_t>(a)].second);
                p.RenderText(ix + 23, ay + 8, axes[static_cast<size_t>(a)].first, Appearance::kBackgroundRoot, 1);
                p.FillRoundedRect(ix + 46, ay, iw - 60, 24, 8, Appearance::kBackgroundInput, &Appearance::kBorderSoft);
                p.RenderText(ix + 58, ay + 8, FormatFloat2(f.PositionMeters[static_cast<size_t>(a)]) + " m", Appearance::kTextPrimary, 1);
            }
        }
    }
    else // Fluid Region Inspector (Stack / Grid / Shading / Solver)
    {
        renderPageTabs(Appearance::kFluidInspectorPages, session.QueryFluidInspectorPage());
        const auto& fr = session.QueryFluidRegion();
        p.FillRoundedRect(ix, iy, iw, 198, Appearance::kCardRadiusPx, Appearance::kBackgroundCard, &Appearance::kBorderSoft);
        p.RenderText(ix + 14, iy + 14, "GAS REGION STACK", Appearance::kTextPrimary, 1);
        p.RenderSliderRow(ix + 14, iy + 44, iw - 28, "Buoyancy", FormatFloat2(fr.Buoyancy), fr.Buoyancy / 4.0f, Appearance::kAccentAmber);
        p.RenderSliderRow(ix + 14, iy + 80, iw - 28, "Vorticity", FormatFloat2(fr.Vorticity), fr.Vorticity / 2.0f, Appearance::kAccentAmber);
        p.RenderSliderRow(ix + 14, iy + 116, iw - 28, "Combustion", FormatFloat2(fr.Combustion), fr.Combustion / 3.0f, Appearance::kAccentRed);
        p.RenderSliderRow(ix + 14, iy + 152, iw - 28, "Max Cells", std::to_string(fr.MaxCells), static_cast<float>(fr.MaxCells) / 160.0f, Appearance::kAccentBlue);
        iy += 212;

        p.FillRoundedRect(ix, iy, iw, 146, Appearance::kCardRadiusPx, Appearance::kBackgroundCard, &Appearance::kBorderSoft);
        p.RenderText(ix + 14, iy + 14, "REGION CENTRE & EXTENTS", Appearance::kTextPrimary, 1);
        p.RenderText(ix + 14, iy + 44, "Grid: " + std::to_string(fr.Resolution[0]) + " x " + std::to_string(fr.Resolution[1]) + " x " + std::to_string(fr.Resolution[2]), Appearance::kTextSecondary, 1);
        p.RenderText(ix + 14, iy + 68, "Centre: " + FormatFloat2(fr.GridCentreMeters[0]) + ", " + FormatFloat2(fr.GridCentreMeters[1]) + ", " + FormatFloat2(fr.GridCentreMeters[2]), Appearance::kTextSecondary, 1);
        p.RenderText(ix + 14, iy + 92, "Sources: " + std::to_string(session.QueryFluidSources().size()) + "   Forces: " + std::to_string(session.QueryFluidForces().size()), Appearance::kTextSecondary, 1);
        p.RenderText(ix + 14, iy + 116, "Particles: " + std::to_string(session.QueryParticleClouds().size()) + " Clouds (102 Presets)", Appearance::kAccentGreen, 1);
    }

    // ============================================================================================================
    // 7. BOTTOM STATUS BAR (26px, #09090b)
    // ============================================================================================================
    p.FillRect(L.StatusBar.X, L.StatusBar.Y, L.StatusBar.W, L.StatusBar.H, Appearance::kBackgroundRoot);
    p.FillRect(L.StatusBar.X, L.StatusBar.Y, L.StatusBar.W, 1, Appearance::kBorderSoft);
    p.FillCircle(18.0f, static_cast<float>(L.StatusBar.Y + 13), 4.0f, Appearance::kAccentGreen);
    p.RenderText(28, L.StatusBar.Y + 9, "Realtime C++20", Appearance::kTextPrimary, 1);
    p.RenderText(152, L.StatusBar.Y + 9, "Solver: Unified ParticleSpace + FluidMAC", Appearance::kTextSecondary, 1);
    p.RenderText(430, L.StatusBar.Y + 9, "Presets: " + std::to_string(session.QueryPresetRegistry().QueryPresetCount()), Appearance::kAccentAmber, 1);
    p.RenderText(widthPx - 280, L.StatusBar.Y + 9, "Viewport: Decoupled Interface Ready", Appearance::kAccentBlue, 1);

    return surface;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    PPM SURFACE EXPORT
//------------------------------------------------------------------------------------------------------------------------

bool WriteSimulationWorkspaceSurfacePpm(
    const SimulationWorkspaceSurface& surface,
    const std::string& filePath)
{
    if (surface.Width <= 0 || surface.Height <= 0 || surface.Rgba8.size() < static_cast<size_t>(surface.Width) * static_cast<size_t>(surface.Height) * 4u)
    {
        return false;
    }
    std::ofstream out(filePath, std::ios::binary);
    if (!out.is_open()) return false;

    out << "P6\n" << surface.Width << " " << surface.Height << "\n255\n";
    std::vector<uint8_t> rgb;
    rgb.resize(static_cast<size_t>(surface.Width) * static_cast<size_t>(surface.Height) * 3u);
    const size_t pxCount = static_cast<size_t>(surface.Width) * static_cast<size_t>(surface.Height);
    for (size_t i = 0u; i < pxCount; ++i)
    {
        rgb[i * 3u + 0u] = surface.Rgba8[i * 4u + 0u];
        rgb[i * 3u + 1u] = surface.Rgba8[i * 4u + 1u];
        rgb[i * 3u + 2u] = surface.Rgba8[i * 4u + 2u];
    }
    out.write(reinterpret_cast<const char*>(rgb.data()), static_cast<std::streamsize>(rgb.size()));
    return out.good();
}

} // namespace Frontier::Workspaces::Simulation
