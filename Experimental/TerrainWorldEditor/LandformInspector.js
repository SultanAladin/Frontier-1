/*==========================================================================================================================================
                                                        LANDFORMINSPECTOR.JS
==========================================================================================================================================*/
// Phase L1 · Universal Parametric SDF Macro-Landform inspector for the SDF Terrain Studio.
//  - Landform Library card: 31 archetypes grouped by family (1-click add) + 6 starter landscape recipes composed from primitives.
//  - Per-layer inspector: archetype / placement / CSG combine / anchor, footprint transform, schema-driven shape parameters,
//    placement sub-groups (chain knots, range A→B array, scatter field), elevation + slope mask, seed.
//  - Every control is state-backed and contextually gated (GetLandformControlVisibility / IsLandformParamVisible) so no slider
//    is ever shown while it has no effect on the evaluated heights (zero dead controls, enforced by validation suite 37).

import {
    LANDFORM_FAMILIES,
    LANDFORM_ARCHETYPES,
    LANDFORM_PLACEMENT_MODES,
    LANDFORM_COMBINE_MODES,
    LANDFORM_ANCHOR_MODES,
    LANDFORM_RECIPES,
    GetLandformArchetype,
    GetLandformFamily,
    GetLandformControlVisibility,
    IsLandformParamVisible,
    SetLandformArchetype
} from './Engine/TerrainLandforms.js';
import {
    ConstructGlyph,
    MakeEl,
    MakePropertyGroup,
    MakeSliderPillRow,
    MakeSelectRow
} from './StudioControls.js';

const ON_OFF = [['Off', 0], ['On', 1]];

/** Signature of which schema parameters are currently visible (used to rebuild the inspector only when gating changes). */
function VisibleParamSignature(Layer)
{
    const Arch = GetLandformArchetype(Layer.archetype);
    const Vis = GetLandformControlVisibility(Layer);
    return Arch.params.map(Spec => (IsLandformParamVisible(Layer, Spec) ? '1' : '0')).join('') + JSON.stringify(Vis);
}

/** Archetype <select> with one <optgroup> per landform family. */
function MakeArchetypeSelectRow(Current, OnChange)
{
    const Row = MakeEl('div', 'property-row');
    Row.appendChild(MakeEl('label', 'property-label', 'Landform Archetype'));
    const Sel = MakeEl('select', 'studio-select');
    for (const Fam of LANDFORM_FAMILIES)
    {
        const Grp = document.createElement('optgroup');
        Grp.label = Fam.label;
        for (const Arch of LANDFORM_ARCHETYPES)
        {
            if (Arch.family !== Fam.id) continue;
            const Opt = MakeEl('option', '', `${Arch.label}${Arch.volumetric ? ' · 3D' : ''}`);
            Opt.value = Arch.id;
            if (Arch.id === Current) Opt.selected = true;
            Grp.appendChild(Opt);
        }
        Sel.appendChild(Grp);
    }
    Sel.addEventListener('change', () => OnChange(Sel.value));
    Row.appendChild(Sel);
    return Row;
}

/*==========================================================================================================================================
                                        LANDFORM LIBRARY (ARCHETYPE CHIPS BY FAMILY + STARTER RECIPES)
==========================================================================================================================================*/
export function BuildLandformLibraryGroup(Ed, Region, StartOpen = false)
{
    const LfCount = Region.stack.filter(L => L.type === 'landform').length;
    const Lib = MakePropertyGroup('SDF Landform Library', 'Mountain', `${LANDFORM_ARCHETYPES.length} FORMS`, StartOpen,
        'One-click parametric macro-landforms (peaks, mesas, valleys, ridges, dunes, coastal). Each becomes a fully editable layer with a 3D gizmo.');

    for (const Fam of LANDFORM_FAMILIES)
    {
        const Head = MakeEl('div', 'landform-family-head', [ConstructGlyph(Fam.glyph, 'glyph'), MakeEl('span', '', Fam.label)]);
        Head.style.setProperty('--lf-accent', Fam.accent);
        Lib.Body.appendChild(Head);
        const Grid = MakeEl('div', 'landform-chip-grid');
        for (const Arch of LANDFORM_ARCHETYPES)
        {
            if (Arch.family !== Fam.id) continue;
            const Chip = MakeEl('button', 'landform-chip' + (Arch.volumetric ? ' is-3d' : ''), [
                MakeEl('span', 'landform-chip-name', Arch.label),
                MakeEl('span', 'landform-chip-badge', Arch.badge)
            ]);
            Chip.type = 'button';
            Chip.style.setProperty('--lf-accent', Fam.accent);
            Chip.title = Arch.desc;
            Chip.addEventListener('click', () => Ed.addLandformLayer(Arch.id));
            Grid.appendChild(Chip);
        }
        Lib.Body.appendChild(Grid);
    }

    // Starter landscape recipes: multi-layer compositions of the primitives above, sized to the active region bounds
    let RecipeId = Ed._landformRecipeId || LANDFORM_RECIPES[0].id;
    Lib.Body.appendChild(MakeSelectRow('Starter Landscape Recipe', LANDFORM_RECIPES.map(R => [R.label, R.id]), RecipeId, Val =>
    {
        RecipeId = Val;
        Ed._landformRecipeId = Val;
        Hint.textContent = LANDFORM_RECIPES.find(R => R.id === Val)?.desc || '';
    }));
    const Hint = MakeEl('div', 'landform-hint', LANDFORM_RECIPES.find(R => R.id === RecipeId)?.desc || '');
    Lib.Body.appendChild(Hint);
    const Row = MakeEl('div', 'studio-btn-row');
    const Apply = MakeEl('button', 'button export-button', [ConstructGlyph('Sparkles', 'glyph'), MakeEl('span', '', 'Add Recipe Layers')]);
    Apply.type = 'button';
    Apply.addEventListener('click', () => Ed.applyLandformRecipe(RecipeId, false));
    const Replace = MakeEl('button', 'button', [ConstructGlyph('Reset', 'glyph'), MakeEl('span', '', `Replace ${LfCount} Landform${LfCount === 1 ? '' : 's'}`)]);
    Replace.type = 'button';
    Replace.disabled = LfCount === 0;
    Replace.title = 'Remove existing landform layers in this terrain, then add the recipe';
    Replace.addEventListener('click', () => Ed.applyLandformRecipe(RecipeId, true));
    Row.append(Apply, Replace);
    Lib.Body.appendChild(Row);
    return Lib;
}

/*==========================================================================================================================================
                                               PER-LAYER LANDFORM INSPECTOR (STATE-BACKED, GATED)
==========================================================================================================================================*/
/**
 * Populates the generator card body (`GenBody`) and returns extra property groups to append after it.
 * `Live` = schedule debounced re-evaluation, `Commit` = evaluate now + refresh chrome.
 */
export function BuildLandformLayerInspector(Ed, Region, Layer, GenBody, Live, Commit)
{
    const Arch = GetLandformArchetype(Layer.archetype);
    const Fam = GetLandformFamily(Arch.family);
    const Vis = GetLandformControlVisibility(Layer);
    const B = Region.bounds;
    const Pad = Math.max(B.width, B.depth) * 0.25;
    const Groups = [];
    const Rows = {};

    const Structural = Fn => Val =>
    {
        Ed.pushUndoSnapshot();
        Fn(Val);
        Live();
        Commit();
        Ed.rebuildInspector();
    };
    // Slider commit: evaluate now and rebuild only if the change flipped the visibility of any gated control
    const GatedCommit = () =>
    {
        const Before = Ed._landformVisSig;
        Commit();
        const After = VisibleParamSignature(Layer);
        if (Before !== After) Ed.rebuildInspector();
    };
    Ed._landformVisSig = VisibleParamSignature(Layer);

    const Slider = (Parent, Key, Label, Min, Max, Step, Get, Set, Dec, Unit) =>
    {
        const Row = MakeSliderPillRow(Label, Min, Max, Step, Get(), Dec, Unit, V => { Set(V); Live(); }, GatedCommit);
        Row.dataset.landformControl = Key;
        Rows[Key] = Row;
        Parent.appendChild(Row);
        return Row;
    };

    // ---------------------------------------------------- 1. Archetype · placement · CSG ----------------------------------------------------
    const Desc = MakeEl('div', 'landform-hint', [MakeEl('span', 'landform-family-tag', Fam.label), MakeEl('span', '', ` — ${Arch.desc}`)]);
    Desc.style.setProperty('--lf-accent', Fam.accent);
    GenBody.appendChild(Desc);
    GenBody.appendChild(MakeArchetypeSelectRow(Layer.archetype, Structural(Val => SetLandformArchetype(Layer, Val, true))));
    GenBody.appendChild(MakeSelectRow('Placement Generator', LANDFORM_PLACEMENT_MODES, Layer.placement, Structural(Val => { Layer.placement = Val; })));
    GenBody.appendChild(MakeSelectRow('CSG Combine Mode', LANDFORM_COMBINE_MODES, Layer.combine || 'add', Structural(Val => { Layer.combine = Val; })));
    if (Vis.anchor)
    {
        GenBody.appendChild(MakeSelectRow('Reference Anchor (Lerp/Max/Min/Smooth)', LANDFORM_ANCHOR_MODES, Layer.anchorMode || 'base', Structural(Val => { Layer.anchorMode = Val; })));
    }
    if (Vis.anchorY)
    {
        Slider(GenBody, 'anchorY', 'Absolute Anchor Elevation Y', -120, 900, 1, () => Layer.anchorY, V => { Layer.anchorY = V; }, 0, 'm');
    }
    if (Vis.blendK)
    {
        Slider(GenBody, 'blendK', 'Smooth Blend Radius k', 0, 160, 0.5, () => Layer.blendK, V => { Layer.blendK = V; }, 1, 'm');
    }
    if (Vis.volumetric)
    {
        GenBody.appendChild(MakeSelectRow('True-3D Volumetric Carve (Overhangs)', ON_OFF, Layer.volumetric ? 1 : 0, Structural(Val => { Layer.volumetric = Number(Val) === 1; })));
    }
    const ToolRow = MakeEl('div', 'studio-btn-row');
    const SeedBtn = MakeEl('button', 'button', `Randomize Seed (#${Layer.seed})`);
    SeedBtn.type = 'button';
    SeedBtn.addEventListener('click', () => Structural(() => { Layer.seed = Math.floor(1000 + Math.random() * 89000); })());
    const FocusBtn = MakeEl('button', 'button', [ConstructGlyph('Focus', 'glyph'), MakeEl('span', '', 'Show Gizmo')]);
    FocusBtn.type = 'button';
    FocusBtn.title = 'Show this landform\u2019s centre / knot / range handles in the 3D viewport (drag XZ to move, Green Y \u2195 for height)';
    FocusBtn.addEventListener('click', () => Ed.focusLandformGizmo(Region, Layer));
    ToolRow.append(SeedBtn, FocusBtn);
    GenBody.appendChild(ToolRow);

    // ---------------------------------------------------- 2. Footprint transform ----------------------------------------------------
    const Tf = MakePropertyGroup('Footprint & Transform', 'Move', Vis.linear ? 'LINEAR' : 'RADIAL', true,
        'Size, height and orientation of each instance. Drag the handle in 3D: XZ = move, Green Y \u2195 = peak height.');
    if (Vis.center)
    {
        Slider(Tf.Body, 'centerX', 'Centre World X', Math.round(B.x - Pad), Math.round(B.x + B.width + Pad), 1, () => Layer.centerX, V => { Layer.centerX = V; }, 0, 'm');
        Slider(Tf.Body, 'centerZ', 'Centre World Z', Math.round(B.z - Pad), Math.round(B.z + B.depth + Pad), 1, () => Layer.centerZ, V => { Layer.centerZ = V; }, 0, 'm');
    }
    if (Vis.yaw)
    {
        Slider(Tf.Body, 'yawDeg', Vis.linear ? 'Strike / Trend Azimuth' : 'Yaw Orientation', -180, 180, 1, () => Layer.yawDeg, V => { Layer.yawDeg = V; }, 0, '\u00b0');
    }
    Slider(Tf.Body, 'radiusM', Vis.linear ? 'Cross-Section Half-Width' : 'Footprint Radius', 4, 2400, 1, () => Layer.radiusM, V => { Layer.radiusM = V; }, 0, 'm');
    Slider(Tf.Body, 'heightM', Vis.linear ? 'Relief / Depth H' : 'Peak Height H', 0.5, 1200, 0.5, () => Layer.heightM, V => { Layer.heightM = V; }, 1, 'm');
    if (Vis.aspect)
    {
        Slider(Tf.Body, 'aspect', 'Footprint Aspect (Z / X)', 0.15, 4.0, 0.01, () => Layer.aspect, V => { Layer.aspect = V; }, 2, '\u00d7');
    }
    if (Vis.length)
    {
        Slider(Tf.Body, 'lengthM', 'Segment Length', 40, 6000, 5, () => Layer.lengthM, V => { Layer.lengthM = V; }, 0, 'm');
    }
    if (Vis.endTaper)
    {
        Slider(Tf.Body, 'endTaper', 'End Taper', 0.0, 1.0, 0.01, () => Layer.endTaper, V => { Layer.endTaper = V; }, 2, 'w');
    }
    Slider(Tf.Body, 'hostLiftM', 'Host Plateau Lift (Carve Headroom)', 0, 400, 1, () => Layer.hostLiftM, V => { Layer.hostLiftM = V; }, 0, 'm');
    Slider(Tf.Body, 'edgeWarp', 'Organic Edge Warp', 0.0, 1.0, 0.01, () => Layer.edgeWarp, V => { Layer.edgeWarp = V; }, 2, 'w');
    Slider(Tf.Body, 'detailAmp', 'fBm Surface Detail', 0.0, 0.5, 0.005, () => Layer.detailAmp, V => { Layer.detailAmp = V; }, 3, '\u00d7H');
    if (Vis.detailScale)
    {
        Slider(Tf.Body, 'detailScaleM', 'Detail Wavelength', 12, 1200, 1, () => Layer.detailScaleM, V => { Layer.detailScaleM = V; }, 0, 'm');
    }
    Groups.push(Tf);

    // ---------------------------------------------------- 3. Schema-driven archetype shape parameters ----------------------------------------------------
    const VisibleSpecs = Arch.params.filter(Spec => IsLandformParamVisible(Layer, Spec));
    const Shape = MakePropertyGroup(`${Arch.label} · Shape`, Fam.glyph, `${VisibleSpecs.length}/${Arch.params.length} PARAMS`, true,
        'Archetype-specific geomorphology. Dependent controls appear only when their parent control is active.');
    for (const Spec of VisibleSpecs)
    {
        const Get = () => Number(Layer.params?.[Spec.key] ?? Spec.def);
        if (Spec.type === 'select')
        {
            const Row = MakeSelectRow(Spec.label, Spec.options, Get(), Structural(Val => { Layer.params[Spec.key] = Number(Val); }));
            Row.dataset.landformControl = `params.${Spec.key}`;
            Shape.Body.appendChild(Row);
        }
        else
        {
            Slider(Shape.Body, `params.${Spec.key}`, Spec.label, Spec.min, Spec.max, Spec.step, Get, V => { Layer.params[Spec.key] = V; }, Spec.dec ?? 2, Spec.unit || '');
        }
    }
    Groups.push(Shape);

    // ---------------------------------------------------- 4. Placement generator sub-group ----------------------------------------------------
    const Pl = Layer.placement || 'single';
    if (Pl === 'chain')
    {
        const Pts = Layer.pathPoints;
        const Ch = MakePropertyGroup(Vis.linear ? 'Swept Path Knots' : 'Chain Path Knots', 'Spline', `${Pts.length} KNOTS`, true,
            Vis.linear ? 'The cross-section is swept along a Catmull-Rom path; per-knot width/depth scales taper it.'
                       : 'Instances repeat along the Catmull-Rom path; per-knot width/depth scales size each one.');
        if (Vis.chainSpacing)
        {
            Slider(Ch.Body, 'chainSpacing', 'Instance Spacing (× Radius)', 0.4, 6.0, 0.05, () => Layer.chainSpacing, V => { Layer.chainSpacing = V; }, 2, '\u00d7R');
        }
        const KIdx = Math.min(Math.max(0, Ed.view3D?.selectedKnotIndex | 0), Pts.length - 1);
        const Knot = Pts[KIdx];
        if (Knot)
        {
            Ch.Body.appendChild(MakeSelectRow('Selected Knot', Pts.map((_, I) => [`Knot ${I + 1}`, I]), KIdx, Val =>
            {
                if (Ed.view3D) Ed.view3D.selectedKnotIndex = Number(Val);
                Ed.rebuildInspector();
            }));
            Slider(Ch.Body, 'knot.x', `Knot ${KIdx + 1} World X`, Math.round(B.x - Pad), Math.round(B.x + B.width + Pad), 1, () => Knot[0], V => { Knot[0] = V; }, 0, 'm');
            Slider(Ch.Body, 'knot.z', `Knot ${KIdx + 1} World Z`, Math.round(B.z - Pad), Math.round(B.z + B.depth + Pad), 1, () => Knot[1], V => { Knot[1] = V; }, 0, 'm');
            Slider(Ch.Body, 'knot.w', `Knot ${KIdx + 1} Width Scale`, 0.1, 3.0, 0.01, () => Knot[2], V => { Knot[2] = V; }, 2, '\u00d7');
            Slider(Ch.Body, 'knot.d', `Knot ${KIdx + 1} Height / Depth Scale`, 0.0, 3.0, 0.01, () => Knot[3], V => { Knot[3] = V; }, 2, '\u00d7');
        }
        const KRow = MakeEl('div', 'studio-btn-row');
        const AddK = MakeEl('button', 'button', '+ Extend Knot');
        AddK.type = 'button';
        AddK.addEventListener('click', () => Structural(() =>
        {
            const A = Pts[Pts.length - 2] || Pts[0], Z = Pts[Pts.length - 1];
            const Dx = Z[0] - A[0], Dz = Z[1] - A[1];
            const L = Math.hypot(Dx, Dz) || 1;
            const Step = Math.max(80, Layer.radiusM * 1.6);
            Pts.push([Math.round(Z[0] + (Dx / L) * Step), Math.round(Z[1] + (Dz / L) * Step), Z[2], Z[3]]);
            if (Ed.view3D) Ed.view3D.selectedKnotIndex = Pts.length - 1;
        })());
        const DelK = MakeEl('button', 'button', '\u2212 Delete Knot');
        DelK.type = 'button';
        DelK.disabled = Pts.length <= 2;
        DelK.addEventListener('click', () => Structural(() =>
        {
            if (Pts.length <= 2) return;
            Pts.splice(KIdx, 1);
            if (Ed.view3D) Ed.view3D.selectedKnotIndex = Math.max(0, KIdx - 1);
        })());
        KRow.append(AddK, DelK);
        Ch.Body.appendChild(KRow);
        Groups.push(Ch);
    }
    else if (Pl === 'range')
    {
        const Rg = Layer.range;
        const Rn = MakePropertyGroup('Ridge Range Array (A \u2192 B)', 'Activity', `${Rg.count} INSTANCES`, true,
            'Instances are distributed between endpoints A and B with seeded jitter and a crest envelope that tapers toward both ends.');
        Slider(Rn.Body, 'range.count', 'Instance Count', 1, 40, 1, () => Rg.count, V => { Rg.count = Math.round(V); }, 0, 'n');
        Slider(Rn.Body, 'range.ax', 'Endpoint A · X', Math.round(B.x - Pad), Math.round(B.x + B.width + Pad), 1, () => Rg.ax, V => { Rg.ax = V; }, 0, 'm');
        Slider(Rn.Body, 'range.az', 'Endpoint A · Z', Math.round(B.z - Pad), Math.round(B.z + B.depth + Pad), 1, () => Rg.az, V => { Rg.az = V; }, 0, 'm');
        Slider(Rn.Body, 'range.bx', 'Endpoint B · X', Math.round(B.x - Pad), Math.round(B.x + B.width + Pad), 1, () => Rg.bx, V => { Rg.bx = V; }, 0, 'm');
        Slider(Rn.Body, 'range.bz', 'Endpoint B · Z', Math.round(B.z - Pad), Math.round(B.z + B.depth + Pad), 1, () => Rg.bz, V => { Rg.bz = V; }, 0, 'm');
        if (Rg.count > 1)
        {
            Slider(Rn.Body, 'range.spacingJitter', 'Spacing Jitter', 0.0, 1.0, 0.01, () => Rg.spacingJitter, V => { Rg.spacingJitter = V; }, 2, 'w');
            Slider(Rn.Body, 'range.endTaper', 'Crest Envelope Taper', 0.0, 1.0, 0.01, () => Rg.endTaper, V => { Rg.endTaper = V; }, 2, 'w');
        }
        Slider(Rn.Body, 'range.lateralJitter', 'Lateral Offset Jitter', 0.0, 1.0, 0.01, () => Rg.lateralJitter, V => { Rg.lateralJitter = V; }, 2, 'w');
        Slider(Rn.Body, 'range.heightJitter', 'Height Jitter', 0.0, 1.0, 0.01, () => Rg.heightJitter, V => { Rg.heightJitter = V; }, 2, 'w');
        Slider(Rn.Body, 'range.radiusJitter', 'Radius Jitter', 0.0, 0.9, 0.01, () => Rg.radiusJitter, V => { Rg.radiusJitter = V; }, 2, 'w');
        Groups.push(Rn);
    }
    else if (Pl === 'scatter')
    {
        const Sc = Layer.scatter;
        const Sg = MakePropertyGroup('Scatter Field (Poisson Disc)', 'Sparkles', `${Sc.count} TARGET`, true,
            'Seeded blue-noise scatter inside a disc around the centre handle; minimum spacing prevents overlaps.');
        Slider(Sg.Body, 'scatter.count', 'Target Instance Count', 1, 80, 1, () => Sc.count, V => { Sc.count = Math.round(V); }, 0, 'n');
        Slider(Sg.Body, 'scatter.fieldRadiusM', 'Field Radius', 20, 4000, 5, () => Sc.fieldRadiusM, V => { Sc.fieldRadiusM = V; }, 0, 'm');
        Slider(Sg.Body, 'scatter.minSpacingM', 'Min Spacing', 0, 1500, 1, () => Sc.minSpacingM, V => { Sc.minSpacingM = V; }, 0, 'm');
        Slider(Sg.Body, 'scatter.heightJitter', 'Height Jitter', 0.0, 1.0, 0.01, () => Sc.heightJitter, V => { Sc.heightJitter = V; }, 2, 'w');
        Slider(Sg.Body, 'scatter.radiusJitter', 'Radius Jitter', 0.0, 0.9, 0.01, () => Sc.radiusJitter, V => { Sc.radiusJitter = V; }, 2, 'w');
        Slider(Sg.Body, 'scatter.yawJitter', 'Yaw Jitter', 0.0, 1.0, 0.01, () => Sc.yawJitter, V => { Sc.yawJitter = V; }, 2, 'w');
        Groups.push(Sg);
    }

    // ---------------------------------------------------- 5. Elevation + slope mask ----------------------------------------------------
    const Hm = Layer.heightMask;
    const Mk = MakePropertyGroup('Elevation & Slope Mask', 'Sliders', Hm.enabled ? 'ON' : 'OFF', false,
        'Restrict this landform to cells whose pre-layer surface lies inside an elevation band and slope window.');
    Mk.Body.appendChild(MakeSelectRow('Mask Enabled', ON_OFF, Hm.enabled ? 1 : 0, Structural(Val => { Hm.enabled = Number(Val) === 1; })));
    if (Hm.enabled)
    {
        Slider(Mk.Body, 'heightMask.minElev', 'Min Elevation', -60, 900, 1, () => Hm.minElev, V => { Hm.minElev = V; }, 0, 'm');
        Slider(Mk.Body, 'heightMask.maxElev', 'Max Elevation', -60, 1200, 1, () => Hm.maxElev, V => { Hm.maxElev = V; }, 0, 'm');
        Slider(Mk.Body, 'heightMask.minSlope', 'Min Slope', 0, 89, 0.5, () => Hm.minSlope, V => { Hm.minSlope = V; }, 1, '\u00b0');
        Slider(Mk.Body, 'heightMask.maxSlope', 'Max Slope', 1, 90, 0.5, () => Hm.maxSlope, V => { Hm.maxSlope = V; }, 1, '\u00b0');
    }
    Groups.push(Mk);

    // Live readback hook so 3D gizmo drags update the matching sliders without a full inspector rebuild
    Ed._landformGizmoSync = () =>
    {
        Rows.centerX?.SetValue(Layer.centerX);
        Rows.centerZ?.SetValue(Layer.centerZ);
        Rows.heightM?.SetValue(Layer.heightM);
        Rows['range.ax']?.SetValue(Layer.range.ax);
        Rows['range.az']?.SetValue(Layer.range.az);
        Rows['range.bx']?.SetValue(Layer.range.bx);
        Rows['range.bz']?.SetValue(Layer.range.bz);
        const K = Layer.pathPoints[Math.min(Math.max(0, Ed.view3D?.selectedKnotIndex | 0), Layer.pathPoints.length - 1)];
        if (K)
        {
            Rows['knot.x']?.SetValue(K[0]);
            Rows['knot.z']?.SetValue(K[1]);
            Rows['knot.d']?.SetValue(K[3]);
        }
    };
    return Groups;
}
