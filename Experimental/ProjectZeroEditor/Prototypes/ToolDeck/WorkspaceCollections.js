//============================================================================================================================================
//                                                         WORKSPACECOLLECTIONS.JS
//============================================================================================================================================
// 🧩 Scene-assigned Workspace Layers (collections). In the Scene workspace, pieces are placed into workspace-targeted layers
// (for example, putting vehicles into "UV · Vehicles" and props into "UV · Trackside Props"). Opening any workspace loads only the
// layers assigned to that workspace, and lets the author filter across multiple layers of that workspace type.

export const TargetableWorkspaces = [
  { Key: "UV", Label: "UV editor", Short: "UV", Tint: "#3b82f6" },
  { Key: "Paint", Label: "Texture paint", Short: "Paint", Tint: "#60a5fa" },
  { Key: "Pattern", Label: "Pattern", Short: "Pattern", Tint: "#a78bfa" },
  { Key: "Stamp", Label: "Stamp", Short: "Stamp", Tint: "#f59e0b" },
  { Key: "Material", Label: "Material", Short: "Material", Tint: "#38bdf8" },
  { Key: "Bake", Label: "Texture baking", Short: "Bake", Tint: "#fb923c" },
  { Key: "Physics", Label: "Physics", Short: "Physics", Tint: "#34d399" },
  { Key: "Foliage", Label: "Foliage", Short: "Foliage", Tint: "#4ade80" },
  { Key: "Landscape", Label: "Landscape", Short: "Terrain", Tint: "#a3e635" },
  { Key: "Spline", Label: "Spline", Short: "Spline", Tint: "#2dd4bf" },
  { Key: "Hair", Label: "Hair", Short: "Hair", Tint: "#f472b6" },
  { Key: "Audio", Label: "Audio", Short: "Audio", Tint: "#818cf8" },
  { Key: "Forces", Label: "Forces", Short: "Forces", Tint: "#c084fc" },
  { Key: "Fluid", Label: "Fluid", Short: "Fluid", Tint: "#22d3ee" },
  { Key: "LOD", Label: "LOD", Short: "LOD", Tint: "#94a3b8" },
  { Key: "Tyre", Label: "Tyre", Short: "Tyre", Tint: "#fbbf24" },
];

export function WorkspaceMeta(Key)
{
  return TargetableWorkspaces.find((Each) => Each.Key === Key) || { Key, Label: Key, Short: Key, Tint: "#3b82f6" };
}

export function PiecesInLevel(Level)
{
  return Level?.Pieces || [];
}

function PickNames(Pieces, Match, FallbackFirst = true)
{
  const Matched = Pieces.filter(Match).map((Piece) => Piece.Name);
  if (Matched.length) return Matched;
  return FallbackFirst && Pieces[0] ? [Pieces[0].Name] : [];
}

// Seeds realistic multi-layer workspace collections for any level so switching to UV, Paint, Pattern, Stamp, etc. immediately
// loads dedicated workspace layers with multi-layer filtering.
export function SeedCollectionsForLevel(Level)
{
  const Pieces = PiecesInLevel(Level);
  const Vehicles = PickNames(Pieces, (P) => P.Category === "Vehicle");
  const Props = PickNames(Pieces, (P) => P.Category === "Prop", false);
  const Terrain = PickNames(Pieces, (P) => P.Category === "Landscape", false);
  const WorldAll = PickNames(Pieces, (P) => ["Landscape", "Sky", "Light", "Foliage", "Fluid", "Force field", "Spline"].includes(P.Category));
  const Solid = PickNames(Pieces, (P) => ["Vehicle", "Prop", "Landscape"].includes(P.Category));
  const HeroPair = Vehicles.slice(0, 2);
  const SupportVehicles = Vehicles.length > 2 ? Vehicles.slice(2) : Vehicles.slice(0, 1);
  const Prefix = Level.Key;

  const Entry = (Slug, TargetWorkspace, Name, Members, Tint, Notes) => ({
    Key: `wlayer:${Prefix}:${Slug}`,
    Name,
    TargetWorkspace,
    Members: [...new Set(Members)],
    Tint: Tint || WorkspaceMeta(TargetWorkspace).Tint,
    Notes,
    Visible: true,
    Locked: false,
  });

  return [
    // UV layers — multiple layers so vehicle UVs stay cleanly separated from props and terrain tiles.
    Entry("uv-vehicles", "UV", "UV · Vehicles", Vehicles, "#3b82f6", "Bodywork, glass and trim UV sheets for the drivable fleet."),
    Entry("uv-props", "UV", "UV · Trackside Props", Props.length ? Props : Solid.slice(-1), "#f59e0b", "Props, gantries, barriers and signage UV islands."),
    Entry("uv-terrain", "UV", "UV · Terrain Tiles", Terrain.length ? Terrain : WorldAll.slice(0, 1), "#10b981", "Macro ground tiles and road surface UVs."),

    // Texture paint layers
    Entry("paint-hero", "Paint", "Paint · Hero Fleet", HeroPair, "#3b82f6", "Primary hero vehicles staged for multi-channel surface painting."),
    Entry("paint-support", "Paint", "Paint · Support Vehicles", SupportVehicles, "#60a5fa", "Service and support vehicles painted on a separate texture budget."),
    Entry("paint-props", "Paint", "Paint · Track Props", Props.length ? Props : Solid.slice(-1), "#f59e0b", "Weathering and painted signage on static trackside props."),

    // Pattern layers
    Entry("pattern-cabin", "Pattern", "Pattern · Cabin Textiles", Vehicles, "#a78bfa", "Seat weaves, carbon twill trim and perforated steering leather."),
    Entry("pattern-banners", "Pattern", "Pattern · Banners · Kerbs", Props.length ? Props : Terrain, "#ec4899", "Repeating graphic banners, chequered kerbs and fabric awnings."),

    // Stamp layers
    Entry("stamp-livery", "Stamp", "Stamp · Race Liveries", HeroPair, "#f59e0b", "Door roundels, sponsor badges and embossed body numbering."),
    Entry("stamp-stencils", "Stamp", "Stamp · Safety Stencils", [...SupportVehicles, ...Props], "#eab308", "Tow arrows, tyre-pressure stencils and crate markings."),

    // Material layers
    Entry("mat-fleet", "Material", "Material · Fleet Surfaces", Vehicles, "#38bdf8", "Car paint clearcoat, glass, alloy and rubber assignments."),
    Entry("mat-world", "Material", "Material · World Surfaces", [...Terrain, ...Props], "#14b8a6", "Asphalt, gravel, concrete and structural steel materials."),

    // Texture baking layers
    Entry("bake-vehicles", "Bake", "Bake · Hero Vehicles", Vehicles, "#fb923c", "High-to-low normal, curvature and ambient occlusion bakes for vehicles."),
    Entry("bake-props", "Bake", "Bake · Static Props", Props.length ? Props : Terrain, "#f97316", "Cage and ray-distance bakes for trackside architecture."),

    // Simulation, world & optimisation workspace layers
    Entry("phys-dynamic", "Physics", "Physics · Dynamic Chassis", Vehicles, "#34d399", "Rigid chassis, suspension constraints and wheel colliders."),
    Entry("phys-static", "Physics", "Physics · Static Barriers", [...Terrain, ...Props], "#10b981", "Static trimesh ground and barrier colliders."),
    Entry("foliage-verge", "Foliage", "Foliage · Trackside Verge", Terrain.length ? Terrain : WorldAll, "#4ade80", "Receive surfaces for scattered trees, shrubs and grass."),
    Entry("land-sector", "Landscape", "Landscape · Primary Sector", Terrain.length ? Terrain : WorldAll, "#a3e635", "Sculptable heightmap and road-corridor receivers."),
    Entry("spline-routes", "Spline", "Spline · Racing · Service", [...Terrain, ...Props], "#2dd4bf", "Track centreline, pit lane and barrier guide splines."),
    Entry("hair-upholstery", "Hair", "Hair · Trim · Bristles", Vehicles.slice(0, 2), "#f472b6", "Alcantara micro-fibre and brush grooms."),
    Entry("audio-emitters", "Audio", "Audio · Vehicle · Crowd", [...Vehicles.slice(0, 2), ...Props.slice(0, 1)], "#818cf8", "Spatial engine emitters and gantry PA speakers."),
    Entry("forces-wind", "Forces", "Forces · Crosswind · Wake", WorldAll, "#c084fc", "Aerodynamic wind zones and slipstream volumes."),
    Entry("fluid-spray", "Fluid", "Fluid · Wake · Exhaust", Vehicles.slice(0, 2), "#22d3ee", "Tyre spray, exhaust plumes and splash containers."),
    Entry("lod-fleet", "LOD", "LOD · Fleet · Props", [...Vehicles, ...Props], "#94a3b8", "Clustered meshlets, simplification chain and distant impostors."),
    Entry("tyre-fleet", "Tyre", "Tyre · Fleet Axles", Vehicles, "#fbbf24", "Procedural carcass, tread grooves and sidewall lettering."),
  ];
}

export function CollectionsForWorkspace(Collections, WorkspaceKey)
{
  return (Collections || []).filter((Each) => Each.TargetWorkspace === WorkspaceKey);
}

// Resolves which collections are currently active/shown in a workspace given its filter map:
// FilterState = { Mode: "single" | "multi", ActiveKey: string, EnabledKeys: string[] }
export function ActiveCollectionsForWorkspace(Collections, WorkspaceKey, FilterConfig)
{
  const Matching = CollectionsForWorkspace(Collections, WorkspaceKey);
  if (!Matching.length) return { All: [], Shown: [], Primary: null, Mode: "single" };
  const Mode = FilterConfig?.Mode || "single";
  const Primary = Matching.find((Each) => Each.Key === FilterConfig?.ActiveKey) || Matching[0];
  if (Mode === "multi")
  {
    const Enabled = Array.isArray(FilterConfig?.EnabledKeys)
      ? Matching.filter((Each) => FilterConfig.EnabledKeys.includes(Each.Key))
      : Matching;
    return { All: Matching, Shown: Enabled, Primary: Enabled[0] || Primary, Mode: "multi" };
  }
  return { All: Matching, Shown: Primary ? [Primary] : [], Primary, Mode: "single" };
}

export function LoadedPiecesForCollections(Level, ShownCollections, HiddenMap = {})
{
  const Pieces = PiecesInLevel(Level);
  const Allowed = new Set();
  for (const Col of ShownCollections)
  {
    if (Col.Visible === false || HiddenMap[Col.Key]) continue;
    for (const Name of Col.Members || []) Allowed.add(Name);
  }
  return Pieces.filter((Piece) => Allowed.has(Piece.Name));
}
