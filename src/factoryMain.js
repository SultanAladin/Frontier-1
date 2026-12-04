// AEGIS-TITAN HEAVY ORDNANCE & MECH MEGA-PLANT — Main WebGPU / WebGL2 Interactive Application
// Connects:
//   - MegaFactoryWorld (multi-sector grounded mega-plant: gunship + mech assembly halls, molten foundry
//     with tilting ladles & continuous caster, ASRS storage vault, and the BAY 003 finished-goods hangar,
//     all linked by AEGIS transit corridors; 34 exact-IK robots, 4 bridge cranes, 12 AGVs, zero humans)
//   - LevelRenderer (Native WebGPU + WebGL2 GGX PBR, procedural "KEEP CLEAR" floor bays, warm mech uplights)
//   - UnrealCameraController (WASD + RMB / Drag Free-Fly + Left-Click Machine Raycaster)

import { MegaFactoryWorld } from './factoryWorld.js';
import { LevelRenderer } from './renderer.js';
import { UnrealCameraController } from './camera.js';

async function bootMegaPlant() {
  const canvas = document.getElementById('viewport');
  const loadingOverlay = document.getElementById('loading-overlay');
  const loadingStatus = document.getElementById('loading-status');
  const toastEl = document.getElementById('action-toast');

  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl || !msg) return;
    toastEl.textContent = msg;
    toastEl.classList.add('visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('visible');
    }, 3400);
  }

  try {
    if (loadingStatus) loadingStatus.textContent = 'Constructing 4 Mega-Sectors: Assembly Halls + Foundry + Vault + BAY 003 Hangar...'
    const world = new MegaFactoryWorld();

    if (loadingStatus) loadingStatus.textContent = 'Initializing WebGPU / WebGL2 Physically-Based Industrial Shaders...';
    const renderer = new LevelRenderer(canvas);
    const backendName = await renderer.init(world.meshes);

    const camera = new UnrealCameraController(canvas, (rayOrigin, rayDir) => {
      const resultMsg = world.triggerInteractiveMachineAtRay(rayOrigin, rayDir);
      if (resultMsg) {
        showToast(resultMsg);
        updateSelectedTelemetry();
      }
    });

    // Start at Bookmark 1: Reference Image 1 Gunship Robotic Welding Hall
    const startBM = world.cameraBookmarks[0];
    camera.teleportTo(startBM.pos, startBM.target);

    // HUD Elements
    const backendBadge = document.getElementById('gpu-backend');
    if (backendBadge) backendBadge.textContent = backendName;

    const elFps = document.getElementById('stat-fps');
    const elCamPos = document.getElementById('stat-pos');
    const elCamSpeed = document.getElementById('stat-speed');
    const elActiveArcs = document.getElementById('stat-arcs');
    const elSelectedMachine = document.getElementById('stat-selected');
    const elShiftBadge = document.getElementById('stat-shift');

    function updateSelectedTelemetry() {
      if (elSelectedMachine) {
        elSelectedMachine.textContent = world.selectedMachineId || 'NONE (Click Any Machine)';
      }
    }

    // Build Camera Bookmark Buttons (1 - 7)
    const bookmarkBar = document.getElementById('bookmark-bar');
    const bookmarkButtons = [];

    function activateBookmark(idx) {
      const bm = world.cameraBookmarks[idx];
      if (!bm) return;
      camera.teleportTo(bm.pos, bm.target);
      bookmarkButtons.forEach((b, i) => b.classList.toggle('active', i === idx));
      // Automatically switch to Night-Shift uplight mood when jumping to Bookmark 3 (Image 3 Siege Mech),
      // or Daylight when jumping to Bookmark 1 (Image 1 Gunship Line), while keeping manual toggle available!
      if (idx === 2 && world.lightingMode !== 'NIGHT_SHIFT') {
        setLightingMode('NIGHT_SHIFT');
      } else if (idx === 0 && world.lightingMode !== 'DAYLIGHT') {
        setLightingMode('DAYLIGHT');
      }
      showToast(`CAMERA -> ${bm.label.toUpperCase()}`);
    }

    if (bookmarkBar) {
      world.cameraBookmarks.forEach((bm, idx) => {
        const btn = document.createElement('button');
        btn.className = 'cam-btn' + (idx === 0 ? ' active' : '');
        btn.textContent = bm.label;
        btn.addEventListener('click', () => activateBookmark(idx));
        bookmarkBar.appendChild(btn);
        bookmarkButtons.push(btn);
      });
    }

    // Interactive Industrial Control Panel Bindings
    const btnLighting = document.getElementById('btn-lighting');
    const btnPause = document.getElementById('btn-estop');
    const btnOverdrive = document.getElementById('btn-overdrive');
    const btnMechTest = document.getElementById('btn-mech-test');
    const btnCallCrane = document.getElementById('btn-crane-call');
    const btnStampPress = document.getElementById('btn-forge-stamp');
    const btnFoundryPour = document.getElementById('btn-foundry-pour');
    const btnMinster = document.getElementById('btn-minster');
    const btnStacker = document.getElementById('btn-stacker');
    const btnHangarCrane = document.getElementById('btn-hangar-crane');
    const sliderSpeed = document.getElementById('slider-speed');
    const labelSpeed = document.getElementById('label-speed');
    const btnToggleHud = document.getElementById('btn-toggle-hud');
    const hudContainer = document.getElementById('hud-root');

    function setLightingMode(mode) {
      world.lightingMode = mode;
      if (btnLighting) {
        btnLighting.textContent = mode === 'DAYLIGHT'
          ? 'Shift: Daylight Clerestory (Img 1/2)'
          : 'Shift: Night Uplight Gantry (Img 3)';
        btnLighting.classList.toggle('accent-amber', mode === 'NIGHT_SHIFT');
      }
      if (elShiftBadge) {
        elShiftBadge.textContent = mode === 'DAYLIGHT' ? 'DAYLIGHT SHIFT' : 'NIGHT UPLIGHT';
      }
    }

    if (btnLighting) {
      btnLighting.addEventListener('click', () => {
        const next = world.lightingMode === 'DAYLIGHT' ? 'NIGHT_SHIFT' : 'DAYLIGHT';
        setLightingMode(next);
        showToast(`FACILITY LIGHTING -> ${next.replace('_', ' ')}`);
      });
    }

    if (btnPause) {
      btnPause.addEventListener('click', () => {
        world.robotsPaused = !world.robotsPaused;
        btnPause.textContent = world.robotsPaused ? 'RESUME ALL LINES' : 'E-STOP / PAUSE';
        btnPause.classList.toggle('danger-active', world.robotsPaused);
        showToast(world.robotsPaused ? 'EMERGENCY STOP ENGAGED — ALL ROBOTS & CONVEYORS HALTED' : 'PRODUCTION LINES RESUMED');
      });
    }

    if (btnOverdrive) {
      btnOverdrive.addEventListener('click', () => {
        world.robotsPaused = false;
        if (btnPause) {
          btnPause.textContent = 'E-STOP / PAUSE';
          btnPause.classList.remove('danger-active');
        }
        for (const r of world.robotArms) {
          r.overdriveTimer = 5.5;
        }
        showToast('ALL 34 KUKA & MECH ROBOTIC WELDERS -> OVERDRIVE ARC SURGE!');
      });
    }

    if (btnMechTest) {
      btnMechTest.addEventListener('click', () => {
        world.triggerAllMechDiagnostics();
        showToast('ALL 5 COMBAT MECHS -> FULL HYDRAULIC TORSO & WEAPON ARM CALIBRATION!');
      });
    }

    if (btnCallCrane) {
      btnCallCrane.addEventListener('click', () => {
        const targetZ = camera.position[2] - 8;
        for (const c of world.overheadCranes) {
          c.callTarget = Math.max(c.zMin + 3, Math.min(c.zMax - 3, targetZ));
        }
        showToast(`DISPATCHED ALL 4 OVERHEAD BRIDGE CRANES TO Z = ${targetZ.toFixed(0)}m`);
      });
    }

    if (btnStampPress) {
      btnStampPress.addEventListener('click', () => {
        world.robotsPaused = false;
        for (const fp of world.forgePresses) {
          fp.phase = Math.PI * 0.46;
        }
        showToast('4,000-TON HYDRAULIC FORGING PRESSES -> SYNCHRONIZED STAMP STROKE!');
      });
    }

    if (btnFoundryPour) {
      btnFoundryPour.addEventListener('click', () => {
        showToast(world.triggerFoundryPour());
      });
    }

    if (btnMinster) {
      btnMinster.addEventListener('click', () => {
        showToast(world.triggerMinsterLine());
      });
    }

    if (btnStacker) {
      btnStacker.addEventListener('click', () => {
        showToast(world.triggerStackerDispatch());
      });
    }

    if (btnHangarCrane) {
      btnHangarCrane.addEventListener('click', () => {
        if (world.rotaryCrane) {
          world.rotaryCrane.speed = world.rotaryCrane.speed > 0.3 ? 0.10 : 0.60;
          showToast(`BAY 003 ROTARY HUB CRANE -> ${world.rotaryCrane.speed > 0.3 ? 'FAST SLEW (TRANSPORT)' : 'NORMAL SLEW'}`);
        }
      });
    }

    if (sliderSpeed) {
      sliderSpeed.addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        world.productionSpeed = v;
        if (labelSpeed) labelSpeed.textContent = `${v.toFixed(1)}x`;
      });
    }

    if (btnToggleHud && hudContainer) {
      btnToggleHud.addEventListener('click', () => {
        hudContainer.classList.toggle('hud-minimized');
      });
    }

    // Keyboard Shortcuts (1..7 camera presets, N = Day/Night Shift, Space/P, H = HUD)
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      if (e.code >= 'Digit1' && e.code <= 'Digit9') {
        const idx = parseInt(e.code.replace('Digit', ''), 10) - 1;
        activateBookmark(idx);
      } else if (e.code === 'Digit0') {
        activateBookmark(9);
      } else if (e.code === 'KeyF') {
        if (btnFoundryPour) btnFoundryPour.click();
      } else if (e.code === 'KeyB') {
        if (btnMinster) btnMinster.click();
      } else if (e.code === 'KeyV') {
        if (btnStacker) btnStacker.click();
      } else if (e.code === 'KeyJ') {
        if (btnHangarCrane) btnHangarCrane.click();
      } else if (e.code === 'KeyN') {
        const next = world.lightingMode === 'DAYLIGHT' ? 'NIGHT_SHIFT' : 'DAYLIGHT';
        setLightingMode(next);
        showToast(`FACILITY LIGHTING -> ${next.replace('_', ' ')}`);
      } else if (e.code === 'KeyP') {
        if (btnPause) btnPause.click();
      } else if (e.code === 'KeyM') {
        if (btnMechTest) btnMechTest.click();
      } else if (e.code === 'KeyO') {
        if (btnOverdrive) btnOverdrive.click();
      } else if (e.code === 'KeyH') {
        if (hudContainer) hudContainer.classList.toggle('hud-minimized');
      }
    });

    // Resize Handling
    function handleResize() {
      renderer.resize(window.innerWidth, window.innerHeight);
    }
    window.addEventListener('resize', handleResize);
    handleResize();

    // Hide Loading Screen
    if (loadingOverlay) {
      loadingOverlay.classList.add('hidden');
      setTimeout(() => loadingOverlay.remove(), 500);
    }
    showToast('CLICK ANY MACHINE TO INTERACT — 1-0 JUMPS BETWEEN THE FOUR MEGA-SECTORS');

    // Main Real-Time Simulation & Render Loop
    let lastTime = performance.now();
    let fpsAccum = 0;
    let fpsFrames = 0;

    function frame(now) {
      const dt = Math.min(0.05, Math.max(0.0005, (now - lastTime) * 0.001));
      lastTime = now;

      camera.update(dt);
      world.update(dt, camera.position);
      const renderQueue = world.buildRenderQueue();
      renderer.render(camera, world, renderQueue);

      fpsAccum += dt;
      fpsFrames++;
      if (fpsAccum >= 0.25) {
        const fps = Math.round(fpsFrames / fpsAccum);
        if (elFps) elFps.textContent = `${fps} FPS`;
        if (elCamPos) {
          elCamPos.textContent = `${camera.position[0].toFixed(1)}, ${camera.position[1].toFixed(1)}, ${camera.position[2].toFixed(1)}m`;
        }
        if (elCamSpeed) {
          elCamSpeed.textContent = `${camera.baseSpeed.toFixed(0)} m/s`;
        }
        if (elActiveArcs) {
          let activeWelds = 0;
          for (const r of world.robotArms) if (r.weldingActive) activeWelds++;
          elActiveArcs.textContent = `${activeWelds} / ${world.robotArms.length} ARCS ON SEAM`;
        }
        fpsAccum = 0;
        fpsFrames = 0;
      }

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  } catch (err) {
    console.error('Mega-Plant initialization failed:', err);
    if (loadingStatus) {
      loadingStatus.textContent = `Initialization Error: ${err.message}`;
      loadingStatus.style.color = '#ff6b6b';
    }
  }
}

bootMegaPlant();
