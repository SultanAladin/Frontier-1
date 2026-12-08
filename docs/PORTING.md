# Porting Frontier OS to C++

Frontier OS is built so the HTML version can serve as a **reference implementation** for a native C++ HMI.
There is no framework, no build step and no hidden runtime. Every module is a plain ES module with a narrow API.
Each module maps to one native subsystem.

## 1. Module → native subsystem map

| Web module | Responsibility | Suggested C++ equivalent |
|---|---|---|
| `js/core/store.js` → `Emitter`, `Bus` | Typed events, system broadcasts | Signal/slot hub (e.g. `sigslot`, `boost::signals2` or a custom `EventBus<T>`) |
| `js/core/store.js` → `Store`, `Settings` | Namespaced JSON key/value storage (`frontier.*`), settings with defaults and change events | `KeyValueStore` backed by flash/SQLite with JSON blobs (`nlohmann::json`); `SettingsProvider` emitting `changed(key)` |
| `js/core/os.js` | Package manager (register/install/uninstall/versions), activity manager (launch, pause/resume, back stack, recents, kill), notification manager | `PackageManager`, `ActivityManager`, `NotificationManager` singletons with the **same method names** |
| `ctx` object passed to `create(ctx)` | App context: root surface, sub-page stack (`push`/`pop`), lifecycle hooks, `own()` cleanup | `AppContext` class; apps implement `IActivity { onCreate, onResume, onPause, onBack, onIntent, onDestroy }` |
| `js/core/ui.js` | Widgets: Switch, Slider, SliderRow, Seg, Tabs, Chips, ListItem, dialog, sheet, toast, context menu | Retained-mode widget set (Dear ImGui with a custom skin, RmlUi, Qt Quick or your own) |
| `css/base.css` tokens (`--accent`, `--surface`, `--radius`, …) | Theme tokens; four themes and user accent | `Theme` struct loaded from JSON; same token names |
| `js/core/icons.js` | Line icons (24×24 SVG paths) and multi-colour app icon artwork (100×100) | Pre-rasterised SDF/MSDF atlas generated from the same SVG paths |
| `js/core/sound.js` | One audio context, mixer buses (`ui`, `media`, `comms`, `alerts`, `vehicle`), UI blips, radio squelch | `AudioService` on miniaudio / platform HAL with identical bus names |
| `js/core/vehicle.js` | Vehicle abstraction: config, paint, live state (speed, rpm, gear, tyres, climate, doors), performance model | `VehicleBridge` fed by CAN / shared memory / game replication; config & paint serialised as the same JSON |
| `js/gfx/wire.js` | WebGPU line renderer (WGSL) with Canvas2D fallback, orbit camera, per-group colours | Dawn or wgpu-native swapchain widget; **the WGSL shader ports unchanged** |
| `js/gfx/carmesh.js` | Procedural wireframe car mesh grouped by part (`G.BODY`, `G.ENGINE`, `G.FL` …) | Same generator in C++, or load a mesh tagged with the same group IDs |
| `js/services/match.js` | Match-making state machine (idle → searching → lobby → readycheck → launching → ingame → finished) | Thin client over the game's matchmaking/session service |
| `js/services/comms.js` | Voice channels, PTT/open/VOX, members, transcript | Wrapper over the game VoIP layer (Vivox, EOS, Steam, WebRTC native) |
| `js/services/wallet.js` | Economy: balances, live rates (random walk), quotes with crypto fee, conversions, materials, purchases, ledger, daily bonus | `WalletService` backed by the game backend; same API (`quote`, `convert`, `spend`, `purchase`, `claimDaily`) |
| `js/services/missions.js` | Daily/weekly objectives tracked from service events; race prize payouts | `MissionService` subscribed to the same signals |
| `js/system/screensaver.js` | Screen saver ("Daydream") service: idle timer, inhibitors, saver views on `#saver-layer` | `ScreenSaverService` + `IScreenSaver` views on the top system layer |
| `js/gfx/controlvehicle.js` | FCT1 `.face` decoder; assembles body + 4× rim/tyre from the engine assets | Native engine already owns these meshes — reuse the asset directly |
| `js/gfx/solid.js` | Shaded WebGPU renderer (WGSL, MSAA 4×, per-slot paint, livery projected from the top view) with Canvas2D painter's fallback | Dawn pipeline; vertex layout `pos3 nrm3 slot part` (32 B), uniform block 384 B |
| `js/gfx/topview.js` | Orthographic top-view masks from the real mesh + paint/livery compositor | Render-to-texture pass in the engine |
| `js/services/feed.js`, `games.js` | Social feed and lobby-game library | REST/WebSocket clients |
| `js/services/contacts.js` | People directory, contacts, presence, DM/group conversations, message kinds (text, photo, like, invite, location, livery, coins, file), reactions, search | `ContactsService` / `MessagingService` over the game's social backend |
| `js/services/sessions.js` | Public session registry behind Nexus (`frontier://lobby/<slug>`), search & filters, bookmarks, history, hosting | `SessionDirectory` client; URLs map 1:1 to session IDs |
| `js/services/skins.js` | Skin & premium-paint catalogue, rarity, daily Item Shop rotation, purchase via Wallet, skin artwork drawn in top-view livery space | `CosmeticsService`; artwork baked into livery textures |
| `js/apps/platformer.js` | Glimmer Legends 2.5D platformer: 2D gameplay plane inside a perspective world (`kz(z)=F/(CAM_D+z)`, eye height `EYE`), extruded tile blocks with visible top faces, depth ridges + baked billboard sprites (blur/fog baked, cached at quantised screen scales), fixed-step simulation (≤1/60 s) and adaptive quality (`lite` drops far billboards when frames are slow) | Native mini-game module with the same `create/pause/resume/destroy/restart` contract; the depth layers map 1:1 onto quads in the engine's 3D pass |
| `js/apps/exchange.js` | **Wallet** (id `exchange`; replaces Calculator + Exchange): wallet home (available balance, actions, assets with sparklines) and a stage view-stack — Markets / Materials / Activity plus Send → Confirm (fee speed, face-ID) → Success and Swap → Review sheet → Success flows; intents `{tab}`, `{needs, back}`, `{to, want, back}`, `{send, asset}` | `WalletActivity` with a push/pop view stack; `Roller` (rolling digits) and keypad are reusable widgets |
| `js/system/controlcentre.js` | Control Centre: data-driven `TILES`/`GROUPS` tables, pills, Messages feed (Contacts + notifications) | `ControlCentre` SystemUI panel driven by the same tables |
| `js/system/*` | Shell: status bar, nav bar with climate, notification shade, launcher, drawer, recents, wallpaper | `SystemUI` process/module |

## 2. Display model

- Fixed logical resolution **1920 × 1080**, scaled uniformly to the panel (`main.js → fit()`).
- Status bar is 60 px and the navigation bar is 112 px. Apps get a 1920 × 908 surface.
- All layout sizes are absolute pixels in that space, so a C++ layout can copy the numbers directly.
- Canvases render at `layout px × devicePixelRatio × scale` (`util.fitCanvas`).

## 3. App lifecycle (Android parity)

```
launch(id, intent) ─► create(ctx) (first time only) ─► onIntent(intent)? ─► onResume()
home()/recents()/other app ─► onPause()           back() ─► onBack() → ctx.pop() → home
kill(id) ─► onPause() ─► onDestroy() ─► ctx.own() cleanups
```

- Tasks stay alive in the background, as Android activities do. Recents shows live snapshots and swipe-to-kill.
- `ctx.push(title, element)` is the "Up" sub-page stack. The system back button pops it first.
- Notifications support tags (replace), actions, heads-up, Do Not Disturb and per-app blocking.

## 4. Persistence keys

All data uses `localStorage` under the `frontier.` prefix:

| Key | Contents |
|---|---|
| `settings` | System settings |
| `pm.installed`, `pm.versions` | Package state |
| `home.layout`, `dock` | Home layout and dock |
| `vehicle.config`, `vehicle.paint` | Vehicle setup and livery |
| `comms.state` | Comms preferences |
| `wallet.balances`, `wallet.log`, `wallet.owned`, `wallet.daily`, `wallet.streak`, `wallet.hide` | Economy (`wallet.hide` = Wallet privacy blur) |
| `missions.state`, `service.state` | Missions progress, Pit Crew service intervals |
| `msg.state` (v3), `mx.light` | Messaging+ conversations/contacts, light theme |
| `sessions.bookmarks`, `sessions.history`, `sessions.mine` | Nexus |
| `cc.group`, `cc.hotspot`, `cc.data`, `cc.ambient`, `cc.sentry`, `cc.dashcam` | Control Centre tab and local toggles |
| `pm.seenPre`, `games.seenPre` | Migrations that surface newly pre-installed apps/games on old profiles |
| `lighting` | Lighting app: on/brightness/effect, zone colours, active set, lamp colours and technologies |
| `home.widgets` | Ordered ids of the widgets on the cinematic home page (empty = car only) |
| `mag.progress` | Magazines reading position (spread index) per issue |
| `cfg.presets`, `paint.garage`, `audio.state`, `notes.list`, `lt.state`, `tel.sessions` | App data |

Wallet ownership ids: `app:<id>` (Play Store), `theme:<id>` (theme packs), `skin:<id>` and `paint:<id>` (Paint item shop), `light:set:<id>` and `light:tech:<id>` (Lighting), `mag:<issue>` and `mag:pass` (Magazines). A paint with a skin applied stores `livery.pattern = "skin:<id>"` plus `skin` / `skinName`.

The C++ store can keep the same keys and JSON shapes, so a profile can be exported from the web build and loaded natively.

## 5. Rendering

- `WireView` checks for `navigator.gpu`. If it is present, it draws thick anti-aliased lines with a WGSL pipeline (instanced quads, additive glow pass).
- Otherwise it falls back to Canvas2D. Settings › System › Renderer can force the fallback.
- On native, create the same pipeline with Dawn. The vertex layout is `[x, y, z, group]` floats. Colours are a 16-entry `vec4` uniform array indexed by group.

### Screen saver

- Settings keys: `display.saver` (`showroom` · `cluster` · `clock`; unknown ids fall back to the first saver), `display.saverTimeout` (seconds, 0 = never), `display.homeWidgets`.
- While a saver runs `#device[data-saver="on"]` is set; every renderer's `visible()` skips canvases outside `#saver-layer`, so only the saver draws.
- The idle timer is inhibited by open dialogs, push-to-talk and the boot sequence; a match ready-check dismisses the saver.

## 6. Audio engine (Audio app)

The engine sound is synthesised in real time, not sampled. The firing frequency is `rpm / 60 × cylinders / 2` and drives the oscillators and filters below.

**Signal chain:**
- Sawtooth/square firing oscillator plus a half-order sub-oscillator (uneven firing).
- Waveshaper (drive) into a resonant low-pass (throttle-dependent), then a lumpy-idle AM LFO.
- Exhaust rasp: band-passed noise.
- Optional turbo whine plus blow-off, overrun pops and limiter cut.
- Road and wind noise scale with speed.

**Cabin perspective** is a final low-pass:
- exterior 9 kHz
- helmet 2.6 kHz
- cabin 1.4 kHz

Port this to a miniaudio node graph, or to FMOD/Wwise with RPM, throttle and speed parameters.

### Boot animation

- Timeline: 0–2.6 s brand (emblem stroke-draw, ring pulses, letter reveal, light sweep, "Powered by" footer); then the emblem docks to the top and the wireframe car powers up while the service log/progress runs; fade out. Tap skips.
- `?holdboot` freezes it; `window.FrontierBoot.stage()` / `.finish()` advance it manually.

## 7. Round 5 systems

### Home stage (`js/system/homestage.js`, `widgets.js`)
- Page 0 of the launcher is a full-bleed `SolidView` behind the home layer, plus the time/date and the widget column. Settings: `display.homeStage` (show the stage page), `display.homeCinematic` (director camera; off = turntable at 0.12 rad/s).
- Director camera: `SHOTS[]` is a list of `{name, d, a, b}` where `a`/`b` are camera keyframes (`yaw, pitch, dist, tx, ty, tz, fov`). Each frame eases from `a` to `b` with smoothstep over `d` seconds, then cuts to the next shot through a 0.38 s fade to black. A tap on the empty stage cuts to the next shot. On native this is a `CameraDirector` driving the same orbit camera.
- The stage only renders while `#device[data-mode="home"]` (see `SolidView.visible()`), and it dims when you swipe to the app-grid pages.
- Widgets: the registry is `WIDGETS[id] = {name, desc, icon, color, mount(card, own)}`. `own(fn)` registers cleanups, so widgets can be added or removed at runtime. The picker sheet supports add, remove, reorder, "Car only" and "Default set".

### Lighting (`js/services/lighting.js`)
- `Lighting.emissive(brakeTest)` returns `{head, tail, cabin, under}` as `[r, g, b, intensity]`. `SolidView.emissiveSource` is wired to it in `main.js`, and every live view refreshes on `Lighting` `change`, unless it was created with `ownEmissive: true` (the Lighting app's own preview, which also plays the brake test).
- Shader: these four values sit in uniform colour slots 12–15. HEAD/TAIL mesh slots add the emissive colour, the cabin glow tints the glass, and underglow is a ground term. The 2D fallback draws stacked, blurred ellipses in ground space.

### Themes and wallpapers
- `js/services/themes.js` `THEME_PACKS`: each pack sets `display.theme`, `accent`, `font`, `iconShape`, `iconStyle`, `wallType` plus the matching wallpaper key, and `themePack`. Packs are bought with `Wallet.purchase('theme:<id>')`.
- Wallpaper types (`display.wallType`): `static` (`display.wallpaper`), `live` (`display.liveWall`: aurora, warp, rain, horizon, embers, plexus), `gradient` (`display.wallGrad` = `"c1,c2,angle"`), `solid` (`display.wallColor`).
- `LiveWallpaper` renders at 960×540 and 30 fps into `#wallpaper`. It pauses while an app or the screen saver is in front.

### Wallet: fixed rates
- `Wallet.rate()` values are constants. `change24()` returns 0, there is no history and no `rates` event. The swap fee is 0.8 %.

### Solitaire Royale (`js/apps/solitaire.js`)
- No rival seats: it is a single-player table.
- Auto-complete: as soon as every tableau card is face up (`canAuto`), `maybeAuto()` waits 450 ms and then plays the lowest playable card every 150 ms. Cards can come from the tableau, the waste or straight from the stock, which is always solvable with draw-1 and unlimited recycles. Input and undo are locked meanwhile.
- Tableau fan: face-up offset is 0.34 × card height, face-down 0.12. Long columns compress face-down cards first (to a minimum of 0.05), then face-up cards (to a minimum of 0.25, which still shows the full rank + suit index strip).
- The rule core uses plain arrays of `{s, r, up}`: `canFound`, `canTab`, `doMove`, `snap` / `undo`. The renderer only positions card elements, so the C++ port can reuse the rules unchanged.
- Scoring:
  - waste → tableau: +5
  - → foundation: +10 (no streak bonus)
  - reveal a card: +5
  - foundation → tableau: −15
  - recycle the stock: −20
  - time bonus: 2 × (900 − seconds)

### Magazines (`js/services/magazines.js`, `js/apps/magazines.js`)
- Data: `TITLES` (masthead style) and `ISSUES` (cover data, feature, short article, specs). Covers and pages are generated SVG/HTML.
- Reader: two-page spreads `[-,0] [1,2] [3,4] [5,6] [7,-]`. A page turn is a 3D leaf (`rotateY` 0 → ±180°, `backface-visibility`) whose front shows the current page and whose back shows the next one. Without a purchase, only pages 1–3 are readable, then a paywall page.


## 8. Round 6 changes

### Launch ordering (app drawer bug)
- `OS.launch()` now emits `closepanels` right after `beforelaunch`, so the app drawer, Control Centre and similar panels always close before an app window comes forward. The launcher also closes the drawer whenever `OS.mode` leaves `home`. As a final safety net, CSS hides `.drawer` while `#device[data-mode="app"|"recents"]`.
- The drawer's swipe-down-to-close and the home grid's page swipe no longer use pointer capture. They track movement on `window` instead. Capturing the pointer on the container retargeted `pointerup`/`click` away from the icons, so taps fired the long-press menu instead of launching. On native: hit-test the icon first, and only promote the gesture to a pan after a 12–14 px slop.
- Drawer icons: tap closes the drawer, then launches. Long-press (550 ms without moving more than 10 px) opens the icon menu.

### Play Store redesign (`js/apps/store.js`, `css/round6.css`)
- Layout: a 290 px navigation rail (sections with an update badge and a Credits wallet card), plus a main column (greeting, search, scrolling body).
- For you: an auto-advancing hero carousel (7 s per slide, swipeable, with a tab strip whose progress bar shows the timer), category tiles, tinted recommendation cards, a "Game of the week" banner, Top charts (rated/free/paid), theme packs and a Credits promo.
- Cards and detail pages take their tint from the item's icon colours (`--c1/--c2`). Detail: a hero header with stat pills, a screenshot strip, about/tags, a rating histogram with your own rating, reviews, and "You might also like".
- The carousel timer stops in `onPause`/`onDestroy` and restarts in `onResume`.

### Wallet simplification (v1.6.2)
- Left: available balance, the four actions (Send · Swap · Buy · Bonus) and "Your coins": three rows, each with a balance and its ≈ value in Credits.
- Right tabs: **Overview** (the selected coin: large balance, ≈ value, a single "1 PXC = ¢128" line and Buy/Swap/Send), **Materials** (refuel card plus a material card for each item: balance and quick-buy chips) and **Activity** (All / Received / Spent).
- Removed: the rates board (sell/buy tables, cross rate, stats strip), the Currencies/Materials switch, the fixed-rate pill and net-worth line, and the per-unit rate on every row. The swap footer shows only the new balance (plus the fee when there is one).
- Intents are unchanged. `{tab:'markets'}` now maps to Overview.


## 9. Round 9 changes (v1.7.0): merged from unassignedinbox/Frontier

### RPM cluster engine (vendored)
- `js/vendor/cluster/` holds six files copied unchanged from the other repo's cluster Workbench: `InstrumentClusterEncoder`, `ModularGaugeComponents`, `ReusableClusterWidgets`, `InstrumentPrimitiveShaders`, `ProceduralTypefaceBuilder` and `ClusterLayerAnalyzer` (which holds the `ClusterPageCatalogue` of 5 designs). They already mirror C++ classes of the same names, so the port is a 1:1 swap.
- Call chain each frame: `encoder.encodeSurface(buf, typeface, reading, cfg)` → a 1280×480 RGBA surface → uploaded as a texture.
- Start-up: `beginBootSequence()` (4 s), `skipBootSequence()` and `isBootActive()`.

### ClusterGL (`js/gfx/clustergl.js`)
- One shared WebGL2 context (`ClusterGL`), rendered offscreen and blitted to 2D canvases with `blit(dst, cover)`.
- `slot(theme)` returns a render target with `setTheme(t, boot)`, `boot()` and `draw(reading)`. `release(slot)` frees it.
- `present(a, b, p, seam)` composites slot A, or blends A→B with the **transition material**. That material is a port of `DynamicMaskSeam.slang` preset 3: a hexagonal cell wipe with a glowing seam tinted per design (`META[i].seam`). On native, use the original Slang shader.
- `clusterReading(mode, t, dt, Vehicle, theme)` builds the reading struct (speed, RPM, gear, fuel, coolant, G-forces). Modes: `live` (follows Vehicle), `sweep` (demo needle sweep) and `idle`.

### Clusters service + app (`js/services/clusters.js`, `js/apps/clusters.js`)
- `CLUSTERS[i]` = engine catalogue entry + `{price, asset, accent, seam, tags, rpm, vibe}`. Wallet item id is `cluster:<slug>`.
- Persistent key `cluster.theme` (stored as `frontier.cluster.theme`). Falls back to 0 if the design is no longer owned.
- API: `owns(t)`, `buy(t)` (uses `Wallet.purchase` with the design's own coin), `select(t)`. Events: `change`, `select`, `owned`.
- App layout: live hero preview (Live/Sweep/Idle, Start-up replay), info panel (Buy → "Use it now?", Use, "As screensaver") and a gallery of 5 live thumbnails. Switching designs runs the transition material.
- The "Instrument cluster" screensaver renders the selected design through the same GPU path (`Screensaver.start('cluster', {theme})`).

### Sensors (`js/services/sensors.js`, `js/apps/sensorkit.js`, `js/apps/sensors.js`, `js/apps/sensors2.js`)
- **SensorHub** (`Sensors`) is a single simulation/state object. On native it becomes the bridge to the CAN/sensor bus.
  - `INVENTORY` is the sensor list: 12 ultrasonic, 5 radar (77 GHz FLR + 4 corners), 5 cameras, 4 TPMS, plus IMU, GNSS, barometer and weather.
  - Scenarios: `garage`, `city`, `trail` and `highway`. They only drive the simulation, and the live vehicle overrides speed while you drive.
  - Live fields: `us[12]` (cm), `targets[]` (x/y metres, Δv, TTC, source radar), `bsdL/R`, `rcta`, `aeb`, pitch/roll/heading/yaw rate/drift, `alt` and `altHist`, `env` and `torque`.
  - `health(id)` gives `{s: ok|warn|off|info, note}`. `summary` gives counts plus `pass`. `startScan()` runs a 6 s self-test (`scan`, `scandone`).
  - Prefs (stored as `sensors`): beep, autoPark, sens near/normal/far, bsd, rcta, fcw, units psi/kpa/bar. Chassis: diffF/C/R, rws auto/on/off, crab.
- `sensorkit.js` holds the shared SVG helpers: `carTop()` (200×440 nose-up car, x-ray mode, per-tyre colours), `sector`/`arc`, `DEFS` (glow filters, hatch) and `card`/`stat`. App modules import from it, never from each other, which avoids circular imports.
- Sections (left rail with live status and an alert dot): **Park Assist** (12 sensors, 4 distance bands, nearest-obstacle readout, chime that speeds up), **Radar** (perspective lane view with FOV fans, tracked objects, BSD/RCTA/AEB/lead vehicle), **Off-road** (steer arc with cm rings and obstacle hatching, roll/pitch inclinometers, compass tape, G-meter/drift, altitude tape, GNSS), **Tyres** (tap a tyre; targets with Road/Track/Trail presets; written to `Vehicle.config.tires.pressure`), **Chassis** (locking diffs ≤ 40 km/h, rear-wheel steering, crab walk ≤ 20 km/h, axle torque octagon, hood/tailgate when stopped), **Environment** (barometric altitude ribbon, weather/air sensors with sparklines), **Diagnostics** (scan beam over the x-ray car, per-sensor list).
- Intents: `OS.launch('sensors', {section})`. Vehicle › Sensors links here.

## 10. Round 10 changes (v1.8.0): Glimmer Legends in 3D

- `js/gfx/gl3d.js` is a small, engine-agnostic WebGL2 renderer: column-major `M4` maths, memoized procedural geometry (`Geo.sphere/cyl/rbox/torus/lathe/extrude/tube/ico`), a `MeshBuilder` that bakes vertex colour, wind-sway weight and emissive into one interleaved buffer, and `GL3D.render()` with one directional sun plus a 3x3 PCF shadow map, hemisphere ambient, distance and height fog, rim light, inverted-hull ink outlines, a gradient sky with a sun disc, and billboard particles (glow/dot/streak; alpha then additive). Per-item flags: `tint, emit, spec, alpha, ol, fres, two, add, cast, recv`. This maps 1:1 to a Vulkan forward pass: one pipeline per pass (shadow, sky, opaque, outline, transparent, particles), push constants for item uniforms, and one vertex layout.
- `js/apps/glimmer3d.js` builds the scene from the unchanged level data (`genLevel`). Tiles are meshed in 24-column chunks (soil strata front faces, side walls, grass caps with a scalloped lip, blades and flowers, planks and brambles). It also builds backdrop ridges with props per biome, foreground ferns, and models for Pip, the toad, flyer and spiky enemies, Lums, the King Lum, cages and Teensies, springs, movers, hearts, checkpoints and the trophy. The camera has a fly-in intro, a speed-based yaw lead, a vertical dead-zone and a stage-clear orbit. Quality tiers adapt to frame time (`Games.active.setQuality(tier)`).
- Gameplay, physics and scoring in `platformer.js` are untouched. Only presentation changed: a WebGL canvas with a transparent 2D HUD canvas (`.pf-hud`) on top, and HUD text anchored with `scene.project()`. If WebGL2 is missing, the original Canvas2D renderer runs.
- QA hooks: `FrontierOS.debug.Games.active.stage(n)` jumps to a stage (biome = n % 3), and `.renderer` reports `3d (tier N)` or `2.5d canvas`.
- C++ port: the gl3d passes become `Renderer3D` (Vulkan), `Geo`/`MeshBuilder` become a CPU mesh library, and glimmer3d becomes a `GlimmerScene` that consumes the same `Level`/`Player` structs as the 2D logic.

### v1.8.0 cleanup: removed apps, Cockpit, our vehicle in Sensors

- **Removed apps:** Audio, Feed, Lighting, Magazines, Missions, Navigation, Notes and Radio. Their modules (and `services/missions.js` and `services/magazines.js`) are deleted. Widgets (Team comms, Feed, Ambient light), status-bar comms pills, radio notifications, "Share to Feed" buttons and deep links to these apps are gone. The Lighting service stays because it drives the exterior/cabin emissives on the 3D car. The Comms and Feed services stay as back ends (Control Centre mic/deafen, race results). The dock migrates once (`dock.v18`) and refills the gaps with Game Center, Configurator, Paint, Sensors and Wallet.
- **Cockpit:** "RPM Clusters" is renamed **Cockpit** (id `clusters` is unchanged, so purchases and selection carry over). New layout: a design rail on the left (thumbnail, code, state, vibe, collection progress), a showroom stage (design number, preview mode, the cluster in a dash cowl with a floor reflection, In use badge, Start-up replay) and one detail/action bar (about, specs, Use/Buy and screensaver).
- **Our vehicle in Sensors:** `gfx/cartop.js` bakes the engine mesh, via the top-view rasteriser, into `solid()` (owner's paint, tyres cut out), `xray(colour)` (part boundaries and shading creases), `overlay(hood|trunk|head|tail)` and `side()` (side elevation plus roof-line profile, hood/tail hinge points). `TOP.wheels` holds measured wheel centres. `sensorkit.carTop()` and `carSide()` compose them into SVG, with tyres drawn separately so they can steer, crab and show their state. C++: bake these to RGBA8 textures at load and draw them as quads, with tyre quads rotated per wheel.
- **Navigation bar (v1.8.2):** the long bar (climate, app dock and volume) is replaced by an Android three-button bar: Back ◁, Home ○, Recents □, centred on a 72 px black bar (`--nb: 72px`, so the app area is now 1920×948). The dock and its "Pin to dock" menu are removed. Climate and volume are reached from the Control Centre, and the app drawer opens with a swipe up on Home. The Showroom saver no longer shows the mesh triangle count; it shows the drivetrain instead.


## Nav bar app grid + neutral accent (v1.8.3)
- Nav bar is now four buttons: **App grid** (3×3 dots → `Launcher.toggleDrawer()`) · Back · Home · Recents, gap 120 px.
- The orange accent is retired. Default `--accent` is `#e8eaed` (neutral white); `ACCENTS` starts with Neutral and Silver.
- New `--on-accent` token: text/icons drawn on an accent fill (primary buttons, segmented-on, badges, switch knob, QS tiles).
  `applyTheme` derives it from the accent's luminance (> 0.62 → `#0b0c0f`, else `#fff`). C++: same rule in the theme resolver.
- Migration: on boot, a stored `display.accent` of `#ff6a1a` is rewritten to `#e8eaed`.
- Sensors › Chassis active highlights (locked diffs, steered rear wheels, crab walk, hood/tailgate) follow the accent.
- Warning colours (park-assist proximity, `.sn-stat.warn`), game art, paints, app icon art and the Ember GT theme pack keep their own colours.

## Lighting app (v1.9.0)
Real vehicle lights in a smart-lamp layout: hero fixture · rotary knob · four round buttons (Auto, Interior, Exterior, Headlights).
- **Headlights**: vector headlamp unit — projector low beam with cut-off shield, high beam as reflector + LED chip or a
  2×7 Matrix LED array (Auto high beam masks the segments that would dazzle oncoming cars), LED light-guide DRL,
  sequential amber indicator, front fog lamp in the bumper. The knob is the dashboard light switch with 4 detents
  `HEAD_MODES = off · auto · park · low`.
- **Exterior**: rear view — full-width LED light bar, tail units (C-shaped light guide, reverse lamp, sequential
  indicators), third brake light, plate lamp, underglow on the ground. Brake/reverse are 3 s tests. Knob = `extLevel`.
- **Interior**: our car's x-ray top view (cartop.js) rotated nose-right with RGB LED strips per zone, starlight roof,
  dome and reading lamps. Knob = ambient brightness; effects animate per frame via `Lighting.fxLevel`.
- Service (services/lighting.js) gained `headMode`, `highReq`, `autoHigh`, `auto`, `hazard`, `extLevel`, `dome`,
  `reading`, `head()` (what the switch actually lights; AUTO uses `isDark()`, 18:00–07:00) and `derive()`, which keeps
  `ext.low/high/indicator.on` in step so `emissive()` and the 3D car follow.
- Page glow: `.lx-glow` radial gradient tinted `--g` = colour of what is lit, opacity = its intensity.
- C++: LightingScreen; hero = LightStage scene (engine renderer + bloom); Knob = RotaryControl(detents).
- Migration: `lighting.app.v19` installs the app once on profiles where it was removed in v1.8.1.

## Lighting 3D stage (v1.10.0)

The SVG lamp illustrations were replaced with real meshes (`js/gfx/lightstage.js`, rendered with GL3D / WebGL2).
- **Vehicle:** `CV.tris` (the ControlVehicle mesh) in the owner's paint, grouped by slot into body, canopy, glass,
  headlamp glass and tail glass. Normals are flipped outward, away from the body/wheel centres.
- **Placement:** ray casts against the body triangles (`face(x, y, front)` gives the front/rear face z; `top(x, z)` gives
  the roof y) put every fixture on the real surface, oriented along the local face normal.
- **Fixtures** (Geo primitives, one mesh per lamp function, toggled and tinted per frame from `Lighting.s`):
  - front: projector lens, chrome torus bezels, a Matrix 2×5 cell module (`hiMask` = the cells masked by auto high beam)
    or a reflector and chip, a DRL `Geo.tube`, indicator cells `ind0..5` (shared front and rear, sequential), fog lamps;
  - rear: light bar tube, C-shaped tail guides, brake panels, reverse lamps, third brake light, plate, underglow tubes;
  - cabin: floor, seats, dash, console, door cards, wheel, and zone LED tubes `z_<zone>`, a dome lamp, reading lamps and
    star points from roof ray casts. The canopy fades to alpha 0.12 in the Interior pose.
- **Light:** additive cone meshes (vertex-colour falloff) and ground discs, plus glow billboards (particles) as cheap
  bloom. In C++, use spot lights with volumetrics and a bloom pass.
- **Camera:** poses `head` / `ext` / `int` with exponential easing, drag-to-orbit offsets, and an off-centre lens
  (`shiftY`, new optional `GL3D.render` field) that frames the car in the hero area above the knob while the canvas fills the app.

## X-Ray Sensor shader (v1.11.0)

`js/gfx/xray.js` is a 1:1 port of the engine workbench's X-ray material
(`Workbench/Runtime/ControlVehicleWebGLRenderer.js` · `XrayVertexShader` / `XrayFragmentShader`, three.js ShaderMaterial)
to raw WebGL2.
- **Maths:** verbatim. The fresnel is `pow(1-|N·V|, 2.1)`. The scan band is `fract(z·0.42 − t·0.22)`, the grid is
  `sin(local·14)`, the front / rear / wheel masks are unchanged, and the band pulse is `0.65+0.35·sin(4t − 3x)`.
- **Frame:** the vertex shader converts HMI positions back to the authored engine frame
  (`local = (z, x, y)/S + (0,0,GROUND_Z)`), so the original thresholds (front 1.9–2.95 m, wheels |y| 0.75–1.15 …) apply as-is.
- **State:** blending is SRC_ALPHA / ONE_MINUS_SRC_ALPHA on a premultiplied canvas, double-sided, with no depth writes (three.js
  NormalBlending + DoubleSide + depthWrite:false). The colours `#22d3ee` / `#a5f3fc` are converted sRGB→linear like THREE.Color.
- **Additions:**
  - `uIntensity`, a fade used by the boot animation;
  - an orthographic top view (`ortho:{hw,hh}` from `cartop.topExtent()`), so the render lines up with the 200×440 top-view bakes;
  - `shiftY`, an off-centre lens;
  - additive glow particles.
- **XrayLayer:** puts a live canvas just before an SVG host and tracks the `.xr-img` placeholder that `carTop({xray})` emits.
  The line-art bake remains the no-WebGL2 fallback.
- **Users:**
  - Sensors Tyres (wheel bands) and Diagnostics (bands follow the focused sensor or the self-test);
  - the Vehicle app (bands go red/amber for tyre faults, and the shell turns amber with a door open);
  - the boot animation.
- **C++:** compile the same GLSL through Slang with identical uniforms.

## Climate app (v1.11.0)

- **Service:** `services/climate.js` (`Climate`). The set points stay on `Vehicle.s` (`cabinL/R`, `sync`, `fan`, `ac`, `seatHeatL/R`)
  for the Control Centre tiles and the home widget. The extra state (`power`, `auto`, `recirc`, `maxAc`, `eco`, `defrostF/R`, `flow`,
  `ventL/R`, `wheel`) is kept in `Store('climate')`.
  - Simulation every 0.25 s: each zone's air moves toward its set point at `0.012·fan` per s, with boosts for recirculation and MAX A/C;
    without A/C it can't cool below ambient; it leaks toward the outside air, and the zones bleed into each other.
  - AUTO: the blower follows the largest zone error, and the air distribution goes face (cooling), face+feet, or feet+screen (heating).
  - API: `setTemp`, `nudge`, `setSync`, `setFan`, `set(k,v)`, `toggleFlow`, `cycleSeat(side, heat|vent)`, `cycleWheel`,
    `fanLevel()`, `flow()`, `ventTemp(z)`, `status()`, `cabin[2]`. Events: `change`, `tick`, plus Vehicle `climate`.
- **App:** `apps/climate.js` (`.cl-`).
  - TempDial: 57 ticks over 270°, coloured cold→hot, set by dragging round the ring or with the chevrons.
  - Centre: XrayView with an airflow particle emitter (Bézier paths from the dash face/foot/screen vent positions, colour =
    `ventTemp`), plus seat, wheel and defrost glows.
- **Migration:** `climate.app.v111` installs the app once.
- **C++:** ClimateScreen; ClimateService on the vehicle bus.

## Particle simulations (v1.13.0; replaces the v1.12.0 procedural fields and image savers)
- **State:** two VBOs ping-pong; each particle is 32 bytes: `vec4(pos.xyz, age)` + `vec4(vel.xyz, life)`.
- **Update program** (vertex shader + transform feedback, `RASTERIZER_DISCARD`):
  - If the particle is dead or this is the first fill, `emit(i, gen, p, v, life)` runs; the first fill staggers ages so emission is steady.
  - Otherwise `v += force(i, p, v, age, life)·dt; p += v·dt; age += dt; collide(i, p, v)`.
  - Fixed 1/30 s steps, at most 3 per frame. The seeds for each generation come from `uG` (a frame counter).
  - `curl()` is the curl of a time-varying sinusoidal vector potential (divergence-free turbulence).
  - `setPreset()` pre-rolls `warm` seconds at 1/15 s steps so the first frame is full.
  - **C++:** this can be a compute shader over an SSBO with identical maths.
- **Render program:** instanced triangle-strip quads (4 vertices, with the state as per-instance attributes).
  - Head `X(p)` and tail `X(p − v·STREAK)` are projected, and a capsule is built around them (motion blur).
  - Light is spread along the streak length. Depth of field works as before: `coc = |z − FOCUS|·DOF`, with the size grown and the energy conserved.
  - Additive blending into RGBA16F, then a composite pass: `BG(q) + 1 − e^(−1.15·L)`, with dither.
- **Preset API:** `common` (shared helpers), `sim` (emit/force/collide), `look` (colour/size/alpha and the `X` view transform), `bg`, plus count/focus/dof/streak/warm.
  - Presets: koi (follow-surface springs), silk (stream-function flow), abyss (burst + rim collision), bloom (surface-follow petals, orbiting ring), nebula (curl advection), galaxy (softened-gravity orbits + density-wave births), vortex (Rankine swirl, updraft, ground collision) and shoal (spring chase).
- **Wallpaper:** `LiveWallpaper` runs a `ParticleField` at 1280×720. Retired ids (e.g. `sea`) fall back to koi.
- **Saver:** `particles` uses `display.saverSim` (all | id) and swaps presets every 40 s with a fade.
- **Back behaviour:** at an app's root page, `OS.back()` calls `home()` and then emits `back-apps`; the launcher opens the drawer. Back in the drawer closes it (`_panelBack`).
- **C++:** ParticleSim (2 VBOs/SSBOs, an update pass, an instanced streak pass, an RGBA16F FBO and a composite pass).
