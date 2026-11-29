/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA_HALF_SIZE,
  ARENA_SAFE_BOUND,
  SIMULATION_MAPS,
  getTerrainElevationAt,
  computeMapPhysicsModifier,
  compute5DWeatherPhysics,
  computeDifferentialKinematics,
  computeInverseKinematics,
  computeObstacleAvoidanceSteering,
  createInitialAvoidanceMemory,
  computeLineFollowerCommand,
  computePurePursuitLineFollow,
  GROUND_TRACK_LOOPS,
  findNearestGroundTrack,
  getExplodedPosition,
  computeJetBotExplodedOffsets,
  computeHarmonizedDrive,
  ALL_CAMERA_MODES,
  getNextCameraMode,
  getCameraFov,
} from './robotics';

test('computeDifferentialKinematics: forward motion', () => {
  const result = computeDifferentialKinematics(100, 100);
  assert.ok(result.linearVelocity > 0);
  assert.equal(Math.round(result.angularVelocity * 1000), 0);
});

test('computeDifferentialKinematics: pure rotation in place', () => {
  const result = computeDifferentialKinematics(-100, 100);
  assert.equal(Math.round(result.linearVelocity * 1000), 0);
  assert.ok(result.angularVelocity > 0);
});

test('computeInverseKinematics: round-trip consistency', () => {
  const linear = 0.3; // m/s
  const angular = 0.5; // rad/s
  const { leftRpm, rightRpm } = computeInverseKinematics(linear, angular);
  const forwardResult = computeDifferentialKinematics(leftRpm, rightRpm);

  assert.ok(Math.abs(forwardResult.linearVelocity - linear) < 0.01);
  assert.ok(Math.abs(forwardResult.angularVelocity - angular) < 0.01);
});

test('computeObstacleAvoidanceSteering: triggers evasion when obstacle is close', () => {
  const scan = [
    { angleDeg: 0, distance: 0.3 }, // Dangerous obstacle 30cm ahead
    { angleDeg: 60, distance: 1.5 }, // Clear left
    { angleDeg: -60, distance: 0.4 }, // Blocked right
  ];
  const decision = computeObstacleAvoidanceSteering(scan, 50);
  assert.equal(decision.emergencyStop, true);
  assert.equal(decision.steerAngle, 1.0); // should steer left towards 1.5m clearance
  assert.equal(decision.status, 'BACKUP_PIVOT');
});

test('computeObstacleAvoidanceSteering: FTG chooses widest open gap and avoids oscillation', () => {
  // Obstacle directly ahead and blocking right (-45..0 deg), open corridor at +50..+75 deg
  const scan = Array.from({ length: 47 }, (_, i) => {
    const angleDeg = -115 + i * 5;
    let distance = 6.5;
    if (angleDeg >= -50 && angleDeg <= 20) distance = 1.6;
    if (angleDeg >= 40 && angleDeg <= 80) distance = 9.0;
    return { angleDeg, distance };
  });

  const mem0 = createInitialAvoidanceMemory();
  const d1 = computeObstacleAvoidanceSteering(scan, 70, mem0, 0.05);
  assert.equal(d1.status, 'AVOIDING_LEFT');
  assert.ok(d1.steerAngle > 0.3, `Expected left steer > 0.3, got ${d1.steerAngle}`);
  assert.ok(d1.targetGapDeg >= 35, `Expected gap angle >= 35, got ${d1.targetGapDeg}`);

  // Hysteresis: even if left and right become nearly symmetric on next frame, memory preserves left bias
  const symmetricScan = [
    { angleDeg: 0, distance: 0.7 },
    { angleDeg: 65, distance: 1.8 },
    { angleDeg: -65, distance: 1.85 },
  ];
  const d2 = computeObstacleAvoidanceSteering(symmetricScan, 70, d1.nextMemory, 0.05);
  assert.equal(d2.nextMemory.turnBias, 1);
  assert.ok(d2.steerAngle > 0);
});

test('computeLineFollowerCommand: steers towards line center', () => {
  const rightDrift = computeLineFollowerCommand(0.5, 50);
  assert.ok(rightDrift.steerAngle < 0); // steers right to pull line back under robot center

  const leftDrift = computeLineFollowerCommand(-0.5, 50);
  assert.ok(leftDrift.steerAngle > 0); // steers left to pull line back under robot center
});

test('findNearestGroundTrack selects closest zone track automatically', () => {
  assert.equal(findNearestGroundTrack(0, 7.6), 'roundabout');
  assert.equal(findNearestGroundTrack(30, -17.0), 'race_track');
  assert.equal(findNearestGroundTrack(-31.0, 16.0), 'warehouse_agv');
});

test('computePurePursuitLineFollow converges smoothly onto race_track in both CW and CCW directions', () => {
  for (const initialHeading of [Math.PI / 2, -Math.PI / 2]) {
    let x = 30.0;
    let z = -17.9; // start 0.9m off inner race_track center (-17.0)
    let heading = initialHeading;
    let state: { prevLateralError: number; travelDir: -1 | 0 | 1; lastTrackKey?: 'roundabout' | 'race_track' | 'warehouse_agv' } = {
      prevLateralError: 0,
      travelDir: 0,
    };

    const dt = 0.05;
    for (let step = 0; step < 90; step++) {
      const dec = computePurePursuitLineFollow(x, z, heading, 'race_track', 70, [], state, dt);
      state = dec.nextState;
      const linVel = dec.speedMultiplier * 2.2 * 0.7;
      const angVel = dec.steerAngle * 2.5 * 0.9;
      heading += angVel * dt;
      x += Math.sin(heading) * linVel * dt;
      z += Math.cos(heading) * linVel * dt;
    }

    const finalDecision = computePurePursuitLineFollow(x, z, heading, 'race_track', 70, [], state, dt);
    assert.ok(
      finalDecision.distToLine < 0.45,
      `Heading ${initialHeading}: expected convergence < 0.45m, got ${finalDecision.distToLine}`
    );
    assert.equal(finalDecision.status, 'LINE_LOCKED');
    assert.ok(finalDecision.confidence >= 85);
  }
});

test('computePurePursuitLineFollow tracks warehouse_agv loop & respects LiDAR obstacle hold', () => {
  const spawn = GROUND_TRACK_LOOPS.warehouse_agv.spawn;
  // Clear path -> cruises confidently
  const clearDecision = computePurePursuitLineFollow(
    spawn.x,
    spawn.z,
    spawn.heading,
    'warehouse_agv',
    65,
    [{ angleDeg: 0, distance: 5.0 }]
  );
  assert.equal(clearDecision.status, 'LINE_LOCKED');
  assert.ok(clearDecision.speedMultiplier > 0.4);

  // Blocked path directly on line -> engages LINE_OBSTACLE_AVOID & stops
  const blockedDecision = computePurePursuitLineFollow(
    spawn.x,
    spawn.z,
    spawn.heading,
    'warehouse_agv',
    65,
    [
      { angleDeg: 0, distance: 0.85 },
      { angleDeg: 50, distance: 3.5 },
      { angleDeg: -50, distance: 0.9 },
    ]
  );
  assert.equal(blockedDecision.status, 'LINE_OBSTACLE_AVOID');
  assert.equal(blockedDecision.speedMultiplier, 0);
});

test('getExplodedPosition: returns interpolated coords', () => {
  const base = { x: 0, y: 1, z: 0 };
  const offset = { x: 0, y: 2, z: 0 };

  const p0 = getExplodedPosition(base, offset, 0);
  assert.equal(p0.y, 1);

  const p1 = getExplodedPosition(base, offset, 1);
  assert.equal(p1.y, 3);
});

test('computeHarmonizedDrive: forward and turn speeds are properly balanced and compatible', () => {
  // At 60% speed:
  const straight = computeHarmonizedDrive({ forward: true, backward: false, left: false, right: false }, 60);
  const turnInPlace = computeHarmonizedDrive({ forward: false, backward: false, left: true, right: false }, 60);

  assert.ok(straight.linearVelocity > 1.0 && straight.linearVelocity < 2.0);
  assert.equal(straight.angularVelocity, 0);

  // Turn speed should be realistic (around 1.2 to 2.0 rad/s), not wildly 15-20 rad/s
  assert.ok(Math.abs(turnInPlace.angularVelocity) >= 1.2 && Math.abs(turnInPlace.angularVelocity) <= 2.0);
  assert.equal(turnInPlace.linearVelocity, 0);

  // Right turn: left wheel spins faster, heading decreases towards -X
  const turnRight = computeHarmonizedDrive({ forward: false, backward: false, left: false, right: true }, 60);
  assert.ok(turnRight.angularVelocity < 0);
  assert.ok(turnRight.leftRpm > turnRight.rightRpm);

  // Left turn: right wheel spins faster, heading increases towards +X
  assert.ok(turnInPlace.angularVelocity > 0);
  assert.ok(turnInPlace.rightRpm > turnInPlace.leftRpm);
});

test('computeHarmonizedDrive: 80% default and 200% Turbo scale linearly while capping angular turn control', () => {
  const cruise80 = computeHarmonizedDrive({ forward: true, backward: false, left: false, right: false }, 80);
  const turbo200 = computeHarmonizedDrive({ forward: true, backward: false, left: false, right: false }, 200);
  const turboTurn = computeHarmonizedDrive({ forward: false, backward: false, left: true, right: false }, 200);

  assert.ok(cruise80.linearVelocity > 2.4 && cruise80.linearVelocity < 2.8);
  assert.ok(turbo200.linearVelocity >= 6.0 && turbo200.linearVelocity <= 7.0);
  assert.ok(turbo200.linearVelocity > cruise80.linearVelocity * 2.0);
  assert.ok(Math.abs(turboTurn.angularVelocity) <= 4.2);
});

test('camera modes: exactly 7 comprehensive viewpoints defined', () => {
  assert.equal(ALL_CAMERA_MODES.length, 7);
  assert.deepEqual(ALL_CAMERA_MODES, [
    'orbit',
    'chase',
    'fpv',
    'top',
    'wheel',
    'lidar',
    'cinematic',
  ]);
});

test('camera cycling: loops seamlessly through all 7 views', () => {
  let mode: any = 'orbit';
  const visited: string[] = [mode];
  for (let i = 0; i < 7; i++) {
    mode = getNextCameraMode(mode);
    visited.push(mode);
  }
  assert.equal(visited[visited.length - 1], 'orbit'); // looped back to start
  assert.equal(visited[1], 'chase');
  assert.equal(visited[2], 'fpv');
  assert.equal(visited[3], 'top');
  assert.equal(visited[4], 'wheel');
  assert.equal(visited[5], 'lidar');
  assert.equal(visited[6], 'cinematic');
});

test('camera FOVs: tailored optics for each perspective', () => {
  assert.equal(getCameraFov('fpv'), 82); // ultra-wide CSI lens
  assert.equal(getCameraFov('top'), 38); // orthographic-like telephoto
  assert.equal(getCameraFov('wheel'), 68); // dynamic ground view
  assert.equal(getCameraFov('lidar'), 72); // turret panoramic overview
  assert.equal(getCameraFov('cinematic'), 44); // studio showcase
  assert.equal(getCameraFov('chase'), 56); // chase depth
  assert.equal(getCameraFov('orbit'), 48); // standard orbit
});

test('computeJetBotExplodedOffsets: zero offsets when assembled and symmetric multi-axis separation when exploded', () => {
  const zero = computeJetBotExplodedOffsets(0);
  assert.equal(zero.eased, 0);
  assert.equal(zero.leftWheel.x, 0);
  assert.equal(zero.rightWheel.x, 0);
  assert.equal(zero.jetson.y, 0);

  const half = computeJetBotExplodedOffsets(0.5);
  assert.ok(half.leftWheel.x < 0 && half.rightWheel.x > 0);
  assert.equal(half.leftWheel.x, -half.rightWheel.x);

  const full = computeJetBotExplodedOffsets(1.0);
  assert.equal(full.eased, 1);
  // Symmetric bilateral wheel separation along axle
  assert.ok(full.leftWheel.x < -0.4);
  assert.equal(full.leftWheel.x, -full.rightWheel.x);
  // Strictly monotonic vertical layer stack
  assert.ok(
    full.chassis.y < full.motorBoard.y &&
      full.motorBoard.y < full.jetson.y &&
      full.jetson.y < full.topDeck.y &&
      full.topDeck.y < full.lidar.y
  );
  // Camera pulls forward (+Z), antennas pull rearward (-Z)
  assert.ok(full.camera.z > 0.3);
  assert.ok(full.antennas.z < -0.3);
});

test('5D arena & terrain: 200m half-size and continuous ramp/themed relief across all 6 maps', () => {
  assert.equal(ARENA_HALF_SIZE, 100);
  assert.equal(ARENA_SAFE_BOUND, 98.2);

  // Original map: flat at origin, elevated peak at inner and outer ramps
  const originElev = getTerrainElevationAt(0, 0, 0, 'original');
  assert.equal(originElev.y, 0);
  assert.equal(originElev.onRampId, null);

  const rampPeak = getTerrainElevationAt(0, 22.0, 0, 'original');
  assert.ok(rampPeak.y > 0.38, `Expected ramp peak > 0.38, got ${rampPeak.y}`);
  assert.equal(rampPeak.onRampId, 'north_ramp');

  const southBridge = getTerrainElevationAt(0, 62.0, 0, 'original');
  assert.ok(southBridge.y > 0.5, `Expected south_bridge peak > 0.5, got ${southBridge.y}`);
  assert.equal(southBridge.onRampId, 'south_bridge');

  const eastRamp = getTerrainElevationAt(62.0, 0, Math.PI / 2, 'original');
  assert.ok(eastRamp.y > 0.42, `Expected east_boulevard_ramp peak > 0.42, got ${eastRamp.y}`);
  assert.equal(eastRamp.onRampId, 'east_boulevard_ramp');

  // Themed maps: flat spawn at (0,0) and continuous terrain relief across expanded 200m worlds
  for (const mapId of ['moon', 'ocean', 'meadow', 'racetrack', 'christmas_forest'] as const) {
    const spawn = getTerrainElevationAt(0, 0, 0, mapId);
    assert.equal(spawn.y, 0);
    const mid = getTerrainElevationAt(24, 24, 0, mapId);
    assert.ok(mid.y >= 0);
    const outer = getTerrainElevationAt(72, 72, 0, mapId);
    assert.ok(outer.y >= 0);
  }
});

test('SIMULATION_MAPS & computeMapPhysicsModifier cover all 6 maps cleanly', () => {
  assert.deepEqual(
    SIMULATION_MAPS.map((m) => m.id),
    ['original', 'moon', 'ocean', 'meadow', 'racetrack', 'christmas_forest']
  );

  const moon = computeMapPhysicsModifier('moon');
  const ocean = computeMapPhysicsModifier('ocean');
  const meadow = computeMapPhysicsModifier('meadow');
  const racetrack = computeMapPhysicsModifier('racetrack');
  const christmas = computeMapPhysicsModifier('christmas_forest');
  const original = computeMapPhysicsModifier('original');

  assert.equal(moon.gravityLabel, '0.16 G');
  assert.ok(moon.gripFactor < original.gripFactor);
  assert.ok(ocean.speedFactor < original.speedFactor);
  assert.equal(meadow.gravityLabel, '1.00 G');
  assert.ok(racetrack.gripFactor > original.gripFactor);
  assert.ok(racetrack.speedFactor > original.speedFactor);
  assert.ok(christmas.gripFactor < original.gripFactor);
});

test('compute5DWeatherPhysics modifies grip, fog density, traction, and swirling cyclone drift/torque cleanly', () => {
  const clear = compute5DWeatherPhysics('clear');
  const rain = compute5DWeatherPhysics('rain');
  const wind = compute5DWeatherPhysics('wind_dust');
  const fog = compute5DWeatherPhysics('dense_fog');
  const snow = compute5DWeatherPhysics('snow');
  const cyclone = compute5DWeatherPhysics('cyclone', 1.2);

  assert.equal(clear.gripPercent, 99);
  assert.equal(clear.fogDensityMultiplier, 1.0);
  assert.ok(rain.gripPercent < clear.gripPercent);
  assert.ok(rain.tractionMultiplier < 1.0);
  assert.ok(wind.windDriftX > 0);

  assert.equal(fog.gripPercent, 84);
  assert.ok(fog.fogDensityMultiplier >= 3.0);
  assert.ok(fog.tractionMultiplier < 1.0);

  assert.equal(snow.gripPercent, 64);
  assert.ok(snow.tractionMultiplier < rain.tractionMultiplier);
  assert.ok(snow.angularDampingMultiplier > 1.15);

  assert.equal(cyclone.gripPercent, 68);
  assert.ok(Math.abs(cyclone.windDriftX) > 0.1 || Math.abs(cyclone.windDriftZ) > 0.1);
  assert.ok(cyclone.windTorque !== 0);
});

test('getTerrainElevationAt computes lateral rollRad when crossing sloped terrain sideways', () => {
  // Crossing west suspension bridge (axis: 'x', centered at x=-22, z=0) while heading north (0 rad)
  // At x=-24.5 (left of peak -22, rising towards +x), rollRad should tilt around Z axis
  const leftSide = getTerrainElevationAt(-24.5, 0, 0, 'original');
  assert.ok(leftSide.y > 0);
  assert.ok(Math.abs(leftSide.rollRad) > 0.01);
});

test('compute5DDynamicsState computes G-force, tire slip under low grip turns, and world airTempC', async () => {
  const { compute5DDynamicsState } = await import('./robotics');
  const dryIdle = compute5DDynamicsState({
    linearVel: 0,
    angularVel: 0,
    prevLinearVel: 0,
    mapId: 'original',
    weather: 'clear',
    dt: 0.05,
  });
  assert.equal(dryIdle.gForce, 1.0);
  assert.equal(dryIdle.tireSlipPercent, 0);
  assert.equal(dryIdle.airTempC, 26);

  const rainFastTurn = compute5DDynamicsState({
    linearVel: 2.6,
    angularVel: 2.2,
    prevLinearVel: 1.5,
    mapId: 'moon',
    weather: 'rain',
    dt: 0.05,
  });
  assert.ok(rainFastTurn.tireSlipPercent > 18 && rainFastTurn.tireSlipPercent <= 72);
  assert.ok(rainFastTurn.gForce > 0.16 && rainFastTurn.gForce < 1.8);
  assert.equal(rainFastTurn.airTempC, -18);
  assert.ok(rainFastTurn.roughnessAmp > 0);

  const winterIdle = compute5DDynamicsState({
    linearVel: 0,
    angularVel: 0,
    prevLinearVel: 0,
    mapId: 'christmas_forest',
    weather: 'clear',
    dt: 0.05,
  });
  assert.equal(winterIdle.airTempC, -6);

  const raceIdle = compute5DDynamicsState({
    linearVel: 0,
    angularVel: 0,
    prevLinearVel: 0,
    mapId: 'racetrack',
    weather: 'clear',
    dt: 0.05,
  });
  assert.equal(raceIdle.airTempC, 29);
});

test('compute5DGraphicsVisuals computes optical bloom, traction underglow, thermal glow, wet tarmac, and off-state cleanly', async () => {
  const { compute5DGraphicsVisuals } = await import('./robotics');

  const steady = compute5DGraphicsVisuals({
    linearVel: 0.5,
    angularVel: 0,
    gForce: 1.0,
    tireSlipPercent: 4,
    weather: 'clear',
    mapId: 'original',
    cpuTemp: 46,
    graphics5d: true,
  });
  assert.equal(steady.underglowColorHex, 0x10b981);
  assert.ok(steady.headlightBeamOpacity >= 0.04 && steady.headlightBeamOpacity <= 0.12);
  assert.equal(steady.speedVignetteOpacity, 0);
  assert.equal(steady.rainLensOpacity, 0);
  assert.ok(steady.bloomStrength >= 0.10 && steady.bloomStrength <= 0.20);

  const rainDrift = compute5DGraphicsVisuals({
    linearVel: 4.5,
    angularVel: 2.1,
    gForce: 1.52,
    tireSlipPercent: 48,
    weather: 'rain',
    mapId: 'christmas_forest',
    cpuTemp: 62,
    graphics5d: true,
  });
  assert.equal(rainDrift.underglowColorHex, 0xf43f5e);
  assert.equal(rainDrift.floorWetRoughness, 0.15);
  assert.ok(rainDrift.rainLensOpacity > 0.18);
  assert.ok(rainDrift.speedVignetteOpacity > 0.18);
  assert.ok(rainDrift.thermalGlowIntensity > steady.thermalGlowIntensity);
  assert.ok(rainDrift.bloomStrength > steady.bloomStrength && rainDrift.bloomStrength <= 0.22);

  const disabled = compute5DGraphicsVisuals({
    linearVel: 4.5,
    angularVel: 2.1,
    gForce: 1.52,
    tireSlipPercent: 48,
    weather: 'rain',
    mapId: 'racetrack',
    cpuTemp: 62,
    graphics5d: false,
  });
  assert.equal(disabled.headlightBeamOpacity, 0);
  assert.equal(disabled.underglowIntensity, 0);
  assert.equal(disabled.thermalGlowIntensity, 0);
  assert.equal(disabled.speedVignetteOpacity, 0);
  assert.equal(disabled.rainLensOpacity, 0);
  assert.equal(disabled.bloomStrength, 0);
  assert.equal(disabled.floorWetRoughness, 0.22);
});

test('per-map compatible multi-terrain zones produce distinct elevations, slopes, and surface grip physics', () => {
  // Original: speed bumps, off-road gravel test pad, cobblestone plaza
  const speedBump = getTerrainElevationAt(0, 38.0, 0, 'original');
  assert.equal(speedBump.surfaceType, 'speed_bumps');
  assert.ok(speedBump.y > 0.11);

  const offroad = getTerrainElevationAt(20, 20, 0, 'original');
  assert.equal(offroad.surfaceType, 'gravel_offroad');
  assert.ok(offroad.localGripFactor < 0.85);
  assert.ok(offroad.localRoughness > 0.01);

  // Moon: crater rim & bowl at (24, 24)
  const moonCraterCenter = getTerrainElevationAt(24, 24, 0, 'moon');
  const moonCraterRim = getTerrainElevationAt(24 + 4.5, 24, 0, 'moon');
  assert.equal(moonCraterCenter.surfaceType, 'lunar_crater');
  assert.ok(moonCraterRim.y > moonCraterCenter.y);

  // Ocean: abyssal trench vs coral reef plateau
  const trench = getTerrainElevationAt(0, 38, 0, 'ocean');
  const coral = getTerrainElevationAt(42, 20, 0, 'ocean');
  assert.equal(trench.surfaceType, 'abyssal_trench');
  assert.ok(trench.y < -0.2);
  assert.equal(coral.surfaceType, 'coral_plateau');
  assert.ok(coral.y > 0.35);

  // Meadow: arched timber bridge at (0, 52) vs recessed crystal creek ford at (25, 52+sin(1.25)*10)
  const bridge = getTerrainElevationAt(0, 52, 0, 'meadow');
  assert.equal(bridge.surfaceType, 'timber_bridge');
  assert.ok(bridge.y > 0.55);

  const creekZ = 52 + Math.sin(25 * 0.05) * 10;
  const creek = getTerrainElevationAt(25, creekZ, 0, 'meadow');
  assert.equal(creek.surfaceType, 'creek_ford');
  assert.ok(creek.localGripFactor < 0.72);

  // Racetrack: banked F1 oval turn vs outer gravel trap
  const banked = getTerrainElevationAt(77, 0, 0, 'racetrack');
  assert.equal(banked.surfaceType, 'banked_asphalt');
  assert.ok(banked.y > 0.15);
  assert.ok(Math.abs(banked.rollRad) > 0.02);

  const gravelTrap = getTerrainElevationAt(88, 0, 0, 'racetrack');
  assert.equal(gravelTrap.surfaceType, 'gravel_trap');
  assert.ok(gravelTrap.localGripFactor < 0.7);

  // Christmas Forest: frozen ice pond ultra-low grip vs sled slope
  const iceLake = getTerrainElevationAt(-30, -24, 0, 'christmas_forest');
  assert.equal(iceLake.surfaceType, 'frozen_ice');
  assert.ok(iceLake.localGripFactor < 0.5);

  const sledSlope = getTerrainElevationAt(0, -34, 0, 'christmas_forest');
  assert.equal(sledSlope.surfaceType, 'sled_slope');
  assert.ok(sledSlope.y > 0.45);
});

test('computeDriftPhysicsStep simulates high-speed cornering lateral slide on racetrack and locks tightly when disabled', async () => {
  const { computeDriftPhysicsStep, compute5DDynamicsState } = await import('./robotics');

  // 1. Disabled mode keeps zero lateral slip
  const disabled = computeDriftPhysicsStep({
    driftEnabled: false,
    worldVelX: 0,
    worldVelZ: 3.4,
    headingRad: 0.45,
    targetLinearVel: 3.4,
    targetAngularVel: 2.2,
    mapId: 'racetrack',
    surfaceType: 'banked_asphalt',
    effectiveGrip: 1.0,
    dt: 0.05,
  });
  assert.equal(disabled.isDrifting, false);
  assert.equal(disabled.driftSlipAngleDeg, 0);
  assert.equal(disabled.driftSlipPercentBoost, 0);
  assert.equal(disabled.effectiveAngularVel, 2.2);

  // 2. Enabled high-speed cornering on racetrack creates sustained lateral drift + oversteer + slip boost
  let vx = 0;
  let vz = 3.6;
  let heading = 0;
  let lastDrift = disabled;
  for (let i = 0; i < 6; i++) {
    heading += 2.2 * 0.05;
    lastDrift = computeDriftPhysicsStep({
      driftEnabled: true,
      worldVelX: vx,
      worldVelZ: vz,
      headingRad: heading,
      targetLinearVel: 3.6,
      targetAngularVel: 2.2,
      mapId: 'racetrack',
      surfaceType: 'banked_asphalt',
      effectiveGrip: 1.0,
      dt: 0.05,
    });
    vx = lastDrift.nextWorldVelX;
    vz = lastDrift.nextWorldVelZ;
  }

  assert.equal(lastDrift.isDrifting, true);
  assert.ok(Math.abs(lastDrift.lateralSlipSpeed) > 0.4);
  assert.ok(lastDrift.driftSlipAngleDeg >= 10);
  assert.ok(lastDrift.effectiveAngularVel > 2.2);
  assert.ok(lastDrift.driftSlipPercentBoost >= 20);

  const dyn = compute5DDynamicsState({
    linearVel: 3.6,
    angularVel: lastDrift.effectiveAngularVel,
    prevLinearVel: 3.6,
    mapId: 'racetrack',
    weather: 'clear',
    dt: 0.05,
    driftSlipPercentBoost: lastDrift.driftSlipPercentBoost,
    driftLateralSpeed: lastDrift.lateralSlipSpeed,
  });
  assert.ok(dyn.tireSlipPercent >= 45 && dyn.tireSlipPercent <= 96);
  assert.ok(dyn.gForce > 1.02);
});



