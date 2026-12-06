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
| `cfg.presets`, `paint.garage`, `audio.state`, `notes.list`, `lt.state`, `tel.sessions` | App data |

Wallet ownership ids: `app:<id>` (Play Store), `skin:<id>` and `paint:<id>` (Paint item shop). A paint with a skin applied stores `livery.pattern = "skin:<id>"` plus `skin` / `skinName`.

The C++ store can keep the same keys and JSON shapes, so a profile can be exported from the web build and loaded natively.

## 5. Rendering

- `WireView` checks for `navigator.gpu`. If it is present, it draws thick anti-aliased lines with a WGSL pipeline (instanced quads, additive glow pass).
- Otherwise it falls back to Canvas2D. Settings › System › Renderer can force the fallback.
- On native, create the same pipeline with Dawn. The vertex layout is `[x, y, z, group]` floats. Colours are a 16-entry `vec4` uniform array indexed by group.

### Screen saver

- Settings keys: `display.saver` (`dashboard` · `showroom` · `hologram` · `cluster` · `clock`), `display.saverTimeout` (seconds, 0 = never), `display.homeWidgets`.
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
