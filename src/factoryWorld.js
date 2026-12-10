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
      },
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
    // 6. STEEL PRODUCTION & MOLTEN FOUNDRY WING (HUGE: X = -120 .. +120, Z = -82 .. -250)
    //    6 OVERHEAD TILTING MOLTEN-STEEL LADLES pouring into tundish vats on an overhead
    //    monorail + 16-STRAND CONTINUOUS BILLET CASTER + 6 WHITE MINSTER STAMPING PRESSES!
    //    The row leaves a clear 42m gate on X = 0 so the north-south transit lane runs
    //    dead straight from the assembly hall, through the foundry, into the vault.
    // ------------------------------------------------------------------------
    const LADLE_Z = -152.0;
    const ladleXs = [-105.0, -63.0, -21.0, 21.0, 63.0, 105.0];
    ladleXs.forEach((lx, i) => {
      this.moltenLadles.push({
        id: `LADLE-MOLTEN-0${i + 1}`,
        pos: [lx, 11.0, LADLE_Z],           // Trunnion pivot; yoke reaches the monorail at Y = 16.2m
        vatPos: [lx, 0.0, LADLE_Z + 2.4],   // Tundish vat receiving the pour stream
        tilt: 0.0,
        pour: 0.0,
        phase: i * 1.7,
        speed: 0.40 + i * 0.05
      });
    });

    // 16 glowing red-hot slab strands riding the continuous caster runout (X = -96 .. +96 at Z = -222)
    for (let i = 0; i < 16; i++) {
      this.casterStrands.push({
        x: -96 + i * 12.8,
        y: 2.35,
        z: -222.0,
        speed: 2.6 + (i % 3) * 0.3
      });
    }

    // 6 White Minster-style heavy stamping presses straddling the blue conveyor at Z = -108
    const minsterXs = [-90.0, -54.0, -18.0, 18.0, 54.0, 90.0];
    minsterXs.forEach((mx, i) => {
      this.minsterPresses.push({
        id: `MINSTER-PRESS-0${i + 1}`,
        pos: [mx, 0.0, -108.0],
        ramY: 6.4,
        phase: i * (Math.PI * 0.34),
        cycleSpeed: 1.05,
        stamped: false
      });
    });
    // 14 Armor plates riding the Minster conveyor (X = -110 .. +110 at Z = -108)
    for (let i = 0; i < 14; i++) {
      this.minsterBillets.push({
        x: -110 + i * 17.0,
        y: 1.48,
        z: -108.0,
        tempGlow: 0.55
      });
    }

    // ------------------------------------------------------------------------
    // 7. AUTOMATED STEEL & PARTS STORAGE VAULT (HUGE: X = -84 .. +84, Z = -404 .. -264)
    //    4 ASRS STACKER CRANES riding floor/ceiling guide rails down the aisles at
    //    X = -36 / -20 / +20 / +36, travelling the length of 8 multi-tier rack banks.
    // ------------------------------------------------------------------------
    const vaultAisleCenters = [-36.0, -20.0, 20.0, 36.0];
    vaultAisleCenters.forEach((ax, i) => {
      this.stackerCranes.push({
        id: `ASRS-STACKER-0${i + 1}`, axis: 'z', aisleX: ax,
        pos: [ax, 0.0, -304.0 - i * 6.0], min: -384.0, max: -286.0,
        carriageY: 4.0 + i * 4.5, phase: i * 1.9, speed: 0.15 - i * 0.01, callTarget: null
      });
    });

    // ------------------------------------------------------------------------
    // 8. FINISHED PRODUCTS & PARTS MEGA-HANGAR "BAY 003" (HUGE: X = -124 .. +124,
    //    Z = +76 .. +258, 46m roof). Giant reactor/tank cylinders, suspended engine
    //    assemblies, a two-level catwalk ring, a rotating twin-boom hub crane, two
    //    full-span bridge cranes, 6 cargo AGVs and 6 illuminated landing pads.
    // ------------------------------------------------------------------------
    this.rotaryCrane = {
      id: 'HANGAR-ROTARY-CRANE-01',
      pos: [0.0, 36.0, 172.0],
      yaw: 0.0,
      speed: 0.09,
      callTarget: null
    };

    const hangarLoop = [
      [-96.0, 96.0], [96.0, 96.0], [96.0, 236.0], [-96.0, 236.0]
    ];
    for (let i = 0; i < 6; i++) {
      const wpIdx = i % hangarLoop.length;
      const nextIdx = (wpIdx + 1) % hangarLoop.length;
      const frac = (i * 0.19) % 1.0;
      const x = hangarLoop[wpIdx][0] + (hangarLoop[nextIdx][0] - hangarLoop[wpIdx][0]) * frac;
      const z = hangarLoop[wpIdx][1] + (hangarLoop[nextIdx][1] - hangarLoop[wpIdx][1]) * frac;
      this.hangarAGVs.push({
        id: `HANGAR-AGV-0${i + 1}`,
        path: hangarLoop,
        wpIdx: nextIdx,
        pos: [x, 0.0, z],
        yaw: 0,
        speed: 5.2 + (i % 3) * 0.8
      });
    }

    // Staged finished products on the six illuminated Bay 003 landing pads
    this.finishedGunships = [
      { id: 'FINISHED-GUNSHIP-01', pos: [-58.0, 0.0, 104.0], yaw: 0.0 },
      { id: 'FINISHED-GUNSHIP-02', pos: [58.0, 0.0, 152.0], yaw: Math.PI },
      { id: 'FINISHED-GUNSHIP-03', pos: [-58.0, 0.0, 210.0], yaw: Math.PI * 0.5 }
    ];
    this.finishedMechs = [
      { id: 'FINISHED-MECH-01', pos: [58.0, 0.0, 104.0], yaw: -Math.PI * 0.5, variant: 'TAN' },
      { id: 'FINISHED-MECH-02', pos: [-58.0, 0.0, 152.0], yaw: Math.PI * 0.5, variant: 'BLACK' },
      { id: 'FINISHED-MECH-03', pos: [58.0, 0.0, 210.0], yaw: -Math.PI * 0.5, variant: 'TAN' }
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
        pos: [0.0, 20.0, -104.0],
        target: [0.0, 9.0, -152.0]
      },
      {
        label: '9: ASRS Storage Vault',
        pos: [0.0, 9.0, -272.0],
        target: [0.0, 8.0, -352.0]
      },
      {
        label: '0: BAY 003 Hangar',
        pos: [0.0, 20.0, 92.0],
        target: [0.0, 12.0, 176.0]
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
    // Cascaded campus (one straight axis, X centred on 0, all on ONE grounded slab):
    //   Bay 003 Hangar  X -124..124 / Z +76..+258 (roof 46m)   <- south end
    //   Main Assembly   X  -60.. 62 / Z -68.. +58 (roof 24m)
    //   Molten Foundry  X -120..120 / Z -250..-82 (roof 36m)
    //   Storage Vault   X  -84.. 84 / Z -404..-264 (roof 32m)  <- north end
    const X_MIN = -60, X_MAX = 62;
    const Z_MIN = -68, Z_MAX = 58;
    const ROOF_Y = 24.0;
    const CAMPUS_X_MIN = -132, CAMPUS_X_MAX = 132;
    const CAMPUS_Z_MIN = -412, CAMPUS_Z_MAX = 268;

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
  // CASCADED SECTOR ARRAY — four buildings strung end to end on one straight run
  // (all centred on X = 0, walk north / -Z and you pass hall by hall):
  //   BAY 003  : Z +258 .. +76,  X -124 .. +124, roof 46m  (reactor cylinders, engine bells, catwalk
  //              grid, rotary hub crane, 6 landing pads, container yards — dark capital-ship look)
  //   MAIN     : Z  +58 .. -68,  X  -60 .. +62,  roof 24m  (gunship + mech assembly lines)
  //   FOUNDRY  : Z  -82 .. -250, X -120 .. +120, roof 36m  (5 ladles, 16-strand caster, 6 Minsters)
  //   VAULT    : Z -264 .. -404, X  -84 .. +84,  roof 32m  (8 rack banks / 4 ASRS aisles, 140m avenue)
  // ==========================================================================
  _buildExpandedWings(mb, glass, C) {
    const {
      matSteel, matTruss, matConcrete, matEnamel, matCeilingLight, matFloor,
      matSkylightGlass, hazardYellow, darkSteelCol, trussGreyCol, whiteColumnCol,
      mechWallSlate, safetyBlue
    } = C;

    const CORR_W = 9.0, CORR_H = 5.8;
    const FX0 = -120, FX1 = 120, FZ0 = -250, FZ1 = -82, FROOF = 36.0;
    // VAULT sits directly beyond the foundry, rotated so its 140m aisle runs with the cascade
    const VX0 = -84, VX1 = 84, VZ0 = -404, VZ1 = -264, VROOF = 32.0;
    const HX0 = -124, HX1 = 124, HZ0 = 76, HZ1 = 258, HROOF = 46.0;

    const foundryWall = [0.31, 0.28, 0.25, 1.0];
    const vaultWall = [0.30, 0.32, 0.35, 1.0];
    const hangarWall = [0.13, 0.15, 0.18, 1.0];
    const hangarDeep = [0.08, 0.09, 0.11, 1.0];
    const hazardOrange = [0.86, 0.42, 0.10, 1.0];
    const moltenCol = [1.0, 0.70, 0.20, 1.0];
    const matMoltenGlow = { metallic: 0.10, roughness: 0.12, emissive: 6.5, matType: 1.0 };
    const matWhiteEnamel = { metallic: 0.30, roughness: 0.30, emissive: 0.0, matType: 5.0 };
    const matVaultLight = { metallic: 0.10, roughness: 0.15, emissive: 4.2, matType: 1.0 };
    const matHangarLamp = { metallic: 0.10, roughness: 0.15, emissive: 5.4, matType: 1.0 };

    // ------------------------------------------------------------------------
    // A. TRANSIT CORRIDORS + interstitial service runs
    // ------------------------------------------------------------------------
    mb.addSciFiCorridorZ(0.0, 57.0, 77.0, CORR_W, CORR_H);     // BAY 003 <-> MAIN
    mb.addSciFiCorridorZ(0.0, -82.0, -67.0, CORR_W, CORR_H);   // MAIN    <-> FOUNDRY
    mb.addSciFiCorridorZ(0.0, -264.0, -250.0, CORR_W, CORR_H); // FOUNDRY <-> VAULT
    mb.addSciFiCorridorX(0.0, 62.0, 77.0, CORR_W, CORR_H);     // sealed spur (expansion bay 004)
    for (const [px, pz, rot] of [[5.9, -73.0, 0], [-5.9, -73.0, 0], [69.5, 5.9, 1], [69.5, -5.9, 1],
                                 [5.9, 65.0, 0], [-5.9, 65.0, 0], [5.9, -257.0, 0], [-5.9, -257.0, 0]]) {
      const sx = rot ? 1.2 : 0.35, sz = rot ? 0.35 : 1.2;
      mb.addBoxYSpan(px, 0.12, 3.4, pz, sx, sz, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
      mb.addBox(px, 3.7, pz, rot ? 1.5 : 0.5, 0.5, rot ? 0.5 : 1.5, [0.92, 0.95, 0.98, 1.0], matCeilingLight, 0.8);
    }
    for (const [ax, az, len, alongZ] of [[0.0, -74.5, 15.0, 1], [69.5, 0.0, 15.0, 0], [0.0, 66.5, 19.0, 1], [0.0, -257.0, 14.0, 1]]) {
      for (const s of [-1, 1]) {
        if (alongZ) {
          mb.addCylinderBetween([s * 3.55, 4.75, az - len * 0.5], [s * 3.55, 4.75, az + len * 0.5], 0.25, 0.25, 10, [0.44, 0.47, 0.52, 1.0], matSteel);
          mb.addBoxYSpan(s * 4.05, 3.05, 3.28, az, 0.42, len, [0.30, 0.34, 0.39, 1.0], matSteel, 0.5);
        } else {
          mb.addCylinderBetween([ax - len * 0.5, 4.75, s * 3.55], [ax + len * 0.5, 4.75, s * 3.55], 0.25, 0.25, 10, [0.44, 0.47, 0.52, 1.0], matSteel);
          mb.addBoxYSpan(ax, 3.05, 3.28, s * 4.05, len, 0.42, [0.30, 0.34, 0.39, 1.0], matSteel, 0.5);
        }
      }
    }

    // Sealed roller shutter + hazard header capping the eastern service spur
    mb.addBoxYSpan(76.3, 0.0, 6.2, 0.0, 0.5, 9.4, [0.30, 0.32, 0.36, 1.0], matSteel, 0.4);
    for (let i = 0; i < 10; i++) {
      mb.addBoxYSpan(76.0, 0.18 + i * 0.6, 0.18 + i * 0.6 + 0.42, 0.0, 0.18, 8.9, i % 2 ? [0.26, 0.28, 0.33, 1.0] : [0.33, 0.35, 0.40, 1.0], matSteel, 0.5);
    }
    mb.addBoxYSpan(76.0, 6.2, 6.9, 0.0, 0.55, 9.6, hazardYellow, matEnamel, 0.6);
    for (let i = 0; i < 6; i++) {
      mb.addBoxYSpan(80.4, 0.0, 0.03, -3.2 + i * 1.3, 0.5, 0.55, i % 2 ? hazardYellow : [0.10, 0.10, 0.11, 1.0], matEnamel, 0.7);
    }

    // ========================================================================
    // B. STEEL PRODUCTION & MOLTEN FOUNDRY WING (240m x 168m x 36m)
    // ========================================================================
    mb.addBoxYSpan(FX0, 0.0, FROOF, (FZ0 + FZ1) * 0.5, 2.6, FZ1 - FZ0, foundryWall, matConcrete, 0.12);
    mb.addBoxYSpan(FX1, 0.0, FROOF, (FZ0 + FZ1) * 0.5, 2.6, FZ1 - FZ0, foundryWall, matConcrete, 0.12);
    mb.addPortalWallX(FZ0, 2.6, FX0, FX1, 0.0, FROOF, -5.35, 5.35, 6.45, foundryWall, matConcrete, 0.12);
    mb.addPortalWallX(FZ1, 2.0, FX0, FX1, 0.0, FROOF, -5.35, 5.35, 6.45, foundryWall, matConcrete, 0.12);
    for (const sx of [-5.0, 5.0]) {
      mb.addBoxYSpan(sx, 6.45, 7.1, FZ1 - 1.02, 0.55, 0.45, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
    }
    mb.addBoxYSpan(0.0, 6.45, 7.1, FZ1 - 1.02, 10.5, 0.45, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
    for (const sx of [-5.0, 5.0]) {
      mb.addBoxYSpan(sx, 6.45, 7.1, FZ0 + 1.02, 0.55, 0.45, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
    }
    mb.addBoxYSpan(0.0, 6.45, 7.1, FZ0 + 1.02, 10.5, 0.45, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
    mb.addBoxYSpan(0.0, FROOF, FROOF + 0.9, (FZ0 + FZ1) * 0.5, FX1 - FX0 + 5.2, FZ1 - FZ0 + 5.2, [0.19, 0.18, 0.17, 1.0], matSteel, 0.08);
    glass.addBoxYSpan(FX0 + 1.1, 26.0, 32.0, (FZ0 + FZ1) * 0.5, 0.25, FZ1 - FZ0 - 12.0, [0.98, 0.90, 0.80, 0.45], matSkylightGlass, 0.22);
    glass.addBoxYSpan(FX1 - 1.1, 26.0, 32.0, (FZ0 + FZ1) * 0.5, 0.25, FZ1 - FZ0 - 12.0, [0.98, 0.90, 0.80, 0.45], matSkylightGlass, 0.22);
    // Roof trusses + high-bay LED banks
    for (let tz = -88; tz >= -246; tz -= 12.0) {
      mb.addTrussSpan([FX0 + 1.4, FROOF - 1.8, tz], [FX1 - 1.4, FROOF - 1.8, tz], 1.9, 1.0, trussGreyCol, matTruss, 4.8);
      for (const lx of [-96, -64, -32, 0, 32, 64, 96]) {
        mb.addCylinderBetween([lx, 30.6, tz], [lx, FROOF - 0.3, tz], 0.055, 0.055, 6, darkSteelCol, matSteel);
        mb.addBoxYSpan(lx, 30.2, 30.42, tz, 3.8, 1.5, darkSteelCol, matSteel, 0.5);
        mb.addBoxYSpan(lx, 30.02, 30.2, tz, 3.55, 1.3, [0.98, 0.93, 0.84, 1.0], matCeilingLight, 1.0);
      }
    }
    // Buttress piers along the walls (sooty refractory concrete)
    for (let bx = -108; bx <= 108; bx += 18.0) {
      for (const [wx, s] of [[FX0 + 1.6, 1], [FX1 - 1.6, -1]]) {
        mb.addBoxYSpan(wx, 0.0, 24.0, bx, 1.4, 2.6, [0.26, 0.24, 0.22, 1.0], matConcrete, 0.2);
        mb.addBoxYSpan(wx - s * 1.2, 8.0, 9.2, bx, 0.8, 2.8, hazardYellow, matEnamel, 0.5);
      }
    }
    // Dead-straight north-south transit lane (south portal -> north portal -> vault)
    for (const sx of [-5.4, 5.4]) {
      mb.addBoxYSpan(sx, 0.0, 0.02, (FZ0 + FZ1) * 0.5, 0.22, FZ1 - FZ0 - 6.0, hazardYellow, matEnamel, 0.7);
    }
    for (let lz = FZ1 - 4.0; lz >= FZ0 + 3.0; lz -= 3.4) {
      mb.addBoxYSpan(0.0, 0.0, 0.02, lz, 0.18, 1.5, [0.92, 0.94, 0.96, 1.0], matEnamel, 0.7);
    }
    for (const lz of [FZ1 - 2.2, FZ0 + 2.2]) {
      for (let i = -4; i <= 4; i++) {
        mb.addBoxYSpan(i * 1.3, 0.0, 0.025, lz, 0.62, 1.9, i % 2 ? hazardYellow : [0.10, 0.10, 0.11, 1.0], matEnamel, 0.7);
      }
    }
    // Pour-pit hazard chevrons around every tundish
    for (const l of this.moltenLadles) {
      for (let i = -3; i <= 3; i++) {
        mb.addBoxYSpan(l.vatPos[0] + i * 2.2, 0.0, 0.03, l.vatPos[2] + 6.4, 1.0, 0.5, i % 2 ? hazardYellow : [0.10, 0.10, 0.11, 1.0], matEnamel, 0.7);
        mb.addBoxYSpan(l.vatPos[0] + i * 2.2, 0.0, 0.03, l.vatPos[2] - 6.4, 1.0, 0.5, i % 2 ? hazardYellow : [0.10, 0.10, 0.11, 1.0], matEnamel, 0.7);
      }
    }

    // ---- B1. TUNDISH VATS + launders to the caster ----
    for (const l of this.moltenLadles) {
      const [vx, , vz] = l.vatPos;
      mb.addBoxYSpan(vx, 0.0, 2.9, vz, 9.4, 6.2, [0.20, 0.19, 0.18, 1.0], matSteel, 0.28);
      mb.addBoxYSpan(vx, 2.9, 3.12, vz, 10.1, 6.8, [0.14, 0.13, 0.12, 1.0], matSteel, 0.4);
      mb.addBoxYSpan(vx, 3.05, 3.17, vz, 8.0, 4.9, moltenCol, matMoltenGlow, 1.0);
      for (const sz of [-3.3, 3.3]) {
        mb.addBoxYSpan(vx, 0.0, 3.3, vz + sz, 9.6, 0.4, [0.10, 0.10, 0.11, 1.0], matSteel, 0.5);
      }
      // Refractory launder trough running north to the casting platform
      mb.addBoxYSpan(vx, 2.4, 2.95, vz - 12.0, 2.6, 18.0, [0.17, 0.16, 0.15, 1.0], matSteel, 0.4);
      mb.addBoxYSpan(vx, 2.6, 2.82, vz - 12.0, 2.05, 17.4, moltenCol, matMoltenGlow, 1.0);
      // Support piers + warning barrier (unmanned cell)
      for (const dz of [-6.0, -12.0, -18.0]) {
        mb.addBoxYSpan(vx, 0.0, 2.4, vz + dz, 1.6, 1.6, [0.22, 0.21, 0.20, 1.0], matSteel, 0.4);
      }
      mb.addSafetyRailSpan(vx - 5.2, vz + 5.4, vx + 5.2, vz + 5.4, 0.0, 1.15, 2.0);
      mb.addCylinderBetween([vx + 5.7, 0.0, vz + 5.7], [vx + 5.7, 1.6, vz + 5.7], 0.11, 0.11, 8, darkSteelCol, matSteel);
      mb.addCylinderBetween([vx + 5.7, 1.6, vz + 5.7], [vx + 5.7, 2.0, vz + 5.7], 0.24, 0.24, 10, [1.0, 0.32, 0.10, 1.0], matMoltenGlow);
    }

    // ---- B2. OVERHEAD LADLE MONORAIL (with roof hangers + truss tie beams) ----
    const LADLE_Z = -152.0;
    mb.addBoxYSpan(0.0, 16.2, 17.0, LADLE_Z, 232.0, 1.7, [0.30, 0.29, 0.27, 1.0], matSteel, 0.28);
    mb.addBoxYSpan(0.0, 17.0, 17.24, LADLE_Z, 232.0, 0.6, [0.72, 0.74, 0.78, 1.0], matSteel, 0.5);
    for (let hx = -108; hx <= 108; hx += 12.0) {
      mb.addBoxYSpan(hx, 17.0, FROOF - 1.8, LADLE_Z, 0.5, 0.5, darkSteelCol, matSteel, 0.4);
      mb.addTrussSpan([hx, 19.0, LADLE_Z - 3.6], [hx, 19.0, LADLE_Z + 3.6], 1.0, 0.45, trussGreyCol, matTruss, 3.0);
    }
    for (const l of this.moltenLadles) {
      mb.addBoxYSpan(l.pos[0], 17.24, 18.2, LADLE_Z, 5.0, 3.8, hazardYellow, matEnamel, 0.5);
      for (const sz of [-1.4, 1.4]) {
        mb.addCylinderBetween([l.pos[0] - 2.2, 17.6, LADLE_Z + sz], [l.pos[0] + 2.2, 17.6, LADLE_Z + sz], 0.32, 0.32, 10, darkSteelCol, matSteel);
      }
    }

    // ---- B3. 16-STRAND CONTINUOUS BILLET CASTER + RUNOUT TABLE ----
    mb.addBoxYSpan(0.0, 5.0, 6.0, -212.0, 232.0, 7.0, [0.22, 0.21, 0.20, 1.0], matSteel, 0.26);
    for (let cx2 = -114; cx2 <= 114; cx2 += 12.0) {
      mb.addBoxYSpan(cx2, 0.0, 5.0, -212.0, 1.2, 1.2, darkSteelCol, matSteel, 0.35);
      mb.addBoxYSpan(cx2, 5.0, 5.3, -212.0, 2.6, 7.2, trussGreyCol, matSteel, 0.5);
    }
    for (let i = 0; i < 16; i++) {
      const sx2 = -96 + i * 12.8;
      mb.addBoxYSpan(sx2, 6.0, 9.6, -212.0, 2.0, 2.0, [0.20, 0.34, 0.40, 1.0], matEnamel, 0.5);
      mb.addBoxYSpan(sx2, 9.6, 10.3, -212.0, 2.3, 2.3, darkSteelCol, matSteel, 0.4);
      mb.addCylinderBetween([sx2 - 1.5, 7.4, -210.4], [sx2 + 1.5, 7.4, -210.4], 0.13, 0.13, 8, safetyBlue, matEnamel);
      for (const t of [0.32, 0.55, 0.78]) {
        mb.addCylinderBetween([sx2, 6.0 - t * 4.6 + 1.0, -212.0 - t * 5.0 + 0.4], [sx2, 6.0 - t * 4.6 + 0.3, -212.0 - t * 5.0 - 0.2], 0.17, 0.17, 8, darkSteelCol, matSteel);
      }
    }
    mb.addBoxYSpan(0.0, 0.38, 0.68, -222.0, 236.0, 4.2, [0.24, 0.23, 0.22, 1.0], matSteel, 0.28);
    for (let rx2 = -114; rx2 <= 114; rx2 += 3.2) {
      mb.addCylinderBetween([rx2, 0.68, -223.4], [rx2, 0.68, -220.6], 0.17, 0.17, 8, [0.56, 0.58, 0.62, 1.0], matSteel);
      mb.addBoxYSpan(rx2, 0.0, 0.38, -223.4, 0.3, 0.3, trussGreyCol, matSteel, 0.5);
      mb.addBoxYSpan(rx2, 0.0, 0.38, -220.6, 0.3, 0.3, trussGreyCol, matSteel, 0.5);
    }
    mb.addSafetyRailSpan(-116.0, -224.6, 116.0, -224.6, 0.0, 1.1, 3.4);
    // Torch-cut shear gantry over the runout
    for (const sx3 of [-104.0, 104.0]) {
      mb.addBoxYSpan(sx3, 0.0, 12.0, -222.0, 1.0, 1.0, trussGreyCol, matSteel, 0.35);
    }
    mb.addBoxYSpan(0.0, 12.0, 13.0, -222.0, 210.0, 1.6, trussGreyCol, matTruss, 0.4);

    // ---- B4. SIX WHITE MINSTER PRESSES + BLUE CONVEYOR LINE (Z = -108) ----
    for (const [cx0, cx1] of [[-114.0, -11.0], [11.0, 114.0]]) {
      const cmid = (cx0 + cx1) * 0.5, clen = cx1 - cx0;
      mb.addBoxYSpan(cmid, 1.12, 1.42, -108.0, clen, 3.6, [0.16, 0.28, 0.52, 1.0], matEnamel, 0.32);
      for (let lx = cx0 + 1.4; lx <= cx1 - 1.0; lx += 4.4) {
        mb.addBoxYSpan(lx, 0.0, 1.12, -109.5, 0.36, 0.36, trussGreyCol, matSteel, 0.5);
        mb.addBoxYSpan(lx, 0.0, 1.12, -106.5, 0.36, 0.36, trussGreyCol, matSteel, 0.5);
      }
      for (let rx = cx0 + 0.6; rx <= cx1 - 0.4; rx += 1.15) {
        mb.addCylinderBetween([rx, 1.42, -109.6], [rx, 1.42, -106.4], 0.13, 0.13, 8, [0.60, 0.64, 0.68, 1.0], matSteel);
      }
    }
    mb.addBoxYSpan(0.0, 0.0, 0.15, -108.0, 22.0, 4.4, [0.34, 0.38, 0.42, 1.0], matSteel, 0.9);
    for (const p of this.minsterPresses) {
      const [px, , pz] = p.pos;
      mb.addBoxYSpan(px, 0.0, 1.12, pz, 6.4, 6.2, [0.90, 0.91, 0.93, 1.0], matWhiteEnamel, 0.28);
      for (const sz of [-2.9, 2.9]) {
        mb.addBoxYSpan(px, 1.12, 11.6, pz + sz, 4.4, 1.5, [0.92, 0.93, 0.95, 1.0], matWhiteEnamel, 0.26);
        mb.addBoxYSpan(px, 2.1, 2.85, pz + sz, 4.45, 1.55, hazardYellow, matEnamel, 0.55);
        mb.addBoxYSpan(px, 9.9, 10.4, pz + sz, 4.45, 1.55, [0.10, 0.10, 0.12, 1.0], matEnamel, 0.55);
      }
      mb.addBoxYSpan(px, 11.6, 14.0, pz, 5.8, 7.4, [0.94, 0.95, 0.96, 1.0], matWhiteEnamel, 0.2);
      mb.addBoxYSpan(px, 14.0, 14.8, pz, 4.7, 6.1, [0.30, 0.33, 0.38, 1.0], matSteel, 0.35);
      for (const hx2 of [-1.8, 1.8]) {
        mb.addCylinderBetween([px + hx2, 14.8, pz], [px + hx2, 18.2, pz], 0.46, 0.46, 12, [0.72, 0.75, 0.79, 1.0], matSteel);
      }
      mb.addCylinderBetween([px, 18.2, pz], [px, 27.0, pz], 0.32, 0.32, 10, [0.34, 0.37, 0.42, 1.0], matSteel);
      mb.addBoxYSpan(px + 4.8, 0.0, 1.1, pz - 4.6, 1.4, 2.1, [0.86, 0.87, 0.89, 1.0], matWhiteEnamel, 0.5);
      mb.addBox(px + 4.8, 1.28, pz - 4.6, 1.05, 0.44, 0.12, [0.24, 0.72, 1.0, 1.0], matCeilingLight, 0.8);
    }
    // Overhead service gantry crossing the press line
    for (const gx2 of [-112.0, 112.0]) {
      mb.addBoxYSpan(gx2, 0.0, 22.0, -94.5, 1.0, 1.0, trussGreyCol, matSteel, 0.35);
    }
    mb.addBoxYSpan(0.0, 22.0, 23.2, -94.5, 226.0, 1.6, trussGreyCol, matTruss, 0.4);
    mb.addSafetyRailSpan(-112.0, 22.0, 112.0, 22.0, 23.2, 1.1, 4.0, [0.75, 0.78, 0.82, 1.0]);

    // ---- B5. FOUNDRY SUPPORT EQUIPMENT ----
    for (let i = 0; i < 8; i++) {
      const bx = FX0 + 10.0, bz = -96.0 - i * 15.0;
      mb.addCylinderBetween([bx, 0.0, bz], [bx, 5.4, bz], 2.9, 3.4, 14, [0.52, 0.30, 0.16, 1.0], matSteel);
      mb.addCylinderBetween([bx, 5.4, bz], [bx, 5.85, bz], 3.55, 3.55, 14, [0.24, 0.24, 0.26, 1.0], matSteel);
      mb.addBoxYSpan(bx, 0.0, 0.7, bz, 6.4, 6.4, [0.30, 0.32, 0.35, 1.0], matSteel, 0.4);
      mb.addCylinderBetween([bx, 5.85, bz], [bx, 20.0, bz], 0.1, 0.1, 6, darkSteelCol, matSteel);
    }
    for (let i = 0; i < 8; i++) {
      const cxb = 60.0 + (i % 4) * 5.0, czb = -190.0 - Math.floor(i / 4) * 5.2;
      mb.addBoxYSpan(cxb, 0.0, 0.6, czb, 4.2, 4.2, [0.26, 0.25, 0.24, 1.0], matSteel, 0.4);
      mb.addBoxYSpan(cxb, 0.6, 1.3, czb, 3.8, 3.8, [0.86, 0.42, 0.12, 1.0], matMoltenGlow, 0.8);
    }
    for (let i = 0; i < 4; i++) {
      const tx = FX1 - 14.0, tz = -110.0 - i * 9.0;
      mb.addBoxYSpan(tx, 0.0, 5.0, tz, 8.6, 6.6, [0.24, 0.28, 0.32, 1.0], matSteel, 0.3);
      mb.addCylinderBetween([tx, 5.0, tz], [tx, 5.35, tz], 2.7, 2.7, 14, [0.16, 0.36, 0.44, 1.0], matEnamel);
      mb.addCylinderBetween([tx - 4.0, 0.0, tz], [tx - 4.0, 8.0, tz], 0.3, 0.3, 10, [0.30, 0.34, 0.38, 1.0], matSteel);
    }
    for (let i = 0; i < 9; i++) {
      for (let k = 0; k < 3; k++) {
        mb.addBoxYSpan(-104.0 + i * 3.0, k * 1.05, k * 1.05 + 1.0, -130.0, 2.6, 2.6, [0.34, 0.33, 0.31, 1.0], matSteel, 0.6);
      }
    }
    // Ladle transfer car rails + skull-cracker station
    for (const rz of [-120.0, -120.0 + 2.6]) {
      mb.addBoxYSpan(0.0, 0.0, 0.16, rz - 30.0, 150.0, 0.22, [0.55, 0.57, 0.61, 1.0], matSteel, 0.6);
    }

    // ========================================================================
    // C. AUTOMATED STEEL & PARTS STORAGE VAULT (168m x 140m x 32m)
    //    Final link of the cascade: the south door opens onto a 140m avenue that
    //    runs dead straight between 8 rack banks and 4 ASRS stacker aisles.
    // ========================================================================
    const VW = VX1 - VX0, VD = VZ1 - VZ0, VCX = (VX0 + VX1) * 0.5, VCZ = (VZ0 + VZ1) * 0.5;
    mb.addBoxYSpan(VX0, 0.0, VROOF, VCZ, 2.4, VD + 2.4, vaultWall, matConcrete, 0.12);
    mb.addBoxYSpan(VX1, 0.0, VROOF, VCZ, 2.4, VD + 2.4, vaultWall, matConcrete, 0.12);
    mb.addBoxYSpan(VCX, 0.0, VROOF, VZ0, VW + 5.0, 2.4, vaultWall, matConcrete, 0.12);
    mb.addPortalWallX(VZ1, 2.4, VX0, VX1, 0.0, VROOF, -5.35, 5.35, 6.45, vaultWall, matConcrete, 0.12);
    for (const sx of [-5.0, 5.0]) {
      mb.addBoxYSpan(sx, 6.45, 7.1, VZ1 - 1.2, 0.55, 0.45, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
    }
    mb.addBoxYSpan(0.0, 6.45, 7.1, VZ1 - 1.2, 10.5, 0.45, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
    mb.addBoxYSpan(VCX, VROOF, VROOF + 0.9, VCZ, VW + 5.2, VD + 5.2, [0.18, 0.20, 0.23, 1.0], matSteel, 0.08);
    // Roof trusses spanning the full width + hanging LED bays
    for (let tz = VZ0 + 8.0; tz <= VZ1 - 6.0; tz += 12.0) {
      mb.addTrussSpan([VX0 + 1.6, VROOF - 1.8, tz], [VX1 - 1.6, VROOF - 1.8, tz], 1.8, 0.9, trussGreyCol, matTruss, 4.8);
      for (const lx of [-68, -46, -24, 24, 46, 68]) {
        mb.addCylinderBetween([lx, 28.4, tz], [lx, VROOF - 0.3, tz], 0.05, 0.05, 6, darkSteelCol, matSteel);
        mb.addBoxYSpan(lx, 28.1, 28.4, tz, 2.6, 2.6, [0.90, 0.95, 1.0, 1.0], matVaultLight, 1.0);
      }
    }
    // YELLOW-BANDED structural columns: two side rows + a colonnade at the dock end
    const vaultCols = [];
    for (let cz = VZ0 + 12.0; cz <= VZ1 - 12.0; cz += 26.0) vaultCols.push([VX0 + 3.2, cz], [VX1 - 3.2, cz]);
    for (const cx of [-75, -45, -15, 15, 45, 75]) vaultCols.push([cx, VZ0 + 9.0]);
    for (const [cx3, cz3] of vaultCols) {
      mb.addBoxYSpan(cx3, 0.0, VROOF, cz3, 1.9, 1.9, [0.87, 0.88, 0.90, 1.0], matConcrete, 0.22);
      for (let by = 1.4; by <= VROOF - 2.4; by += 4.0) {
        mb.addBoxYSpan(cx3, by, by + 0.95, cz3, 1.98, 1.98, hazardYellow, matEnamel, 0.5);
      }
      mb.addBoxYSpan(cx3, 4.8, 9.0, cz3 + 0.99, 1.0, 0.07, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
      mb.addBoxYSpan(cx3, 0.0, 0.6, cz3, 2.2, 2.2, [0.20, 0.21, 0.23, 1.0], matSteel, 0.5);
    }
    // Rack field extents (leave a clear entry vestibule and a dispatch bay)
    const rackZ0 = VZ0 + 16.0, rackZ1 = VZ1 - 18.0;
    const rackLen = rackZ1 - rackZ0, rackMidZ = (rackZ0 + rackZ1) * 0.5;
    // FOUR ASRS AISLES running north-south: floor rails, ceiling guide rails, lane lights
    const vaultAisleXs = [-36.0, -20.0, 20.0, 36.0];
    for (const ax of vaultAisleXs) {
      for (const s of [-3.4, 3.4]) {
        mb.addBoxYSpan(ax + s, 0.0, 0.24, rackMidZ, 0.2, rackLen, [0.72, 0.74, 0.78, 1.0], matSteel, 0.6);
      }
      for (const s of [-3.0, 3.0]) {
        mb.addBoxYSpan(ax + s, 22.7, 23.0, rackMidZ, 0.24, rackLen, [0.62, 0.64, 0.68, 1.0], matSteel, 0.6);
      }
      for (const s of [-4.2, 4.2]) {
        mb.addBoxYSpan(ax + s, 0.0, 0.02, rackMidZ, 0.16, rackLen, hazardYellow, matEnamel, 0.7);
      }
      mb.addBoxYSpan(ax, 0.02, 0.05, rackMidZ, 0.11, rackLen, [0.20, 0.72, 1.0, 1.0], matVaultLight, 1.0);
    }
    // EIGHT rack banks (7 tiers) flanking the aisles
    const bankXs = [-60.0, -44.0, -28.0, -12.0, 12.0, 28.0, 44.0, 60.0];
    const tierYs = [0.6, 4.2, 7.8, 11.4, 15.0, 18.6, 22.2];
    for (let b = 0; b < bankXs.length; b++) {
      const bx = bankXs[b];
      for (const s of [-1, 1]) {
        for (let uz = rackZ0; uz <= rackZ1; uz += 8.0) {
          mb.addBoxYSpan(bx + s * 3.0, 0.0, 23.4, uz, 0.38, 0.38, [0.30, 0.33, 0.38, 1.0], matSteel, 0.4);
        }
        mb.addBoxYSpan(bx + s * 3.0, 0.0, 0.18, rackMidZ, 0.15, rackLen, [0.46, 0.48, 0.52, 1.0], matSteel, 0.6);
      }
      for (let t = 0; t < tierYs.length; t++) {
        const ty = tierYs[t];
        for (const s of [-1, 1]) {
          mb.addBoxYSpan(bx + s * 2.85, ty, ty + 0.24, rackMidZ, 0.24, rackLen, [0.52, 0.55, 0.60, 1.0], matSteel, 0.5);
        }
        mb.addBoxYSpan(bx, ty, ty + 0.2, rackMidZ, 5.3, rackLen, [0.34, 0.36, 0.40, 1.0], matSteel, 0.32);
        for (let c = 0; c < 13; c++) {
          const cz = rackZ0 + 3.0 + c * 8.0;
          for (const r of [-1, 1]) {
            if ((c + t + (r > 0 ? 1 : 0) + b) % 5 === 4) continue;
            const crateCol = ((c + t + b) % 2 === 0) ? [0.26, 0.30, 0.35, 1.0] : [0.38, 0.31, 0.20, 1.0];
            mb.addBoxYSpan(bx + r * 1.45, ty + 0.2, ty + 2.5, cz, 2.5, 3.5, crateCol, matSteel, 0.45);
            mb.addBoxYSpan(bx + r * 1.45, ty + 2.35, ty + 2.5, cz, 2.6, 3.6, [0.52, 0.55, 0.60, 1.0], matSteel, 0.5);
            mb.addBox(bx + r * 2.75, ty + 1.45, cz + 1.1, 0.05, 0.24, 1.2, [0.95, 0.72, 0.14, 1.0], matEnamel, 0.9);
          }
        }
      }
    }
    // Central inbound avenue: lane lines, blue guide strip, scanner arches
    for (const s2 of [-4.6, 4.6]) {
      mb.addBoxYSpan(s2, 0.0, 0.02, VCZ, 0.16, VD - 8.0, hazardYellow, matEnamel, 0.7);
    }
    mb.addBoxYSpan(0.0, 0.02, 0.05, VCZ, 0.11, VD - 8.0, [0.20, 0.72, 1.0, 1.0], matVaultLight, 1.0);
    for (const az of [-300.0, -336.0, -372.0]) {
      for (const s2 of [-1, 1]) {
        mb.addBoxYSpan(s2 * 7.9, 0.0, 7.6, az, 1.0, 1.0, [0.26, 0.30, 0.36, 1.0], matSteel);
        mb.addBoxYSpan(s2 * 7.9, 7.6, 8.4, az, 1.4, 1.4, hazardYellow, matEnamel, 0.6);
      }
      mb.addBoxYSpan(0.0, 7.6, 8.6, az, 16.6, 1.2, [0.22, 0.25, 0.30, 1.0], matSteel, 0.5);
      mb.addBoxYSpan(0.0, 7.0, 7.5, az - 0.35, 12.0, 0.5, [0.18, 0.95, 0.55, 1.0], matHangarLamp, 1.0);
      for (const s2 of [-1, 1]) {
        mb.addBoxYSpan(s2 * 3.4, 8.4, 9.2, az, 13.0, 0.5, [0.30, 0.33, 0.38, 1.0], matSteel, 0.5);
      }
    }
    // Entry vestibule: apron, chevrons, two glass control booths
    mb.addBoxYSpan(0.0, 0.0, 0.18, VZ1 - 9.0, 60.0, 18.0, [0.26, 0.28, 0.32, 1.0], matSteel, 0.5);
    for (let i = 0; i < 9; i++) {
      mb.addBoxYSpan(-8.0 + i * 2.0, 0.0, 0.03, VZ1 - 3.2, 0.9, 1.6, i % 2 ? hazardYellow : [0.10, 0.10, 0.11, 1.0], matEnamel, 0.7);
    }
    for (const [bx2, bz2] of [[-26.0, -274.0], [26.0, -274.0]]) {
      mb.addBoxYSpan(bx2, 0.0, 3.0, bz2, 8.0, 6.0, [0.24, 0.27, 0.32, 1.0], matSteel, 0.5);
      glass.addBoxYSpan(bx2, 3.0, 5.4, bz2, 7.4, 5.4, [0.42, 0.62, 0.66, 0.55], matSkylightGlass, 0.18);
      mb.addBoxYSpan(bx2, 5.4, 5.9, bz2, 8.4, 6.4, [0.20, 0.23, 0.28, 1.0], matSteel, 0.5);
      mb.addBox(bx2, 3.9, bz2 - 3.1, 5.0, 0.9, 0.1, [0.35, 0.85, 0.95, 1.0], matHangarLamp, 1.0);
    }
    // Dispatch bay at the far (north) end: loading dock door, staging, rails
    mb.addBoxYSpan(0.0, 0.0, 0.18, VZ0 + 7.0, VW - 14.0, 12.0, [0.26, 0.28, 0.32, 1.0], matSteel, 0.5);
    mb.addBoxYSpan(0.0, 0.0, 9.0, VZ0 + 1.35, 28.0, 0.35, [0.34, 0.36, 0.40, 1.0], matSteel, 0.4);
    for (let i = 0; i < 12; i++) {
      mb.addBoxYSpan(0.0, 0.34 + i * 0.72, 0.34 + i * 0.72 + 0.56, VZ0 + 1.15, 27.4, 0.2, i % 2 ? [0.26, 0.28, 0.32, 1.0] : [0.32, 0.34, 0.38, 1.0], matSteel, 0.5);
    }
    mb.addBoxYSpan(0.0, 9.0, 9.65, VZ0 + 1.3, 28.6, 0.5, hazardYellow, matEnamel, 0.6);
    mb.addSafetyRailSpan(-72.0, VZ0 + 11.5, 72.0, VZ0 + 11.5, 0.0, 1.1, 3.2);
    for (let i = 0; i < 10; i++) {
      mb.addBoxYSpan(-40.0 + i * 8.9, 0.0, 2.6, VZ0 + 4.6, 5.0, 5.0, i % 2 ? [0.30, 0.34, 0.40, 1.0] : [0.42, 0.34, 0.22, 1.0], matSteel, 0.45);
    }

    // ========================================================================
    // D. BAY 003 FINISHED-GOODS MEGA-HANGAR (248m x 182m x 46m)
    //    Dark capital-ship assembly bay: giant reactor cylinders, suspended
    //    engine bells, a two-level catwalk grid, bridge + rotary cranes, six
    //    landing pads, container yards and dense service clutter.
    // ========================================================================
    // ---- D1. SHELL: dark plated walls with vertical stiffener ribs ----
    mb.addBoxYSpan((HX0 + HX1) * 0.5, 0.0, HROOF, HZ1, HX1 - HX0, 3.0, hangarWall, matSteel, 0.1);
    mb.addBoxYSpan(HX0, 0.0, HROOF, (HZ0 + HZ1) * 0.5, 3.0, HZ1 - HZ0, hangarWall, matSteel, 0.1);
    mb.addBoxYSpan(HX1, 0.0, HROOF, (HZ0 + HZ1) * 0.5, 3.0, HZ1 - HZ0, hangarWall, matSteel, 0.1);
    mb.addPortalWallX(HZ0, 2.2, HX0, HX1, 0.0, HROOF, -5.35, 5.35, 6.45, hangarWall, matSteel, 0.1);
    mb.addBoxYSpan(0.0, 6.45, 7.15, HZ0 + 1.1, 11.0, 0.45, [0.82, 0.13, 0.11, 1.0], matEnamel, 0.6);
    for (let rz = HZ0 + 8; rz <= HZ1 - 6; rz += 9.0) {
      mb.addBoxYSpan(HX0 + 1.6, 0.0, HROOF - 1.0, rz, 0.7, 1.6, hangarDeep, matSteel, 0.35);
      mb.addBoxYSpan(HX1 - 1.6, 0.0, HROOF - 1.0, rz, 0.7, 1.6, hangarDeep, matSteel, 0.35);
    }
    for (let rx = HX0 + 9; rx <= HX1 - 6; rx += 9.0) {
      mb.addBoxYSpan(rx, 0.0, HROOF - 1.2, HZ1 - 1.8, 1.6, 0.7, hangarDeep, matSteel, 0.35);
    }
    // Roof deck + deep truss grid + flood-lamp clusters
    mb.addBoxYSpan((HX0 + HX1) * 0.5, HROOF, HROOF + 1.1, (HZ0 + HZ1) * 0.5, HX1 - HX0 + 6.0, HZ1 - HZ0 + 6.0, [0.11, 0.12, 0.15, 1.0], matSteel, 0.07);
    for (let tz = HZ0 + 10; tz <= HZ1 - 8; tz += 14.0) {
      mb.addTrussSpan([HX0 + 2.0, HROOF - 2.0, tz], [HX1 - 2.0, HROOF - 2.0, tz], 2.2, 1.1, trussGreyCol, matTruss, 5.0);
      for (const lx of [-84, -42, 0, 42, 84]) {
        mb.addBoxYSpan(lx, 37.4, 38.4, tz, 5.0, 2.8, [0.16, 0.18, 0.21, 1.0], matSteel, 0.4);
        mb.addBoxYSpan(lx, 36.9, 37.4, tz, 4.5, 2.4, [0.94, 0.97, 1.0, 1.0], matHangarLamp, 1.0);
      }
    }
    // ---- D2. GIANT REACTOR / TANK CYLINDERS with ring platforms (reference image) ----
    const cylZ = [104.0, 140.0, 176.0, 212.0, 244.0];
    for (const s of [-1, 1]) {
      for (const cz of cylZ) {
        const cx = s * 96.0;
        mb.addCylinderBetween([cx, 0.0, cz], [cx, 40.0, cz], 5.6, 5.4, 20, [0.26, 0.28, 0.32, 1.0], matSteel);
        mb.addCylinderBetween([cx, 0.0, cz], [cx, 1.4, cz], 6.2, 6.0, 20, [0.18, 0.19, 0.22, 1.0], matSteel);
        // Vertical ladder strip + service rings
        for (const ry of [12.0, 22.0, 32.0]) {
          mb.addCylinderBetween([cx, ry, cz], [cx, ry + 0.22, cz], 6.5, 6.5, 20, [0.34, 0.36, 0.40, 1.0], matSteel);
          mb.addCylinderBetween([cx, ry + 0.22, cz], [cx, ry + 1.35, cz], 6.42, 6.42, 20, [0.42, 0.62, 0.78, 0.55], { metallic: 0.85, roughness: 0.2, emissive: 0.0, matType: 0.0 });
        }
        mb.addBoxYSpan(cx + s * 6.0, 0.0, 40.0, cz, 0.5, 0.9, [0.62, 0.66, 0.70, 1.0], matSteel, 0.5);
        for (let ly = 2.0; ly < 40.0; ly += 1.1) {
          mb.addBox(cx + s * 6.05, ly, cz, 0.9, 0.09, 0.12, [0.62, 0.66, 0.70, 1.0], matSteel, 0.9);
        }
        // Cap + pipe crown feeding into the roof
        mb.addCylinderBetween([cx, 40.0, cz], [cx, 44.5, cz], 4.6, 3.4, 20, [0.24, 0.26, 0.30, 1.0], matSteel);
        mb.addCylinderBetween([cx, 44.5, cz], [cx, HROOF - 0.6, cz], 1.6, 1.6, 12, [0.34, 0.36, 0.40, 1.0], matSteel);
      }
    }
    // ---- D3. SUSPENDED ENGINE / THRUSTER BELLS hanging over the floor ----
    for (const [ex, ez] of [[-62, 96.0], [62, 96.0], [-62, 246.0], [62, 246.0]]) {
      mb.addBoxYSpan(ex, 33.0, 34.0, ez, 9.0, 9.0, [0.20, 0.22, 0.26, 1.0], matSteel, 0.35);
      mb.addCylinderBetween([ex, 33.0, ez], [ex, 25.0, ez], 2.6, 3.8, 16, [0.30, 0.33, 0.38, 1.0], matSteel);
      mb.addCylinderBetween([ex, 25.0, ez], [ex, 22.4, ez], 3.8, 4.6, 18, [0.24, 0.26, 0.30, 1.0], matSteel);
      for (let a = 0; a < 8; a++) {
        const th = (a / 8) * Math.PI * 2;
        mb.addCylinderBetween([ex, 34.0, ez], [ex + Math.cos(th) * 2.2, 44.6, ez + Math.sin(th) * 2.2], 0.13, 0.13, 6, darkSteelCol, matSteel);
      }
      // Work lights mounted on the bell rim
      for (let a = 0; a < 6; a++) {
        const th = (a / 6) * Math.PI * 2;
        mb.addBox(ex + Math.cos(th) * 4.9, 22.9, ez + Math.sin(th) * 4.9, 0.7, 0.5, 0.7, [1.0, 0.92, 0.76, 1.0], matHangarLamp, 1.0);
      }
    }
    // ---- D4. TWO-LEVEL CATWALK GRID ----
    const catZ = [92.0, 130.0, 168.0, 206.0, 244.0];
    const catX = [-70.0, -24.0, 24.0, 70.0];
    const catY = 12.0, catHalf = 1.35;
    // Support columns grounding the grid
    for (const cx of catX) {
      for (const cz of catZ) {
        const inner = Math.abs(cx) < 40;
        if (inner && (cz === 130.0 || cz === 206.0)) continue;
        mb.addBoxYSpan(cx, 0.0, catY, cz, 1.1, 1.1, [0.26, 0.28, 0.32, 1.0], matSteel);
        mb.addBoxYSpan(cx, 0.0, 0.5, cz, 1.5, 1.5, [0.18, 0.19, 0.22, 1.0], matSteel);
        // Diagonal knee braces up to the deck
        for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          mb.addCylinderBetween([cx + d[0] * 1.6, 6.0, cz + d[1] * 1.6], [cx + d[0] * 0.2, catY - 0.1, cz + d[1] * 0.2], 0.1, 0.1, 6, [0.34, 0.36, 0.40, 1.0], matSteel);
        }
      }
    }
    // Longitudinal decks (split at every transverse line), transverse decks own the junctions
    for (const cx of catX) {
      const breaks = [88.0];
      for (const cz of catZ) { breaks.push(cz - catHalf, cz + catHalf); }
      breaks.push(252.0);
      for (let i = 0; i < breaks.length; i += 2) {
        const a = breaks[i], b = breaks[i + 1];
        if (b - a < 0.2) continue;
        mb.addBoxYSpan(cx, catY - 0.18, catY, (a + b) * 0.5, catHalf * 2, b - a, [0.22, 0.24, 0.28, 1.0], matSteel, 0.4);
        mb.addTrussSpan([cx, catY - 0.75, a], [cx, catY - 0.75, b], 0.55, 2.4, trussGreyCol, matTruss, 4.0);
      }
    }
    for (const cz of catZ) {
      mb.addBoxYSpan(0.0, catY - 0.18, catY, cz, 212.0, catHalf * 2, [0.24, 0.26, 0.30, 1.0], matSteel, 0.4);
      mb.addTrussSpan([-106.0, catY - 0.75, cz], [106.0, catY - 0.75, cz], 0.55, 2.4, trussGreyCol, matTruss, 4.0);
    }
    // Segmented guardrails: open at every junction, end-guarded at the open ends
    const gapX = catX.map(x => [x - catHalf - 0.15, x + catHalf + 0.15]);
    const gapZ = catZ.map(z => [z - catHalf - 0.15, z + catHalf + 0.15]);
    for (const cz of catZ) {
      for (const s of [-1, 1]) {
        mb.addSegmentedRailX(catY, cz + s * (catHalf - 0.09), -106.0, 106.0, gapX, 1.12, 3.4);
      }
    }
    for (const cx of catX) {
      for (const s of [-1, 1]) {
        mb.addSegmentedRailZ(catY, cx + s * (catHalf - 0.09), 88.0, 252.0, gapZ, 1.12, 3.4);
      }
      // Yellow nosing stripes along both edges (split too, so junctions read cleanly)
      const breaks = [88.0];
      for (const cz of catZ) { breaks.push(cz - catHalf, cz + catHalf); }
      breaks.push(252.0);
      for (let i = 0; i < breaks.length; i += 2) {
        const a = breaks[i], b = breaks[i + 1];
        if (b - a < 0.2) continue;
        for (const s of [-1, 1]) {
          mb.addBoxYSpan(cx + s * (catHalf - 0.1), catY, catY + 0.03, (a + b) * 0.5, 0.16, b - a, hazardYellow, matEnamel, 0.7);
        }
      }
    }
    // Upper level walkways (Y = 22) on the two outer lines, reached by a stair flight
    for (const cx of [-70.0, 70.0]) {
      mb.addBoxYSpan(cx, 22.0, 22.18, 176.0, 5.6, 132.0, [0.20, 0.22, 0.26, 1.0], matSteel, 0.4);
      for (const s of [-1, 1]) {
        mb.addSafetyRailSpan(cx + s * 2.7, 112.0, cx + s * 2.7, 240.0, 22.18, 1.15, 3.4);
      }
      for (let hz = 116; hz <= 236; hz += 12.0) {
        mb.addBoxYSpan(cx + 3.0, 22.18, HROOF - 2.2, hz, 0.4, 0.4, darkSteelCol, matSteel, 0.4);
        mb.addBoxYSpan(cx - 3.0, 22.18, HROOF - 2.2, hz, 0.4, 0.4, darkSteelCol, matSteel, 0.4);
      }
    }
    // Stair from the lower grid up to the upper walkway
    {
      const steps = 26, rise = (22.18 - catY) / steps, tread = 0.42;
      for (let i = 0; i < steps; i++) {
        const yTop = catY + rise * (i + 1);
        const zc = 132.0 + tread * i + tread * 0.5;
        mb.addBoxYSpan(-70.0, catY, yTop, zc, 4.6, tread + 0.02, [0.25, 0.28, 0.32, 1.0], matSteel, 0.5);
        mb.addBoxYSpan(-70.0, yTop, yTop + 0.03, zc, 4.44, 0.12, hazardYellow, matEnamel, 0.7);
        if (i % 4 === 0) {
          for (const s of [-1, 1]) {
            mb.addCylinderBetween([-70.0 + s * 2.25, yTop, zc], [-70.0 + s * 2.25, yTop + 1.05, zc], 0.04, 0.04, 6, [0.72, 0.76, 0.80, 1.0], matSteel);
          }
        }
      }
    }
    // ---- D5. CIRCULAR WALL PORTALS (the big round tunnel mouths in the reference) ----
    const roundPortals = [
      [-82.0, 14.0, HZ1 - 1.9, 0], [0.0, 16.0, HZ1 - 1.9, 0], [82.0, 14.0, HZ1 - 1.9, 0],
      [HX0 + 1.9, 13.0, 150.0, 1], [HX1 - 1.9, 13.0, 150.0, 1]
    ];
    for (const [px, py, pz, axis] of roundPortals) {
      const r = 8.4;
      for (let a = 0; a < 24; a++) {
        const th = (a / 24) * Math.PI * 2;
        const ox = Math.cos(th) * r, oy = Math.sin(th) * r;
        if (axis === 0) {
          mb.addBox(px + ox, py + oy, pz + 0.6, 1.5, 1.5, 1.4, [0.30, 0.33, 0.38, 1.0], matSteel, 0.5);
        } else {
          mb.addBox(pz + 0.6, py + oy, px + ox, 1.4, 1.5, 1.5, [0.30, 0.33, 0.38, 1.0], matSteel, 0.5);
        }
      }
      // Recessed dark throat + warm inner glow
      if (axis === 0) {
        mb.addCylinderBetween([px, py, pz + 0.2], [px, py, pz - 3.2], r - 0.6, r - 0.6, 24, [0.05, 0.06, 0.07, 1.0], matSteel);
        mb.addBoxYSpan(px, py - 0.35, py + 0.35, pz - 2.6, 6.0, 0.2, [0.85, 0.72, 0.45, 1.0], matHangarLamp, 1.0);
      } else {
        mb.addCylinderBetween([pz + 0.2, py, px], [pz - 3.2, py, px], r - 0.6, r - 0.6, 24, [0.05, 0.06, 0.07, 1.0], matSteel);
      }
    }
    // ---- D6. SIX ILLUMINATED LANDING PADS + CHEVRON TAXI LANES ----
    const pads = [
      [-58.0, 104.0], [58.0, 104.0], [-58.0, 152.0], [58.0, 152.0], [-58.0, 210.0], [58.0, 210.0]
    ];
    for (const [px, pz] of pads) {
      mb.addCylinderBetween([px, 0.0, pz], [px, 0.12, pz], 10.6, 10.6, 32, [0.20, 0.22, 0.26, 1.0], matSteel);
      mb.addCylinderBetween([px, 0.12, pz], [px, 0.16, pz], 10.0, 10.0, 32, [0.10, 0.11, 0.13, 1.0], matSteel);
      for (let a = 0; a < 18; a++) {
        const th = (a / 18) * Math.PI * 2;
        mb.addBox(px + Math.cos(th) * 10.3, 0.19, pz + Math.sin(th) * 10.3, 0.9, 0.12, 0.9,
          [1.0, 0.78, 0.22, 1.0], { metallic: 0.1, roughness: 0.15, emissive: 4.2, matType: 1.0 }, 1.0);
      }
      for (let a = 0; a < 10; a++) {
        const th = (a / 10) * Math.PI * 2 + 0.31;
        mb.addBoxYSpan(px + Math.cos(th) * 11.3, 0.0, 0.16, pz + Math.sin(th) * 11.3, 1.7, 0.8,
          a % 2 ? hazardYellow : [0.12, 0.12, 0.13, 1.0], matEnamel, 0.7);
      }
      // Pad floodlight masts
      for (const s of [-1, 1]) {
        mb.addCylinderBetween([px + s * 12.6, 0.0, pz], [px + s * 12.6, 11.0, pz], 0.22, 0.18, 8, darkSteelCol, matSteel);
        mb.addBoxYSpan(px + s * 12.6, 11.0, 11.5, pz, 1.4, 1.4, [0.28, 0.30, 0.34, 1.0], matSteel);
        mb.addBoxYSpan(px + s * 12.6, 10.55, 11.0, pz, 1.15, 1.15, [0.96, 0.97, 1.0, 1.0], matHangarLamp, 1.0);
      }
    }
    for (let cz4 = HZ0 + 8; cz4 <= HZ1 - 8; cz4 += 3.6) {
      for (const s of [-1, 1]) {
        mb.addBoxYSpan(s * 2.4, 0.0, 0.03, cz4, 3.9, 0.6, hazardYellow, matEnamel, 0.7);
        mb.addBoxYSpan(s * 1.55, 0.0, 0.03, cz4 + 1.0, 3.9, 0.6, hazardYellow, matEnamel, 0.7);
      }
    }
    for (const zc of [104.0, 152.0, 210.0]) {
      for (let lx = -30; lx <= 30; lx += 4.2) {
        mb.addBoxYSpan(lx, 0.0, 0.03, zc, 2.6, 0.38, [0.92, 0.93, 0.95, 1.0], matEnamel, 0.7);
      }
    }
    for (const lz of [92.0, 244.0]) {
      mb.addBoxYSpan(0.0, 0.0, 0.02, lz, 190.0, 0.14, [0.22, 0.74, 1.0, 1.0], matVaultLight, 1.0);
    }
    for (const lx of [-78.0, 78.0]) {
      mb.addBoxYSpan(lx, 0.0, 0.02, 168.0, 0.14, 152.0, [0.22, 0.74, 1.0, 1.0], matVaultLight, 1.0);
    }

    // ---- D8. ROTARY HUB CRANE CEILING TURNTABLE (crane is scaled 1.7x, 105m boom span) ----
    mb.addCylinderBetween([0, 36.0, 172.0], [0, HROOF - 4.2, 172.0], 6.6, 6.6, 18, [0.22, 0.24, 0.28, 1.0], matSteel);
    mb.addCylinderBetween([0, 35.2, 172.0], [0, 36.4, 172.0], 7.4, 7.4, 18, hazardYellow, matEnamel);
    for (const s of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      mb.addBoxYSpan(s[0] * 5.2, 36.0, HROOF - 1.0, 172.0 + s[1] * 5.2, 1.4, 1.4, trussGreyCol, matTruss, 0.4);
    }

    // ---- D8b. OVERHEAD COOLANT MAINS + HANGING CABLE LOOMS (reference density) ----
    for (const [pz2, col] of [[112.0, [0.72, 0.16, 0.12, 1.0], ], [188.0, [0.18, 0.38, 0.52, 1.0]], [234.0, [0.72, 0.16, 0.12, 1.0]]]) {
      for (const off of [-2.2, 0.0, 2.2]) {
        mb.addCylinderBetween([HX0 + 6.0, 40.0 + off * 0.3, pz2 + off], [HX1 - 6.0, 40.0 + off * 0.3, pz2 + off], 0.42, 0.42, 10, col, matSteel);
      }
      for (let hx3 = HX0 + 12; hx3 <= HX1 - 12; hx3 += 16.0) {
        mb.addBoxYSpan(hx3, 39.4, HROOF - 2.0, pz2, 0.3, 0.3, darkSteelCol, matSteel, 0.5);
        mb.addBoxYSpan(hx3, 38.6, 39.6, pz2, 0.35, 6.6, [0.30, 0.32, 0.36, 1.0], matSteel, 0.5);
      }
    }
    for (let i = 0; i < 22; i++) {
      const lx = -100 + (i * 37) % 200;
      const lz = 90 + (i * 61) % 150;
      mb.addCylinderBetween([lx, 43.6, lz], [lx, 30.0 + (i % 4) * 2.2, lz], 0.12, 0.12, 6, [0.22, 0.24, 0.27, 1.0], matSteel);
      mb.addBoxYSpan(lx, 30.0 + (i % 4) * 2.2, 30.6 + (i % 4) * 2.2, lz, 1.4, 1.0, [0.34, 0.30, 0.18, 1.0], matEnamel, 0.5);
    }
    // Heavy test-stand blocks + scaffold towers between the pads
    for (const [tx, tz] of [[-30.0, 130.0], [30.0, 130.0], [-30.0, 226.0], [30.0, 226.0]]) {
      mb.addBoxYSpan(tx, 0.0, 1.2, tz, 12.0, 9.0, [0.20, 0.22, 0.26, 1.0], matSteel, 0.4);
      for (const s of [-1, 1]) {
        mb.addBoxYSpan(tx + s * 4.6, 1.2, 7.4, tz, 1.4, 8.0, [0.26, 0.28, 0.33, 1.0], matSteel);
      }
      mb.addBoxYSpan(tx, 7.4, 8.2, tz, 11.0, 8.2, [0.24, 0.26, 0.30, 1.0], matSteel, 0.4);
      mb.addBoxYSpan(tx, 8.2, 8.7, tz, 8.4, 6.0, [0.86, 0.42, 0.10, 1.0], matEnamel, 0.5);
      for (const s of [-1, 1]) {
        mb.addBox(tx + s * 5.6, 7.9, tz + 4.1, 0.5, 0.5, 0.12, [1.0, 0.92, 0.76, 1.0], matHangarLamp, 1.0);
      }
    }
    for (const [sx4, sz4] of [[-92.0, 128.0], [92.0, 196.0], [-92.0, 228.0]]) {
      for (const dx of [-3.0, 3.0]) {
        for (const dz of [-3.0, 3.0]) {
          mb.addBoxYSpan(sx4 + dx, 0.0, 13.0, sz4 + dz, 0.24, 0.24, [0.62, 0.55, 0.20, 1.0], matSteel, 0.5);
        }
      }
      for (let ly = 2.0; ly <= 12.0; ly += 2.0) {
        mb.addBoxYSpan(sx4, ly, ly + 0.16, sz4, 6.3, 6.3, [0.58, 0.52, 0.20, 1.0], matSteel, 0.5);
      }
    }

    // ---- D9. CONTAINER YARDS + SERVICE CLUTTER (dense, no empty floor) ----
    const containerCols = [[0.42, 0.22, 0.14, 1.0], [0.20, 0.28, 0.36, 1.0], [0.34, 0.34, 0.30, 1.0], [0.26, 0.30, 0.24, 1.0]];
    for (const s of [-1, 1]) {
      for (let row = 0; row < 3; row++) {
        const bx = s * (112.0 - row * 3.0);
        for (let i = 0; i < 11; i++) {
          const bz = 88.0 + i * 15.0;
          const stack = 1 + ((i + row) % 3);
          for (let k = 0; k < stack; k++) {
            mb.addBoxYSpan(bx, k * 2.7, k * 2.7 + 2.6, bz, 2.5, 12.4, containerCols[(i + row + k) % 4], matSteel, 0.4);
            mb.addBoxYSpan(bx, k * 2.7 + 2.45, k * 2.7 + 2.6, bz, 2.6, 12.6, [0.16, 0.18, 0.21, 1.0], matSteel, 0.5);
          }
        }
      }
    }
    // Spare-parts racks along both side walls
    for (const s of [-1, 1]) {
      const wx = s * (HX1 - 30.0);
      for (let rz = 96.0; rz <= 236.0; rz += 17.0) {
        for (const t of [0, 1, 2]) {
          const ty = 2.0 + t * 3.6;
          mb.addBoxYSpan(wx, ty, ty + 0.26, rz, 8.0, 11.0, [0.44, 0.47, 0.52, 1.0], matSteel, 0.4);
          for (let k = -1; k <= 1; k++) {
            mb.addBoxYSpan(wx, ty + 0.26, ty + 2.6, rz + k * 3.5, 7.0, 2.8,
              (t + k + 1) % 2 ? [0.30, 0.34, 0.40, 1.0] : [0.42, 0.34, 0.22, 1.0], matSteel, 0.45);
          }
        }
        for (const k of [-1, 1]) {
          mb.addBoxYSpan(wx, 0.0, 9.6, rz + k * 5.4, 0.5, 0.5, [0.28, 0.31, 0.36, 1.0], matSteel, 0.4);
        }
        mb.addBoxYSpan(wx, 0.0, 0.4, rz, 8.4, 11.4, [0.18, 0.19, 0.22, 1.0], matSteel, 0.5);
      }
    }
    // Fuel bowser tanks, cable reels, tool cribs, scaffold towers, gantry frames
    for (let i = 0; i < 10; i++) {
      const bx = -104.0 + i * 21.0, bz = 236.0;
      mb.addCylinderBetween([bx, 0.0, bz], [bx, 6.0, bz], 2.2, 2.2, 14, hazardYellow, matEnamel);
      mb.addCylinderBetween([bx, 6.0, bz], [bx, 6.6, bz], 2.3, 2.3, 14, [0.28, 0.30, 0.34, 1.0], matSteel);
      mb.addBoxYSpan(bx, 0.0, 0.9, bz, 5.2, 2.2, [0.24, 0.26, 0.30, 1.0], matSteel, 0.4);
    }
    for (let i = 0; i < 8; i++) {
      const bx = -96.0 + i * 27.0, bz = 84.0;
      mb.addCylinderBetween([bx, 0.9, bz], [bx, 0.9, bz + 0.01], 2.0, 2.0, 16, [0.22, 0.24, 0.28, 1.0], matSteel);
      mb.addCylinderBetween([bx, 0.0, bz], [bx, 0.35, bz], 0.9, 1.2, 12, [0.30, 0.32, 0.36, 1.0], matSteel);
    }
    for (let i = 0; i < 6; i++) {
      const bx = -30.0 + i * 12.0, bz = 252.0;
      mb.addBoxYSpan(bx, 0.0, 3.4, bz, 8.0, 4.0, [0.24, 0.26, 0.30, 1.0], matSteel, 0.4);
      mb.addBoxYSpan(bx, 3.4, 3.9, bz, 8.6, 4.4, [0.32, 0.35, 0.40, 1.0], matSteel, 0.5);
    }
    // Heavy service gantries spanning the floor (dark portal frames, reference look)
    for (const gz of [120.0, 190.0]) {
      for (const s of [-1, 1]) {
        mb.addBoxYSpan(s * 34.0, 0.0, 14.0, gz, 1.6, 1.6, [0.20, 0.22, 0.26, 1.0], matSteel);
        mb.addBoxYSpan(s * 34.0, 0.0, 0.6, gz, 2.4, 2.4, [0.16, 0.18, 0.21, 1.0], matSteel);
      }
      mb.addBoxYSpan(0.0, 14.0, 15.6, gz, 70.0, 1.4, [0.20, 0.22, 0.26, 1.0], matSteel, 0.35);
      for (let lx = -30; lx <= 30; lx += 10.0) {
        mb.addBoxYSpan(lx, 13.4, 14.0, gz, 2.2, 1.0, [0.96, 0.94, 0.86, 1.0], matHangarLamp, 1.0);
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
      testSphere([st.pos[0], 12.0, st.pos[2]], 6.5, 'STACKER', st);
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
      const ai = st.axis === 'x' ? 0 : 2;
      const mid = (st.min + st.max) * 0.5;
      st.callTarget = st.pos[ai] > mid ? st.min + 8.0 : st.max - 8.0;
    }
    return 'STORAGE VAULT: ALL FOUR ASRS STACKERS DISPATCHED TO THE OUTBOUND BAY';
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
      if (st.x > 112.0) st.x = -112.0;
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
      if (b.x > 112.0) b.x = -112.0;
      b.tempGlow = Math.max(0.15, b.tempGlow - simDt * 0.02);
    }

    // 5e. FOUR ASRS STACKER CRANES (travel + carriage lift/deposit inside the storage vault)
    for (const st of this.stackerCranes) {
      const ai = st.axis === 'x' ? 0 : 2;
      const mid = (st.min + st.max) * 0.5;
      if (st.callTarget !== null) {
        const diff = st.callTarget - st.pos[ai];
        if (Math.abs(diff) < 0.4) st.callTarget = null;
        else st.pos[ai] += Math.sign(diff) * 6.0 * clampedDt;
      } else {
        st.pos[ai] = mid + Math.sin(this.time * st.speed + st.phase) * (st.max - st.min) * 0.46;
      }
      st.pos[ai] = clamp(st.pos[ai], st.min, st.max);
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
      const stYaw = st.axis === 'x' ? 0 : Math.PI * 0.5;
      opaqueDraws.push({
        meshKey: 'stackerMast',
        modelMatrix: mat4FromTRS([st.pos[0], 0, st.pos[2]], [0, stYaw, 0], [1, 1, 1]),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.0
      });
      opaqueDraws.push({
        meshKey: 'stackerCarriage',
        modelMatrix: mat4FromTRS([st.pos[0], st.carriageY, st.pos[2]], [0, stYaw, 0], [1, 1, 1]),
        tint: [1, 1, 1, 1],
        extraEmissive: 0.0
      });
    }

    // 7f. BAY 003: rotating yellow twin-boom hub crane + staged finished products + cargo AGVs
    if (this.rotaryCrane) {
      opaqueDraws.push({
        meshKey: 'rotaryCrane',
        modelMatrix: mat4FromTRS(this.rotaryCrane.pos, [0, this.rotaryCrane.yaw, 0], [1.7, 1.7, 1.7]),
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
