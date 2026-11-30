# Frontier — Top-Down Level Editor

A dark, experimental level-sketching tool (Project Zero style UI) for designing
**2D top-down vehicle / shadow-boxing levels**. Draw the world, place props,
label zones, pin design notes — then save it all as one `.json` you can push
to GitHub and reopen anywhere.

![Reference style](reference/ref-1-blossom-path.jpg)

Reference maps live in [`reference/`](reference/): blossom path + pond,
dirt crossroads + stone walls, river + wooden bridge.

## Run it

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

No build step, no dependencies — plain HTML/CSS/JS + SVG. The example level
(`levels/shadow_boxing_arena.json`) loads automatically on first run.

## Tools

| Key | Tool | What it does |
|-----|------|--------------|
| `V` | Select | Click/drag objects, drag spline dots to reshape roads & rivers |
| `H` | Pan | Drag to pan (or hold `Space` anywhere), scroll to zoom |
| `B` | Terrain | Paint ground: dirt, sand, mud, stone, water, snow, ash… |
| `S` | **Spline** | Draw roads, rivers, paths, tracks. Click points → smooth curve. Double-click / `Enter` finishes, click first point closes a loop |
| `P` | Prop | Place trees, rocks, plants, bridges, cars, spawns… (right panel library) |
| `Z` | Zone | Draw arena / spawn / drift / pit zones (rect or circle) |
| `T` | Label | Drop text labels (gate names, area names…) |
| `N` | Note | Drop a note pin: **what it does + how it should be built** |
| `E` | Eraser | Click/drag to delete |

Extras: `R` rotate prop · `[` `]` scale · arrows nudge · `Ctrl+D` duplicate ·
`Ctrl+Z/Y` undo/redo · `Ctrl+S` save · `G` grid · **Play** (top bar) drives a
test car with WASD — ESC exits.

## Props

30+ hand-drawn SVG props with gradients, facet highlights and soft top-down
shadows — cartoonish but not crude: pine / round / blossom / palm trees,
boulders, bushes, ferns, flowers, mushrooms, ponds, wooden & stone bridges,
campfire, tent, barrels, crates, fences, signposts, lamps, wells, stone walls,
sports car / truck / buggy, spawn markers, checkpoints, cones, tire marks.
Trees sway, water shimmers, the river spline flows.

## Save & GitHub

- **Save** → autosaves to the browser.
- **Export JSON** → downloads `<level-name>.json`. Drop it in `levels/`:
  ```bash
  git add levels/my-level.json
  git commit -m "Add my level"
  git push origin arena/9a13850b-frontier-1
  ```
- **Save into repo folder…** (Level tab) writes straight into your cloned
  repo on Chrome/Edge via the File System Access API.
- **Import** reopens any exported `.json`.

### JSON format (`frontier-level/1`)

```jsonc
{
  "format": "frontier-level/1",
  "name": "Shadow Boxing Arena",
  "world": { "width": 2400, "height": 2400, "background": "#6abe30" },
  "terrain": [{ "id": "...", "type": "dirt", "points": [{"x":1,"y":2}], "width": 90, "opacity": 0.9 }],
  "splines": [{ "id": "...", "name": "River", "style": "river", "points": [...], "width": 84, "closed": false }],
  "props":   [{ "id": "...", "type": "pine", "x": 100, "y": 200, "rotation": 0, "scale": 1, "flip": false, "opacity": 1, "name": "" }],
  "zones":   [{ "id": "...", "name": "Arena", "shape": "circle", "x": 0, "y": 0, "r": 200, "color": "#a3e635", "note": "" }],
  "labels":  [{ "id": "...", "text": "North Gate", "x": 0, "y": 0, "size": 30, "color": "#fff", "bg": "#0b0d10cc" }],
  "notes":   [{ "id": "...", "x": 0, "y": 0, "title": "...", "body": "what it does / how to build it" }],
  "layers":  { "terrain": true, "splines": true, "props": true, "zones": true, "labels": true, "notes": true }
}
```

Spline styles: `dirt-road`, `stone-path`, `river` (animated flow), `track`,
`tire-track`, `wood-walk`. Prop types are the ids in `js/props.js`.

## Files

```
index.html                  editor shell
css/style.css               dark experimental theme
js/main.js                  bootstrap + autosave
js/state.js                 document, history, viewport
js/render.js                SVG renderer (splines, terrain, props, minimap)
js/tools.js                 pointer/keyboard interaction for every tool
js/ui.js                    panels, inspector, notes, menus, IO, drive test
js/props.js                 SVG prop library + terrain/spline style tables
levels/shadow_boxing_arena.json   example level (loads on first run)
levels/generate_example.py        regenerates the example level
reference/                  reference maps
```
