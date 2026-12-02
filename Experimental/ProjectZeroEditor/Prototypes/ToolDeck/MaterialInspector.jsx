//============================================================================================================================================
//                                                        MATERIALINSPECTOR.JSX
//============================================================================================================================================
// 🧩 Modular OpenPBR Material Inspector:
//   • Composes Outside → Inside physical/procedural layers (Surface, Coat, Flakes, Detail, Sheen, ThinFilm, Volume, PatternOverlay)
//   • Per-layer 28-channel OpenPBR ChannelSelector + expandable modular channel sheets (Direct, Shared Field Generator, Linear/Radial/Ramp,
//     Pattern Link, Texture UV, Invert & Contrast remap, and ◇ Shared Variable linking)
//   • Reusable Procedural Field Generator bank (14 deterministic algorithms + multi-stop colour ramps + live raster previews)
//   • Shared Material Variables & clamped Designer Properties view + OpenPBR TOML / JSON v2 specification export.

import React, { useEffect, useMemo, useState } from "react";
import {
  RotateCcw, Layers as LayersIcon, Sparkles, Sliders, SlidersHorizontal, Download, Plus, Shuffle, Trash2, Diamond, ArrowUpRight, Copy, Check, CircleDashed,
} from "lucide-react";
import { Fields, Slide, Flip, Pick, Drop, Tint, Entry } from "./Fields.jsx";
import {
  PropertyGroup, MetricTrio, SectionTabs, ChannelSelector, MultiStopStrip, FilterSelect,
} from "./InspectorControls.jsx";
import { BlendModes } from "./PatternStampPreview.jsx";
import { MaskInspectorPanel, ConstructFreshMask } from "./MaskInspectorPanel.jsx";
import { SphereStyle } from "./Thumbs.js";
import {
  OpenPbrChannelList, OpenPbrChannelByKey, MaterialLayerCategories,
  ProceduralGeneratorProcedures, ChannelSourceOptions, ConstructGeneratorEntry,
  ConstructFieldRasterUrl, ResolveMaterialStackSummary,
} from "./ProceduralSurfaceEngine.js";
import {
  MaterialHeaderSelectorBar, MaterialParametersPanel,
} from "./MaterialParametersPanel.jsx";
import { ExportMaterialToml, CompilePbrLayerStackToParameters } from "./MaterialProfileEngine.js";
import { CompiledMaterialViewport } from "./MaterialShaderCompiler.js";
import "./MaterialInspector.css";

const PreviewGeometries = ["Sphere", "Cloth", "Box", "Patch"];
const LightingRigs = ["Softbox", "Track", "Showroom", "Grazing"];
const ChannelIsolations = [
  { Key: "lit", Label: "Lit PBR" },
  { Key: "colour", Label: "Colour" },
  { Key: "roughness", Label: "Rough" },
  { Key: "metallic", Label: "Metal" },
  { Key: "normal", Label: "Normal" },
  { Key: "coat", Label: "Coat" },
  { Key: "transmission", Label: "Volume" },
];

export function MaterialInspector({
  SlotName = "Body finish",
  PieceName = "Surface",
  Layers = [],
  SelectedLayer = null,
  SelectedTarget = "layer",
  FocusedChannelKey = null,
  AssignFocusedChannel,
  PickTarget,
  UpdateLayer,
  Generators = [],
  UpdateGenerators,
  Variables = [],
  UpdateVariables,
  ResetMaterial,
  OpenWorkspace,
  MaterialParameters = null,
  AllMaterials = [],
  UpdateMaterialParameters = null,
  SelectMaterialFromLibrary = null,
  RebuildStackFromParameters = null,
  OpenContentBrowser = null,
  SaveMaterialToProject = null,
  CopyActivePbrStack = null,
  PastePbrStack = null,
  AddPbrStack = null,
  PbrStackClipboard = null,
  RequestedTab = null,
})
{
  const [Tab, AssignTab] = useState("channels");
  const [PreviewShape, AssignPreviewShape] = useState("Sphere");
  const [LightingRig, AssignLightingRig] = useState("Softbox");
  const [Isolation, AssignIsolation] = useState("lit");
  const [CopiedFormat, AssignCopiedFormat] = useState("");
  const [BakeRes, AssignBakeRes] = useState("2048");

  useEffect(() =>
  {
    if (SelectedTarget === "ground") AssignTab("variables");
    else if (SelectedTarget === "mask") AssignTab("channels");
  }, [SelectedTarget]);

  useEffect(() =>
  {
    if (FocusedChannelKey) AssignTab("channels");
  }, [FocusedChannelKey]);

  useEffect(() =>
  {
    if (RequestedTab?.Tab) AssignTab(RequestedTab.Tab);
  }, [RequestedTab?.Stamp]);

  const Summary = useMemo(
    () => ResolveMaterialStackSummary(Layers, Generators, Variables),
    [Layers, Generators, Variables],
  );

  const ActiveLayer = SelectedLayer && SelectedLayer.Kind !== "Folder"
    ? SelectedLayer
    : Layers.find((L) => L.Kind !== "Folder") || Layers[0] || null;

  const EnabledKeys = useMemo(
    () => (ActiveLayer?.Channels ? Object.entries(ActiveLayer.Channels).filter(([, On]) => On).map(([K]) => K) : []),
    [ActiveLayer],
  );

  const ActiveChannelKey = FocusedChannelKey && EnabledKeys.includes(FocusedChannelKey)
    ? FocusedChannelKey
    : EnabledKeys[0] || "colour";

  const PatchChannelSpec = (LayerObj, ChKey, Patch) =>
  {
    if (!LayerObj || !UpdateLayer) return;
    const CurSpecs = LayerObj.ChannelSpecs || {};
    const Cur = CurSpecs[ChKey] || { Source: "direct", Reading: OpenPbrChannelByKey[ChKey]?.DefaultReading ?? 50 };
    UpdateLayer(LayerObj.Key, {
      ChannelSpecs: {
        ...CurSpecs,
        [ChKey]: { ...Cur, ...Patch },
      },
    }, `Edited ${LayerObj.Name} · ${ChKey}`);
  };

  const AssignEnabledChannels = (NextKeys) =>
  {
    if (!ActiveLayer || !UpdateLayer) return;
    const NextMap = {};
    const NextSpecs = { ...(ActiveLayer.ChannelSpecs || {}) };
    for (const Key of NextKeys)
    {
      NextMap[Key] = true;
      if (!NextSpecs[Key])
      {
        NextSpecs[Key] = { Source: "direct", Reading: OpenPbrChannelByKey[Key]?.DefaultReading ?? 50 };
      }
    }
    UpdateLayer(ActiveLayer.Key, { Channels: NextMap, ChannelSpecs: NextSpecs }, `Changed ${ActiveLayer.Name} channels`);
    if (NextKeys.length && !NextKeys.includes(ActiveChannelKey))
    {
      AssignFocusedChannel?.(NextKeys[0]);
    }
  };

  const CreateSharedGeneratorForChannel = (LayerObj, ChKey) =>
  {
    const Fresh = ConstructGeneratorEntry("noise", Generators.length + 1);
    UpdateGenerators?.([...Generators, Fresh]);
    if (LayerObj && ChKey)
    {
      PatchChannelSpec(LayerObj, ChKey, { Source: "field", GeneratorId: Fresh.Id });
    }
  };

  const PromoteChannelToVariable = (LayerObj, ChKey) =>
  {
    const Def = OpenPbrChannelByKey[ChKey];
    if (!Def || !LayerObj) return;
    const CurSpec = LayerObj.ChannelSpecs?.[ChKey] || {};
    if (CurSpec.VariableId)
    {
      PatchChannelSpec(LayerObj, ChKey, { VariableId: null });
      return;
    }
    const FreshVar = {
      Id: `var-${Date.now().toString(36).slice(-4)}`,
      Name: `${LayerObj.Name} · ${Def.Short}`,
      KindType: Def.KindType,
      Reading: CurSpec.Reading ?? Def.DefaultReading,
      Min: Def.Min ?? 0,
      Max: Def.Max ?? 100,
      Step: Def.Step ?? 1,
      Unit: Def.Unit ?? "",
      Exposed: true,
    };
    UpdateVariables?.([...Variables, FreshVar]);
    PatchChannelSpec(LayerObj, ChKey, { VariableId: FreshVar.Id });
  };

  // Optical preview style derived from live resolved stack summary
  const SphereBackground = SphereStyle({
    Albedo: Summary.colour,
    Roughness: Math.max(0.02, Summary.roughness / 100),
    Metallic: Summary.metallic / 100,
    Coat: Summary.coat / 100,
    Glow: Summary.emissiveIntensity,
  });

  const IsolatedChannelStyle = useMemo(() =>
  {
    if (Isolation === "lit") return null;
    if (Isolation === "colour") return { background: Summary.colour };
    if (Isolation === "normal") return { background: "linear-gradient(135deg, #8b93ff, #7288ff 52%, #68c2ff)" };
    const Scalar = Isolation === "roughness"
      ? Summary.roughness
      : Isolation === "metallic"
        ? Summary.metallic
        : Isolation === "coat"
          ? Summary.coat
          : Summary.transmission;
    const V = Math.round(Math.max(0, Math.min(100, Scalar)) * 2.55);
    return { background: `rgb(${V}, ${V}, ${V})` };
  }, [Isolation, Summary]);

  const TomlPreview = useMemo(() =>
  {
    const Lines = [
      `# OpenPBR Modular Material Specification`,
      `slot = "${SlotName}"`,
      `piece = "${PieceName}"`,
      `layers = ${Layers.length}`,
      `generators = ${Generators.length}`,
      `variables = ${Variables.length}`,
      ``,
      `[resolved]`,
      `colour = "${Summary.colour}"`,
      `roughness = ${(Summary.roughness / 100).toFixed(3)}`,
      `metallic = ${(Summary.metallic / 100).toFixed(3)}`,
      `ior = ${Number(Summary.ior).toFixed(2)}`,
      `clearcoat = ${(Summary.coat / 100).toFixed(3)}`,
      `transmission = ${(Summary.transmission / 100).toFixed(3)}`,
    ];
    if (MaterialParameters)
    {
      return `${ExportMaterialToml(MaterialParameters, SlotName, PieceName)}\n\n[stack]\nlayers = ${Layers.length}\ngenerators = ${Generators.length}\nvariables = ${Variables.length}`;
    }
    return Lines.join("\n");
  }, [MaterialParameters, SlotName, PieceName, Layers.length, Generators.length, Variables.length, Summary]);

  const CompiledPreviewParams = useMemo(
    () => CompilePbrLayerStackToParameters(MaterialParameters || { name: SlotName, color: Summary.colour }, Layers, Generators, Variables),
    [MaterialParameters, SlotName, Summary.colour, Layers, Generators, Variables],
  );

  const CopyText = (Format, Text) =>
  {
    navigator.clipboard?.writeText?.(Text);
    AssignCopiedFormat(Format);
    setTimeout(() => AssignCopiedFormat(""), 1500);
  };

  return (
    <div className="mi">
      <header className="in-heading">
        <div className="in-breadcrumb">
          <span>Material / {PieceName}</span>
          {ResetMaterial && (
            <button type="button" onClick={ResetMaterial} title="Reset material stack">
              <RotateCcw size={11} />Reset
            </button>
          )}
        </div>
        <h1>{SlotName}</h1>
        <p>Modular OpenPBR stack · {Summary.ActiveLayerTotal} active layers · {Summary.ActiveChannelTotal} channel inputs</p>
      </header>

      {MaterialParameters && AllMaterials.length > 0 && (
        <MaterialHeaderSelectorBar
          ActiveParameters={MaterialParameters}
          AllMaterials={AllMaterials}
          SelectMaterialFromLibrary={SelectMaterialFromLibrary}
          OpenContentBrowser={OpenContentBrowser}
          SaveMaterialToProject={SaveMaterialToProject}
          CopyActivePbrStack={CopyActivePbrStack}
          PastePbrStack={PastePbrStack}
          AddPbrStack={AddPbrStack}
          PbrStackClipboard={PbrStackClipboard}
        />
      )}

      {/* Live Multi-Layer OpenPBR Optical Stage */}
      <div className={"mi-viewport rig-" + LightingRig.toLowerCase()}>
        <div className="mi-vp-top">
          <div className="mi-mini-pills" role="group" aria-label="Preview geometry">
            {PreviewGeometries.map((Geo) => (
              <button key={Geo} type="button" className={PreviewShape === Geo ? "on" : ""} onClick={() => AssignPreviewShape(Geo)}>
                {Geo}
              </button>
            ))}
          </div>
          <div className="mi-mini-pills" role="group" aria-label="Lighting environment">
            {LightingRigs.map((Rig) => (
              <button key={Rig} type="button" className={LightingRig === Rig ? "on" : ""} onClick={() => AssignLightingRig(Rig)}>
                {Rig}
              </button>
            ))}
          </div>
        </div>

        <div className="mi-vp-center">
          {Isolation === "lit" ? (
            <div className={"mi-specimen mi-compiled-specimen shape-" + PreviewShape.toLowerCase()} style={{ overflow: "hidden", padding: 0 }}>
              <CompiledMaterialViewport Params={CompiledPreviewParams} Width={248} Height={148} />
            </div>
          ) : (
            <div
              className={"mi-specimen shape-" + PreviewShape.toLowerCase()}
              style={IsolatedChannelStyle || { background: SphereBackground }}
            />
          )}
        </div>

        <div className="mi-iso-strip" role="group" aria-label="Channel isolation">
          {ChannelIsolations.map((Item) => (
            <button key={Item.Key} type="button" className={Isolation === Item.Key ? "on" : ""} onClick={() => AssignIsolation(Item.Key)}>
              {Item.Label}
            </button>
          ))}
        </div>
      </div>

      <MetricTrio
        Metrics={[
          { Label: "ROUGHNESS", Reading: `${Math.round(Summary.roughness)}%`, Sub: `IOR ${Number(Summary.ior).toFixed(2)}`, Lit: true },
          { Label: "METALLIC", Reading: `${Math.round(Summary.metallic)}%`, Sub: `Coat ${Math.round(Summary.coat)}%` },
          { Label: "MODULARITY", Reading: `${Generators.length}F · ${Variables.length}V`, Sub: `${Layers.length} stack layers` },
        ]}
      />

      <SectionTabs
        AriaLabel="Material inspector sections"
        Current={Tab}
        AssignCurrent={(Next) =>
        {
          AssignTab(Next);
          if (Next !== "variables" && SelectedTarget === "ground") PickTarget?.("layer");
        }}
        Tabs={[
          { Key: "channels", Label: "Channels", Symbol: LayersIcon, Count: EnabledKeys.length },
          { Key: "parameters", Label: "Parameters", Symbol: SlidersHorizontal },
          { Key: "fields", Label: "Fields", Symbol: Sparkles, Count: Generators.length },
          { Key: "variables", Label: "Variables", Symbol: Sliders, Count: Variables.length },
          { Key: "export", Label: "Export", Symbol: Download },
        ]}
      />

      {/* ========================================== TAB 0: TUNED PROFILE & FULL PHYSICAL PARAMETERS ========================================== */}
      {Tab === "parameters" && MaterialParameters && (
        <MaterialParametersPanel
          Parameters={MaterialParameters}
          UpdateParameters={UpdateMaterialParameters}
          RebuildStackFromParameters={RebuildStackFromParameters}
          Variables={Variables}
          UpdateVariables={UpdateVariables}
        />
      )}

      {/* ========================================== TAB 1: MODULAR LAYER & CHANNELS ========================================== */}
      {Tab === "channels" && ActiveLayer && (
        <div className="mi-pane">
          {SelectedTarget === "mask" ? (
            <MaskInspectorPanel
              Layer={ActiveLayer}
              LayerColour={Summary.colour}
              DirectMaskTarget
              AssignMask={(NextMask, Note) => UpdateLayer?.(ActiveLayer.Key, { Mask: NextMask }, Note)}
              ReturnToLayer={() => PickTarget?.("layer")}
            />
          ) : (
            <>
              <PropertyGroup Title="Selected stack layer" RightNote={ActiveLayer.Kind}>
                <Fields
                  List={[
                    Entry("Name", "Layer name", ActiveLayer.Name),
                    Drop(
                      "Kind",
                      "Optical category",
                      MaterialLayerCategories.map((C) => ({ Key: C.Key, Label: `${C.Label} — ${C.Note}` })),
                      ActiveLayer.Kind || "Surface",
                    ),
                    Drop("Blend", "Layer blend", BlendModes, ActiveLayer.Blend || "Normal"),
                    Slide("Opacity", "Layer weight", 0, 100, ActiveLayer.Opacity ?? 100, "%"),
                  ]}
                  Read={(K, St) => ActiveLayer[K] ?? St}
                  Write={(K, Val) => UpdateLayer?.(ActiveLayer.Key, { [K]: Val, ...(K === "Kind" ? { Category: Val } : {}) }, `Edited ${ActiveLayer.Name}`)}
                />

                <div className="mi-inline-actions">
                  <button
                    type="button"
                    className="mi-action-chip"
                    onClick={() =>
                    {
                      if (!ActiveLayer.Mask)
                      {
                        UpdateLayer?.(ActiveLayer.Key, { Mask: ConstructFreshMask("smart-edge") }, `Added mask to ${ActiveLayer.Name}`);
                      }
                      PickTarget?.("mask");
                    }}
                  >
                    <CircleDashed size={12} />
                    <span>{ActiveLayer.Mask ? `Edit ${ActiveLayer.Mask.Mode} mask` : "Add layer mask"}</span>
                  </button>
                  {ActiveLayer.Kind === "PatternOverlay" && OpenWorkspace && (
                    <button type="button" className="mi-action-chip primary" onClick={() => OpenWorkspace("Pattern")}>
                      <span>Author in Pattern</span>
                      <ArrowUpRight size={12} />
                    </button>
                  )}
                </div>

                {ActiveLayer.Kind === "PatternOverlay" && (
                  <Fields
                    Compact
                    List={[
                      Pick("Mode", "Projection", ["UV0", "Triplanar", "Cylindrical"], ActiveLayer.PatternProjection?.Mode || "UV0"),
                      Slide("RepeatX", "Tile repeat X", 1, 32, ActiveLayer.PatternProjection?.RepeatX ?? 4, "×"),
                      Slide("RepeatY", "Tile repeat Y", 1, 32, ActiveLayer.PatternProjection?.RepeatY ?? 4, "×"),
                      Slide("Angle", "Tile rotation", -180, 180, ActiveLayer.PatternProjection?.Angle ?? 0, "°"),
                    ]}
                    Read={(K, St) => ActiveLayer.PatternProjection?.[K] ?? St}
                    Write={(K, Val) => UpdateLayer?.(ActiveLayer.Key, { PatternProjection: { ...(ActiveLayer.PatternProjection || {}), [K]: Val } })}
                  />
                )}

                <ChannelSelector
                  Label="Enabled OpenPBR channels"
                  Channels={OpenPbrChannelList.map((Ch) => ({ Key: Ch.Key, Label: Ch.Label, Sub: Ch.Short }))}
                  ActiveKeys={EnabledKeys}
                  AssignActiveKeys={(NextKeys) =>
                  {
                    AssignEnabledChannels(NextKeys);
                    if (NextKeys.length > EnabledKeys.length)
                    {
                      const Added = NextKeys.find((K) => !EnabledKeys.includes(K));
                      if (Added) AssignFocusedChannel?.(Added);
                    }
                  }}
                  AddLabel="Channel"
                />
              </PropertyGroup>

              {/* Dedicated Selected Channel Strip + Focused Authoring Box */}
              {EnabledKeys.length > 0 && (() =>
              {
                const ChKey = EnabledKeys.includes(ActiveChannelKey) ? ActiveChannelKey : EnabledKeys[0];
                const Def = OpenPbrChannelByKey[ChKey];
                if (!Def) return null;
                const Spec = ActiveLayer.ChannelSpecs?.[ChKey] || { Source: "direct", Reading: Def.DefaultReading };
                const Source = Spec.Source || "direct";
                const LinkedVar = Variables.find((V) => V.Id === Spec.VariableId) || null;
                const LinkedGen = Generators.find((G) => G.Id === Spec.GeneratorId) || Generators[0] || null;

                return (
                  <PropertyGroup
                    Title={`Selected channel · ${Def.Label}`}
                    RightNote={LinkedVar ? `◇ ${LinkedVar.Name}` : Source.toUpperCase()}
                    DefaultOpen
                  >
                    {/* Clickable OpenPBR channel selector strip inside Inspector */}
                    <div className="mi-sel-ch-strip" role="tablist" aria-label="Select active layer channel">
                      {EnabledKeys.map((EntryKey) =>
                      {
                        const EntryDef = OpenPbrChannelByKey[EntryKey];
                        const EntrySpec = ActiveLayer.ChannelSpecs?.[EntryKey] || {};
                        const Driven = (EntrySpec.Source && EntrySpec.Source !== "direct") || !!EntrySpec.VariableId;
                        const SelectedCh = EntryKey === ChKey;
                        return (
                          <button
                            key={EntryKey}
                            type="button"
                            role="tab"
                            aria-selected={SelectedCh}
                            className={"mi-sel-ch-tag" + (SelectedCh ? " on" : "") + (Driven ? " driven" : "")}
                            title={`${EntryDef?.Label || EntryKey}${EntrySpec.Source && EntrySpec.Source !== "direct" ? ` · ${EntrySpec.Source}` : ""}`}
                            onClick={() => AssignFocusedChannel?.(EntryKey)}
                          >
                            {EntryDef?.KindType === "colour" && (
                              <i className="mi-sel-ch-dot" style={{ background: String(EntrySpec.Reading || EntryDef.DefaultReading || "#3b82f6") }} />
                            )}
                            {Driven && <span className="mi-sel-ch-diamond">◇</span>}
                            <span>{EntryDef?.Short || EntryKey.slice(0, 3)}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="mi-ch-head-bar">
                      <FilterSelect
                        Label="Input source"
                        Current={Source}
                        AssignCurrent={(NextSrc) =>
                        {
                          const Extra = {};
                          if (NextSrc === "field" && !Spec.GeneratorId)
                          {
                            if (Generators.length) Extra.GeneratorId = Generators[0].Id;
                            else
                            {
                              CreateSharedGeneratorForChannel(ActiveLayer, ChKey);
                              return;
                            }
                          }
                          if ((NextSrc === "linear" || NextSrc === "radial" || NextSrc === "ramp") && !Array.isArray(Spec.Stops))
                          {
                            Extra.Stops = [
                              { Offset: 0, Colour: "#0f172a" },
                              { Offset: 100, Colour: Def.KindType === "colour" ? String(Spec.Reading || "#3b82f6") : "#e2e8f0" },
                            ];
                          }
                          PatchChannelSpec(ActiveLayer, ChKey, { Source: NextSrc, ...Extra });
                        }}
                        Options={ChannelSourceOptions.map((Opt) => ({ Key: Opt.Key, Label: Opt.Label }))}
                      />

                      <button
                        type="button"
                        className={"mi-var-btn" + (LinkedVar ? " linked" : "")}
                        title={LinkedVar ? `Unlink shared variable (${LinkedVar.Name})` : "Promote / link to shared Material Variable"}
                        onClick={() => PromoteChannelToVariable(ActiveLayer, ChKey)}
                      >
                        <Diamond size={11} />
                        <span>{LinkedVar ? "Linked" : "Variable"}</span>
                      </button>
                    </div>

                    {/* Linked Shared Variable banner */}
                    {LinkedVar && (
                      <div className="mi-var-banner">
                        <span>Driven by variable <strong>{LinkedVar.Name}</strong></span>
                        <button type="button" onClick={() => AssignTab("variables")}>Inspect</button>
                      </div>
                    )}

                    {/* Direct input (ColourWheel or Physical ScrubSlider) */}
                    {Source === "direct" && !LinkedVar && (
                      <Fields
                        List={[
                          Def.KindType === "colour"
                            ? Tint("Reading", Def.Label, Spec.Reading || Def.DefaultReading)
                            : Slide("Reading", Def.Label, Def.Min ?? 0, Def.Max ?? 100, Number(Spec.Reading ?? Def.DefaultReading), Def.Unit ?? "", Def.Step ?? 1),
                        ]}
                        Read={(_, St) => Spec.Reading ?? St}
                        Write={(_, Val) => PatchChannelSpec(ActiveLayer, ChKey, { Reading: Val })}
                      />
                    )}

                    {/* Shared Procedural Field Generator Sheet */}
                    {Source === "field" && (
                      <div className="mi-field-sheet">
                        <div className="mi-field-picker-row">
                          <FilterSelect
                            Label="Shared field generator"
                            Current={LinkedGen?.Id || ""}
                            AssignCurrent={(GenId) => PatchChannelSpec(ActiveLayer, ChKey, { GeneratorId: GenId })}
                            Options={Generators.map((G) => ({ Key: G.Id, Label: G.Name, Sub: G.Procedure }))}
                          />
                          <button type="button" className="mi-var-btn" onClick={() => CreateSharedGeneratorForChannel(ActiveLayer, ChKey)}>
                            <Plus size={11} />New
                          </button>
                        </div>

                        {LinkedGen && (
                          <div className="mi-field-inline-preview">
                            <img src={ConstructFieldRasterUrl(LinkedGen, 56, Def.KindType !== "colour")} alt={`${LinkedGen.Name} preview`} width={52} height={52} />
                            <div className="mi-field-inline-sliders">
                              <Fields
                                Compact
                                List={[
                                  Slide("Scale", "Field scale", 1, 32, LinkedGen.Scale ?? 6, "×", 0.5),
                                  Slide("Contrast", "Contrast", 0, 100, LinkedGen.Contrast ?? 55, "%"),
                                ]}
                                Read={(K, St) => LinkedGen[K] ?? St}
                                Write={(K, Val) =>
                                  UpdateGenerators?.(Generators.map((G) => (G.Id === LinkedGen.Id ? { ...G, [K]: Val } : G)))
                                }
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Multi-Stop Gradient / Colour Ramp */}
                    {(Source === "linear" || Source === "radial" || Source === "ramp") && (
                      <div className="mi-ramp-sheet">
                        <MultiStopStrip
                          Label="Colour / scalar ramp stops"
                          Stops={(Spec.Stops || [{ Offset: 0, Colour: "#0f172a" }, { Offset: 100, Colour: "#3b82f6" }]).map((S) => S.Colour)}
                          AssignStops={(HexList) =>
                          {
                            const NextStops = HexList.map((Colour, Idx) => ({
                              Offset: Math.round((Idx / Math.max(1, HexList.length - 1)) * 100),
                              Colour,
                            }));
                            PatchChannelSpec(ActiveLayer, ChKey, { Stops: NextStops });
                          }}
                        />
                        {Source === "linear" && (
                          <Fields
                            Compact
                            List={[Slide("Angle", "Gradient angle", 0, 360, Spec.Angle ?? 45, "°")]}
                            Read={(K, St) => Spec[K] ?? St}
                            Write={(K, Val) => PatchChannelSpec(ActiveLayer, ChKey, { [K]: Val })}
                          />
                        )}
                      </div>
                    )}

                    {/* Pattern Workspace Link */}
                    {Source === "pattern" && (
                      <div className="mi-pattern-link-box">
                        <p>Samples live <strong>{Def.Label}</strong> output from the active Pattern tile stack.</p>
                        {OpenWorkspace && (
                          <button type="button" className="mi-wide-btn" onClick={() => OpenWorkspace("Pattern")}>
                            Edit seamless tile in Pattern workspace
                          </button>
                        )}
                      </div>
                    )}

                    {/* UV Texture Input */}
                    {Source === "texture" && (
                      <Fields
                        Compact
                        List={[
                          Slide("UvScale", "UV tiling", 0.25, 16, Spec.UvScale ?? 1, "×", 0.25),
                          Flip("Triplanar", "Triplanar box projection", !!Spec.Triplanar),
                        ]}
                        Read={(K, St) => Spec[K] ?? St}
                        Write={(K, Val) => PatchChannelSpec(ActiveLayer, ChKey, { [K]: Val })}
                      />
                    )}

                    {/* Non-destructive channel remap */}
                    {Def.KindType === "scalar" && (
                      <Fields
                        Compact
                        List={[Flip("Invert", "Invert channel output", !!Spec.Invert)]}
                        Read={(K, St) => Spec[K] ?? St}
                        Write={(K, Val) => PatchChannelSpec(ActiveLayer, ChKey, { [K]: Val })}
                      />
                    )}
                  </PropertyGroup>
                );
              })()}
            </>
          )}
        </div>
      )}

      {/* ========================================== TAB 2: PROCEDURAL FIELD GENERATORS ========================================== */}
      {Tab === "fields" && (
        <div className="mi-pane">
          <div className="mi-top-row">
            <span>Shared procedural fields ({Generators.length})</span>
            <button
              type="button"
              className="mi-action-chip primary"
              onClick={() => UpdateGenerators?.([...Generators, ConstructGeneratorEntry("noise", Generators.length + 1)])}
            >
              <Plus size={12} />New procedural field
            </button>
          </div>

          {Generators.map((Gen) =>
          {
            const PreviewUrl = ConstructFieldRasterUrl(Gen, 68, false);
            const Consumers = [];
            for (const L of Layers)
            {
              for (const [ChKey, Spec] of Object.entries(L.ChannelSpecs || {}))
              {
                if (Spec?.Source === "field" && Spec.GeneratorId === Gen.Id)
                  Consumers.push(`${L.Name} · ${OpenPbrChannelByKey[ChKey]?.Short || ChKey}`);
              }
            }

            const PatchGen = (Patch) =>
              UpdateGenerators?.(Generators.map((Each) => (Each.Id === Gen.Id ? { ...Each, ...Patch } : Each)));

            return (
              <PropertyGroup key={Gen.Id} Title={Gen.Name} RightNote={`${Consumers.length} linked`}>
                <div className="mi-gen-hero">
                  <img src={PreviewUrl} alt={Gen.Name} width={64} height={64} />
                  <div className="mi-gen-hero-meta">
                    <FilterSelect
                      Label="Procedure"
                      Current={Gen.Procedure}
                      AssignCurrent={(Proc) => PatchGen({ Procedure: Proc })}
                      Options={ProceduralGeneratorProcedures.map((P) => ({ Key: P.Key, Label: P.Label, Sub: P.Note }))}
                    />
                    <div className="mi-gen-seed-btns">
                      <button type="button" onClick={() => PatchGen({ Seed: Math.floor(Math.random() * 900) + 10 })}>
                        <Shuffle size={11} />Seed {Gen.Seed}
                      </button>
                      {Generators.length > 1 && (
                        <button type="button" className="danger" onClick={() => UpdateGenerators?.(Generators.filter((G) => G.Id !== Gen.Id))} aria-label={`Delete ${Gen.Name}`}>
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <Fields
                  Compact
                  List={[
                    Entry("Name", "Generator name", Gen.Name),
                    Slide("Scale", "Spatial scale", 0.5, 32, Gen.Scale ?? 6, "×", 0.5),
                    Slide("Angle", "Orientation", 0, 360, Gen.Angle ?? 0, "°"),
                    Slide("Octaves", "Detail octaves", 1, 6, Gen.Octaves ?? 4),
                    Slide("Contrast", "Contrast", 0, 100, Gen.Contrast ?? 58, "%"),
                    Slide("Warp", "Coordinate warp", 0, 100, Gen.Warp ?? 14, "%"),
                    Slide("Amount", "Blend strength", 0, 100, Gen.Amount ?? 85, "%"),
                  ]}
                  Read={(K, St) => Gen[K] ?? St}
                  Write={(K, Val) => PatchGen({ [K]: Val })}
                />

                <MultiStopStrip
                  Label="Output colour ramp"
                  Stops={(Gen.Stops || [{ Offset: 0, Colour: "#0f172a" }, { Offset: 100, Colour: "#3b82f6" }]).map((S) => S.Colour)}
                  AssignStops={(HexList) =>
                    PatchGen({
                      Stops: HexList.map((Colour, Idx) => ({
                        Offset: Math.round((Idx / Math.max(1, HexList.length - 1)) * 100),
                        Colour,
                      })),
                    })
                  }
                />

                {Consumers.length > 0 && (
                  <div className="mi-consumers">
                    {Consumers.map((Label) => <span key={Label}>{Label}</span>)}
                  </div>
                )}
              </PropertyGroup>
            );
          })}
        </div>
      )}

      {/* ========================================== TAB 3: SHARED VARIABLES & DESIGNER VIEW ========================================== */}
      {Tab === "variables" && (
        <div className="mi-pane">
          <PropertyGroup
            Title="Designer properties view"
            RightNote={`${Variables.filter((V) => V.Exposed).length} exposed`}
            Hint="Range-clamped parameters exposed from the modular stack for artists and level designers."
          >
            {Variables.filter((V) => V.Exposed).length > 0 ? (
              <Fields
                List={Variables.filter((V) => V.Exposed).map((Var) =>
                  Var.KindType === "colour"
                    ? Tint(Var.Id, Var.Name, Var.Reading || "#3b82f6")
                    : Slide(Var.Id, Var.Name, Var.Min ?? 0, Var.Max ?? 100, Number(Var.Reading ?? 50), Var.Unit ?? "", Var.Step ?? 1),
                )}
                Read={(Id, St) => Variables.find((V) => V.Id === Id)?.Reading ?? St}
                Write={(Id, Val) =>
                  UpdateVariables?.(Variables.map((V) => (V.Id === Id ? { ...V, Reading: Val } : V)))
                }
              />
            ) : (
              <p className="mi-note">No variables exposed yet — toggle Expose below or click Variable on any channel.</p>
            )}
          </PropertyGroup>

          <PropertyGroup Title="Shared variable registry" RightNote={`${Variables.length} total`}>
            <div className="mi-inline-actions">
              <button
                type="button"
                className="mi-action-chip"
                onClick={() =>
                  UpdateVariables?.([
                    ...Variables,
                    { Id: `var-${Date.now().toString(36).slice(-4)}`, Name: `Parameter ${Variables.length + 1}`, KindType: "scalar", Reading: 50, Min: 0, Max: 100, Step: 1, Unit: "%", Exposed: true },
                  ])
                }
              >
                <Plus size={11} />Scalar variable
              </button>
              <button
                type="button"
                className="mi-action-chip"
                onClick={() =>
                  UpdateVariables?.([
                    ...Variables,
                    { Id: `var-${Date.now().toString(36).slice(-4)}`, Name: `Tint ${Variables.length + 1}`, KindType: "colour", Reading: "#3b82f6", Exposed: true },
                  ])
                }
              >
                <Plus size={11} />Colour variable
              </button>
            </div>

            {Variables.map((Var) => (
              <div key={Var.Id} className="mi-var-card">
                <div className="mi-var-card-head">
                  <input
                    type="text"
                    value={Var.Name}
                    aria-label="Variable name"
                    onChange={(E) => UpdateVariables?.(Variables.map((V) => (V.Id === Var.Id ? { ...V, Name: E.target.value } : V)))}
                  />
                  <label className="mi-expose-toggle">
                    <input
                      type="checkbox"
                      checked={!!Var.Exposed}
                      onChange={(E) => UpdateVariables?.(Variables.map((V) => (V.Id === Var.Id ? { ...V, Exposed: E.target.checked } : V)))}
                    />
                    <span>Expose</span>
                  </label>
                  <button
                    type="button"
                    aria-label={`Delete ${Var.Name}`}
                    onClick={() => UpdateVariables?.(Variables.filter((V) => V.Id !== Var.Id))}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
                {Var.KindType !== "colour" && (
                  <div className="mi-var-bounds">
                    <label>
                      Min
                      <input
                        type="number"
                        value={Var.Min ?? 0}
                        onChange={(E) => UpdateVariables?.(Variables.map((V) => (V.Id === Var.Id ? { ...V, Min: Number(E.target.value) } : V)))}
                      />
                    </label>
                    <label>
                      Max
                      <input
                        type="number"
                        value={Var.Max ?? 100}
                        onChange={(E) => UpdateVariables?.(Variables.map((V) => (V.Id === Var.Id ? { ...V, Max: Number(E.target.value) } : V)))}
                      />
                    </label>
                  </div>
                )}
              </div>
            ))}
          </PropertyGroup>
        </div>
      )}

      {/* ========================================== TAB 4: PATCH BAKER & SPECIFICATION EXPORT ========================================== */}
      {Tab === "export" && (
        <div className="mi-pane">
          <PropertyGroup Title="Procedural flat-patch baker" RightNote={`${BakeRes}²`}>
            <Fields
              List={[
                Pick("BakeRes", "Patch resolution", ["512", "1024", "2048", "4096"], BakeRes),
              ]}
              Read={(_, St) => BakeRes || St}
              Write={(_, Val) => AssignBakeRes(Val)}
            />
            {OpenWorkspace && (
              <div className="mi-inline-actions">
                <button type="button" className="mi-action-chip primary" onClick={() => OpenWorkspace("Paint")}>
                  <span>Send finish to Paint</span>
                  <ArrowUpRight size={12} />
                </button>
                <button type="button" className="mi-action-chip" onClick={() => OpenWorkspace("Bake")}>
                  <span>Open in Bake patch mode</span>
                  <ArrowUpRight size={12} />
                </button>
              </div>
            )}
          </PropertyGroup>

          <PropertyGroup Title="OpenPBR specification (.material)" RightNote="TOML / JSON">
            <pre className="mi-code">{TomlPreview}</pre>
            <div className="mi-inline-actions">
              <button type="button" className="mi-action-chip" onClick={() => CopyText("toml", TomlPreview)}>
                {CopiedFormat === "toml" ? <Check size={11} /> : <Copy size={11} />}
                <span>{CopiedFormat === "toml" ? "Copied TOML" : "Copy .material TOML"}</span>
              </button>
              <button
                type="button"
                className="mi-action-chip"
                onClick={() => CopyText("json", JSON.stringify({ SlotName, PieceName, MaterialParameters, Layers, Generators, Variables }, null, 2))}
              >
                {CopiedFormat === "json" ? <Check size={11} /> : <Copy size={11} />}
                <span>{CopiedFormat === "json" ? "Copied JSON" : "Copy JSON v2"}</span>
              </button>
            </div>
          </PropertyGroup>
        </div>
      )}
    </div>
  );
}
