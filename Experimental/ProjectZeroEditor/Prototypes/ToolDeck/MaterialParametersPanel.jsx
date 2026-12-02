//============================================================================================================================================
//                                                  MATERIALPARAMETERSPANEL.JSX
//============================================================================================================================================
// 🧩 Full Physical & Tuned Profile Parameter Inspector for the Material Workspace:
//   • Active Material Header Bar with optical shaderball preview, searchable 168-Material selector, ContentBrowser trigger & Save to Project
//   • Tuned Profile Controls across all 57 physical profiles (Automotive paint, Iridescent paint, Brushed alloy, Woven textile, Denim,
//     Mineral sand grains, 4-bed Layered mineral sand, Sour sugar & rock candy, Printed circuit board, Lithography wafer, Animated & VFX)
//   • Interactive Flake Colour Swatch / Ramp editor, 9-Weave construction picker, Metal/Surface Scratches, Thin-Film Iridescence,
//     and collapsible Full Raw Physical OpenPBR parameter groups.

import React, { useMemo } from "react";
import {
  FolderOpen, Plus, Sparkles, SlidersHorizontal, BookmarkPlus, Layers as LayersIcon, Trash2, RotateCcw, Copy,
} from "lucide-react";
import { Fields, Slide, Flip, Pick, Drop, Tint } from "./Fields.jsx";
import { PropertyGroup, FilterSelect, MultiStopStrip } from "./InspectorControls.jsx";
import {
  NormalizeMaterialEntry, ResolveMaterialProfile, QueryProfileControlReading,
  AssignProfileControlReading, AssignProfileColourReading, BasicWeaveDefinitions,
  DefaultSandBed, ConstructMaterialSphereSvgUrl, ProceduralSurfaceNames,
} from "./MaterialProfileEngine.js";
import { CompiledMaterialThumb } from "./MaterialShaderCompiler.js";

export function MaterialHeaderSelectorBar({
  ActiveParameters,
  AllMaterials = [],
  SelectMaterialFromLibrary,
  OpenContentBrowser,
  SaveMaterialToProject,
  CopyActivePbrStack = null,
  PastePbrStack = null,
  AddPbrStack = null,
  PbrStackClipboard = null,
})
{
  const Safe = NormalizeMaterialEntry(ActiveParameters);
  const PickerOptions = useMemo(
    () =>
      AllMaterials.map((Mat) => ({
        Key: Mat.id,
        Label: Mat.name,
        Sub: `${Mat.category} · ${Mat.profileTitle || Mat.label}`,
      })),
    [AllMaterials],
  );

  return (
    <div className="mp-top-bar">
      <div className="mp-top-identity">
        <CompiledMaterialThumb Params={Safe} Size={42} Alt={Safe.name || "Material"} ClassName="mp-top-sphere" />
        <div className="mp-top-copy">
          <span className="mp-top-kicker">
            {(Safe.category || "SURFACE").toUpperCase()} · {Safe.profileTitle || "OpenPBR"} · {ProceduralSurfaceNames[Safe.surfaceCode ?? 0] || "Homogeneous"}
          </span>
          <strong>{Safe.name || "Custom Material"}</strong>
          {Safe.description && <small>{Safe.description}</small>}
        </div>
      </div>

      <FilterSelect
        Label="Material preset / library"
        Prefix="Mat:"
        Placeholder={`Filter ${AllMaterials.length} physical materials...`}
        Current={Safe.id || AllMaterials[0]?.id}
        Options={PickerOptions}
        AssignCurrent={(MatId) =>
        {
          const Chosen = AllMaterials.find((M) => M.id === MatId);
          if (Chosen) SelectMaterialFromLibrary?.(Chosen);
        }}
      />

      <div className="mp-top-btns">
        {OpenContentBrowser && (
          <button
            type="button"
            className="mp-browse-btn primary"
            onClick={() => OpenContentBrowser("Materials")}
          >
            <FolderOpen size={12} />
            <span>Browse Materials ({AllMaterials.length})</span>
          </button>
        )}
        {SaveMaterialToProject && (
          <button
            type="button"
            className="mp-browse-btn"
            title="Save current material & parameters into Project ContentBrowser"
            onClick={() => SaveMaterialToProject(Safe)}
          >
            <BookmarkPlus size={12} />
            <span>Save to Project</span>
          </button>
        )}
        {CopyActivePbrStack && (
          <button
            type="button"
            className="mp-browse-btn mp-copy-stack-btn"
            title="Copy full OpenPBR LayerStack to clipboard"
            onClick={() => CopyActivePbrStack()}
          >
            <Copy size={12} />
            <span>Copy PBR Stack</span>
          </button>
        )}
        {PbrStackClipboard && PastePbrStack && (
          <button
            type="button"
            className="mp-browse-btn mp-paste-stack-btn"
            title={`Replace slot with copied PBR LayerStack (${PbrStackClipboard.MaterialName})`}
            onClick={() => PastePbrStack()}
          >
            <LayersIcon size={12} />
            <span>Paste Stack</span>
          </button>
        )}
        {PbrStackClipboard && AddPbrStack && (
          <button
            type="button"
            className="mp-browse-btn mp-add-stack-btn"
            title={`Non-destructively +Add copied PBR LayerStack (${PbrStackClipboard.MaterialName})`}
            onClick={() => AddPbrStack()}
          >
            <Plus size={12} />
            <span>+ Add Stack</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function MaterialParametersPanel({
  Parameters,
  UpdateParameters,
  RebuildStackFromParameters,
  Variables = [],
  UpdateVariables,
})
{
  const Safe = NormalizeMaterialEntry(Parameters);
  const Profile = useMemo(() => ResolveMaterialProfile(Safe), [Safe]);

  const WriteDirect = (Key, NextVal) =>
  {
    UpdateParameters?.({ ...Safe, [Key]: NextVal });
  };
  const ReadDirect = (Key, Start) => (Safe[Key] !== undefined ? Safe[Key] : Start);

  const ControlsByGroup = (GroupName) => Profile.controls.filter((C) => (C.group || "finish") === GroupName);

  const RenderProfileControlList = (GroupControls) =>
  {
    if (!GroupControls.length) return null;
    const FieldSpecs = GroupControls.map((Ctrl) =>
    {
      if (Ctrl.direct)
      {
        const Min = Ctrl.min ?? 0;
        const Max = Ctrl.log ? Math.min(Ctrl.max ?? 1000, 1000) : (Ctrl.max ?? 1);
        const Step = Ctrl.step ?? (Max > 20 ? 1 : 0.01);
        const Cur = QueryProfileControlReading(Safe, Ctrl);
        return Slide(Ctrl.id, Ctrl.label, Min, Max, Number(Cur.toFixed(3)), Ctrl.unit || "", Step);
      }
      const CurPct = Math.round(QueryProfileControlReading(Safe, Ctrl) * 100);
      return Slide(Ctrl.id, Ctrl.label, 0, 100, CurPct, "%", 1);
    });

    return (
      <Fields
        Compact
        List={FieldSpecs}
        Read={(CtrlId, Start) =>
        {
          const Ctrl = GroupControls.find((C) => C.id === CtrlId);
          if (!Ctrl) return Start;
          const Raw = QueryProfileControlReading(Safe, Ctrl);
          return Ctrl.direct ? Number(Raw.toFixed(3)) : Math.round(Raw * 100);
        }}
        Write={(CtrlId, NextVal) =>
        {
          const Ctrl = GroupControls.find((C) => C.id === CtrlId);
          if (!Ctrl) return;
          const NormalizedInput = Ctrl.direct ? Number(NextVal) : Number(NextVal) / 100;
          const Updated = AssignProfileControlReading(Safe, Ctrl, NormalizedInput);
          UpdateParameters?.(Updated);
        }}
      />
    );
  };

  const FinishControls = ControlsByGroup("finish");
  const FlakeControls = ControlsByGroup("flakes");
  const ConstructionControls = ControlsByGroup("construction");
  const IridescenceControls = ControlsByGroup("iridescence");
  const ScratchControls = ControlsByGroup("scratches");
  const GrainControls = ControlsByGroup("grains");
  const BandControls = ControlsByGroup("sedimentBands");
  const DetailControls = ControlsByGroup("detail");
  const ExposedVars = Variables.filter((V) => V.Exposed);
  const ActiveWeave = BasicWeaveDefinitions.find((W) => W.id === Safe.weavePattern) || BasicWeaveDefinitions[1];
  const SandBeds = Array.isArray(Safe.sandBeds) && Safe.sandBeds.length ? Safe.sandBeds : [DefaultSandBed(1)];

  return (
    <div className="mi-pane mp-pane">
      {/* 1. Profile Summary & Tuned Colour / Finish */}
      <PropertyGroup
        Title={Profile.woven ? "Yarn colour & textile feel" : `${Profile.title} · colour & finish`}
        Symbol={SlidersHorizontal}
        RightNote="TUNED PROFILE"
        Hint={Profile.caption || "Material-specific physical ranges keep specular, roughness, and coating balanced."}
      >
        {Profile.colors?.length > 0 && (
          <Fields
            Compact
            List={Profile.colors.map((ColSpec) =>
              Tint(ColSpec.key, ColSpec.label, Safe[ColSpec.key] || Safe.color || "#3b82f6"),
            )}
            Read={(K, St) => Safe[K] || St}
            Write={(K, Hex) => UpdateParameters?.(AssignProfileColourReading(Safe, K, Hex))}
          />
        )}
        {RenderProfileControlList(FinishControls)}
      </PropertyGroup>

      {/* 2. Cellular Metallic Flakes + Multi-Colour Swatches / Ramp */}
      {(Safe.surfaceCode === 0 || (Safe.flakes ?? 0) > 0.01 || FlakeControls.length > 0) && (
        <PropertyGroup
          Title="Cellular metallic flakes & colour array"
          Symbol={Sparkles}
          RightNote={`${Math.round((Safe.flakes ?? 0) * 100)}%`}
          DefaultOpen={(Safe.flakes ?? 0) > 0.02}
        >
          {RenderProfileControlList(FlakeControls)}
          <Fields
            Compact
            List={[
              Pick("colorMode", "Flake colour distribution", ["swatches", "ramp", "single"], Safe.colorMode || "swatches"),
            ]}
            Read={ReadDirect}
            Write={WriteDirect}
          />
          <MultiStopStrip
            Label={`Flake colours (${(Safe.colors || []).length})`}
            Stops={Safe.colors?.length ? Safe.colors : [Safe.color || "#3b82f6"]}
            AssignStops={(HexList) =>
              UpdateParameters?.({
                ...Safe,
                colors: HexList,
                colorStops: HexList.map((_, Idx) => Number((Idx / Math.max(1, HexList.length - 1)).toFixed(4))),
              })
            }
          />
        </PropertyGroup>
      )}

      {/* 3. Woven Construction (9 Loom Weaves) */}
      {(Profile.woven || Safe.woven) && (
        <PropertyGroup Title="Weave construction" RightNote={(Safe.weavePattern || "twill").toUpperCase()}>
          <Fields
            Compact
            List={[
              Drop(
                "weavePattern",
                "Loom interlace",
                BasicWeaveDefinitions.map((W) => ({ Key: W.id, Label: W.name })),
                Safe.weavePattern || "twill",
              ),
            ]}
            Read={ReadDirect}
            Write={WriteDirect}
          />
          <p className="mi-empty-note" style={{ margin: "2px 0 6px" }}>{ActiveWeave.description}</p>
          {RenderProfileControlList(ConstructionControls)}
        </PropertyGroup>
      )}

      {/* 4. Sheet Corrugation */}
      {Safe.surfaceCode === 21 && (Safe.sheetFinish ?? 0) > 0 && (
        <PropertyGroup Title="Sheet corrugation" RightNote="RIBBED">
          <Fields
            Compact
            List={[
              Drop(
                "ribProfile",
                "Rib geometry",
                [
                  { Key: "0", Label: "Rounded corrugation" },
                  { Key: "1", Label: "Box / IBR ribs" },
                  { Key: "2", Label: "Roller-door ribs" },
                ],
                String(Safe.ribProfile ?? 0),
              ),
            ]}
            Read={(_, St) => String(Safe.ribProfile ?? St)}
            Write={(_, Val) => WriteDirect("ribProfile", Number(Val))}
          />
          {RenderProfileControlList(ConstructionControls)}
        </PropertyGroup>
      )}

      {/* 5. Thin-Film Iridescence */}
      {(Profile.iridescent || Safe.iridescent || (Safe.iridescence ?? 0) > 0.02) && (
        <PropertyGroup Title="Thin-film iridescence" Symbol={Sparkles} RightNote={`${Math.round(Safe.filmThickness ?? 380)} NM`}>
          <div className="mp-film-spectrum" aria-hidden="true" />
          {IridescenceControls.length > 0 ? (
            RenderProfileControlList(IridescenceControls)
          ) : (
            <Fields
              Compact
              List={[
                Slide("iridescence", "Thin-film weight", 0, 1, Safe.iridescence ?? 0.65, "", 0.01),
                Slide("filmThickness", "Film thickness", 160, 850, Safe.filmThickness ?? 380, "nm", 5),
                Slide("filmVariation", "Thickness variation", 0, 120, Safe.filmVariation ?? 45, "nm", 1),
                Slide("iridescenceIOR", "Film IOR", 1.15, 2.2, Safe.iridescenceIOR ?? 1.35, "", 0.01),
              ]}
              Read={ReadDirect}
              Write={WriteDirect}
            />
          )}
        </PropertyGroup>
      )}

      {/* 6. Surface / Metal Scratches */}
      {Profile.supportsScratches && (
        <PropertyGroup
          Title={Profile.supportsMetalScratches ? "Metal micro-scratches" : "Surface scratches"}
          RightNote={Safe.metalScratches ? "ON" : "OFF"}
          DefaultOpen={Boolean(Safe.metalScratches)}
        >
          <Fields
            Compact
            List={[
              Flip("metalScratches", "Enable directional scratches", Boolean(Safe.metalScratches)),
            ]}
            Read={ReadDirect}
            Write={WriteDirect}
          />
          {Safe.metalScratches && RenderProfileControlList(ScratchControls)}
        </PropertyGroup>
      )}

      {/* 7. Mineral Sand Grains & 4-Bed Sand Editor */}
      {Safe.surfaceCode === 37 && GrainControls.length > 0 && (
        <PropertyGroup Title="Mineral sand grains" RightNote="GRANULAR">
          {RenderProfileControlList(GrainControls)}
        </PropertyGroup>
      )}

      {Safe.surfaceCode === 38 && (
        <PropertyGroup Title="Layered mineral sand beds" RightNote={`${SandBeds.length} / 4 BEDS`}>
          <Fields
            Compact
            List={[
              Pick("sandArrangement", "Bed arrangement", ["beds", "bands"], Safe.sandArrangement || "beds"),
            ]}
            Read={ReadDirect}
            Write={WriteDirect}
          />
          {SandBeds.map((Bed, Idx) => (
            <div key={Bed.id || Idx} className="mp-sand-bed">
              <div className="mp-sand-head">
                <strong>{Bed.name || `Mineral bed ${Idx + 1}`}</strong>
                {SandBeds.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove ${Bed.name || `bed ${Idx + 1}`}`}
                    onClick={() => WriteDirect("sandBeds", SandBeds.filter((_, At) => At !== Idx))}
                  >
                    <Trash2 size={11} />
                  </button>
                )}
              </div>
              <Fields
                Compact
                List={[
                  Tint("color", "Primary grain", Bed.color),
                  Tint("secondaryColor", "Pale grain", Bed.secondaryColor),
                  Slide("size", "Grain diameter", 0.15, 1.5, Bed.size ?? 0.6, "mm", 0.02),
                  Slide("roughness", "Grain roughness", 0.05, 1, Bed.roughness ?? 0.6, "", 0.02),
                  Slide("density", "Bed density", 0, 1, Bed.density ?? 1, "", 0.02),
                ]}
                Read={(K, St) => Bed[K] ?? St}
                Write={(K, Val) =>
                {
                  const NextBeds = SandBeds.map((B, At) => (At === Idx ? { ...B, [K]: Val } : B));
                  WriteDirect("sandBeds", NextBeds);
                }}
              />
            </div>
          ))}
          {SandBeds.length < 4 && (
            <button
              type="button"
              className="li-wide-btn"
              onClick={() => WriteDirect("sandBeds", [...SandBeds, DefaultSandBed(SandBeds.length + 1)])}
            >
              <Plus size={11} />
              <span>Add mineral sand bed ({SandBeds.length}/4)</span>
            </button>
          )}
          {Safe.sandArrangement === "bands" && RenderProfileControlList(BandControls)}
        </PropertyGroup>
      )}

      {/* 8. Thread / Surface Detail */}
      {DetailControls.length > 0 && (
        <PropertyGroup Title={Profile.woven ? "Thread & yarn detail" : "Micro-surface detail"} RightNote="DETAIL">
          {RenderProfileControlList(DetailControls)}
        </PropertyGroup>
      )}

      {/* 9. Exposed Shared Variables */}
      {ExposedVars.length > 0 && (
        <PropertyGroup Title="Exposed shared variables" RightNote={`${ExposedVars.length} ◇`}>
          <Fields
            Compact
            List={ExposedVars.map((V) =>
              V.Type === "colour"
                ? Tint(V.Id, V.ExposedLabel || V.Name, V.Reading || "#3b82f6")
                : Slide(V.Id, V.ExposedLabel || V.Name, V.ExposedMin ?? V.Min ?? 0, V.ExposedMax ?? V.Max ?? 100, V.Reading ?? 50, V.Unit || ""),
            )}
            Read={(VarId, St) => Variables.find((V) => V.Id === VarId)?.Reading ?? St}
            Write={(VarId, NextVal) =>
              UpdateVariables?.(Variables.map((V) => (V.Id === VarId ? { ...V, Reading: NextVal } : V)))
            }
          />
        </PropertyGroup>
      )}

      {/* 10. Full Raw Physical OpenPBR & Procedural Parameter Groups */}
      <PropertyGroup Title="Full OpenPBR physical parameters" RightNote="RAW PBR" DefaultOpen={false}>
        <Fields
          Compact
          List={[
            Tint("color", "Primary albedo", Safe.color),
            Tint("secondaryColor", "Secondary tint", Safe.secondaryColor),
            Tint("tertiaryColor", "Tertiary accent", Safe.tertiaryColor),
            Slide("roughness", "Roughness", 0, 1, Safe.roughness ?? 0.3, "", 0.01),
            Slide("metalness", "Metalness", 0, 1, Safe.metalness ?? 0, "", 0.01),
            Slide("specular", "Dielectric specular", 0, 1, Safe.specular ?? 1, "", 0.01),
            Tint("specularColor", "Specular tint", Safe.specularColor || "#ffffff"),
            Slide("ior", "Refractive IOR", 1.0, 2.6, Safe.ior ?? 1.5, "", 0.01),
            Slide("opacity", "Cutout opacity", 0, 1, Safe.opacity ?? 1, "", 0.01),
            Slide("aoIntensity", "Micro-occlusion", 0, 1, Safe.aoIntensity ?? 1, "", 0.01),
            Slide("depth", "Pigment / scatter depth", 0, 2, Safe.depth ?? 0.5, "", 0.02),
            Slide("reliefHeight", "Normal relief gain", 0, 2, Safe.reliefHeight ?? 0.5, "", 0.02),
          ]}
          Read={ReadDirect}
          Write={WriteDirect}
        />
      </PropertyGroup>

      <PropertyGroup Title="Clearcoat, anisotropy & sheen" RightNote="OPTICS" DefaultOpen={false}>
        <Fields
          Compact
          List={[
            Slide("coat", "Clearcoat weight", 0, 1, Safe.coat ?? 0, "", 0.01),
            Slide("coatRoughness", "Clearcoat roughness", 0, 1, Safe.coatRoughness ?? 0.1, "", 0.01),
            Slide("coatIor", "Clearcoat IOR", 1.1, 2.4, Safe.coatIor ?? 1.5, "", 0.01),
            Slide("orangePeel", "Orange peel relief", 0, 1, Safe.orangePeel ?? 0, "", 0.01),
            Slide("orangePeelScale", "Orange peel frequency", 2, 120, Safe.orangePeelScale ?? 24, "×", 1),
            Slide("anisotropy", "Anisotropy", 0, 1, Safe.anisotropy ?? 0, "", 0.01),
            Slide("anisotropyRotation", "Anisotropy angle", -180, 180, Safe.anisotropyRotation ?? 0, "°", 1),
            Slide("sheen", "Sheen grazing weight", 0, 1, Safe.sheen ?? 0, "", 0.01),
            Tint("sheenColor", "Sheen colour", Safe.sheenColor || Safe.color),
            Slide("sheenRoughness", "Sheen roughness", 0, 1, Safe.sheenRoughness ?? 0.55, "", 0.01),
            Slide("fuzz", "Microfibre fuzz", 0, 1, Safe.fuzz ?? 0, "", 0.01),
          ]}
          Read={ReadDirect}
          Write={WriteDirect}
        />
      </PropertyGroup>

      <PropertyGroup Title="Volume, wear & self-radiance" RightNote="VOLUME / VFX" DefaultOpen={false}>
        <Fields
          Compact
          List={[
            Slide("translucency", "Transmission", 0, 1, Safe.translucency ?? 0, "", 0.01),
            Slide("scattering", "Subsurface scatter", 0, 1, Safe.scattering ?? 0, "", 0.01),
            Tint("attenuationColor", "Attenuation tint", Safe.attenuationColor || Safe.color),
            Slide("moisture", "Surface moisture", 0, 1, Safe.moisture ?? 0, "", 0.01),
            Slide("oxidation", "Oxidation patina", 0, 1, Safe.oxidation ?? 0, "", 0.01),
            Slide("grain", "Micro-grain", 0, 1, Safe.grain ?? 0, "", 0.01),
            Slide("wear", "Edge abrasion wear", 0, 1, Safe.wear ?? 0, "", 0.01),
            Tint("radianceColour", "Emissive colour", Safe.radianceColour || "#ffffff"),
            Slide("radianceStrength", "Emissive radiance", 0, 25, Safe.radianceStrength ?? 0, "nits", 0.1),
            Slide("animSpeed", "VFX animation rate", 0, 5, Safe.animSpeed ?? 0, "×", 0.05),
          ]}
          Read={ReadDirect}
          Write={WriteDirect}
        />
      </PropertyGroup>

      {RebuildStackFromParameters && (
        <button
          type="button"
          className="mi-primary-btn"
          onClick={() => RebuildStackFromParameters(Safe)}
        >
          <LayersIcon size={12} />
          <span>Sync OpenPBR Layer Stack from Parameters</span>
        </button>
      )}
    </div>
  );
}
