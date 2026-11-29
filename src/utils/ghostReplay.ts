/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { GhostFrame, GhostRecording, SimulationMapId, WeatherType } from '../types/jetbot';

export const GHOST_STORAGE_KEY = 'jetbot_5d_ghost_recordings_v1';
export const MAX_GHOST_RECORDINGS = 6;
export const MAX_GHOST_FRAMES = 2800;

export interface SampledGhostPose {
  x: number;
  y: number;
  z: number;
  heading: number;
  pitch: number;
  roll: number;
  speed: number;
  leftWheelAngle: number;
  rightWheelAngle: number;
  progress: number;
  t: number;
}

export interface NeonPathGeometryBuffers {
  positions: Float32Array;
  uvs: Float32Array;
  progressAttr: Float32Array;
  indices: Uint16Array | Uint32Array;
  sparklePositions: Float32Array;
  sparkleProgress: Float32Array;
  sparklePhases: Float32Array;
  sparkleSeeds: Float32Array;
  sparkleCount: number;
}

export function normalizeAngleRad(angle: number): number {
  let a = angle % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngleRad(fromRad: number, toRad: number, alpha: number): number {
  const diff = normalizeAngleRad(toRad - fromRad);
  return fromRad + diff * alpha;
}

/**
 * Decides whether a new GhostFrame should be captured based on spatial displacement,
 * heading change, and temporal cadence while protecting memory bounds.
 */
export function shouldCaptureGhostFrame(
  lastFrame: GhostFrame | null,
  candidate: {
    t: number;
    x: number;
    y: number;
    z: number;
    heading: number;
    speed: number;
  }
): boolean {
  if (!lastFrame) return true;
  const dt = candidate.t - lastFrame.t;
  if (dt < 0.035) return false;

  const dist = Math.hypot(candidate.x - lastFrame.x, candidate.z - lastFrame.z);
  const headingDelta = Math.abs(normalizeAngleRad(candidate.heading - lastFrame.heading));

  if (dist >= 0.14 || headingDelta >= 0.055) return true;
  if (Math.abs(candidate.speed) > 0.05 && dt >= 0.11) return true;
  if (dt >= 0.45) return true;
  return false;
}

/**
 * Downsamples an array of frames evenly if it exceeds maxFrames while preserving
 * the exact start and end frames.
 */
export function trimGhostFrames(frames: GhostFrame[], maxFrames = MAX_GHOST_FRAMES): GhostFrame[] {
  if (frames.length <= maxFrames) return frames.slice();
  const out: GhostFrame[] = [frames[0]];
  const step = (frames.length - 1) / (maxFrames - 1);
  for (let i = 1; i < maxFrames - 1; i++) {
    out.push(frames[Math.round(i * step)]);
  }
  out.push(frames[frames.length - 1]);
  return out;
}

/**
 * Computes summary metrics (duration, arc distance, max speed) from recorded frames.
 */
export function computeRecordingStats(frames: GhostFrame[]): {
  durationSec: number;
  distanceMeters: number;
  maxSpeedMs: number;
} {
  if (frames.length === 0) {
    return { durationSec: 0, distanceMeters: 0, maxSpeedMs: 0 };
  }
  let distanceMeters = 0;
  let maxSpeedMs = Math.abs(frames[0].speed);
  for (let i = 1; i < frames.length; i++) {
    const prev = frames[i - 1];
    const curr = frames[i];
    distanceMeters += Math.hypot(curr.x - prev.x, curr.y - prev.y, curr.z - prev.z);
    const absSpeed = Math.abs(curr.speed);
    if (absSpeed > maxSpeedMs) maxSpeedMs = absSpeed;
  }
  const durationSec = Math.max(0, frames[frames.length - 1].t - frames[0].t);
  return {
    durationSec: parseFloat(durationSec.toFixed(2)),
    distanceMeters: parseFloat(distanceMeters.toFixed(2)),
    maxSpeedMs: parseFloat(maxSpeedMs.toFixed(2)),
  };
}

/**
 * Re-anchors recorded timestamps so the first frame starts at t = 0.
 */
export function normalizeRecordingFrames(frames: GhostFrame[]): GhostFrame[] {
  if (frames.length === 0) return [];
  const t0 = frames[0].t;
  return frames.map((f) => ({
    ...f,
    t: Math.max(0, parseFloat((f.t - t0).toFixed(4))),
  }));
}

/**
 * Binary-search + shortest-angle interpolation for smooth Ghost JetBot replay.
 */
export function sampleGhostPose(frames: GhostFrame[], timeSec: number): SampledGhostPose | null {
  if (frames.length === 0) return null;
  if (frames.length === 1) {
    const f = frames[0];
    return {
      ...f,
      progress: 1,
    };
  }

  const firstT = frames[0].t;
  const lastT = frames[frames.length - 1].t;
  const duration = Math.max(0.0001, lastT - firstT);
  const clampedT = Math.max(firstT, Math.min(lastT, timeSec));

  if (clampedT <= firstT) {
    return { ...frames[0], progress: 0 };
  }
  if (clampedT >= lastT) {
    return { ...frames[frames.length - 1], progress: 1 };
  }

  let lo = 0;
  let hi = frames.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= clampedT) lo = mid;
    else hi = mid;
  }

  const a = frames[lo];
  const b = frames[hi];
  const span = Math.max(0.0001, b.t - a.t);
  const alpha = Math.max(0, Math.min(1, (clampedT - a.t) / span));

  return {
    t: clampedT,
    x: a.x + (b.x - a.x) * alpha,
    y: a.y + (b.y - a.y) * alpha,
    z: a.z + (b.z - a.z) * alpha,
    heading: lerpAngleRad(a.heading, b.heading, alpha),
    pitch: lerpAngleRad(a.pitch, b.pitch, alpha),
    roll: lerpAngleRad(a.roll, b.roll, alpha),
    speed: a.speed + (b.speed - a.speed) * alpha,
    leftWheelAngle: a.leftWheelAngle + (b.leftWheelAngle - a.leftWheelAngle) * alpha,
    rightWheelAngle: a.rightWheelAngle + (b.rightWheelAngle - a.rightWheelAngle) * alpha,
    progress: (clampedT - firstT) / duration,
  };
}

/**
 * Builds GPU-ready triangle-strip neon ribbon buffers + glittering sparkle point attributes
 * directly from GhostFrame waypoints without mutating the input array.
 */
export function buildNeonPathGeometryData(
  frames: GhostFrame[],
  options?: {
    verticalOffset?: number;
    halfWidth?: number;
    sparklesPerSegment?: number;
    maxRibbonPoints?: number;
  }
): NeonPathGeometryBuffers | null {
  if (frames.length < 2) return null;

  const verticalOffset = options?.verticalOffset ?? 0.08;
  const halfWidth = options?.halfWidth ?? 0.23;
  const sparklesPerSegment = options?.sparklesPerSegment ?? 3;
  const maxRibbonPoints = options?.maxRibbonPoints ?? 600;

  // Compact path points when very long to keep ribbon triangle count nimble
  const pts: GhostFrame[] = trimGhostFrames(frames, maxRibbonPoints);
  const n = pts.length;

  const positions = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const progressAttr = new Float32Array(n * 2);
  const indexCount = (n - 1) * 6;
  const indices = n * 2 > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);

  // Compute cumulative arc length for clean UV tiling and energy pulse wave phase
  const arcLengths = new Float32Array(n);
  let totalArc = 0;
  for (let i = 1; i < n; i++) {
    totalArc += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z);
    arcLengths[i] = totalArc;
  }
  const safeTotalArc = Math.max(0.01, totalArc);

  for (let i = 0; i < n; i++) {
    const curr = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];

    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz);
    if (tLen > 1e-4) {
      tx /= tLen;
      tz /= tLen;
    } else {
      tx = Math.sin(curr.heading);
      tz = Math.cos(curr.heading);
    }

    // Perpendicular vector in XZ plane
    const rx = -tz;
    const rz = tx;
    const y = curr.y + verticalOffset;
    const progress = arcLengths[i] / safeTotalArc;
    const uDist = arcLengths[i] * 0.45;

    const vBase = i * 2;
    const pBase = vBase * 3;
    const uvBase = vBase * 2;

    // Left edge vertex
    positions[pBase] = curr.x - rx * halfWidth;
    positions[pBase + 1] = y;
    positions[pBase + 2] = curr.z - rz * halfWidth;
    uvs[uvBase] = uDist;
    uvs[uvBase + 1] = 0;
    progressAttr[vBase] = progress;

    // Right edge vertex
    positions[pBase + 3] = curr.x + rx * halfWidth;
    positions[pBase + 4] = y;
    positions[pBase + 5] = curr.z + rz * halfWidth;
    uvs[uvBase + 2] = uDist;
    uvs[uvBase + 3] = 1;
    progressAttr[vBase + 1] = progress;

    if (i < n - 1) {
      const idxBase = i * 6;
      const a = vBase;
      const b = vBase + 1;
      const c = vBase + 2;
      const d = vBase + 3;
      indices[idxBase] = a;
      indices[idxBase + 1] = c;
      indices[idxBase + 2] = b;
      indices[idxBase + 3] = b;
      indices[idxBase + 4] = c;
      indices[idxBase + 5] = d;
    }
  }

  // Build deterministic sparkling particles distributed along the neon trajectory
  const targetSparkleCount = Math.min(720, Math.max(24, (n - 1) * sparklesPerSegment));
  const sparklePositions = new Float32Array(targetSparkleCount * 3);
  const sparkleProgress = new Float32Array(targetSparkleCount);
  const sparklePhases = new Float32Array(targetSparkleCount);
  const sparkleSeeds = new Float32Array(targetSparkleCount);

  for (let s = 0; s < targetSparkleCount; s++) {
    const ratio = targetSparkleCount === 1 ? 0 : s / (targetSparkleCount - 1);
    const fIdx = ratio * (n - 1);
    const i0 = Math.floor(fIdx);
    const i1 = Math.min(n - 1, i0 + 1);
    const frac = fIdx - i0;

    const p0 = pts[i0];
    const p1 = pts[i1];

    // Deterministic pseudo-random jitter for natural star-dust spread around the neon path
    const h1 = Math.sin(s * 12.9898 + 78.233) * 43758.5453;
    const rand1 = h1 - Math.floor(h1);
    const h2 = Math.sin(s * 93.989 + 67.345) * 24634.6345;
    const rand2 = h2 - Math.floor(h2);
    const h3 = Math.sin(s * 41.231 + 19.871) * 19283.4712;
    const rand3 = h3 - Math.floor(h3);

    const spreadLat = (rand1 - 0.5) * halfWidth * 2.3;
    const spreadY = verticalOffset + 0.05 + rand2 * 0.34;
    const heading = lerpAngleRad(p0.heading, p1.heading, frac);
    const rx = Math.cos(heading);
    const rz = -Math.sin(heading);

    sparklePositions[s * 3] = p0.x + (p1.x - p0.x) * frac + rx * spreadLat;
    sparklePositions[s * 3 + 1] = p0.y + (p1.y - p0.y) * frac + spreadY;
    sparklePositions[s * 3 + 2] = p0.z + (p1.z - p0.z) * frac + rz * spreadLat;

    sparkleProgress[s] = ratio;
    sparklePhases[s] = rand2 * Math.PI * 2;
    sparkleSeeds[s] = rand3;
  }

  return {
    positions,
    uvs,
    progressAttr,
    indices,
    sparklePositions,
    sparkleProgress,
    sparklePhases,
    sparkleSeeds,
    sparkleCount: targetSparkleCount,
  };
}

export function buildRecordingPreviewPoints(
  frames: GhostFrame[],
  maxPoints = 96
): Array<{ x: number; z: number }> {
  if (frames.length === 0) return [];
  const sampled = trimGhostFrames(frames, maxPoints);
  return sampled.map((f) => ({
    x: parseFloat(f.x.toFixed(2)),
    z: parseFloat(f.z.toFixed(2)),
  }));
}

const MAP_SHORT_NAMES_VI: Record<SimulationMapId, string> = {
  original: 'Sân Tập',
  moon: 'Mặt Trăng',
  ocean: 'Đại Dương',
  meadow: 'Thảo Nguyên',
  racetrack: 'Đường Đua GP',
  christmas_forest: 'Rừng Giáng Sinh',
};

export function createGhostRecordingObject(params: {
  rawFrames: GhostFrame[];
  mapId: SimulationMapId;
  weather: WeatherType;
  existingCount: number;
  customName?: string;
  id?: string;
  createdAt?: number;
}): GhostRecording | null {
  if (params.rawFrames.length < 2) return null;
  const normalized = normalizeRecordingFrames(trimGhostFrames(params.rawFrames, MAX_GHOST_FRAMES));
  const stats = computeRecordingStats(normalized);
  const now = params.createdAt ?? Date.now();
  const mapTitle = MAP_SHORT_NAMES_VI[params.mapId] ?? 'JetBot 5D';
  const name =
    params.customName?.trim() || `${mapTitle} #${params.existingCount + 1}`;

  return {
    id: params.id ?? `ghost_${now}_${Math.floor(Math.random() * 10000)}`,
    name,
    mapId: params.mapId,
    weather: params.weather,
    createdAt: now,
    durationSec: stats.durationSec,
    distanceMeters: stats.distanceMeters,
    maxSpeedMs: stats.maxSpeedMs,
    frames: normalized,
  };
}

export function loadGhostRecordings(): GhostRecording[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(GHOST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is GhostRecording =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          Array.isArray(item.frames) &&
          item.frames.length >= 2
      )
      .slice(0, MAX_GHOST_RECORDINGS);
  } catch {
    return [];
  }
}

export function saveGhostRecordings(recordings: GhostRecording[]): GhostRecording[] {
  const capped = recordings.slice(0, MAX_GHOST_RECORDINGS);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(GHOST_STORAGE_KEY, JSON.stringify(capped));
    } catch {
      // Ignore quota exceeded gracefully; return capped in-memory list
    }
  }
  return capped;
}
