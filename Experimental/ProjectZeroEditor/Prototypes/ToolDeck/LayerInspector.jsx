//============================================================================================================================================
//                                                            LAYERINSPECTOR.JSX
//============================================================================================================================================
// 🧩 Texture Studio inspectors adopted for Texture paint (Layer + Mask + History), Pattern (Shape / Surface / Repeat / Presets)
// and Stamp (Component / Targets / Place / Presets).

import React, { useState } from "react";
import { Eye, EyeOff, Lock, LockOpen, CircleDashed, RotateCcw, Plus, Check, Sparkles, Stamp as StampIcon } from "lucide-react";
import { Fields, Slide, Flip, Pick, Drop, Tint, Entry } from "./Fields.jsx";
import {
  BlendModes, SurfaceChannelDefs, PatternTemplates, StampTemplates,
  LayerSwatch, PatternMotifSvg, StampGraphicSvg,
} from "./PatternStampPreview.jsx";
import "./LayerInspector.css";

const SwatchSet = ["#3b82f6", "#ef4444", "#f59e0b", "#10b981", "#f8fafc", "#1e293b", "#8a4a22", "#a855f7"];

function Card({ Title, Right = null, Children })
{
  return (
    <section className="li-card">
      <header className="li-card-head">
        <h4>{Title}</h4>
        {Right}
      </header>
      {Children}
    </section>
  );
}

export function LayerInspector({
  Workspace,
  Piece,
  Layers,
  Selected,
  SelectedTarget = "layer",
  PickTarget,
  UpdateLayer,
  AddTemplateLayer,
  ResetStack,
  History = [],
  JumpHistory,
})
{
  const [PaintTab, AssignPaintTab] = useState("Inspector");
  const [PatternTab, AssignPatternTab] = useState("Shape");
  const [StampTab, AssignStampTab] = useState("Component");
  const [TileRepeat, AssignTileRepeat] = useState(3);
  const [SoloPreview, AssignSoloPreview] = useState(false);
  const [PressedNotice, AssignPressedNotice] = useState("");

  if (!Selected) return null;

  const FolderOptions = [
    { Key: "", Label: "Root / ungrouped" },
    ...Layers.filter((Each) => Each.Kind === "Folder" && Each.Key !== Selected.Key).map((Each) => ({ Key: Each.Key, Label: Each.Name })),
  ];
  const Position = Layers.findIndex((Each) => Each.Key === Selected.Key) + 1;
  const Locked = !!Selected.Locked;

  const ReadLayer = (Key, Fallback) =>
  {
    if (Key === "Parent") return Selected.Parent || "";
    return Selected[Key] !== undefined ? Selected[Key] : Fallback;
  };
  const WriteLayer = (Key, Next) =>
  {
    if (Locked && Key !== "Locked" && Key !== "Visible") return;
    if (Key === "Parent") UpdateLayer(Selected.Key, { Parent: Next || null });
    else UpdateLayer(Selected.Key, { [Key]: Next });
  };

  const ReadMask = (Key, Fallback) => (Selected.Mask && Selected.Mask[Key] !== undefined ? Selected.Mask[Key] : Fallback);
  const WriteMask = (Key, Next) =>
  {
    if (Locked || !Selected.Mask) return;
    UpdateLayer(Selected.Key, { Mask: { ...Selected.Mask, [Key]: Next } });
  };

  const ToggleChannel = (ChKey) =>
  {
    if (Locked) return;
    const Cur = Selected.Channels || {};
    UpdateLayer(Selected.Key, { Channels: { ...Cur, [ChKey]: !Cur[ChKey] } });
  };

  const StatusBar = (
    <div className="li-pills">
      <button
        type="button"
        className={"li-pill" + (Selected.Visible !== false ? " on" : "")}
        onClick={() => UpdateLayer(Selected.Key, { Visible: Selected.Visible === false })}
      >
        {Selected.Visible === false ? <EyeOff size={12} /> : <Eye size={12} />}
        <span>{Selected.Visible === false ? "Hidden" : "Visible"}</span>
      </button>
      <button
        type="button"
        className={"li-pill" + (Locked ? " warn" : "")}
        onClick={() => UpdateLayer(Selected.Key, { Locked: !Locked })}
      >
        {Locked ? <Lock size={12} /> : <LockOpen size={12} />}
        <span>{Locked ? "Locked" : "Unlocked"}</span>
      </button>
      {Selected.Mask && (
        <button
          type="button"
          className={"li-pill" + (SelectedTarget === "mask" ? " on" : "")}
          onClick={() => PickTarget(SelectedTarget === "mask" ? "layer" : "mask")}
        >
          <CircleDashed size={12} />
          <span>{SelectedTarget === "mask" ? "Editing mask" : "Has mask"}</span>
        </button>
      )}
    </div>
  );

  // ==================================================================================================== PATTERN INSPECTOR
  if (Workspace.Key === "Pattern")
  {
    return (
      <div className="li">
        <div className="in-crumb">
          <span>Inspector / Pattern</span>
          <button type="button" onClick={ResetStack} title="Reset pattern stack"><RotateCcw size={11} />Reset</button>
        </div>

        <div className="li-tabs" role="tablist">
          {["Shape", "Surface", "Repeat", "Presets"].map((Tab) => (
            <button key={Tab} type="button" role="tab" aria-selected={PatternTab === Tab} className={PatternTab === Tab ? "on" : ""} onClick={() => AssignPatternTab(Tab)}>
              {Tab}
            </button>
          ))}
        </div>

        <div className="li-hero-card">
          <div className="li-hero-frame">
            <PatternMotifSvg Motif={Selected} Repeat={TileRepeat} Size={184} />
          </div>
          <div className="li-hero-bar">
            <span>{Selected.Name}</span>
            <div className="li-mini-seg">
              <button type="button" className={TileRepeat === 1 ? "on" : ""} onClick={() => AssignTileRepeat(1)}>1×1 Tile</button>
              <button type="button" className={TileRepeat === 3 ? "on" : ""} onClick={() => AssignTileRepeat(3)}>3×3 Repeat</button>
            </div>
          </div>
        </div>

        {StatusBar}
        {Locked && <p className="li-lock-note">Motif layer is locked — unlock above to edit geometry or weave.</p>}

        {PatternTab === "Shape" && (
          <>
            <Card Title="Blending · hierarchy" Children={
              <Fields
                Disabled={Locked}
                RowSwitches
                List={[
                  Entry("Name", "Motif name", Selected.Name),
                  Drop("Parent", "Parent folder", FolderOptions, Selected.Parent || ""),
                  Drop("Blend", "Blend mode", BlendModes, Selected.Blend || "Normal"),
                  Slide("Opacity", "Opacity", 0, 100, 100, "%"),
                ]}
                Read={ReadLayer}
                Write={WriteLayer}
              />
            } />
            <Card Title="Motif · stroke · colours" Children={
              <Fields
                Disabled={Locked}
                RowSwitches
                List={[
                  Drop("Motif", "Motif family", [
                    { Key: "twill", Label: "Carbon / twill weave" },
                    { Key: "perforated", Label: "Perforated hex" },
                    { Key: "chevron", Label: "Stepped chevron" },
                    { Key: "star", Label: "Geometric rosette" },
                    { Key: "herringbone", Label: "Herringbone" },
                    { Key: "diamond", Label: "Diamond quilt stitch" },
                  ], Selected.Motif || "twill"),
                  Tint("FillColour", "Primary colour", "#252b36", SwatchSet),
                  Tint("SecondaryColour", "Ground colour", "#13171e", SwatchSet),
                  Tint("StrokeColour", "Stroke colour", "#3b82f6", SwatchSet),
                  Slide("StrokeThickness", "Stroke thickness", 0.5, 16, 2.5, "px", 0.5),
                  Slide("Rotation", "Motif angle", 0, 360, 0, "°"),
                  Slide("Scale", "Motif scale", 35, 180, 100, "%"),
                ]}
                Read={ReadLayer}
                Write={WriteLayer}
              />
            } />
          </>
        )}

        {PatternTab === "Surface" && (
          <>
            <Card Title="PBR channel targets" Children={
              <div className="li-ch-pills">
                {SurfaceChannelDefs.map((Ch) => (
                  <button key={Ch.Key} type="button" disabled={Locked} className={Selected.Channels?.[Ch.Key] ? "on" : ""} onClick={() => ToggleChannel(Ch.Key)}>
                    {Ch.Short}
                  </button>
                ))}
              </div>
            } />
            <Card Title="Textile · relief" Children={
              <Fields
                Disabled={Locked}
                RowSwitches
                List={[
                  Drop("Weave", "Textile finish", ["Carbon twill", "Perforated leather", "Plain weave", "Satin", "Herringbone", "Contrast stitch"], Selected.Weave || "Carbon twill"),
                  Slide("Relief", "Height relief", 0, 100, 55, "%"),
                  Slide("Roughness", "Yarn roughness", 0, 100, 45, "%"),
                  Slide("Metallic", "Metallic thread", 0, 100, 10, "%"),
                ]}
                Read={ReadLayer}
                Write={WriteLayer}
              />
            } />
          </>
        )}

        {PatternTab === "Repeat" && (
          <Card Title="Seamless tiling · symmetry" Children={
            <Fields
              Disabled={Locked}
              RowSwitches
              List={[
                Pick("Lattice", "Lattice", ["Square", "Brick 50%", "Hexagonal"]),
                Pick("TileRes", "Resolution", ["512", "1024", "2048", "4096"], "2048"),
                Drop("Symmetry", "Symmetry", ["None", "Mirror 4-way", "Hexagonal", "Radial 8"], Selected.Symmetry || "Mirror 4-way"),
                Slide("Sides", "Polygon / spokes", 3, 16, 6),
              ]}
              Read={ReadLayer}
              Write={WriteLayer}
            />
          } />
        )}

        {PatternTab === "Presets" && (
          <Card Title="Pattern library" Children={
            <div className="li-presets">
              {PatternTemplates.map((Preset) => (
                <div key={Preset.Key} className="li-preset-row">
                  <PatternMotifSvg Motif={Preset} Repeat={2} Size={44} Rounded />
                  <div className="li-preset-text">
                    <strong>{Preset.Name}</strong>
                    <small>{Preset.Group} · {Preset.Weave}</small>
                  </div>
                  <button type="button" disabled={Locked} onClick={() => UpdateLayer(Selected.Key, { ...Preset, Key: Selected.Key, Name: Preset.Name })}>Apply</button>
                  <button type="button" className="accent" onClick={() => AddTemplateLayer?.(Preset)} title="Add as new motif layer"><Plus size={12} /></button>
                </div>
              ))}
            </div>
          } />
        )}
      </div>
    );
  }

  // ==================================================================================================== STAMP INSPECTOR
  if (Workspace.Key === "Stamp")
  {
    return (
      <div className="li">
        <div className="in-crumb">
          <span>Inspector / Stamp</span>
          <button type="button" onClick={ResetStack} title="Reset stamp stack"><RotateCcw size={11} />Reset</button>
        </div>

        <div className="li-tabs" role="tablist">
          {["Component", "Targets", "Place", "Presets"].map((Tab) => (
            <button key={Tab} type="button" role="tab" aria-selected={StampTab === Tab} className={StampTab === Tab ? "on" : ""} onClick={() => AssignStampTab(Tab)}>
              {Tab}
            </button>
          ))}
        </div>

        <div className="li-hero-card">
          <div className="li-hero-frame">
            <StampGraphicSvg
              Layers={SoloPreview ? [Selected] : Layers}
              Backdrop={Piece?.Swatch || "#1d3c78"}
              Size={184}
            />
          </div>
          <div className="li-hero-bar">
            <span>{Piece?.Name || "Surface"}</span>
            <div className="li-mini-seg">
              <button type="button" className={!SoloPreview ? "on" : ""} onClick={() => AssignSoloPreview(false)}>Full stack</button>
              <button type="button" className={SoloPreview ? "on" : ""} onClick={() => AssignSoloPreview(true)}>Selected</button>
            </div>
          </div>
        </div>

        {StatusBar}
        {Locked && <p className="li-lock-note">Component is locked — unlock above to edit lettering or placement.</p>}

        {StampTab === "Component" && (
          <>
            <Card Title="Component · blend" Children={
              <Fields
                Disabled={Locked}
                RowSwitches
                List={[
                  Entry("Name", "Component name", Selected.Name),
                  Drop("Parent", "Parent folder", FolderOptions, Selected.Parent || ""),
                  Drop("Blend", "Blend mode", BlendModes, Selected.Blend || "Normal"),
                  Slide("Opacity", "Opacity", 0, 100, 100, "%"),
                ]}
                Read={ReadLayer}
                Write={WriteLayer}
              />
            } />
            <Card Title="Lettering · vector contour" Children={
              <Fields
                Disabled={Locked}
                RowSwitches
                List={[
                  Entry("StampText", "Stamp text", Selected.StampText ?? "", "Optional lettering…"),
                  Drop("Font", "Typeface", ["DM Sans", "Monospace"], Selected.Font || "DM Sans"),
                  Slide("FontSize", "Glyph size", 10, 96, 48, "px"),
                  Slide("Tracking", "Tracking", -6, 20, 2, "px"),
                  Drop("Shape", "Backing shape", ["None", "Circle", "Rectangle", "Triangle", "Hexagon", "Star"], Selected.Shape || "Circle"),
                  Tint("FillColour", "Fill colour", "#f8fafc", SwatchSet),
                  Tint("SecondaryColour", "Text on plate", "#f8fafc", SwatchSet),
                  Tint("StrokeColour", "Stroke colour", "#3b82f6", SwatchSet),
                  Slide("StrokeThickness", "Stroke thickness", 0, 16, 3, "px", 0.5),
                  Slide("CornerRadius", "Corner radius", 0, 28, 8, "px"),
                ]}
                Read={ReadLayer}
                Write={WriteLayer}
              />
            } />
            <Card Title="Array repeater" Children={
              <Fields
                Disabled={Locked}
                RowSwitches
                List={[
                  Pick("ArrayMode", "Repeater", ["Single", "Radial"]),
                  Slide("ArrayCount", "Copies", 1, 12, 6),
                ]}
                Read={ReadLayer}
                Write={WriteLayer}
              />
            } />
          </>
        )}

        {StampTab === "Targets" && (
          <>
            <Card Title="PBR channel targets" Children={
              <div className="li-ch-pills">
                {SurfaceChannelDefs.map((Ch) => (
                  <button key={Ch.Key} type="button" disabled={Locked} className={Selected.Channels?.[Ch.Key] ? "on" : ""} onClick={() => ToggleChannel(Ch.Key)}>
                    {Ch.Short}
                  </button>
                ))}
              </div>
            } />
            <Card Title="Relief · surface finish" Children={
              <Fields
                Disabled={Locked}
                RowSwitches
                List={[
                  Slide("Emboss", "Emboss / deboss", -100, 100, 14, "%"),
                  Slide("Roughness", "Stamp roughness", 0, 100, 26, "%"),
                  Slide("Metallic", "Stamp metallic", 0, 100, 0, "%"),
                ]}
                Read={ReadLayer}
                Write={WriteLayer}
              />
            } />
          </>
        )}

        {StampTab === "Place" && (
          <Card Title="Surface projection" Children={
            <>
              <Fields
                Disabled={Locked}
                RowSwitches
                List={[
                  Drop("Projection", "Projection", ["Tangent planar", "UV", "Triplanar", "Camera"], Selected.Projection || "Tangent planar"),
                  Slide("Scale", "Stamp scale", 25, 180, 100, "%"),
                  Slide("Rotation", "Stamp angle", -180, 180, 0, "°"),
                  Slide("OffsetX", "Offset X", -80, 80, 0, "px"),
                  Slide("OffsetY", "Offset Y", -80, 80, 0, "px"),
                  Slide("Feather", "Edge feather", 0, 24, 2, "px"),
                ]}
                Read={ReadLayer}
                Write={WriteLayer}
              />
              <button
                type="button"
                className="li-primary-btn"
                onClick={() => AssignPressedNotice(`Pressed "${Selected.Name}" onto ${Piece?.Name || "surface"}`)}
              >
                <StampIcon size={13} />Press stamp onto {Piece?.Name || "surface"}
              </button>
              {PressedNotice && <p className="li-confirm"><Check size={12} />{PressedNotice}</p>}
            </>
          } />
        )}

        {StampTab === "Presets" && (
          <Card Title="Stamp starter decals" Children={
            <div className="li-presets">
              {StampTemplates.map((Preset) => (
                <div key={Preset.Key} className="li-preset-row">
                  <StampGraphicSvg Layers={[Preset]} Backdrop="#182030" Size={44} Rounded />
                  <div className="li-preset-text">
                    <strong>{Preset.Name}</strong>
                    <small>{Preset.Kind} · {Preset.Shape}</small>
                  </div>
                  <button type="button" disabled={Locked} onClick={() => UpdateLayer(Selected.Key, { ...Preset, Key: Selected.Key })}>Apply</button>
                  <button type="button" className="accent" onClick={() => AddTemplateLayer?.(Preset)} title="Add as new component"><Plus size={12} /></button>
                </div>
              ))}
            </div>
          } />
        )}
      </div>
    );
  }

  // ==================================================================================================== TEXTURE PAINT INSPECTOR
  return (
    <div className="li">
      <div className="in-crumb">
        <span>Inspector / Texture paint</span>
        <button type="button" onClick={ResetStack} title="Reset layer stack"><RotateCcw size={11} />Reset</button>
      </div>

      <div className="li-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={PaintTab === "Inspector"} className={PaintTab === "Inspector" ? "on" : ""} onClick={() => AssignPaintTab("Inspector")}>
          Inspector
        </button>
        <button type="button" role="tab" aria-selected={PaintTab === "History"} className={PaintTab === "History" ? "on" : ""} onClick={() => AssignPaintTab("History")}>
          History ({History.length})
        </button>
      </div>

      {PaintTab === "History" ? (
        <Card Title="Non-destructive session history" Children={
          <div className="li-history">
            {History.map((Step, At) => (
              <button key={Step.Id} type="button" className={"li-history-row" + (At === 0 ? " latest" : "")} onClick={() => JumpHistory?.(Step)}>
                <span className="li-history-dot" />
                <span>{Step.Label}</span>
                <small>{Step.When}</small>
              </button>
            ))}
            {!History.length && <p className="li-muted">Actions on layers, masks and channels are logged here.</p>}
          </div>
        } />
      ) : (
        <>
          <div className="li-layer-head">
            <LayerSwatch WorkspaceKey="Paint" Layer={Selected} MaskView={SelectedTarget === "mask"} Size={44} />
            <div className="li-layer-titles">
              <small>{SelectedTarget === "mask" ? "MASK SETTINGS" : `${Selected.Kind.toUpperCase()} LAYER`}</small>
              <h1>{Selected.Name}</h1>
              <span>{Piece?.Name || "Mesh"} · Layer {Position} of {Layers.length}</span>
            </div>
          </div>

          {StatusBar}
          {Locked && <p className="li-lock-note">Layer is locked — unlock above to modify channels or mask.</p>}

          <Card Title="Blending · hierarchy" Children={
            <Fields
              Disabled={Locked}
              RowSwitches
              List={[
                Entry("Name", "Layer name", Selected.Name),
                Drop("Parent", "Parent folder", FolderOptions, Selected.Parent || ""),
                Drop("Blend", "Blend mode", BlendModes, Selected.Blend || "Normal"),
                Slide("Opacity", "Layer opacity", 0, 100, 100, "%"),
              ]}
              Read={ReadLayer}
              Write={WriteLayer}
            />
          } />

          {SelectedTarget === "mask" && Selected.Mask ? (
            <Card
              Title="Layer mask"
              Right={<button type="button" className="li-link-btn" onClick={() => PickTarget("layer")}>Back to layer →</button>}
              Children={
                <>
                  <Fields
                    Disabled={Locked}
                    RowSwitches
                    List={[
                      Pick("Mode", "Mask mode", ["Coverage", "Generator", "Gradient"]),
                      Drop("Generator", "Procedural driver", ["None", "Curvature", "Occlusion · dirt", "Edge wear", "Cavity", "World height"], Selected.Mask.Generator || "Curvature"),
                      Slide("Balance", "Balance", 0, 100, 50, "%"),
                      Slide("Contrast", "Contrast", 0, 100, 55, "%"),
                      Slide("Blur", "Feather blur", 0, 24, 1, "px"),
                      Flip("Invert", "Invert mask", false),
                    ]}
                    Read={ReadMask}
                    Write={WriteMask}
                  />
                  <button type="button" disabled={Locked} className="li-danger-btn" onClick={() => { UpdateLayer(Selected.Key, { Mask: null }); PickTarget("layer"); }}>
                    Remove mask
                  </button>
                </>
              }
            />
          ) : (
            <>
              <Card Title="PBR surface channels" Children={
                <>
                  <div className="li-ch-pills">
                    {SurfaceChannelDefs.map((Ch) => (
                      <button key={Ch.Key} type="button" disabled={Locked} className={Selected.Channels?.[Ch.Key] ? "on" : ""} onClick={() => ToggleChannel(Ch.Key)}>
                        {Ch.Short}
                      </button>
                    ))}
                  </div>
                  <Fields
                    Disabled={Locked}
                    RowSwitches
                    List={[
                      ...(Selected.Channels?.colour !== false ? [Tint("FillColour", "Base colour", "#3b82f6", SwatchSet)] : []),
                      ...(Selected.Channels?.roughness !== false ? [Slide("Roughness", "Roughness", 0, 100, 35, "%")] : []),
                      ...(Selected.Channels?.metallic ? [Slide("Metallic", "Metallic", 0, 100, 0, "%")] : []),
                      ...(Selected.Channels?.height ? [Slide("Height", "Height offset", -100, 100, 8, "%")] : []),
                      ...(Selected.Channels?.coat ? [Slide("Coat", "Clear coat", 0, 100, 60, "%")] : []),
                      Slide("Tiling", "UV tiling", 0.25, 16, 1, "×", 0.25),
                      Flip("Triplanar", "Triplanar projection", false),
                    ]}
                    Read={ReadLayer}
                    Write={WriteLayer}
                  />
                </>
              } />

              {Selected.Kind === "Generator" && (
                <Card Title="Smart generator" Children={
                  <Fields
                    Disabled={Locked}
                    RowSwitches
                    List={[
                      Drop("GeneratorType", "Generator", ["Edge wear", "Dirt · splashes", "Cavity dust", "Curvature highlight", "Sun fade"], Selected.GeneratorType || "Edge wear"),
                      Slide("Balance", "Wear balance", 0, 100, 45, "%"),
                      Slide("Contrast", "Edge contrast", 0, 100, 65, "%"),
                      Slide("Grunge", "Grunge breakup", 0, 100, 35, "%"),
                    ]}
                    Read={ReadLayer}
                    Write={WriteLayer}
                  />
                } />
              )}

              {Selected.Kind === "Material" && (
                <Card Title="Material preset" Children={
                  <Fields
                    Disabled={Locked}
                    RowSwitches
                    List={[
                      Drop("MaterialPreset", "Surface preset", [
                        "Car paint · cobalt",
                        "Car paint · crimson",
                        "Carbon fibre twill",
                        "Brushed structural steel",
                        "Anodised alloy",
                        "Vulcanised tyre rubber",
                      ], Selected.MaterialPreset || "Car paint · cobalt"),
                      Tint("SecondaryColour", "Undercoat tint", "#0f172a", SwatchSet),
                    ]}
                    Read={ReadLayer}
                    Write={WriteLayer}
                  />
                } />
              )}

              {Selected.Kind === "Decal" && (
                <Card Title="Decal projection" Children={
                  <Fields
                    Disabled={Locked}
                    RowSwitches
                    List={[
                      Drop("Projection", "Projection", ["Tangent planar", "UV", "Triplanar", "Camera"], Selected.Projection || "Tangent planar"),
                      Slide("DecalScale", "Decal scale", 10, 250, 90, "%"),
                      Slide("DecalAngle", "Decal angle", -180, 180, 0, "°"),
                      Slide("DepthLimit", "Normal grazing fade", 5, 90, 55, "°"),
                    ]}
                    Read={ReadLayer}
                    Write={WriteLayer}
                  />
                } />
              )}

              <Card
                Title="Layer mask"
                Right={Selected.Mask && <button type="button" className="li-link-btn" onClick={() => PickTarget("mask")}>Edit mask →</button>}
                Children={
                  Selected.Mask ? (
                    <div className="li-mask-summary">
                      <LayerSwatch WorkspaceKey="Paint" Layer={Selected} MaskView Size={32} />
                      <div>
                        <strong>{Selected.Mask.Mode} mask</strong>
                        <small>{Selected.Mask.Generator !== "None" ? Selected.Mask.Generator : "Painted coverage"} · {Selected.Mask.Balance}%</small>
                      </div>
                      <button type="button" disabled={Locked} onClick={() => WriteMask("Invert", !Selected.Mask.Invert)}>
                        {Selected.Mask.Invert ? "Inverted" : "Invert"}
                      </button>
                    </div>
                  ) : (
                    <div className="li-mask-add">
                      <button type="button" disabled={Locked} onClick={() => { UpdateLayer(Selected.Key, { Mask: { Mode: "Coverage", Generator: "None", Balance: 50, Contrast: 50, Blur: 0, Invert: false } }); PickTarget("mask"); }}>
                        <Plus size={12} />Reveal mask
                      </button>
                      <button type="button" disabled={Locked} onClick={() => { UpdateLayer(Selected.Key, { Mask: { Mode: "Generator", Generator: "Curvature", Balance: 44, Contrast: 68, Blur: 1, Invert: false } }); PickTarget("mask"); }}>
                        <Sparkles size={12} />Smart curvature
                      </button>
                    </div>
                  )
                }
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
