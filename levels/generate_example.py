#!/usr/bin/env python3
"""Generate the example 'Shadow Boxing Arena' level JSON.

Run: python3 levels/generate_example.py
"""
import json, random, uuid

random.seed(7)
def uid(): return uuid.uuid4().hex[:8]

level = {
    "format": "frontier-level/1",
    "name": "Shadow Boxing Arena",
    "world": {"width": 2400, "height": 2400, "background": "#6abe30"},
    "terrain": [], "splines": [], "props": [], "zones": [], "labels": [], "notes": [],
    "layers": {"terrain": True, "splines": True, "props": True, "zones": True, "labels": True, "notes": True},
}

def terrain(type_, pts, width, opacity=0.9):
    level["terrain"].append({"id": uid(), "type": type_, "points": [{"x": x, "y": y} for x, y in pts], "width": width, "opacity": opacity})

def spline(name, style, pts, width, closed=False):
    level["splines"].append({"id": uid(), "name": name, "style": style,
                             "points": [{"x": x, "y": y} for x, y in pts], "width": width, "closed": closed})

def prop(type_, x, y, rot=0, scale=1.0, name=""):
    level["props"].append({"id": uid(), "type": type_, "x": x, "y": y, "rotation": rot,
                           "scale": scale, "flip": False, "opacity": 1, "name": name})

def zone(name, shape, x, y, color, w=None, h=None, r=None, note=""):
    z = {"id": uid(), "name": name, "shape": shape, "x": x, "y": y, "color": color, "note": note}
    if shape == "rect": z.update({"w": w, "h": h})
    else: z.update({"r": r})
    level["zones"].append(z)

def label(text, x, y, size=30):
    level["labels"].append({"id": uid(), "text": text, "x": x, "y": y, "size": size, "color": "#ffffff", "bg": "#0b0d10cc"})

def note(x, y, title, body):
    level["notes"].append({"id": uid(), "x": x, "y": y, "title": title, "body": body})

# ── terrain paint (under everything) ──
terrain("sand", [(1750, 100), (1850, 500), (1780, 900), (1860, 1300), (1800, 1700), (1880, 2100)], 150, 0.55)   # sandy river banks
terrain("dark-grass", [(200, 1600), (500, 1750), (450, 2050), (250, 2200)], 220, 0.5)
terrain("dark-grass", [(2050, 300), (2250, 500), (2150, 750)], 200, 0.5)
terrain("dirt", [(1050, 1150), (1200, 1300), (1350, 1150), (1350, 1450), (1050, 1450)], 120, 0.5)            # arena clearing
terrain("mud", [(300, 900), (420, 980), (380, 1080)], 90, 0.6)

# ── splines: roads + river ──
spline("North–South Road", "dirt-road",
       [(1180, -40), (1220, 350), (1150, 700), (1210, 1050), (1200, 1300), (1180, 1650), (1240, 2000), (1200, 2440)], 64)
spline("West–East Road", "dirt-road",
       [(-40, 1280), (350, 1310), (700, 1260), (1000, 1300), (1200, 1300), (1500, 1330), (1850, 1290), (2440, 1310)], 64)
spline("River", "river",
       [(1900, -40), (1840, 400), (1920, 800), (1830, 1150), (1860, 1500), (1800, 1850), (1880, 2200), (1840, 2440)], 84)
spline("Pond Path", "stone-path",
       [(420, 520), (520, 640), (700, 760), (900, 900), (1050, 1050), (1150, 1180)], 40)
spline("Pit Lane", "track",
       [(1400, 1700), (1600, 1780), (1750, 1900), (1800, 2050), (1750, 2200)], 48)
spline("Drift Loop", "tire-track",
       [(1950, 1750), (2150, 1800), (2220, 2000), (2100, 2180), (1900, 2120), (1880, 1920)], 36, closed=True)

# ── zones ──
zone("Shadow Boxing Arena", "circle", 1200, 1300, "#a3e635", r=210,
     note="Central arena. On-foot shadow boxing happens here; vehicles must circle it, not cut through. Keep the middle clear of props.")
zone("Drift Zone", "rect", 1850, 1720, "#fbbf24", w=420, h=500,
     note="Wide open dirt loop for drifting. Tire marks + cones mark the entry. No trees inside the loop.")
zone("Pit Lane", "rect", 1380, 1680, "#60a5fa", w=480, h=560,
     note="Spawn / repair area. 3 vehicle spawns face north so cars enter the track cleanly.")
zone("River Crossing", "rect", 1720, 1180, "#34d399", w=300, h=240,
     note="Single-lane bridge. Cones funnel cars onto the bridge; checkpoint sits on the far bank.")

# ── props: pond + blossoms (ref 1) ──
prop("pond", 400, 350, 0, 1.6)
prop("blossom", 300, 220, 0, 1.1)
prop("blossom", 520, 200, 0, 0.95)
prop("blossom", 240, 420, 0, 1.0)
prop("blossom", 560, 470, 0, 0.9)
prop("lily", 370, 330, 0, 1.0)
prop("lily", 440, 390, 0, 0.8)
prop("reeds", 300, 480, 0, 1.0)
prop("reeds", 520, 300, 0, 0.9)
prop("flowers-red", 460, 540, 0, 1.0)
prop("flowers-purple", 340, 560, 0, 1.0)
prop("boulder", 180, 300, 20, 1.0)
prop("rock", 600, 380, 0, 1.0)
prop("stone-cluster", 150, 520, 0, 0.9)

# ── props: stone walls + crossroads (ref 2) ──
for i, (x, y, r) in enumerate([(980, 500, 95), (940, 640, 100), (910, 780, 105), (880, 920, 110), (850, 1060, 115)]):
    prop("stone-wall", x, y, r, 1.0)
for i, (x, y, r) in enumerate([(500, 1080, 20), (640, 1120, 15), (780, 1150, 10)]):
    prop("stone-wall", x, y, r, 1.0)
prop("signpost", 1080, 1180, 30, 1.0)
prop("campfire", 700, 1450, 0, 1.0)
prop("tent", 560, 1550, 40, 1.0)
prop("barrel", 640, 1500, 0, 1.0)
prop("crate", 600, 1420, 15, 1.0)
prop("lamppost", 1120, 1420, 0, 1.0)
prop("lamppost", 1280, 1180, 0, 1.0)

# ── props: river + bridge (ref 3) ──
prop("bridge-wood", 1845, 1300, 90, 1.15)
prop("bridge-stone", 1845, 1300, 90, 0.0)  # hidden alt — scale 0? remove below
level["props"].pop()  # drop the alt bridge
prop("pine", 2050, 500, 0, 1.1)
prop("pine", 2150, 700, 0, 1.0)
prop("round-tree", 2100, 950, 0, 1.1)
prop("round-tree", 2000, 1550, 0, 1.0)
prop("pine", 2200, 1600, 0, 1.2)
prop("bush", 1700, 900, 0, 1.0)
prop("bush", 1980, 1150, 0, 1.0)
prop("fern", 1750, 1450, 0, 1.0)
prop("grass-tuft", 1650, 600, 0, 1.2)
prop("grass-tuft", 2100, 1250, 0, 1.2)
prop("flowers-yellow", 1950, 800, 0, 1.0)

# ── props: forest edges ──
forest = [(150, 150), (350, 120), (700, 180), (900, 120), (1500, 150), (2200, 150),
          (120, 800), (180, 1100), (150, 1900), (300, 2200), (700, 2250), (1100, 2200),
          (1500, 2250), (2100, 2250), (2250, 1950), (2250, 900), (2300, 400),
          (800, 350), (1450, 400), (500, 800), (1600, 800), (650, 1900), (1000, 1950)]
kinds = ["pine", "round-tree", "round-tree", "pine", "blossom"]
for i, (x, y) in enumerate(forest):
    prop(kinds[i % len(kinds)], x + random.randint(-30, 30), y + random.randint(-30, 30),
         random.randint(0, 360), random.uniform(0.85, 1.25))

# ── props: rocks & plants scatter ──
for x, y in [(850, 450), (1350, 600), (1550, 1050), (700, 1700), (950, 1850), (1450, 1500), (2200, 1400), (350, 1350)]:
    prop(random.choice(["boulder", "rock", "stone-cluster"]), x, y, random.randint(0, 360), random.uniform(0.8, 1.1))
for x, y in [(600, 600), (1000, 800), (1400, 950), (800, 1500), (1300, 1750), (1650, 1950), (2050, 2050), (450, 2000)]:
    prop(random.choice(["bush", "fern", "grass-tuft", "flowers-red", "flowers-purple", "mushroom"]), x, y, random.randint(0, 360), random.uniform(0.9, 1.2))

# ── props: vehicles, spawns, checkpoints, cones ──
prop("car-sport", 1450, 1750, 0, 1.0, "Player car")
prop("car-truck", 1520, 1900, 10, 1.0, "Pit truck")
prop("car-buggy", 1400, 2050, -10, 1.0, "Spare buggy")
prop("spawn", 1200, 120, 0, 1.0, "North spawn")
prop("spawn", 120, 1300, 0, 1.0, "West spawn")
prop("spawn", 1200, 2280, 0, 1.0, "South spawn")
prop("checkpoint", 1845, 1420, 0, 1.0, "Bridge checkpoint")
prop("checkpoint", 1200, 1080, 0, 1.0, "Arena checkpoint")
for x, y in [(1050, 1120), (1350, 1120), (1050, 1480), (1350, 1480), (1200, 1100), (1200, 1500)]:
    prop("cone", x, y, 0, 1.0)
prop("tire-marks", 2050, 1950, 20, 1.2)
prop("tire-marks", 1980, 1850, -15, 1.0)
prop("well", 480, 1750, 0, 1.0)
prop("fence", 900, 1600, 0, 1.0)
prop("fence", 1020, 1600, 0, 1.0)

# ── labels ──
label("North Gate", 1200, 60, 34)
label("Blossom Pond", 400, 180, 30)
label("River Crossing", 1845, 1120, 30)
label("Shadow Boxing Arena", 1200, 1300, 36)
label("Pit Lane", 1620, 1620, 30)
label("Drift Zone", 2060, 1660, 30)
label("West Gate", 120, 1220, 30)

# ── notes (what it does + how it should be built) ──
note(1200, 1300, "Shadow-boxing arena (centre)",
     "WHAT: The heart of the level. On-foot shadow boxing happens in the middle; vehicles circle around it on the dirt crossroads.\nHOW: Keep the centre clearing free of props and trees. Cones mark the inner edge. The arena zone circle (green) is the gameplay boundary — players inside it are 'in the ring'.")
note(1845, 1300, "River + wooden bridge",
     "WHAT: The river splits the map east/west. The wooden bridge is the only crossing — a natural choke point for vehicle chases.\nHOW: River is a spline (style: River, animated flow). Bridge prop sits on top, rotated 90°. Checkpoint flag on the far bank. Do not let terrain paint cover the bridge deck.")
note(400, 350, "Blossom pond (north-west)",
     "WHAT: Scenic rest area + water hazard. Blossom trees match the reference art (pink canopy, stone pond edge).\nHOW: Pond prop + lily pads + reeds. Stone-path spline leads from the pond to the arena. Rocks ring the pond so cars can't cut through.")
note(2060, 1950, "Drift zone (south-east)",
     "WHAT: Open dirt loop for drifting. Tire-mark props show the racing line.\nHOW: Closed-loop tire-track spline + wide dirt terrain. No trees inside the loop. Cones at entry. Zone rect (amber) defines the drift scoring area.")
note(1500, 1900, "Pit lane + vehicle spawns",
     "WHAT: Cars spawn here (green spawn markers face north). Truck = pit support, buggy = spare.\nHOW: 3 spawn props + 3 vehicle props. Pit-lane spline (Race Track style) connects spawns to the south road. Keep spawns on flat dirt, clear of trees.")
note(1200, 120, "North / West / South gates",
     "WHAT: Level entries. Cars enter from the map edge on the dirt roads.\nHOW: Roads run edge-to-edge (splines start off-map). Spawn markers sit just inside each gate. Stone walls (west road) funnel traffic and block shortcuts.")

with open("levels/shadow_boxing_arena.json", "w") as f:
    json.dump(level, f, indent=2)
print(f"Wrote levels/shadow_boxing_arena.json — {len(level['props'])} props, {len(level['splines'])} splines, {len(level['zones'])} zones, {len(level['labels'])} labels, {len(level['notes'])} notes")
