# Frontier
General Purpose Editor

## Frontier OS — vehicle HMI

An Android-style in-car operating system for the Frontier vehicle game, written in plain HTML, CSS and ES-module JavaScript, with WebGPU for rendering (it falls back to Canvas2D). There is no build step.

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

- **Shell:** launcher (full-width app grid plus a compact widget strip), selectable screen savers (Dashboard, Showroom, X-ray hologram, Sport cluster, Night clock — idle timeout or manual start), app drawer, app drawer, recents, notification shade, heads-up notifications, status bar and a nav bar with an HVAC/volume dock. Supports back, home, recents and gestures.
- **Apps:** Game Center (matchmaking, lobby, playable mini-games), Play Store, Feed, Navigation, Car Configurator, Paint, Audio (engine/exhaust synth), Radio (team voice comms), Settings, Vehicle, Exchange (coin wallet & converter), Missions, plus Telemetry, Lap Timer, Pit Crew and Notes from the store.
- **Economy:** PixelCoin / NitroCoin (live rates) convert into Credits and materials. Credits buy Play Store apps; paint jobs consume base coat, clear coat, effect pigment and chrome film; refuelling consumes race fuel. Races and missions pay out.
- **Vehicle:** the HMI loads the engine's ControlVehicle meshes (`assets/vehicle/*.face`, FCT1) for the x-ray wireframe, the paint top view and a shaded WebGPU 3D view (Paint › 3D preview, Showroom saver).
- **Keyboard:** `Esc` back, `Home` home, `Space` push-to-talk (Radio).

See [docs/PORTING.md](docs/PORTING.md) for the C++ porting map.
