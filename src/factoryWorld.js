// AEGIS-TITAN HEAVY ORDNANCE & MECH MEGA-PLANT (Multi-Wing Interconnected Industrial Campus)
//   - MAIN HALL (X = -60 .. +62, Z = -68 .. +58, Roof Y = 24m):
//     HALL A (West Wing): AEGIS HEAVY GUNSHIP ASSEMBLY LINE — white structural columns ("01C".."03C"),
//       frosted daylight clerestory glass facade, red/white diagonal "KEEP CLEAR" floor bays, 4 Heavy
//       Dropships/Gunships on illuminated assembly cradles, and 24 KUKA Cobalt-Blue 6-Axis Articulated
//       Robotic Welding Arms whose torches compute exact 3D Inverse Kinematics onto the gunship hull
//       armor seams (NEVER welding empty air!).
//     HALL B (East Wing): TITAN BIPEDAL COMBAT MECH BAYS — 5 Towering 15-meter Bipedal Combat Mechs
//       (3 Desert-Tan Vanguard + 2 Gunmetal-Black Siege) on octagonal floor-uplight pedestals, multi-tier
//       steel catwalks, hydraulic torso/arm actuator testing, 10 Safety-Yellow Robotic Gantry Arms
//       welding leg/torso armor plates with exact 3D IK contact!
//     HALL C (North Foundry Wing): 2 Automated 4,000-Ton Hydraulic Forging Presses stamping glowing
//       red-hot armor billets on a powered roller conveyor + Laser Scanner Gate, 4 Full-Span Overhead
//       Bridge Cranes on grounded runway I-beams (sized strictly inboard of column corbels with buffered
//       end-stops — NEVER clipping walls/columns), and 8 Autonomous LiDAR AGV Carts (ZERO people!).
//   - STEEL PRODUCTION & MOLTEN FOUNDRY WING (North, X = -60 .. +60, Z = -82 .. -152, Roof Y = 30m):
//     3 Overhead tilting molten-steel ladles pouring glowing liquid steel streams + sparks into stepped
//     tundish vats, an overhead ladle monorail, an inclined multi-strand continuous billet-casting mill
//     with moving red-hot slabs on a runout table, a row of 4 white Minster-style heavy stamping presses
//     with hazard headers + blue conveyors, scrap charging buckets, ingot stacks and quench tank batteries.
//   - AUTOMATED STEEL & PARTS STORAGE VAULT (East, X = +76 .. +150, Z = -70 .. +70, Roof Y = 26m):
//     Tall yellow-banded columns, multi-tier steel coil/billet/part racks, and 2 active 22.5m ASRS
//     stacker cranes moving inventory along floor/ceiling guide rails.
//   - FINISHED PRODUCTS & PARTS MEGA-HANGAR "BAY 003" (South, X = -62 .. +62, Z = +76 .. +162, Roof Y = 34m):
//     Dark armored plated walls, giant 7-segment "003" bay signage, 4 circular illuminated landing pads,
//     yellow/black chevron taxi lanes, a central yellow rotating twin-boom hub crane, spare engine/armor
//     racks, 4 autonomous cargo AGVs, and staged finished gunships & Titan mechs (ZERO human figures!).
//   - All wings are physically connected by AEGIS Retaliator-style sci-fi transit corridors (dark steel
//     ribs, red radiator coolant pipes, white/grey paneled bulkheads with red stripes, recessed floor
//     lights, open blast-door portals) so the user can fly/walk seamlessly between every section.
//   - BUG FIXES: catwalk decks are segmented so no two deck boxes overlap at Y = 11.72m (zero z-fighting),
//     guardrails split around open intersection gaps via addSegmentedRailX/Z, cross-bridges run in the clear
//     column bays (Z = 30.5 / 8 / -14 / -36) and the only contact with a column is a flush docking landing
//     with a 0.05m shadow gap (never piercing the X = -12 / +10 columns), and every bridge crane span is
//     sized strictly inside the clear rail-to-rail gauge (40m West / 41m East) with trolley + travel clamps
//     and buffered runway end-stops at Z = -46/+43 — cranes can never reach a wall or column again.
//   - Everything rests on ONE continuous campus foundation slab (X -62..152, Z -152..162): grounded,
//     cohesive architecture with real circulation (ship-ladder + stairwell to the mezzanine ring).

import {
  v3Sub, v3Norm, v3Cross, v3Dist, mat4FromBasis, mat4Mul, mat4FromTRS, clamp, smoothstep
} from './math.js';
import {
  MeshBuilder,
  createRobotBaseMesh,
  createRobotTurretMesh,
  createRobotUpperArmMesh,
  createRobotForearmWelderMesh,
  createGunshipOnCradleMesh,
  createMechPedestalAndLegsMesh,
  createMechTorsoMesh,
  createMechArmMesh,
  createOverheadBridgeGirderMesh,
  createCraneTrolleyMesh,
  createCranePayloadMesh,
  createRotaryHangarCraneMesh,
  createMoltenSteelLadleMesh,
  createLadleYokeHangerMesh,
  createMoltenPourStreamMesh,
  createCasterHotStrandMesh,
  createASRSStackerMastMesh,
  createASRSStackerCarriageMesh,
  createMinsterRamMesh,
  createAutonomousAGVMesh,
  createForgePressRamMesh,
  createHotSteelBilletMesh,
  createUnitBoxMesh,
  createCableCylinderMesh
} from './geometry.js';

const ROBOT_L1 = 3.25; // Upper arm length (m)
const ROBOT_L2 = 2.95; // Forearm + torch tip length (m)

export class MegaFactoryWorld {
  constructor() {
    this.time = 0;
    this.productionSpeed = 1.0;
    this.lightingMode = 'DAYLIGHT'; // 'DAYLIGHT' (Image 1 bright industrial) | 'NIGHT_SHIFT' (Image 3 dramatic uplights)
    this.lightingBlend = 0.0;       // 0 = Daylight Overcast + Skylights, 1 = Dramatic Night Shift
    this.robotsPaused = false;
    this.selectedMachineId = null;

    // Interactive / Simulated Industrial Machine Registries
    this.gunshipBays = [];
    this.mechBays = [];
    this.robotArms = [];       // 34 IK-driven Robotic Welding & Calibration Arms (Blue KUKA + Yellow Mech Arms)
    this.overheadCranes = [];  // 4 Full-Span Overhead Bridge Cranes on grounded steel runways
    this.forgePresses = [];    // 2 Heavy 4,000-Ton Hydraulic Stamping Presses + Hot Billet Conveyor
    this.hotBillets = [];      // Glowing steel armor billets moving along roller conveyor
    this.agvVehicles = [];     // 8 Autonomous Yellow LiDAR Logistics Carts (zero humans!)
    // --- Expanded Multi-Wing Systems (Foundry / Storage Vault / Bay 003 Hangar) ---
    this.moltenLadles = [];    // 3 Overhead tilting molten-steel ladles pouring into tundish vats
    this.casterStrands = [];   // Glowing red-hot steel slab strands on the continuous billet caster
    this.minsterPresses = [];  // 4 White Minster-style heavy stamping presses + blue conveyors
    this.minsterBillets = [];  // Armor plates riding the Minster press conveyor
    this.stackerCranes = [];   // 2 ASRS automated storage stacker cranes in the Storage Vault
    this.rotaryCrane = null;   // Central yellow rotating twin-boom hub crane in Bay 003 Hangar
    this.hangarAGVs = [];      // 4 Autonomous cargo AGVs looping the Finished Products Hangar
    this.finishedGunships = [];// Staged finished gunships on Bay 003 landing pads
    this.finishedMechs = [];   // Staged finished Titan mechs on Bay 003 landing pads

    // Dynamic Sparks & Welding Arc Point Lights
    this.sparks = [];
    this.dynamicLights = [];

    this._setupFacilityLayout();
    this.meshes = this._buildAllStaticAndDynamicMeshes();
    this.cameraBookmarks = this._buildCameraBookmarks();
  }

  _setupFacilityLayout() {
    // ------------------------------------------------------------------------
    // 1. HALL A: 4 AEGIS HEAVY GUNSHIP ASSEMBLY BAYS (Reference Image 1!)
    // Placed in a clean row along Z = +30, +8, -14, -36 at X = -34
    // Each Gunship has 6 KUKA Cobalt-Blue Robotic Arms bolted to raised side plinths (3 left, 3 right)
    // ------------------------------------------------------------------------
    const gunshipZs = [30, 8, -14, -36];
    gunshipZs.forEach((gz, bayIdx) => {
      const gx = -34.0;
      this.gunshipBays.push({
        id: `GUNSHIP-BAY-0${bayIdx + 1}`,
        pos: [gx, 0.0, gz],
        bayCode: `0${bayIdx + 1}C`
      });

      // 6 KUKA Cobalt-Blue 6-Axis Articulated Welding Robots per Gunship (24 total in Hall A!)
      // Positioned on raised side plinths at dx = ±5.35m from gunship center;
      // Gunship cheek armor plates sit at dx = ±4.35m, y = 2.6..4.9m — well within L1+L2 = 6.2m reach!
      const zOffsets = [-4.4, 0.4, 4.8];
      for (const side of [-1, 1]) {
        zOffsets.forEach((zo, rIdx) => {
          const baseX = gx + side * 5.45;
          const baseY = 0.36; // Top of raised robot mounting plinth
          const baseZ = gz + zo;

          // Exact 3D weld seam path ON the physical surface of the Gunship armor!
          // Side cheek sponson outer face is at gx + side * 4.37 (for z in [-3.0 .. +5.8])
          // Aft engine nacelle outer face is at gx + side * 4.20 (for z < -3.2)
          const isAft = zo < -2.0;
          const seamSurfaceX = gx + side * (isAft ? 4.20 : 4.37);
          const seamCenterY = isAft ? 3.85 : 3.65;
          const seamCenterZ = gz + zo + (isAft ? -0.8 : 0.2);

          this.robotArms.push({
            id: `KUKA-BLUE-${bayIdx + 1}${side < 0 ? 'L' : 'R'}${rIdx + 1}`,
            type: 'KUKA_BLUE',
            color: [0.09, 0.34, 0.84, 1.0], // Exact vivid KUKA Cobalt Blue from Reference Image 1!
            basePos: [baseX, baseY, baseZ],
            shoulderPos: [baseX, baseY + 1.60, baseZ], // 0.85m pedestal + 0.75m turret shoulder
            seamOrigin: [seamSurfaceX, seamCenterY, seamCenterZ],
            seamSpanY: 0.85,
            seamSpanZ: 1.45,
            seamNormal: [side, 0.15, 0],
            phase: bayIdx * 1.7 + rIdx * 2.1 + (side > 0 ? 0.9 : 0.0),
            speed: 0.85 + (rIdx % 2) * 0.25,
            weldingActive: true,
            overdriveTimer: 0,
            // Computed per frame by exact 2-link 3D analytical IK:
            yaw: 0,
            shoulderPitch: 0,
            elbowPitch: 0,
            tipWorld: [seamSurfaceX, seamCenterY, seamCenterZ]
          });
        });
      }
    });

    // ------------------------------------------------------------------------
    // 2. HALL B: 5 GIANT BIPEDAL COMBAT MECH ASSEMBLY BAYS (Reference Images 2 & 3!)
    // 3 Desert-Tan Vanguard Mechs (Image 2) along East Bay Row (X = +44, Z = +28, +2, -24)
    // 2 Gunmetal-Black Heavy Siege Mechs (Image 3) in Deep Calibration Bays (X = +22, Z = +15, -15)
    // ------------------------------------------------------------------------
    const mechSpecs = [
      { id: 'MECH-VANGUARD-01', pos: [44.0, 0,  28.0], yaw: -Math.PI * 0.5, variant: 'TAN',   phase: 0.0 },
      { id: 'MECH-VANGUARD-02', pos: [44.0, 0,   2.0], yaw: -Math.PI * 0.5, variant: 'TAN',   phase: 1.8 },
      { id: 'MECH-VANGUARD-03', pos: [44.0, 0, -24.0], yaw: -Math.PI * 0.5, variant: 'TAN',   phase: 3.4 },
      { id: 'MECH-SIEGE-04',    pos: [22.0, 0,  15.0], yaw:  0.0,           variant: 'BLACK', phase: 0.9 },
      { id: 'MECH-SIEGE-05',    pos: [22.0, 0, -19.0], yaw:  0.0,           variant: 'BLACK', phase: 2.7 }
    ];

    mechSpecs.forEach((ms, mIdx) => {
      const mechData = {
        ...ms,
        torsoYaw: 0,
        torsoPitch: 0,
        leftArmPitch: 0,
        rightArmPitch: 0,
        diagnosticTimer: 0
      };
      this.mechBays.push(mechData);

      // Attach 2 Safety-Yellow Robotic Gantry Servicing Arms per Mech (10 Yellow Mech-Bay Robots — Image 3!)
      // Mounted on heavy steel plinths on the Mech Pedestal at local (±5.15, 1.55, +2.35),
      // welding/calibrating the Mech's massive shin & knee armor plates at local (±3.40, 4.35, +0.95)!
      const cy = Math.cos(ms.yaw), sy = Math.sin(ms.yaw);
      const localToWorld = (lx, ly, lz) => [
        ms.pos[0] + lx * cy + lz * sy,
        ms.pos[1] + ly,
        ms.pos[2] - lx * sy + lz * cy
      ];

      for (const side of [-1, 1]) {
        const bPos = localToWorld(side * 5.05, 1.55, 2.25);
        const sOrigin = localToWorld(side * 3.35, 4.45, 0.85);
        const nWorld = [side * cy, 0.15, -side * sy];

        this.robotArms.push({
          id: `MECH-ARM-${mIdx + 1}${side < 0 ? 'L' : 'R'}`,
          type: 'MECH_YELLOW',
          color: [0.90, 0.68, 0.10, 1.0], // Safety Yellow Servicing Arms from Reference Image 3!
          basePos: bPos,
          shoulderPos: [bPos[0], bPos[1] + 1.60, bPos[2]],
          seamOrigin: sOrigin,
          seamSpanY: 1.15,
          seamSpanZ: 0.85,
          seamNormal: nWorld,
          phase: mIdx * 1.5 + (side > 0 ? 1.2 : 0.0),
          speed: 0.72,
          weldingActive: true,
          overdriveTimer: 0,
          yaw: 0,
          shoulderPitch: 0,
          elbowPitch: 0,
          tipWorld: sOrigin.slice()
        });
      }
    });

    // ------------------------------------------------------------------------
    // 3. OVERHEAD BRIDGE CRANES ON GROUNDED HIGH-BAY RUNWAY BEAMS (4 Active Cranes!)
    // BUG FIX (cranes clipping through walls/columns): girder spans are sized STRICTLY to the clear
    // rail-to-rail gauge inboard of the column corbels, so end-trucks never touch the white columns:
    //   West Hall: runways at X = -54.5 / -14.5 (column X=-12 face is at -13.55, west wall at -56)
    //     -> girder span = 40.0m centered X = -34.0 (girder ends X = -54 .. -14, end-trucks ride rails)
    //   East Hall: runways at X = +14.5 / +55.5 (column X=+10 face is at +11.55, east wall at +62)
    //     -> girder span = 41.0m centered X = +35.0 (girder ends X = +14.5 .. +55.5)
    // Travel is clamped to zMin/zMax = -46/+40, well inside the runway end-stop bumpers at Z = -49/+43.
    // Trolley excursion is clamped to +/- (span/2 - 4.0) so the trolley never reaches the end-trucks.
    // ------------------------------------------------------------------------
    this.overheadCranes = [
      {
        id: 'CRANE-WEST-01', hall: 'A', centerX: -34.0, span: 40.0, railY: 17.6,
        zMin: -46, zMax: 40, z: 22, trolleyX: -4.0, cableLen: 1.5,
        maxCableLen: 1.5, phase: 0.0, speed: 0.24, callTarget: null
      },
      {
        id: 'CRANE-WEST-02', hall: 'A', centerX: -34.0, span: 40.0, railY: 17.6,
        zMin: -46, zMax: 40, z: -24, trolleyX: 6.5, cableLen: 1.5,
        maxCableLen: 1.5, phase: 2.6, speed: 0.21, callTarget: null
      },
      {
        id: 'CRANE-EAST-01', hall: 'B', centerX: 35.0, span: 41.0, railY: 19.6,
        zMin: -46, zMax: 40, z: 16, trolleyX: -8.0, cableLen: 1.5,
        maxCableLen: 1.5, phase: 1.1, speed: 0.20, callTarget: null
      },
      {
        id: 'CRANE-EAST-02', hall: 'B', centerX: 35.0, span: 41.0, railY: 19.6,
        zMin: -46, zMax: 40, z: -22, trolleyX: 9.0, cableLen: 1.5,
        maxCableLen: 1.5, phase: 3.8, speed: 0.23, callTarget: null
      }
    ];

    // ------------------------------------------------------------------------
    // 4. HALL C (NORTH FOUNDRY WING, Z = -55): 2 HEAVY 4,000-TON HYDRAULIC FORGING PRESSES
    //    + POWERED ROLLER CONVEYOR MOVING RED-HOT ARMOR BILLETS!
    // ------------------------------------------------------------------------
    this.forgePresses = [
      { id: 'FORGE-PRESS-01', pos: [-16.0, 0, -54.0], ramY: 4.8, phase: 0.0, cycleSpeed: 1.35, stamped: false },
      { id: 'FORGE-PRESS-02', pos: [ 16.0, 0, -54.0], ramY: 4.8, phase: Math.PI, cycleSpeed: 1.35, stamped: false }
    ];

    // 6 Glowing Steel Armor Billets riding on the grounded North Foundry Roller Conveyor (X = -46 .. +46 at Z = -54, Y = 1.45m)
    for (let i = 0; i < 6; i++) {
      this.hotBillets.push({
        x: -45 + i * 18.0,
        y: 1.48,
        z: -54.0,
        tempGlow: 1.0
      });
    }

    // ------------------------------------------------------------------------
    // 5. 8 AUTONOMOUS YELLOW LiDAR AGV LOGISTICS CARTS (Reference Image 1 — ZERO HUMANS!)
    // Driving closed rectangular logistics loops along the Central Aisle (X = -4, +4) and Hall A/B Transfer Lanes
    // ------------------------------------------------------------------------
    const agvWaypointsA = [
      [-12.5, 42], [-12.5, -42], [-3.5, -42], [-3.5, 42]
    ];
    const agvWaypointsB = [
      [3.5, 42], [3.5, -42], [11.5, -42], [11.5, 42]
    ];
    for (let i = 0; i < 8; i++) {
      const path = (i < 4) ? agvWaypointsA : agvWaypointsB;
      const wpIdx = i % path.length;
      const nextIdx = (wpIdx + 1) % path.length;
      const frac = (i * 0.27) % 1.0;
      const x = path[wpIdx][0] + (path[nextIdx][0] - path[wpIdx][0]) * frac;
      const z = path[wpIdx][1] + (path[nextIdx][1] - path[wpIdx][1]) * frac;
      this.agvVehicles.push({
        id: `AGV-BOT-0${i + 1}`,
        path,
        wpIdx: nextIdx,
        pos: [x, 0.0, z],
        yaw: 0,
        speed: 5.8 + (i % 3) * 0.9
      });
    }

    // ------------------------------------------------------------------------
    // 6. STEEL PRODUCTION & MOLTEN FOUNDRY WING (North, Z = -150 .. -68): 3 OVERHEAD
    //    TILTING MOLTEN-STEEL LADLES pouring into tundish vats + CONTINUOUS BILLET CASTER
    //    + 4 WHITE MINSTER-STYLE STAMPING PRESSES on a blue conveyor line!
    // ------------------------------------------------------------------------
    const ladleXs = [-30.0, 0.0, 30.0];
    ladleXs.forEach((lx, i) => {
      this.moltenLadles.push({
        id: `LADLE-MOLTEN-0${i + 1}`,
        pos: [lx, 11.0, -110.0],   // Trunnion pivot height; yoke hanger reaches monorail at Y = 16.2m
        vatPos: [lx, 0.0, -107.8], // Tundish vat receiving the pour stream
        tilt: 0.0,                  // 0 = upright, ~0.62 rad = full pour tilt
        pour: 0.0,                  // 0..1 pour stream intensity
        phase: i * 2.2,
        speed: 0.42 + i * 0.07
      });
    });

    // 10 Glowing red-hot slab strands riding the inclined continuous caster (X = -50 .. +50 at Z = -130)
    for (let i = 0; i < 10; i++) {
      this.casterStrands.push({
        x: -50 + i * 11.1,
        y: 2.35,
        z: -130.0,
        speed: 2.6 + (i % 3) * 0.3
      });
    }

    // 4 White Minster-style heavy stamping presses straddling the blue conveyor at Z = -92
    const minsterXs = [-45.0, -15.0, 15.0, 45.0];
    minsterXs.forEach((mx, i) => {
      this.minsterPresses.push({
        id: `MINSTER-PRESS-0${i + 1}`,
        pos: [mx, 0.0, -92.0],
        ramY: 6.4,
        phase: i * (Math.PI * 0.5),
        cycleSpeed: 1.15,
        stamped: false
      });
    });
    // 8 Armor plates riding the Minster conveyor (X = -52 .. +52 at Z = -92, Y = 1.45m)
    for (let i = 0; i < 8; i++) {
      this.minsterBillets.push({
        x: -52 + i * 15.0,
        y: 1.48,
        z: -92.0,
        tempGlow: 0.55
      });
    }

    // ------------------------------------------------------------------------
    // 7. AUTOMATED STEEL & PARTS STORAGE VAULT (East, X = +62 .. +150): 2 ASRS STACKER
    //    CRANES riding floor/ceiling guide rails in aisles at Z = -22 and Z = +22!
    // ------------------------------------------------------------------------
    this.stackerCranes = [
      {
        id: 'ASRS-STACKER-01', aisleZ: -22.0, x: 85.0, xMin: 72.0, xMax: 143.0,
        carriageY: 6.0, phase: 0.0, speed: 0.16, callTarget: null
      },
      {
        id: 'ASRS-STACKER-02', aisleZ: 22.0, x: 120.0, xMin: 72.0, xMax: 143.0,
        carriageY: 14.0, phase: 2.4, speed: 0.13, callTarget: null
      }
    ];

    // ------------------------------------------------------------------------
    // 8. FINISHED PRODUCTS & PARTS MEGA-HANGAR "BAY 003" (South, Z = +58 .. +160):
    //    Central yellow rotating twin-boom hub crane + 4 cargo AGVs + staged finished
    //    gunships & Titan mechs on illuminated landing pads (ZERO human figures!)!
    // ------------------------------------------------------------------------
    this.rotaryCrane = {
      id: 'HANGAR-ROTARY-CRANE-01',
      pos: [0.0, 28.0, 110.0], // Hung from Bay 003 roof structure (Y = 28m)
      yaw: 0.0,
      speed: 0.10,
      callTarget: null
    };

    const hangarLoop = [
      [-46.0, 84.0], [46.0, 84.0], [46.0, 152.0], [-46.0, 152.0]
    ];
    for (let i = 0; i < 4; i++) {
      const wpIdx = i % hangarLoop.length;
      const nextIdx = (wpIdx + 1) % hangarLoop.length;
      const frac = (i * 0.31) % 1.0;
      const x = hangarLoop[wpIdx][0] + (hangarLoop[nextIdx][0] - hangarLoop[wpIdx][0]) * frac;
      const z = hangarLoop[wpIdx][1] + (hangarLoop[nextIdx][1] - hangarLoop[wpIdx][1]) * frac;
      this.hangarAGVs.push({
        id: `HANGAR-AGV-0${i + 1}`,
        path: hangarLoop,
        wpIdx: nextIdx,
        pos: [x, 0.0, z],
        yaw: 0,
        speed: 4.6 + (i % 3) * 0.7
      });
    }

    // Staged finished products on the 4 circular Bay 003 landing pads
    this.finishedGunships = [
      { id: 'FINISHED-GUNSHIP-01', pos: [-30.0, 0.0, 90.0], yaw: 0.0 },
      { id: 'FINISHED-GUNSHIP-02', pos: [30.0, 0.0, 130.0], yaw: Math.PI * 0.5 }
    ];
    this.finishedMechs = [
      { id: 'FINISHED-MECH-01', pos: [30.0, 0.0, 90.0], yaw: -Math.PI * 0.5, variant: 'TAN' },
      { id: 'FINISHED-MECH-02', pos: [-30.0, 0.0, 130.0], yaw: Math.PI * 0.5, variant: 'BLACK' }
    ];
  }

  _buildCameraBookmarks() {
    return [
      {
        label: '1: Gunship Robotic Line (Image 1)',
        pos: [-16.5, 9.8, 43.5],
        target: [-34.5, 3.8, 12.0]
      },
      {
        label: '2: Vanguard Tan Mech Bays (Image 2)',
        pos: [26.5, 4.2, 16.5],
        target: [44.0, 8.2, 2.0]
      },
      {
        label: '3: Black Siege Mech Uplight (Image 3)',
        pos: [22.0, 4.6, 31.5],
        target: [22.0, 8.4, 15.0]
      },
      {
        label: '4: Close-Up KUKA Robotic Welders',
        pos: [-24.8, 4.4, 14.5],
        target: [-32.5, 3.6, 8.0]
      },
      {
        label: '5: 4,000-Ton Forge Presses & Conveyor',
        pos: [0.0, 6.8, -36.5],
        target: [-10.0, 3.5, -54.0]
      },
      {
        label: '6: High Catwalk & Bridge Cranes',
        pos: [-2.0, 15.2, 46.0],
        target: [-18.0, 9.5, -10.0]
      },
      {
        label: '7: Grand Mega-Plant Mezzanine Vista',
        pos: [0.0, 19.5, 55.0],
        target: [2.0, 6.5, -18.0]
      },
      {
        label: '8: Molten Foundry & Ladles',
        pos: [0.0, 13.5, -90.0],
        target: [0.0, 7.0, -116.0]
      },
      {
        label: '9: ASRS Storage Vault',
        pos: [80.0, 9.0, 22.0],
        target: [140.0, 12.0, 22.0]
      },
      {
        label: '0: BAY 003 Hangar',
        pos: [0.0, 14.0, 86.0],
        target: [0.0, 9.0, 130.0]
      }
    ];
  }

  // ==========================================================================
  // BUILD COMPLETE GROUNDED MEGA-PLANT BUILDING ARCHITECTURE & STATIC INSTALLATIONS
  // ==========================================================================
  _buildAllStaticAndDynamicMeshes() {
    const plantOpaque = new MeshBuilder();
    const plantGlass = new MeshBuilder();

    // Architectural Materials
    const floorBaseCol = [0.22, 0.24, 0.27, 1.0];
    const whiteColumnCol = [0.86, 0.89, 0.92, 1.0]; // Reference Image 1 Clean White Structural Pillars!
    const darkSteelCol = [0.15, 0.17, 0.20, 1.0];
    const trussGreyCol = [0.34, 0.38, 0.43, 1.0];
    const mechWallSlate = [0.20, 0.23, 0.28, 1.0];  // Reference Image 2 Buttressed Mech Hall Walls!
    const mechWallBlue = [0.16, 0.24, 0.35, 1.0];
    const hazardYellow = [0.88, 0.68, 0.12, 1.0];
    const safetyBlue = [0.10, 0.35, 0.82, 1.0];

    const matFloor = { metallic: 0.45, roughness: 0.26, emissive: 0.0, matType: 4.0 };
    const matConcrete = { metallic: 0.08, roughness: 0.68, emissive: 0.0, matType: 3.0 };
    const matSteel = { metallic: 0.82, roughness: 0.32, emissive: 0.0, matType: 0.0 };
    const matTruss = { metallic: 0.76, roughness: 0.36, emissive: 0.0, matType: 0.0 };
    const matEnamel = { metallic: 0.42, roughness: 0.34, emissive: 0.0, matType: 5.0 };
    const matCeilingLight = { metallic: 0.1, roughness: 0.15, emissive: 4.8, matType: 1.0 };
    const matSkylightGlass = { metallic: 0.88, roughness: 0.08, emissive: 0.55, matType: 2.0 };

    // Facility Bounds: Main Hall X in [-60 .. +62], Z in [-68 .. +58], Roof Y = 24.0m
    // Expanded Campus: Foundry Wing Z in [-150 .. -68], Storage Vault X in [+62 .. +150],
    // Bay 003 Hangar Z in [+58 .. +160] — all on ONE continuous grounded foundation slab!
    const X_MIN = -60, X_MAX = 62;
    const Z_MIN = -68, Z_MAX = 58;
    const ROOF_Y = 24.0;
    const CAMPUS_X_MIN = -62, CAMPUS_X_MAX = 152;
    const CAMPUS_Z_MIN = -152, CAMPUS_Z_MAX = 162;

    // 1. CONTINUOUS GROUNDED REINFORCED INDUSTRIAL FLOOR SLAB (y = -0.6 .. 0.0)
    // One unbroken foundation under the whole multi-wing campus (ZERO floating buildings!).
    // Procedural shader renders polished epoxy finish, concrete expansion joints,
    // AND exact Red/White diagonal "KEEP CLEAR" zones in front of the Gunship Bays (Image 1)!,
    // PLUS Bay 003 landing-pad circles / chevron lanes, Storage Vault aisle lines, and
    // Foundry hazard zones (see renderer.js matType 4.0 floor shader).
    plantOpaque.addBoxYSpan(
      (CAMPUS_X_MIN + CAMPUS_X_MAX) * 0.5, -0.6, 0.0, (CAMPUS_Z_MIN + CAMPUS_Z_MAX) * 0.5,
      CAMPUS_X_MAX - CAMPUS_X_MIN, CAMPUS_Z_MAX - CAMPUS_Z_MIN, floorBaseCol, matFloor, 0.10
    );

    // Recessed Steel AGV Guide Rails flush in Central Logistics Aisle (X = -12.5, -3.5, +3.5, +11.5)
    for (const rx of [-12.5, -3.5, 3.5, 11.5]) {
      plantOpaque.addBoxYSpan(rx - 0.6, 0.0, 0.02, 0.0, 0.14, 88.0, darkSteelCol, matSteel, 0.5);
      plantOpaque.addBoxYSpan(rx + 0.6, 0.0, 0.02, 0.0, 0.14, 88.0, darkSteelCol, matSteel, 0.5);
    }

    // 2. HALL A (WEST WING): WHITE ARCHITECTURAL COLUMNS ("01C", "02C", "03C"), FROSTED GLASS CURTAIN WALL,
    //    ELEVATED MEZZANINE CATWALKS & CRANE RUNWAYS (Exact match to Reference Image 1!)
    const colZs = [42, 19, -3, -25, -47];
    // Column rows at X = -56 (West Facade), X = -12 (Central Spine West Row), X = +10 (Central Spine East Row)
    for (const cz of colZs) {
      // Central Spine Massive White Rectangular Concrete-Clad Columns (Image 1!)
      for (const cx of [-12.0, 10.0]) {
        // Dark steel base plinth bolted to floor (y = 0 .. 0.6m)
        plantOpaque.addBoxYSpan(cx, 0.0, 0.6, cz, 3.4, 3.4, darkSteelCol, matSteel, 0.5);
        // Red safety bumper trim around base of white column (exact detail from Image 1!)
        plantOpaque.addBoxYSpan(cx, 0.0, 0.25, cz, 3.6, 3.6, [0.78, 0.16, 0.14, 1.0], matEnamel, 0.5);
        // Clean White Architectural Column rising all the way from y = 0.6m to Roof Truss at y = 24.0m!
        plantOpaque.addBoxYSpan(cx, 0.6, ROOF_Y, cz, 3.1, 3.1, whiteColumnCol, matConcrete, 0.2);
        // Industrial Black Bay Stencil Bars ("01C / 02C / 03C" graphic band at y = 7.5..9.5m)
        plantOpaque.addBoxYSpan(cx + (cx < 0 ? -1.58 : 1.58), 7.4, 9.2, cz, 0.06, 1.9, darkSteelCol, matSteel, 0.8);
        // Ground-floor Recessed Access Door Frame in base of column (exact detail from Image 1!)
        plantOpaque.addBoxYSpan(cx + (cx < 0 ? 1.57 : -1.57), 0.0, 2.6, cz, 0.08, 1.6, [0.12, 0.14, 0.16, 1.0], matSteel, 0.8);
        // Upper Mezzanine Catwalk Doorway at y = 11.5m
        plantOpaque.addBoxYSpan(cx + (cx < 0 ? 1.57 : -1.57), 11.5, 13.9, cz, 0.08, 1.3, [0.18, 0.20, 0.24, 1.0], matSteel, 0.8);
        // Heavy Steel Crane Corbel Bracket jutting out to support the Overhead Crane Runway I-Beam!
        // BUG FIX: corbels reach inboard to the NEW runway gauge (X = -14.5 / +14.5) so the runway
        // I-beams sit fully on steel — the old corbels stopped short and the rails pierced the columns.
        const corbelSide = cx < 0 ? -1 : 1;
        plantOpaque.addBoxYSpan(cx + corbelSide * 3.8, 16.2, 17.5, cz, 2.4, 1.2, trussGreyCol, matSteel, 0.4);
      }

      // West Exterior Structural Mullion Pillars (X = -56.0, y = 0 .. 24.0m)
      plantOpaque.addBoxYSpan(-56.0, 0.0, ROOF_Y, cz, 2.2, 2.4, whiteColumnCol, matConcrete, 0.2);
      plantOpaque.addBoxYSpan(-54.4, 16.2, 17.5, cz, 1.4, 1.2, trussGreyCol, matSteel, 0.4);
    }

    // West Frosted Industrial Daylight Curtain-Wall Windows (X = -56.5, Z = -48 .. +52, y = 3.5 .. 22.5m — Image 1!)
    plantOpaque.addBoxYSpan(-56.5, 0.0, 3.5, -2.0, 1.2, 118.0, whiteColumnCol, matConcrete, 0.2);
    plantGlass.addBoxYSpan(-56.4, 3.5, 22.5, -2.0, 0.22, 106.0, [0.85, 0.93, 1.0, 0.52], matSkylightGlass, 0.25);
    // Vertical & Horizontal Window Mullion Grid along West Glass Wall
    for (let mz = -50; mz <= 50; mz += 5.0) {
      plantOpaque.addBoxYSpan(-56.2, 3.5, 22.5, mz, 0.28, 0.24, trussGreyCol, matSteel, 0.5);
    }
    for (const my of [8.0, 12.5, 17.0, 22.5]) {
      plantOpaque.addBoxYSpan(-56.2, my - 0.15, my + 0.15, -2.0, 0.32, 108.0, trussGreyCol, matSteel, 0.5);
    }

    // South Entrance Bulkhead Wall (Z = +58) with Daylight Clerestory Glass Ribbon
    // BUG FIX / EXPANSION: lower wall is now a PORTAL WALL with a 9m x 5.8m blast-door opening
    // (X = -4.5 .. +4.5) so the sci-fi corridor to Bay 003 Hangar passes through cleanly!
    plantOpaque.addPortalWallX(Z_MAX, 1.8, X_MIN, X_MAX, 0.0, 13.0, -5.35, 5.35, 6.45, mechWallSlate, matConcrete, 0.15);
    // Blast-door portal frame trim around the corridor opening (red AEGIS graphic band!)
    plantOpaque.addBoxYSpan(-5.35, 6.45, 7.0, Z_MAX, 0.5, 2.0, [0.82, 0.12, 0.10, 1.0], matEnamel, 0.5);
    plantGlass.addBoxYSpan(1.0, 13.0, 22.5, Z_MAX, 118.0, 0.25, [0.84, 0.92, 1.0, 0.48], matSkylightGlass, 0.25);
    plantOpaque.addBoxYSpan(1.0, 22.5, ROOF_Y + 0.8, Z_MAX, 124.0, 1.8, darkSteelCol, matSteel, 0.2);

    // North Foundry Back Wall (Z = -68) — Heavy Buttressed Concrete & Steel Wall (Image 1 right-background!)
    // BUG FIX / EXPANSION: PORTAL WALL with 9m x 5.8m opening (X = -4.5 .. +4.5) to the Foundry Wing!
    plantOpaque.addPortalWallX(Z_MIN, 2.0, X_MIN, X_MAX, 0.0, ROOF_Y + 0.8, -5.35, 5.35, 6.45, [0.32, 0.35, 0.39, 1.0], matConcrete, 0.15);
    plantOpaque.addBoxYSpan(0.0, 6.45, 7.0, Z_MIN, 10.7, 2.2, [0.82, 0.12, 0.10, 1.0], matEnamel, 0.5);
    for (let bx = -52; bx <= 54; bx += 10.6) {
      if (Math.abs(bx) < 7.0) continue; // Keep the corridor portal opening clear of buttresses!
      // Angled concrete/steel industrial buttresses grounded to floor!
      plantOpaque.addBoxYSpan(bx, 0.0, 19.5, Z_MIN + 1.8, 1.6, 2.8, [0.26, 0.29, 0.33, 1.0], matConcrete, 0.2);
    }

    // 3. HALL B (EAST MECH WING, X = +62): HEAVY ARMORED MILITARY HANGAR WALL WITH HAZARD STRIPES & VENT SHAFTS (Image 2!)
    // BUG FIX / EXPANSION: PORTAL WALL with 9m x 5.8m opening (Z = -4.5 .. +4.5) to the Storage Vault!
    plantOpaque.addPortalWallZ(X_MAX, 2.2, Z_MIN, Z_MAX, 0.0, ROOF_Y + 0.8, -5.35, 5.35, 6.45, mechWallSlate, matSteel, 0.18);
    plantOpaque.addBoxYSpan(X_MAX, 6.45, 7.0, 0.0, 2.4, 10.7, [0.82, 0.12, 0.10, 1.0], matEnamel, 0.5);
    for (let bz = -52; bz <= 48; bz += 13.0) {
      if (Math.abs(bz) < 7.0) continue; // Keep the corridor portal opening clear of buttresses!
      // Towering Ribbed Mech-Bay Buttress Pillars with Vertical Perforated Ladder Strips (exact cue from Image 2!)
      plantOpaque.addBoxYSpan(X_MAX - 2.2, 0.0, ROOF_Y, bz, 2.8, 2.4, darkSteelCol, matSteel, 0.25);
      plantOpaque.addBoxYSpan(X_MAX - 3.65, 2.5, 20.5, bz, 0.16, 0.95, [0.68, 0.62, 0.36, 1.0], matEnamel, 0.6);
      // Blue-Slate Recessed Wall Panels + Yellow/Black Hazard Band between pillars (Image 2!)
      if (bz < 45) {
        plantOpaque.addBoxYSpan(X_MAX - 1.2, 5.5, 11.5, bz + 6.5, 0.4, 9.8, mechWallBlue, matEnamel, 0.3);
        plantOpaque.addBoxYSpan(X_MAX - 1.35, 7.6, 9.0, bz + 6.5, 0.45, 6.2, hazardYellow, matEnamel, 0.6);
        // Backlit Frosted Ventilation Light Windows in Mech Bay Back Wall (Image 2!)
        plantOpaque.addBoxYSpan(X_MAX - 1.15, 3.2, 6.2, bz + 6.5, 0.2, 2.8, [0.85, 0.94, 1.0, 1.0], matCeilingLight, 1.0);
      }
    }

    // 4. CONTINUOUS HIGH-BAY CRANE RUNWAY I-BEAMS (Supported directly on Column Corbels — ZERO floating!)
    // BUG FIX (cranes through walls/columns): runways moved INBOARD to the clear gauge so they never
    // pierce the white columns at X = -12 / +10 (column faces at -13.55 / +11.55):
    //   Hall A Runways at X = -54.5 and X = -14.5, Y = 17.5m (girder span 40.0m, center X = -34)
    //   Hall B Runways at X = +14.5 and X = +55.5, Y = 19.5m (girder span 41.0m, center X = +35)
    // Buffered runway END-STOP bumpers at Z = -49 and Z = +43 — cranes clamp to Z = -46 .. +40,
    // a full 3m clear of every bumper and wall!
    for (const rx of [-54.5, -14.5]) {
      plantOpaque.addBoxYSpan(rx, 16.8, 17.6, -3.0, 0.95, 96.0, hazardYellow, matEnamel, 0.3);
      plantOpaque.addBoxYSpan(rx, 17.6, 17.75, -3.0, 0.45, 96.0, [0.75, 0.78, 0.82, 1.0], matSteel, 0.5);
      // Red buffered end-stop bumpers (Z = -49 / +43) bolted to the runway ends!
      for (const ez of [-49.0, 43.0]) {
        plantOpaque.addBoxYSpan(rx, 16.8, 18.6, ez, 1.3, 1.1, [0.82, 0.16, 0.12, 1.0], matEnamel, 0.5);
      }
    }
    for (const rx of [14.5, 55.5]) {
      plantOpaque.addBoxYSpan(rx, 18.8, 19.6, -3.0, 0.95, 96.0, hazardYellow, matEnamel, 0.3);
      plantOpaque.addBoxYSpan(rx, 19.6, 19.75, -3.0, 0.45, 96.0, [0.75, 0.78, 0.82, 1.0], matSteel, 0.5);
      for (const ez of [-49.0, 43.0]) {
        plantOpaque.addBoxYSpan(rx, 18.8, 19.6, ez, 1.3, 1.1, [0.82, 0.16, 0.12, 1.0], matEnamel, 0.5);
      }
    }
    // Outer Hall B runway corbels jutting west from the east-wall buttress pillars (X = 55.0 .. 59.0)
    for (let bz = -52; bz <= 48; bz += 13.0) {
      if (Math.abs(bz) < 7.0) continue;
      plantOpaque.addBoxYSpan(57.0, 18.2, 19.5, bz, 4.0, 1.2, trussGreyCol, matSteel, 0.4);
    }

    // ------------------------------------------------------------------------
    // 5. ELEVATED MEZZANINE WALKWAY NETWORK (Y = 11.55 .. 11.72m)
    //    BUG FIX #1 (`image-1.png`) — catwalks NO LONGER impale the big white columns.
    //      * Transverse cross-bridges are shifted into the clear column BAYS at Z = 30.5 / 8 / -14 / -36,
    //        exactly mid-span between the column rows at Z = 42 / 19 / -3 / -25 / -47.
    //      * The only catwalk that touches a column is a short DOCKING LANDING that lands perfectly
    //        flush (0.05m clearance) on the column's east face with a real door frame — never clipped
    //        through it, and never left dangling in mid-air.
    //    BUG FIX #2 (`image-2.png`) — every crossing is built from NON-OVERLAPPING deck segments:
    //      * The longitudinal spine deck is SPLIT at each crossing; the junction plate belongs to the
    //        cross-bridge ONLY, so no two deck boxes are ever coplanar (zero z-fighting).
    //      * All guardrails use addSegmentedRailX/Z with exact gaps at each junction so the crossroads
    //        are open and walkable instead of being fenced shut by crossing rails.
    // ------------------------------------------------------------------------
    const DECK_Y0 = 11.55, DECK_Y1 = 11.72;      // Deck slab underside / walking surface
    const SPINE_X0 = -3.6, SPINE_X1 = 1.6;       // Longitudinal spine deck edges (5.2m wide)
    const CROSS_HALF = 1.1;                      // Cross-bridge half-width (2.2m clear walking width)
    const COL_W_FACE = -13.55, COL_E_FACE = -10.45; // West column row faces (X = -12 column, 3.1m square)
    const CROSS_ZS = [30.5, 8.0, -14.0, -36.0];  // Clear mid-bay cross-bridge centre lines

    // -- A. TRUSS + DECK SUBSTRUCTURE (truss girders below the deck, deck plates on top) ----
    // Each cross-bridge gets its own steel truss girder tucked UNDER the deck (never intersecting
    // the spine girder), so the two walkways never share the same steel volume.
    for (const cz of CROSS_ZS) {
      plantOpaque.addTrussSpan([-54.5, 11.2, cz], [SPINE_X0 - 0.05, 11.2, cz], 0.7, 1.4, trussGreyCol, matTruss, 4.5);
    }
    // Longitudinal spine girder, split around each cross-bridge truss (no interpenetration!)
    {
      const breaks = [-52.0, ...[...CROSS_ZS].sort((a, b) => a - b).flatMap(z => [z - 1.25, z + 1.25]), 54.0];
      for (let i = 0; i < breaks.length; i += 2) {
        const a = breaks[i], b = breaks[i + 1];
        if (b - a < 0.4) continue;
        plantOpaque.addTrussSpan([-1.0, 11.2, a], [-1.0, 11.2, b], 0.7, 2.6, trussGreyCol, matTruss, 4.0);
      }
    }

    // -- B. DECK PLATES: spine split at every junction, cross-bridges own the junction plates ----
    const deckCol = [0.24, 0.27, 0.31, 1.0];
    const deckColSpine = [0.22, 0.25, 0.29, 1.0];
    // Spine deck segments (stop CROSS_HALF short of every crossing so nothing overlaps)
    {
      const breaks = [-52.0, ...[...CROSS_ZS].sort((a, b) => a - b).flatMap(z => [z - CROSS_HALF, z + CROSS_HALF]), 54.0];
      for (let i = 0; i < breaks.length; i += 2) {
        const a = breaks[i], b = breaks[i + 1];
        if (b - a < 0.2) continue;
        plantOpaque.addBoxYSpan((SPINE_X0 + SPINE_X1) * 0.5, DECK_Y0, DECK_Y1, (a + b) * 0.5,
          SPINE_X1 - SPINE_X0, b - a, deckColSpine, matSteel, 0.35);
      }
    }
    // Cross-bridge deck plates run from the west wall to the spine's east edge, PASSING OVER the
    // junction (these plates are the ONLY geometry at the junction — no coplanar duplicates!)
    for (const cz of CROSS_ZS) {
      plantOpaque.addBoxYSpan((-54.5 + SPINE_X1) * 0.5, DECK_Y0, DECK_Y1, cz,
        SPINE_X1 - (-54.5), CROSS_HALF * 2, deckCol, matSteel, 0.4);
      // Yellow safety nosings on both long edges of every cross-bridge (visible walkway edges!)
      for (const s of [-1, 1]) {
        plantOpaque.addBoxYSpan((-54.5 + SPINE_X1) * 0.5, DECK_Y1, DECK_Y1 + 0.03, cz + s * (CROSS_HALF - 0.09),
          SPINE_X1 - (-54.5), 0.16, hazardYellow, matEnamel, 0.6);
      }
    }
    // Spine nosing strips, split identically to the deck segments
    for (const s of [SPINE_X0, SPINE_X1]) {
      const breaks = [-52.0, ...[...CROSS_ZS].sort((a, b) => a - b).flatMap(z => [z - CROSS_HALF, z + CROSS_HALF]), 54.0];
      for (let i = 0; i < breaks.length; i += 2) {
        const a = breaks[i], b = breaks[i + 1];
        if (b - a < 0.2) continue;
        plantOpaque.addBoxYSpan(s + (s < 0 ? 0.09 : -0.09), DECK_Y1, DECK_Y1 + 0.03, (a + b) * 0.5,
          0.16, b - a, hazardYellow, matEnamel, 0.6);
      }
    }

    // -- C. OPEN INTERSECTION GUARDRAILS (segmented with exact mitred gaps at every junction) ----
    const crossGapX = [[SPINE_X0 - 0.18, SPINE_X1 + 0.18]];  // Opening where cross-bridges meet the spine
    const landingGapZ = [42, 19, -3, -25, -47].map(z => [z - 1.15, z + 1.15]);
    // ONE combined gap list (cross-bridge junctions + column docking landings) so each spine rail is
    // emitted exactly once — no duplicated rails, no z-fighting.
    const spineGapZ = CROSS_ZS.map(z => [z - CROSS_HALF - 0.18, z + CROSS_HALF + 0.18]).concat(landingGapZ);
    // Spine rails (both sides) split at every crossing → 4-way crossroads stay fully walkable
    // (rails stop at Z = 46.2 where the balcony stair climbs out of the spine, so no rail ever
    //  passes through the stair steps)
    plantOpaque.addSegmentedRailZ(DECK_Y1, SPINE_X0 + 0.10, -52.0, 46.2, spineGapZ, 1.15, 3.8);
    plantOpaque.addSegmentedRailZ(DECK_Y1, SPINE_X1 - 0.10, -52.0, 46.2, spineGapZ, 1.15, 3.8);
    // Cross-bridge rails (both long edges) split around the spine junction; east ends are railed
    // off with a proper end-guard so the walkway terminates cleanly instead of vanishing into air.
    for (const cz of CROSS_ZS) {
      for (const s of [-1, 1]) {
        plantOpaque.addSegmentedRailX(DECK_Y1, cz + s * (CROSS_HALF - 0.10), -54.5, SPINE_X1 - 0.10,
          crossGapX, 1.15, 3.6);
      }
      plantOpaque.addSafetyRailSpan(SPINE_X1 - 0.10, cz - CROSS_HALF + 0.10, SPINE_X1 - 0.10, cz + CROSS_HALF - 0.10,
        DECK_Y1, 1.15, 1.2);
    }

    // -- D. COLUMN DOCKING LANDINGS (flush, door-framed, zero clipping) ----
    // Short landing decks bridge the 6.85m clear gap between the white column east faces
    // (X = -10.45) and the spine west edge (X = -3.6). They land perfectly flush on the column
    // with a 0.05m shadow gap and a real recessed mezzanine door — no geometry passes inside it.
    for (const cz of [42, 19, -3, -25, -47]) {
      const lx0 = COL_E_FACE + 0.05, lx1 = SPINE_X0;
      plantOpaque.addBoxYSpan((lx0 + lx1) * 0.5, DECK_Y0, DECK_Y1, cz, lx1 - lx0, 2.2, deckCol, matSteel, 0.45);
      // Recessed door frame + dark doorway panel set ON the column face (0.04m proud, never inside!)
      plantOpaque.addBoxYSpan(COL_E_FACE - 0.02, DECK_Y1, DECK_Y1 + 2.35, cz, 0.10, 1.9, [0.14, 0.16, 0.19, 1.0], matSteel, 0.9);
      plantOpaque.addBoxYSpan(COL_E_FACE - 0.06, DECK_Y1, DECK_Y1 + 2.35, cz, 0.05, 1.55, [0.10, 0.12, 0.14, 1.0], matSteel, 0.9);
      // Landing guardrails on both long sides, with a gap at the spine junction
      for (const s of [-1, 1]) {
        plantOpaque.addSafetyRailSpan(lx0 + 0.1, cz + s * 1.02, lx1 - 0.2, cz + s * 1.02, DECK_Y1, 1.15, 2.6);
      }
      // Landing mouth is opened by the landingGapZ entries folded into spineGapZ above, so you can
      // actually step off the landing onto the spine.
    }

    // -- E. GROUNDING STAIRS: ship-ladder from the factory floor up to the mezzanine spine ----
    // 11.72m rise at 55° inside the spine footprint at the north end (Z = -62 .. -52) — the whole
    // catwalk network is physically reachable, nothing floats.
    {
      // The ladder DESCENDS northward from the spine's open north end (Z = -52), so no step ever
      // pierces the mezzanine deck plate above it.
      const steps = 42, rise = 11.72 / steps, tread = 0.20;
      const sx = -1.0, sw = 4.4;
      const z0 = -52.0;   // Top of the ladder = deck edge; it lands on the floor at Z = -60.4
      for (let i = 0; i < steps; i++) {
        const yTop = 11.72 - rise * (i + 1);
        const zc = z0 - tread * i - tread * 0.5;
        plantOpaque.addBoxYSpan(sx, Math.max(0.0, yTop - 0.02), yTop, zc, sw, tread + 0.02, [0.26, 0.29, 0.33, 1.0], matSteel, 0.5);
        // Yellow step nosing so the ladder reads clearly from the floor
        plantOpaque.addBoxYSpan(sx, yTop, yTop + 0.025, zc, sw - 0.14, 0.10, hazardYellow, matEnamel, 0.7);
        // Vertical stringer web under every tread (the ladder is a real welded steel flight)
        if (i % 2 === 0) {
          for (const s2 of [-1, 1]) {
            plantOpaque.addBoxYSpan(sx + s2 * (sw * 0.5 - 0.06), 0.0, yTop, zc, 0.16, 0.16, [0.30, 0.33, 0.37, 1.0], matSteel, 0.5);
          }
        }
        // Side stringer handrails (posts every 4th step + continuous sloped rails)
        if (i % 4 === 0) {
          for (const s of [-1, 1]) {
            plantOpaque.addCylinderBetween([sx + s * (sw * 0.5 - 0.08), yTop, zc],
              [sx + s * (sw * 0.5 - 0.08), yTop + 1.05, zc], 0.035, 0.035, 6, [0.72, 0.76, 0.80, 1.0], matSteel);
          }
        }
      }
      for (const s of [-1, 1]) {
        const px = sx + s * (sw * 0.5 - 0.08);
        plantOpaque.addCylinderBetween([px, 1.05, z0 - tread * steps + 0.1], [px, 11.72 + 1.05, z0 - 0.1], 0.04, 0.04, 6, [0.72, 0.76, 0.80, 1.0], matSteel);
      }
    }

    // -- F. SOUTH OBSERVATION MEZZANINE BALCONY (Y = 16.0m) + stair up from the spine ----
    // Deck is built as three plates around a real stairwell opening (X -3.9 .. +2.0, Z 49.0 .. 55.0)
    // so the stair can climb through it — no plate is ever cut through by a stair.
    plantOpaque.addBoxYSpan(-13.45, 16.0, 16.5, 53.5, 19.1, 7.5, [0.20, 0.23, 0.27, 1.0], matSteel, 0.35);
    plantOpaque.addBoxYSpan(13.5, 16.0, 16.5, 53.5, 23.0, 7.5, [0.20, 0.23, 0.27, 1.0], matSteel, 0.35);
    plantOpaque.addBoxYSpan(1.0, 16.0, 16.5, 56.1, 5.9, 2.3, [0.20, 0.23, 0.27, 1.0], matSteel, 0.35);
    // Balcony perimeter guardrails (with the stairwell mouth left open on the north edge)
    plantOpaque.addSegmentedRailX(16.5, 57.2, -23.0, 25.0, [], 1.2, 3.5);           // South edge
    plantOpaque.addSafetyRailSpan(-23.0, 49.8, -23.0, 57.2, 16.5, 1.2, 3.5);        // West end
    plantOpaque.addSafetyRailSpan(25.0, 49.8, 25.0, 57.2, 16.5, 1.2, 3.5);          // East end
    plantOpaque.addSafetyRailSpan(-23.0, 49.8, -3.95, 49.8, 16.5, 1.2, 3.5);        // North edge (west of stair)
    plantOpaque.addSafetyRailSpan(2.05, 49.8, 25.0, 49.8, 16.5, 1.2, 3.5);          // North edge (east of stair)
    // Stairwell opening guard rails (around the hole in the balcony deck)
    plantOpaque.addSafetyRailSpan(-3.95, 49.0, -3.95, 55.0, 16.5, 1.2, 2.6);
    plantOpaque.addSafetyRailSpan(2.05, 55.0, 2.05, 57.2, 16.5, 1.2, 2.6);
    // Support columns grounding the South Mezzanine directly to the floor (ZERO floating steel!)
    for (const mx of [-20.0, 22.0, -3.9, 2.0]) {
      plantOpaque.addBoxYSpan(mx, 0.0, 16.0, 50.6, 1.05, 1.05, darkSteelCol, matSteel, 0.3);
    }
    // Straight stair from the mezzanine spine (Y 11.72) up through the stairwell to Y 16.0
    {
      const steps = 21, rise = (16.0 - DECK_Y1) / steps, tread = 0.40;
      const z0 = 46.4;
      for (let i = 0; i < steps; i++) {
        const yTop = DECK_Y1 + rise * (i + 1);
        const zc = z0 + tread * i + tread * 0.5;
        plantOpaque.addBoxYSpan(-0.95, DECK_Y1, yTop, zc, 5.0, tread + 0.02, [0.25, 0.28, 0.32, 1.0], matSteel, 0.5);
        plantOpaque.addBoxYSpan(-0.95, yTop, yTop + 0.025, zc, 4.84, 0.11, hazardYellow, matEnamel, 0.7);
        if (i % 3 === 0) {
          for (const s of [-1, 1]) {
            const px = -0.95 + s * 2.42;
            plantOpaque.addCylinderBetween([px, yTop, zc], [px, yTop + 1.05, zc], 0.035, 0.035, 6, [0.72, 0.76, 0.80, 1.0], matSteel);
          }
        }
      }
      for (const s of [-1, 1]) {
        const px = -0.95 + s * 2.42;
        plantOpaque.addCylinderBetween([px, DECK_Y1 + 1.05, z0 + 0.2], [px, 16.0 + 1.05, z0 + tread * steps - 0.2], 0.04, 0.04, 6, [0.72, 0.76, 0.80, 1.0], matSteel);
      }
    }

    // 6. FULL-SPAN STEEL ROOF WARREN TRUSSES, INDUSTRIAL SKYLIGHTS & SUSPENDED LED LIGHT BANKS (Image 1 & 2!)
    for (let rz = -60; rz <= 52; rz += 11.2) {
      // Primary Steel Roof Trusses resting directly on West Wall (-56), Spine Columns (-12, +10), and East Wall (+62)!
      plantOpaque.addTrussSpan([-58, 22.8, rz], [-12, 22.8, rz], 1.8, 0.9, trussGreyCol, matTruss, 4.6);
      plantOpaque.addTrussSpan([-12, 22.8, rz], [ 10, 22.8, rz], 1.8, 0.9, trussGreyCol, matTruss, 4.4);
      plantOpaque.addTrussSpan([ 10, 22.8, rz], [ 61, 22.8, rz], 1.8, 0.9, darkSteelCol, matTruss, 4.8);

      // Suspended Rectangular Daylight LED Fixture Grid across Hall A & Central Spine (Exact match to Image 1 ceiling!)
      for (const lx of [-48, -38, -28, -18, -1, 19, 33, 47]) {
        const lightY = lx > 12 ? 20.8 : 19.6;
        // Vertical suspension rods up to roof truss so NO light fixture floats in mid-air!
        plantOpaque.addCylinderBetween([lx - 1.4, lightY, rz], [lx - 1.4, 23.6, rz], 0.04, 0.04, 5, darkSteelCol, matSteel);
        plantOpaque.addCylinderBetween([lx + 1.4, lightY, rz], [lx + 1.4, 23.6, rz], 0.04, 0.04, 5, darkSteelCol, matSteel);
        // Fixture housing + bright emissive diffuser panel
        plantOpaque.addBoxYSpan(lx, lightY, lightY + 0.16, rz, 3.6, 1.35, darkSteelCol, matSteel, 0.5);
        plantOpaque.addBoxYSpan(lx, lightY - 0.06, lightY, rz, 3.4, 1.18, [0.94, 0.97, 1.0, 1.0], matCeilingLight, 1.0);
      }
    }
    // Roof Decking + Overhead Mech-Bay Skylight Strips (Image 2!)
    plantOpaque.addBoxYSpan(-25.0, ROOF_Y, ROOF_Y + 0.7, -5.0, 72.0, 128.0, [0.22, 0.25, 0.29, 1.0], matSteel, 0.1);
    plantOpaque.addBoxYSpan( 24.0, ROOF_Y, ROOF_Y + 0.7, -5.0, 28.0, 128.0, [0.18, 0.20, 0.24, 1.0], matSteel, 0.1);
    plantOpaque.addBoxYSpan( 55.0, ROOF_Y, ROOF_Y + 0.7, -5.0, 16.0, 128.0, [0.18, 0.20, 0.24, 1.0], matSteel, 0.1);
    // Skylight Strip right above Vanguard Mechs (X = +38 .. +47) matching Image 2's gridded ceiling skylight!
    plantGlass.addBoxYSpan(43.0, ROOF_Y - 0.1, ROOF_Y + 0.2, -5.0, 9.5, 110.0, [0.88, 0.95, 1.0, 0.65], matSkylightGlass, 0.4);

    // 7. HALL A: 4 GROUNDED GUNSHIP ASSEMBLY STATIONS, ROBOT PLINTHS, PERIMETER FENCING & OVERHEAD SERVICING GANTRIES (Image 1!)
    const gunshipTemplateBuilder = new MeshBuilder();
    const gunshipMeshBuf = createGunshipOnCradleMesh();

    for (const bay of this.gunshipBays) {
      const [gx, , gz] = bay.pos;
      // Left & Right Raised Steel Plinths for the 6 KUKA Cobalt-Blue Robotic Arms (y = 0 .. 0.36m)
      for (const side of [-1, 1]) {
        const px = gx + side * 5.45;
        plantOpaque.addBoxYSpan(px, 0.0, 0.36, gz, 2.35, 13.8, [0.16, 0.18, 0.21, 1.0], matSteel, 0.4);
        // Perimeter Wire-Frame Safety Guardrails around Robot Workcell (Exact detail from Image 1!)
        plantOpaque.addSafetyRailSpan(px + side * 1.25, gz - 7.2, px + side * 1.25, gz + 7.2, 0.0, 1.05, 2.8);
      }
      // Blue Safety Bollard Posts along Aisle Edge (Image 1 bottom-left blue bollards!)
      for (let bz = gz - 7.5; bz <= gz + 7.5; bz += 3.0) {
        plantOpaque.addCylinderBetween([gx + 13.8, 0.0, bz], [gx + 13.8, 1.05, bz], 0.11, 0.11, 8, safetyBlue, matEnamel);
      }

      // Suspended Overhead Gunship Servicing Gantry Frame connected by rigid steel hangers to Roof Trusses (Image 1!)
      plantOpaque.addBoxYSpan(gx, 9.2, 9.75, gz, 13.5, 16.5, [0.78, 0.81, 0.85, 1.0], matConcrete, 0.3);
      // Red/White hazard trim on gantry fascia
      plantOpaque.addBoxYSpan(gx + 6.78, 9.25, 9.70, gz, 0.06, 15.8, [0.82, 0.20, 0.16, 1.0], matEnamel, 0.6);
      // BUG FIX #3c: the servicing gantry is now carried by FOUR GROUNDED PORTAL LEGS standing on the
      // slab outboard of the robot plinths (Y = 0 .. 9.75m) instead of full-height hanger columns that
      // used to rise through the bridge-crane travel envelope at Y = 17.6..19.3m. The crane's sweep
      // is therefore completely clear, and the gantry is genuinely grounded rather than hung in air.
      for (const hx of [gx - 7.4, gx + 7.4]) {
        for (const hz of [gz - 7.8, gz + 7.8]) {
          plantOpaque.addBoxYSpan(hx, 0.0, 9.75, hz, 0.5, 0.5, trussGreyCol, matSteel, 0.4);
          // Bolted base plate + diagonal knee brace back to the gantry plate
          plantOpaque.addBoxYSpan(hx, 0.0, 0.35, hz, 1.0, 1.0, darkSteelCol, matSteel, 0.5);
          plantOpaque.addCylinderBetween([hx, 6.6, hz], [hx + (hx < gx ? 1.4 : -1.4), 9.5, hz], 0.11, 0.11, 8, trussGreyCol, matSteel);
        }
        // Longitudinal header beam tying both legs and carrying the gantry plate edge
        plantOpaque.addBoxYSpan(hx, 9.2, 9.75, gz, 0.62, 16.0, trussGreyCol, matSteel, 0.35);
      }
      // Cross ties between the leg pairs under the gantry
      for (const hz of [gz - 7.8, gz + 7.8]) {
        plantOpaque.addBoxYSpan(gx, 9.2, 9.6, hz, 15.4, 0.45, trussGreyCol, matSteel, 0.35);
      }
    }

    // 8. HALL C (NORTH FOUNDRY WING, Z = -54): 2 GROUNDED 4,000-TON HYDRAULIC FORGE PRESS ARCHES
    //    + CONTINUOUS ROLLER CONVEYOR TABLE + LASER QUALITY INSPECTION PORTAL!
    // Roller Conveyor Frame grounded on steel legs along X = -48 .. +48, Z = -54, Y = 0 .. 1.45m
    plantOpaque.addBoxYSpan(0.0, 1.15, 1.42, -54.0, 96.0, 3.6, darkSteelCol, matSteel, 0.25);
    for (let lx = -46; lx <= 46; lx += 4.6) {
      plantOpaque.addBoxYSpan(lx, 0.0, 1.15, -55.4, 0.35, 0.35, trussGreyCol, matSteel, 0.5);
      plantOpaque.addBoxYSpan(lx, 0.0, 1.15, -52.6, 0.35, 0.35, trussGreyCol, matSteel, 0.5);
    }
    // Motorized Steel Rollers every 1.1m
    for (let rx = -47; rx <= 47; rx += 1.2) {
      plantOpaque.addCylinderBetween([rx, 1.42, -55.5], [rx, 1.42, -52.5], 0.14, 0.14, 8, [0.58, 0.62, 0.66, 1.0], matSteel);
    }
    plantOpaque.addSafetyRailSpan(-47, -50.8, 47, -50.8, 0.0, 1.1, 3.8);

    // 2 Massive Grounded Hydraulic Press Frames at X = -16 and X = +16, Z = -54 (y = 0 .. 12.8m)
    for (const fp of this.forgePresses) {
      const [px, , pz] = fp.pos;
      // Heavy Anvil Bed under conveyor (y = 0 .. 1.45m)
      plantOpaque.addBoxYSpan(px, 0.0, 1.45, pz, 6.8, 6.2, darkSteelCol, matSteel, 0.3);
      // 4 Massive Steel Tie-Columns rising to Crown Head at y = 12.8m
      for (const sx of [-2.8, 2.8]) {
        for (const sz of [-2.4, 2.4]) {
          plantOpaque.addBoxYSpan(px + sx, 1.45, 12.8, pz + sz, 1.05, 1.05, [0.22, 0.25, 0.30, 1.0], matSteel, 0.3);
        }
      }
      // Crown Hydraulic Reservoir Header Block (y = 9.8 .. 13.2m)
      plantOpaque.addBoxYSpan(px, 9.8, 13.2, pz, 7.2, 6.4, [0.85, 0.42, 0.10, 1.0], matEnamel, 0.35);
      plantOpaque.addBoxYSpan(px, 13.2, 14.4, pz, 4.8, 4.4, darkSteelCol, matSteel, 0.4);
    }

    // Laser Metrology Scanner Arch at X = 0.0, Z = -54.0 (scans forged armor billets!)
    plantOpaque.addBoxYSpan(0.0, 0.0, 5.2, -56.6, 1.2, 0.9, safetyBlue, matEnamel, 0.4);
    plantOpaque.addBoxYSpan(0.0, 0.0, 5.2, -51.4, 1.2, 0.9, safetyBlue, matEnamel, 0.4);
    plantOpaque.addBoxYSpan(0.0, 4.6, 5.5, -54.0, 1.4, 6.2, safetyBlue, matEnamel, 0.4);
    // Laser scanning sheet beam
    plantGlass.addBoxYSpan(0.0, 1.5, 4.6, -54.0, 0.06, 4.2, [0.15, 0.88, 1.0, 0.38], {
      metallic: 0.0, roughness: 0.1, emissive: 4.5, matType: 1.0
    });

    // 9-12. EXPANDED CAMPUS: TRANSIT CORRIDORS + FOUNDRY / STORAGE VAULT / BAY 003 HANGAR
    this._buildExpandedWings(plantOpaque, plantGlass, {
      matSteel, matTruss, matConcrete, matEnamel, matCeilingLight, matFloor,
      matSkylightGlass, hazardYellow, darkSteelCol, trussGreyCol, whiteColumnCol,
      mechWallSlate, safetyBlue
    });

    // Compile Reusable Dynamic Meshes
    const desertTan = [0.76, 0.65, 0.36, 1.0];    // Image 2 Vanguard Combat Mechs
    const siegeBlack = [0.14, 0.16, 0.19, 1.0];   // Image 3 Heavy Black Siege Mechs

    return {
      plantOpaque: plantOpaque.buildBuffers(),
      plantGlass: plantGlass.buildBuffers(),
      gunshipCradle: gunshipMeshBuf,

      robotBase: createRobotBaseMesh(),
      robotTurret: createRobotTurretMesh(),
      robotUpperArm: createRobotUpperArmMesh(ROBOT_L1),
      robotForearm: createRobotForearmWelderMesh(ROBOT_L2),

      mechLegsTan: createMechPedestalAndLegsMesh(desertTan),
      mechTorsoTan: createMechTorsoMesh(desertTan),
      mechArmLTan: createMechArmMesh(false, desertTan),
      mechArmRTan: createMechArmMesh(true, desertTan),

      mechLegsBlack: createMechPedestalAndLegsMesh(siegeBlack),
      mechTorsoBlack: createMechTorsoMesh(siegeBlack),
      mechArmLBlack: createMechArmMesh(false, siegeBlack),
      mechArmRBlack: createMechArmMesh(true, siegeBlack),

      craneGirderA: createOverheadBridgeGirderMesh(40.0),
      craneGirderB: createOverheadBridgeGirderMesh(41.0),
      craneTrolley: createCraneTrolleyMesh(),
      cranePayload: createCranePayloadMesh(),
      cableCyl: createCableCylinderMesh(),

      agvCart: createAutonomousAGVMesh(),
      forgeRam: createForgePressRamMesh(),
      hotBillet: createHotSteelBilletMesh(),
      unitBox: createUnitBoxMesh(),

      // Expanded wing machinery
      rotaryCrane: createRotaryHangarCraneMesh(),
      moltenLadle: createMoltenSteelLadleMesh(),
      ladleYoke: createLadleYokeHangerMesh(),
      pourStream: createMoltenPourStreamMesh(),
      casterStrand: createCasterHotStrandMesh(),
      stackerMast: createASRSStackerMastMesh(),
      stackerCarriage: createASRSStackerCarriageMesh(),
      minsterRam: createMinsterRamMesh()
    };
  }

  // ==========================================================================
  // EXPANDED WING ARCHITECTURE: FOUNDRY / STORAGE VAULT / BAY 003 HANGAR
  //   Three specialized sectors hang off the main assembly halls through
  //   AEGIS Retaliator-style pressurized transit corridors. Everything rests
  //   on the ONE continuous campus foundation slab — nothing floats.
  // ==========================================================================
  _buildExpandedWings(mb, glass, C) {
    const {
      matSteel, matTruss, matConcrete, matEnamel, matCeilingLight, matFloor,
      matSkylightGlass, hazardYellow, darkSteelCol, trussGreyCol, whiteColumnCol,
      mechWallSlate, safetyBlue
    } = C;

    // Wing bounds (must match _setupFacilityLayout + the portal walls)
    const CORR_W = 9.0, CORR_H = 5.8;
    const FX0 = -60, FX1 = 60, FZ0 = -152, FZ1 = -82, FROOF = 30.0;
    const VX0 = 76, VX1 = 150, VZ0 = -70, VZ1 = 70, VROOF = 26.0;
    const HX0 = -62, HX1 = 62, HZ0 = 76, HZ1 = 162, HROOF = 34.0;

    const foundryWall = [0.33, 0.29, 0.26, 1.0];   // Soot-stained refractory concrete
    const vaultWall = [0.30, 0.32, 0.35, 1.0];     // Deus-Ex style pale industrial concrete
    const hangarWall = [0.16, 0.18, 0.22, 1.0];    // Dark Star-Citizen 003 hangar plating
    const hazardOrange = [0.86, 0.42, 0.10, 1.0];
    const moltenCol = [1.0, 0.70, 0.20, 1.0];
    const matMoltenGlow = { metallic: 0.10, roughness: 0.12, emissive: 6.5, matType: 1.0 };
    const matWhiteEnamel = { metallic: 0.30, roughness: 0.30, emissive: 0.0, matType: 5.0 };
    const matVaultLight = { metallic: 0.10, roughness: 0.15, emissive: 4.2, matType: 1.0 };

    // ------------------------------------------------------------------------
    // A. THREE AEGIS RETALIATOR TRANSIT CORRIDORS (physically connect wings)
    //    N: Hall A foundry door (Z=-68) -> Foundry Wing (Z=-82)
    //    E: Hall B mech door  (X=+62) -> Storage Vault  (X=+76)
    //    S: Hall A south door (Z=+58) -> Bay 003 Hangar (Z=+76)
    // ------------------------------------------------------------------------
    mb.addSciFiCorridorZ(0.0, -82.0, -67.0, CORR_W, CORR_H);
    mb.addSciFiCorridorX(0.0, 62.0, 77.0, CORR_W, CORR_H);
    mb.addSciFiCorridorZ(0.0, 57.0, 77.0, CORR_W, CORR_H);
    // Corridor identification pylons at each mouth (red AEGIS bulkhead signage)
    for (const [px, pz, rot] of [[5.9, -73.0, 0], [-5.9, -73.0, 0], [69.5, 5.9, 1], [69.5, -5.9, 1], [5.9, 65.0, 0], [-5.9, 65.0, 0]]) {
      const sx = rot ? 1.2 : 0.35, sz = rot ? 0.35 : 1.2;
      mb.addBoxYSpan(px, 0.12, 3.4, pz, sx, sz, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
      mb.addBox(px, 3.7, pz, rot ? 1.5 : 0.5, 0.5, rot ? 0.5 : 1.5, [0.92, 0.95, 0.98, 1.0], matCeilingLight, 0.8);
    }

    // Interstitial service shells: cable trays + ventilation ducts running the corridor link spans
    for (const [ax, az, len, alongZ] of [[0.0, -74.5, 15.0, 1], [69.5, 0.0, 15.0, 0], [0.0, 66.5, 19.0, 1]]) {
      for (const s of [-1, 1]) {
        if (alongZ) {
          mb.addCylinderBetween([s * 6.4, 4.6, az - len * 0.5], [s * 6.4, 4.6, az + len * 0.5], 0.34, 0.34, 10, [0.44, 0.47, 0.52, 1.0], matSteel);
          mb.addBoxYSpan(s * 7.3, 3.2, 3.45, az, 0.5, len, [0.30, 0.34, 0.39, 1.0], matSteel, 0.5);
        } else {
          mb.addCylinderBetween([ax - len * 0.5, 4.6, s * 6.4], [ax + len * 0.5, 4.6, s * 6.4], 0.34, 0.34, 10, [0.44, 0.47, 0.52, 1.0], matSteel);
          mb.addBoxYSpan(ax, 3.2, 3.45, s * 7.3, len, 0.5, [0.30, 0.34, 0.39, 1.0], matSteel, 0.5);
        }
      }
    }

    // ========================================================================
    // B. STEEL PRODUCTION & MOLTEN FOUNDRY WING (Z = -82 .. -152)
    // ========================================================================
    // Enclosure: refractory concrete walls + high-bay roof deck
    mb.addBoxYSpan(FX0, 0.0, FROOF, (FZ0 + FZ1) * 0.5, 2.2, FZ1 - FZ0, foundryWall, matConcrete, 0.14);
    mb.addBoxYSpan(FX1, 0.0, FROOF, (FZ0 + FZ1) * 0.5, 2.2, FZ1 - FZ0, foundryWall, matConcrete, 0.14);
    mb.addBoxYSpan(0.0, 0.0, FROOF, FZ0, FX1 - FX0, 2.2, foundryWall, matConcrete, 0.14);
    // South wall with the 11m x 6.45m corridor portal cut clean through it
    mb.addPortalWallX(FZ1, 2.0, FX0, FX1, 0.0, FROOF, -5.35, 5.35, 6.45, foundryWall, matConcrete, 0.14);
    // Blast-door frame + red AEGIS band around the foundry portal
    mb.addBoxYSpan(-5.0, 6.45, 7.0, FZ1 - 1.02, 0.5, 0.4, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
    mb.addBoxYSpan(5.0, 6.45, 7.0, FZ1 - 1.02, 0.5, 0.4, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
    mb.addBoxYSpan(0.0, 6.45, 7.0, FZ1 - 1.02, 10.5, 0.4, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
    // Roof deck + clerestory glazing bands (hot-air stack ventilation look)
    mb.addBoxYSpan(0.0, FROOF, FROOF + 0.8, (FZ0 + FZ1) * 0.5, FX1 - FX0 + 4.4, FZ1 - FZ0 + 4.4, [0.20, 0.18, 0.17, 1.0], matSteel, 0.1);
    glass.addBoxYSpan(FX0 + 0.9, 22.0, 27.0, (FZ0 + FZ1) * 0.5, 0.25, FZ1 - FZ0 - 6.0, [0.95, 0.88, 0.80, 0.5], matSkylightGlass, 0.25);
    glass.addBoxYSpan(FX1 - 0.9, 22.0, 27.0, (FZ0 + FZ1) * 0.5, 0.25, FZ1 - FZ0 - 6.0, [0.95, 0.88, 0.80, 0.5], matSkylightGlass, 0.25);
    // Roof trusses + suspended high-bay LED banks
    for (let tz = -86; tz >= -148; tz -= 11.0) {
      mb.addTrussSpan([FX0 + 1.2, FROOF - 1.6, tz], [FX1 - 1.2, FROOF - 1.6, tz], 1.7, 0.9, trussGreyCol, matTruss, 4.6);
      for (const lx of [-40, -20, 0, 20, 40]) {
        mb.addCylinderBetween([lx, 25.4, tz], [lx, FROOF - 0.2, tz], 0.05, 0.05, 6, darkSteelCol, matSteel);
        mb.addBoxYSpan(lx, 25.0, 25.2, tz, 3.4, 1.3, darkSteelCol, matSteel, 0.5);
        mb.addBoxYSpan(lx, 24.84, 25.0, tz, 3.2, 1.15, [0.98, 0.93, 0.84, 1.0], matCeilingLight, 1.0);
      }
    }
    // Molten pour-pit hazard chevrons painted on the floor around each tundish
    for (const l of this.moltenLadles) {
      for (let i = -2; i <= 2; i++) {
        mb.addBoxYSpan(l.vatPos[0] + i * 2.0, 0.0, 0.03, l.vatPos[2] + 5.2, 0.9, 0.42, i % 2 ? hazardYellow : [0.10, 0.10, 0.11, 1.0], matEnamel, 0.7);
        mb.addBoxYSpan(l.vatPos[0] + i * 2.0, 0.0, 0.03, l.vatPos[2] - 5.2, 0.9, 0.42, i % 2 ? hazardYellow : [0.10, 0.10, 0.11, 1.0], matEnamel, 0.7);
      }
    }

    // ---- B1. TUNDISH VATS receiving the molten pour ----
    for (const l of this.moltenLadles) {
      const [vx, , vz] = l.vatPos;
      mb.addBoxYSpan(vx, 0.0, 2.85, vz, 8.2, 5.4, [0.20, 0.19, 0.18, 1.0], matSteel, 0.3);
      mb.addBoxYSpan(vx, 2.85, 3.05, vz, 8.9, 6.0, [0.14, 0.13, 0.12, 1.0], matSteel, 0.4);
      // Glowing molten steel bath inside the tundish (seen from the mezzanine)
      mb.addBoxYSpan(vx, 3.0, 3.12, vz, 6.9, 4.2, moltenCol, matMoltenGlow, 1.0);
      // Refractory side ribs + launder trough heading to the caster
      for (const sz of [-2.9, 2.9]) {
        mb.addBoxYSpan(vx, 0.0, 3.2, vz + sz, 8.4, 0.35, [0.10, 0.10, 0.11, 1.0], matSteel, 0.5);
      }
      mb.addBoxYSpan(vx, 2.3, 2.85, vz - 8.6, 2.4, 12.0, [0.17, 0.16, 0.15, 1.0], matSteel, 0.4);
      mb.addBoxYSpan(vx, 2.5, 2.72, vz - 8.6, 1.9, 11.4, moltenCol, matMoltenGlow, 1.0);
      // Steel safety barrier + warning beacon beside the pour pit (NO humans anywhere!)
      mb.addSafetyRailSpan(vx - 4.6, vz + 4.6, vx + 4.6, vz + 4.6, 0.0, 1.15, 2.0);
      mb.addCylinderBetween([vx + 4.9, 0.0, vz + 4.9], [vx + 4.9, 1.5, vz + 4.9], 0.10, 0.10, 8, darkSteelCol, matSteel);
      mb.addCylinderBetween([vx + 4.9, 1.5, vz + 4.9], [vx + 4.9, 1.85, vz + 4.9], 0.22, 0.22, 10, [1.0, 0.32, 0.10, 1.0], matMoltenGlow);
    }

    // ---- B2. OVERHEAD LADLE MONORAIL (with hangers up to the roof trusses) ----
    mb.addBoxYSpan(0.0, 16.2, 17.0, -110.0, 116.0, 1.5, [0.30, 0.29, 0.27, 1.0], matSteel, 0.3);
    mb.addBoxYSpan(0.0, 17.0, 17.22, -110.0, 116.0, 0.55, [0.72, 0.74, 0.78, 1.0], matSteel, 0.5);
    for (let hx = -54; hx <= 54; hx += 9.0) {
      mb.addBoxYSpan(hx, 17.0, FROOF - 1.6, -110.0, 0.45, 0.45, darkSteelCol, matSteel, 0.4);
      mb.addTrussSpan([hx, 18.4, -113.0], [hx, 18.4, -107.0], 0.9, 0.4, trussGreyCol, matTruss, 3.0);
    }
    // Ladle trolleys riding the monorail directly above each pouring ladle
    for (const l of this.moltenLadles) {
      mb.addBoxYSpan(l.pos[0], 17.22, 18.1, -110.0, 4.2, 3.2, hazardYellow, matEnamel, 0.5);
      for (const sz of [-1.2, 1.2]) {
        mb.addCylinderBetween([l.pos[0] - 1.9, 17.55, -110.0 + sz], [l.pos[0] + 1.9, 17.55, -110.0 + sz], 0.30, 0.30, 10, darkSteelCol, matSteel);
      }
    }

    // ---- B3. CONTINUOUS BILLET CASTER + GLOWING RUNOUT TABLE ----
    // Casting platform straddling the strand runout (Z = -124 .. -132)
    mb.addBoxYSpan(0.0, 4.2, 5.0, -124.0, 116.0, 5.0, [0.22, 0.21, 0.20, 1.0], matSteel, 0.28);
    for (let cx2 = -54; cx2 <= 54; cx2 += 12.0) {
      mb.addBoxYSpan(cx2, 0.0, 4.2, -124.0, 1.1, 1.1, darkSteelCol, matSteel, 0.35);
      mb.addBoxYSpan(cx2, 4.2, 4.4, -124.0, 2.4, 5.2, trussGreyCol, matSteel, 0.5);
    }
    // 10 water-cooled copper mould tubes feeding 10 curved strand guides
    for (let i = 0; i < 10; i++) {
      const sx2 = -50 + i * 11.1;
      mb.addBoxYSpan(sx2, 5.0, 8.4, -124.0, 1.9, 1.9, [0.20, 0.34, 0.40, 1.0], matEnamel, 0.5);
      mb.addBoxYSpan(sx2, 8.4, 9.0, -124.0, 2.2, 2.2, darkSteelCol, matSteel, 0.4);
      // Secondary cooling spray headers (blue water manifold + nozzles)
      mb.addCylinderBetween([sx2 - 1.4, 6.6, -122.6], [sx2 + 1.4, 6.6, -122.6], 0.12, 0.12, 8, safetyBlue, matEnamel);
      for (const t of [0.32, 0.55, 0.78]) {
        const gy = 5.0 - t * 4.2;
        const gz = -124.0 - t * 4.6;
        mb.addCylinderBetween([sx2, gy + 1.0, gz + 0.4], [sx2, gy + 0.3, gz - 0.2], 0.16, 0.16, 8, darkSteelCol, matSteel);
      }
    }
    // Runout roller table with 10 red-hot slabs riding it (Z = -132)
    mb.addBoxYSpan(0.0, 0.35, 0.62, -132.0, 118.0, 3.4, [0.24, 0.23, 0.22, 1.0], matSteel, 0.3);
    for (let rx2 = -56; rx2 <= 56; rx2 += 3.2) {
      mb.addCylinderBetween([rx2, 0.62, -133.2], [rx2, 0.62, -130.8], 0.16, 0.16, 8, [0.56, 0.58, 0.62, 1.0], matSteel);
      mb.addBoxYSpan(rx2, 0.0, 0.35, -133.2, 0.28, 0.28, trussGreyCol, matSteel, 0.5);
      mb.addBoxYSpan(rx2, 0.0, 0.35, -130.8, 0.28, 0.28, trussGreyCol, matSteel, 0.5);
    }
    // Torch-cut shear + runout conveyor cage rails
    mb.addSafetyRailSpan(-57.0, -134.0, 57.0, -134.0, 0.0, 1.1, 3.4);

    // ---- B4. FOUR WHITE MINSTER-STYLE STAMPING PRESSES + BLUE CONVEYOR LINE ----
    // Conveyor is split around a grated walkway crossing at X = -8 .. +8 (corridor exit stays clear)
    for (const [cx0, cx1] of [[-56.0, -8.0], [8.0, 56.0]]) {
      const cmid = (cx0 + cx1) * 0.5, clen = cx1 - cx0;
      mb.addBoxYSpan(cmid, 1.12, 1.42, -92.0, clen, 3.6, [0.16, 0.28, 0.52, 1.0], matEnamel, 0.35);
      for (let lx = cx0 + 1.4; lx <= cx1 - 1.0; lx += 4.4) {
        mb.addBoxYSpan(lx, 0.0, 1.12, -93.5, 0.34, 0.34, trussGreyCol, matSteel, 0.5);
        mb.addBoxYSpan(lx, 0.0, 1.12, -90.5, 0.34, 0.34, trussGreyCol, matSteel, 0.5);
      }
      for (let rx = cx0 + 0.6; rx <= cx1 - 0.4; rx += 1.15) {
        mb.addCylinderBetween([rx, 1.42, -93.6], [rx, 1.42, -90.4], 0.13, 0.13, 8, [0.60, 0.64, 0.68, 1.0], matSteel);
      }
    }
    // Grated crossing plate (walkable, flush) at the corridor exit line
    mb.addBoxYSpan(0.0, 0.0, 0.14, -92.0, 16.0, 4.2, [0.34, 0.38, 0.42, 1.0], matSteel, 0.9);
    for (const p of this.minsterPresses) {
      const [px, , pz] = p.pos;
      // White Minster press: heavy bed, two ribbed uprights, massive crown + hydraulic top works
      mb.addBoxYSpan(px, 0.0, 1.12, pz, 5.6, 5.4, [0.90, 0.91, 0.93, 1.0], matWhiteEnamel, 0.3);
      for (const sz of [-2.55, 2.55]) {
        mb.addBoxYSpan(px, 1.12, 10.4, pz + sz, 3.9, 1.35, [0.92, 0.93, 0.95, 1.0], matWhiteEnamel, 0.28);
        // Yellow/black hazard block on every upright (the classic Minster warning band!)
        mb.addBoxYSpan(px, 2.1, 2.75, pz + sz, 3.95, 1.4, hazardYellow, matEnamel, 0.55);
        mb.addBoxYSpan(px, 8.9, 9.35, pz + sz, 3.95, 1.4, [0.10, 0.10, 0.12, 1.0], matEnamel, 0.55);
      }
      mb.addBoxYSpan(px, 10.4, 12.6, pz, 5.2, 6.6, [0.94, 0.95, 0.96, 1.0], matWhiteEnamel, 0.22);
      mb.addBoxYSpan(px, 12.6, 13.3, pz, 4.2, 5.4, [0.30, 0.33, 0.38, 1.0], matSteel, 0.35);
      // Hydraulic accumulator bottles + overhead pipe bundle
      for (const hx2 of [-1.6, 1.6]) {
        mb.addCylinderBetween([px + hx2, 13.3, pz], [px + hx2, 16.2, pz], 0.42, 0.42, 12, [0.72, 0.75, 0.79, 1.0], matSteel);
      }
      mb.addCylinderBetween([px, 16.2, pz], [px, 22.8, pz], 0.30, 0.30, 10, [0.34, 0.37, 0.42, 1.0], matSteel);
      // Operator control console with blue screen (unmanned, fully automated cell!)
      mb.addBoxYSpan(px + 4.2, 0.0, 1.05, pz - 4.0, 1.3, 1.9, [0.86, 0.87, 0.89, 1.0], matWhiteEnamel, 0.5);
      mb.addBox(px + 4.2, 1.22, pz - 4.0, 1.0, 0.42, 0.12, [0.24, 0.72, 1.0, 1.0], matCeilingLight, 0.8);
    }
    // Foundry overhead service gantry crossing the press line (grounded, no floating steel)
    for (const gx2 of [-52.0, 52.0]) {
      mb.addBoxYSpan(gx2, 0.0, 18.4, -86.5, 0.9, 0.9, trussGreyCol, matSteel, 0.35);
    }
    mb.addBoxYSpan(0.0, 18.4, 19.4, -86.5, 108.0, 1.4, trussGreyCol, matTruss, 0.4);
    mb.addSafetyRailSpan(-52.0, 18.4, 52.0, 18.4, 19.4, 1.1, 4.0, [0.75, 0.78, 0.82, 1.0]);

    // ---- B5. FOUNDRY SUPPORT EQUIPMENT (scrap buckets, ingot stacks, quench tanks, cooling beds) ----
    // Scrap charging buckets parked along the west wall (grounded on the slab, NOT floating)
    for (let i = 0; i < 4; i++) {
      const bx = -50.0, bz = -98.0 - i * 12.0;
      mb.addCylinderBetween([bx, 0.0, bz], [bx, 4.6, bz], 2.6, 3.0, 14, [0.52, 0.30, 0.16, 1.0], matSteel);
      mb.addCylinderBetween([bx, 4.6, bz], [bx, 4.95, bz], 3.15, 3.15, 14, [0.24, 0.24, 0.26, 1.0], matSteel);
      mb.addBoxYSpan(bx, 0.0, 0.6, bz, 5.6, 5.6, [0.30, 0.32, 0.35, 1.0], matSteel, 0.4);
      // Loading magnet crane pendant above the bucket
      mb.addCylinderBetween([bx, 4.95, bz], [bx, 16.4, bz], 0.09, 0.09, 6, darkSteelCol, matSteel);
    }
    // Cooling-bed bank beside the caster runout (walking beam with stacked hot slabs)
    for (let i = 0; i < 6; i++) {
      const cxb = 34.0 + (i % 3) * 4.2, czb = -140.0 - Math.floor(i / 3) * 4.4;
      mb.addBoxYSpan(cxb, 0.0, 0.55, czb, 3.6, 3.6, [0.26, 0.25, 0.24, 1.0], matSteel, 0.4);
      mb.addBoxYSpan(cxb, 0.55, 1.15, czb, 3.2, 3.2, [0.86, 0.42, 0.12, 1.0], matMoltenGlow, 0.8);
    }
    // Quench / water-treatment tank cluster on the east side
    for (let i = 0; i < 3; i++) {
      const tx = 46.0, tz = -96.0 - i * 7.0;
      mb.addBoxYSpan(tx, 0.0, 4.2, tz, 7.0, 5.4, [0.24, 0.28, 0.32, 1.0], matSteel, 0.3);
      mb.addCylinderBetween([tx, 4.2, tz], [tx, 4.5, tz], 2.2, 2.2, 14, [0.16, 0.36, 0.44, 1.0], matEnamel);
      mb.addCylinderBetween([tx - 3.3, 0.0, tz], [tx - 3.3, 6.6, tz], 0.28, 0.28, 10, [0.30, 0.34, 0.38, 1.0], matSteel);
    }
    // Stacked ingot piles beside the ladle aisle
    for (let i = 0; i < 5; i++) {
      for (let k = 0; k < 3; k++) {
        mb.addBoxYSpan(-44.0 + i * 2.4, k * 0.95, k * 0.95 + 0.9, -104.0, 2.1, 2.1, [0.34, 0.33, 0.31, 1.0], matSteel, 0.6);
      }
    }

    // ========================================================================
    // C. AUTOMATED STEEL & PARTS STORAGE VAULT (X = 76 .. 150)
    // ========================================================================
    mb.addBoxYSpan((VX0 + VX1) * 0.5, 0.0, VROOF, VZ0, VX1 - VX0, 2.2, vaultWall, matConcrete, 0.14);
    mb.addBoxYSpan((VX0 + VX1) * 0.5, 0.0, VROOF, VZ1, VX1 - VX0, 2.2, vaultWall, matConcrete, 0.14);
    mb.addBoxYSpan(VX1, 0.0, VROOF, 0.0, 2.2, VZ1 - VZ0, vaultWall, matConcrete, 0.14);
    mb.addPortalWallZ(VX0, 2.0, VZ0, VZ1, 0.0, VROOF, -5.35, 5.35, 6.45, vaultWall, matConcrete, 0.14);
    mb.addBoxYSpan(VX0 + 1.0, 6.45, 7.0, -5.0, 0.4, 0.5, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
    mb.addBoxYSpan(VX0 + 1.0, 6.45, 7.0, 5.0, 0.4, 0.5, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
    mb.addBoxYSpan(VX0 + 1.0, 6.45, 7.0, 0.0, 0.4, 10.5, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
    mb.addBoxYSpan((VX0 + VX1) * 0.5, VROOF, VROOF + 0.8, 0.0, VX1 - VX0 + 4.4, VZ1 - VZ0 + 4.4, [0.19, 0.21, 0.24, 1.0], matSteel, 0.1);
    for (let tz = VZ0 + 6; tz <= VZ1 - 4; tz += 12.0) {
      mb.addTrussSpan([VX0 + 1.4, VROOF - 1.6, tz], [VX1 - 1.4, VROOF - 1.6, tz], 1.6, 0.85, trussGreyCol, matTruss, 4.6);
    }
    // Suspended cool-white vault luminaires down both aisles
    for (let lz = VZ0 + 8; lz <= VZ1 - 6; lz += 12.0) {
      for (const lx of [88, 108, 128, 143]) {
        mb.addCylinderBetween([lx, 22.6, lz], [lx, VROOF - 0.4, lz], 0.05, 0.05, 6, darkSteelCol, matSteel);
        mb.addBoxYSpan(lx, 22.3, 22.6, lz, 2.6, 2.6, [0.90, 0.95, 1.0, 1.0], matVaultLight, 1.0);
      }
    }
    // Tall YELLOW-BANDED structural columns (Deus Ex vault signature look)
    for (const cx3 of [84, 108, 132]) {
      for (const cz3 of [-58, -44, -9.5, 9.5, 44, 58]) {
        mb.addBoxYSpan(cx3, 0.0, VROOF, cz3, 1.7, 1.7, [0.87, 0.88, 0.90, 1.0], matConcrete, 0.22);
        for (let by = 1.2; by <= VROOF - 2.0; by += 3.6) {
          mb.addBoxYSpan(cx3, by, by + 0.85, cz3, 1.78, 1.78, hazardYellow, matEnamel, 0.5);
        }
        // Crimson maintenance banner on the aisle-facing face (Deus Ex "305" cue)
        mb.addBoxYSpan(cx3, 4.6, 8.4, cz3 + 0.88, 0.9, 0.06, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
        mb.addBoxYSpan(cx3, 0.0, 0.55, cz3, 2.0, 2.0, [0.20, 0.21, 0.23, 1.0], matSteel, 0.5);
      }
    }
    // ASRS aisle floor rails + overhead guide rails (stackers ride these)
    for (const st of this.stackerCranes) {
      for (const s of [-1.9, 1.9]) {
        mb.addBoxYSpan((st.xMin + st.xMax) * 0.5, 0.0, 0.22, st.aisleZ + s, st.xMax - st.xMin, 0.18, [0.72, 0.74, 0.78, 1.0], matSteel, 0.6);
        mb.addBoxYSpan((st.xMin + st.xMax) * 0.5, 22.55, 22.85, st.aisleZ + s, st.xMax - st.xMin, 0.22, [0.62, 0.64, 0.68, 1.0], matSteel, 0.6);
      }
      // Yellow aisle safety lane lines + blue LED guidance strip
      for (const s of [-2.6, 2.6]) {
        mb.addBoxYSpan((st.xMin + st.xMax) * 0.5, 0.0, 0.02, st.aisleZ + s, st.xMax - st.xMin, 0.14, hazardYellow, matEnamel, 0.7);
      }
      mb.addBoxYSpan((st.xMin + st.xMax) * 0.5, 0.02, 0.05, st.aisleZ, st.xMax - st.xMin, 0.10, [0.20, 0.72, 1.0, 1.0], matVaultLight, 1.0);
    }
    // FOUR MULTI-TIER RACK BANKS (each 6m deep, 7 tiers of ordnance & armor pallets)
    const bankZs = [-28.6, -15.4, 15.4, 28.6];
    const tierYs = [0.6, 3.8, 7.0, 10.2, 13.4, 16.6, 19.8];
    for (let b = 0; b < bankZs.length; b++) {
      const bz = bankZs[b];
      // Outer + inner upright lines down the full 66m bank
      for (const s of [-1, 1]) {
        for (let ux = 82; ux <= 146; ux += 8.0) {
          mb.addBoxYSpan(ux, 0.0, 22.6, bz + s * 2.7, 0.35, 0.35, [0.30, 0.33, 0.38, 1.0], matSteel, 0.4);
        }
        // Cross bracing at the base
        mb.addBoxYSpan(114.0, 0.0, 0.16, bz + s * 2.7, 64.0, 0.14, [0.46, 0.48, 0.52, 1.0], matSteel, 0.6);
      }
      for (let t = 0; t < tierYs.length; t++) {
        const ty = tierYs[t];
        // Shelf beams
        for (const s of [-1, 1]) {
          mb.addBoxYSpan(114.0, ty, ty + 0.22, bz + s * 2.6, 64.0, 0.22, [0.52, 0.55, 0.60, 1.0], matSteel, 0.5);
        }
        mb.addBoxYSpan(114.0, ty, ty + 0.18, bz, 64.0, 4.8, [0.34, 0.36, 0.40, 1.0], matSteel, 0.35);
        // Stored ordnance crates (two rows per tier, deterministic gaps so aisles read clearly)
        for (let c = 0; c < 8; c++) {
          const cxx = 86 + c * 8.0;
          for (const r of [-1, 1]) {
            if ((c + t + (r > 0 ? 1 : 0) + b) % 4 === 3) continue;
            const crateCol = ((c + t + b) % 2 === 0) ? [0.26, 0.30, 0.35, 1.0] : [0.38, 0.31, 0.20, 1.0];
            mb.addBoxYSpan(cxx, ty + 0.18, ty + 2.35, bz + r * 1.35, 3.3, 2.3, crateCol, matSteel, 0.45);
            mb.addBoxYSpan(cxx, ty + 2.2, ty + 2.35, bz + r * 1.35, 3.4, 2.4, [0.52, 0.55, 0.60, 1.0], matSteel, 0.5);
            // Racked item identification plate
            mb.addBox(1.0 + cxx, ty + 1.35, bz + r * 2.55, 1.1, 0.22, 0.05, [0.95, 0.72, 0.14, 1.0], matEnamel, 0.9);
          }
        }
      }
    }
    // Dispatch platform + conveyor apron at the vault's east end
    mb.addBoxYSpan(147.5, 0.0, 0.16, 0.0, 4.0, 40.0, [0.26, 0.28, 0.32, 1.0], matSteel, 0.5);
    mb.addSafetyRailSpan(VX1 - 3.6, -20.0, VX1 - 3.6, 20.0, 0.0, 1.1, 3.0);

    // ========================================================================
    // D. FINISHED PRODUCTS & PARTS MEGA-HANGAR "BAY 003" (Z = 76 .. 162)
    // ========================================================================
    mb.addBoxYSpan((HX0 + HX1) * 0.5, 0.0, HROOF, HZ1, HX1 - HX0, 2.4, hangarWall, matSteel, 0.12);
    mb.addBoxYSpan(HX0, 0.0, HROOF, (HZ0 + HZ1) * 0.5, 2.4, HZ1 - HZ0, hangarWall, matSteel, 0.12);
    mb.addBoxYSpan(HX1, 0.0, HROOF, (HZ0 + HZ1) * 0.5, 2.4, HZ1 - HZ0, hangarWall, matSteel, 0.12);
    mb.addPortalWallX(HZ0, 2.2, HX0, HX1, 0.0, HROOF, -5.35, 5.35, 6.45, hangarWall, matSteel, 0.12);
    mb.addBoxYSpan(0.0, 6.45, 6.95, HZ0 + 1.1, 11.0, 0.4, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
    // Roof plating, deep truss grid and hangar flood-lamp clusters
    mb.addBoxYSpan((HX0 + HX1) * 0.5, HROOF, HROOF + 0.9, (HZ0 + HZ1) * 0.5, HX1 - HX0 + 5.0, HZ1 - HZ0 + 5.0, [0.13, 0.15, 0.18, 1.0], matSteel, 0.08);
    for (let tz = HZ0 + 8; tz <= HZ1 - 6; tz += 13.0) {
      mb.addTrussSpan([HX0 + 1.6, HROOF - 1.8, tz], [HX1 - 1.6, HROOF - 1.8, tz], 1.9, 1.0, trussGreyCol, matTruss, 4.8);
      for (const lx of [-42, -14, 14, 42]) {
        mb.addBoxYSpan(lx, 27.4, 28.2, tz, 4.4, 2.4, [0.18, 0.20, 0.23, 1.0], matSteel, 0.4);
        mb.addBoxYSpan(lx, 27.0, 27.4, tz, 4.0, 2.1, [0.94, 0.97, 1.0, 1.0], matCeilingLight, 1.0);
      }
    }
    // Rotary crane ceiling turntable (static ring the animated hub rotates inside)
    mb.addCylinderBetween([0, 28.0, 112.0], [0, HROOF - 0.5, 112.0], 4.35, 4.35, 16, [0.24, 0.26, 0.30, 1.0], matSteel);
    mb.addCylinderBetween([0, 27.5, 112.0], [0, 28.2, 112.0], 4.9, 4.9, 16, hazardYellow, matEnamel);
    for (const s of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      mb.addBoxYSpan(s[0] * 3.4, 28.0, HROOF - 0.6, 112.0 + s[1] * 3.4, 1.0, 1.0, trussGreyCol, matTruss, 0.4);
    }
    // ---- D1. FOUR ILLUMINATED LANDING PADS + CHEVRON TRAFFIC LANES ----
    const pads = [
      [-30.0, 90.0], [30.0, 90.0], [30.0, 130.0], [-30.0, 130.0]
    ];
    for (const [px, pz] of pads) {
      mb.addCylinderBetween([px, 0.0, pz], [px, 0.10, pz], 9.4, 9.4, 32, [0.20, 0.22, 0.26, 1.0], matSteel);
      mb.addCylinderBetween([px, 0.10, pz], [px, 0.13, pz], 8.9, 8.9, 32, [0.11, 0.12, 0.14, 1.0], matSteel);
      // Glowing landing-pad perimeter ring (Star Citizen "003" pad lighting!)
      for (let a = 0; a < 16; a++) {
        const th = (a / 16) * Math.PI * 2;
        mb.addBox(px + Math.cos(th) * 9.15, 0.15, pz + Math.sin(th) * 9.15, 0.85, 0.10, 0.85,
          [1.0, 0.78, 0.22, 1.0], { metallic: 0.1, roughness: 0.15, emissive: 4.2, matType: 1.0 }, 1.0);
      }
      // Yellow/black hazard pad kerb + tie-down padeyes
      for (let a = 0; a < 8; a++) {
        const th = (a / 8) * Math.PI * 2 + 0.39;
        mb.addBoxYSpan(px + Math.cos(th) * 10.1, 0.0, 0.14, pz + Math.sin(th) * 10.1, 1.5, 0.7,
          a % 2 ? hazardYellow : [0.12, 0.12, 0.13, 1.0], matEnamel, 0.7);
      }
    }
    // Central chevron taxi lane running the length of the hangar (X = 0)
    for (let cz4 = HZ0 + 6; cz4 <= HZ1 - 6; cz4 += 3.4) {
      for (const s of [-1, 1]) {
        mb.addBoxYSpan(s * 2.1, 0.0, 0.03, cz4, 3.6, 0.55, hazardYellow, matEnamel, 0.7);
        mb.addBoxYSpan(s * 1.35, 0.0, 0.03, cz4 + 0.9, 3.6, 0.55, hazardYellow, matEnamel, 0.7);
      }
    }
    // Cross-taxi lane to each pad
    for (const zc of [90.0, 130.0]) {
      for (let lx = -26; lx <= 26; lx += 4.0) {
        mb.addBoxYSpan(lx, 0.0, 0.03, zc, 2.4, 0.35, [0.92, 0.93, 0.95, 1.0], matEnamel, 0.7);
      }
    }
    // Cargo AGV guidance lanes (closed loop the 4 hangar AGVs run on)
    for (const lz of [84.0, 152.0]) {
      mb.addBoxYSpan(0.0, 0.0, 0.02, lz, 92.0, 0.12, [0.22, 0.74, 1.0, 1.0], matVaultLight, 1.0);
    }
    for (const lx of [-46.0, 46.0]) {
      mb.addBoxYSpan(lx, 0.0, 0.02, 118.0, 0.12, 68.0, [0.22, 0.74, 1.0, 1.0], matVaultLight, 1.0);
    }
    // ---- D2. "003" BAY IDENTIFICATION SIGNAGE (giant 7-segment light boxes) ----
    {
      const segs = {
        0: ['a', 'b', 'c', 'd', 'e', 'f'],
        3: ['a', 'b', 'c', 'd', 'g']
      };
      const digits = [0, 0, 3];
      // The sign faces NORTH (a viewer stands at Z < 162 and looks toward +Z), so +X is screen-LEFT.
      // Digits are therefore laid out right-to-left and each glyph is pre-mirrored in X so the bay
      // reads exactly "003" from the hangar floor instead of "Ǝ00".
      digits.forEach((d, idx) => {
        const cx = 13.0 - idx * 13.0;
        const cy = 20.0, w = 9.0, h = 13.0, th = 1.15;
        const on = segs[d] || [];
        const put = (x, y, sx, sy) => mb.addBox(x, y, HZ1 - 2.25, sx, sy, 0.55, [0.96, 0.98, 1.0, 1.0], matCeilingLight, 0.8);
        if (on.includes('a')) put(cx, cy + h * 0.5, w, th);
        if (on.includes('d')) put(cx, cy - h * 0.5, w, th);
        if (on.includes('g')) put(cx, cy, w, th);
        if (on.includes('b')) put(cx - w * 0.5, cy + h * 0.25, th, h * 0.5);
        if (on.includes('c')) put(cx - w * 0.5, cy - h * 0.25, th, h * 0.5);
        if (on.includes('f')) put(cx + w * 0.5, cy + h * 0.25, th, h * 0.5);
        if (on.includes('e')) put(cx + w * 0.5, cy - h * 0.25, th, h * 0.5);
      });
      // Sign backing panel + red AEGIS accent bar
      mb.addBoxYSpan(0.0, 12.8, 26.9, HZ1 - 1.75, 46.0, 0.55, [0.10, 0.12, 0.15, 1.0], matSteel, 0.2);
      mb.addBoxYSpan(0.0, 13.2, 14.1, HZ1 - 1.44, 40.0, 0.35, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
      mb.addBoxYSpan(0.0, 25.5, 26.2, HZ1 - 1.44, 40.0, 0.35, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
    }
    // ---- D3. SPARE-PARTS RACKS along both hangar walls (grounded, loaded) ----
    for (const s of [-1, 1]) {
      const wx = s * (HX1 - 6.0);
      for (let rz = HZ0 + 8; rz <= HZ1 - 8; rz += 15.0) {
        for (const t of [0, 1, 2]) {
          const ty = 1.6 + t * 3.2;
          mb.addBoxYSpan(wx, ty, ty + 0.24, rz, 6.0, 9.0, [0.44, 0.47, 0.52, 1.0], matSteel, 0.4);
          for (let k = -1; k <= 1; k++) {
            mb.addBoxYSpan(wx, ty + 0.24, ty + 2.4, rz + k * 3.0, 5.0, 2.3,
              (t + k + 1) % 2 ? [0.30, 0.34, 0.40, 1.0] : [0.42, 0.34, 0.22, 1.0], matSteel, 0.45);
          }
        }
        // Uprights grounding every rack bay
        for (const k of [-1, 1]) {
          mb.addBoxYSpan(wx, 0.0, 8.0, rz + k * 4.6, 0.45, 0.45, [0.28, 0.31, 0.36, 1.0], matSteel, 0.4);
        }
      }
    }
  }

  // ==========================================================================
  // EXACT 3D ANALYTICAL 2-LINK INVERSE KINEMATICS FOR ROBOTIC WELDING ARMS!
  // Ensures the robot torch tip touches the exact 3D weld seam point ON the
  // Gunship hull or Mech leg armor — NEVER welding empty air!
  // ==========================================================================
  _solveRobotIK(robot, targetPos) {
    const sx = robot.shoulderPos[0];
    const sy = robot.shoulderPos[1];
    const sz = robot.shoulderPos[2];

    const dx = targetPos[0] - sx;
    const dy = targetPos[1] - sy;
    const dz = targetPos[2] - sz;

    // 1. Turret Waist Yaw toward target in XZ plane
    const horizDist = Math.hypot(dx, dz) || 1e-5;
    const yaw = Math.atan2(dx, dz); // +Z in turret frame points horizontally toward target!

    // 2. Planar 2-Link Triangle Law of Cosines in (horizDist, dy) plane
    const maxReach = (ROBOT_L1 + ROBOT_L2) * 0.992;
    const minReach = Math.abs(ROBOT_L1 - ROBOT_L2) * 1.05;
    const dist = clamp(Math.hypot(horizDist, dy), minReach, maxReach);

    const angleToTarget = Math.atan2(horizDist, dy); // 0 = straight +Y up, PI/2 = horizontal forward
    const cosShoulderInner = clamp(
      (ROBOT_L1 * ROBOT_L1 + dist * dist - ROBOT_L2 * ROBOT_L2) / (2 * ROBOT_L1 * dist),
      -1.0, 1.0
    );
    const cosElbowInner = clamp(
      (ROBOT_L1 * ROBOT_L1 + ROBOT_L2 * ROBOT_L2 - dist * dist) / (2 * ROBOT_L1 * ROBOT_L2),
      -1.0, 1.0
    );

    // Elbow-up industrial welding posture!
    const shoulderPitch = angleToTarget - Math.acos(cosShoulderInner);
    const elbowPitch = Math.PI - Math.acos(cosElbowInner);

    robot.yaw = yaw;
    robot.shoulderPitch = shoulderPitch;
    robot.elbowPitch = elbowPitch;

    // Compute exact forward-kinematics tip to verify & emit welding sparks at exact contact point!
    const sinY = Math.sin(yaw), cosY = Math.cos(yaw);
    const p1H = Math.sin(shoulderPitch) * ROBOT_L1;
    const p1Y = Math.cos(shoulderPitch) * ROBOT_L1;
    const totalPitch = shoulderPitch + elbowPitch;
    const tipH = p1H + Math.sin(totalPitch) * ROBOT_L2;
    const tipY = p1Y + Math.cos(totalPitch) * ROBOT_L2;

    robot.elbowWorld = [
      sx + sinY * p1H,
      sy + p1Y,
      sz + cosY * p1H
    ];
    robot.tipWorld = [
      sx + sinY * tipH,
      sy + tipY,
      sz + cosY * tipH
    ];
  }

  // ==========================================================================
  // INTERACTIVE CLICK RAYCASTING — CLICK ANY ROBOT, MECH, CRANE, OR FORGE PRESS!
  // ==========================================================================
  triggerInteractiveMachineAtRay(rayOrigin, rayDir) {
    let bestHit = null;
    let bestDist = 95.0;

    const testSphere = (center, radius, type, ref) => {
      const ocX = center[0] - rayOrigin[0];
      const ocY = center[1] - rayOrigin[1];
      const ocZ = center[2] - rayOrigin[2];
      const proj = ocX * rayDir[0] + ocY * rayDir[1] + ocZ * rayDir[2];
      if (proj < 0 || proj > bestDist) return;
      const d2 = (ocX * ocX + ocY * ocY + ocZ * ocZ) - proj * proj;
      if (d2 <= radius * radius) {
        bestDist = proj;
        bestHit = { type, ref, hitPos: center };
      }
    };

    for (const r of this.robotArms) {
      testSphere([r.shoulderPos[0], r.shoulderPos[1] + 1.2, r.shoulderPos[2]], 2.6, 'ROBOT', r);
    }
    for (const m of this.mechBays) {
      testSphere([m.pos[0], 8.5, m.pos[2]], 5.8, 'MECH', m);
    }
    for (const f of this.forgePresses) {
      testSphere([f.pos[0], 4.5, f.pos[2]], 4.8, 'PRESS', f);
    }
    for (const c of this.overheadCranes) {
      testSphere([c.centerX + c.trolleyX, c.railY - c.cableLen - 1.2, c.z], 4.2, 'CRANE', c);
    }
    // Expanded wing machinery is fully clickable too
    for (const l of this.moltenLadles) {
      testSphere([l.pos[0], l.pos[1] - 1.0, l.pos[2]], 4.0, 'LADLE', l);
    }
    for (const p of this.minsterPresses) {
      testSphere([p.pos[0], 6.5, p.pos[2]], 5.2, 'MINSTER', p);
    }
    for (const st of this.stackerCranes) {
      testSphere([st.x, 12.0, st.aisleZ], 6.5, 'STACKER', st);
    }
    if (this.rotaryCrane) {
      testSphere([this.rotaryCrane.pos[0], this.rotaryCrane.pos[1] - 6.0, this.rotaryCrane.pos[2]], 7.5, 'ROTARY', this.rotaryCrane);
    }

    if (!bestHit) return null;

    this.selectedMachineId = bestHit.ref.id;
    if (bestHit.type === 'ROBOT') {
      bestHit.ref.overdriveTimer = 4.5;
      this._emitWeldSparks(bestHit.ref.tipWorld, bestHit.ref.seamNormal, 28, [0.45, 0.85, 1.0]);
      return `ACTIVATED OVERDRIVE WELD CYCLE: ${bestHit.ref.id}`;
    } else if (bestHit.type === 'MECH') {
      bestHit.ref.diagnosticTimer = 6.0;
      return `INITIATED HYDRAULIC COMBAT ACTUATOR TEST: ${bestHit.ref.id}`;
    } else if (bestHit.type === 'PRESS') {
      bestHit.ref.phase = Math.PI * 0.45; // Immediate downward power stroke!
      return `TRIGGERED 4,000-TON FORGE STAMP STROKE: ${bestHit.ref.id}`;
    } else if (bestHit.type === 'CRANE') {
      bestHit.ref.callTarget = (bestHit.ref.z > 0) ? bestHit.ref.zMin + 8 : bestHit.ref.zMax - 8;
      return `DISPATCHED OVERHEAD BRIDGE CRANE: ${bestHit.ref.id}`;
    } else if (bestHit.type === 'LADLE') {
      bestHit.ref.phase = Math.PI * 0.5 - this.time * bestHit.ref.speed;
      return `TILTING MOLTEN-STEEL LADLE TO POUR: ${bestHit.ref.id}`;
    } else if (bestHit.type === 'MINSTER') {
      bestHit.ref.phase = Math.PI * 0.45;
      return `TRIGGERED MINSTER STAMPING STROKE: ${bestHit.ref.id}`;
    } else if (bestHit.type === 'STACKER') {
      bestHit.ref.callTarget = (bestHit.ref.x > (bestHit.ref.xMin + bestHit.ref.xMax) * 0.5)
        ? bestHit.ref.xMin + 6.0 : bestHit.ref.xMax - 6.0;
      return `DISPATCHED ASRS STACKER CRANE: ${bestHit.ref.id}`;
    } else if (bestHit.type === 'ROTARY') {
      this.rotaryCrane.speed = this.rotaryCrane.speed > 0.3 ? 0.10 : 0.60;
      return `BAY 003 ROTARY HUB CRANE -> ${this.rotaryCrane.speed > 0.3 ? 'FAST SLEW' : 'NORMAL SLEW'}`;
    }
    return null;
  }

  // ==========================================================================
  // HUD TRIGGERS FOR THE EXPANDED WINGS
  // ==========================================================================
  triggerFoundryPour() {
    for (const l of this.moltenLadles) {
      l.phase = Math.PI * 0.5 - this.time * l.speed;
      l.tilt = 0.62;
      l.pour = 1.0;
    }
    this.dynamicLights.push({ pos: [0, 6.0, -110.0], color: [1.0, 0.58, 0.18], intensity: 26.0, radius: 40.0 });
    return 'MOLTEN FOUNDRY: 3 LADLES TILTED — LIQUID STEEL POURING INTO TUNDISH VATS';
  }

  triggerMinsterLine() {
    for (const p of this.minsterPresses) {
      p.phase = Math.PI * 0.45;
    }
    return 'MINSTER LINE: 4 STAMPING PRESSES -> SYNCHRONIZED POWER STROKE';
  }

  triggerStackerDispatch() {
    for (const st of this.stackerCranes) {
      st.callTarget = (st.x > (st.xMin + st.xMax) * 0.5) ? st.xMin + 8.0 : st.xMax - 8.0;
    }
    return 'STORAGE VAULT: BOTH ASRS STACKER CRANES DISPATCHED TO THE DISPATCH BAY';
  }

  triggerAllMechDiagnostics() {
    for (const m of this.mechBays) {
      m.diagnosticTimer = 6.5;
    }
  }

  _emitWeldSparks(origin, normal, count = 3, tint = [0.65, 0.90, 1.0]) {
    if (this.sparks.length > 650) {
      this.sparks.splice(0, 40);
    }
    for (let i = 0; i < count; i++) {
      const spd = 3.5 + Math.random() * 9.5;
      const vx = (normal[0] * 0.7 + (Math.random() - 0.5) * 1.4) * spd;
      const vy = (normal[1] * 0.5 + Math.random() * 0.9) * spd;
      const vz = (normal[2] * 0.7 + (Math.random() - 0.5) * 1.4) * spd;
      const isHotOrange = (i % 2 === 0);
      this.sparks.push({
        pos: [origin[0], origin[1], origin[2]],
        vel: [vx, vy, vz],
        size: isHotOrange ? (0.045 + Math.random() * 0.065) : (0.08 + Math.random() * 0.11),
        color: isHotOrange ? [1.0, 0.76, 0.28, 1.0] : [tint[0], tint[1], tint[2], 0.95],
        age: 0,
        maxAge: isHotOrange ? (0.35 + Math.random() * 0.45) : (0.12 + Math.random() * 0.14),
        emissive: isHotOrange ? 6.5 : 8.5
      });
    }
  }

  // ==========================================================================
  // PER-FRAME INDUSTRIAL SIMULATION UPDATE
  // ==========================================================================
  update(dt, cameraPos) {
    const clampedDt = Math.min(dt, 0.05);
    const simDt = this.robotsPaused ? 0 : clampedDt * this.productionSpeed;
    this.time += simDt;

    const targetLight = this.lightingMode === 'NIGHT_SHIFT' ? 1.0 : 0.0;
    this.lightingBlend += (targetLight - this.lightingBlend) * Math.min(1, clampedDt * 2.5);

    this.dynamicLights = [];

    // 1. Update All 34 Articulated Robotic Welding & Servicing Arms (Exact Hull Seam IK + Welding Arcs!)
    const candidateArcLights = [];
    for (const r of this.robotArms) {
      if (r.overdriveTimer > 0) r.overdriveTimer = Math.max(0, r.overdriveTimer - clampedDt);
      const spdMult = r.overdriveTimer > 0 ? 2.6 : 1.0;
      const t = this.time * r.speed * spdMult + r.phase;

      // Multi-point rectangular weld seam traversal ON the Gunship / Mech armor surface!
      // Cycles smoothly between welding along horizontal armor seam, stepping down, welding back, and brief reposition!
      const cyc = t % (Math.PI * 2);
      const isWeldingPass = (cyc < 5.1) && !this.robotsPaused;
      r.weldingActive = isWeldingPass;

      // Retract slightly by 0.25m only during quick index transition between seams; ON surface (0.0m) while welding!
      const standOff = isWeldingPass ? 0.02 : 0.32;
      const seamZ = Math.sin(t) * (r.seamSpanZ * 0.5);
      const seamY = Math.cos(t * 2.0) * (r.seamSpanY * 0.5);

      const target = [
        r.seamOrigin[0] + r.seamNormal[0] * standOff,
        r.seamOrigin[1] + seamY + r.seamNormal[1] * standOff,
        r.seamOrigin[2] + seamZ + r.seamNormal[2] * standOff
      ];

      this._solveRobotIK(r, target);

      if (isWeldingPass) {
        // High-frequency arc-welding flicker + shower of molten sparks bouncing off the floor!
        const arcFlicker = 0.65 + 0.35 * Math.sin(this.time * 58.0 + r.phase * 13.0);
        if (Math.random() < (r.overdriveTimer > 0 ? 0.95 : 0.52)) {
          this._emitWeldSparks(r.tipWorld, r.seamNormal, r.overdriveTimer > 0 ? 5 : 2);
        }
        if (cameraPos) {
          const dCam = v3Dist(r.tipWorld, cameraPos);
          candidateArcLights.push({
            dist: dCam,
            pos: r.tipWorld,
            color: r.type === 'KUKA_BLUE' ? [0.42, 0.78, 1.0] : [1.0, 0.78, 0.35],
            intensity: (r.overdriveTimer > 0 ? 22.0 : 12.5) * arcFlicker,
            radius: 16.0
          });
        }
      }
    }

    // Pick closest active welding arc lights to camera for real-time GPU point lighting!
    candidateArcLights.sort((a, b) => a.dist - b.dist);
    for (let i = 0; i < Math.min(5, candidateArcLights.length); i++) {
      this.dynamicLights.push(candidateArcLights[i]);
    }

    // 2. Update 5 Giant Bipedal Combat Mechs (Active Hydraulic Torso Gimbal & Weapon Arm Calibration!)
    for (const m of this.mechBays) {
      if (m.diagnosticTimer > 0) m.diagnosticTimer = Math.max(0, m.diagnosticTimer - clampedDt);
      const amp = m.diagnosticTimer > 0 ? 2.2 : 1.0;
      const mt = this.time * (m.diagnosticTimer > 0 ? 1.8 : 0.55) + m.phase;

      m.torsoYaw = Math.sin(mt) * 0.28 * amp;
      m.torsoPitch = Math.sin(mt * 1.5) * 0.06 * amp;
      m.leftArmPitch = -0.22 + Math.sin(mt * 1.3 + 0.8) * 0.26 * amp;
      m.rightArmPitch = -0.28 + Math.cos(mt * 1.3) * 0.28 * amp;
    }

    // 3. Update 4 Full-Span Overhead Bridge Cranes (Traversing Runway Beams + Hoisting Sub-Assemblies!)
    for (const c of this.overheadCranes) {
      if (c.callTarget !== null) {
        const diff = c.callTarget - c.z;
        if (Math.abs(diff) < 0.5) c.callTarget = null;
        else c.z += Math.sign(diff) * 9.5 * clampedDt;
      } else {
        const midZ = (c.zMin + c.zMax) * 0.5;
        const halfRange = (c.zMax - c.zMin) * 0.45;
        c.z = midZ + Math.sin(this.time * c.speed + c.phase) * halfRange;
      }
      // BUG FIX #3: the bridge never leaves its runway (end-stop buffers at Z = -46/+43) and the
      // trolley is clamped strictly inboard of both end-trucks so nothing ever clips a wall/column.
      const trolleyLimit = Math.max(2.0, c.span * 0.5 - 4.2);
      c.z = clamp(c.z, c.zMin, c.zMax);
      c.trolleyX = clamp(Math.cos(this.time * c.speed * 1.7 + c.phase) * (c.span * 0.30), -trolleyLimit, trolleyLimit);
      // BUG FIX #3b: hoist travel is capped per hall so the swinging payload + spreader stays ABOVE the
      // 11.72m catwalk ring (Hall A) and ABOVE the 15.2m mech gantries (Hall B) — it can never slice
      // through a walkway, a railing or a finished mech.
      const maxCable = c.maxCableLen !== undefined ? c.maxCableLen : 7.6;
      c.cableLen = Math.min(maxCable, 4.2 + (Math.sin(this.time * c.speed * 2.3 + c.phase) * 0.5 + 0.5) * 3.4);
    }

    // 4. Update 2 Heavy 4,000-Ton Hydraulic Forging Presses & Glowing Steel Armor Billets on Roller Conveyor!
    for (const fp of this.forgePresses) {
      const prevSin = Math.sin(fp.phase);
      fp.phase = (fp.phase + simDt * fp.cycleSpeed) % (Math.PI * 2);
      const s = Math.sin(fp.phase);
      // Fast power stroke down to anvil at y = 2.1m, deliberate hydraulic return up to y = 5.2m!
      const stroke = Math.pow(Math.max(0, s), 2.2);
      fp.ramY = 5.2 - stroke * 3.08;

      if (prevSin < 0.96 && s >= 0.96 && !this.robotsPaused) {
        // Heavy forging impact spark burst right on the red-hot steel billet!
        this._emitWeldSparks([fp.pos[0], 1.85, fp.pos[2] + 1.2], [0, 0.4, 1], 24, [1.0, 0.55, 0.12]);
        this.dynamicLights.push({
          pos: [fp.pos[0], 2.4, fp.pos[2] + 1.5],
          color: [1.0, 0.48, 0.10],
          intensity: 32.0,
          radius: 24.0
        });
      }
    }

    for (const b of this.hotBillets) {
      b.x += simDt * 3.2;
      if (b.x > 46.0) b.x = -46.0;
    }

    // 5. Update 8 Autonomous Yellow LiDAR AGV Logistics Carts
    for (const agv of this.agvVehicles) {
      const targetWP = agv.path[agv.wpIdx];
      const dx = targetWP[0] - agv.pos[0];
      const dz = targetWP[1] - agv.pos[2];
      const dist = Math.hypot(dx, dz);
      if (dist < 0.6) {
        agv.wpIdx = (agv.wpIdx + 1) % agv.path.length;
      } else {
        const step = Math.min(dist, agv.speed * simDt);
        agv.pos[0] += (dx / dist) * step;
        agv.pos[2] += (dz / dist) * step;
        agv.yaw = Math.atan2(dx, dz);
      }
    }

    // 5b. THREE TILTING MOLTEN-STEEL LADLES pouring into the tundish vats (foundry wing)
    for (const l of this.moltenLadles) {
      const cyc = (this.time * l.speed + l.phase) % (Math.PI * 2);
      const pourWindow = Math.sin(cyc);
      l.tilt = Math.max(0, pourWindow) * 0.62;
      l.pour = clamp(l.tilt / 0.62 * 1.25, 0, 1);
      if (l.pour > 0.45 && !this.robotsPaused && Math.random() < 0.55) {
        this._emitWeldSparks([l.vatPos[0], 3.05, l.vatPos[2] + 1.4], [0.2, 1, 0.2], 2, [1.0, 0.62, 0.16]);
      }
      if (l.pour > 0.35 && cameraPos) {
        const dCam = v3Dist([l.vatPos[0], 4.0, l.vatPos[2]], cameraPos);
        if (dCam < 70.0) {
          this.dynamicLights.push({
            pos: [l.vatPos[0], 4.2, l.vatPos[2]],
            color: [1.0, 0.56, 0.16],
            intensity: 16.0 * l.pour,
            radius: 30.0
          });
        }
      }
    }

    // 5c. CONTINUOUS CASTER: red-hot slab strands travelling the runout table (X = -58 .. +58)
    for (const st of this.casterStrands) {
      st.x += simDt * st.speed;
      if (st.x > 58.0) st.x = -58.0;
    }

    // 5d. FOUR WHITE MINSTER STAMPING PRESSES + armor plates indexing through the line
    for (const p of this.minsterPresses) {
      const prevSin = Math.sin(p.phase);
      p.phase = (p.phase + simDt * p.cycleSpeed) % (Math.PI * 2);
      const sp2 = Math.sin(p.phase);
      const stroke = Math.pow(Math.max(0, sp2), 2.0);
      // Ram slides from the crown (13.3m) down onto the plate at 2.12m — real contact, never air!
      p.ramY = 13.3 - stroke * 6.3;
      if (prevSin < 0.94 && sp2 >= 0.94 && !this.robotsPaused) {
        this._emitWeldSparks([p.pos[0], 2.3, p.pos[2] + 1.6], [0, 0.35, 1], 14, [1.0, 0.72, 0.22]);
        this.dynamicLights.push({ pos: [p.pos[0], 2.6, p.pos[2] + 1.4], color: [1.0, 0.55, 0.16], intensity: 22.0, radius: 22.0 });
      }
    }
    for (const b of this.minsterBillets) {
      b.x += simDt * 2.4;
      if (b.x > 54.0) b.x = -54.0;
      b.tempGlow = Math.max(0.15, b.tempGlow - simDt * 0.02);
    }

    // 5e. TWO ASRS STACKER CRANES (travel + carriage lift/deposit inside the storage vault)
    for (const st of this.stackerCranes) {
      if (st.callTarget !== null) {
        const diff = st.callTarget - st.x;
        if (Math.abs(diff) < 0.4) st.callTarget = null;
        else st.x += Math.sign(diff) * 6.0 * clampedDt;
      } else {
        const midX = (st.xMin + st.xMax) * 0.5;
        st.x = midX + Math.sin(this.time * st.speed + st.phase) * (st.xMax - st.xMin) * 0.46;
      }
      st.x = clamp(st.x, st.xMin, st.xMax);
      const liftCycle = (Math.sin(this.time * st.speed * 1.35 + st.phase) * 0.5 + 0.5);
      st.carriageY = 1.1 + liftCycle * 18.4;
    }

    // 5f. BAY 003 ROTARY TWIN-BOOM HUB CRANE sweeping the finished hangar
    if (this.rotaryCrane) {
      this.rotaryCrane.yaw = (this.rotaryCrane.yaw + simDt * this.rotaryCrane.speed) % (Math.PI * 2);
    }

    // 5g. FOUR HANGAR CARGO AGVs circulating the Bay 003 loop
    for (const agv of this.hangarAGVs) {
      const targetWP = agv.path[agv.wpIdx];
      const dx = targetWP[0] - agv.pos[0];
      const dz = targetWP[1] - agv.pos[2];
      const dist = Math.hypot(dx, dz);
      if (dist < 0.6) {
        agv.wpIdx = (agv.wpIdx + 1) % agv.path.length;
      } else {
        const step = Math.min(dist, agv.speed * simDt);
        agv.pos[0] += (dx / dist) * step;
        agv.pos[2] += (dz / dist) * step;
        agv.yaw = Math.atan2(dx, dz);
      }
    }

    // 6. Step Molten Welding & Forging Sparks (with floor bounce at y = 0.04m!)
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.age += clampedDt;
      if (sp.age >= sp.maxAge) {
        this.sparks.splice(i, 1);
        continue;
      }
      sp.vel[1] -= 16.5 * clampedDt; // Realistic gravity on sparks!
      sp.pos[0] += sp.vel[0] * clampedDt;
      sp.pos[1] += sp.vel[1] * clampedDt;
      sp.pos[2] += sp.vel[2] * clampedDt;
      if (sp.pos[1] < 0.05) {
        sp.pos[1] = 0.05;
        sp.vel[1] *= -0.45;
        sp.vel[0] *= 0.7;
        sp.vel[2] *= 0.7;
      }
    }
  }

  // ==========================================================================
  // ASSEMBLE RENDER QUEUE FOR WEBGPU / WEBGL2
  // ==========================================================================
  buildRenderQueue() {
    const opaqueDraws = [];
    const transparentDraws = [];

    // 1. Static Grounded Mega-Plant Building
    opaqueDraws.push({
      meshKey: 'plantOpaque',
      modelMatrix: mat4FromTRS([0, 0, 0], [0, 0, 0], [1, 1, 1]),
      tint: [1, 1, 1, 1],
      extraEmissive: 0.0
    });

    // 2. 4 Aegis Heavy Gunships on Grounded Assembly Cradles
    for (const bay of this.gunshipBays) {
      opaqueDraws.push({
        meshKey: 'gunshipCradle',
        modelMatrix: mat4FromTRS(bay.pos, [0, 0, 0], [1, 1, 1]),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.0
      });
    }

    // 3. 34 Articulated 6-Axis Robotic Arms (Base -> Turret -> Upper Arm -> Forearm + Torch Tip!)
    for (const r of this.robotArms) {
      const isSelected = (this.selectedMachineId === r.id) || (r.overdriveTimer > 0);
      const hi = isSelected ? 0.35 : 0.0;

      // Pedestal Base bolted to Plinth
      opaqueDraws.push({
        meshKey: 'robotBase',
        modelMatrix: mat4FromTRS(r.basePos, [0, 0, 0], [1, 1, 1]),
        tint: r.color,
        extraEmissive: hi
      });

      // Rotating Waist Turret (sits at top of 0.85m pedestal)
      const sinY = Math.sin(r.yaw), cosY = Math.cos(r.yaw);
      const fwdHoriz = [sinY, 0, cosY];
      const rightHoriz = [cosY, 0, -sinY];
      const turretOrigin = [r.basePos[0], r.basePos[1] + 0.85, r.basePos[2]];
      opaqueDraws.push({
        meshKey: 'robotTurret',
        modelMatrix: mat4FromBasis(rightHoriz, [0, 1, 0], fwdHoriz, turretOrigin),
        tint: r.color,
        extraEmissive: hi
      });

      // Upper Boom Link L1 (pivots around rightHoriz at shoulderPos!)
      const sp = r.shoulderPitch;
      const arm1Up = [
        fwdHoriz[0] * Math.sin(sp),
        Math.cos(sp),
        fwdHoriz[2] * Math.sin(sp)
      ];
      const arm1Fwd = v3Norm(v3Cross(rightHoriz, arm1Up));
      opaqueDraws.push({
        meshKey: 'robotUpperArm',
        modelMatrix: mat4FromBasis(rightHoriz, arm1Up, arm1Fwd, r.shoulderPos),
        tint: r.color,
        extraEmissive: hi
      });

      // Forearm + Plasma Welder Link L2 (pivots at elbowWorld, tip touches exact weld seam!)
      const tp = r.shoulderPitch + r.elbowPitch;
      const arm2Up = [
        fwdHoriz[0] * Math.sin(tp),
        Math.cos(tp),
        fwdHoriz[2] * Math.sin(tp)
      ];
      const arm2Fwd = v3Norm(v3Cross(rightHoriz, arm2Up));
      opaqueDraws.push({
        meshKey: 'robotForearm',
        modelMatrix: mat4FromBasis(rightHoriz, arm2Up, arm2Fwd, r.elbowWorld),
        tint: r.color,
        extraEmissive: r.weldingActive ? 0.45 : hi
      });

      // Intense Plasma Welding Arc Core Sphere right at hull seam contact!
      if (r.weldingActive) {
        const pulse = 0.22 + Math.random() * 0.16;
        transparentDraws.push({
          meshKey: 'unitBox',
          modelMatrix: mat4FromTRS(r.tipWorld, [this.time * 8, this.time * 5, 0], [pulse, pulse, pulse]),
          tint: [0.68, 0.92, 1.0, 0.92],
          extraEmissive: 9.0
        });
      }
    }

    // 4. 5 Giant Bipedal Combat Mechs (Grounded Pedestal/Legs + Articulated Waist Torso + Left/Right Weapon Arms!)
    for (const m of this.mechBays) {
      const isTan = m.variant === 'TAN';
      const cy = Math.cos(m.yaw), sy = Math.sin(m.yaw);
      const baseRight = [cy, 0, -sy];
      const baseFwd = [sy, 0, cy];

      opaqueDraws.push({
        meshKey: isTan ? 'mechLegsTan' : 'mechLegsBlack',
        modelMatrix: mat4FromBasis(baseRight, [0, 1, 0], baseFwd, m.pos),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.0
      });

      // Animated Mech Upper Torso at Waist Pivot (y = 9.55m)
      const totalYaw = m.yaw + m.torsoYaw;
      const tcy = Math.cos(totalYaw), tsy = Math.sin(totalYaw);
      const tRight = [tcy, 0, -tsy];
      const tFwdFlat = [tsy, 0, tcy];
      const cp = Math.cos(m.torsoPitch), sp = Math.sin(m.torsoPitch);
      const tUp = [tFwdFlat[0] * sp, cp, tFwdFlat[2] * sp];
      const tFwd = v3Norm(v3Cross(tRight, tUp));
      const waistPos = [
        m.pos[0] + baseFwd[0] * 0.1,
        m.pos[1] + 9.55,
        m.pos[2] + baseFwd[2] * 0.1
      ];

      opaqueDraws.push({
        meshKey: isTan ? 'mechTorsoTan' : 'mechTorsoBlack',
        modelMatrix: mat4FromBasis(tRight, tUp, tFwd, waistPos),
        tint: [1, 1, 1, 1],
        extraEmissive: m.diagnosticTimer > 0 ? 0.25 : 0.0
      });

      // Articulated Left & Right Heavy Mech Arms attached to Shoulder Mounts (±3.25, +3.15, 0) in Torso Frame!
      for (const isRight of [false, true]) {
        const sign = isRight ? 1 : -1;
        const shPos = [
          waistPos[0] + tRight[0] * (sign * 3.25) + tUp[0] * 3.15,
          waistPos[1] + tRight[1] * (sign * 3.25) + tUp[1] * 3.15,
          waistPos[2] + tRight[2] * (sign * 3.25) + tUp[2] * 3.15
        ];
        const ap = isRight ? m.rightArmPitch : m.leftArmPitch;
        const cap = Math.cos(ap), sap = Math.sin(ap);
        const aUp = [
          tUp[0] * cap + tFwd[0] * sap,
          tUp[1] * cap + tFwd[1] * sap,
          tUp[2] * cap + tFwd[2] * sap
        ];
        const aFwd = v3Norm(v3Cross(tRight, aUp));
        const meshKey = isTan
          ? (isRight ? 'mechArmRTan' : 'mechArmLTan')
          : (isRight ? 'mechArmRBlack' : 'mechArmLBlack');

        opaqueDraws.push({
          meshKey,
          modelMatrix: mat4FromBasis(tRight, aUp, aFwd, shPos),
          tint: [1, 1, 1, 1],
          extraEmissive: 0.0
        });
      }
    }

    // 5. 4 Overhead Bridge Cranes + Trolleys + Stretched Hoist Cables + Clamped Heavy Payloads!
    for (const c of this.overheadCranes) {
      opaqueDraws.push({
        meshKey: c.hall === 'A' ? 'craneGirderA' : 'craneGirderB',
        modelMatrix: mat4FromTRS([c.centerX, c.railY + 0.15, c.z], [0, 0, 0], [1, 1, 1]),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.0
      });

      const tx = c.centerX + c.trolleyX;
      const ty = c.railY + 0.45;
      opaqueDraws.push({
        meshKey: 'craneTrolley',
        modelMatrix: mat4FromTRS([tx, ty, c.z], [0, 0, 0], [1, 1, 1]),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.0
      });

      // 4 Steel Hoist Cables connecting Trolley directly to Payload Spreader (ZERO air gap!)
      const payloadY = ty - c.cableLen;
      for (const cxOff of [-0.65, 0.65]) {
        for (const czOff of [-0.55, 0.55]) {
          opaqueDraws.push({
            meshKey: 'cableCyl',
            modelMatrix: mat4FromTRS([tx + cxOff, payloadY, c.z + czOff], [0, 0, 0], [1, c.cableLen + 0.45, 1]),
            tint: [1, 1, 1, 1],
            extraEmissive: 0.0
          });
        }
      }

      opaqueDraws.push({
        meshKey: 'cranePayload',
        modelMatrix: mat4FromTRS([tx, payloadY, c.z], [0, 0, 0], [1, 1, 1]),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.0
      });
    }

    // 6. 2 Hydraulic 4,000-Ton Forging Press Rams + 6 Glowing Red-Hot Armor Billets on Roller Conveyor
    for (const fp of this.forgePresses) {
      opaqueDraws.push({
        meshKey: 'forgeRam',
        modelMatrix: mat4FromTRS([fp.pos[0], fp.ramY, fp.pos[2]], [0, 0, 0], [1, 1, 1]),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.0
      });
    }
    for (const b of this.hotBillets) {
      opaqueDraws.push({
        meshKey: 'hotBillet',
        modelMatrix: mat4FromTRS([b.x, b.y, b.z], [0, 0, 0], [1, 1, 1]),
        tint: [1, 1, 1, 1],
        extraEmissive: 2.2
      });
    }

    // 7. 8 Autonomous Yellow LiDAR Logistics AGVs
    for (const agv of this.agvVehicles) {
      const cy = Math.cos(agv.yaw), sy = Math.sin(agv.yaw);
      opaqueDraws.push({
        meshKey: 'agvCart',
        modelMatrix: mat4FromBasis([cy, 0, -sy], [0, 1, 0], [sy, 0, cy], agv.pos),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.0
      });
    }

    // 7b. MOLTEN FOUNDRY: tilting ladles, trunnion yokes, glowing pour streams
    for (const l of this.moltenLadles) {
      // Overhead yoke hanger stays level on the monorail; the ladle tilts inside its trunnions
      opaqueDraws.push({
        meshKey: 'ladleYoke',
        modelMatrix: mat4FromTRS(l.pos, [0, 0, 0], [1, 1, 1]),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.0
      });
      opaqueDraws.push({
        meshKey: 'moltenLadle',
        modelMatrix: mat4FromTRS(l.pos, [l.tilt, 0, 0], [1, 1, 1]),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.35 * l.pour
      });
      if (l.pour > 0.03) {
        // Stream leaves the pouring lip (rotated with the ladle) and falls straight down
        const ct = Math.cos(l.tilt), stt = Math.sin(l.tilt);
        const lip = [
          l.pos[0],
          l.pos[1] + 1.48 * ct - 2.35 * stt,
          l.pos[2] + 1.48 * stt + 2.35 * ct
        ];
        opaqueDraws.push({
          meshKey: 'pourStream',
          modelMatrix: mat4FromTRS([lip[0], Math.max(3.2, lip[1]), lip[2]], [0, 0, 0], [l.pour, 1, l.pour]),
          tint: [1, 1, 1, 1],
          extraEmissive: 2.4 * l.pour
        });
      }
    }

    // 7c. CONTINUOUS CASTER: 10 glowing red-hot slab strands riding the runout table
    for (const st of this.casterStrands) {
      opaqueDraws.push({
        meshKey: 'casterStrand',
        modelMatrix: mat4FromTRS([st.x, 0.62, st.z], [0, 0, 0], [1, 1, 1]),
        tint: [1, 1, 1, 1],
        extraEmissive: 1.8
      });
    }

    // 7d. MINSTER PRESS LINE: 4 white rams + armor plates indexing through the conveyor
    for (const p of this.minsterPresses) {
      opaqueDraws.push({
        meshKey: 'minsterRam',
        modelMatrix: mat4FromTRS([p.pos[0], p.ramY, p.pos[2]], [0, 0, 0], [1, 1, 0.85]),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.0
      });
    }
    for (const b of this.minsterBillets) {
      opaqueDraws.push({
        meshKey: 'hotBillet',
        modelMatrix: mat4FromTRS([b.x, b.y, b.z], [0, 0, 0], [1.0, 0.9, 0.82]),
        tint: [1, 1, 1, 1],
        extraEmissive: b.tempGlow * 1.6
      });
    }

    // 7e. STORAGE VAULT: two ASRS stacker crane masts + travelling carriages
    for (const st of this.stackerCranes) {
      opaqueDraws.push({
        meshKey: 'stackerMast',
        modelMatrix: mat4FromTRS([st.x, 0, st.aisleZ], [0, 0, 0], [1, 1, 1]),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.0
      });
      opaqueDraws.push({
        meshKey: 'stackerCarriage',
        modelMatrix: mat4FromTRS([st.x, st.carriageY, st.aisleZ], [0, 0, 0], [1, 1, 1]),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.0
      });
    }

    // 7f. BAY 003: rotating yellow twin-boom hub crane + staged finished products + cargo AGVs
    if (this.rotaryCrane) {
      opaqueDraws.push({
        meshKey: 'rotaryCrane',
        modelMatrix: mat4FromTRS(this.rotaryCrane.pos, [0, this.rotaryCrane.yaw, 0], [1, 1, 1]),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.0
      });
    }
    for (const g of this.finishedGunships) {
      const gy = Math.cos(g.yaw), gs = Math.sin(g.yaw);
      opaqueDraws.push({
        meshKey: 'gunshipCradle',
        modelMatrix: mat4FromBasis([gy, 0, -gs], [0, 1, 0], [gs, 0, gy], g.pos),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.0
      });
    }
    for (const m of this.finishedMechs) {
      const isTan = m.variant === 'TAN';
      const cy = Math.cos(m.yaw), sy = Math.sin(m.yaw);
      const baseRight = [cy, 0, -sy];
      const baseFwd = [sy, 0, cy];
      const waistPos = [m.pos[0] + baseFwd[0] * 0.1, 9.55, m.pos[2] + baseFwd[2] * 0.1];
      opaqueDraws.push({
        meshKey: isTan ? 'mechLegsTan' : 'mechLegsBlack',
        modelMatrix: mat4FromBasis(baseRight, [0, 1, 0], baseFwd, m.pos),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.0
      });
      opaqueDraws.push({
        meshKey: isTan ? 'mechTorsoTan' : 'mechTorsoBlack',
        modelMatrix: mat4FromBasis(baseRight, [0, 1, 0], baseFwd, waistPos),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.0
      });
      for (const isRight of [false, true]) {
        const sign = isRight ? 1 : -1;
        const ap = isRight ? -0.34 : -0.26;
        const cap = Math.cos(ap), sap = Math.sin(ap);
        const aUp = [baseFwd[0] * sap, cap, baseFwd[2] * sap];
        const aFwd = v3Norm(v3Cross(baseRight, aUp));
        const shPos = [
          waistPos[0] + baseRight[0] * (sign * 3.25) + 3.15 * 0,
          waistPos[1] + 3.15,
          waistPos[2] + baseRight[2] * (sign * 3.25)
        ];
        opaqueDraws.push({
          meshKey: isTan
            ? (isRight ? 'mechArmRTan' : 'mechArmLTan')
            : (isRight ? 'mechArmRBlack' : 'mechArmLBlack'),
          modelMatrix: mat4FromBasis(baseRight, aUp, aFwd, shPos),
          tint: [1, 1, 1, 1],
          extraEmissive: 0.0
        });
      }
    }
    for (const agv of this.hangarAGVs) {
      const cy = Math.cos(agv.yaw), sy = Math.sin(agv.yaw);
      opaqueDraws.push({
        meshKey: 'agvCart',
        modelMatrix: mat4FromBasis([cy, 0, -sy], [0, 1, 0], [sy, 0, cy], agv.pos),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.0
      });
    }

    // 8. Frosted Daylight Clerestory Curtain Walls & Skylights
    transparentDraws.push({
      meshKey: 'plantGlass',
      modelMatrix: mat4FromTRS([0, 0, 0], [0, 0, 0], [1, 1, 1]),
      tint: [1, 1, 1, 1],
      extraEmissive: 0.0
    });

    // 9. Molten Welding & Forging Sparks
    for (const sp of this.sparks) {
      const life = 1.0 - (sp.age / sp.maxAge);
      const s = sp.size;
      transparentDraws.push({
        meshKey: 'unitBox',
        modelMatrix: mat4FromTRS(sp.pos, [0, 0, 0], [s, s, s * 2.2]),
        tint: [sp.color[0], sp.color[1], sp.color[2], sp.color[3] * life],
        extraEmissive: sp.emissive * life
      });
    }

    return { opaqueDraws, transparentDraws };
  }
}
