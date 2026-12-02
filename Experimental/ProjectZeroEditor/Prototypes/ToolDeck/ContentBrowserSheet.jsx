//============================================================================================================================================
//                                                     CONTENTBROWSERSHEET.JSX
//============================================================================================================================================
// 🧩 Bottom-Notch ContentBrowser & Material Browser for ToolDeck:
//   • Centered slanted SVG trapezoid notch ("ContentBrowser") with vertical 3-stop drag/snap (closed / split 48% / full 90%)
//     and horizontal notch slide
//   • 168 Engine OpenPBR Materials across 17 categories + 7 optical attribute filters, 38 ColourCodex swatches with hue filters & TOML export,
//     10 procedural/textile Patterns, 8 industrial/motorsport Stamps, 4 Look-Dev Target Shapes, and Project/Imported custom entries
//   • Direct 1-click & double-click application to Material Slots, Material Workspace, Texture Paint layers/decals, Pattern & Stamp stacks.

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Search, Grid2x2, List, Plus, Upload, Download, Copy, Trash2, Check, ArrowUpRight, Sparkles, Layers as LayersIcon,
} from "lucide-react";
import {
  MaterialRepository, MaterialCategories, MaterialOpticalFilters,
  ColourCodexRepository, ColourFilterGroups, ColourSortOptions, QueryColourFilterMatch, SortColourEntries, ExportColourCodexToml,
  PatternRepositoryEntries, StampRepositoryEntries, TargetGeometryEntries,
} from "./MaterialRepository.js";
import {
  NormalizeMaterialEntry, ConstructMaterialSphereSvgUrl, ExportMaterialToml,
  CreatePbrLayerStackPackage, ProceduralSurfaceNames,
} from "./MaterialProfileEngine.js";
import { CompiledMaterialThumb, CompiledMaterialViewport } from "./MaterialShaderCompiler.js";
import { PatternMotifSvg, StampGraphicSvg, LoomDraftSeeds } from "./PatternStampPreview.jsx";
import "./ContentBrowserSheet.css";

const CategoryRailOrder = [
  "All",
  "Materials",
  "Patterns",
  "Stamps",
  "Colours",
  "Target Shapes",
  "Images",
];

const WorkspaceDefaultCategory = {
  Material: "Materials",
  Paint: "Materials",
  Pattern: "Patterns",
  Stamp: "Stamps",
  Bake: "Target Shapes",
  Scene: "Materials",
};

function TriggerDownload(Text, FileName, Mime = "text/plain;charset=utf-8")
{
  try
  {
    if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return;
    const BlobObj = new Blob([Text], { type: Mime });
    const Href = URL.createObjectURL(BlobObj);
    const Anchor = document.createElement("a");
    Anchor.href = Href;
    Anchor.download = FileName;
    Anchor.click?.();
    setTimeout(() => URL.revokeObjectURL?.(Href), 900);
  }
  catch {}
}

function ReadableSwatchInk(Hex = "#3B82F6")
{
  const Clean = String(Hex).replace("#", "");
  if (Clean.length < 6) return "#f8fafc";
  const R = parseInt(Clean.slice(0, 2), 16) || 0;
  const G = parseInt(Clean.slice(2, 4), 16) || 0;
  const B = parseInt(Clean.slice(4, 6), 16) || 0;
  const Luma = (0.299 * R + 0.587 * G + 0.114 * B) / 255;
  return Luma > 0.58 ? "#0f172a" : "#f8fafc";
}

function GeometryIconSvgUrl(ShapeName = "Sphere")
{
  const Stroke = "#93c5fd";
  const Sub = "#cbd5e1";
  const Body = ShapeName === "Box"
    ? `<path d="M18 14h28l6 6v24l-6 6H18l-6-6V20z" fill="rgba(59,130,246,0.12)" stroke="${Stroke}" stroke-width="2.2"/><rect x="22" y="22" width="20" height="20" fill="none" stroke="${Sub}" stroke-width="1.4"/>`
    : ShapeName === "Cloth"
      ? `<path d="M12 44 C20 18, 44 18, 52 44 C42 50, 22 50, 12 44 Z" fill="rgba(59,130,246,0.16)" stroke="${Stroke}" stroke-width="2.2"/><path d="M20 42 C26 24, 38 24, 44 42" fill="none" stroke="${Sub}" stroke-width="1.3"/>`
      : ShapeName === "Patch"
        ? `<polygon points="32,14 54,28 32,42 10,28" fill="rgba(59,130,246,0.16)" stroke="${Stroke}" stroke-width="2.2"/><line x1="21" y1="21" x2="43" y2="35" stroke="${Sub}" stroke-width="1.2"/>`
        : `<circle cx="32" cy="32" r="20" fill="rgba(59,130,246,0.16)" stroke="${Stroke}" stroke-width="2.2"/><ellipse cx="32" cy="32" rx="20" ry="7" fill="none" stroke="${Sub}" stroke-width="1.3"/>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${Body}</svg>`)}`;
}

export function ContentBrowserSheet({
  WorkspaceKey = "Scene",
  Open = false,
  HeightMode = "split",        // "split" | "full"
  RequestedCategory = null,
  ToggleOpen,
  AssignHeightMode,
  ProjectEntries = [],
  UpdateProjectEntries,
  ActiveMaterialParameters = null,
  ActivePieceName = "Surface",
  ActiveSlotName = "Body finish",
  ScenePieces = [],
  AssignMaterialToObject = null,
  AddFullPbrStackToActive = null,
  CopyPbrLayerStack = null,
  PastePbrLayerStack = null,
  PbrStackClipboard = null,
  ApplyMaterialToSlot,
  OpenMaterialInWorkspace,
  AddMaterialLayerInPaint,
  ApplyPatternEntry,
  ApplyStampEntry,
  ApplyColourHex,
})
{
  const FileInputRef = useRef(null);
  const GestureRef = useRef(null);

  const [Origin, AssignOrigin] = useState("All");
  const [Category, AssignCategory] = useState("Materials");
  const [PinnedCategory, AssignPinnedCategory] = useState(false);
  const [Query, AssignQuery] = useState("");
  const [ViewMode, AssignViewMode] = useState("grid");
  const [ColourLayout, AssignColourLayout] = useState("grid");
  const [MatGroupFilter, AssignMatGroupFilter] = useState("All");
  const [MatOpticalFilter, AssignMatOpticalFilter] = useState(null);
  const [ColourHueFilter, AssignColourHueFilter] = useState("All");
  const [ColourSort, AssignColourSort] = useState("spectrum");
  const [SubGroupFilter, AssignSubGroupFilter] = useState("All");
  const [SelectedId, AssignSelectedId] = useState("engine-mat-racing-green");
  const [StatusText, AssignStatusText] = useState("");
  const [NotchOffsetPx, AssignNotchOffsetPx] = useState(0);
  const [DragHeightPct, AssignDragHeightPct] = useState(null);
  const [RenamingDraft, AssignRenamingDraft] = useState("");
  const [ChosenTargetPiece, AssignChosenTargetPiece] = useState("");

  useEffect(() =>
  {
    if (ActivePieceName) AssignChosenTargetPiece(ActivePieceName);
  }, [ActivePieceName]);

  // Sync category automatically with workspace unless pinned or explicitly requested
  useEffect(() =>
  {
    if (RequestedCategory && CategoryRailOrder.includes(RequestedCategory))
    {
      AssignCategory(RequestedCategory);
      AssignMatGroupFilter("All");
      AssignMatOpticalFilter(null);
      AssignSubGroupFilter("All");
    }
  }, [RequestedCategory, Open]);

  useEffect(() =>
  {
    if (!PinnedCategory && !RequestedCategory)
    {
      const Mapped = WorkspaceDefaultCategory[WorkspaceKey] || "Materials";
      AssignCategory(Mapped);
    }
  }, [WorkspaceKey, PinnedCategory, RequestedCategory]);

  // Assemble unified Engine + Project + Imported library
  const BuiltInEntries = useMemo(() =>
  {
    const MatEntries = MaterialRepository.map((Mat) => ({
      Id: `engine-mat-${Mat.id}`,
      Name: Mat.name,
      Category: "Materials",
      Origin: "Engine",
      Group: Mat.category || "Paint",
      SubLabel: Mat.profileTitle || Mat.label,
      Material: Mat,
    }));
    const PatEntries = PatternRepositoryEntries.map((Pat) => ({
      Id: `engine-pat-${Pat.Id}`,
      Name: Pat.Name,
      Category: "Patterns",
      Origin: "Engine",
      Group: Pat.Group,
      SubLabel: `${Pat.Group} · ${Pat.Kind}`,
      Pattern: Pat,
    }));
    const StEntries = StampRepositoryEntries.map((St) => ({
      Id: `engine-st-${St.Id}`,
      Name: St.Name,
      Category: "Stamps",
      Origin: "Engine",
      Group: St.Group,
      SubLabel: `${St.Group} · ${St.Kind}`,
      Stamp: St,
    }));
    const ColEntries = ColourCodexRepository.map((Col) => ({
      Id: `engine-col-${Col.Id}`,
      Name: Col.Name,
      Category: "Colours",
      Origin: "Engine",
      Group: Col.HueCategory,
      SubLabel: `${Col.Hex} · ${Col.Group}`,
      Colour: Col,
    }));
    const GeoEntries = TargetGeometryEntries.map((Geo) => ({
      Id: `engine-geo-${Geo.Id}`,
      Name: Geo.Name,
      Category: "Target Shapes",
      Origin: "Engine",
      Group: Geo.Group,
      SubLabel: Geo.PolyCount,
      Geometry: Geo,
    }));
    return [...MatEntries, ...PatEntries, ...StEntries, ...ColEntries, ...GeoEntries];
  }, []);

  const FullLibrary = useMemo(
    () => [...ProjectEntries, ...BuiltInEntries],
    [ProjectEntries, BuiltInEntries],
  );

  const Needle = Query.trim().toLowerCase();

  // Filtered entries for center grid/list
  const VisibleEntries = useMemo(() =>
  {
    const Base = FullLibrary.filter((EntryObj) =>
    {
      if (Origin !== "All" && EntryObj.Origin !== Origin) return false;
      if (Category !== "All" && EntryObj.Category !== Category) return false;
      if (Needle)
      {
        const Hay = `${EntryObj.Name} ${EntryObj.Group || ""} ${EntryObj.SubLabel || ""} ${EntryObj.Material?.description || ""} ${EntryObj.Colour?.Hex || ""}`.toLowerCase();
        if (!Hay.includes(Needle)) return false;
      }
      if (Category === "Materials" && EntryObj.Category === "Materials")
      {
        if (MatGroupFilter !== "All" && EntryObj.Group !== MatGroupFilter) return false;
        if (MatOpticalFilter)
        {
          const Rule = MaterialOpticalFilters.find((F) => F.Id === MatOpticalFilter);
          if (Rule && !Rule.Test(EntryObj.Material || {})) return false;
        }
      }
      if ((Category === "Patterns" || Category === "Stamps") && SubGroupFilter !== "All")
      {
        if (EntryObj.Group !== SubGroupFilter) return false;
      }
      return true;
    });

    if (Category === "Colours")
    {
      const HueFiltered = Base.filter((EntryObj) => QueryColourFilterMatch(EntryObj.Colour, ColourHueFilter));
      const SortedColours = SortColourEntries(HueFiltered.map((I) => I.Colour), ColourSort);
      const OrderLookup = new Map(SortedColours.map((C, Idx) => [C.Id || C.Hex, Idx]));
      return [...HueFiltered].sort(
        (A, B) => (OrderLookup.get(A.Colour?.Id || A.Colour?.Hex) ?? 0) - (OrderLookup.get(B.Colour?.Id || B.Colour?.Hex) ?? 0),
      );
    }
    return Base;
  }, [FullLibrary, Origin, Category, Needle, MatGroupFilter, MatOpticalFilter, SubGroupFilter, ColourHueFilter, ColourSort]);

  const CurrentEntry = useMemo(
    () => VisibleEntries.find((EntryObj) => EntryObj.Id === SelectedId) || VisibleEntries[0] || null,
    [SelectedId, VisibleEntries],
  );

  useEffect(() =>
  {
    if (CurrentEntry) AssignRenamingDraft(CurrentEntry.Name);
  }, [CurrentEntry?.Id]);

  const Announce = (Msg) =>
  {
    AssignStatusText(Msg);
  };

  // Create new Project Material or Project Colour
  const CreateBlankProjectMaterial = () =>
  {
    const FreshMat = NormalizeMaterialEntry({
      id: `proj-mat-${Date.now().toString(36).slice(-4)}`,
      name: `Custom Finish ${ProjectEntries.filter((E) => E.Category === "Materials").length + 1}`,
      category: "Paint",
      color: "#3b82f6",
      roughness: 0.24,
      metalness: 0.65,
      coat: 0.88,
      coatRoughness: 0.08,
      flakes: 0.42,
      colors: ["#93c5fd", "#60a5fa", "#dbeafe"],
      description: "Project-authored OpenPBR surface finish.",
    });
    const RecordEntry = {
      Id: `proj-${FreshMat.id}`,
      Name: FreshMat.name,
      Category: "Materials",
      Origin: "Project",
      Group: FreshMat.category,
      SubLabel: "Project · OpenPBR",
      Material: FreshMat,
    };
    UpdateProjectEntries?.([RecordEntry, ...ProjectEntries]);
    AssignCategory("Materials");
    AssignSelectedId(RecordEntry.Id);
    Announce(`Created "${RecordEntry.Name}" in Project library`);
  };

  const SaveActiveSlotMaterial = () =>
  {
    const Source = NormalizeMaterialEntry(ActiveMaterialParameters || {});
    const CopyId = `saved-${Date.now().toString(36).slice(-4)}`;
    const SavedName = `${ActivePieceName} · ${ActiveSlotName}`;
    const SavedMat = { ...Source, id: CopyId, name: SavedName };
    const RecordEntry = {
      Id: `proj-${CopyId}`,
      Name: SavedName,
      Category: "Materials",
      Origin: "Project",
      Group: SavedMat.category || "Paint",
      SubLabel: `Saved · ${SavedMat.profileTitle || "OpenPBR"}`,
      Material: SavedMat,
    };
    UpdateProjectEntries?.([RecordEntry, ...ProjectEntries]);
    AssignCategory("Materials");
    AssignSelectedId(RecordEntry.Id);
    Announce(`Saved "${SavedName}" into Project library`);
  };

  const CreateProjectColour = () =>
  {
    const Id = `proj-col-${Date.now().toString(36).slice(-4)}`;
    const Swatch = {
      Id,
      Name: `Project Swatch ${ProjectEntries.filter((E) => E.Category === "Colours").length + 1}`,
      Hex: "#3B82F6",
      Group: "Project",
      HueCategory: "Blues",
      Hue: 217,
      Saturation: 91,
      Lightness: 60,
      RGB: [59, 130, 246],
      CMYK: [76, 47, 0, 4],
    };
    const RecordEntry = {
      Id,
      Name: Swatch.Name,
      Category: "Colours",
      Origin: "Project",
      Group: "Blues",
      SubLabel: `${Swatch.Hex} · Project`,
      Colour: Swatch,
    };
    UpdateProjectEntries?.([RecordEntry, ...ProjectEntries]);
    AssignCategory("Colours");
    AssignSelectedId(RecordEntry.Id);
    Announce(`Added "${Swatch.Name}" to Colours`);
  };

  const IntakeImportedFiles = (Ev) =>
  {
    const Files = Array.from(Ev.target.files || []);
    if (!Files.length) return;
    Files.forEach((FileObj) =>
    {
      const Lower = FileObj.name.toLowerCase();
      if (Lower.endsWith(".json"))
      {
        const Reader = new FileReader();
        Reader.onload = () =>
        {
          try
          {
            const Parsed = JSON.parse(String(Reader.result || "{}"));
            const Norm = NormalizeMaterialEntry(Parsed);
            const RecId = `imp-mat-${Date.now().toString(36).slice(-4)}`;
            const Rec = {
              Id: RecId,
              Name: Norm.name || FileObj.name.replace(/\.json$/i, ""),
              Category: "Materials",
              Origin: "Imported",
              Group: Norm.category || "Paint",
              SubLabel: `Imported · ${Norm.profileTitle || "OpenPBR"}`,
              Material: { ...Norm, id: RecId },
            };
            UpdateProjectEntries?.((Prev) => [Rec, ...Prev]);
            AssignCategory("Materials");
            AssignSelectedId(RecId);
            Announce(`Imported material "${Rec.Name}"`);
          }
          catch
          {
            Announce(`Could not parse ${FileObj.name}`);
          }
        };
        Reader.readAsText(FileObj);
      }
      else if (FileObj.type.startsWith("image/") || Lower.endsWith(".svg"))
      {
        const Reader = new FileReader();
        Reader.onload = () =>
        {
          const DataUrl = String(Reader.result || "");
          const RecId = `imp-img-${Date.now().toString(36).slice(-4)}`;
          const Rec = {
            Id: RecId,
            Name: FileObj.name,
            Category: "Images",
            Origin: "Imported",
            Group: "Imported",
            SubLabel: "Imported image",
            ImageUrl: DataUrl,
          };
          UpdateProjectEntries?.((Prev) => [Rec, ...Prev]);
          AssignCategory("Images");
          AssignSelectedId(RecId);
          Announce(`Imported image "${FileObj.name}"`);
        };
        Reader.readAsDataURL(FileObj);
      }
    });
    Ev.target.value = "";
  };

  const TriggerPrimaryApply = (Entry) =>
  {
    if (!Entry) return;
    if (Entry.Category === "Materials" && Entry.Material)
    {
      ApplyMaterialToSlot?.(Entry.Material);
      Announce(`Applied "${Entry.Name}" to ${ActivePieceName} · ${ActiveSlotName}`);
    }
    else if (Entry.Category === "Patterns" && Entry.Pattern)
    {
      ApplyPatternEntry?.(Entry.Pattern, "pattern");
      Announce(`Loaded pattern "${Entry.Name}"`);
    }
    else if (Entry.Category === "Stamps" && Entry.Stamp)
    {
      ApplyStampEntry?.(Entry.Stamp, "stamp");
      Announce(`Loaded stamp "${Entry.Name}"`);
    }
    else if (Entry.Category === "Colours" && Entry.Colour)
    {
      ApplyColourHex?.(Entry.Colour.Hex, Entry.Name);
      Announce(`Applied colour ${Entry.Name} (${Entry.Colour.Hex})`);
    }
  };

  // Vertical 3-stop drag & horizontal notch slide
  const BeginDrag = (Ev, FromNotch = false) =>
  {
    if (Ev.button !== undefined && Ev.button !== 0) return;
    GestureRef.current = {
      StartX: Ev.clientX ?? 0,
      StartY: Ev.clientY ?? 0,
      StartOffset: NotchOffsetPx,
      StartPct: Open ? (HeightMode === "full" ? 88 : 48) : 0,
      Axis: null,
      FromNotch,
      Moved: false,
    };
    const Move = (MoveEv) =>
    {
      const G = GestureRef.current;
      if (!G) return;
      const Dx = (MoveEv.clientX ?? 0) - G.StartX;
      const Dy = (MoveEv.clientY ?? 0) - G.StartY;
      if (!G.Axis && Math.hypot(Dx, Dy) > 6)
      {
        G.Axis = FromNotch && Math.abs(Dx) > Math.abs(Dy) ? "X" : "Y";
        G.Moved = true;
      }
      if (G.Axis === "X" && FromNotch)
      {
        const MaxShift = Math.max(80, ((window.innerWidth || 1280) - 280) / 2);
        AssignNotchOffsetPx(Math.max(-MaxShift, Math.min(MaxShift, G.StartOffset + Dx)));
      }
      else if (G.Axis === "Y")
      {
        const WinH = Math.max(500, window.innerHeight || 900);
        const DeltaPct = (-Dy / WinH) * 100;
        const NextPct = Math.max(0, Math.min(90, G.StartPct + DeltaPct));
        AssignDragHeightPct(NextPct);
      }
    };
    const Up = () =>
    {
      const G = GestureRef.current;
      GestureRef.current = null;
      window.removeEventListener("pointermove", Move);
      window.removeEventListener("pointerup", Up);
      if (G?.Axis === "Y" && DragHeightPct !== null)
      {
        if (DragHeightPct < 18) ToggleOpen?.(false);
        else if (DragHeightPct < 68) { ToggleOpen?.(true); AssignHeightMode?.("split"); }
        else { ToggleOpen?.(true); AssignHeightMode?.("full"); }
      }
      AssignDragHeightPct(null);
    };
    window.addEventListener("pointermove", Move);
    window.addEventListener("pointerup", Up);
  };

  // Category-specific filter options
  const MaterialCategoryCounts = useMemo(() =>
  {
    const Pool = FullLibrary.filter((I) => I.Category === "Materials" && (Origin === "All" || I.Origin === Origin));
    return Object.fromEntries(
      MaterialCategories.map((Cat) => [Cat, Cat === "All" ? Pool.length : Pool.filter((I) => I.Group === Cat).length]),
    );
  }, [FullLibrary, Origin]);

  const SubGroupsForActive = useMemo(() =>
  {
    if (Category !== "Patterns" && Category !== "Stamps") return [];
    const Pool = FullLibrary.filter((I) => I.Category === Category);
    return ["All", ...Array.from(new Set(Pool.map((I) => I.Group).filter(Boolean)))];
  }, [FullLibrary, Category]);

  const ResolvedHeightStyle = DragHeightPct !== null
    ? `${DragHeightPct.toFixed(1)}%`
    : HeightMode === "full"
      ? "88%"
      : "48%";

  const RenderEntryThumb = (Entry, Size = 56) =>
  {
    if (Entry.Category === "Materials" && Entry.Material)
    {
      return <CompiledMaterialThumb Params={Entry.Material} Size={Size} Alt={Entry.Name} />;
    }
    if (Entry.Category === "Colours" && Entry.Colour)
    {
      return <i className="cb-colour-disc" style={{ background: Entry.Colour.Hex }} />;
    }
    if (Entry.Category === "Patterns" && Entry.Pattern)
    {
      const P = Entry.Pattern;
      const LayerPreview = {
        Key: P.Id,
        Name: P.Name,
        Kind: P.Kind || "Motif",
        Visible: true,
        Opacity: 100,
        Motif: P.Motif || "hexagon",
        FillEnabled: true,
        FillColour: P.FillColour || "#3b82f6",
        StrokeEnabled: Boolean(P.StrokeEnabled),
        StrokeColour: P.StrokeColour || "#dbeafe",
        Scale: P.Scale || 78,
        LoomMatrix: LoomDraftSeeds[P.LoomDraft || "Twill2x2"]?.Matrix || LoomDraftSeeds.Twill2x2.Matrix,
        WarpColour: P.WarpColour || "#253042",
        WeftColour: P.WeftColour || "#121722",
        YarnWidth: P.YarnWidth || 84,
      };
      return <PatternMotifSvg Layers={[LayerPreview]} Repeat={2} Size={Size} Rounded />;
    }
    if (Entry.Category === "Stamps" && Entry.Stamp)
    {
      const S = Entry.Stamp;
      const StampPreview = {
        Key: S.Id,
        Name: S.Name,
        Kind: S.Kind || "Vector",
        Visible: true,
        Opacity: 100,
        Shape: S.Shape || "hexagon",
        Motif: S.Shape || "hexagon",
        FillEnabled: true,
        FillColour: S.FillColour || "#2563eb",
        StrokeEnabled: true,
        StrokeColour: S.StrokeColour || "#f8fafc",
        StrokeThickness: 4,
        StampText: S.StampText || "74",
        TextRuns: [{ Id: "r1", Text: S.StampText || "74", Font: S.Font || "DM Sans", Size: S.FontSize || 42, Weight: 800, Colour: S.StrokeColour || "#f8fafc" }],
        Scale: 84,
      };
      return <StampGraphicSvg Layers={[StampPreview]} Backdrop="#162033" Size={Size} Rounded />;
    }
    if (Entry.Category === "Target Shapes" && Entry.Geometry)
    {
      return <img src={GeometryIconSvgUrl(Entry.Geometry.PreviewShape)} alt={Entry.Name} draggable={false} />;
    }
    if (Entry.Category === "Images" && Entry.ImageUrl)
    {
      return <img src={Entry.ImageUrl} alt={Entry.Name} draggable={false} />;
    }
    return <LayersIcon size={22} />;
  };

  return (
    <>
      {/* Centered Bottom Trapezoid Notch Handle */}
      <div className="cb-notch-anchor" style={{ transform: `translateX(calc(-50% + ${NotchOffsetPx}px))` }}>
        <button
          type="button"
          className={"cb-notch" + (Open ? " open" : "")}
          aria-expanded={Open}
          aria-label="Toggle ContentBrowser"
          onPointerDown={(Ev) => BeginDrag(Ev, true)}
          onClick={() => ToggleOpen?.(!Open)}
        >
          <svg className="cb-notch-bg" viewBox="0 0 220 26" preserveAspectRatio="none" aria-hidden="true">
            <path d="M 0 26 L 16 2 Q 19 0 24 0 L 196 0 Q 201 0 204 2 L 220 26 Z" />
          </svg>
          <span>ContentBrowser</span>
          <span className="cb-notch-count">{FullLibrary.length}</span>
        </button>
      </div>

      {/* Sliding Bottom ContentBrowser Drawer */}
      {Open && (
        <section
          className={"cb-sheet-shell" + (DragHeightPct !== null ? " dragging" : "")}
          style={{ height: ResolvedHeightStyle }}
          aria-label="ContentBrowser"
          data-height-mode={HeightMode}
        >
          <div className="cb-drag-grip" onPointerDown={(Ev) => BeginDrag(Ev, false)} title="Drag to resize ContentBrowser">
            <i />
          </div>

          {/* 1. Header */}
          <header className="cb-header">
            <div className="cb-title-block">
              <span className="cb-eyebrow">CONTENT / REPOSITORY</span>
              <h2>ContentBrowser <small>{FullLibrary.length} entries</small></h2>
            </div>

            <div className="cb-header-controls">
              <button
                type="button"
                className={"cb-btn" + (PinnedCategory ? " pinned" : "")}
                title="Toggle automatic workspace category sync"
                onClick={() => AssignPinnedCategory((P) => !P)}
              >
                {PinnedCategory ? "Pinned · Unlock" : `Auto · ${WorkspaceKey}`}
              </button>
              <button type="button" className="cb-btn" onClick={CreateBlankProjectMaterial}>
                <Plus size={11} />
                <span>Material</span>
              </button>
              <button type="button" className="cb-btn" onClick={SaveActiveSlotMaterial}>
                <Sparkles size={11} />
                <span>Save Active Material</span>
              </button>
              <button type="button" className="cb-btn" onClick={CreateProjectColour}>
                <Plus size={11} />
                <span>Colour</span>
              </button>
              {Category === "Colours" && (
                <button
                  type="button"
                  className="cb-btn"
                  onClick={() =>
                  {
                    const AllCols = FullLibrary.filter((I) => I.Category === "Colours").map((I) => I.Colour);
                    TriggerDownload(ExportColourCodexToml(AllCols), "ColourCodex.toml", "text/plain;charset=utf-8");
                    Announce(`Exported ${AllCols.length} colours to ColourCodex.toml`);
                  }}
                >
                  <Download size={11} />
                  <span>Export .toml</span>
                </button>
              )}
              <button type="button" className="cb-btn primary" onClick={() => FileInputRef.current?.click()}>
                <Upload size={11} />
                <span>Import files</span>
              </button>
              <input
                ref={FileInputRef}
                type="file"
                multiple
                hidden
                accept=".json,.toml,.svg,image/*"
                aria-label="Import ContentBrowser files"
                onChange={IntakeImportedFiles}
              />
              <button
                type="button"
                className="cb-btn"
                aria-pressed={HeightMode === "split"}
                onClick={() => AssignHeightMode?.(HeightMode === "split" ? "full" : "split")}
              >
                {HeightMode === "split" ? "⬜ Full" : "⬒ Split"}
              </button>
              <button type="button" className="cb-btn close" aria-label="Close ContentBrowser" onClick={() => ToggleOpen?.(false)}>
                ×
              </button>
            </div>
          </header>

          {/* 2. Origin Tabs + Search + View Switch */}
          <div className="cb-tools">
            <div className="cb-origin-tabs" role="group" aria-label="Content origin">
              {["All", "Project", "Imported", "Engine"].map((Orig) => (
                <button key={Orig} type="button" aria-pressed={Origin === Orig} onClick={() => AssignOrigin(Orig)}>
                  {Orig}
                </button>
              ))}
            </div>

            <div className="cb-search-wrap">
              <Search size={12} />
              <input
                type="search"
                value={Query}
                placeholder={`Search ${FullLibrary.length} materials, patterns, stamps, colours…`}
                aria-label="Search ContentBrowser"
                onChange={(Ev) => AssignQuery(Ev.target.value)}
              />
              {Query && (
                <button type="button" className="cb-search-clear" aria-label="Clear search" onClick={() => AssignQuery("")}>
                  ×
                </button>
              )}
            </div>

            {Category === "Colours" ? (
              <div className="cb-view-switch" role="group" aria-label="Colour layout">
                {[
                  { Id: "grid", Label: "Grid" },
                  { Id: "colour-vertical", Label: "Vertical" },
                  { Id: "colour-horizontal", Label: "Horizontal" },
                ].map((Opt) => (
                  <button
                    key={Opt.Id}
                    type="button"
                    aria-pressed={ColourLayout === Opt.Id}
                    onClick={() => AssignColourLayout(Opt.Id)}
                  >
                    {Opt.Label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="cb-view-switch" role="group" aria-label="Content layout">
                <button type="button" aria-pressed={ViewMode === "grid"} onClick={() => AssignViewMode("grid")}>
                  <Grid2x2 size={11} />
                  <span>Grid</span>
                </button>
                <button type="button" aria-pressed={ViewMode === "list"} onClick={() => AssignViewMode("list")}>
                  <List size={11} />
                  <span>List</span>
                </button>
              </div>
            )}
          </div>

          {/* 3. Dynamic Sub-Filter Bar */}
          {Category === "Materials" && (
            <div className="cb-filter-bar" role="region" aria-label="Material filters">
              <span className="cb-filter-label">Categories</span>
              <div className="cb-filter-chips">
                {MaterialCategories.map((Cat) => (
                  <button
                    key={Cat}
                    type="button"
                    className="cb-chip"
                    aria-pressed={MatGroupFilter === Cat}
                    onClick={() =>
                    {
                      AssignMatGroupFilter(Cat);
                      if (Cat === "All") AssignMatOpticalFilter(null);
                    }}
                  >
                    <span>{Cat}</span>
                    <small>{MaterialCategoryCounts[Cat] ?? 0}</small>
                  </button>
                ))}
              </div>
              <i className="cb-filter-sep" />
              <span className="cb-filter-label">Optics</span>
              <div className="cb-filter-chips">
                {MaterialOpticalFilters.map((Opt) => (
                  <button
                    key={Opt.Id}
                    type="button"
                    className="cb-chip"
                    aria-pressed={MatOpticalFilter === Opt.Id}
                    onClick={() => AssignMatOpticalFilter((Cur) => (Cur === Opt.Id ? null : Opt.Id))}
                  >
                    <span>{Opt.Label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {Category === "Colours" && (
            <div className="cb-filter-bar" role="region" aria-label="Colour filters">
              <span className="cb-filter-label">Hue Filters</span>
              <div className="cb-filter-chips">
                {ColourFilterGroups.map((Grp) => (
                  <button
                    key={Grp}
                    type="button"
                    className="cb-chip"
                    aria-pressed={ColourHueFilter === Grp}
                    onClick={() => AssignColourHueFilter(Grp)}
                  >
                    <span>{Grp}</span>
                  </button>
                ))}
              </div>
              <label className="cb-sort-select">
                <span>Sort</span>
                <select aria-label="Sort colours" value={ColourSort} onChange={(Ev) => AssignColourSort(Ev.target.value)}>
                  {ColourSortOptions.map((Opt) => (
                    <option key={Opt.Id} value={Opt.Id}>{Opt.Label}</option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {(Category === "Patterns" || Category === "Stamps") && SubGroupsForActive.length > 1 && (
            <div className="cb-filter-bar" role="region" aria-label={`${Category} group filters`}>
              <span className="cb-filter-label">Groups</span>
              <div className="cb-filter-chips">
                {SubGroupsForActive.map((Grp) => (
                  <button
                    key={Grp}
                    type="button"
                    className="cb-chip"
                    aria-pressed={SubGroupFilter === Grp}
                    onClick={() => AssignSubGroupFilter(Grp)}
                  >
                    <span>{Grp}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 4. 3-Pane Body */}
          <div className="cb-body">
            {/* Left Category Rail */}
            <nav className="cb-rail" aria-label="ContentBrowser categories">
              {CategoryRailOrder.map((CatName) =>
              {
                const Count = FullLibrary.filter(
                  (I) => (CatName === "All" || I.Category === CatName) && (Origin === "All" || I.Origin === Origin),
                ).length;
                return (
                  <button
                    key={CatName}
                    type="button"
                    aria-pressed={Category === CatName}
                    onClick={() =>
                    {
                      AssignCategory(CatName);
                      AssignPinnedCategory(true);
                      AssignSubGroupFilter("All");
                    }}
                  >
                    <span>{CatName}</span>
                    <small>{Count}</small>
                  </button>
                );
              })}
              <p className="cb-rail-note">
                Double-click any entry to apply directly to {ActivePieceName}.
              </p>
            </nav>

            {/* Center Results Grid / List */}
            <section className="cb-results">
              <header className="cb-results-head">
                <strong>
                  {Category === "Materials" && MatGroupFilter !== "All"
                    ? `Materials · ${MatGroupFilter}`
                    : Category === "All"
                      ? "All repository entries"
                      : Category}
                </strong>
                <span>{VisibleEntries.length} results</span>
              </header>

              <div
                className={
                  "cb-grid " +
                  (Category === "Colours" ? ColourLayout : ViewMode)
                }
              >
                {VisibleEntries.map((EntryObj) =>
                {
                  const Chosen = CurrentEntry?.Id === EntryObj.Id;
                  const StripStyle = Category === "Colours" && ColourLayout !== "grid" && EntryObj.Colour
                    ? { background: EntryObj.Colour.Hex, color: ReadableSwatchInk(EntryObj.Colour.Hex) }
                    : undefined;
                  return (
                    <button
                      key={EntryObj.Id}
                      type="button"
                      className={"cb-tile" + (Chosen ? " selected" : "")}
                      style={StripStyle}
                      draggable={Boolean(EntryObj.Category === "Materials" && EntryObj.Material)}
                      onDragStart={(Ev) =>
                      {
                        if (EntryObj.Category === "Materials" && EntryObj.Material && Ev.dataTransfer)
                        {
                          const Payload = JSON.stringify(EntryObj.Material);
                          Ev.dataTransfer.effectAllowed = "copy";
                          Ev.dataTransfer.setData("application/x-frontier-material", Payload);
                          Ev.dataTransfer.setData("text/frontier-material", Payload);
                        }
                      }}
                      onClick={() => AssignSelectedId(EntryObj.Id)}
                      onDoubleClick={() => TriggerPrimaryApply(EntryObj)}
                    >
                      {!(Category === "Colours" && ColourLayout !== "grid") && (
                        <span className="cb-tile-thumb">
                          {RenderEntryThumb(EntryObj, ViewMode === "list" ? 34 : 56)}
                        </span>
                      )}
                      <span className="cb-tile-copy">
                        <strong style={StripStyle ? { color: StripStyle.color } : undefined}>{EntryObj.Name}</strong>
                        <small style={StripStyle ? { color: StripStyle.color, opacity: 0.8 } : undefined}>{EntryObj.SubLabel}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Right CONTENT DETAILS Inspector */}
            <aside className="cb-details" aria-label="Content details">
              <span className="cb-details-eyebrow">CONTENT DETAILS · {CurrentEntry?.Origin?.toUpperCase() || "ENGINE"}</span>

              {CurrentEntry ? (
                <>
                  {CurrentEntry.Category === "Colours" && CurrentEntry.Colour ? (
                    <div
                      className="cb-details-swatch-hero"
                      style={{
                        background: CurrentEntry.Colour.Hex,
                        color: ReadableSwatchInk(CurrentEntry.Colour.Hex),
                      }}
                    >
                      <span>{CurrentEntry.Name}</span>
                      <span>{CurrentEntry.Colour.Hex}</span>
                    </div>
                  ) : CurrentEntry.Category === "Materials" && CurrentEntry.Material ? (
                    <div className="cb-details-hero cb-details-compiled-hero">
                      <CompiledMaterialViewport Params={CurrentEntry.Material} Width={244} Height={138} />
                    </div>
                  ) : (
                    <div className="cb-details-hero">
                      {RenderEntryThumb(CurrentEntry, 92)}
                    </div>
                  )}

                  <h3>{CurrentEntry.Name}</h3>

                  {/* Material Details & Parameters */}
                  {CurrentEntry.Category === "Materials" && CurrentEntry.Material && (() =>
                  {
                    const StackPkg = CreatePbrLayerStackPackage(CurrentEntry.Material);
                    const TargetObjectName = ChosenTargetPiece || ActivePieceName;
                    return (
                      <>
                        <p className="cb-details-desc">
                          {CurrentEntry.Material.description || CurrentEntry.Material.profileCaption || "Physical OpenPBR surface material."}
                        </p>
                        {CurrentEntry.Material.colors?.length > 1 && (
                          <div
                            className="cb-flake-bar"
                            title="Flake / multi-tone colour array"
                            style={{ background: `linear-gradient(90deg, ${CurrentEntry.Material.colors.join(", ")})` }}
                          />
                        )}
                        <div className="cb-spec-grid">
                          <div className="cb-spec-cell">
                            <span>Profile</span>
                            <strong>{CurrentEntry.Material.profileTitle || "OpenPBR"}</strong>
                          </div>
                          <div className="cb-spec-cell">
                            <span>GLSL Unit</span>
                            <strong>{ProceduralSurfaceNames[CurrentEntry.Material.surfaceCode ?? 0] || "Homogeneous"}</strong>
                          </div>
                          <div className="cb-spec-cell">
                            <span>Roughness</span>
                            <strong>{Math.round((CurrentEntry.Material.roughness ?? 0.3) * 100)}%</strong>
                          </div>
                          <div className="cb-spec-cell">
                            <span>Metalness</span>
                            <strong>{Math.round((CurrentEntry.Material.metalness ?? 0) * 100)}%</strong>
                          </div>
                          <div className="cb-spec-cell">
                            <span>Clearcoat</span>
                            <strong>{Math.round((CurrentEntry.Material.coat ?? 0) * 100)}%</strong>
                          </div>
                          <div className="cb-spec-cell">
                            <span>PBR Stack</span>
                            <strong>{StackPkg.LayerCount} Layers · {StackPkg.ChannelList.length} Ch</strong>
                          </div>
                        </div>

                        {/* Scene Object Assignment Target Picker */}
                        {ScenePieces.length > 0 && AssignMaterialToObject && (
                          <div
                            className="cb-assign-target-box"
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              gap: 5,
                              padding: "7px 8px",
                              borderRadius: 6,
                              background: "rgba(15, 23, 42, 0.55)",
                              border: "1px solid rgba(148, 163, 184, 0.18)",
                              marginBottom: 6,
                            }}
                          >
                            <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 10, color: "#94a3b8" }}>
                              <span>Target Scene Object</span>
                              <select
                                className="cb-target-object-select"
                                aria-label="Target Scene Object"
                                value={TargetObjectName}
                                onChange={(Ev) => AssignChosenTargetPiece(Ev.target.value)}
                                style={{
                                  background: "#0f172a",
                                  color: "#f1f5f9",
                                  border: "1px solid rgba(148, 163, 184, 0.28)",
                                  borderRadius: 4,
                                  padding: "2px 6px",
                                  fontSize: 11,
                                  maxWidth: 145,
                                }}
                              >
                                {ScenePieces.map((P) => (
                                  <option key={P.Name} value={P.Name}>{P.Name}</option>
                                ))}
                              </select>
                            </label>
                            <button
                              type="button"
                              className="cb-assign-object-btn"
                              onClick={() =>
                              {
                                AssignMaterialToObject(TargetObjectName, CurrentEntry.Material, "assign");
                                Announce(`Assigned "${CurrentEntry.Name}" + PBR Stack to ${TargetObjectName}`);
                              }}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: 6,
                                padding: "5px 8px",
                                borderRadius: 5,
                                background: "rgba(37, 99, 235, 0.22)",
                                border: "1px solid rgba(59, 130, 246, 0.55)",
                                color: "#dbeafe",
                                fontSize: 11,
                                fontWeight: 600,
                                cursor: "pointer",
                              }}
                            >
                              <Check size={12} />
                              <span>Assign to {TargetObjectName}</span>
                            </button>
                          </div>
                        )}

                        <div className="cb-details-controls">
                          <button
                            type="button"
                            className="primary"
                            onClick={() => TriggerPrimaryApply(CurrentEntry)}
                          >
                            <Check size={12} />
                            <span>Apply to {ActiveSlotName}</span>
                          </button>
                          <button
                            type="button"
                            className="cb-add-pbr-stack-btn"
                            onClick={() =>
                            {
                              if (AddFullPbrStackToActive)
                              {
                                AddFullPbrStackToActive(CurrentEntry.Material, TargetObjectName);
                                Announce(`Added full ${StackPkg.LayerCount}-layer PBR stack "${CurrentEntry.Name}"`);
                              }
                              else
                              {
                                AddMaterialLayerInPaint?.(CurrentEntry.Material);
                                Announce(`Added "${CurrentEntry.Name}" layer to Texture Paint`);
                              }
                            }}
                          >
                            <Plus size={12} />
                            <span>+ Add Full PBR LayerStack ({StackPkg.LayerCount})</span>
                          </button>
                          <button
                            type="button"
                            className="cb-copy-pbr-stack-btn"
                            onClick={() =>
                            {
                              CopyPbrLayerStack?.(CurrentEntry.Material);
                              Announce(`Copied "${CurrentEntry.Name}" Full PBR LayerStack (${StackPkg.LayerCount} layers)`);
                            }}
                          >
                            <Copy size={12} />
                            <span>Copy Full PBR LayerStack</span>
                          </button>
                          {PbrStackClipboard && PastePbrLayerStack && (
                            <button
                              type="button"
                              className="cb-paste-pbr-stack-btn"
                              onClick={() =>
                              {
                                PastePbrLayerStack(TargetObjectName);
                                Announce(`Pasted PBR LayerStack "${PbrStackClipboard.MaterialName}" onto ${TargetObjectName}`);
                              }}
                            >
                              <LayersIcon size={12} />
                              <span>Paste Stack ({PbrStackClipboard.MaterialName})</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                            {
                              OpenMaterialInWorkspace?.(CurrentEntry.Material);
                              Announce(`Opened "${CurrentEntry.Name}" in Material workspace`);
                            }}
                          >
                            <ArrowUpRight size={12} />
                            <span>Open in Material Workspace</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                            {
                              AddMaterialLayerInPaint?.(CurrentEntry.Material);
                              Announce(`Added "${CurrentEntry.Name}" layer to Texture Paint`);
                            }}
                          >
                            <LayersIcon size={12} />
                            <span>Add Layer in Texture Paint</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                            {
                              const DupId = `dup-${Date.now().toString(36).slice(-4)}`;
                              const DupName = `${CurrentEntry.Name} Copy`;
                              const DupRec = {
                                Id: `proj-${DupId}`,
                                Name: DupName,
                                Category: "Materials",
                                Origin: "Project",
                                Group: CurrentEntry.Material.category,
                                SubLabel: `Project · ${CurrentEntry.Material.profileTitle}`,
                                Material: { ...CurrentEntry.Material, id: DupId, name: DupName },
                              };
                              UpdateProjectEntries?.([DupRec, ...ProjectEntries]);
                              AssignSelectedId(DupRec.Id);
                              Announce(`Duplicated "${DupName}" to Project`);
                            }}
                          >
                            <Copy size={11} />
                            <span>Duplicate to Project</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                            {
                              const Payload = JSON.stringify({
                                Format: "Frontier.MaterialSpace.v2",
                                Material: CurrentEntry.Material,
                                PbrLayerStack: StackPkg,
                              }, null, 2);
                              TriggerDownload(Payload, `${CurrentEntry.Name.replace(/\s+/g, "_")}.material.json`, "application/json");
                              Announce(`Exported ${CurrentEntry.Name}.material.json`);
                            }}
                          >
                            <Download size={11} />
                            <span>Export .material.json</span>
                          </button>
                        </div>
                      </>
                    );
                  })()}

                  {/* Pattern Details */}
                  {CurrentEntry.Category === "Patterns" && CurrentEntry.Pattern && (
                    <div className="cb-details-controls">
                      <button type="button" className="primary" onClick={() => ApplyPatternEntry?.(CurrentEntry.Pattern, "pattern")}>
                        <ArrowUpRight size={12} />
                        <span>Open in Pattern Workspace</span>
                      </button>
                      <button type="button" onClick={() => ApplyPatternEntry?.(CurrentEntry.Pattern, "paint-decal")}>
                        <LayersIcon size={12} />
                        <span>Add as Pattern Decal in Paint</span>
                      </button>
                    </div>
                  )}

                  {/* Stamp Details */}
                  {CurrentEntry.Category === "Stamps" && CurrentEntry.Stamp && (
                    <div className="cb-details-controls">
                      <button type="button" className="primary" onClick={() => ApplyStampEntry?.(CurrentEntry.Stamp, "stamp")}>
                        <ArrowUpRight size={12} />
                        <span>Open in Stamp Workspace</span>
                      </button>
                      <button type="button" onClick={() => ApplyStampEntry?.(CurrentEntry.Stamp, "paint-decal")}>
                        <LayersIcon size={12} />
                        <span>Add as Stamp Decal in Paint</span>
                      </button>
                    </div>
                  )}

                  {/* Colour Details */}
                  {CurrentEntry.Category === "Colours" && CurrentEntry.Colour && (
                    <>
                      <div className="cb-spec-grid">
                        <div className="cb-spec-cell">
                          <span>HEX</span>
                          <strong>{CurrentEntry.Colour.Hex}</strong>
                        </div>
                        <div className="cb-spec-cell">
                          <span>HSL</span>
                          <strong>{Math.round(CurrentEntry.Colour.Hue ?? 0)}° · {Math.round(CurrentEntry.Colour.Lightness ?? 50)}%</strong>
                        </div>
                        <div className="cb-spec-cell">
                          <span>RGB</span>
                          <strong>{(CurrentEntry.Colour.RGB || [59, 130, 246]).join(", ")}</strong>
                        </div>
                        <div className="cb-spec-cell">
                          <span>CMYK</span>
                          <strong>{(CurrentEntry.Colour.CMYK || [0, 0, 0, 0]).join("% ")}%</strong>
                        </div>
                      </div>
                      <div className="cb-details-controls">
                        <button type="button" className="primary" onClick={() => TriggerPrimaryApply(CurrentEntry)}>
                          <Check size={12} />
                          <span>Apply Colour to Active Target</span>
                        </button>
                      </div>
                    </>
                  )}

                  {/* Target Shape Details */}
                  {CurrentEntry.Category === "Target Shapes" && CurrentEntry.Geometry && (
                    <>
                      <p className="cb-details-desc">{CurrentEntry.Geometry.Note}</p>
                      <div className="cb-spec-grid">
                        <div className="cb-spec-cell">
                          <span>Group</span>
                          <strong>{CurrentEntry.Geometry.Group}</strong>
                        </div>
                        <div className="cb-spec-cell">
                          <span>Density</span>
                          <strong>{CurrentEntry.Geometry.PolyCount}</strong>
                        </div>
                      </div>
                    </>
                  )}

                  {/* Project / Imported Rename & Delete */}
                  {CurrentEntry.Origin !== "Engine" && (
                    <div className="cb-details-controls">
                      <button
                        type="button"
                        className="danger"
                        onClick={() =>
                        {
                          UpdateProjectEntries?.(ProjectEntries.filter((E) => E.Id !== CurrentEntry.Id));
                          Announce(`Removed "${CurrentEntry.Name}"`);
                        }}
                      >
                        <Trash2 size={11} />
                        <span>Delete from {CurrentEntry.Origin}</span>
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <p className="cb-details-desc">No entries match the current search and filter criteria.</p>
              )}
            </aside>
          </div>

          {/* 5. Footer */}
          <footer className="cb-footer">
            <span role="status">{StatusText || `Target: ${ActivePieceName} · ${ActiveSlotName}`}</span>
            <span>CONTENTBROWSER · 168 OPENPBR MATERIALS</span>
          </footer>
        </section>
      )}
    </>
  );
}
