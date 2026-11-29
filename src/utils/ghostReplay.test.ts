/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldCaptureGhostFrame,
  sampleGhostPose,
  computeRecordingStats,
  normalizeRecordingFrames,
  buildNeonPathGeometryData,
  createGhostRecordingObject,
  trimGhostFrames,
  lerpAngleRad,
} from './ghostReplay';
import type { GhostFrame } from '../types/jetbot';

function makeFrame(overrides: Partial<GhostFrame>): GhostFrame {
  return {
    t: 0,
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
    pitch: 0,
    roll: 0,
    speed: 1.5,
    leftWheelAngle: 0,
    rightWheelAngle: 0,
    ...overrides,
  };
}

test('shouldCaptureGhostFrame captures initial frame, skips micro-jitter, and records displacement or rotation', () => {
  assert.equal(
    shouldCaptureGhostFrame(null, { t: 0, x: 0, y: 0, z: 0, heading: 0, speed: 0 }),
    true
  );

  const f0 = makeFrame({ t: 0, x: 0, z: 0, heading: 0, speed: 0 });
  // Too early (< 0.035s) -> skip
  assert.equal(
    shouldCaptureGhostFrame(f0, { t: 0.01, x: 0.5, y: 0, z: 0.5, heading: 0.2, speed: 2 }),
    false
  );
  // Idle micro jitter -> skip
  assert.equal(
    shouldCaptureGhostFrame(f0, { t: 0.08, x: 0.01, y: 0, z: 0.01, heading: 0.005, speed: 0 }),
    false
  );
  // Moved >= 0.14m -> capture
  assert.equal(
    shouldCaptureGhostFrame(f0, { t: 0.08, x: 0, y: 0, z: 0.2, heading: 0, speed: 2.5 }),
    true
  );
  // Turned >= 0.055 rad -> capture
  assert.equal(
    shouldCaptureGhostFrame(f0, { t: 0.08, x: 0, y: 0, z: 0, heading: 0.09, speed: 0 }),
    true
  );
});

test('lerpAngleRad interpolates along the shortest arc across +/- PI wrap boundary', () => {
  const from = Math.PI - 0.1;
  const to = -Math.PI + 0.1;
  const mid = lerpAngleRad(from, to, 0.5);
  // Shortest arc goes through PI (or -PI), not 0!
  assert.ok(Math.abs(Math.abs(mid) - Math.PI) < 0.02, `Expected angle near +/-PI, got ${mid}`);
});

test('sampleGhostPose performs binary search and linear/angular interpolation accurately', () => {
  const frames: GhostFrame[] = [
    makeFrame({ t: 0, x: 0, y: 0, z: 0, heading: 0, speed: 1, leftWheelAngle: 0, rightWheelAngle: 0 }),
    makeFrame({ t: 2, x: 4, y: 1, z: 2, heading: 1.0, speed: 3, leftWheelAngle: 8, rightWheelAngle: 10 }),
    makeFrame({ t: 4, x: 4, y: 1, z: 6, heading: 1.0, speed: 2, leftWheelAngle: 16, rightWheelAngle: 18 }),
  ];

  const atStart = sampleGhostPose(frames, -1);
  assert.ok(atStart);
  assert.equal(atStart.x, 0);
  assert.equal(atStart.progress, 0);

  const atMid1 = sampleGhostPose(frames, 1.0);
  assert.ok(atMid1);
  assert.ok(Math.abs(atMid1.x - 2.0) < 1e-6);
  assert.ok(Math.abs(atMid1.y - 0.5) < 1e-6);
  assert.ok(Math.abs(atMid1.z - 1.0) < 1e-6);
  assert.ok(Math.abs(atMid1.heading - 0.5) < 1e-6);
  assert.ok(Math.abs(atMid1.leftWheelAngle - 4.0) < 1e-6);
  assert.ok(Math.abs(atMid1.progress - 0.25) < 1e-6);

  const atEnd = sampleGhostPose(frames, 10);
  assert.ok(atEnd);
  assert.equal(atEnd.z, 6);
  assert.equal(atEnd.progress, 1);
});

test('computeRecordingStats and normalizeRecordingFrames compute distance, duration, and max speed', () => {
  const raw: GhostFrame[] = [
    makeFrame({ t: 10, x: 0, y: 0, z: 0, speed: 1.2 }),
    makeFrame({ t: 11, x: 3, y: 0, z: 0, speed: 3.4 }),
    makeFrame({ t: 12.5, x: 3, y: 0, z: 4, speed: 2.1 }),
  ];
  const norm = normalizeRecordingFrames(raw);
  assert.equal(norm[0].t, 0);
  assert.equal(norm[2].t, 2.5);

  const stats = computeRecordingStats(norm);
  assert.equal(stats.durationSec, 2.5);
  assert.equal(stats.distanceMeters, 7);
  assert.equal(stats.maxSpeedMs, 3.4);
});

test('buildNeonPathGeometryData constructs valid triangle-strip ribbon and sparkle particle buffers', () => {
  const frames: GhostFrame[] = [
    makeFrame({ t: 0, x: 0, y: 0, z: 0, heading: 0 }),
    makeFrame({ t: 1, x: 0, y: 0.2, z: 3, heading: 0 }),
    makeFrame({ t: 2, x: 3, y: 0.4, z: 6, heading: Math.PI / 4 }),
  ];

  const buffers = buildNeonPathGeometryData(frames, {
    verticalOffset: 0.08,
    halfWidth: 0.25,
    sparklesPerSegment: 4,
  });

  assert.ok(buffers);
  // 3 path points => 6 ribbon vertices => 18 position floats, 12 UV floats, 6 progress floats, 12 indices
  assert.equal(buffers.positions.length, 18);
  assert.equal(buffers.uvs.length, 12);
  assert.equal(buffers.progressAttr.length, 6);
  assert.equal(buffers.indices.length, 12);
  assert.equal(buffers.progressAttr[0], 0);
  assert.ok(Math.abs(buffers.progressAttr[5] - 1) < 1e-6);
  // Sparkles: minimum 24 or segments * 4
  assert.ok(buffers.sparkleCount >= 8);
  assert.equal(buffers.sparklePositions.length, buffers.sparkleCount * 3);
  assert.equal(buffers.sparkleProgress.length, buffers.sparkleCount);
  assert.equal(buffers.sparklePhases.length, buffers.sparkleCount);
});

test('trimGhostFrames & createGhostRecordingObject enforce caps and populate metadata cleanly', () => {
  const many = Array.from({ length: 120 }, (_, i) => makeFrame({ t: i * 0.1, x: i * 0.2, z: 0 }));
  const trimmed = trimGhostFrames(many, 40);
  assert.equal(trimmed.length, 40);
  assert.equal(trimmed[0].t, 0);
  assert.equal(trimmed[trimmed.length - 1].t, many[many.length - 1].t);

  const rec = createGhostRecordingObject({
    rawFrames: many.slice(0, 10),
    mapId: 'racetrack',
    weather: 'snow',
    existingCount: 2,
    id: 'test_rec_1',
    createdAt: 1700000000000,
  });
  assert.ok(rec);
  assert.equal(rec.name, 'Đường Đua GP #3');
  assert.equal(rec.mapId, 'racetrack');
  assert.equal(rec.weather, 'snow');
  assert.ok(rec.distanceMeters > 1.5);
});
