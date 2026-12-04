# Shipwrecks — Underwater Level 1 (Ultra-Realistic Shipwreck Assets)

Ultra-realistic shipwreck ships for the **Level 1 underwater level**. Each model is a real, named
shipwreck modelled at **real-world scale (1 glTF unit = 1 m)**, lying on the seabed as it exists today
(broken, rusted, half-buried, capsized or scattered debris field).

## Source

**[Offlined Sea 3D Models](https://github.com/Aruvaro-Chulvi/OfflinedSea3DModels)** by Álvaro C. Chulvi.
Every model is **CC BY 4.0** (free for commercial use). CC BY 4.0 requires attribution — credit the
authors below, link the licence and note any changes. The catalog is CC0 1.0.

- Repository: <https://github.com/Aruvaro-Chulvi/OfflinedSea3DModels>
- Licence: <https://creativecommons.org/licenses/by/4.0/>

## Licence & Attribution Requirements

All models are by **Álvaro C. Chulvi** unless the `meta.json` in each source folder states otherwise.
When shipping the level, include this credit block:

> 3D shipwreck models by **Álvaro C. Chulvi**, from *Offlined Sea 3D Models*
> (https://github.com/Aruvaro-Chulvi/OfflinedSea3DModels), CC BY 4.0
> (https://creativecommons.org/licenses/by/4.0/).

## Layout

| Folder | Contents |
| --- | --- |
| `OldShips/` | Sailing-era / early steam wrecks — galleons, frigates, barques, steamers |
| `ModernShips/` | Steel-era wrecks — ocean liners, battleships, cargo ships, tankers, aircraft carriers |
| `Previews/` | 1280×720 catalog preview render per ship |

## Ships Downloaded

### OldShips — Sailing-era & Early Steam Wrecks

| ID | Ship | State | Triangles | Real length (m) |
| --- | --- | --- | ---: | ---: |
| Q247567 | Queen Anne's Revenge | scattered | 28,391 | 31 |
| Q31357 | Mars | broken | 66,086 | — |
| Q4959197 | Breadalbane | intact | 45,208 | 38.1 |
| Q911858 | Endurance | intact | 55,030 | 44 |
| Q839283 | HMS Victory (1737) | scattered | 43,290 | — |
| Q2616711 | Antikythera wreck | scattered | 32,021 | — |
| Q1789811 | Kronan | broken | 71,438 | 53 |
| Q5874775 | San José | scattered | 56,962 | 71 |

### ModernShips — Steel-era Wrecks

| ID | Ship | State | Triangles | Real length (m) |
| --- | --- | --- | ---: | ---: |
| Q25173 | RMS Titanic | broken | 173,324 | 269.1 |
| Q215692 | HMHS Britannic | intact | 126,540 | 269.06 |
| Q215010 | Yamato | broken | 133,250 | 263 |
| Q150857 | Bismarck | broken | 133,496 | 251 |
| Q1977186 | MV Prestige | broken | 152,679 | 243.49 |
| Q220239 | HMS Hood | scattered | 131,526 | 262.2 |
| Q32276 | SS Thistlegorm | broken | 63,758 | 126 |
| Q686128 | SS Baron Gautsch | intact | 32,091 | 84.5 |
| Q600180 | USS Indianapolis (CA-35) | broken | 58,882 | 186 |
| Q2603065 | MS Zenobia | intact | 57,861 | 178 |
| Q576959 | MS Antilla | broken | 38,974 | 121.4 |

## Conventions (from the source spec)

- **+Y is up, bow points +Z, starboard −X**; origin = where the wreck touches the seabed (y = 0 is the
  seabed line; buried parts go below 0).
- **1 unit = 1 metre** — place them directly at real scale.
- Each file is a **self-contained `.glb`** (glTF 2.0 binary, geometry + textures embedded, PBR
  metallic-roughness materials, no lights/cameras/animations).
- The engine's `Engine/Interchange/GeometryInterchange` imports `.glb` directly
  (`ExternalGeometryFormat::Gltf2Binary`) into `PolygonNetwork` + `FacePartitionRegister` assets.

## Importing Into Frontier

1. Drop the `.glb` files into `Content/Worlds/Underwater/Shipwrecks/` (done here).
2. Import each `.glb` through the Geometry Interchange pipeline (`ImportAssetFromFile`) to produce a
   `.GeometrySpace` asset, or load them directly from the `.glb` in the World Editor.
3. Place instances at the seabed origin; keep y = 0 at the seabed line. Optional `model_built.glb`
   variants in the source repo show each ship as it sailed (before/after views) — pull those from the
   source repo if you want an intact variant for comparison.
