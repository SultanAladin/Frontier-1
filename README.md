# Frontier
General Purpose Editor

## Frontier OS — vehicle HMI

An Android-style in-car operating system for the Frontier vehicle game, written in plain HTML, CSS and ES-module JavaScript, with WebGPU for rendering (it falls back to Canvas2D). There is no build step.

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

- **Shell:** launcher with home widgets, app drawer, recents, notification shade, heads-up notifications, status bar and a nav bar with an HVAC/volume dock. Supports back, home, recents and gestures.
- **Apps:** Game Center (matchmaking, lobby, playable mini-games), Play Store, Feed, Navigation, Car Configurator, Paint, Audio (engine/exhaust synth), Radio (team voice comms), Settings, Vehicle, plus Telemetry, Lap Timer, Calculator and Notes from the store.
- **Keyboard:** `Esc` back, `Home` home, `Space` push-to-talk (Radio).

See [docs/PORTING.md](docs/PORTING.md) for the C++ porting map.
