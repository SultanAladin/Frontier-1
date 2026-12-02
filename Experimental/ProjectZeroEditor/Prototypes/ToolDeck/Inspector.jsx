//============================================================================================================================================
//                                                               INSPECTOR.JSX
//============================================================================================================================================
// 🧩 Workspace Inspector routing:
//   • Folders & Workspace Layers → Project Zero / Frontier Editor FolderInspector (Collection Inventory + Workspace Layer assignment)
//   • Paint / Pattern / Stamp layers & masks → Texture Studio LayerInspector
//   • Scene pieces, OpenPBR material slots, UV islands, Bake maps, Plants, Physics bodies → Sectioned Inspector (+ Workspace Layer badges).

import React from "react";
import { RotateCcw, MousePointerClick, Check, ArrowUpRight, Layers, Copy, Plus, FolderOpen } from "lucide-react";
import { Fields } from "./Fields.jsx";
import { Thumb } from "./Outliner.jsx";
import { PlantPreview } from "./PlantPreview.jsx";
import { Pictures } from "./Thumbs.js";
import { FolderInspector } from "./FolderInspector.jsx";
import { LayerInspector } from "./LayerInspector.jsx";
import { MaterialInspector } from "./MaterialInspector.jsx";
import { BakingInspector } from "./BakingInspector.jsx";
import { PropertyGroup, MetricTrio, FilterSelect } from "./InspectorControls.jsx";
import { WorkspaceMeta } from "./WorkspaceCollections.js";
import { CompiledMaterialThumb } from "./MaterialShaderCompiler.js";
import { ProceduralSurfaceNames } from "./MaterialProfileEngine.js";
import "./Inspector.css";

function Hero({ Spec, Chosen, Read })
{
  if (!Spec) return null;
  if (Spec.Plant)
    return (
      <div className="in-hero plant">
        <PlantPreview Form={Spec.Plant} Read={Read} Start={Chosen.Start} />
        <span className="in-hero-caption"><strong>{Chosen.Name}</strong><small>Live preview · drag any growth number</small></span>
      </div>
    );
  return (
    <div className={"in-hero" + (Spec.Swatch ? " swatch" : "") + (Spec.Sphere ? " sphere" : "") + (Spec.Small ? " small" : "")}>
      <Thumb Look={Spec} Read={Read} Start={Chosen.Start} Size={Spec.Swatch ? 420 : Spec.Sphere ? 118 : Spec.Small ? 72 : 150} />
      {(Spec.Caption || Spec.Swatch) && <span className="in-hero-caption"><strong>{Spec.Caption || Chosen.Name}</strong></span>}
    </div>
  );
}

export function Inspector({
  Workspace,
  Dock,
  Level,
  Rows = [],
  Chosen,
  Read,
  Write,
  Reset,
  Hidden = {},
  ToggleHidden,
  SelectRow,
  // Workspace layers / collections
  Collections = [],
  InspectingCollection = null,
  ClearInspectingCollection,
  UpdateCollection,
  CreateLinkedCollection,
  TogglePieceInCollection,
  OpenWorkspaceWithCollection,
  // LayerStack & Bake (Material / Paint / Pattern / Stamp / Bake)
  TargetPiece,
  StackLayers = [],
  SelectedLayer = null,
  SelectedLayerTarget = "layer",
  FocusedChannelKey = null,
  AssignFocusedChannel,
  PickLayerTarget,
  UpdateStackLayer,
  ChangeStackLayers,
  AddTemplateLayer,
  ResetStack,
  StackHistory = [],
  JumpStackHistory,
  SelectStackLayer,
  MaterialSlotName = "Body finish",
  MaterialGenerators = [],
  UpdateMaterialGenerators,
  MaterialVariables = [],
  UpdateMaterialVariables,
  SelectedBakeOutputId = "tangentNormal",
  SelectBakeOutput,
  BakeEnabledOutputs = null,
  ToggleBakeOutput = null,
  AssignQuickBakeOutputs = null,
  BakeMode = "surface",
  OpenWorkspace,
  ReadTool,
  WriteTool,
  PaintSettings = null,
  UpdatePaintSettings = null,
  PaintCustomChannels = null,
  UpdatePaintCustomChannels = null,
  StampWorkspaceLayers = [],
  PatternWorkspaceLayers = [],
  MaterialParameters = null,
  AllMaterials = [],
  UpdateMaterialParameters = null,
  SelectMaterialFromLibrary = null,
  RebuildStackFromParameters = null,
  OpenContentBrowser = null,
  SaveMaterialToProject = null,
  MaterialRequestedTab = null,
  ObjectMaterialsMap = {},
  AssignMaterialToObject = null,
  CopyObjectPbrStack = null,
  PastePbrStackToObject = null,
  AddPbrStackToObject = null,
  CopyActivePbrStack = null,
  PastePbrStack = null,
  AddPbrStack = null,
  PbrStackClipboard = null,
})
{
  // 1. Explicit Workspace Collection inspection (from Scene "Workspace layers" or from non-Scene Outliner's FolderOpen button)
  const CollectionEntry =
    InspectingCollection ||
    (Chosen?.Type === "WorkspaceCollection" ? Collections.find((C) => C.Key === Chosen.CollectionKey) : null);

  if (CollectionEntry)
  {
    const MemberEntries = (CollectionEntry.Members || []).map((PieceName) =>
    {
      const Found = Level?.Pieces.find((P) => P.Name === PieceName);
      const RowId = "piece:" + PieceName;
      return {
        Key: RowId,
        Name: PieceName,
        Kind: Found?.Category || "Piece",
        Note: Found?.Meta || "",
        Visible: !Hidden[RowId],
        Depth: 1,
        Thumb: Found?.Picture ? Pictures[Found.Picture] : null,
        Symbol: Found?.Symbol,
      };
    });
    return (
      <div className="in">
        <div className="in-scroll">
          <FolderInspector
            Mode="workspace-collection"
            FolderEntry={CollectionEntry}
            Entries={MemberEntries}
            Trail={[
              { Key: "level", Label: Level?.Name || "Scene", OnClick: ClearInspectingCollection || undefined },
              { Key: "wlayers", Label: "Workspace layers" },
              { Key: CollectionEntry.Key, Label: CollectionEntry.Name },
            ]}
            Level={Level}
            CurrentWorkspaceKey={Workspace.Key}
            UpdateCollection={UpdateCollection}
            OpenWorkspaceWithCollection={OpenWorkspaceWithCollection}
            SelectEntry={(Entry) =>
            {
              ClearInspectingCollection?.();
              if (Workspace.Key === "Scene") SelectRow?.(Entry.Key);
            }}
            ToggleEntryVisibility={(Entry) => ToggleHidden?.(Entry.Key)}
          />
        </div>
        <footer className="in-footer">
          <span>Workspace layer</span>
          <span>{WorkspaceMeta(CollectionEntry.TargetWorkspace).Label}</span>
        </footer>
      </div>
    );
  }

  // 2. LayerStack workspace (Paint / Pattern / Stamp)
  if (Dock.UsesLayerStack)
  {
    if (!SelectedLayer)
      return (
        <div className="in in-empty">
          <MousePointerClick size={26} strokeWidth={1.3} />
          <strong>Nothing selected</strong>
          <small>Pick a layer in the {Workspace.Label} stack to inspect it</small>
        </div>
      );

    // LayerStack Folder → Project Zero FolderInspector + Layer Folder Blend/Opacity
    if (SelectedLayer.Kind === "Folder" && SelectedLayerTarget === "layer")
    {
      const NestedEntries = StackLayers
        .filter((Each) => Each.Parent === SelectedLayer.Key)
        .map((Sub) => ({
          Key: Sub.Key,
          Name: Sub.Name,
          Kind: Sub.Kind,
          Note: `${Sub.Blend} · ${Sub.Opacity}%`,
          Visible: Sub.Visible !== false,
          Depth: 1,
          IsFolder: Sub.Kind === "Folder",
        }));
      return (
        <div className="in">
          <div className="in-scroll">
            <FolderInspector
              Mode="layer-folder"
              FolderEntry={SelectedLayer}
              Entries={NestedEntries}
              Trail={[
                { Key: "piece", Label: TargetPiece?.Name || "Surface" },
                { Key: SelectedLayer.Key, Label: SelectedLayer.Name },
              ]}
              Level={Level}
              CurrentWorkspaceKey={Workspace.Key}
              UpdateLayerFolder={(Key, Patch) => UpdateStackLayer?.(Key, Patch)}
              SelectEntry={(Entry) => SelectStackLayer?.(Entry.Key, "layer")}
              ToggleEntryVisibility={(Entry) =>
              {
                const Found = StackLayers.find((L) => L.Key === Entry.Key);
                if (Found) UpdateStackLayer?.(Found.Key, { Visible: Found.Visible === false });
              }}
              ResetAction={ResetStack}
            />
          </div>
          <footer className="in-footer"><span>Layer folder</span><span>{Workspace.Label} workspace</span></footer>
        </div>
      );
    }

    if (Workspace.Key === "Material")
    {
      return (
        <div className="in">
          <div className="in-scroll">
            <MaterialInspector
              SlotName={MaterialSlotName}
              PieceName={TargetPiece?.Name || "Surface"}
              Layers={StackLayers}
              SelectedLayer={SelectedLayer}
              SelectedTarget={SelectedLayerTarget}
              FocusedChannelKey={FocusedChannelKey}
              AssignFocusedChannel={AssignFocusedChannel}
              PickTarget={PickLayerTarget}
              UpdateLayer={UpdateStackLayer}
              Generators={MaterialGenerators}
              UpdateGenerators={UpdateMaterialGenerators}
              Variables={MaterialVariables}
              UpdateVariables={UpdateMaterialVariables}
              ResetMaterial={ResetStack}
              OpenWorkspace={OpenWorkspace}
              MaterialParameters={MaterialParameters}
              AllMaterials={AllMaterials}
              UpdateMaterialParameters={UpdateMaterialParameters}
              SelectMaterialFromLibrary={SelectMaterialFromLibrary}
              RebuildStackFromParameters={RebuildStackFromParameters}
              OpenContentBrowser={OpenContentBrowser}
              SaveMaterialToProject={SaveMaterialToProject}
              CopyActivePbrStack={CopyActivePbrStack}
              PastePbrStack={PastePbrStack}
              AddPbrStack={AddPbrStack}
              PbrStackClipboard={PbrStackClipboard}
              RequestedTab={MaterialRequestedTab}
            />
          </div>
          <footer className="in-footer">
            <span>{SelectedLayerTarget === "ground" ? "Shared variables" : `${SelectedLayer.Kind} layer`}</span>
            <span>{Workspace.Label} workspace</span>
          </footer>
        </div>
      );
    }

    return (
      <div className="in">
        <div className="in-scroll">
          <LayerInspector
            Workspace={Workspace}
            Piece={TargetPiece}
            Layers={StackLayers}
            Selected={SelectedLayer}
            SelectedTarget={SelectedLayerTarget}
            PickTarget={PickLayerTarget}
            PickLayer={SelectStackLayer}
            UpdateLayer={UpdateStackLayer}
            ChangeLayers={ChangeStackLayers}
            AddTemplateLayer={AddTemplateLayer}
            ResetStack={ResetStack}
            History={StackHistory}
            JumpHistory={JumpStackHistory}
            ReadTool={ReadTool}
            WriteTool={WriteTool}
            OpenWorkspace={OpenWorkspace}
            PaintSettings={PaintSettings}
            UpdatePaintSettings={UpdatePaintSettings}
            PaintCustomChannels={PaintCustomChannels}
            UpdatePaintCustomChannels={UpdatePaintCustomChannels}
            StampWorkspaceLayers={StampWorkspaceLayers}
            PatternWorkspaceLayers={PatternWorkspaceLayers}
            OpenContentBrowser={OpenContentBrowser}
          />
        </div>
        <footer className="in-footer">
          <span>
            {SelectedLayerTarget === "mask"
              ? "Layer mask"
              : SelectedLayerTarget === "ground"
                ? (Workspace.Key === "Paint" ? "Texture set settings" : "Document ground")
                : `${SelectedLayer.Kind} layer`}
          </span>
          <span>{Workspace.Label} workspace</span>
        </footer>
      </div>
    );
  }

  // 2b. Texture Studio Baking Inspector (synchronized with left-dock BakeProjectStack)
  if (Workspace.Key === "Bake")
  {
    return (
      <div className="in">
        <div className="in-scroll">
          <BakingInspector
            Chosen={Chosen}
            SelectedOutputId={SelectedBakeOutputId}
            Read={Read}
            Write={Write}
            Reset={Reset}
            PickRow={SelectBakeOutput || SelectRow}
            EnabledOutputsMap={BakeEnabledOutputs}
            ToggleOutputEnabled={ToggleBakeOutput}
            AssignQuickOutputSet={AssignQuickBakeOutputs}
            BakeMode={BakeMode}
            OpenWorkspace={OpenWorkspace}
          />
        </div>
        <footer className="in-footer"><span>Bake Output</span><span>{Workspace.Label} workspace</span></footer>
      </div>
    );
  }

  // 3. Empty selection
  if (!Chosen)
    return (
      <div className="in in-empty">
        <MousePointerClick size={26} strokeWidth={1.3} />
        <strong>Nothing selected</strong>
        <small>Pick something in the {Dock.Title} list to inspect it</small>
      </div>
    );

  // 4. Scene or Domain Folder → Project Zero FolderInspector
  if (Chosen.Folder)
  {
    const StartAt = Rows.findIndex((R) => R.Id === Chosen.Id);
    const FolderEntries = [];
    if (StartAt >= 0)
    {
      for (let At = StartAt + 1; At < Rows.length && !Rows[At].Folder && Rows[At].Depth > 0; At++)
      {
        const Sub = Rows[At];
        FolderEntries.push({
          Key: Sub.Id,
          Name: Sub.Name,
          Kind: Sub.Type === "WorkspaceCollection" ? WorkspaceMeta(Sub.TargetWorkspace).Short + " layer" : Sub.Type,
          Note: Sub.Meta,
          Visible: !Hidden[Sub.Id],
          Depth: Sub.Depth || 1,
          Thumb: Sub.Picture ? Pictures[Sub.Picture] : null,
          Symbol: Sub.Symbol,
        });
      }
    }
    return (
      <div className="in">
        <div className="in-scroll">
          <FolderInspector
            Mode="scene-folder"
            FolderEntry={{ Key: Chosen.Id, Name: Chosen.Name, Tint: "#3b82f6" }}
            Entries={FolderEntries}
            Trail={[
              { Key: "level", Label: Level?.Name || Workspace.Label },
              { Key: Chosen.Id, Label: Chosen.Name },
            ]}
            Level={Level}
            CurrentWorkspaceKey={Workspace.Key}
            CreateLinkedCollection={
              Workspace.Key === "Scene" && Chosen.Id !== "folder:Workspace layers" ? CreateLinkedCollection : null
            }
            SelectEntry={(Entry) => SelectRow?.(Entry.Key)}
            ToggleEntryVisibility={(Entry) => ToggleHidden?.(Entry.Key)}
          />
        </div>
        <footer className="in-footer"><span>Collection</span><span>{Workspace.Label} workspace</span></footer>
      </div>
    );
  }

  // 5. Standard Piece / Domain Row Inspector (wrapped in Texture Studio collapsible PropertyGroups)
  const Type = Dock.Types[Chosen.Type] || { Label: Chosen.Type, Sections: [] };
  const Sections = Type.SectionsOf ? Type.SectionsOf(Chosen) : Type.Sections;
  const Tallies = Type.Tallies ? Type.Tallies(Chosen, Read) : [];
  const ScenePieceRow = Workspace.Key === "Scene" && Chosen.Id.startsWith("piece:");

  return (
    <div className="in">
      <div className="in-scroll">
        <header className="in-heading">
          <div className="in-breadcrumb"><span>Inspector / {Workspace.Label}</span><button type="button" onClick={Reset} title="Back to the starting numbers"><RotateCcw size={11} />Reset</button></div>
          <h1>{Chosen.Name}</h1>
          <p>{Type.Label}{Chosen.Meta ? " · " + Chosen.Meta : ""}</p>
        </header>
        <Hero Spec={Type.Hero ? Type.Hero(Chosen, Read) : null} Chosen={Chosen} Read={Read} />
        {Tallies.length > 0 && (
          <MetricTrio
            Metrics={Tallies.slice(0, 3).map((Tally, Index) => ({
              Label: Tally.Label,
              Lit: Index === 0,
              Reading: `${Tally.Text}${Tally.Unit ? " " + Tally.Unit : ""}`,
            }))}
          />
        )}
        {Sections.map((Section) => (
          <PropertyGroup key={Section.Label} Title={Section.Label} RightNote={Section.Note || null}>
            <Fields List={Section.Fields} Read={Read} Write={Write} />
          </PropertyGroup>
        ))}

        {/* Scene Piece → Assigned Compiled Material & Full PBR LayerStack */}
        {ScenePieceRow && AllMaterials.length > 0 && AssignMaterialToObject && (() =>
        {
          const ObjMat = ObjectMaterialsMap?.[Chosen.Name] || AllMaterials[0];
          const MatOptions = AllMaterials.map((M) => ({
            Key: M.id,
            Label: M.name,
            Sub: `${M.category} · ${M.profileTitle || M.label}`,
          }));
          return (
            <PropertyGroup Title="Assigned Material & PBR LayerStack" RightNote={ObjMat?.profileTitle || "OPENPBR"}>
              <div className="in-obj-mat-box" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <CompiledMaterialThumb Params={ObjMat} Size={44} Alt={ObjMat?.name || "Material"} />
                  <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                    <strong style={{ fontSize: 12, color: "#f1f5f9" }}>{ObjMat?.name || "Default Surface"}</strong>
                    <small style={{ fontSize: 10, color: "#94a3b8" }}>
                      {ObjMat?.category || "Surface"} · {ProceduralSurfaceNames[ObjMat?.surfaceCode ?? 0] || "Homogeneous"} · R {Math.round((ObjMat?.roughness ?? 0.3) * 100)}% · M {Math.round((ObjMat?.metalness ?? 0) * 100)}%
                    </small>
                  </div>
                </div>

                <FilterSelect
                  Label={`Assign material to ${Chosen.Name}`}
                  Prefix="Assign:"
                  Placeholder={`Filter ${AllMaterials.length} physical materials...`}
                  Current={ObjMat?.id || AllMaterials[0]?.id}
                  Options={MatOptions}
                  AssignCurrent={(MatId) =>
                  {
                    const PickedMat = AllMaterials.find((M) => M.id === MatId);
                    if (PickedMat) AssignMaterialToObject(Chosen.Name, PickedMat, "assign");
                  }}
                />

                <div className="in-obj-mat-btns" style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                  {OpenContentBrowser && (
                    <button
                      type="button"
                      className="mp-browse-btn primary"
                      onClick={() => OpenContentBrowser("Materials")}
                    >
                      <FolderOpen size={11} />
                      <span>Browse Materials</span>
                    </button>
                  )}
                  {CopyObjectPbrStack && (
                    <button
                      type="button"
                      className="mp-browse-btn in-copy-obj-stack-btn"
                      onClick={() => CopyObjectPbrStack(Chosen.Name)}
                    >
                      <Copy size={11} />
                      <span>Copy PBR Stack</span>
                    </button>
                  )}
                  {PbrStackClipboard && PastePbrStackToObject && (
                    <button
                      type="button"
                      className="mp-browse-btn in-paste-obj-stack-btn"
                      onClick={() => PastePbrStackToObject(Chosen.Name)}
                    >
                      <Layers size={11} />
                      <span>Paste Stack ({PbrStackClipboard.MaterialName})</span>
                    </button>
                  )}
                  {PbrStackClipboard && AddPbrStackToObject && (
                    <button
                      type="button"
                      className="mp-browse-btn in-add-obj-stack-btn"
                      onClick={() => AddPbrStackToObject(Chosen.Name)}
                    >
                      <Plus size={11} />
                      <span>+ Add PBR Stack</span>
                    </button>
                  )}
                  {OpenWorkspace && (
                    <button
                      type="button"
                      className="mp-browse-btn"
                      onClick={() => OpenWorkspace("Material")}
                    >
                      <ArrowUpRight size={11} />
                      <span>Edit in Material</span>
                    </button>
                  )}
                </div>
              </div>
            </PropertyGroup>
          );
        })()}

        {/* Scene Piece → Workspace Layer membership toggles */}
        {ScenePieceRow && Collections.length > 0 && (
          <PropertyGroup Title="Workspace layers" RightNote="ASSIGN OR OPEN">
            <div className="in-wlayer-list">
              {Collections.map((Col) =>
              {
                const Member = Col.Members.includes(Chosen.Name);
                const Meta = WorkspaceMeta(Col.TargetWorkspace);
                return (
                  <div key={Col.Key} className={"in-wlayer-row" + (Member ? " on" : "")} style={{ "--col-tint": Col.Tint || Meta.Tint }}>
                    <button
                      type="button"
                      className="in-wlayer-toggle"
                      aria-pressed={Member}
                      onClick={() => TogglePieceInCollection?.(Col.Key, Chosen.Name)}
                    >
                      <span className="in-wlayer-check">{Member && <Check size={10} />}</span>
                      <Layers size={12} className="in-wlayer-icon" />
                      <span className="in-wlayer-name">{Col.Name}</span>
                      <small>{Meta.Short}</small>
                    </button>
                    {Member && OpenWorkspaceWithCollection && (
                      <button
                        type="button"
                        className="in-wlayer-open"
                        title={`Open ${Col.Name} in ${Meta.Label}`}
                        onClick={() => OpenWorkspaceWithCollection(Col.TargetWorkspace, Col.Key, Chosen.Name)}
                      >
                        <ArrowUpRight size={12} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </PropertyGroup>
        )}
      </div>
      <footer className="in-footer"><span>{Type.Label}</span><span>{Workspace.Label} workspace</span></footer>
    </div>
  );
}
