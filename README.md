# Frontier
General Purpose Editor

## Frontier OS — vehicle HMI

An Android-style in-car operating system for the Frontier vehicle game, written in plain HTML, CSS and ES-module JavaScript, with WebGPU for rendering (it falls back to Canvas2D). There is no build step.

```bash
python3 tools/serve.py 8000   # then open http://localhost:8000
```

Use `tools/serve.py` rather than `python -m http.server`. It disables caching and serves every file under a build-stamped URL (`/v/<build>/…`), so a browser that cached an older build can never mix old modules with new ones. The running build id appears on the boot screen and in Settings › About.

- **Shell:** launcher (full-width app grid plus a compact widget strip), selectable screen savers (Dashboard, Showroom, X-ray hologram, Sport cluster, Night clock — idle timeout or manual start), brand boot animation, app drawer, recents, an Android-style Control Centre (room-style tile groups with counts, ↗ deep links, mint toggles, thermostat −/+, brightness/volume pills and a Messages feed with inline reply), heads-up notifications, status bar and a nav bar with an HVAC/volume dock. Supports back, home, recents and gestures.
- **Apps:** Game Center (matchmaking, lobby, playable games including Glimmer Legends, a Rayman-Legends-style 2.5D platformer: flat hand-drawn characters in a layered, perspective-projected 3D world), Play Store, Feed, Navigation, Car Configurator, Paint, Audio (engine/exhaust synth), Radio (team voice comms), Settings, Vehicle, Wallet (coin wallet, exchange and calculator in one: balance, Send with confirm, Swap with review sheet, materials, refuel, activity), Missions, Messaging+ (Messenger-style three-column contacts & group chat with searchable contacts and messages), Nexus (a web-style browser whose `frontier://` pages are live lobbies and game sessions), plus Telemetry, Lap Timer, Pit Crew and Notes from the store.
- **Economy:** PixelCoin / NitroCoin (live rates) convert into Credits and materials. Credits buy Play Store apps; paint jobs consume base coat, clear coat, effect pigment and chrome film; refuelling consumes race fuel. Races and missions pay out. Paint › Skins sells Fortnite-style car skins (RX Mobile Frame, Apex Predator, Golden Emperor …) and premium paints for PixelCoin/NitroCoin in a daily-rotating Item Shop.
- **Vehicle:** the HMI loads the engine's ControlVehicle meshes (`assets/vehicle/*.face`, FCT1) for the x-ray wireframe, the paint top view and a shaded WebGPU 3D view (Paint › 3D preview, Showroom saver).
- **Keyboard:** `Esc` back, `Home` home, `Space` push-to-talk (Radio). Glimmer Legends: ←/→ or A/D move, Shift sprint, Space/↑/W jump · wall-jump · hold to glide, X/J/F punch (hold to charge). Wallet keypad screens accept digits, `.`, `Backspace` and `Enter`.
- **QA hooks:** `?holdboot` freezes the boot animation; `window.FrontierOS`, `FrontierSaver`, `FrontierShade`, `FrontierBoot` are debug handles.

See [docs/PORTING.md](docs/PORTING.md) for the C++ porting map.
