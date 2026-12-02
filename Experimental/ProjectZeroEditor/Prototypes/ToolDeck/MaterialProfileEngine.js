//============================================================================================================================================
//                                                      MATERIALPROFILEENGINE.JS
//============================================================================================================================================
// 🧩 Physical OpenPBR & Procedural Material Profile Engine (57 physical surface profiles, ~120 normalized parameters,
//    60 procedural surface units, Outside->Inside OpenPBR LayerStack synthesis, bidirectional stack-to-shader compiler,
//    portable PBR LayerStack clipboard/merge engine, compiled ShaderBall PNG previews, and .MaterialSpace TOML serialization).

import { BakeCpuCompiledShaderBallPngUrl } from "./MaterialShaderCompiler.js";

export const DefaultMaterialParameters = {
  "category": "Paint",
  "label": "SURFACE FINISH",
  "description": "",
  "profileKey": "paint",
  "profileTitle": "Automotive paint",
  "profileCaption": "",
  "woven": false,
  "iridescent": false,
  "supportsScratches": true,
  "supportsMetalScratches": false,
  "surfaceCode": 0,
  "color": "#b5b0a2",
  "secondaryColor": "#afa38d",
  "tertiaryColor": "#282b30",
  "colors": [
    "#e0dccf"
  ],
  "colorStops": [
    0
  ],
  "colorMode": "swatches",
  "roughness": 0.3,
  "metalness": 0,
  "coat": 0,
  "coatRoughness": 0.15,
  "coatIor": 1.5,
  "ior": 1.5,
  "specular": 1,
  "specularColor": "#ffffff",
  "opacity": 1,
  "aoIntensity": 1,
  "depth": 0.5,
  "reliefHeight": 0.5,
  "flakes": 0,
  "flakeSize": 450,
  "flakeScale": 1,
  "flakeRoughnessMin": 0.12,
  "flakeRoughnessMax": 0.3,
  "flakeMetalnessMin": 0.85,
  "flakeMetalnessMax": 1,
  "flakeTilt": 0.2,
  "flakeLayers": 3,
  "flakeLayerDepth": 0.55,
  "orangePeel": 0,
  "orangePeelScale": 24,
  "detailScale": 180,
  "anisotropy": 0,
  "anisotropyRotation": 0,
  "weavePattern": "twill",
  "warpColor": "#b5b0a2",
  "weftColor": "#b5b0a2",
  "weaveAngle": 45,
  "weaveRelief": 0.65,
  "fiberDetail": 12,
  "sheen": 0,
  "sheenColor": "#cccccc",
  "sheenRoughness": 0.55,
  "fuzz": 0,
  "fuzzLength": 0.7,
  "denimFade": 0.12,
  "slub": 0.3,
  "iridescence": 0,
  "iridescenceIOR": 1.35,
  "filmThickness": 380,
  "filmVariation": 45,
  "translucency": 0,
  "scattering": 0,
  "attenuationColor": "#ffffff",
  "moisture": 0,
  "freckles": 0,
  "oxidation": 0,
  "grain": 0,
  "wear": 0,
  "wearSoftness": 0.65,
  "wornRoughness": 0.24,
  "metalScratches": false,
  "scratchAngle": 25,
  "scratchDensity": 0.6,
  "scratchLength": 1.15,
  "scratchWidth": 0.012,
  "scratchDepth": 0.0018,
  "scratchSpread": 0.8,
  "scratchBend": 0.04,
  "ribDepth": 0.018,
  "ribProfile": 0,
  "sheetFinish": 0,
  "sheetOxidation": 0,
  "sheetSpangle": 0,
  "groutWidth": 0.045,
  "tileVariation": 0.1,
  "veinWidth": 0.035,
  "poreDensity": 0.5,
  "cellScale": 120,
  "cellRelief": 0.5,
  "veinRelief": 0.65,
  "spotDensity": 0.4,
  "grainSize": 0.65,
  "grainRoughness": 0.6,
  "grainRoundness": 0.45,
  "grainRelief": 0.85,
  "sandDensity": 1,
  "sandScale": 1,
  "sandArrangement": "beds",
  "sandBandFrequency": 1.5,
  "sandBandWarp": 0.2,
  "sandBandAngle": 0,
  "radianceColour": "#ffffff",
  "radianceStrength": 0,
  "animSpeed": 0,
  "pixelFill": 0.65,
  "busbarWidth": 0.016,
  "surfaceSeed": 17
};

export const MaterialProfileRegistry = {
  "paint": {
    "key": "paint",
    "title": "Automotive paint",
    "caption": "A layered finish. Paint, flakes and clearcoat are tuned separately.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Paint color"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Paint roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.12,
            "max": 0.42,
            "integer": false
          }
        ]
      },
      {
        "id": "paintDepth",
        "label": "Paint depth",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "depth",
            "min": 0.15,
            "max": 1.8,
            "integer": false
          }
        ]
      },
      {
        "id": "coatGloss",
        "label": "Clearcoat gloss",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "coatRoughness",
            "min": 0.19,
            "max": 0.035,
            "integer": false
          },
          {
            "key": "coat",
            "min": 0.65,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "flakes",
        "label": "Flake density",
        "group": "flakes",
        "direct": true,
        "key": "flakes",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "flakeSize",
        "label": "Flake size",
        "group": "flakes",
        "direct": true,
        "key": "flakeSize",
        "min": 0.001,
        "max": 1000,
        "step": 0.01,
        "unit": "µm",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "flakeSparkle",
        "label": "Flake sparkle",
        "group": "flakes",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "flakeRoughnessMin",
            "min": 0.32,
            "max": 0.055,
            "integer": false
          },
          {
            "key": "flakeRoughnessMax",
            "min": 0.5,
            "max": 0.18,
            "integer": false
          },
          {
            "key": "flakeTilt",
            "min": 0.08,
            "max": 0.4,
            "integer": false
          }
        ]
      },
      {
        "id": "flakeReflectivity",
        "label": "Flake reflectivity",
        "group": "flakes",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "flakeMetalnessMin",
            "min": 0.72,
            "max": 0.97,
            "integer": false
          },
          {
            "key": "flakeMetalnessMax",
            "min": 0.88,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "flakeScale",
        "label": "Flake repetition",
        "group": "detail",
        "direct": true,
        "key": "flakeScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "flakeLayers",
        "label": "Flake layers",
        "group": "flakes",
        "direct": true,
        "key": "flakeLayers",
        "min": 1,
        "max": 4,
        "step": 1,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "flakeDepth",
        "label": "Buried flake tint",
        "group": "flakes",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "flakeLayerDepth",
            "min": 0.1,
            "max": 0.85,
            "integer": false
          }
        ]
      },
      {
        "id": "paintTexture",
        "label": "Orange-peel texture",
        "group": "detail",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "orangePeel",
            "min": 0,
            "max": 0.9,
            "integer": false
          }
        ]
      },
      {
        "id": "orangePeelScale",
        "label": "Texture scale",
        "group": "detail",
        "direct": true,
        "key": "orangePeelScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "polishedMetal": {
    "key": "polishedMetal",
    "title": "Polished metal",
    "caption": "A metallic with a controlled polish, rather than arbitrary dielectric settings.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Metal tint"
      }
    ],
    "controls": [
      {
        "id": "polish",
        "label": "Metal polish",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.36,
            "max": 0.045,
            "integer": false
          }
        ]
      },
      {
        "id": "coatGloss",
        "label": "Protective finish",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "coat",
            "min": 0,
            "max": 0.45,
            "integer": false
          },
          {
            "key": "coatRoughness",
            "min": 0.18,
            "max": 0.05,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Machining scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "ceramic": {
    "key": "ceramic",
    "title": "Carbon ceramic",
    "caption": "A porous, sintered surface with broad, subdued reflections.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Ceramic color"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Ceramic Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.45,
            "max": 0.94,
            "integer": false
          }
        ]
      },
      {
        "id": "porosity",
        "label": "Porosity",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "depth",
            "min": 0.1,
            "max": 1.4,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Grain scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "brushedMetal": {
    "key": "brushedMetal",
    "title": "Brushed alloy",
    "caption": "Directional microbrushing and a restrained metallic response.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Alloy tint"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Brushed Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.22,
            "max": 0.62,
            "integer": false
          }
        ]
      },
      {
        "id": "directionality",
        "label": "Directional sheen",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "anisotropy",
            "min": 0.3,
            "max": 0.95,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Brush spacing",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "rubber": {
    "key": "rubber",
    "title": "Rubber",
    "caption": "A non-metallic elastomer with a bounded matte finish and micrograin.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Rubber color"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Rubber Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.6,
            "max": 0.98,
            "integer": false
          }
        ]
      },
      {
        "id": "grain",
        "label": "Micrograin",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "depth",
            "min": 0.1,
            "max": 0.8,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Grain scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "woven": {
    "key": "woven",
    "title": "Woven textile",
    "caption": "Yarn structure and color, without unrelated PBR parameters.",
    "woven": true,
    "iridescent": false,
    "colors": [
      {
        "key": "warpColor",
        "label": "Warp yarn · lengthwise"
      },
      {
        "key": "weftColor",
        "label": "Weft yarn · crosswise"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Textile Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.65,
            "max": 0.96,
            "integer": false
          },
          {
            "key": "sheenRoughness",
            "min": 0.45,
            "max": 0.9,
            "integer": false
          }
        ]
      },
      {
        "id": "softness",
        "label": "Yarn softness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "fuzz",
            "min": 0.1,
            "max": 0.8,
            "integer": false
          },
          {
            "key": "fuzzLength",
            "min": 0.1,
            "max": 0.9,
            "integer": false
          },
          {
            "key": "sheen",
            "min": 0.2,
            "max": 0.65,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Thread scale",
        "group": "construction",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "definition",
        "label": "Weave definition",
        "group": "construction",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "weaveRelief",
            "min": 0.08,
            "max": 1,
            "integer": false
          },
          {
            "key": "fiberDetail",
            "min": 8,
            "max": 28,
            "integer": true
          }
        ]
      },
      {
        "id": "weaveAngle",
        "label": "Thread direction",
        "group": "construction",
        "direct": true,
        "key": "weaveAngle",
        "min": -180,
        "max": 180,
        "step": 1,
        "unit": "°",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "glass": {
    "key": "glass",
    "title": "Optical glass",
    "caption": "Tint, clarity and refraction within an automotive-glass range.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Glass tint"
      }
    ],
    "controls": [
      {
        "id": "clarity",
        "label": "Glass clarity",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.2,
            "max": 0.005,
            "integer": false
          }
        ]
      },
      {
        "id": "thickness",
        "label": "Glass thickness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "depth",
            "min": 0.05,
            "max": 3,
            "integer": false
          }
        ]
      },
      {
        "id": "refraction",
        "label": "Edge refraction",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "ior",
            "min": 1.45,
            "max": 1.62,
            "integer": false
          }
        ]
      }
    ]
  },
  "brake": {
    "key": "brake",
    "title": "Machined brake iron",
    "caption": "Concentric tool marks with a bounded metallic finish.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Iron tint"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Disc Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.28,
            "max": 0.7,
            "integer": false
          }
        ]
      },
      {
        "id": "relief",
        "label": "Machining depth",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "depth",
            "min": 0.05,
            "max": 0.75,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Machining scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "carbon": {
    "key": "carbon",
    "title": "Carbon composite",
    "caption": "Reflective bundles beneath a resin finish. The weave stays carbon-like.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Composite tint"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Carbon finish",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.2,
            "max": 0.5,
            "integer": false
          },
          {
            "key": "coatRoughness",
            "min": 0.045,
            "max": 0.19,
            "integer": false
          }
        ]
      },
      {
        "id": "relief",
        "label": "Bundle definition",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "weaveRelief",
            "min": 0.1,
            "max": 0.8,
            "integer": false
          },
          {
            "key": "fiberDetail",
            "min": 8,
            "max": 24,
            "integer": true
          }
        ]
      },
      {
        "id": "directionality",
        "label": "Directional contrast",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "anisotropy",
            "min": 0.4,
            "max": 0.92,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Bundle scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "weaveAngle",
        "label": "Weave direction",
        "group": "detail",
        "direct": true,
        "key": "weaveAngle",
        "min": -180,
        "max": 180,
        "step": 1,
        "unit": "°",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "glossPlastic": {
    "key": "glossPlastic",
    "title": "Gloss polymer",
    "caption": "A glossy dielectric finish. Metalness and optical constants are handled for you.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Polymer color"
      }
    ],
    "controls": [
      {
        "id": "gloss",
        "label": "Plastic gloss",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.32,
            "max": 0.065,
            "integer": false
          },
          {
            "key": "coat",
            "min": 0.35,
            "max": 1,
            "integer": false
          },
          {
            "key": "coatRoughness",
            "min": 0.18,
            "max": 0.04,
            "integer": false
          }
        ]
      },
      {
        "id": "grain",
        "label": "Surface texture",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "grain",
            "min": 0,
            "max": 0.25,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Texture scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "grainPlastic": {
    "key": "grainPlastic",
    "title": "Grained polymer",
    "caption": "Molded grain with softer, non-metallic highlights.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Polymer color"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Polymer Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.42,
            "max": 0.82,
            "integer": false
          }
        ]
      },
      {
        "id": "grain",
        "label": "Molded grain",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "grain",
            "min": 0.15,
            "max": 1.2,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Grain scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "wornPlastic": {
    "key": "wornPlastic",
    "title": "Worn polymer",
    "caption": "Raised grain is polished down; the valleys keep their texture.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Polymer color"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Polymer Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.42,
            "max": 0.82,
            "integer": false
          }
        ]
      },
      {
        "id": "wear",
        "label": "Polymer wear",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "wear",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "wearBlend",
        "label": "Wear softness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "wearSoftness",
            "min": 0.25,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "wornGloss",
        "label": "Worn polish",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "wornRoughness",
            "min": 0.4,
            "max": 0.1,
            "integer": false
          }
        ]
      },
      {
        "id": "grain",
        "label": "Molded grain",
        "group": "detail",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "grain",
            "min": 0.15,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Grain scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "suede": {
    "key": "suede",
    "title": "Suede / microfiber",
    "caption": "A brushed nap, with softly constrained reflection and fiber length.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Suede dye"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Suede Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.82,
            "max": 0.98,
            "integer": false
          },
          {
            "key": "sheenRoughness",
            "min": 0.45,
            "max": 0.9,
            "integer": false
          }
        ]
      },
      {
        "id": "softness",
        "label": "Nap softness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "fuzz",
            "min": 0.35,
            "max": 1,
            "integer": false
          },
          {
            "key": "sheen",
            "min": 0.55,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "pile",
        "label": "Nap length",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "fuzzLength",
            "min": 0.1,
            "max": 0.9,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Nap scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "velvet": {
    "key": "velvet",
    "title": "Velvet",
    "caption": "Soft pile, diffuse body color and a grazing sheen. No metal or coat controls.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Velvet dye"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Velvet Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.78,
            "max": 0.97,
            "integer": false
          },
          {
            "key": "sheenRoughness",
            "min": 0.3,
            "max": 0.85,
            "integer": false
          }
        ]
      },
      {
        "id": "softness",
        "label": "Pile softness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "fuzz",
            "min": 0.3,
            "max": 1,
            "integer": false
          },
          {
            "key": "sheen",
            "min": 0.55,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "pile",
        "label": "Pile length",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "fuzzLength",
            "min": 0.3,
            "max": 1.5,
            "integer": false
          }
        ]
      }
    ]
  },
  "cotton": {
    "key": "cotton",
    "title": "Cotton",
    "caption": "Matte, soft yarns. Warp and weft colors remain independent.",
    "woven": true,
    "iridescent": false,
    "colors": [
      {
        "key": "warpColor",
        "label": "Warp yarn · lengthwise"
      },
      {
        "key": "weftColor",
        "label": "Weft yarn · crosswise"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Cotton Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.72,
            "max": 0.97,
            "integer": false
          },
          {
            "key": "sheenRoughness",
            "min": 0.55,
            "max": 0.9,
            "integer": false
          }
        ]
      },
      {
        "id": "softness",
        "label": "Yarn softness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "fuzz",
            "min": 0.15,
            "max": 0.85,
            "integer": false
          },
          {
            "key": "fuzzLength",
            "min": 0.12,
            "max": 0.7,
            "integer": false
          },
          {
            "key": "sheen",
            "min": 0.2,
            "max": 0.55,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Thread scale",
        "group": "construction",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "definition",
        "label": "Weave definition",
        "group": "construction",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "weaveRelief",
            "min": 0.08,
            "max": 1,
            "integer": false
          },
          {
            "key": "fiberDetail",
            "min": 8,
            "max": 28,
            "integer": true
          }
        ]
      },
      {
        "id": "weaveAngle",
        "label": "Thread direction",
        "group": "construction",
        "direct": true,
        "key": "weaveAngle",
        "min": -180,
        "max": 180,
        "step": 1,
        "unit": "°",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "denim": {
    "key": "denim",
    "title": "Denim",
    "caption": "Warp-faced dyed cotton. Lighter weft yarns show through the twill.",
    "woven": true,
    "iridescent": false,
    "colors": [
      {
        "key": "warpColor",
        "label": "Warp yarn · lengthwise"
      },
      {
        "key": "weftColor",
        "label": "Weft yarn · crosswise"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Denim Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.68,
            "max": 0.95,
            "integer": false
          },
          {
            "key": "sheenRoughness",
            "min": 0.45,
            "max": 0.85,
            "integer": false
          }
        ]
      },
      {
        "id": "softness",
        "label": "Yarn softness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "fuzz",
            "min": 0.15,
            "max": 0.7,
            "integer": false
          },
          {
            "key": "fuzzLength",
            "min": 0.12,
            "max": 0.65,
            "integer": false
          },
          {
            "key": "sheen",
            "min": 0.25,
            "max": 0.6,
            "integer": false
          }
        ]
      },
      {
        "id": "denimFade",
        "label": "Indigo fade",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "denimFade",
            "min": 0,
            "max": 0.9,
            "integer": false
          }
        ]
      },
      {
        "id": "slub",
        "label": "Slub character",
        "group": "detail",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "slub",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Thread scale",
        "group": "construction",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "definition",
        "label": "Weave definition",
        "group": "construction",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "weaveRelief",
            "min": 0.08,
            "max": 1,
            "integer": false
          },
          {
            "key": "fiberDetail",
            "min": 8,
            "max": 28,
            "integer": true
          }
        ]
      },
      {
        "id": "weaveAngle",
        "label": "Thread direction",
        "group": "construction",
        "direct": true,
        "key": "weaveAngle",
        "min": -180,
        "max": 180,
        "step": 1,
        "unit": "°",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "silk": {
    "key": "silk",
    "title": "Silk / satin",
    "caption": "Long long-span yarns, directional lustre and a fine, smooth finish.",
    "woven": true,
    "iridescent": false,
    "colors": [
      {
        "key": "warpColor",
        "label": "Warp yarn · lengthwise"
      },
      {
        "key": "weftColor",
        "label": "Weft yarn · crosswise"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Silk Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.12,
            "max": 0.38,
            "integer": false
          },
          {
            "key": "sheenRoughness",
            "min": 0.18,
            "max": 0.5,
            "integer": false
          }
        ]
      },
      {
        "id": "lustre",
        "label": "Silk lustre",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "anisotropy",
            "min": 0.45,
            "max": 0.92,
            "integer": false
          },
          {
            "key": "specular",
            "min": 0.65,
            "max": 1,
            "integer": false
          },
          {
            "key": "sheen",
            "min": 0.4,
            "max": 0.9,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Thread scale",
        "group": "construction",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "definition",
        "label": "Weave definition",
        "group": "construction",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "weaveRelief",
            "min": 0.08,
            "max": 1,
            "integer": false
          },
          {
            "key": "fiberDetail",
            "min": 8,
            "max": 28,
            "integer": true
          }
        ]
      },
      {
        "id": "weaveAngle",
        "label": "Thread direction",
        "group": "construction",
        "direct": true,
        "key": "weaveAngle",
        "min": -180,
        "max": 180,
        "step": 1,
        "unit": "°",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "linen": {
    "key": "linen",
    "title": "Linen",
    "caption": "Dry, irregular yarns with restrained sheen and a crisp weave.",
    "woven": true,
    "iridescent": false,
    "colors": [
      {
        "key": "warpColor",
        "label": "Warp yarn · lengthwise"
      },
      {
        "key": "weftColor",
        "label": "Weft yarn · crosswise"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Linen Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.78,
            "max": 0.98,
            "integer": false
          },
          {
            "key": "sheenRoughness",
            "min": 0.6,
            "max": 0.95,
            "integer": false
          }
        ]
      },
      {
        "id": "softness",
        "label": "Yarn softness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "fuzz",
            "min": 0.05,
            "max": 0.45,
            "integer": false
          },
          {
            "key": "fuzzLength",
            "min": 0.08,
            "max": 0.4,
            "integer": false
          },
          {
            "key": "sheen",
            "min": 0.12,
            "max": 0.4,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Thread scale",
        "group": "construction",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "definition",
        "label": "Weave definition",
        "group": "construction",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "weaveRelief",
            "min": 0.08,
            "max": 1,
            "integer": false
          },
          {
            "key": "fiberDetail",
            "min": 8,
            "max": 28,
            "integer": true
          }
        ]
      },
      {
        "id": "weaveAngle",
        "label": "Thread direction",
        "group": "construction",
        "direct": true,
        "key": "weaveAngle",
        "min": -180,
        "max": 180,
        "step": 1,
        "unit": "°",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "wool": {
    "key": "wool",
    "title": "Wool",
    "caption": "Full-bodied yarns, a soft surface and naturally broad reflections.",
    "woven": true,
    "iridescent": false,
    "colors": [
      {
        "key": "warpColor",
        "label": "Warp yarn · lengthwise"
      },
      {
        "key": "weftColor",
        "label": "Weft yarn · crosswise"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Wool Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.75,
            "max": 0.98,
            "integer": false
          },
          {
            "key": "sheenRoughness",
            "min": 0.5,
            "max": 0.9,
            "integer": false
          }
        ]
      },
      {
        "id": "softness",
        "label": "Wool softness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "fuzz",
            "min": 0.35,
            "max": 1,
            "integer": false
          },
          {
            "key": "fuzzLength",
            "min": 0.25,
            "max": 1.4,
            "integer": false
          },
          {
            "key": "sheen",
            "min": 0.25,
            "max": 0.7,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Thread scale",
        "group": "construction",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "definition",
        "label": "Weave definition",
        "group": "construction",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "weaveRelief",
            "min": 0.08,
            "max": 1,
            "integer": false
          },
          {
            "key": "fiberDetail",
            "min": 8,
            "max": 28,
            "integer": true
          }
        ]
      },
      {
        "id": "weaveAngle",
        "label": "Thread direction",
        "group": "construction",
        "direct": true,
        "key": "weaveAngle",
        "min": -180,
        "max": 180,
        "step": 1,
        "unit": "°",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "clay": {
    "key": "clay",
    "title": "Clay",
    "caption": "Aggregate and wetness. A procedural surface approximation, not a volume simulation.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Clay body"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Clay Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.3,
            "max": 0.98,
            "integer": false
          }
        ]
      },
      {
        "id": "wetness",
        "label": "Clay wetness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "moisture",
            "min": 0,
            "max": 1,
            "integer": false
          },
          {
            "key": "coat",
            "min": 0,
            "max": 0.45,
            "integer": false
          },
          {
            "key": "coatRoughness",
            "min": 0.25,
            "max": 0.08,
            "integer": false
          }
        ]
      },
      {
        "id": "grain",
        "label": "Aggregate",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "grain",
            "min": 0.05,
            "max": 1.2,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Aggregate scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "wax": {
    "key": "wax",
    "title": "Wax",
    "caption": "Marbling and soft transmission. Real-time wrap scattering, not volumetric subsurface transport.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Wax dye"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Wax Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.15,
            "max": 0.7,
            "integer": false
          }
        ]
      },
      {
        "id": "scattering",
        "label": "Wax softness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "scattering",
            "min": 0.1,
            "max": 1,
            "integer": false
          },
          {
            "key": "translucency",
            "min": 0.03,
            "max": 0.3,
            "integer": false
          }
        ]
      },
      {
        "id": "depth",
        "label": "Body thickness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "depth",
            "min": 0.1,
            "max": 2,
            "integer": false
          }
        ]
      },
      {
        "id": "grain",
        "label": "Wax marbling",
        "group": "detail",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "grain",
            "min": 0,
            "max": 0.8,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Marble scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "skin": {
    "key": "skin",
    "title": "Skin",
    "caption": "Pigment, pores and gentle wrap scattering. An illustrative skin shader, not measured multilayer SSS.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Skin pigment"
      },
      {
        "key": "secondaryColor",
        "label": "Undertone"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Skin Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.32,
            "max": 0.78,
            "integer": false
          }
        ]
      },
      {
        "id": "scattering",
        "label": "Soft tissue response",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "scattering",
            "min": 0,
            "max": 0.85,
            "integer": false
          }
        ]
      },
      {
        "id": "freckles",
        "label": "Pigment variation",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "freckles",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "grain",
        "label": "Pore definition",
        "group": "detail",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "grain",
            "min": 0.05,
            "max": 1.2,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Pore scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "engineering": {
    "key": "engineering",
    "title": "Engineering polymer",
    "caption": "A representative molded grade, not a certification of chemical, mechanical or optical properties.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Polymer tint"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Polymer finish",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.05,
            "max": 0.88,
            "integer": false
          }
        ]
      },
      {
        "id": "grain",
        "label": "Mold texture",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "grain",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Tool texture scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "paper": {
    "key": "paper",
    "title": "Paper & heavy stock",
    "caption": "Pulp fibers, surface tooth and optional structural ribs. No printed image or texture input.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Paper stock"
      },
      {
        "key": "secondaryColor",
        "label": "Fiber tint"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Paper Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.25,
            "max": 0.98,
            "integer": false
          }
        ]
      },
      {
        "id": "grain",
        "label": "Paper tooth",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "grain",
            "min": 0.05,
            "max": 1.2,
            "integer": false
          }
        ]
      },
      {
        "id": "fiberContrast",
        "label": "Visible fibers",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "fiberContrast",
            "min": 0,
            "max": 0.7,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Fiber scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "bareMetal": {
    "key": "bareMetal",
    "title": "Uncoated metal / alloy",
    "caption": "A metallic with approximate RGB reflectance. Alloy grades are representative finishes, not measured spectral signal.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "metallic reflectance"
      }
    ],
    "controls": [
      {
        "id": "polish",
        "label": "Metal polish",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.7,
            "max": 0.045,
            "integer": false
          }
        ]
      },
      {
        "id": "grain",
        "label": "Surface tooth",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "grain",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      }
    ]
  },
  "rust": {
    "key": "rust",
    "title": "Oxidized iron",
    "caption": "Metal underneath; porous dielectric oxide above. density changes color, roughness, metalness and height.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Iron reflectance"
      },
      {
        "key": "secondaryColor",
        "label": "Oxide color"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Iron Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.22,
            "max": 0.65,
            "integer": false
          }
        ]
      },
      {
        "id": "oxidation",
        "label": "Rust density",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "oxidation",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "grain",
        "label": "Oxide crust",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "grain",
            "min": 0.1,
            "max": 1.2,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Oxide scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "solar": {
    "key": "solar",
    "title": "Photovoltaic unit",
    "caption": "Procedural cells and conductive grid beneath glass. A surface form, not an electrical simulation.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Silicon color"
      },
      {
        "key": "secondaryColor",
        "label": "Contact metal"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Cell Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.12,
            "max": 0.5,
            "integer": false
          }
        ]
      },
      {
        "id": "gloss",
        "label": "Cover glass gloss",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "coatRoughness",
            "min": 0.15,
            "max": 0.025,
            "integer": false
          }
        ]
      },
      {
        "id": "busbar",
        "label": "Busbar width",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "busbarWidth",
            "min": 0.006,
            "max": 0.04,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Cell scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "golf": {
    "key": "golf",
    "title": "Dimpled golf-ball cover",
    "caption": "Staggered recessed dimples in the normal field. Surface detail only; no displacement of the silhouette.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Cover color"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Cover Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.18,
            "max": 0.6,
            "integer": false
          }
        ]
      },
      {
        "id": "dimple",
        "label": "Dimple depth",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "dimpleDepth",
            "min": 0.002,
            "max": 0.025,
            "integer": false
          }
        ]
      },
      {
        "id": "gloss",
        "label": "Protective gloss",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "coat",
            "min": 0.15,
            "max": 0.9,
            "integer": false
          },
          {
            "key": "coatRoughness",
            "min": 0.18,
            "max": 0.045,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Dimple scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "jersey": {
    "key": "jersey",
    "title": "Jersey knit",
    "caption": "Interlocking V-shaped yarn loops, not an over/under weave. Scale follows the cloth UVs.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Yarn dye"
      },
      {
        "key": "secondaryColor",
        "label": "Melange fiber"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Jersey Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.7,
            "max": 0.97,
            "integer": false
          }
        ]
      },
      {
        "id": "softness",
        "label": "Knit softness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "fuzz",
            "min": 0.1,
            "max": 0.8,
            "integer": false
          },
          {
            "key": "sheen",
            "min": 0.2,
            "max": 0.7,
            "integer": false
          }
        ]
      },
      {
        "id": "grain",
        "label": "Loop relief",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "grain",
            "min": 0.1,
            "max": 1.2,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Stitch scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "weaveAngle",
        "label": "Stitch direction",
        "group": "detail",
        "direct": true,
        "key": "weaveAngle",
        "min": -180,
        "max": 180,
        "step": 1,
        "unit": "°",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "led": {
    "key": "led",
    "title": "LED diode array",
    "caption": "Recessed packages, domed lenses, diode dies, contacts and PCB traces. No glare or light cast on neighboring objects.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Substrate color"
      },
      {
        "key": "radianceColour",
        "label": "Emitted light"
      }
    ],
    "controls": [
      {
        "id": "brightness",
        "label": "diode brightness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "radianceStrength",
            "min": 0,
            "max": 8,
            "integer": false
          }
        ]
      },
      {
        "id": "pixel",
        "label": "diode fill",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "pixelFill",
            "min": 0.2,
            "max": 0.94,
            "integer": false
          }
        ]
      },
      {
        "id": "roughness",
        "label": "Package Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.2,
            "max": 0.65,
            "integer": false
          }
        ]
      },
      {
        "id": "lens",
        "label": "Lens dome",
        "group": "detail",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "lensDome",
            "min": 0.1,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "housing",
        "label": "Housing relief",
        "group": "detail",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "packageDepth",
            "min": 0.1,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Pixel scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "corrugated": {
    "key": "corrugated",
    "title": "Corrugated metal",
    "caption": "Metal optics reused under an axial rib field. Relief changes normals, not the smooth pipe silhouette.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "metallic reflectance"
      }
    ],
    "controls": [
      {
        "id": "polish",
        "label": "Metal polish",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.6,
            "max": 0.08,
            "integer": false
          }
        ]
      },
      {
        "id": "rib",
        "label": "Rib relief",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "ribDepth",
            "min": 0.001,
            "max": 0.04,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Rib frequency",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "tiles": {
    "key": "tiles",
    "title": "Glazed ceramic tiles",
    "caption": "Glaze on the raised tile face; matte grout in the recess. No image maps.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Glaze color"
      },
      {
        "key": "secondaryColor",
        "label": "Grout color"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Glaze Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.08,
            "max": 0.55,
            "integer": false
          }
        ]
      },
      {
        "id": "grout",
        "label": "Grout width",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "groutWidth",
            "min": 0.01,
            "max": 0.16,
            "integer": false
          }
        ]
      },
      {
        "id": "variation",
        "label": "Tile variation",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "tileVariation",
            "min": 0,
            "max": 0.5,
            "integer": false
          }
        ]
      },
      {
        "id": "relief",
        "label": "Edge relief",
        "group": "detail",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "grain",
            "min": 0.1,
            "max": 1.2,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Tile repetition",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "granite": {
    "key": "granite",
    "title": "Granite",
    "caption": "Irregular quartz, feldspar and mica grains. A representative stone, not a scanned slab.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Feldspar"
      },
      {
        "key": "secondaryColor",
        "label": "Quartz"
      },
      {
        "key": "tertiaryColor",
        "label": "Mica"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Stone Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.12,
            "max": 0.8,
            "integer": false
          }
        ]
      },
      {
        "id": "gloss",
        "label": "Stone polish",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "coat",
            "min": 0,
            "max": 0.5,
            "integer": false
          },
          {
            "key": "coatRoughness",
            "min": 0.22,
            "max": 0.055,
            "integer": false
          }
        ]
      },
      {
        "id": "grain",
        "label": "Crystal relief",
        "group": "detail",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "grain",
            "min": 0.05,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Mineral scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "marble": {
    "key": "marble",
    "title": "Marble",
    "caption": "Warped multiscale mineral veins in a polished stone grid.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Stone body"
      },
      {
        "key": "secondaryColor",
        "label": "Mineral veins"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Stone Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.08,
            "max": 0.7,
            "integer": false
          }
        ]
      },
      {
        "id": "veins",
        "label": "Vein width",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "veinWidth",
            "min": 0.006,
            "max": 0.12,
            "integer": false
          }
        ]
      },
      {
        "id": "gloss",
        "label": "Stone polish",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "coat",
            "min": 0,
            "max": 0.6,
            "integer": false
          },
          {
            "key": "coatRoughness",
            "min": 0.2,
            "max": 0.045,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Vein scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "concrete": {
    "key": "concrete",
    "title": "Concrete",
    "caption": "Cement, aggregate and sunken air voids. Board-form presets retain their construction marks.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Cement color"
      },
      {
        "key": "secondaryColor",
        "label": "Pore color"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Concrete Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.65,
            "max": 0.98,
            "integer": false
          }
        ]
      },
      {
        "id": "pores",
        "label": "Air voids",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "poreDensity",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "grain",
        "label": "Aggregate relief",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "grain",
            "min": 0.1,
            "max": 1.5,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Aggregate scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "stucco": {
    "key": "stucco",
    "title": "Lime / mineral stucco",
    "caption": "Dry plaster with raised, multiscale grain. Surface relief is generated, not sampled.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Plaster pigment"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Stucco Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.75,
            "max": 0.99,
            "integer": false
          }
        ]
      },
      {
        "id": "grain",
        "label": "Plaster relief",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "grain",
            "min": 0.1,
            "max": 1.5,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Grain scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "grassSurface": {
    "key": "grassSurface",
    "title": "Grass blade · botanical surface",
    "caption": "One complete blade surface. U crosses its width, V runs root to tip. Longitudinal ribs and fine cells, no repeated blade silhouettes.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "primary pigment"
      },
      {
        "key": "secondaryColor",
        "label": "Tip pigment"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Grass Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.4,
            "max": 0.9,
            "integer": false
          }
        ]
      },
      {
        "id": "veins",
        "label": "Rib relief",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "veinRelief",
            "min": 0,
            "max": 1.5,
            "integer": false
          }
        ]
      },
      {
        "id": "gradient",
        "label": "Tip gradient",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "colorGradient",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "plantRibs",
        "label": "Rib count",
        "group": "detail",
        "direct": true,
        "key": "plantRibs",
        "min": 3,
        "max": 20,
        "step": 1,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "cells",
        "label": "Cell relief",
        "group": "detail",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "cellRelief",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "cellScale",
        "label": "Cell frequency",
        "group": "detail",
        "direct": true,
        "key": "cellScale",
        "min": 20,
        "max": 400,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "surfaceSeed",
        "label": "Pattern seed",
        "group": "detail",
        "direct": true,
        "key": "surfaceSeed",
        "min": 0,
        "max": 9999,
        "step": 1,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "scratches": {
    "key": "scratches",
    "title": "Scratches · surface study",
    "caption": "Finite, tapered cuts with seeded lengths, widths, direction and depth. Tiny lips catch the light. The same field is available as an optional layer on metals.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Test metal"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Test surface Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.12,
            "max": 0.65,
            "integer": false
          }
        ]
      },
      {
        "id": "density",
        "label": "Scratch density",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "scratchDensity",
            "min": 0,
            "max": 12,
            "integer": false
          }
        ]
      },
      {
        "id": "length",
        "label": "Scratch length",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "scratchLength",
            "min": 0.1,
            "max": 1.65,
            "integer": false
          }
        ]
      },
      {
        "id": "width",
        "label": "Scratch width",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "scratchWidth",
            "min": 0.002,
            "max": 0.035,
            "integer": false
          }
        ]
      },
      {
        "id": "depth",
        "label": "Scratch depth",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "scratchDepth",
            "min": 0,
            "max": 0.006,
            "integer": false
          }
        ]
      },
      {
        "id": "spread",
        "label": "Direction spread",
        "group": "detail",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "scratchSpread",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "bend",
        "label": "Scratch curvature",
        "group": "detail",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "scratchBend",
            "min": 0,
            "max": 0.7,
            "integer": false
          }
        ]
      },
      {
        "id": "weaveAngle",
        "label": "Preferred direction",
        "group": "detail",
        "direct": true,
        "key": "weaveAngle",
        "min": -180,
        "max": 180,
        "step": 1,
        "unit": "°",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "scratchScale",
        "label": "Scratch field scale",
        "group": "detail",
        "direct": true,
        "key": "scratchScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "surfaceSeed",
        "label": "Pattern seed",
        "group": "detail",
        "direct": true,
        "key": "surfaceSeed",
        "min": 0,
        "max": 9999,
        "step": 1,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "petalSurface": {
    "key": "petalSurface",
    "title": "Flower petal · botanical surface",
    "caption": "V runs from the flower throat to the petal tip. Basal/tip gradient, delicate striations, epidermal cells and optional spots. No atlas or cutout.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Petal tip"
      },
      {
        "key": "secondaryColor",
        "label": "Petal primary / throat"
      },
      {
        "key": "tertiaryColor",
        "label": "Spot pigment"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Petal Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.4,
            "max": 0.85,
            "integer": false
          }
        ]
      },
      {
        "id": "gradient",
        "label": "Gradient reach",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "colorGradient",
            "min": 0.15,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "veins",
        "label": "Striation relief",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "veinRelief",
            "min": 0,
            "max": 1.5,
            "integer": false
          }
        ]
      },
      {
        "id": "spots",
        "label": "Basal speckles",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "spotDensity",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "cells",
        "label": "Cell relief",
        "group": "detail",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "cellRelief",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "cellScale",
        "label": "Cell frequency",
        "group": "detail",
        "direct": true,
        "key": "cellScale",
        "min": 20,
        "max": 400,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "surfaceSeed",
        "label": "Pattern seed",
        "group": "detail",
        "direct": true,
        "key": "surfaceSeed",
        "min": 0,
        "max": 9999,
        "step": 1,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "fruitSurface": {
    "key": "fruitSurface",
    "title": "Apple / waxed fruit skin",
    "caption": "Blush, lenticels and a waxed epidermis. U wraps around the fruit; V runs pole to pole. Full surface, not fruit silhouettes.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Surface pigment"
      },
      {
        "key": "secondaryColor",
        "label": "Secondary pigment"
      },
      {
        "key": "tertiaryColor",
        "label": "Detail pigment"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Skin Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.2,
            "max": 0.75,
            "integer": false
          }
        ]
      },
      {
        "id": "relief",
        "label": "Skin relief",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "grain",
            "min": 0,
            "max": 1.3,
            "integer": false
          }
        ]
      },
      {
        "id": "wax",
        "label": "Wax gloss",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "coat",
            "min": 0,
            "max": 0.35,
            "integer": false
          },
          {
            "key": "coatRoughness",
            "min": 0.3,
            "max": 0.12,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Pore / seed frequency",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 8,
        "max": 160,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "surfaceSeed",
        "label": "Pattern seed",
        "group": "detail",
        "direct": true,
        "key": "surfaceSeed",
        "min": 0,
        "max": 9999,
        "step": 1,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "gradient",
        "label": "Blush variation",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "colorGradient",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "spots",
        "label": "Lenticel density",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "spotDensity",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      }
    ]
  },
  "citrusSurface": {
    "key": "citrusSurface",
    "title": "Citrus peel",
    "caption": "Rounded oil-gland recesses in a finely pebbled peel. Full UV surface; U wraps around the fruit.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Peel pigment"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Skin Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.2,
            "max": 0.75,
            "integer": false
          }
        ]
      },
      {
        "id": "relief",
        "label": "Skin relief",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "grain",
            "min": 0,
            "max": 1.3,
            "integer": false
          }
        ]
      },
      {
        "id": "wax",
        "label": "Wax gloss",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "coat",
            "min": 0,
            "max": 0.35,
            "integer": false
          },
          {
            "key": "coatRoughness",
            "min": 0.3,
            "max": 0.12,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Pore / seed frequency",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 8,
        "max": 160,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "surfaceSeed",
        "label": "Pattern seed",
        "group": "detail",
        "direct": true,
        "key": "surfaceSeed",
        "min": 0,
        "max": 9999,
        "step": 1,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "berrySurface": {
    "key": "berrySurface",
    "title": "Strawberry skin",
    "caption": "Analytic seed pockets with small raised seed centers. Normal/height relief, not separate seed screenes. U wraps the fruit.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Berry pigment"
      },
      {
        "key": "secondaryColor",
        "label": "Seed pigment"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Skin Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.2,
            "max": 0.75,
            "integer": false
          }
        ]
      },
      {
        "id": "relief",
        "label": "Skin relief",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "grain",
            "min": 0,
            "max": 1.3,
            "integer": false
          }
        ]
      },
      {
        "id": "wax",
        "label": "Wax gloss",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "coat",
            "min": 0,
            "max": 0.35,
            "integer": false
          },
          {
            "key": "coatRoughness",
            "min": 0.3,
            "max": 0.12,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Pore / seed frequency",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 8,
        "max": 160,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "surfaceSeed",
        "label": "Pattern seed",
        "group": "detail",
        "direct": true,
        "key": "surfaceSeed",
        "min": 0,
        "max": 9999,
        "step": 1,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "cactusSurface": {
    "key": "cactusSurface",
    "title": "Cactus · botanical epidermis",
    "caption": "Apply to your cactus geometry. U wraps the body; V follows growth. Align rib columns to your grid; areoles are relief only, not spines.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Epidermis"
      },
      {
        "key": "secondaryColor",
        "label": "Wax glare"
      },
      {
        "key": "tertiaryColor",
        "label": "Areole / cork"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Cactus Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.3,
            "max": 0.85,
            "integer": false
          }
        ]
      },
      {
        "id": "wax",
        "label": "Wax glare",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "colorGradient",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "veins",
        "label": "Surface relief",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "veinRelief",
            "min": 0,
            "max": 1.5,
            "integer": false
          }
        ]
      },
      {
        "id": "plantRibs",
        "label": "Rib columns",
        "group": "detail",
        "direct": true,
        "key": "plantRibs",
        "min": 4,
        "max": 24,
        "step": 1,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "detailScale",
        "label": "Areole rows",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 4,
        "max": 40,
        "step": 1,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "cells",
        "label": "Cell relief",
        "group": "detail",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "cellRelief",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "cellScale",
        "label": "Cell frequency",
        "group": "detail",
        "direct": true,
        "key": "cellScale",
        "min": 20,
        "max": 400,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "surfaceSeed",
        "label": "Pattern seed",
        "group": "detail",
        "direct": true,
        "key": "surfaceSeed",
        "min": 0,
        "max": 9999,
        "step": 1,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "stemSurface": {
    "key": "stemSurface",
    "title": "Living plant stem",
    "caption": "Longitudinal fibers, young epidermis, cork pigment and lenticels. U wraps the stem; V follows its length. Full surface with no cutout.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Surface pigment"
      },
      {
        "key": "secondaryColor",
        "label": "Secondary pigment"
      },
      {
        "key": "tertiaryColor",
        "label": "Detail pigment"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Stem Roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.4,
            "max": 0.9,
            "integer": false
          }
        ]
      },
      {
        "id": "cork",
        "label": "Cork maturity",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "colorGradient",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "veins",
        "label": "Fiber relief",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "veinRelief",
            "min": 0,
            "max": 1.5,
            "integer": false
          }
        ]
      },
      {
        "id": "spots",
        "label": "Lenticel density",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "spotDensity",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Fiber frequency",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 5,
        "max": 90,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "cells",
        "label": "Cell relief",
        "group": "detail",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "cellRelief",
            "min": 0,
            "max": 1,
            "integer": false
          }
        ]
      },
      {
        "id": "cellScale",
        "label": "Cell frequency",
        "group": "detail",
        "direct": true,
        "key": "cellScale",
        "min": 20,
        "max": 400,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "surfaceSeed",
        "label": "Pattern seed",
        "group": "detail",
        "direct": true,
        "key": "surfaceSeed",
        "min": 0,
        "max": 9999,
        "step": 1,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "corrugatedZinc": {
    "key": "corrugatedZinc",
    "title": "Corrugated zinc sheet",
    "caption": "Zinc metallic with rounded ribs, spangle and optional white-oxide weathering. Normal relief only; the grid silhouette is unchanged.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Zinc reflectance"
      }
    ],
    "controls": [
      {
        "id": "polish",
        "label": "Sheet roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.72,
            "max": 0.08,
            "integer": false
          }
        ]
      },
      {
        "id": "ribDepth",
        "label": "Rib depth",
        "group": "construction",
        "direct": true,
        "key": "ribDepth",
        "min": 0,
        "max": 0.4,
        "step": 0.01,
        "unit": "scene units",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "detailScale",
        "label": "Rib frequency",
        "group": "construction",
        "direct": true,
        "key": "detailScale",
        "min": 0.1,
        "max": 20,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "weaveAngle",
        "label": "Rib direction",
        "group": "construction",
        "direct": true,
        "key": "weaveAngle",
        "min": -180,
        "max": 180,
        "step": 1,
        "unit": "°",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "sheetOxidation",
        "label": "Weathering",
        "group": "detail",
        "direct": true,
        "key": "sheetOxidation",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "sheetSpangle",
        "label": "Spangle character",
        "group": "detail",
        "direct": true,
        "key": "sheetSpangle",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "corrugatedSteel": {
    "key": "corrugatedSteel",
    "title": "Galvanised garage steel",
    "caption": "Zinc-coated IBR-style garage / cladding sheet. Choose round, box-rib or roller-door corrugation. No measured BRDF or structural certification is implied.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Zinc reflectance"
      }
    ],
    "controls": [
      {
        "id": "polish",
        "label": "Sheet roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.72,
            "max": 0.08,
            "integer": false
          }
        ]
      },
      {
        "id": "ribDepth",
        "label": "Rib depth",
        "group": "construction",
        "direct": true,
        "key": "ribDepth",
        "min": 0,
        "max": 0.4,
        "step": 0.01,
        "unit": "scene units",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "detailScale",
        "label": "Rib frequency",
        "group": "construction",
        "direct": true,
        "key": "detailScale",
        "min": 0.1,
        "max": 20,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "weaveAngle",
        "label": "Rib direction",
        "group": "construction",
        "direct": true,
        "key": "weaveAngle",
        "min": -180,
        "max": 180,
        "step": 1,
        "unit": "°",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "sheetOxidation",
        "label": "Weathering",
        "group": "detail",
        "direct": true,
        "key": "sheetOxidation",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "sheetSpangle",
        "label": "Spangle character",
        "group": "detail",
        "direct": true,
        "key": "sheetSpangle",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "sand": {
    "key": "sand",
    "title": "Mineral sand grains",
    "caption": "Every seeded grain has a size, grain face direction, roughness and dielectric reflection. Use Macro to inspect the grains. No automotive metalness or clearcoat.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Sand body color"
      },
      {
        "key": "secondaryColor",
        "label": "Pale mineral color"
      }
    ],
    "controls": [
      {
        "id": "grainSize",
        "label": "Grain size",
        "group": "grains",
        "direct": true,
        "key": "grainSize",
        "min": 0.0625,
        "max": 2,
        "step": 0.01,
        "unit": "mm",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "grainSizeVariation",
        "label": "Size variation",
        "group": "grains",
        "direct": true,
        "key": "grainSizeVariation",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "grainRoughness",
        "label": "Grain roughness",
        "group": "finish",
        "direct": true,
        "key": "grainRoughness",
        "min": 0.04,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "grainRoughnessVariation",
        "label": "Roughness variation",
        "group": "finish",
        "direct": true,
        "key": "grainRoughnessVariation",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "grainSpecular",
        "label": "Grain specular",
        "group": "finish",
        "direct": true,
        "key": "grainSpecular",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "grainSpecularVariation",
        "label": "Specular variation",
        "group": "finish",
        "direct": true,
        "key": "grainSpecularVariation",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "grainIOR",
        "label": "Mineral IOR",
        "group": "finish",
        "direct": true,
        "key": "grainIOR",
        "min": 1.3,
        "max": 2.2,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "grainRoundness",
        "label": "Grain roundness",
        "group": "grains",
        "direct": true,
        "key": "grainRoundness",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "grainTilt",
        "label": "grain face tilt",
        "group": "grains",
        "direct": true,
        "key": "grainTilt",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "grainRelief",
        "label": "Grain relief",
        "group": "grains",
        "direct": true,
        "key": "grainRelief",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "sandDensity",
        "label": "Grain density",
        "group": "grains",
        "direct": true,
        "key": "sandDensity",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "sandScale",
        "label": "Grain repetition",
        "group": "detail",
        "direct": true,
        "key": "sandScale",
        "min": 0.1,
        "max": 10,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "surfaceSeed",
        "label": "Grain seed",
        "group": "detail",
        "direct": true,
        "key": "surfaceSeed",
        "min": 0,
        "max": 100000,
        "step": 1,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "layeredSand": {
    "key": "layeredSand",
    "title": "Layered mineral sand",
    "caption": "Independent grain beds, composited top-to-bottom or exposed as sediment bands. Each bed owns its size, roughness, specular and relief; grains remain non-metallic.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Underlying bed color"
      }
    ],
    "controls": [
      {
        "id": "sandScale",
        "label": "Grain repetition",
        "group": "detail",
        "direct": true,
        "key": "sandScale",
        "min": 0.1,
        "max": 10,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "surfaceSeed",
        "label": "Grain seed",
        "group": "detail",
        "direct": true,
        "key": "surfaceSeed",
        "min": 0,
        "max": 100000,
        "step": 1,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "sandBandFrequency",
        "label": "Band repetition",
        "group": "sedimentBands",
        "direct": true,
        "key": "sandBandFrequency",
        "min": 0.1,
        "max": 10,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "sandBandWarp",
        "label": "Band waviness",
        "group": "sedimentBands",
        "direct": true,
        "key": "sandBandWarp",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "sandBandAngle",
        "label": "Band direction",
        "group": "sedimentBands",
        "direct": true,
        "key": "sandBandAngle",
        "min": -180,
        "max": 180,
        "step": 1,
        "unit": "°",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "candyCrystal": {
    "key": "candyCrystal",
    "title": "Sour sugar & rock candy",
    "caption": "Faceted sugar crystal glints over translucent candy syrup and sour dust.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Candy primary color"
      },
      {
        "key": "secondaryColor",
        "label": "Sugar crystal frost"
      },
      {
        "key": "tertiaryColor",
        "label": "Syrup interior tint"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "primary candy roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.06,
            "max": 0.55,
            "integer": false
          }
        ]
      },
      {
        "id": "grain",
        "label": "Sugar crystal density",
        "group": "detail",
        "direct": true,
        "key": "grain",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "detailScale",
        "label": "Crystal scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "coat",
        "label": "Sugar glaze coat",
        "group": "finish",
        "direct": true,
        "key": "coat",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "translucency",
        "label": "Syrup translucency",
        "group": "finish",
        "direct": true,
        "key": "translucency",
        "min": 0,
        "max": 0.95,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "scattering",
        "label": "Subsurface glow",
        "group": "finish",
        "direct": true,
        "key": "scattering",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "candySwirl": {
    "key": "candySwirl",
    "title": "Swirled ribbon candy & taffy",
    "caption": "Pulled sugar stripes and soft taffy ribbons with glaze or spun sheen.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Primary ribbon color"
      },
      {
        "key": "secondaryColor",
        "label": "Stripe / swirl color"
      },
      {
        "key": "tertiaryColor",
        "label": "Accent vein color"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Candy gloss roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.04,
            "max": 0.85,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Swirl band frequency",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "grain",
        "label": "Spun texture grain",
        "group": "detail",
        "direct": true,
        "key": "grain",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "coat",
        "label": "Lacquer sugar glaze",
        "group": "finish",
        "direct": true,
        "key": "coat",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "coatRoughness",
        "label": "Glaze polish",
        "group": "finish",
        "direct": true,
        "key": "coatRoughness",
        "min": 0.02,
        "max": 0.45,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "sheen",
        "label": "Spun sugar sheen",
        "group": "finish",
        "direct": true,
        "key": "sheen",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "translucency",
        "label": "Pull translucency",
        "group": "finish",
        "direct": true,
        "key": "translucency",
        "min": 0,
        "max": 0.65,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "candyGummy": {
    "key": "candyGummy",
    "title": "Translucent gummy & jelly",
    "caption": "Refractive gelatin interior with Beer-Lambert syrup attenuation and dewy sparkle.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Outer jelly tint"
      },
      {
        "key": "secondaryColor",
        "label": "Dust / bubble highlight"
      },
      {
        "key": "attenuationColor",
        "label": "interior syrup attenuation"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Surface wet roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.06,
            "max": 0.55,
            "integer": false
          }
        ]
      },
      {
        "id": "translucency",
        "label": "Gel transmission",
        "group": "finish",
        "direct": true,
        "key": "translucency",
        "min": 0.1,
        "max": 0.96,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "depth",
        "label": "Syrup thickness",
        "group": "finish",
        "direct": true,
        "key": "depth",
        "min": 0.1,
        "max": 2,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "grain",
        "label": "Frost / salt dusting",
        "group": "detail",
        "direct": true,
        "key": "grain",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "detailScale",
        "label": "Micro-bubble scale",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "coat",
        "label": "Wet syrup coat",
        "group": "finish",
        "direct": true,
        "key": "coat",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "scattering",
        "label": "Internal rim glow",
        "group": "finish",
        "direct": true,
        "key": "scattering",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "candyPearl": {
    "key": "candyPearl",
    "title": "Iridescent candy pearl & sprinkles",
    "caption": "Thin-film iridescent sugar coating dotted with vibrant confectionery nonpareils.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "coating glaze color"
      },
      {
        "key": "secondaryColor",
        "label": "Pearl highlight"
      },
      {
        "key": "tertiaryColor",
        "label": "Sprinkle accent"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "coating roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.04,
            "max": 0.4,
            "integer": false
          }
        ]
      },
      {
        "id": "coat",
        "label": "Hard coating glaze",
        "group": "finish",
        "direct": true,
        "key": "coat",
        "min": 0.2,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "coatRoughness",
        "label": "coating polish",
        "group": "finish",
        "direct": true,
        "key": "coatRoughness",
        "min": 0.02,
        "max": 0.25,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "iridescence",
        "label": "Pearl iridescence",
        "group": "iridescence",
        "direct": true,
        "key": "iridescence",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "filmThickness",
        "label": "Film thickness",
        "group": "iridescence",
        "direct": true,
        "key": "filmThickness",
        "min": 160,
        "max": 850,
        "step": 0.01,
        "unit": "nm",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "flakes",
        "label": "Sprinkle density",
        "group": "detail",
        "direct": true,
        "key": "flakes",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "detailScale",
        "label": "Sprinkle size",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      }
    ]
  },
  "pcb": {
    "key": "pcb",
    "title": "Printed circuit board (FR-4 & ENIG)",
    "caption": "Solder mask substrate with etched copper trace buses, drill vias, and gold bond pads.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Solder mask color"
      },
      {
        "key": "secondaryColor",
        "label": "Copper / solder traces"
      },
      {
        "key": "tertiaryColor",
        "label": "ENIG gold via rings"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Solder mask roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.12,
            "max": 0.85,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Board trace density",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "busbarWidth",
        "label": "Trace width",
        "group": "detail",
        "direct": true,
        "key": "busbarWidth",
        "min": 0.014,
        "max": 0.08,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "coat",
        "label": "LPI solder overcoat",
        "group": "finish",
        "direct": true,
        "key": "coat",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "coatRoughness",
        "label": "Overcoat polish",
        "group": "finish",
        "direct": true,
        "key": "coatRoughness",
        "min": 0.04,
        "max": 0.45,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "wafer": {
    "key": "wafer",
    "title": "Semiconductor lithography wafer",
    "caption": "Stepped monocrystalline die reticle grid with SRAM/ALU arrays and thin-film interference.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Silicon wafer body"
      },
      {
        "key": "secondaryColor",
        "label": "Dicing scribe street"
      },
      {
        "key": "tertiaryColor",
        "label": "I/O aluminum bond pads"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Polished wafer roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.02,
            "max": 0.35,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Reticle die pitch",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "iridescence",
        "label": "Thin-film diffraction",
        "group": "iridescence",
        "direct": true,
        "key": "iridescence",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "filmThickness",
        "label": "Passivation film",
        "group": "iridescence",
        "direct": true,
        "key": "filmThickness",
        "min": 140,
        "max": 820,
        "step": 0.01,
        "unit": "nm",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "coat",
        "label": "Optical passivation coat",
        "group": "finish",
        "direct": true,
        "key": "coat",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "oled": {
    "key": "oled",
    "title": "OLED display / Heat sink / Optical waveguide",
    "caption": "Technical microstructure array: RGB OLED diodes, extruded CNC fins, or fiber waveguides.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Housing / Fin alloy"
      },
      {
        "key": "secondaryColor",
        "label": "Secondary / Fiber radiate"
      },
      {
        "key": "tertiaryColor",
        "label": "Channel / Cladding"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Surface finish roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.04,
            "max": 0.72,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "Cell / Fin density",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "pixelFill",
        "label": "Active fill factor",
        "group": "detail",
        "direct": true,
        "key": "pixelFill",
        "min": 0.25,
        "max": 0.96,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "radianceStrength",
        "label": "diode intensity",
        "group": "finish",
        "direct": true,
        "key": "radianceStrength",
        "min": 0,
        "max": 6,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "grain",
        "label": "Anodized relief",
        "group": "detail",
        "direct": true,
        "key": "grain",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "coat",
        "label": "Optical resin coat",
        "group": "finish",
        "direct": true,
        "key": "coat",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "rfScreen": {
    "key": "rfScreen",
    "title": "RF shielding screen & Diffraction grating",
    "caption": "Hex laser-perforated EMI shielding foil or ruled holographic spectral diffraction optics.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "Primary metal alloy"
      },
      {
        "key": "secondaryColor",
        "label": "Aperture cavity / Highlight"
      },
      {
        "key": "tertiaryColor",
        "label": "Edge chamfer tint"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "Metallic foil roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.04,
            "max": 0.65,
            "integer": false
          }
        ]
      },
      {
        "id": "detailScale",
        "label": "grid / Grating pitch",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "pixelFill",
        "label": "Aperture open ratio",
        "group": "detail",
        "direct": true,
        "key": "pixelFill",
        "min": 0.25,
        "max": 0.9,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "iridescence",
        "label": "Grating iridescence",
        "group": "iridescence",
        "direct": true,
        "key": "iridescence",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "filmThickness",
        "label": "Optical pitch phase",
        "group": "iridescence",
        "direct": true,
        "key": "filmThickness",
        "min": 160,
        "max": 860,
        "step": 0.01,
        "unit": "nm",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  },
  "animatedVfx": {
    "key": "animatedVfx",
    "title": "Animated & VFX OpenPBR surface",
    "caption": "Live time-evolving procedural surface (proposed for C++ MaterialSpace): Derez, magma, hex shield, wet glass/asphalt, sparkle snow, caustics, mercury, and thin-film plasma.",
    "woven": false,
    "iridescent": false,
    "colors": [
      {
        "key": "color",
        "label": "primary substrate albedo"
      },
      {
        "key": "secondaryColor",
        "label": "Primary energy / accent"
      },
      {
        "key": "tertiaryColor",
        "label": "Peak interior / specular tint"
      }
    ],
    "controls": [
      {
        "id": "roughness",
        "label": "primary surface roughness",
        "group": "finish",
        "direct": false,
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": [
          {
            "key": "roughness",
            "min": 0.03,
            "max": 0.92,
            "integer": false
          }
        ]
      },
      {
        "id": "metalness",
        "label": "Metalness",
        "group": "finish",
        "direct": true,
        "key": "metalness",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "detailScale",
        "label": "Pattern / Lattice frequency",
        "group": "detail",
        "direct": true,
        "key": "detailScale",
        "min": 0.01,
        "max": 1000,
        "step": 0.01,
        "unit": "×",
        "log": true,
        "hint": "",
        "targets": []
      },
      {
        "id": "grain",
        "label": "Surface relief depth",
        "group": "detail",
        "direct": true,
        "key": "grain",
        "min": 0.05,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "animSpeed",
        "label": "Animation speed",
        "group": "detail",
        "direct": true,
        "key": "animSpeed",
        "min": 0,
        "max": 3,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "radianceStrength",
        "label": "radiance intensity",
        "group": "finish",
        "direct": true,
        "key": "radianceStrength",
        "min": 0,
        "max": 5,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "coat",
        "label": "Clearcoat weight",
        "group": "finish",
        "direct": true,
        "key": "coat",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      },
      {
        "id": "iridescence",
        "label": "Thin-film iridescence",
        "group": "iridescence",
        "direct": true,
        "key": "iridescence",
        "min": 0,
        "max": 1,
        "step": 0.01,
        "unit": "",
        "log": false,
        "hint": "",
        "targets": []
      }
    ]
  }
};

export const BasicWeaveDefinitions = [
  { id: "plain", name: "Plain · 1 over / 1 under", description: "Balanced orthogonal yarn interlace." },
  { id: "twill", name: "Twill · 2 over / 2 under", description: "Continuous diagonal yarn wale." },
  { id: "satin", name: "Satin · 5-shaft long span", description: "Extended yarn spans for a smooth, lustrous face." },
  { id: "basket", name: "Basket · 2 × 2", description: "Paired warp and weft yarns woven in groups." },
  { id: "rib", name: "Rib · warp rib", description: "Paired spans emphasize crosswise ribs." },
  { id: "herringbone", name: "Herringbone · broken twill", description: "Alternating diagonal chevrons." },
  { id: "oxford", name: "Oxford · 2 × 1 basket", description: "Paired warp yarns crossing single fillings." },
  { id: "houndstooth", name: "Houndstooth · two-tone twill", description: "Alternating light/dark yarns in broken checks." },
  { id: "denim", name: "Denim · 3 over / 1 under", description: "Indigo warp-faced twill over pale weft." },
];

export const ScratchExtraControls = [
  { id: "scratchAngle", key: "scratchAngle", label: "Scratch direction", group: "scratches", direct: true, min: -180, max: 180, step: 1, unit: "°" },
  { id: "metalScratch_density", key: "scratchDensity", label: "Scratch density", group: "scratches", direct: true, min: 0.1, max: 12, step: 0.1, unit: "×" },
  { id: "metalScratch_length", key: "scratchLength", label: "Scratch length", group: "scratches", direct: true, min: 0.15, max: 3.0, step: 0.05, unit: "m" },
  { id: "metalScratch_width", key: "scratchWidth", label: "Scratch width", group: "scratches", direct: true, min: 0.002, max: 0.04, step: 0.001, unit: "" },
  { id: "metalScratch_depth", key: "scratchDepth", label: "Scratch relief depth", group: "scratches", direct: true, min: 0.0002, max: 0.01, step: 0.0002, unit: "" },
  { id: "metalScratch_bend", key: "scratchBend", label: "Arc curvature", group: "scratches", direct: true, min: 0, max: 1, step: 0.02, unit: "" },
];

export function DefaultSandBed(Index = 1)
{
  const Swatches = [
    ["#c9b58a", "#e6d8b8"],
    ["#9c7a54", "#c4a47c"],
    ["#58534c", "#8a8379"],
    ["#d8cfc0", "#f1ece2"],
  ][(Index - 1) % 4];
  return {
    id: `bed-${Index}`,
    name: `Mineral bed ${Index}`,
    enabled: true,
    color: Swatches[0],
    secondaryColor: Swatches[1],
    size: 0.62,
    roughness: 0.6,
    roundness: 0.48,
    relief: 0.82,
    density: 1,
  };
}

export function NormalizeMaterialEntry(RawInput = {})
{
  const Src = RawInput?.Material ? RawInput.Material : (RawInput || {});
  const Mapped = {
    ...DefaultMaterialParameters,
    ...Src,
  };
  const LegacyProfileKey = Src["recipe" + "Id"];
  const LegacyRadCol = Src["emission" + "Color"];
  const LegacyRadStr = Src["emission" + "Strength"];
  const LegacyRadScale = Src["emission" + "Scale"];
  const LegacySandAmt = Src["sand" + "Coverage"];
  if (LegacyProfileKey && !Src.profileKey) Mapped.profileKey = LegacyProfileKey === ("rf" + "Mesh") ? "rfScreen" : LegacyProfileKey;
  if (LegacyRadCol && !Src.radianceColour) Mapped.radianceColour = LegacyRadCol;
  if ((LegacyRadStr !== undefined || LegacyRadScale !== undefined) && Src.radianceStrength === undefined)
  {
    Mapped.radianceStrength = Number(LegacyRadStr ?? LegacyRadScale ?? 0);
  }
  if (Src.clearcoat !== undefined && Src.coat === undefined) Mapped.coat = Number(Src.clearcoat);
  if (Src.clearcoatRoughness !== undefined && Src.coatRoughness === undefined) Mapped.coatRoughness = Number(Src.clearcoatRoughness);
  if (LegacySandAmt !== undefined && Src.sandDensity === undefined) Mapped.sandDensity = Number(LegacySandAmt);
  if (!Array.isArray(Mapped.colors) || !Mapped.colors.length) Mapped.colors = [Mapped.color || "#3b82f6"];
  if (!Array.isArray(Mapped.colorStops) || Mapped.colorStops.length !== Mapped.colors.length)
  {
    Mapped.colorStops = Mapped.colors.map((_, Idx) => Number((Idx / Math.max(1, Mapped.colors.length - 1)).toFixed(4)));
  }
  if (Mapped.surfaceCode === 38 && (!Array.isArray(Mapped.sandBeds) || !Mapped.sandBeds.length))
  {
    Mapped.sandBeds = [DefaultSandBed(1), DefaultSandBed(2)];
  }
  const Profile = MaterialProfileRegistry[Mapped.profileKey] || MaterialProfileRegistry.paint;
  if (!Src.profileTitle && Profile) Mapped.profileTitle = Profile.title;
  if (!Src.profileCaption && Profile) Mapped.profileCaption = Profile.caption;
  return Mapped;
}

export function ResolveMaterialProfile(Params = {})
{
  const Safe = NormalizeMaterialEntry(Params);
  const Found = MaterialProfileRegistry[Safe.profileKey] || MaterialProfileRegistry.paint;
  const Controls = [...(Found.controls || [])];
  if (Safe.supportsScratches && Safe.metalScratches)
  {
    for (const Sc of ScratchExtraControls)
    {
      if (!Controls.some((C) => C.id === Sc.id)) Controls.push(Sc);
    }
  }
  return {
    ...Found,
    woven: Boolean(Safe.woven || Found.woven),
    iridescent: Boolean(Safe.iridescent || Found.iridescent),
    supportsScratches: Boolean(Safe.supportsScratches),
    supportsMetalScratches: Boolean(Safe.supportsMetalScratches),
    controls: Controls,
  };
}

export function QueryProfileControlReading(Params, Control)
{
  if (!Control) return 0;
  if (Control.direct) return Number(Params[Control.key] ?? Control.min ?? 0);
  if (Number.isFinite(Params.tuning?.[Control.id]))
  {
    return Math.max(0, Math.min(1, Number(Params.tuning[Control.id])));
  }
  const Target = Control.targets?.[0];
  if (!Target) return 0.5;
  const Span = (Target.max - Target.min) || 1;
  return Math.max(0, Math.min(1, ((Number(Params[Target.key] ?? Target.min)) - Target.min) / Span));
}

export function AssignProfileControlReading(Params, Control, RawReading)
{
  const Numeric = Number(RawReading);
  if (!Number.isFinite(Numeric) || !Control) return Params;
  const Next = { ...Params, tuning: { ...(Params.tuning || {}) } };
  if (Control.direct)
  {
    const Clamped = Math.max(Control.min ?? -1e6, Math.min(Control.max ?? 1e6, Numeric));
    Next[Control.key] = Control.step === 1 ? Math.round(Clamped) : Number(Clamped.toFixed(4));
  }
  else
  {
    const Norm = Math.max(0, Math.min(1, Numeric));
    Next.tuning[Control.id] = Number(Norm.toFixed(4));
    for (const Target of (Control.targets || []))
    {
      const Mapped = Target.min + (Target.max - Target.min) * Norm;
      Next[Target.key] = Target.integer ? Math.round(Mapped) : Number(Mapped.toFixed(4));
    }
  }
  return Next;
}

export function AssignProfileColourReading(Params, ColourKey, Hex)
{
  const Next = { ...Params, [ColourKey]: Hex };
  if (Next.woven || Next.surfaceCode === 4 || Next.surfaceCode === 19)
  {
    if (ColourKey === "warpColor") Next.color = Hex;
    if ((ColourKey === "color" || ColourKey === "warpColor") && typeof Hex === "string" && /^#[0-9a-fA-F]{6}$/.test(Hex))
    {
      const R = Math.round(parseInt(Hex.slice(1, 3), 16) * 0.55 + 255 * 0.45);
      const G = Math.round(parseInt(Hex.slice(3, 5), 16) * 0.55 + 255 * 0.45);
      const B = Math.round(parseInt(Hex.slice(5, 7), 16) * 0.55 + 255 * 0.45);
      Next.sheenColor = "#" + [R, G, B].map((C) => C.toString(16).padStart(2, "0")).join("");
    }
  }
  return Next;
}

export const ProceduralSurfaceNames = {
  0: "4-Layer Cellular Metallic Flakes",
  1: "Anisotropic Timber Grain",
  2: "Directional Brushed Grain",
  3: "Micro-Cast Mineral Grain",
  4: "Interlaced Loom Textile Weave",
  5: "Woodland Multi-Stop Camouflage",
  6: "Concentric Lathe Turning Grooves",
  7: "3K Carbon Tow Twill Weave",
  8: "Polished Micro-Surface",
  9: "Moulded Polymer Micro-Grain",
  10: "Satin Micro-Beaded Finish",
  11: "Natural Hide Grain & Crease Folds",
  12: "Aggregate Concrete & Pores",
  13: "Crystalline Veined Marble",
  14: "Epidermal Pores & Melanin Scattering",
  15: "Laid Cellulose Paper Fibres",
  16: "Oxidized Patina & Verdigris Crust",
  17: "Photovoltaic Silicon Fingers & Busbars",
  18: "Hexagonal Aerodynamic Dimple Lattice",
  19: "Interlocked Knit Yarn Loops",
  20: "SMD LED Emitter Die & Gold Contacts",
  21: "Corrugated & Spangled Sheet Metal",
  22: "Glazed Ceramic Tile & Recessed Grout",
  23: "Plutonic Feldspar-Quartz Granite",
  24: "Domain-Warped Calcite Marble Veins",
  25: "Porous Limestone & Travertine Beds",
  26: "Troweled Architectural Stucco Plaster",
  27: "Dicot Leaf Blade & Venation Network",
  28: "Parallel Monocot Turf Blades",
  29: "Gouged Directional Metal Scratches",
  30: "Top-Grain Tanned Leather Hide",
  31: "Lobed Leaf Epidermis & Guard Stomata",
  32: "Parallel Ribbed Botanical Blade",
  33: "Conical Petal Papillae",
  34: "Dimpled Citrus & Achene Fruit Rind",
  35: "Succulent Cactus Ribs & Felt Areoles",
  36: "Fissured Cork Bark & Lenticels",
  37: "4-Bed Wind-Rippled Silicate Sand",
  38: "Stratified Mineral Granular Bed",
  39: "Faceted Sour Sugar Crystal Coating",
  40: "Pulled Satin Ribbon Confectionery",
  41: "Aerated Honeycomb Toffee Grid",
  42: "Glazed Nonpareil Confetti Beads",
  43: "FR-4 Solder Mask, Copper Traces & Gold Vias",
  44: "Stepped Silicon Wafer Dies & Scribe Lanes",
  45: "Subpixel / Extruded Fin / Fiber Array",
  46: "Perforated Hex RF Screen & Ruled Grating",
  47: "Voxel Derez Dissolve Grid",
  48: "Pahoehoe Basalt & Blackbody Magma Fissures",
  49: "Reactive Hexagonal Energy Barrier",
  50: "Rippled Liquid Dark Clearcoat",
  51: "Rain-Streaked Smoked Architectural Glass",
  52: "Rain-Slicked Asphalt & Specular Puddles",
  53: "Crystalline Hoarfrost & Glint Snow",
  54: "Submerged Caustic Reef Limestone",
  55: "Oscillating Liquid Mercury Chrome",
  56: "Anodized Thin-Film Interference Titanium",
  57: "Phase-Shifting Titanium-Glass HMI",
  58: "Scanning Lidar Topographic Grid",
  59: "Gerstner Deep-Water Capillary Waves",
};

export function DescribeMaterialOptics(RawParams = {})
{
  const P = NormalizeMaterialEntry(RawParams);
  const Badges = [];
  if (P.metalness >= 0.65) Badges.push("Conductor");
  else if (P.translucency >= 0.25) Badges.push("Refractive");
  else Badges.push("Dielectric");

  if (P.coat >= 0.2) Badges.push("Clearcoat");
  if (P.flakes >= 0.08) Badges.push("Flakes");
  if (P.iridescent || P.iridescence >= 0.1) Badges.push("Thin-Film");
  if (P.woven || P.sheen >= 0.15 || P.surfaceCode === 4 || P.surfaceCode === 7 || P.surfaceCode === 19) Badges.push("Woven/Sheen");
  if (P.anisotropy >= 0.12) Badges.push("Anisotropic");
  if (P.scattering >= 0.12) Badges.push("Subsurface");
  if (P.radianceStrength >= 0.05 || (P.surfaceCode >= 47 && P.surfaceCode <= 59)) Badges.push("Emissive");
  if (P.surfaceCode > 0 && P.surfaceCode !== 8 && P.surfaceCode !== 9 && P.surfaceCode !== 10)
  {
    Badges.push(`Unit #${P.surfaceCode}`);
  }
  return Badges;
}

// Convert a normalized OpenPBR material into a full Outside → Inside OpenPBR LayerStack + generators + variables
export function ConstructMaterialLayersFromParameters(Params = {})
{
  const P = NormalizeMaterialEntry(Params);
  const Slug = String(P.id || "mat").replace(/[^a-z0-9_-]/gi, "");
  const Code = Math.max(0, Math.min(59, Math.floor(Number(P.surfaceCode) || 0)));
  const Layers = [];
  const Generators = [];
  const Variables = [
    {
      Id: `var-${Slug}-col`,
      Name: `${P.name || "Surface"} Primary Colour`,
      Type: "colour",
      Reading: P.color || "#3b82f6",
      Exposed: true,
      ExposedLabel: P.woven ? "Warp / Primary Dye" : "Primary Surface Colour",
    },
    {
      Id: `var-${Slug}-sec`,
      Name: `${P.name || "Surface"} Secondary Colour`,
      Type: "colour",
      Reading: P.secondaryColor || P.color || "#93c5fd",
      Exposed: true,
      ExposedLabel: P.woven ? "Weft / Secondary Dye" : "Secondary Accent Colour",
    },
    {
      Id: `var-${Slug}-rgh`,
      Name: `${P.name || "Surface"} Roughness`,
      Type: "scalar",
      Reading: Math.round((P.roughness ?? 0.3) * 100),
      Min: 0,
      Max: 100,
      Unit: "%",
      Exposed: true,
      ExposedLabel: "Micro-Roughness",
    },
  ];

  // 1. Top Clearcoat Layer (if coat > 0.04)
  if ((P.coat ?? 0) > 0.04)
  {
    Layers.push({
      Key: `mat-${Slug}-coat`,
      Name: P.orangePeel > 0.05 ? "Clearcoat & Orange Peel" : "Dielectric Clearcoat",
      Kind: "Coat",
      Category: "Coat",
      Blend: "Normal",
      Opacity: 100,
      Visible: true,
      Locked: false,
      Parent: null,
      FillColour: "#e2e8f0",
      Channels: { coat: true, coatRoughness: true, coatIor: true, ...(P.orangePeel > 0.02 ? { coatNormal: true } : {}) },
      ChannelSpecs: {
        coat: { Source: "direct", Reading: Math.round(P.coat * 100) },
        coatRoughness: { Source: "direct", Reading: Math.round((P.coatRoughness ?? 0.08) * 100) },
        coatIor: { Source: "direct", Reading: Number((P.coatIor ?? 1.5).toFixed(2)) },
        ...(P.orangePeel > 0.02 ? { coatNormal: { Source: "direct", Reading: Math.round(P.orangePeel * 100) } } : {}),
      },
      Mask: null,
    });
  }

  // 2. Thin-Film Iridescence Layer (if iridescent or iridescence > 0.04)
  if (P.iridescent || (P.iridescence ?? 0) > 0.04 || Code === 56)
  {
    Layers.push({
      Key: `mat-${Slug}-film`,
      Name: `Thin-Film Interference (${Math.round(P.filmThickness ?? 380)} nm)`,
      Kind: "ThinFilm",
      Category: "ThinFilm",
      Blend: "Screen",
      Opacity: 100,
      Visible: true,
      Locked: false,
      Parent: null,
      FillColour: P.colors?.[0] || "#a855f7",
      Channels: { iridescence: true, iridescenceThickness: true, iridescenceIor: true },
      ChannelSpecs: {
        iridescence: { Source: "direct", Reading: Math.round(Math.max(0.35, P.iridescence || 0.75) * 100) },
        iridescenceThickness: { Source: "direct", Reading: Math.round(P.filmThickness ?? 380) },
        iridescenceIor: { Source: "direct", Reading: Number((P.iridescenceIOR ?? 1.35).toFixed(2)) },
      },
      Mask: null,
    });
  }

  // 3. Cellular Metallic Flakes Layer (if flakes > 0.02)
  if ((P.flakes ?? 0) > 0.02)
  {
    const FlakeGenId = `gen-${Slug}-flakes`;
    Generators.push({
      Id: FlakeGenId,
      Name: "Cellular Metallic Flakes",
      Procedure: "voronoi-cells",
      Scale: Math.max(4, Math.min(32, Math.round((P.flakeScale ?? 1) * 14))),
      Octaves: P.flakeLayers ?? 3,
      Contrast: 72,
      Distortion: Math.round((P.flakeTilt ?? 0.2) * 100),
      Seed: P.surfaceSeed ?? 17,
      Stops: (P.colors || [P.color]).slice(0, 5).map((Col, Idx, Arr) => ({
        Offset: Math.round((Idx / Math.max(1, Arr.length - 1)) * 100),
        Colour: Col,
      })),
    });
    Layers.push({
      Key: `mat-${Slug}-flakes`,
      Name: `Cellular Flakes (${Math.round(P.flakeSize ?? 420)} µm)`,
      Kind: "Flakes",
      Category: "Flakes",
      Blend: "Normal",
      Opacity: Math.round(Math.min(100, Math.max(18, P.flakes * 100))),
      Visible: true,
      Locked: false,
      Parent: null,
      FillColour: P.colors?.[0] || P.secondaryColor || P.color,
      Channels: { colour: true, flakeDensity: true, flakeSize: true, metallic: true, roughness: true, normal: true },
      ChannelSpecs: {
        colour: { Source: "field", GeneratorId: FlakeGenId, Reading: P.colors?.[0] || P.color },
        flakeDensity: { Source: "direct", Reading: Math.round(P.flakes * 100) },
        flakeSize: { Source: "direct", Reading: Math.min(100, Math.max(5, Math.round((P.flakeSize ?? 400) / 10))) },
        metallic: { Source: "direct", Reading: Math.round((P.flakeMetalnessMax ?? 0.95) * 100) },
        roughness: { Source: "direct", Reading: Math.round((P.flakeRoughnessMin ?? 0.14) * 100) },
        normal: { Source: "field", GeneratorId: FlakeGenId, Reading: Math.round((P.flakeTilt ?? 0.22) * 100) },
      },
      Mask: null,
    });
  }

  // 4. Woven Microfibre / Sheen Layer (if woven or sheen > 0.1)
  if (P.woven || (P.sheen ?? 0) > 0.1 || Code === 4 || Code === 7 || Code === 19)
  {
    const WeaveGenId = `gen-${Slug}-weave`;
    const IsLoom = Boolean(P.woven || Code === 4 || Code === 7 || Code === 19);
    Generators.push({
      Id: WeaveGenId,
      Name: `${(P.weavePattern || (Code === 19 ? "knit" : "twill")).toUpperCase()} Loom Draft`,
      Procedure: "weave-interlace",
      Scale: Math.max(4, Math.min(40, Math.round((P.detailScale ?? 30) / 2))),
      Octaves: 3,
      Contrast: Math.round((P.weaveRelief ?? 0.65) * 100),
      Distortion: 4,
      Seed: P.surfaceSeed ?? 17,
      Stops: [
        { Offset: 0, Colour: P.weftColor || P.secondaryColor || "#334155" },
        { Offset: 100, Colour: P.warpColor || P.color || "#94a3b8" },
      ],
    });
    Layers.push({
      Key: `mat-${Slug}-sheen`,
      Name: IsLoom ? `Woven ${P.weavePattern || (Code === 19 ? "Knit" : "Twill")} Grazing` : "Microfibre Grazing Sheen",
      Kind: "Sheen",
      Category: "Sheen",
      Blend: "Normal",
      Opacity: 100,
      Visible: true,
      Locked: false,
      Parent: null,
      FillColour: P.sheenColor || P.warpColor || P.color,
      Channels: { sheen: true, sheenColour: true, sheenRoughness: true, ...(IsLoom ? { colour: true, height: true, normal: true } : {}) },
      ChannelSpecs: {
        sheen: { Source: "direct", Reading: Math.round(Math.max(0.25, P.sheen || 0.65) * 100) },
        sheenColour: { Source: "direct", Reading: P.sheenColor || P.color },
        sheenRoughness: { Source: "direct", Reading: Math.round((P.sheenRoughness ?? 0.55) * 100) },
        ...(IsLoom ? {
          colour: { Source: "field", GeneratorId: WeaveGenId, Reading: P.warpColor || P.color },
          height: { Source: "field", GeneratorId: WeaveGenId, Reading: Math.round((P.weaveRelief ?? 0.6) * 60) },
          normal: { Source: "field", GeneratorId: WeaveGenId, Reading: Math.round((P.weaveRelief ?? 0.6) * 55) },
        } : {}),
      },
      Mask: null,
    });
  }

  // 5. Optional Directional Scratches Layer
  if (P.metalScratches || Code === 29)
  {
    const ScrGenId = `gen-${Slug}-scratches`;
    Generators.push({
      Id: ScrGenId,
      Name: "Directional Micro-Scratches",
      Procedure: "directional-scratches",
      Scale: Math.max(2, Math.round(P.scratchDensity ?? 6)),
      Octaves: 3,
      Contrast: 78,
      Distortion: Math.round((P.scratchBend ?? 0.3) * 60),
      Seed: P.surfaceSeed ?? 17,
      Stops: [{ Offset: 0, Colour: "#0f172a" }, { Offset: 100, Colour: "#f8fafc" }],
    });
    Layers.push({
      Key: `mat-${Slug}-scratches`,
      Name: "Surface Scratches",
      Kind: "Detail",
      Category: "Detail",
      Blend: "Screen",
      Opacity: 68,
      Visible: true,
      Locked: false,
      Parent: null,
      FillColour: "#cbd5e1",
      Channels: { roughness: true, height: true, metallic: true, normal: true },
      ChannelSpecs: {
        roughness: { Source: "field", GeneratorId: ScrGenId, Reading: 18 },
        height: { Source: "field", GeneratorId: ScrGenId, Reading: -24 },
        metallic: { Source: "direct", Reading: Math.round(Math.max(0.6, P.metalness || 0.85) * 100) },
        normal: { Source: "field", GeneratorId: ScrGenId, Reading: 52 },
      },
      Mask: null,
    });
  }

  // 6. Patina, Moisture & Edge Polish Weathering Layer
  if ((P.oxidation ?? 0) > 0.05 || (P.moisture ?? 0) > 0.05 || (P.wear ?? 0) > 0.08)
  {
    const WeaGenId = `gen-${Slug}-weathering`;
    Generators.push({
      Id: WeaGenId,
      Name: P.oxidation > 0.05 ? "Oxide & Verdigris Patina" : P.moisture > 0.05 ? "Damp Surface Film" : "Edge Polish Wear",
      Procedure: "perlin-fbm",
      Scale: Math.max(4, Math.min(42, Math.round((P.detailScale ?? 24) * 0.5))),
      Octaves: 4,
      Contrast: 66,
      Distortion: 24,
      Seed: (P.surfaceSeed ?? 17) + 9,
      Stops: [
        { Offset: 0, Colour: P.color || "#475569" },
        { Offset: 100, Colour: P.secondaryColor || "#5eead4" },
      ],
    });
    const WeaWeight = Math.max(P.oxidation || 0, P.moisture || 0, P.wear || 0);
    Layers.push({
      Key: `mat-${Slug}-weathering`,
      Name: P.oxidation > 0.05 ? "Oxidation & Patina Crust" : P.moisture > 0.05 ? "Surface Moisture Film" : "Contact Polish & Wear",
      Kind: "Detail",
      Category: "Detail",
      Blend: "Normal",
      Opacity: Math.round(Math.min(100, Math.max(22, WeaWeight * 100))),
      Visible: true,
      Locked: false,
      Parent: null,
      FillColour: P.secondaryColor || P.color,
      Channels: { colour: true, roughness: true, metallic: true, ao: true },
      ChannelSpecs: {
        colour: { Source: "field", GeneratorId: WeaGenId, Reading: P.secondaryColor || P.color, VariableId: `var-${Slug}-sec` },
        roughness: { Source: "field", GeneratorId: WeaGenId, Reading: Math.round((P.oxidation > 0.05 ? 0.9 : P.moisture > 0.05 ? 0.18 : (P.wornRoughness ?? 0.22)) * 100) },
        metallic: { Source: "direct", Reading: Math.round((P.oxidation > 0.05 ? 0.04 : (P.metalness ?? 0)) * 100) },
        ao: { Source: "direct", Reading: Math.round((P.aoIntensity ?? 0.92) * 100) },
      },
      Mask: {
        Enabled: true,
        Preset: P.oxidation > 0.05 ? "Cavity Occlusion" : "Edge Curvature",
        Invert: false,
        Opacity: 85,
        Blur: 8,
        Contrast: 64,
        Threshold: 48,
      },
    });
  }

  // 7. Dedicated Procedural Unit Structure Layer (for structural/architectural/engineering/botanical/sand/VFX units)
  const HasStructuralUnit =
    P.camouflage ||
    (Code >= 1 && Code <= 59 && Code !== 4 && Code !== 7 && Code !== 8 && Code !== 9 && Code !== 10 && Code !== 19 && Code !== 29);

  if (HasStructuralUnit)
  {
    const StructGenId = `gen-${Slug}-unit`;
    const UnitTitle = P.camouflage
      ? "Multi-Stop Woodland Camouflage"
      : (ProceduralSurfaceNames[Code] || `Procedural Surface Unit #${Code}`);
    const UnitEmits = Code === 20 || Code === 45 || (Code >= 47 && Code <= 59) || (P.radianceStrength ?? 0) > 0.04;
    Generators.push({
      Id: StructGenId,
      Name: UnitTitle,
      Procedure: Code >= 43 && Code <= 46 ? "bricks" : Code >= 37 && Code <= 38 ? "cells" : "noise",
      Scale: Math.max(2, Math.min(64, Math.round(P.detailScale ?? 28))),
      Octaves: 4,
      Contrast: 76,
      Warp: 22,
      Seed: P.surfaceSeed ?? 17,
      SurfaceCode: Code,
      Stops: [
        { Offset: 0, Colour: P.color || "#334155" },
        { Offset: 50, Colour: P.secondaryColor || P.colors?.[0] || "#94a3b8" },
        { Offset: 100, Colour: P.tertiaryColor || P.colors?.[1] || "#e2e8f0" },
      ],
    });
    Layers.push({
      Key: `mat-${Slug}-unit`,
      Name: UnitTitle,
      Kind: "Detail",
      Category: "Detail",
      Blend: "Normal",
      Opacity: 100,
      Visible: true,
      Locked: false,
      Parent: null,
      SurfaceCode: Code,
      FillColour: P.secondaryColor || P.colors?.[0] || P.color,
      Channels: {
        colour: true,
        roughness: true,
        metallic: true,
        normal: true,
        height: true,
        occlusion: true,
        ...(UnitEmits ? { emissive: true, emissiveIntensity: true } : {}),
      },
      ChannelSpecs: {
        colour: { Source: "field", GeneratorId: StructGenId, Reading: P.secondaryColor || P.color, VariableId: `var-${Slug}-sec` },
        roughness: { Source: "field", GeneratorId: StructGenId, Reading: Math.round((P.roughness ?? 0.35) * 100) },
        metallic: { Source: "field", GeneratorId: StructGenId, Reading: Math.round((Code === 17 || Code === 43 || Code === 44 ? 0.88 : (P.metalness ?? 0)) * 100) },
        normal: { Source: "field", GeneratorId: StructGenId, Reading: Math.round((P.reliefHeight ?? 0.65) * 100) },
        height: { Source: "field", GeneratorId: StructGenId, Reading: Math.round((P.depth ?? 0.35) * 100) },
        occlusion: { Source: "direct", Reading: Math.round((P.aoIntensity ?? 1.0) * 100) },
        ...(UnitEmits ? {
          emissive: { Source: "field", GeneratorId: StructGenId, Reading: P.radianceColour || P.tertiaryColor || "#38bdf8" },
          emissiveIntensity: { Source: "direct", Reading: Math.round(Math.max(0.8, P.radianceStrength || 1.25) * 20) },
        } : {}),
      },
      Mask: null,
    });
  }

  // 8. Primary Surface Scattering Body Layer (always anchored at bottom of Outside -> Inside stack)
  const BodyChannels = {
    colour: true,
    roughness: true,
    metallic: true,
    specular: true,
    ior: true,
    normal: true,
    ao: true,
    ...(P.anisotropy > 0.04 ? { anisotropy: true, anisotropyAngle: true } : {}),
    ...(P.translucency > 0.03 || P.scattering > 0.03 ? { transmission: true, subsurface: true, subsurfaceColour: true } : {}),
    ...(P.radianceStrength > 0.02 ? { emissive: true, emissiveStrength: true } : {}),
  };

  Layers.push({
    Key: `mat-${Slug}-body`,
    Name: `${P.name || "Primary"} Body`,
    Kind: (P.translucency > 0.25) ? "Volume" : "Surface",
    Category: (P.translucency > 0.25) ? "Volume" : "Surface",
    Blend: "Normal",
    Opacity: 100,
    Visible: true,
    Locked: false,
    Parent: null,
    FillColour: P.color || "#3b82f6",
    Channels: BodyChannels,
    ChannelSpecs: {
      colour: { Source: "direct", Reading: P.color || "#3b82f6", VariableId: `var-${Slug}-col` },
      roughness: { Source: "direct", Reading: Math.round((P.roughness ?? 0.3) * 100), VariableId: `var-${Slug}-rgh` },
      metallic: { Source: "direct", Reading: Math.round((P.metalness ?? 0) * 100) },
      specular: { Source: "direct", Reading: Math.round((P.specular ?? 1) * 100) },
      ior: { Source: "direct", Reading: Number((P.ior ?? 1.5).toFixed(2)) },
      normal: { Source: "direct", Reading: Math.round((P.reliefHeight ?? 0.5) * 100) },
      ao: { Source: "direct", Reading: Math.round((P.aoIntensity ?? 1.0) * 100) },
      ...(P.anisotropy > 0.04 ? {
        anisotropy: { Source: "direct", Reading: Math.round(P.anisotropy * 100) },
        anisotropyAngle: { Source: "direct", Reading: Math.round(P.anisotropyRotation ?? 0) },
      } : {}),
      ...(P.translucency > 0.03 || P.scattering > 0.03 ? {
        transmission: { Source: "direct", Reading: Math.round((P.translucency ?? 0) * 100) },
        subsurface: { Source: "direct", Reading: Math.round(Math.max(P.scattering ?? 0, P.translucency * 0.5) * 100) },
        subsurfaceColour: { Source: "direct", Reading: P.attenuationColor || P.secondaryColor || P.color },
      } : {}),
      ...(P.radianceStrength > 0.02 ? {
        emissive: { Source: "direct", Reading: P.radianceColour || "#60a5fa" },
        emissiveStrength: { Source: "direct", Reading: Number((P.radianceStrength ?? 1).toFixed(2)) },
      } : {}),
    },
    Mask: null,
  });

  return { Layers, Generators, Variables };
}

// ============================================================================
// Bidirectional PBR LayerStack -> Compiled Shader Uniforms Evaluator
// ============================================================================
function ParseHexRgb(Hex, Fallback = [0.5, 0.5, 0.5])
{
  const Clean = String(Hex || "").trim().replace(/^#/, "");
  if (Clean.length === 3)
  {
    const R = parseInt(Clean[0] + Clean[0], 16);
    const G = parseInt(Clean[1] + Clean[1], 16);
    const B = parseInt(Clean[2] + Clean[2], 16);
    if (!Number.isNaN(R + G + B)) return [R / 255, G / 255, B / 255];
  }
  if (Clean.length >= 6)
  {
    const R = parseInt(Clean.slice(0, 2), 16);
    const G = parseInt(Clean.slice(2, 4), 16);
    const B = parseInt(Clean.slice(4, 6), 16);
    if (!Number.isNaN(R + G + B)) return [R / 255, G / 255, B / 255];
  }
  return Fallback;
}

function FormatRgbHex([R, G, B])
{
  const Byte = (V) => Math.max(0, Math.min(255, Math.round(V * 255))).toString(16).padStart(2, "0");
  return `#${Byte(R)}${Byte(G)}${Byte(B)}`;
}

function BlendRgbMode(Dst, Src, Mode, Weight)
{
  const W = Math.max(0, Math.min(1, Weight));
  let Out = Src;
  if (Mode === "Multiply") Out = [Dst[0] * Src[0], Dst[1] * Src[1], Dst[2] * Src[2]];
  else if (Mode === "Screen") Out = [1 - (1 - Dst[0]) * (1 - Src[0]), 1 - (1 - Dst[1]) * (1 - Src[1]), 1 - (1 - Dst[2]) * (1 - Src[2])];
  else if (Mode === "Add") Out = [Math.min(1, Dst[0] + Src[0]), Math.min(1, Dst[1] + Src[1]), Math.min(1, Dst[2] + Src[2])];
  else if (Mode === "Overlay")
  {
    Out = Dst.map((D, I) => (D < 0.5 ? 2 * D * Src[I] : 1 - 2 * (1 - D) * (1 - Src[I])));
  }
  return [
    Dst[0] + (Out[0] - Dst[0]) * W,
    Dst[1] + (Out[1] - Dst[1]) * W,
    Dst[2] + (Out[2] - Dst[2]) * W,
  ];
}

export function CompilePbrLayerStackToParameters(BaseParams = {}, Layers = [], Generators = [], Variables = [])
{
  const Base = NormalizeMaterialEntry(BaseParams);
  if (!Array.isArray(Layers) || Layers.length === 0)
  {
    return { ...Base, compiledLayerCount: 0, totalLayerCount: 0 };
  }

  const VarMap = new Map((Variables || []).map((V) => [V.Id, V.Reading !== undefined ? V.Reading : V.Value]));
  const GenMap = new Map((Generators || []).map((G) => [G.Id, G]));
  const GroupMap = new Map(Layers.filter((L) => L.Kind === "Folder" || L.Kind === "Group").map((L) => [L.Key, L]));

  const IsLayerActive = (L) =>
  {
    if (!L || L.Visible === false || L.Kind === "Folder" || L.Kind === "Group") return false;
    let CurParent = L.Parent ? GroupMap.get(L.Parent) : null;
    const Seen = new Set();
    while (CurParent && !Seen.has(CurParent.Key))
    {
      Seen.add(CurParent.Key);
      if (CurParent.Visible === false) return false;
      CurParent = CurParent.Parent ? GroupMap.get(CurParent.Parent) : null;
    }
    return true;
  };

  const ResolveReading = (Layer, ChKey) =>
  {
    const Spec = Layer.ChannelSpecs?.[ChKey];
    if (!Spec) return undefined;
    if ((Spec.Source === "variable" || Spec.VariableId) && Spec.Source === "variable" && VarMap.has(Spec.VariableId))
    {
      return VarMap.get(Spec.VariableId);
    }
    return Spec.Reading;
  };

  const Compiled = {
    ...Base,
    coat: 0,
    flakes: 0,
    iridescence: 0,
    iridescent: false,
    sheen: 0,
    woven: false,
    metalScratches: false,
    translucency: 0,
    scattering: 0,
    radianceStrength: 0,
  };

  let BaseRgb = ParseHexRgb(Base.color, [0.23, 0.51, 0.96]);
  let SecRgb = ParseHexRgb(Base.secondaryColor || Base.color, BaseRgb);
  let Rough = Base.roughness ?? 0.3;
  let Metal = Base.metalness ?? 0.0;
  let HasUnitLayer = false;
  let HasDefinedUnit = false;
  let ActiveCount = 0;

  for (let Idx = Layers.length - 1; Idx >= 0; Idx--)
  {
    const L = Layers[Idx];
    if (L?.SurfaceCode !== undefined || String(L?.Key || "").endsWith("-unit"))
    {
      HasDefinedUnit = true;
    }
    if (!IsLayerActive(L)) continue;
    ActiveCount++;

    let ParentOpacity = 1;
    if (L.Parent && GroupMap.has(L.Parent))
    {
      ParentOpacity = Math.max(0, Math.min(1, (GroupMap.get(L.Parent).Opacity ?? 100) / 100));
    }
    const MaskWeight = L.Mask?.Enabled ? Math.max(0.15, Math.min(1, (L.Mask.Opacity ?? 100) / 100)) * 0.72 : 1;
    const W = Math.max(0, Math.min(1, ((L.Opacity ?? 100) / 100) * ParentOpacity * MaskWeight));
    if (W <= 0.001) continue;

    const Ch = L.Channels || {};
    const Cat = L.Category || L.Kind || "Surface";

    if (L.SurfaceCode !== undefined || String(L.Key || "").endsWith("-unit"))
    {
      HasUnitLayer = true;
      if (L.SurfaceCode !== undefined) Compiled.surfaceCode = L.SurfaceCode;
      if (L.MergedParameters)
      {
        Object.assign(Compiled, {
          surfaceCode: L.MergedParameters.surfaceCode ?? Compiled.surfaceCode,
          detailScale: L.MergedParameters.detailScale ?? Compiled.detailScale,
          colors: L.MergedParameters.colors || Compiled.colors,
          panelMode: L.MergedParameters.panelMode ?? Compiled.panelMode,
          groutWidth: L.MergedParameters.groutWidth ?? Compiled.groutWidth,
          tileStagger: L.MergedParameters.tileStagger ?? Compiled.tileStagger,
        });
      }
    }

    if (Cat === "Surface" || Cat === "Volume" || (Cat === "Detail" && !String(L.Key || "").endsWith("-unit")))
    {
      if (Ch.colour)
      {
        const ColHex = ResolveReading(L, "colour") || L.FillColour;
        if (typeof ColHex === "string" && ColHex.startsWith("#"))
        {
          BaseRgb = BlendRgbMode(BaseRgb, ParseHexRgb(ColHex, BaseRgb), L.Blend || "Normal", W);
        }
      }
      if (Ch.roughness)
      {
        const R = Number(ResolveReading(L, "roughness"));
        if (Number.isFinite(R))
        {
          const NormR = R > 1 ? R / 100 : R;
          Rough = Rough + (NormR - Rough) * W;
        }
      }
      if (Ch.metallic)
      {
        const M = Number(ResolveReading(L, "metallic"));
        if (Number.isFinite(M))
        {
          const NormM = M > 1 ? M / 100 : M;
          Metal = Metal + (NormM - Metal) * W;
        }
      }
      if (Ch.ior)
      {
        const IorVal = Number(ResolveReading(L, "ior"));
        if (Number.isFinite(IorVal) && IorVal >= 1) Compiled.ior = IorVal;
      }
      if (Ch.specular)
      {
        const SpecVal = Number(ResolveReading(L, "specular"));
        if (Number.isFinite(SpecVal)) Compiled.specular = SpecVal > 1 ? SpecVal / 100 : SpecVal;
      }
      if (Ch.anisotropy)
      {
        const AnisoVal = Number(ResolveReading(L, "anisotropy"));
        if (Number.isFinite(AnisoVal)) Compiled.anisotropy = Math.max(Compiled.anisotropy, (AnisoVal > 1 ? AnisoVal / 100 : AnisoVal) * W);
      }
      if (Ch.anisotropyAngle)
      {
        const Ang = Number(ResolveReading(L, "anisotropyAngle"));
        if (Number.isFinite(Ang)) Compiled.anisotropyRotation = Ang;
      }
      if (String(L.Key || "").includes("scratches"))
      {
        Compiled.metalScratches = true;
      }
    }
    else if (String(L.Key || "").endsWith("-unit"))
    {
      if (Ch.colour)
      {
        const ColHex = ResolveReading(L, "colour") || L.FillColour;
        if (typeof ColHex === "string" && ColHex.startsWith("#"))
        {
          SecRgb = BlendRgbMode(SecRgb, ParseHexRgb(ColHex, SecRgb), L.Blend || "Normal", W);
        }
      }
      const Spec = L.ChannelSpecs?.colour;
      if (Spec?.GeneratorId && GenMap.has(Spec.GeneratorId))
      {
        const Gen = GenMap.get(Spec.GeneratorId);
        if (Number.isFinite(Gen.Scale) && Gen.Scale > 0)
        {
          Compiled.detailScale = Gen.Scale;
        }
      }
    }

    if (Cat === "Coat" || Ch.coat)
    {
      const CoatVal = Number(ResolveReading(L, "coat") ?? 100);
      Compiled.coat = Math.min(1, Compiled.coat + ((CoatVal > 1 ? CoatVal / 100 : CoatVal) * W));
      const Cr = Number(ResolveReading(L, "coatRoughness"));
      if (Number.isFinite(Cr)) Compiled.coatRoughness = Cr > 1 ? Cr / 100 : Cr;
      const Ci = Number(ResolveReading(L, "coatIor"));
      if (Number.isFinite(Ci) && Ci >= 1) Compiled.coatIor = Ci;
      const Peel = Number(ResolveReading(L, "coatNormal") ?? ResolveReading(L, "orangePeel"));
      if (Number.isFinite(Peel)) Compiled.orangePeel = (Peel > 1 ? Peel / 100 : Peel) * W;
    }

    if (Cat === "ThinFilm" || Ch.iridescence)
    {
      const Iri = Number(ResolveReading(L, "iridescence") ?? 85);
      Compiled.iridescence = Math.min(1, Compiled.iridescence + ((Iri > 1 ? Iri / 100 : Iri) * W));
      Compiled.iridescent = Compiled.iridescence > 0.05;
      const Nm = Number(ResolveReading(L, "iridescenceThickness") ?? ResolveReading(L, "filmThickness"));
      if (Number.isFinite(Nm) && Nm > 10) Compiled.filmThickness = Nm;
      const Ior = Number(ResolveReading(L, "iridescenceIor"));
      if (Number.isFinite(Ior) && Ior >= 1) Compiled.iridescenceIOR = Ior;
    }

    if (Cat === "Flakes" || Ch.flakeDensity)
    {
      const Dens = Number(ResolveReading(L, "flakeDensity") ?? 45);
      Compiled.flakes = Math.min(1, Compiled.flakes + ((Dens > 1 ? Dens / 100 : Dens) * W));
      const Sz = Number(ResolveReading(L, "flakeSize"));
      if (Number.isFinite(Sz) && Sz > 0) Compiled.flakeSize = Sz <= 100 ? Sz * 10 : Sz;
      const ColHex = ResolveReading(L, "colour") || L.FillColour;
      if (typeof ColHex === "string" && ColHex.startsWith("#"))
      {
        Compiled.colors = [ColHex, ...(Base.colors || []).slice(1)];
      }
    }

    if (Cat === "Sheen" || Ch.sheen)
    {
      const Sh = Number(ResolveReading(L, "sheen") ?? 55);
      Compiled.sheen = Math.min(1, Compiled.sheen + ((Sh > 1 ? Sh / 100 : Sh) * W));
      const ShCol = ResolveReading(L, "sheenColour") || L.FillColour;
      if (typeof ShCol === "string" && ShCol.startsWith("#")) Compiled.sheenColor = ShCol;
      const ShR = Number(ResolveReading(L, "sheenRoughness"));
      if (Number.isFinite(ShR)) Compiled.sheenRoughness = ShR > 1 ? ShR / 100 : ShR;
      if (Ch.height || Ch.colour)
      {
        Compiled.woven = Boolean(Base.woven || Base.surfaceCode === 4 || Base.surfaceCode === 7);
        const WarpHex = ResolveReading(L, "colour");
        if (typeof WarpHex === "string" && WarpHex.startsWith("#")) Compiled.warpColor = WarpHex;
      }
    }

    if (Ch.transmission || Ch.subsurface)
    {
      const Tr = Number(ResolveReading(L, "transmission"));
      if (Number.isFinite(Tr)) Compiled.translucency = Math.min(1, Math.max(Compiled.translucency, (Tr > 1 ? Tr / 100 : Tr) * W));
      const Sub = Number(ResolveReading(L, "subsurface"));
      if (Number.isFinite(Sub)) Compiled.scattering = Math.min(1, Math.max(Compiled.scattering, (Sub > 1 ? Sub / 100 : Sub) * W));
      const Att = ResolveReading(L, "subsurfaceColour") || L.FillColour;
      if (typeof Att === "string" && Att.startsWith("#")) Compiled.attenuationColor = Att;
    }

    if (Ch.emissive || Ch.emissiveStrength)
    {
      const EmCol = ResolveReading(L, "emissive");
      if (typeof EmCol === "string" && EmCol.startsWith("#")) Compiled.radianceColour = EmCol;
      const EmStr = Number(ResolveReading(L, "emissiveStrength") ?? 1);
      if (Number.isFinite(EmStr)) Compiled.radianceStrength = Math.max(Compiled.radianceStrength, EmStr * W);
    }
  }

  if (HasDefinedUnit && !HasUnitLayer && Compiled.flakes <= 0.02 && !Compiled.woven)
  {
    Compiled.surfaceCode = 8;
    Compiled.camouflage = false;
  }
  else if (Compiled.flakes > 0.04 && Compiled.surfaceCode === 8)
  {
    Compiled.surfaceCode = 0;
  }

  Compiled.color = FormatRgbHex(BaseRgb);
  Compiled.secondaryColor = FormatRgbHex(SecRgb);
  Compiled.roughness = Number(Math.max(0.02, Math.min(1, Rough)).toFixed(3));
  Compiled.metalness = Number(Math.max(0, Math.min(1, Metal)).toFixed(3));
  Compiled.compiledLayerCount = ActiveCount;
  Compiled.totalLayerCount = Layers.filter((L) => L.Kind !== "Folder" && L.Kind !== "Group").length;
  return Compiled;
}

// ============================================================================
// Portable Full OpenPBR LayerStack Package (Copy / Paste / +Add Merge / Paint)
// ============================================================================
export function CreatePbrLayerStackPackage(RawParams = {}, ExistingLayers = null, ExistingGenerators = null, ExistingVariables = null)
{
  const Normalized = NormalizeMaterialEntry(RawParams);
  const Synthesized = (Array.isArray(ExistingLayers) && ExistingLayers.length > 0)
    ? {
      Layers: JSON.parse(JSON.stringify(ExistingLayers)),
      Generators: JSON.parse(JSON.stringify(ExistingGenerators || [])),
      Variables: JSON.parse(JSON.stringify(ExistingVariables || [])),
    }
    : ConstructMaterialLayersFromParameters(Normalized);

  const ActiveChannels = new Set();
  for (const L of Synthesized.Layers)
  {
    for (const [Ch, On] of Object.entries(L.Channels || {}))
    {
      if (On) ActiveChannels.add(Ch);
    }
  }

  return {
    Schema: "openpbr-layerstack-v1",
    SourceId: Normalized.id,
    SourceName: Normalized.name,
    Category: Normalized.category,
    Profile: Normalized.profileKey,
    SurfaceCode: Normalized.surfaceCode,
    Parameters: Normalized,
    Layers: Synthesized.Layers,
    Generators: Synthesized.Generators,
    Variables: Synthesized.Variables,
    LayerCount: Synthesized.Layers.filter((L) => L.Kind !== "Folder" && L.Kind !== "Group").length,
    ChannelList: Array.from(ActiveChannels),
    Timestamp: Date.now(),
  };
}

export function MergePbrLayerStackPackage(Target = {}, Package = {}, Options = {})
{
  if (!Package || !Array.isArray(Package.Layers)) return Target;
  const Stamp = Math.random().toString(36).slice(2, 7);
  const Prefix = `stk-${Stamp}`;
  const GroupKey = `${Prefix}-grp`;
  const WrapInGroup = Options.AsFolderGroup !== false;
  const GroupOpacity = Options.BlendOpacity ?? 100;

  const GenIdMap = new Map();
  const RemappedGens = (Package.Generators || []).map((G) =>
  {
    const NextId = `${Prefix}-${G.Id}`;
    GenIdMap.set(G.Id, NextId);
    return { ...JSON.parse(JSON.stringify(G)), Id: NextId, Name: `${Package.SourceName} · ${G.Name}` };
  });

  const VarIdMap = new Map();
  const RemappedVars = (Package.Variables || []).map((V) =>
  {
    const NextId = `${Prefix}-${V.Id}`;
    VarIdMap.set(V.Id, NextId);
    return { ...JSON.parse(JSON.stringify(V)), Id: NextId, Name: `${Package.SourceName} · ${V.Name}` };
  });

  const KeyMap = new Map();
  for (const L of Package.Layers) KeyMap.set(L.Key, `${Prefix}-${L.Key}`);

  const RemappedLayers = Package.Layers.map((Orig) =>
  {
    const Copy = JSON.parse(JSON.stringify(Orig));
    Copy.Key = KeyMap.get(Orig.Key);
    Copy.Parent = Orig.Parent && KeyMap.has(Orig.Parent)
      ? KeyMap.get(Orig.Parent)
      : (WrapInGroup ? GroupKey : null);
    if (Copy.Key.endsWith("-unit"))
    {
      Copy.MergedParameters = Package.Parameters;
    }
    if (Copy.ChannelSpecs)
    {
      for (const Spec of Object.values(Copy.ChannelSpecs))
      {
        if (Spec.GeneratorId && GenIdMap.has(Spec.GeneratorId)) Spec.GeneratorId = GenIdMap.get(Spec.GeneratorId);
        if (Spec.VariableId && VarIdMap.has(Spec.VariableId)) Spec.VariableId = VarIdMap.get(Spec.VariableId);
      }
    }
    return Copy;
  });

  const GroupHeader = WrapInGroup ? [{
    Key: GroupKey,
    Name: `${Package.SourceName} (PBR Stack)`,
    Kind: "Folder",
    Category: "Folder",
    Blend: "Normal",
    Opacity: GroupOpacity,
    Visible: true,
    Locked: false,
    Expanded: true,
    Parent: null,
    Channels: {},
  }] : [];

  return {
    Layers: [...GroupHeader, ...RemappedLayers, ...(Target.Layers || [])],
    Generators: [...RemappedGens, ...(Target.Generators || [])],
    Variables: [...RemappedVars, ...(Target.Variables || [])],
  };
}

export function ConvertPbrLayerStackToPaintLayers(Package = {}, StartingNumber = 10)
{
  if (!Package || !Array.isArray(Package.Layers)) return [];
  const P = NormalizeMaterialEntry(Package.Parameters || {});
  const Stamp = Math.random().toString(36).slice(2, 6);
  const GroupKey = `pl-pbrgrp-${Stamp}`;
  let Seq = StartingNumber;

  const GroupRow = {
    Key: GroupKey,
    Name: `${Package.SourceName || P.name} · PBR Stack`,
    Kind: "Folder",
    Blend: "Normal",
    Opacity: 100,
    Visible: true,
    Locked: false,
    Expanded: true,
    Parent: null,
    Channels: { colour: true, roughness: true, metallic: true, normal: true, height: true, ao: true },
  };

  const ChildRows = Package.Layers
    .filter((L) => L.Kind !== "Folder" && L.Kind !== "Group")
    .map((L) =>
    {
      Seq += 1;
      const Ch = L.Channels || {};
      const Specs = L.ChannelSpecs || {};
      const HasGen = Object.values(Specs).some((S) => S?.Source === "field");
      const ColVal = typeof Specs.colour?.Reading === "string"
        ? Specs.colour.Reading
        : (typeof Specs.sheenColour?.Reading === "string" ? Specs.sheenColour.Reading : (L.FillColour || P.color));
      const RoughVal = Number.isFinite(Number(Specs.roughness?.Reading))
        ? Number(Specs.roughness.Reading)
        : (Number.isFinite(Number(Specs.coatRoughness?.Reading)) ? Number(Specs.coatRoughness.Reading) : Math.round((P.roughness ?? 0.3) * 100));
      const MetalVal = Number.isFinite(Number(Specs.metallic?.Reading))
        ? Number(Specs.metallic.Reading)
        : Math.round((P.metalness ?? 0) * 100);
      const HeightVal = Number.isFinite(Number(Specs.height?.Reading))
        ? Math.max(0, Math.min(100, 50 + Math.round(Number(Specs.height.Reading) * 0.5)))
        : 50;
      const NormalVal = Number.isFinite(Number(Specs.normal?.Reading))
        ? Math.max(0, Math.min(100, Number(Specs.normal.Reading)))
        : Math.round((P.reliefHeight ?? 0.5) * 100);

      return {
        Key: `pl-pbr-${Stamp}-${Seq}`,
        Name: L.Name,
        Kind: HasGen ? "Procedural" : "Fill",
        Blend: L.Blend || "Normal",
        Opacity: L.Opacity ?? 100,
        Visible: L.Visible !== false,
        Locked: false,
        Parent: GroupKey,
        FillColour: ColVal,
        ProceduralPreset: HasGen ? (ProceduralSurfaceNames[P.surfaceCode] || L.Name) : undefined,
        SourceMaterialId: P.id,
        Channels: {
          colour: Boolean(Ch.colour || Ch.sheenColour || Ch.subsurfaceColour),
          roughness: Boolean(Ch.roughness || Ch.coatRoughness || Ch.sheenRoughness),
          metallic: Boolean(Ch.metallic || Ch.flakeDensity),
          normal: Boolean(Ch.normal || Ch.coatNormal),
          height: Boolean(Ch.height),
          ao: Boolean(Ch.ao),
          emissive: Boolean(Ch.emissive),
          coat: Boolean(Ch.coat),
          coatRoughness: Boolean(Ch.coatRoughness),
          opacity: true,
        },
        ChannelValues: {
          colour: ColVal,
          roughness: RoughVal,
          metallic: MetalVal,
          normal: NormalVal,
          height: HeightVal,
          ao: Number(Specs.ao?.Reading ?? 100),
          emissive: typeof Specs.emissive?.Reading === "string" ? Specs.emissive.Reading : (P.radianceColour || "#000000"),
          coat: Number(Specs.coat?.Reading ?? Math.round((P.coat ?? 0) * 100)),
          coatRoughness: Number(Specs.coatRoughness?.Reading ?? Math.round((P.coatRoughness ?? 0.08) * 100)),
          opacity: L.Opacity ?? 100,
        },
        Mask: L.Mask ? { ...L.Mask } : null,
      };
    });

  return [GroupRow, ...ChildRows];
}

// Compiled Procedural ShaderBall + Pedestal PNG preview URL (replaces flat SVG circles)
export function ConstructMaterialSphereSvgUrl(RawParams = {}, Size = 72)
{
  const P = NormalizeMaterialEntry(RawParams);
  return BakeCpuCompiledShaderBallPngUrl(P, Size);
}

export function ExportMaterialToml(Params = {}, SlotName = "Material", PieceName = "Surface")
{
  const P = NormalizeMaterialEntry(Params);
  return [
    `# OpenPBR Modular Material Specification`,
    `[Header]`,
    `Format = "Frontier.MaterialSpace.v2"`,
    `Slot = "${SlotName}"`,
    `Piece = "${PieceName}"`,
    `Id = "${P.id || "custom-material"}"`,
    `Name = "${P.name || SlotName}"`,
    `Category = "${P.category || "Paint"}"`,
    `Profile = "${P.profileKey || "paint"}"`,
    `UnitCode = ${P.surfaceCode ?? 0}`,
    ``,
    `[Surface]`,
    `Colour = "${P.color}"`,
    `SecondaryColour = "${P.secondaryColor}"`,
    `Roughness = ${P.roughness}`,
    `Metallic = ${P.metalness}`,
    `Specular = ${P.specular}`,
    `IOR = ${P.ior}`,
    `Anisotropy = ${P.anisotropy}`,
    ``,
    `[Coating]`,
    `Clearcoat = ${P.coat}`,
    `ClearcoatRoughness = ${P.coatRoughness}`,
    `ClearcoatIOR = ${P.coatIor}`,
    `OrangePeel = ${P.orangePeel}`,
    ``,
    `[Procedural]`,
    `Flakes = ${P.flakes}`,
    `FlakeSizeUm = ${P.flakeSize}`,
    `WeavePattern = "${P.weavePattern}"`,
    `Iridescence = ${P.iridescence}`,
    `FilmThicknessNm = ${P.filmThickness}`,
    `Translucency = ${P.translucency}`,
    `RadianceStrength = ${P.radianceStrength}`,
  ].join("\n");
}
