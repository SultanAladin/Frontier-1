//============================================================================================================================================
//                                                              TOOLSETTINGS.JS
//============================================================================================================================================
// 🧩 Categorised tool settings for the split-view right-click panel (left = settings outliner list, right = full settings inspector).
// Lookup order: "Workspace/group/tool" → "Workspace/group" → workspace/mode defaults. Each tool keeps its own numbers per workspace.

import {
  Brush, Circle, Sparkles, Activity, Droplet, FlipHorizontal2, Layers, Move, Magnet, Crosshair, Eye, Box, Sun, Video, Ruler, Navigation,
  LayoutGrid, Scissors, Gauge, Pin, Flame, Anchor, Shield, Cog, Speaker, Ear, Wind, Droplets, Sprout, Mountain, Waves, Spline as Curve,
  Type, Shapes, Stamp, Disc, Lock, Globe, Target,
} from "lucide-react";
import { Slide, Flip, Pick, Drop, Tint, Entry } from "./Fields.jsx";

const PaintPalette = ["#3b82f6", "#ef4444", "#f59e0b", "#10b981", "#f4f4f5", "#27272a", "#8a4a22", "#8b5cf6"];
const Cat = (Key, Label, Symbol, Summary, Fields, Extra = {}) => ({ Key, Label, Symbol, Summary, Fields, ...Extra });

// Full TextureStudio-grade multi-category brush/stroke schema (Stroke → thickness, radius, colour, angle, opacity, spacing...).
function BrushCategories({ Radius = 40, Thickness = 18, Strength = 80, Unit = "px", SurfaceChannels = false } = {})
{
  const List = [
    Cat(
      "stroke",
      "Stroke",
      Brush,
      (Read) => `${Read("thickness", Thickness)} ${Unit} · r${Read("radius", Radius)} · ${Read("angle", 0)}°`,
      [
        Slide("thickness", "Stroke thickness", 1, 160, Thickness, Unit),
        Slide("radius", "Stroke radius", 1, 300, Radius, Unit),
        Tint("colour", "Stroke colour", "#3b82f6", PaintPalette),
        Slide("angle", "Stroke angle", 0, 360, 0, "°"),
        Slide("strength", "Stroke opacity", 0, 100, Strength, "%"),
        Slide("flow", "Stroke flow", 1, 100, 85, "%"),
        Slide("spacing", "Stroke spacing", 1, 200, 12, "%"),
        Slide("stabilize", "Stabilization", 0, 100, 20, "%"),
      ],
      { Note: "Screen-space footprint · drag preview above to test", Preview: "stroke" },
    ),
    Cat(
      "tip",
      "Tip · falloff",
      Circle,
      (Read) => `${Read("tip", "Round")} · ${Read("hardness", 65)}%`,
      [
        Drop("tip", "Tip shape", ["Round", "Soft airbrush", "Chisel flat", "Chalk grain", "Splatter", "Square"], "Round"),
        Pick("falloff", "Falloff", ["Smooth", "Linear", "Sharp", "Constant"]),
        Slide("hardness", "Hardness", 0, 100, 65, "%"),
        Slide("roundness", "Roundness", 10, 100, 100, "%"),
        Flip("follow", "Follow stroke direction", false, Curve),
      ],
      { Note: "Controls dab profile and edge feathering", Preview: "stroke" },
    ),
    Cat(
      "taper",
      "Taper · grain",
      Sparkles,
      (Read) => `${Read("grain", "None")} · taper ${Read("taperEnd", 15)}%`,
      [
        Slide("taperStart", "Start taper", 0, 100, 10, "%"),
        Slide("taperEnd", "End taper", 0, 100, 15, "%"),
        Drop("grain", "Grain texture", ["None", "Fine noise", "Woven canvas", "Linear teeth", "Cellular"], "None"),
        Slide("grainDepth", "Grain depth", 0, 100, 35, "%"),
        Slide("grainScale", "Grain scale", 2, 64, 16, "px"),
      ],
      { Note: "Procedural tip grain and stroke-end taper" },
    ),
    Cat(
      "dynamics",
      "Stroke dynamics",
      Activity,
      (Read) => `Jitter ${Read("sizeJitter", 0)}% · scatter ${Read("scatter", 0)}%`,
      [
        Slide("sizeJitter", "Radius jitter", 0, 100, 0, "%"),
        Slide("opacityJitter", "Opacity jitter", 0, 100, 0, "%"),
        Slide("angleJitter", "Angle jitter", 0, 100, 0, "%"),
        Slide("scatter", "Scatter", 0, 100, 0, "%"),
        Slide("dabs", "Dabs per step", 1, 8, 1),
      ],
      { Note: "Seeded per-dab variation along the path" },
    ),
    Cat(
      "colourDyn",
      "Colour dynamics",
      Droplet,
      (Read) => `Hue ${Read("hueJitter", 0)}% · val ${Read("valJitter", 0)}%`,
      [
        Slide("hueJitter", "Hue variation", 0, 100, 0, "%"),
        Slide("satJitter", "Saturation variation", 0, 100, 0, "%"),
        Slide("valJitter", "Brightness variation", 0, 100, 0, "%"),
        Slide("pressureBright", "Pressure brightness", 0, 100, 0, "%"),
      ],
      { Note: "Applies when writing colour channels" },
    ),
    Cat(
      "symmetry",
      "Pressure · symmetry",
      FlipHorizontal2,
      (Read) => `${Read("pressure", true) ? "Pen" : "Fixed"}${Read("mirror", false) ? " · Mirror X" : ""}`,
      [
        Flip("pressure", "Pen pressure size", true),
        Flip("pressureOpacity", "Pen pressure opacity", false),
        Flip("mirror", "Mirror across X", false, FlipHorizontal2),
        Flip("mirrorZ", "Mirror across Z", false, Globe),
        Slide("radial", "Radial count", 1, 16, 1),
      ],
      { Note: "Stylus response and symmetry planes" },
    ),
  ];
  if (SurfaceChannels)
  {
    List.push(
      Cat(
        "channels",
        "Channel targets",
        Layers,
        (Read) => `${["chColour", "chRough", "chMetal", "chHeight"].filter((K, At) => Read(K, At < 2)).length} active · ${Read("blend", "Normal")}`,
        [
          Drop("blend", "Stroke blend", ["Normal", "Multiply", "Screen", "Overlay", "Linear Dodge"], "Normal"),
          Flip("chColour", "Base colour", true, Droplet),
          Flip("chRough", "Roughness", true, Activity),
          Flip("chMetal", "Metallic", false),
          Flip("chHeight", "Height relief", false, Mountain),
          Slide("roughVal", "Roughness target", 0, 100, 45, "%"),
          Slide("heightVal", "Height offset", -100, 100, 20, "%"),
        ],
        { Note: "PBR channels written by this stroke" },
      ),
    );
  }
  return List;
}

function VectorCategories(DefaultText = false)
{
  const List = [
    Cat(
      "stroke",
      "Stroke",
      Brush,
      (Read) => `${Read("thickness", 6)} px · ${Read("colour", "#3b82f6").toUpperCase()} · ${Read("angle", 0)}°`,
      [
        Slide("thickness", "Stroke thickness", 0, 80, 6, "px", 0.5),
        Tint("colour", "Stroke colour", "#3b82f6", PaintPalette),
        Slide("radius", "Corner radius", 0, 120, 8, "px"),
        Slide("angle", "Stroke angle", 0, 360, 0, "°"),
        Slide("strength", "Stroke opacity", 0, 100, 100, "%"),
        Pick("cap", "Line cap", ["Round", "Butt", "Square"]),
        Pick("join", "Line join", ["Round", "Miter", "Bevel"]),
        Slide("dash", "Dash gap", 0, 40, 0, "px"),
      ],
      { Note: "Vector contour outline and corner rounding", Preview: "stroke" },
    ),
    Cat(
      "fill",
      "Fill · shading",
      Droplet,
      (Read) => `${Read("fillMode", "Solid")} · ${Read("fillColour", "#f4f4f5").toUpperCase()}`,
      [
        Pick("fillMode", "Fill", ["Solid", "Linear", "Radial", "None"]),
        Tint("fillColour", "Fill colour", "#f4f4f5", PaintPalette),
        Tint("fillAccent", "Secondary colour", "#1d3c78", PaintPalette),
        Slide("fillOpacity", "Fill opacity", 0, 100, 100, "%"),
      ],
      { Note: "Interior colour or two-stop gradient" },
    ),
    Cat(
      "geometry",
      DefaultText ? "Typography" : "Shape · array",
      DefaultText ? Type : Shapes,
      DefaultText
        ? (Read) => `${Read("font", "DM Sans")} · ${Read("fontSize", 64)} px`
        : (Read) => `${Read("sides", 6)} sides · repeat ${Read("copies", 1)}×`,
      DefaultText
        ? [
          Entry("text", "Text content", "74", "Enter stamp or tile text…"),
          Drop("font", "Typeface", ["DM Sans", "Space Grotesk", "Monospace", "Stencil Serif"], "DM Sans"),
          Slide("fontSize", "Font size", 8, 240, 64, "px"),
          Slide("tracking", "Letter spacing", -10, 40, 2, "px"),
          Pick("align", "Alignment", ["Left", "Centre", "Right"], "Centre"),
        ]
        : [
          Slide("sides", "Sides / points", 3, 24, 6),
          Slide("inner", "Inner ratio", 10, 95, 50, "%"),
          Pick("symmetry", "Symmetry", ["None", "Mirror X", "4-way", "Radial"]),
          Slide("copies", "Array copies", 1, 16, 1),
        ],
      { Note: DefaultText ? "Live vector glyph parameters" : "Parametric shape construction" },
    ),
    Cat(
      "snap",
      "Snap · placement",
      Magnet,
      (Read) => `${Read("snapGrid", true) ? "Grid snap" : "Free"} · ${Read("subdiv", 8)} div`,
      [
        Flip("snapGrid", "Snap to tile grid", true, Magnet),
        Flip("snapAngles", "Constrain 15° angles", false),
        Slide("subdiv", "Grid subdivisions", 2, 32, 8),
        Flip("wrap", "Seamless tile wrap", true),
      ],
    ),
  ];
  return List;
}

const Specific = {
  // ---------------------------------------------------------------------------------------------------- Scene
  "Scene/select": [
    Cat("selection", "Selection", Eye, (R) => `${R("mode", "Replace")} · ${R("pick", "Pieces")}`, [
      Pick("mode", "Combine mode", ["Replace", "Add", "Subtract", "Toggle"]),
      Pick("pick", "Target granularity", ["Pieces", "Groups", "Components"]),
      Slide("tolerance", "Click radius", 1, 24, 6, "px"),
      Flip("through", "Select through occluded", false, Eye),
      Flip("backface", "Include backfaces", false),
    ]),
    Cat("filter", "Pick filter", Layers, (R) => `${R("allowLocked", false) ? "Includes locked" : "Unlocked only"}`, [
      Flip("vehicles", "Pick vehicles", true),
      Flip("props", "Pick props & terrain", true),
      Flip("lights", "Pick lights & cameras", true),
      Flip("allowLocked", "Allow locked pieces", false, Lock),
    ]),
  ],
  "Scene/transform": [
    Cat("space", "Axes · pivot", Move, (R) => `${R("space", "World")} · ${R("pivot", "Centre")}`, [
      Pick("space", "Coordinate space", ["World", "Local", "View", "Surface"]),
      Pick("pivot", "Pivot point", ["Centre", "Origin", "Cursor", "Individual"]),
      Slide("gizmoSize", "Gizmo size", 40, 160, 100, "%"),
      Flip("children", "Affect children", true, Layers),
    ]),
    Cat("snap", "Snapping", Magnet, (R) => `${R("snap", true) ? `${R("grid", 1)} m grid` : "Off"}`, [
      Flip("snap", "Grid snap", true, Magnet),
      Slide("grid", "Grid increment", 0.1, 10, 1, "m", 0.1),
      Slide("angle", "Angle step", 1, 90, 15, "°"),
      Slide("scaleStep", "Scale step", 0.01, 1, 0.1, "×", 0.01),
      Flip("surfaceSnap", "Align to surface normal", false),
    ]),
    Cat("constraints", "Axis locks", Lock, (R) => ["lockX", "lockY", "lockZ"].filter((K) => R(K, false)).length + " locked", [
      Flip("lockX", "Lock X axis", false, Lock),
      Flip("lockY", "Lock Y axis", false, Lock),
      Flip("lockZ", "Lock Z axis", false, Lock),
      Flip("uniform", "Uniform scale", true),
    ]),
  ],
  "Scene/create": [
    Cat("primitive", "Primitive", Box, (R) => `${R("shape", "Cube")} · ${R("size", 1)} m`, [
      Drop("shape", "Primitive shape", ["Cube", "Sphere", "Cylinder", "Capsule", "Torus", "Plane"], "Cube"),
      Slide("size", "Extent", 0.1, 20, 1, "m", 0.1),
      Slide("segments", "Segments", 4, 128, 32),
      Flip("ground", "Drop onto ground", true, Mountain),
      Flip("select", "Select after placement", true),
    ]),
    Cat("placement", "Placement · layer", Layers, (R) => `${R("collision", true) ? "Collides" : "Visual only"}`, [
      Pick("align", "Orientation", ["Surface normal", "World up", "View"]),
      Flip("collision", "Generate convex collider", true, Shield),
      Flip("shadows", "Cast solar shadows", true, Sun),
    ]),
  ],
  "Scene/create/light": [
    Cat("photometry", "Photometry", Sun, (R) => `${R("light", "Spot")} · ${R("intensity", 800)} lm`, [
      Pick("light", "Emitter", ["Point", "Spot", "Area", "Directional"], "Spot"),
      Slide("intensity", "Luminous flux", 0, 5000, 800, "lm", 10),
      Slide("kelvin", "Temperature", 1800, 12000, 5400, "K", 50),
      Slide("range", "Attenuation range", 1, 100, 12, "m"),
      Slide("cone", "Outer cone", 5, 175, 45, "°"),
    ]),
    Cat("shadows", "Shadows · media", Eye, (R) => `${R("shadow", true) ? "Ray shadows" : "Unshadowed"}`, [
      Flip("shadow", "Cast shadows", true, Sun),
      Slide("softness", "Source radius", 0, 2, 0.1, "m", 0.01),
      Flip("volumetric", "Volumetric scatter", false),
    ]),
  ],
  "Scene/create/camera": [
    Cat("optics", "Lens optics", Video, (R) => `${R("focal", 35)} mm · f/${R("aperture", 2.8)}`, [
      Slide("focal", "Focal length", 12, 200, 35, "mm"),
      Slide("aperture", "Aperture f/", 1.2, 22, 2.8, "", 0.1),
      Slide("focus", "Focus distance", 0.5, 200, 10, "m", 0.5),
      Drop("sensor", "Sensor format", ["Full frame 36×24", "Super 35", "APS-C", "Medium format"], "Full frame 36×24"),
    ]),
    Cat("framing", "Rig · guides", Crosshair, (R) => `${R("guides", "Thirds")}`, [
      Pick("guides", "Frame guides", ["None", "Thirds", "Golden", "Centre"]),
      Flip("pilot", "Pilot camera on create", false),
      Flip("dof", "Depth of field", true),
    ]),
  ],
  "Scene/measure": [
    Cat("measure", "Measurement", Ruler, (R) => `${R("units", "Metres")} · ${R("precision", 2)} dp`, [
      Pick("units", "Units", ["Metres", "Centimetres", "Millimetres", "Feet"]),
      Slide("precision", "Decimals", 0, 4, 2),
      Flip("surface", "Snap to vertices & edges", true, Magnet),
      Flip("keep", "Persist annotation", false),
    ]),
  ],
  "Scene/navigate": [
    Cat("motion", "Camera motion", Navigation, (R) => `${R("speed", 20)} m/s · FOV ${R("fov", 60)}°`, [
      Slide("speed", "Fly speed", 1, 100, 20, "m/s"),
      Slide("ease", "Damping", 0, 100, 40, "%"),
      Slide("fov", "Field of view", 20, 110, 60, "°"),
      Flip("collide", "Terrain collision", false),
    ]),
  ],

  // ---------------------------------------------------------------------------------------------------- UV
  "UV/select": [
    Cat("select", "UV selection", LayoutGrid, (R) => `${R("mode", "Replace")} · ${R("sync", true) ? "3D synced" : "Sheet only"}`, [
      Pick("mode", "Selection", ["Replace", "Add", "Subtract"]),
      Flip("sync", "Sync with 3D viewport", true),
      Flip("whole", "Select whole islands", true),
      Slide("seamAngle", "Island flood angle", 15, 180, 88, "°"),
    ]),
  ],
  "UV/transform": [
    Cat("transform", "Island transform", Move, (R) => `${R("pivot", "Island centre")} · snap ${R("snap", 1)} px`, [
      Pick("pivot", "Pivot", ["Island centre", "Selection", "2D cursor", "UDIM origin"]),
      Slide("snap", "Pixel snap", 0, 16, 1, "px"),
      Slide("angleStep", "Rotation step", 1, 90, 15, "°"),
      Flip("lock", "Prevent island overlap", false, Lock),
      Flip("udimBound", "Keep inside 0–1 tile", true),
    ]),
  ],
  "UV/unwrap": [
    Cat("solver", "Unwrap solver", LayoutGrid, (R) => `${R("method", "Conformal")} · ${R("iterations", 24)} iters`, [
      Pick("method", "Parameterisation", ["Angle based", "Conformal", "Minimum stretch"], "Conformal"),
      Slide("iterations", "Relax iterations", 1, 100, 24),
      Flip("aspect", "Correct texture aspect", true),
      Flip("fillHoles", "Fill interior holes", true),
    ]),
    Cat("packing", "Island margin", Scissors, (R) => `${R("margin", 4)} px · ${R("res", "2048")}`, [
      Drop("res", "Target map size", ["512", "1024", "2048", "4096"], "2048"),
      Slide("margin", "Shell padding", 0, 32, 4, "px"),
      Flip("orient", "Align shells to axes", true),
    ]),
  ],
  "UV/seams": [
    Cat("seams", "Seam cutting", Scissors, (R) => `Crease ${R("angle", 60)}°`, [
      Slide("angle", "Auto-seam crease", 15, 180, 60, "°"),
      Flip("seamsFromSharp", "Include hard normals", true),
      Flip("liveUnwrap", "Live unwrap on cut", false),
    ]),
  ],
  "UV/layout": [
    Cat("pack", "Chart packer", LayoutGrid, (R) => `${R("quality", "Tight")} · ${R("margin", 4)} px`, [
      Pick("quality", "Pack quality", ["Fast", "Tight", "Exact"]),
      Slide("margin", "Padding", 0, 32, 4, "px"),
      Pick("rotations", "Allowed turns", ["None", "90°", "Any"], "90°"),
      Flip("scaleToArea", "Match 3D surface area", true),
    ]),
  ],
  "UV/texel": [
    Cat("texel", "Texel density", Gauge, (R) => `${R("density", 1024)} px/m @ ${R("size", "2K")}`, [
      Slide("density", "Target density", 64, 4096, 1024, "px/m", 64),
      Pick("size", "Reference map", ["1K", "2K", "4K", "8K"], "2K"),
      Flip("perIsland", "Scale per island", true),
    ]),
  ],
  "UV/pin": [
    Cat("relax", "Pin · harmonic relax", Pin, (R) => `${R("iterations", 12)} steps`, [
      Slide("iterations", "Relax steps", 1, 64, 12),
      Slide("strength", "Relax strength", 5, 100, 75, "%"),
      Flip("borders", "Pin UV boundary", true, Pin),
    ]),
  ],

  // ---------------------------------------------------------------------------------------------------- Material
  "Material/assign": [
    Cat("assign", "Slot assignment", Droplet, (R) => `${R("target", "Whole piece")}`, [
      Pick("target", "Assign scope", ["Whole piece", "Selected faces", "Active slot"]),
      Flip("instance", "Create linked instance", false, Layers),
      Flip("keepUv", "Preserve UV tiling", true),
    ]),
  ],
  "Material/channels": [
    Cat("channel", "Channel authoring", Layers, (R) => `${R("source", "Uniform")} · ${R("strength", 100)}%`, [
      Pick("source", "Input mode", ["Uniform", "Procedural", "Texture", "Vertex"]),
      Slide("strength", "Channel weight", 0, 100, 100, "%"),
      Tint("tint", "Base tint", "#1d3c78", PaintPalette),
      Slide("tiling", "UV tiling", 0.1, 16, 1, "×", 0.1),
      Flip("triplanar", "Triplanar projection", false),
    ]),
  ],
  "Material/preview": [
    Cat("lighting", "Shaderball rig", Sun, (R) => `${R("light", "Softbox")} · ${R("exposure", 0)} EV`, [
      Pick("light", "Environment", ["Softbox", "Overcast", "Sunset", "Night"]),
      Slide("exposure", "Exposure", -3, 3, 0, "EV", 0.1),
      Slide("spin", "Light bearing", 0, 360, 45, "°"),
      Flip("rotate", "Turntable spin", true),
      Flip("floor", "Contact shadow floor", true),
    ]),
  ],

  // ---------------------------------------------------------------------------------------------------- Texture paint
  "Paint/paint": BrushCategories({ Radius: 40, Thickness: 18, Strength: 80, SurfaceChannels: true }),
  "Paint/paint/eraser": BrushCategories({ Radius: 60, Thickness: 28, Strength: 100, SurfaceChannels: true }),
  "Paint/paint/fill": [
    Cat("fill", "Flood fill", Droplet, (R) => `${R("scope", "Island")} · tol ${R("tolerance", 20)}%`, [
      Pick("scope", "Fill region", ["UV island", "Hit piece", "Face", "Whole layer"]),
      Tint("colour", "Fill colour", "#3b82f6", PaintPalette),
      Slide("opacity", "Fill opacity", 0, 100, 100, "%"),
      Slide("tolerance", "Edge tolerance", 0, 100, 20, "%"),
      Slide("dilation", "Seam bleed", 0, 16, 4, "px"),
      Flip("mask", "Respect layer mask", true),
      Flip("contiguous", "Contiguous pixels only", true),
    ]),
    Cat("channels", "Channel targets", Layers, (R) => `${R("blend", "Normal")}`, [
      Drop("blend", "Blend mode", ["Normal", "Multiply", "Screen", "Overlay"], "Normal"),
      Flip("chColour", "Base colour", true),
      Flip("chRough", "Roughness", true),
      Flip("chMetal", "Metallic", false),
      Flip("chHeight", "Height", false),
      Slide("roughness", "Roughness value", 0, 100, 35, "%"),
    ]),
  ],
  "Paint/paint/picker": [
    Cat("sample", "Surface sampler", Crosshair, (R) => `${R("sample", "All layers")} · ${R("area", 3)}×${R("area", 3)} px`, [
      Pick("sample", "Source", ["Selected layer", "Evaluated stack"]),
      Slide("area", "Kernel width", 1, 15, 3, "px", 2),
      Flip("pickColour", "Sample base colour", true),
      Flip("pickPbr", "Sample roughness & metallic", true),
    ]),
  ],
  "Paint/retouch": BrushCategories({ Radius: 32, Thickness: 14, Strength: 45, SurfaceChannels: true }),
  "Paint/tip": BrushCategories({ Radius: 44, Thickness: 20, Strength: 75, SurfaceChannels: true }),
  "Paint/project": [
    Cat("projection", "Stencil · projection", Stamp, (R) => `${R("mode", "Planar")} · ${R("scale", 100)}%`, [
      Pick("mode", "Projection", ["Tangent planar", "Camera", "Triplanar", "UV"]),
      Slide("scale", "Stencil scale", 10, 400, 100, "%"),
      Slide("angle", "Stencil angle", 0, 360, 0, "°"),
      Slide("opacity", "Opacity", 0, 100, 100, "%"),
      Slide("falloff", "Normal grazing fade", 0, 90, 60, "°"),
      Flip("backface", "Project onto backfaces", false),
    ]),
  ],

  // ---------------------------------------------------------------------------------------------------- Pattern
  "Pattern/select": [
    Cat("select", "Motif selection", Shapes, (R) => `${R("snap", true) ? "Grid snap" : "Free"} · ${R("nudge", 1)} px`, [
      Pick("mode", "Selection", ["Replace", "Add", "Enclosure"]),
      Flip("snap", "Snap to lattice", true, Magnet),
      Slide("nudge", "Arrow nudge", 0.5, 32, 1, "px", 0.5),
      Flip("bounds", "Show transform handles", true),
      Flip("wrap", "Wrap across tile edges", true),
    ]),
  ],
  "Pattern/shapes": VectorCategories(false),
  "Pattern/paths": VectorCategories(false),
  "Pattern/marks/text": VectorCategories(true),
  "Pattern/marks": VectorCategories(false),
  "Pattern/construct": [
    Cat("symmetry", "Symmetry · repeat", FlipHorizontal2, (R) => `${R("group", "Dihedral D4")} · ${R("spokes", 8)}×`, [
      Drop("group", "Wallpaper group", ["None", "Mirror PM", "Dihedral D4", "Hexagonal P6M", "Radial"], "Dihedral D4"),
      Slide("spokes", "Radial spokes", 2, 24, 8),
      Slide("radius", "Ring radius", 0, 240, 96, "px"),
      Flip("alternating", "Alternate mirror", true),
    ]),
  ],
  "Pattern/textile": [
    Cat("weave", "Weave · stitch", LayoutGrid, (R) => `${R("weave", "Twill 2/2")} · relief ${R("relief", 55)}%`, [
      Drop("weave", "Structure", ["Plain 1/1", "Twill 2/2", "Carbon twill", "Satin 5-harness", "Herringbone", "Saddle stitch"], "Twill 2/2"),
      Slide("thickness", "Thread thickness", 1, 40, 10, "px"),
      Tint("colour", "Warp colour", "#2b3548", PaintPalette),
      Tint("weftColour", "Weft colour", "#1a202c", PaintPalette),
      Slide("relief", "Height relief", 0, 100, 55, "%"),
      Slide("twist", "Yarn twist", 0, 90, 28, "°"),
    ], { Preview: "stroke" }),
  ],

  // ---------------------------------------------------------------------------------------------------- Stamp
  "Stamp/transform": [
    Cat("placement", "Surface projection", Target, (R) => `${R("proj", "Tangent")} · ${R("scale", 100)}% · ${R("angle", 0)}°`, [
      Pick("proj", "Projection", ["Tangent", "UV", "Triplanar", "Camera"]),
      Slide("scale", "Stamp scale", 5, 400, 100, "%"),
      Slide("angle", "Stamp angle", -180, 180, 0, "°"),
      Slide("depth", "Depth grazing limit", 5, 90, 55, "°"),
      Slide("feather", "Edge feather", 0, 50, 4, "px"),
      Flip("wrapSeams", "Project across UV seams", true),
    ]),
    Cat("snap", "Alignment · snap", Magnet, (R) => `${R("alignNormal", true) ? "Surface normal" : "View"}`, [
      Flip("alignNormal", "Align to surface normal", true),
      Flip("snap", "Snap to 15° rotation", false, Magnet),
      Flip("mirror", "Mirror decal on X", false, FlipHorizontal2),
    ]),
  ],
  "Stamp/author/text": VectorCategories(true),
  "Stamp/author/freehand": BrushCategories({ Radius: 24, Thickness: 12, Strength: 90, SurfaceChannels: true }),
  "Stamp/author": VectorCategories(false),
  "Stamp/shapes": VectorCategories(false),
  "Stamp/arrange": [
    Cat("array", "Linear · radial array", Shapes, (R) => `${R("mode", "Radial")} · ${R("count", 6)} copies`, [
      Pick("mode", "Distribution", ["Linear", "Radial", "Grid"]),
      Slide("count", "Copies", 1, 24, 6),
      Slide("spacing", "Spacing / radius", 4, 220, 72, "px"),
      Slide("spin", "Step angle", -180, 180, 60, "°"),
      Flip("rotateWithRing", "Orient to circle", true),
    ]),
  ],

  // ---------------------------------------------------------------------------------------------------- Bake
  "Bake/source": [
    Cat("rays", "Ray envelope · cage", Flame, (R) => `${R("distance", 0.15)} m · ${R("match", "By name")}`, [
      Slide("distance", "Frontal ray distance", 0.005, 2, 0.15, "m", 0.005),
      Slide("rear", "Rear ray distance", 0.005, 2, 0.15, "m", 0.005),
      Pick("match", "Mesh matching", ["By name", "Always", "Closest"]),
      Flip("smooth", "Average cage normals", true),
      Flip("ignoreBack", "Ignore backface hits", true),
    ]),
    Cat("quality", "Sampling · output", Layers, (R) => `${R("samples", 64)} spp · ${R("aa", "4×")}`, [
      Drop("size", "Resolution", ["512", "1024", "2048", "4096"], "2048"),
      Slide("samples", "Rays per texel", 4, 512, 64, "", 4),
      Pick("aa", "Antialiasing", ["None", "2×", "4×", "8×"], "4×"),
      Pick("normalY", "Normal green", ["OpenGL +Y", "DirectX -Y"]),
      Slide("padding", "Edge dilation", 0, 32, 8, "px"),
    ]),
  ],

  // ---------------------------------------------------------------------------------------------------- Physics
  "Physics/bodies": [
    Cat("rigid", "Rigid body", Anchor, (R) => `${R("mass", 1200)} kg · ${R("shape", "Convex")}`, [
      Slide("mass", "Mass", 0.1, 5000, 1200, "kg", 10),
      Pick("shape", "Collider proxy", ["Convex", "Box", "Capsule", "Sphere"]),
      Slide("friction", "Static friction", 0, 2, 0.8, "", 0.01),
      Slide("bounce", "Restitution", 0, 1, 0.1, "", 0.01),
      Flip("sleep", "Allow sleeping", true),
      Flip("ccd", "Continuous swept CCD", false),
    ]),
  ],
  "Physics/colliders": [
    Cat("hull", "Collider fit", Shield, (R) => `${R("hull", 64)} pts · margin ${R("margin", 0.01)} m`, [
      Slide("hull", "Max hull vertices", 8, 255, 64),
      Slide("margin", "Contact margin", 0, 0.1, 0.01, "m", 0.005),
      Flip("fit", "Tight bounds fit", true, Target),
      Flip("trigger", "Sensor / trigger only", false),
    ]),
  ],
  "Physics/constraints": [
    Cat("limits", "Joint axes · limits", Cog, (R) => `${R("axis", "Y")} · ${R("lower", -45)}°…${R("upper", 45)}°`, [
      Pick("axis", "Primary axis", ["X", "Y", "Z"], "Y"),
      Slide("lower", "Lower limit", -180, 0, -45, "°"),
      Slide("upper", "Upper limit", 0, 180, 45, "°"),
      Flip("collide", "Linked bodies collide", false),
    ]),
    Cat("drive", "Spring · break", Activity, (R) => `Stiff ${R("stiffness", 60)}% · damp ${R("damping", 25)}%`, [
      Slide("stiffness", "Stiffness", 0, 100, 60, "%"),
      Slide("damping", "Damping", 0, 100, 25, "%"),
      Slide("breaks", "Break threshold", 0, 100000, 0, "N", 100),
      Flip("motor", "Velocity motor", false),
    ]),
  ],

  // ---------------------------------------------------------------------------------------------------- Audio · Forces · Fluid
  "Audio/sources": [
    Cat("source", "Gain · reach", Speaker, (R) => `${R("volume", 0)} dB · ${R("outer", 40)} m`, [
      Slide("volume", "Gain", -60, 12, 0, "dB"),
      Slide("inner", "Inner radius", 0, 50, 2, "m"),
      Slide("outer", "Outer falloff", 1, 500, 40, "m"),
      Pick("curve", "Rolloff", ["Inverse", "Logarithmic", "Linear"]),
      Flip("loop", "Loop playback", true),
    ]),
    Cat("acoustics", "Spatial · occlusion", Ear, (R) => `HRTF · cone ${R("cone", 360)}°`, [
      Slide("cone", "Directivity cone", 15, 360, 360, "°"),
      Flip("hrtf", "Binaural HRTF", true),
      Flip("occlude", "Geometry occlusion", true),
    ]),
  ],
  "Forces/fields": [
    Cat("force", "Force model", Wind, (R) => `${R("strength", 25)} N · turb ${R("turbulence", 20)}%`, [
      Slide("strength", "Magnitude", 0, 200, 25, "N"),
      Slide("turbulence", "Curl turbulence", 0, 100, 20, "%"),
      Slide("freq", "Noise frequency", 0.1, 10, 1.2, "Hz", 0.1),
      Pick("falloff", "Boundary falloff", ["None", "Linear", "Squared"], "Linear"),
      Flip("preview", "Show vector arrows", true),
    ]),
  ],
  "Fluid/sources": [
    Cat("inflow", "Inflow · temperature", Droplets, (R) => `${R("rate", 20)} L/s · ${R("speed", 3)} m/s`, [
      Slide("rate", "Flow rate", 0, 200, 20, "L/s"),
      Slide("speed", "Initial velocity", 0, 30, 3, "m/s", 0.1),
      Slide("temperature", "Temperature", 250, 2500, 300, "K", 10),
      Flip("surface", "Emit from surface", true),
    ]),
  ],

  // ---------------------------------------------------------------------------------------------------- Foliage · Hair · Landscape · Spline · LOD · Tyre
  "Foliage/paint": [
    ...BrushCategories({ Radius: 12, Thickness: 8, Strength: 35, Unit: "m" }).slice(0, 2),
    Cat("scatter", "Scatter · slope", Sprout, (R) => `Gap ${R("spacing", 1.5)} m · <${R("maxSlope", 38)}°`, [
      Slide("density", "Target density", 1, 100, 35, "%"),
      Slide("spacing", "Minimum spacing", 0.1, 20, 1.5, "m", 0.1),
      Slide("maxSlope", "Max ground slope", 5, 90, 38, "°"),
      Slide("scaleJitter", "Scale variation", 0, 100, 25, "%"),
      Flip("slope", "Lean with slope", true, Mountain),
      Flip("avoidRoads", "Avoid spline roads", true),
    ]),
  ],
  "Hair/groom": BrushCategories({ Radius: 30, Thickness: 14, Strength: 45, Unit: "px" }),
  "Landscape/sculpt": BrushCategories({ Radius: 40, Thickness: 22, Strength: 30, Unit: "m" }),
  "Landscape/layers": BrushCategories({ Radius: 30, Thickness: 16, Strength: 55, Unit: "m" }),
  "Landscape/paths": [
    Cat("corridor", "Road · river profile", Mountain, (R) => `${R("width", 9)} m · blend ${R("shoulder", 3)} m`, [
      Slide("width", "Corridor width", 2, 40, 9, "m"),
      Slide("shoulder", "Shoulder blend", 0, 20, 3, "m"),
      Slide("flatten", "Flatten strength", 0, 100, 80, "%"),
      Flip("carve", "Cut below grade", true),
    ]),
  ],
  "Spline/create": [
    Cat("curve", "Curve construction", Curve, (R) => `${R("shape", "Bezier")} · ${R("surface", true) ? "Snapped" : "Free"}`, [
      Pick("shape", "Knot interpolation", ["Bezier", "Catmull-Rom", "Linear"]),
      Slide("subdiv", "Steps per span", 2, 64, 16),
      Flip("closed", "Closed loop", false),
      Flip("surface", "Project onto terrain", true, Magnet),
    ]),
  ],
  "LOD/clusters": [
    Cat("clusters", "Cluster partition", Layers, (R) => `${R("size", 128)} tris/cluster`, [
      Slide("size", "Triangles per cluster", 32, 256, 128, "tris", 32),
      Slide("cone", "Normal cone weight", 0, 100, 40, "%"),
      Flip("borders", "Lock UV & material seams", true, Lock),
    ]),
  ],
  "LOD/levels": [
    Cat("simplifier", "Error budget", Gauge, (R) => `${R("error", 1)} px · ${R("budget", 25)}%`, [
      Slide("error", "Max screen error", 0.1, 8, 1, "px", 0.1),
      Slide("budget", "Triangle retention", 1, 100, 25, "%"),
      Flip("keepUv", "Preserve UV boundaries", true),
    ]),
  ],
  "Tyre/profile": [
    Cat("carcass", "Carcass dimensions", Disc, (R) => `${R("width", 235)}/${R("aspect", 40)} R${R("rim", 18)}`, [
      Slide("width", "Section width", 145, 355, 235, "mm", 5),
      Slide("aspect", "Aspect ratio", 25, 85, 40, "%", 5),
      Slide("rim", "Rim diameter", 13, 22, 18, "in"),
      Slide("camber", "Shoulder crown", 0, 100, 45, "%"),
    ]),
  ],
  "Tyre/tread": [
    Cat("tread", "Grooves · sipes", Waves, (R) => `${R("depth", 8)} mm · ${R("pitch", 32)} mm`, [
      Slide("depth", "Groove depth", 0, 14, 8, "mm", 0.5),
      Slide("pitch", "Block pitch", 10, 80, 32, "mm"),
      Slide("sipes", "Sipes per block", 0, 6, 2),
      Flip("directional", "Directional V-pattern", true),
    ]),
  ],
};

function DefaultCategories(Workspace, Group, Tool)
{
  return [
    Cat("general", "Parameters", Move, (R) => `${R("affects", "Selection")} · ${R("strength", 100)}%`, [
      Pick("affects", "Scope", ["Selection", "Active layer", "Whole level"]),
      Slide("strength", "Effect weight", 0, 100, 100, "%"),
      Pick("falloff", "Falloff", ["Smooth", "Linear", "Constant"]),
    ], { Note: `${Tool} configuration in ${Workspace}` }),
    Cat("symmetry", "Snap · symmetry", Magnet, (R) => `${R("snap", true) ? "Snap on" : "Free"}${R("mirror", false) ? " · Mirror X" : ""}`, [
      Flip("snap", "Snap to increments", true, Magnet),
      Flip("mirror", "Mirror across X", false, FlipHorizontal2),
      Flip("world", "World axes", true, Globe),
    ]),
  ];
}

export function CategoriesOf(Workspace, Group, Tool)
{
  return Specific[`${Workspace}/${Group}/${Tool}`] || Specific[`${Workspace}/${Group}`] || DefaultCategories(Workspace, Group, Tool);
}

// Flat list helper kept for callers that want every field of a tool at once.
export function SettingsOf(Workspace, Group, Tool)
{
  return CategoriesOf(Workspace, Group, Tool).flatMap((Category) => Category.Fields);
}
