/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import {
  DynamicActorRadarBlip,
  EnvironmentTheme,
  SimulationMapId,
} from '../../types/jetbot';
import {
  ARENA_HALF_SIZE,
  GROUND_TRACK_LOOPS,
  MEADOW_BRIDGE_SPEC,
  MOON_CRATER_SPOTS,
  getTerrainElevationAt,
} from '../../utils/robotics';

export interface ObstacleObject {
  mesh: THREE.Object3D;
  type:
    | 'cone'
    | 'box'
    | 'cup'
    | 'wall'
    | 'barrel'
    | 'sign'
    | 'rack'
    | 'building'
    | 'tree'
    | 'container'
    | 'agv'
    | 'rock'
    | 'coral'
    | 'crater';
  label: string;
  radius: number;
  position: THREE.Vector3;
  halfSize?: THREE.Vector3;
  isDynamic?: boolean;
}

export interface DynamicActorInternal {
  id: string;
  label: string;
  color: string;
  group: THREE.Group;
  obstacleRef?: ObstacleObject;
  rotors?: THREE.Mesh[];
  updateMotion: (elapsed: number, dt: number) => void;
}

export interface SkyDomeController {
  mesh: THREE.Mesh;
  setPalette: (topHex: string, midHex: string, horizonHex: string, starOpacity?: number) => void;
}

export interface ThemedMapResult {
  floorMat: THREE.MeshStandardMaterial;
  outerApronMat: THREE.MeshStandardMaterial;
  streetLightList: THREE.Light[];
  skyDome: SkyDomeController;
  updateThemed: (elapsed: number, dt: number) => void;
  applyTheme: (theme: EnvironmentTheme) => void;
  setGraphics5DEnabled?: (enabled: boolean) => void;
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 19.31 + 47.17) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Generates an atmospheric gradient Sky Dome replacing flat solid Three.js backgrounds.
 */
export function createAtmosphericSkyDome(
  topHex: string,
  midHex: string,
  horizonHex: string,
  starOpacity = 0,
  sunGlowColor?: string
): SkyDomeController {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const drawSky = (tHex: string, mHex: string, hHex: string, sOp: number, glowCol?: string) => {
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, tHex);
    grad.addColorStop(0.36, mHex);
    grad.addColorStop(0.52, hHex);
    grad.addColorStop(1.0, hHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    if (glowCol) {
      const sunGrad = ctx.createRadialGradient(340, 215, 6, 340, 215, 130);
      sunGrad.addColorStop(0, glowCol);
      sunGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, 512, 512);
    }

    if (sOp > 0.01) {
      for (let i = 0; i < 240; i++) {
        const sx = seededRand(i * 3.71) * 512;
        const sy = seededRand(i * 7.13) * 235;
        const alpha = (0.35 + seededRand(i * 11.3) * 0.65) * sOp;
        const r = seededRand(i * 5.9) > 0.85 ? 1.5 : 0.9;
        ctx.fillStyle = `rgba(241, 245, 249, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    tex.needsUpdate = true;
  };

  drawSky(topHex, midHex, horizonHex, starOpacity, sunGlowColor);

  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(310, 32, 20),
    new THREE.MeshBasicMaterial({
      map: tex,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })
  );
  mesh.renderOrder = -10;

  return {
    mesh,
    setPalette: (tHex, mHex, hHex, sOp = 0) => {
      drawSky(tHex, mHex, hHex, sOp, sunGlowColor);
    },
  };
}

/**
 * Generates seamless tileable surface micro-relief bump & roughness maps
 * so lunar regolith, seabed ripples, and meadow grass look tactile up close.
 */
export function createMicroReliefMaps(
  style: 'moon' | 'ocean' | 'meadow' | 'racetrack' | 'christmas_forest',
  anisotropy: number
): { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const n1 = seededRand(x * 1.7 + y * 31.3);
      const n2 = seededRand(x * 13.1 + y * 5.9);
      let bVal = 128;
      let rVal = 205;

      if (style === 'ocean') {
        const ripple = Math.sin((x * 0.14 + y * 0.05) + Math.sin(y * 0.08) * 1.4) * 48;
        bVal = Math.max(0, Math.min(255, 128 + ripple + (n1 - 0.5) * 28));
        rVal = Math.max(95, Math.min(245, 175 - ripple * 0.6 + (n2 - 0.5) * 30));
      } else if (style === 'moon') {
        const pock = n1 > 0.94 ? 42 : n1 < 0.07 ? 215 : 124 + (n2 - 0.5) * 58;
        bVal = Math.max(0, Math.min(255, pock));
        rVal = Math.max(185, Math.min(255, 226 + (n2 - 0.5) * 28));
      } else if (style === 'racetrack') {
        // Dense motorsport asphalt aggregate grain
        bVal = Math.max(0, Math.min(255, 128 + (n1 - 0.5) * 90));
        rVal = Math.max(120, Math.min(230, 165 + (n2 - 0.5) * 48));
      } else if (style === 'christmas_forest') {
        // Soft wind-blown snowdrift waves + sparkling frost crystals
        const drift = Math.sin(x * 0.09 + Math.cos(y * 0.06) * 2.1) * 30;
        const sparkle = n1 > 0.965 ? -75 : 0;
        bVal = Math.max(0, Math.min(255, 128 + drift + (n2 - 0.5) * 34));
        rVal = Math.max(80, Math.min(250, 212 + sparkle + (n2 - 0.5) * 24));
      } else {
        const blade = Math.sin(x * 0.45) * 18 + (n1 - 0.5) * 76;
        bVal = Math.max(0, Math.min(255, 128 + blade));
        rVal = Math.max(170, Math.min(255, 218 + (n2 - 0.5) * 35));
      }

      bImg.data[idx] = bVal;
      bImg.data[idx + 1] = bVal;
      bImg.data[idx + 2] = bVal;
      bImg.data[idx + 3] = 255;

      rImg.data[idx] = rVal;
      rImg.data[idx + 1] = rVal;
      rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;
    }
  }

  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(44, 44);
  bumpMap.anisotropy = anisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(44, 44);
  roughnessMap.anisotropy = anisotropy;

  return { bumpMap, roughnessMap };
}

/**
 * Generates distant 360-degree horizon terrain ridges / rock spires so worlds blend seamlessly into the sky.
 */
function buildHorizonRidgeRing(
  colorHex: number,
  radius: number,
  minH: number,
  maxH: number,
  segments = 48
): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(radius, radius + 4, 1, segments, 1, true);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const py = pos.getY(i);
    if (py > 0) {
      const ang = Math.atan2(pos.getZ(i), pos.getX(i));
      const h =
        minH +
        (maxH - minH) *
          (0.5 + 0.35 * Math.sin(ang * 5.0) + 0.15 * Math.cos(ang * 11.0 + 1.2));
      pos.setY(i, h);
    } else {
      pos.setY(i, -1.5);
    }
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.94,
    metalness: 0.04,
    side: THREE.BackSide,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Generates an undulating 200m x 200m ground plane whose vertex Y matches
 * getTerrainElevationAt(x, z, 0, mapId) so JetBot tires sit flush on hills & ripples.
 */
function createDisplacedTerrainGeometry(mapId: SimulationMapId, segments = 112): THREE.PlaneGeometry {
  const size = ARENA_HALF_SIZE * 2;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    const { y } = getTerrainElevationAt(vx, vz, 0, mapId);
    pos.setY(i, y);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Draws the shared 3 optical/visual track loops onto any map's ground CanvasTexture
 * so Pure Pursuit Line Follower tracks crisp guidance lines in every world!
 */
function paintGuidanceLoopsOnCanvas(
  ctx: CanvasRenderingContext2D,
  size: number,
  colorPrimary: string,
  colorAccent: string,
  baseLaneColor: string
) {
  const worldSpan = ARENA_HALF_SIZE * 2;
  const toPx = (m: number) => ((m + ARENA_HALF_SIZE) / worldSpan) * size;
  const toScale = (m: number) => (m / worldSpan) * size;

  const drawWaypointsLoop = (pts: { x: number; z: number }[], color: string, widthMeters: number, dashed = false) => {
    if (pts.length === 0) return;
    ctx.save();
    ctx.strokeStyle = baseLaneColor;
    ctx.lineWidth = toScale(widthMeters + 0.55);
    ctx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(toPx(p.x), toPx(p.z));
      else ctx.lineTo(toPx(p.x), toPx(p.z));
    });
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = toScale(widthMeters);
    if (dashed) ctx.setLineDash([16, 10]);
    ctx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(toPx(p.x), toPx(p.z));
      else ctx.lineTo(toPx(p.x), toPx(p.z));
    });
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  };

  drawWaypointsLoop(GROUND_TRACK_LOOPS.roundabout.waypoints, colorPrimary, 0.36, false);
  drawWaypointsLoop(GROUND_TRACK_LOOPS.race_track.waypoints, colorAccent, 0.38, false);
  drawWaypointsLoop(GROUND_TRACK_LOOPS.warehouse_agv.waypoints, colorPrimary, 0.28, true);
}

/**
 * Builds Map 1 (Moon), Map 2 (Ocean), or Map 3 (Meadow) inside mapGroup.
 */
export function buildThemedMapWorld(
  mapId: Exclude<SimulationMapId, 'original'>,
  scene: THREE.Scene,
  mapGroup: THREE.Group,
  obstacles: ObstacleObject[],
  dynamicActors: DynamicActorInternal[],
  anisotropy: number
): ThemedMapResult {
  const streetLightList: THREE.Light[] = [];
  const fullW = ARENA_HALF_SIZE * 2;

  // =========================================================================
  // MAP 1: MẶT TRĂNG (LUNAR BASE APOLLO 5D)
  // =========================================================================
  if (mapId === 'moon') {
    const texSize = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = texSize;
    canvas.height = texSize;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#5a6069';
    ctx.fillRect(0, 0, texSize, texSize);

    // Lunar crater dust blotches, crater ejecta rays & basalt ridges
    for (let i = 0; i < 650; i++) {
      const cx = seededRand(i * 1.7) * texSize;
      const cy = seededRand(i * 3.1) * texSize;
      const r = 4 + seededRand(i * 5.3) * 32;
      ctx.fillStyle = seededRand(i * 7.9) > 0.5 ? 'rgba(148,163,184,0.16)' : 'rgba(30,41,59,0.22)';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const toPxMoon = (m: number) => ((m + ARENA_HALF_SIZE) / (ARENA_HALF_SIZE * 2)) * texSize;
    const toScaleMoon = (m: number) => (m / (ARENA_HALF_SIZE * 2)) * texSize;
    MOON_CRATER_SPOTS.forEach((c) => {
      const px = toPxMoon(c.x);
      const py = toPxMoon(c.z);
      const pr = toScaleMoon(c.r);
      const grad = ctx.createRadialGradient(px, py, pr * 0.25, px, py, pr * 1.55);
      grad.addColorStop(0, 'rgba(30, 41, 59, 0.52)');
      grad.addColorStop(0.65, 'rgba(203, 213, 225, 0.30)');
      grad.addColorStop(1, 'rgba(90, 96, 105, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, pr * 1.55, 0, Math.PI * 2);
      ctx.fill();
    });

    // Center Lunar Landing Pad target at (0,0)
    const padC = texSize / 2;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(padC, padC, 38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('APOLLO-01', padC, padC - 8);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('LUNAR PAD', padC, padC + 10);

    paintGuidanceLoopsOnCanvas(ctx, texSize, '#38bdf8', '#f59e0b', 'rgba(15,23,42,0.55)');

    const floorTex = new THREE.CanvasTexture(canvas);
    floorTex.colorSpace = THREE.SRGBColorSpace;
    floorTex.anisotropy = anisotropy;

    const moonRelief = createMicroReliefMaps('moon', anisotropy);
    const floorGeo = createDisplacedTerrainGeometry('moon', 112);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      bumpMap: moonRelief.bumpMap,
      bumpScale: 0.045,
      roughnessMap: moonRelief.roughnessMap,
      roughness: 0.92,
      metalness: 0.05,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.receiveShadow = true;
    mapGroup.add(floorMesh);

    const outerApronMat = new THREE.MeshStandardMaterial({
      color: 0x3b4048,
      bumpMap: moonRelief.bumpMap,
      bumpScale: 0.04,
      roughness: 0.96,
      metalness: 0.04,
    });
    const outerApron = new THREE.Mesh(new THREE.PlaneGeometry(540, 540), outerApronMat);
    outerApron.rotation.x = -Math.PI / 2;
    outerApron.position.y = -0.04;
    outerApron.receiveShadow = true;
    mapGroup.add(outerApron);

    // Distant Lunar Crater Mountains Horizon & Atmospheric Star Sky Dome
    const skyDome = createAtmosphericSkyDome('#010308', '#050a18', '#151f33', 0.95);
    mapGroup.add(skyDome.mesh);
    mapGroup.add(buildHorizonRidgeRing(0x475569, 156, 8, 24, 64));

    // Perimeter low lunar titanium barriers
    const rimWallMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72, metalness: 0.35 });
    [
      { w: fullW, d: 0.6, x: 0, z: ARENA_HALF_SIZE },
      { w: fullW, d: 0.6, x: 0, z: -ARENA_HALF_SIZE },
      { w: 0.6, d: fullW, x: ARENA_HALF_SIZE, z: 0 },
      { w: 0.6, d: fullW, x: -ARENA_HALF_SIZE, z: 0 },
    ].forEach((b) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.9, b.d), rimWallMat);
      m.position.set(b.x, 0.45, b.z);
      m.castShadow = true;
      m.receiveShadow = true;
      mapGroup.add(m);
      obstacles.push({
        mesh: m,
        type: 'wall',
        label: 'Hàng Rào An Toàn Căn Cứ Mặt Trăng',
        radius: Math.max(b.w, b.d) / 2,
        position: m.position,
        halfSize: new THREE.Vector3(b.w / 2, 0.45, b.d / 2),
      });
    });

    // Deep Starfield Dome + Crescent Earth Sphere in the sky
    const starPositions = new Float32Array(1200 * 3);
    for (let i = 0; i < 1200; i++) {
      const theta = seededRand(i * 2.13) * Math.PI * 2;
      const phi = seededRand(i * 4.71) * Math.PI * 0.46;
      const rad = 240;
      starPositions[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = Math.max(16, rad * Math.cos(phi));
      starPositions[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xf8fafc, size: 0.8, sizeAttenuation: true })
    );
    mapGroup.add(stars);

    const earthGroup = new THREE.Group();
    const earthCanvas = document.createElement('canvas');
    earthCanvas.width = 256;
    earthCanvas.height = 128;
    const eCtx = earthCanvas.getContext('2d')!;
    eCtx.fillStyle = '#1d4ed8';
    eCtx.fillRect(0, 0, 256, 128);
    eCtx.fillStyle = '#16a34a';
    eCtx.beginPath();
    eCtx.arc(88, 54, 24, 0, Math.PI * 2);
    eCtx.arc(174, 72, 20, 0, Math.PI * 2);
    eCtx.fill();
    eCtx.fillStyle = 'rgba(248, 250, 252, 0.55)';
    for (let c = 0; c < 18; c++) {
      eCtx.beginPath();
      eCtx.ellipse(seededRand(c * 4.2) * 256, seededRand(c * 7.8) * 128, 26, 6, 0.2, 0, Math.PI * 2);
      eCtx.fill();
    }
    const earthTex = new THREE.CanvasTexture(earthCanvas);
    earthTex.colorSpace = THREE.SRGBColorSpace;
    const earthSphere = new THREE.Mesh(
      new THREE.SphereGeometry(10.5, 28, 28),
      new THREE.MeshStandardMaterial({
        map: earthTex,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.25,
        roughness: 0.52,
      })
    );
    earthGroup.add(earthSphere);
    const earthAtmo = new THREE.Mesh(
      new THREE.SphereGeometry(11.1, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.16, side: THREE.BackSide })
    );
    earthGroup.add(earthAtmo);
    earthGroup.position.set(-82, 74, -124);
    mapGroup.add(earthGroup);

    // Crater Rings & Boulders expanded across 200m x 200m (aligned to sculpted crater rims)
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.92, metalness: 0.06 });
    MOON_CRATER_SPOTS.forEach((c, idx) => {
      const rimY = getTerrainElevationAt(c.x + c.r, c.z, 0, 'moon').y;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(c.r, 0.55, 10, 28), rockMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(c.x, Math.max(0.06, rimY - 0.12), c.z);
      ring.receiveShadow = true;
      ring.castShadow = true;
      mapGroup.add(ring);

      const bx = c.x + Math.cos(idx) * (c.r + 1.2);
      const bz = c.z + Math.sin(idx) * (c.r + 1.2);
      const by = getTerrainElevationAt(bx, bz, 0, 'moon').y;
      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), rockMat);
      boulder.scale.set(1.2, 0.85, 1.05);
      boulder.position.set(bx, by + 0.55, bz);
      boulder.castShadow = true;
      mapGroup.add(boulder);
      obstacles.push({
        mesh: boulder,
        type: 'crater',
        label: `Đá Bazan Hố Thiên Thạch #${idx + 1}`,
        radius: 1.05,
        position: new THREE.Vector3(bx, by + 0.5, bz),
      });
    });

    // Scattered Multi-Part Lunar Rock Clusters across 200m regolith
    for (let i = 0; i < 40; i++) {
      const ang = i * 2.39996;
      const dist = 17 + seededRand(i * 9.7) * 69;
      const rx = Math.cos(ang) * dist;
      const rz = Math.sin(ang) * dist;
      if (Math.hypot(rx - 30, rz + 30) < 20) continue;
      if (rx < -14 && rx > -48 && rz > 14 && rz < 40) continue;
      if (Math.hypot(rx + 66, rz - 62) < 12) continue;
      if (Math.hypot(rx - 68, rz + 64) < 12) continue;
      const ry = getTerrainElevationAt(rx, rz, 0, 'moon').y;
      const size = 0.55 + seededRand(i * 4.3) * 0.75;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), rockMat);
      rock.position.set(rx, ry + size * 0.55, rz);
      rock.rotation.set(seededRand(i), seededRand(i * 2), 0);
      rock.castShadow = true;
      mapGroup.add(rock);
      obstacles.push({
        mesh: rock,
        type: 'rock',
        label: `Tảng Đá Mặt Trăng M-${i + 1}`,
        radius: size * 0.95,
        position: new THREE.Vector3(rx, ry + size * 0.5, rz),
      });
    }

    // Apollo Lunar Descent Lander Monument at (-66, 62)
    const landerY = getTerrainElevationAt(-66, 62, 0, 'moon').y;
    const landerGroup = new THREE.Group();
    const goldFoilMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.82, roughness: 0.28 });
    const titanMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.35 });
    const descentStage = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.35, 1.45, 8), goldFoilMat);
    descentStage.position.y = 2.05;
    descentStage.castShadow = true;
    landerGroup.add(descentStage);
    const ascentCabin = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.65, 2.1), titanMat);
    ascentCabin.position.y = 3.55;
    ascentCabin.castShadow = true;
    landerGroup.add(ascentCabin);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.72, 0.85, 14), titanMat);
    nozzle.position.y = 1.05;
    landerGroup.add(nozzle);
    for (let l = 0; l < 4; l++) {
      const la = (l * Math.PI) / 2 + Math.PI / 4;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.7, 8), goldFoilMat);
      leg.position.set(Math.cos(la) * 2.55, 1.1, Math.sin(la) * 2.55);
      leg.rotation.z = Math.cos(la) * 0.42;
      leg.rotation.x = -Math.sin(la) * 0.42;
      landerGroup.add(leg);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.16, 12), titanMat);
      pad.position.set(Math.cos(la) * 3.1, 0.08, Math.sin(la) * 3.1);
      landerGroup.add(pad);
    }
    const landerSpot = new THREE.PointLight(0x38bdf8, 1.5, 22);
    landerSpot.position.set(0, 4.6, 2.6);
    landerGroup.add(landerSpot);
    streetLightList.push(landerSpot);
    landerGroup.position.set(-66, landerY, 62);
    mapGroup.add(landerGroup);
    obstacles.push({
      mesh: landerGroup,
      type: 'building',
      label: 'Tàu Đổ Bộ Apollo Lunar Lander',
      radius: 3.8,
      position: new THREE.Vector3(-66, landerY + 1.5, 62),
    });

    // Deep-Space Radio Telescope Array ((68, -64) & (78, -48))
    const radioDishes: THREE.Group[] = [];
    [
      { x: 68, z: -64 },
      { x: 78, z: -48 },
    ].forEach((rd, idx) => {
      const ry = getTerrainElevationAt(rd.x, rd.z, 0, 'moon').y;
      const dGroup = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.45, 2.6, 12), titanMat);
      base.position.y = 1.3;
      base.castShadow = true;
      dGroup.add(base);
      const dishPivot = new THREE.Group();
      dishPivot.position.y = 2.85;
      const dish = new THREE.Mesh(
        new THREE.ConeGeometry(3.1, 1.25, 24, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, side: THREE.DoubleSide, metalness: 0.65, roughness: 0.3 })
      );
      dish.rotation.x = Math.PI * 0.72;
      dishPivot.add(dish);
      const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 2.1, 8), goldFoilMat);
      feed.position.set(0, 0.9, -1.3);
      feed.rotation.x = -Math.PI * 0.28;
      dishPivot.add(feed);
      dGroup.add(dishPivot);
      radioDishes.push(dishPivot);
      dGroup.position.set(rd.x, ry, rd.z);
      mapGroup.add(dGroup);
      obstacles.push({
        mesh: dGroup,
        type: 'sign',
        label: `Kính Thiên Văn Vô Tuyến Apollo #${idx + 1}`,
        radius: 1.8,
        position: new THREE.Vector3(rd.x, ry + 1.5, rd.z),
      });
    });

    // Lunar Solar Photovoltaic Array Farm at (-64, -66)
    const lunarSolarMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.22,
      metalness: 0.8,
      roughness: 0.22,
    });
    [
      { x: -66, z: -66 },
      { x: -58, z: -66 },
      { x: -66, z: -74 },
      { x: -58, z: -74 },
    ].forEach((sp, idx) => {
      const sy = getTerrainElevationAt(sp.x, sp.z, 0, 'moon').y;
      const pGroup = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.4, 8), titanMat);
      post.position.y = 0.7;
      pGroup.add(post);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 2.6), lunarSolarMat);
      wing.position.y = 1.45;
      wing.rotation.x = 0.42;
      pGroup.add(wing);
      pGroup.position.set(sp.x, sy, sp.z);
      mapGroup.add(pGroup);
      obstacles.push({
        mesh: pGroup,
        type: 'rack',
        label: `Pin Năng Lượng Mặt Trời #${idx + 1}`,
        radius: 1.6,
        position: new THREE.Vector3(sp.x, sy + 0.8, sp.z),
      });
    });

    // Lunar Habitat Dome + Solar Wing + Rotating Comms Dish
    const domeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.15,
    });
    const solarMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.25,
      metalness: 0.8,
      roughness: 0.2,
    });

    const habCoords = [
      { x: 18, z: 36, r: 3.6, label: 'Trạm Nghiên Cứu Lunar Alpha' },
      { x: -38, z: -38, r: 4.2, label: 'Trạm Oxy Sinh Học Apollo' },
    ];
    let commsDishGroup: THREE.Group | null = null;
    habCoords.forEach((hc, idx) => {
      const hy = getTerrainElevationAt(hc.x, hc.z, 0, 'moon').y;
      const hGroup = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(hc.r, hc.r * 1.08, 0.8, 24), domeMat);
      base.position.y = 0.4;
      hGroup.add(base);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(hc.r * 0.92, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
        domeMat
      );
      dome.position.y = 0.75;
      dome.castShadow = true;
      hGroup.add(dome);
      const airlock = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.5, 1.8), glassMat);
      airlock.position.set(0, 0.8, -hc.r * 0.9);
      hGroup.add(airlock);

      // Solar Array Wings beside Habitat
      const panel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.1, 1.8), solarMat);
      panel.position.set(hc.r + 2.6, 1.2, 0);
      panel.rotation.x = 0.45;
      hGroup.add(panel);

      if (idx === 0) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 2.2, 10), domeMat);
        mast.position.set(0, hc.r + 1.2, 0);
        hGroup.add(mast);
        commsDishGroup = new THREE.Group();
        commsDishGroup.position.set(0, hc.r + 2.3, 0);
        const dish = new THREE.Mesh(
          new THREE.ConeGeometry(1.1, 0.55, 18, 1, true),
          new THREE.MeshStandardMaterial({ color: 0xf8fafc, side: THREE.DoubleSide, metalness: 0.6 })
        );
        dish.rotation.x = Math.PI * 0.68;
        commsDishGroup.add(dish);
        hGroup.add(commsDishGroup);
      }

      const domeLight = new THREE.PointLight(0x38bdf8, 1.5, 18);
      domeLight.position.set(0, 2.5, -hc.r - 1);
      hGroup.add(domeLight);
      streetLightList.push(domeLight);

      hGroup.position.set(hc.x, hy, hc.z);
      mapGroup.add(hGroup);
      obstacles.push({
        mesh: hGroup,
        type: 'building',
        label: hc.label,
        radius: hc.r + 0.4,
        position: new THREE.Vector3(hc.x, hy + 1.5, hc.z),
      });
    });

    // Dynamic Lunar Patrol Rover & Recon Drone
    const roverGroup = new THREE.Group();
    const roverBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.5, 1.9),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.55, roughness: 0.3 })
    );
    roverBody.position.y = 0.45;
    roverBody.castShadow = true;
    roverGroup.add(roverBody);
    const goldFoil = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.28, 1.2),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.2 })
    );
    goldFoil.position.y = 0.72;
    roverGroup.add(goldFoil);
    mapGroup.add(roverGroup);
    const roverObs: ObstacleObject = {
      mesh: roverGroup,
      type: 'agv',
      label: 'Xe Tự Hành Thám Hiểm Mặt Trăng (Lunar Rover)',
      radius: 1.05,
      position: new THREE.Vector3(16, 0, -16),
      isDynamic: true,
    };
    obstacles.push(roverObs);
    dynamicActors.push({
      id: 'lunar_rover',
      label: 'Lunar Rover',
      color: '#38bdf8',
      group: roverGroup,
      obstacleRef: roverObs,
      updateMotion: (elapsed) => {
        const rx = 20 + Math.cos(elapsed * 0.28) * 10;
        const rz = 20 + Math.sin(elapsed * 0.28) * 10;
        const ry = getTerrainElevationAt(rx, rz, 0, 'moon').y;
        roverGroup.position.set(rx, ry, rz);
        roverGroup.rotation.y = Math.atan2(-Math.sin(elapsed * 0.28), Math.cos(elapsed * 0.28));
        roverObs.position.set(rx, ry, rz);
      },
    });

    // Floating Satellite Probe Drone
    const probeGroup = new THREE.Group();
    const probeCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.65, 1),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.8, roughness: 0.25 })
    );
    probeGroup.add(probeCore);
    const probeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.06, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    probeRing.rotation.x = Math.PI / 2;
    probeGroup.add(probeRing);
    mapGroup.add(probeGroup);
    dynamicActors.push({
      id: 'lunar_probe',
      label: 'Orbital Probe',
      color: '#f59e0b',
      group: probeGroup,
      updateMotion: (elapsed, dt) => {
        const px = Math.cos(elapsed * 0.35) * 26;
        const pz = Math.sin(elapsed * 0.22) * 26;
        probeGroup.position.set(px, 6.2 + Math.sin(elapsed * 2.0) * 0.45, pz);
        probeGroup.rotation.y += dt * 1.4;
        if (commsDishGroup) commsDishGroup.rotation.y += dt * 0.45;
      },
    });

    // Outer Lunar Cargo Hauler patrolling 200m perimeter
    const cargoGroup = new THREE.Group();
    const cargoHull = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.65, 2.4),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.5, roughness: 0.35 })
    );
    cargoHull.position.y = 0.55;
    cargoGroup.add(cargoHull);
    const cargoPod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 1.4, 10),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25, metalness: 0.6 })
    );
    cargoPod.rotation.x = Math.PI / 2;
    cargoPod.position.set(0, 1.05, -0.2);
    cargoGroup.add(cargoPod);
    mapGroup.add(cargoGroup);
    const cargoObs: ObstacleObject = {
      mesh: cargoGroup,
      type: 'agv',
      label: 'Xe Vận Tải Mặt Trăng Cargo-X',
      radius: 1.25,
      position: new THREE.Vector3(-68, 0, 0),
      isDynamic: true,
    };
    obstacles.push(cargoObs);
    dynamicActors.push({
      id: 'lunar_cargo',
      label: 'Lunar Cargo',
      color: '#eab308',
      group: cargoGroup,
      obstacleRef: cargoObs,
      updateMotion: (elapsed) => {
        const a = elapsed * 0.14;
        const cx = Math.cos(a) * 68;
        const cz = Math.sin(a) * 68;
        const cy = getTerrainElevationAt(cx, cz, 0, 'moon').y;
        cargoGroup.position.set(cx, cy, cz);
        cargoGroup.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a));
        cargoObs.position.set(cx, cy + 0.5, cz);
      },
    });

    const applyTheme = (theme: EnvironmentTheme) => {
      if (theme === 'golden_sunset') {
        skyDome.setPalette('#070512', '#17112b', '#2b1c3d', 0.85);
        scene.background = new THREE.Color(0x0b0a18);
        scene.fog = new THREE.FogExp2(0x161128, 0.0036);
      } else {
        skyDome.setPalette('#010308', '#060c1a', '#141e30', 0.95);
        scene.background = new THREE.Color(0x03050a);
        scene.fog = new THREE.FogExp2(0x080d18, 0.004);
      }
    };
    applyTheme('cyber_lab');

    return {
      floorMat,
      outerApronMat,
      streetLightList,
      skyDome,
      updateThemed: (elapsed, dt) => {
        stars.rotation.y += dt * 0.004;
        earthGroup.rotation.y += dt * 0.02;
        for (let i = 0; i < radioDishes.length; i++) {
          radioDishes[i].rotation.y = Math.sin(elapsed * 0.2 + i) * 0.45;
        }
      },
      applyTheme,
    };
  }

  // =========================================================================
  // MAP 2: ĐÁY BIỂN (ABYSSAL OCEAN FLOOR 5D)
  // =========================================================================
  if (mapId === 'ocean') {
    const texSize = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = texSize;
    canvas.height = texSize;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#0e3a56';
    ctx.fillRect(0, 0, texSize, texSize);

    // Rippled seabed sand waves + caustic light bands
    for (let y = 0; y < texSize; y += 14) {
      ctx.strokeStyle = y % 28 === 0 ? 'rgba(56, 189, 248, 0.12)' : 'rgba(6, 78, 112, 0.28)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let x = 0; x <= texSize; x += 32) {
        const wy = y + Math.sin(x * 0.03 + y * 0.02) * 6;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }

    const toPxOc = (m: number) => ((m + ARENA_HALF_SIZE) / (ARENA_HALF_SIZE * 2)) * texSize;
    const toScaleOc = (m: number) => (m / (ARENA_HALF_SIZE * 2)) * texSize;

    // Coral Reef Plateaus (East-South & West-North)
    [
      { cx: 42, cz: 20, r: 16 },
      { cx: -44, cz: -22, r: 15 },
    ].forEach((rf) => {
      const grad = ctx.createRadialGradient(
        toPxOc(rf.cx),
        toPxOc(rf.cz),
        toScaleOc(2),
        toPxOc(rf.cx),
        toPxOc(rf.cz),
        toScaleOc(rf.r)
      );
      grad.addColorStop(0, 'rgba(45, 212, 191, 0.34)');
      grad.addColorStop(0.7, 'rgba(244, 114, 182, 0.18)');
      grad.addColorStop(1, 'rgba(14, 58, 86, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(toPxOc(rf.cx), toPxOc(rf.cz), toScaleOc(rf.r), 0, Math.PI * 2);
      ctx.fill();
    });

    // Winding Abyssal Deep Trench across Z ~ 38
    ctx.save();
    ctx.strokeStyle = 'rgba(2, 18, 34, 0.85)';
    ctx.lineWidth = toScaleOc(10.5);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let x = -96; x <= 96; x += 6) {
      const tz = 38 + Math.sin(x * 0.045) * 9.0;
      if (x === -96) ctx.moveTo(toPxOc(x), toPxOc(tz));
      else ctx.lineTo(toPxOc(x), toPxOc(tz));
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
    ctx.lineWidth = toScaleOc(1.4);
    ctx.stroke();
    ctx.restore();

    const padC = texSize / 2;
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(padC, padC, 38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#cffafe';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('AQUA-BASE 40M', padC, padC);

    paintGuidanceLoopsOnCanvas(ctx, texSize, '#22d3ee', '#f472b6', 'rgba(8, 47, 73, 0.65)');

    const floorTex = new THREE.CanvasTexture(canvas);
    floorTex.colorSpace = THREE.SRGBColorSpace;
    floorTex.anisotropy = anisotropy;

    const oceanRelief = createMicroReliefMaps('ocean', anisotropy);
    const floorGeo = createDisplacedTerrainGeometry('ocean', 112);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      bumpMap: oceanRelief.bumpMap,
      bumpScale: 0.042,
      roughnessMap: oceanRelief.roughnessMap,
      roughness: 0.72,
      metalness: 0.1,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.receiveShadow = true;
    mapGroup.add(floorMesh);

    const outerApronMat = new THREE.MeshStandardMaterial({
      color: 0x07263b,
      bumpMap: oceanRelief.bumpMap,
      bumpScale: 0.036,
      roughness: 0.88,
      metalness: 0.06,
    });
    const outerApron = new THREE.Mesh(new THREE.PlaneGeometry(540, 540), outerApronMat);
    outerApron.rotation.x = -Math.PI / 2;
    outerApron.position.y = -0.04;
    mapGroup.add(outerApron);

    // Abyssal Underwater Sky Dome, Canyon Silhouette & Volumetric Sun Shafts
    const skyDome = createAtmosphericSkyDome('#0b4f78', '#063252', '#031c30', 0, 'rgba(103, 232, 249, 0.25)');
    mapGroup.add(skyDome.mesh);
    mapGroup.add(buildHorizonRidgeRing(0x092f4a, 148, 9, 28, 56));

    const sunRays: THREE.Mesh[] = [];
    const rayMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.055,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (let r = 0; r < 10; r++) {
      const ang = (r / 10) * Math.PI * 2 + 0.4;
      const dist = r % 2 === 0 ? 24 : 56;
      const ray = new THREE.Mesh(new THREE.ConeGeometry(4.8, 34, 12, 1, true), rayMat);
      ray.position.set(Math.cos(ang) * dist, 15, Math.sin(ang) * dist);
      ray.rotation.z = 0.14;
      mapGroup.add(ray);
      sunRays.push(ray);
    }

    // Abyssal Perimeter Glass/Titanium Trench Wall
    const trenchMat = new THREE.MeshStandardMaterial({ color: 0x0f3b57, roughness: 0.85, metalness: 0.15 });
    [
      { w: fullW, d: 0.6, x: 0, z: ARENA_HALF_SIZE },
      { w: fullW, d: 0.6, x: 0, z: -ARENA_HALF_SIZE },
      { w: 0.6, d: fullW, x: ARENA_HALF_SIZE, z: 0 },
      { w: 0.6, d: fullW, x: -ARENA_HALF_SIZE, z: 0 },
    ].forEach((b) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, 1.1, b.d), trenchMat);
      m.position.set(b.x, 0.55, b.z);
      mapGroup.add(m);
      obstacles.push({
        mesh: m,
        type: 'wall',
        label: 'Vách Đá Hẻm Sâu Đại Dương',
        radius: Math.max(b.w, b.d) / 2,
        position: m.position,
        halfSize: new THREE.Vector3(b.w / 2, 0.55, b.d / 2),
      });
    });

    // Bioluminescent Coral Reefs & Swaying Kelp Forest across 200m seabed
    const coralColors = [0xf43f5e, 0x06b6d4, 0xf59e0b, 0xc084fc, 0x34d399];
    const kelpStalks: { mesh: THREE.Mesh; phase: number }[] = [];

    for (let i = 0; i < 44; i++) {
      const ang = i * 2.39996 + 0.5;
      const dist = 16 + seededRand(i * 6.7) * 70;
      const cx = Math.cos(ang) * dist;
      const cz = Math.sin(ang) * dist;
      if (Math.hypot(cx - 30, cz + 30) < 19.5) continue;
      if (cx < -14 && cx > -48 && cz > 14 && cz < 40) continue;
      if (Math.hypot(cx - 64, cz - 62) < 10) continue;
      if (Math.hypot(cx + 64, cz + 64) < 10) continue;

      const cy = getTerrainElevationAt(cx, cz, 0, 'ocean').y;
      const col = coralColors[i % coralColors.length];
      const coralGroup = new THREE.Group();
      const coralMat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.42,
        roughness: 0.45,
      });

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.45, 1.1, 8), coralMat);
      trunk.position.y = 0.55;
      coralGroup.add(trunk);

      for (let b = 0; b < 3; b++) {
        const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 0.95, 7), coralMat);
        branch.position.set(Math.cos(b * 2.1) * 0.4, 1.05, Math.sin(b * 2.1) * 0.4);
        branch.rotation.z = (b - 1) * 0.45;
        coralGroup.add(branch);
      }

      coralGroup.position.set(cx, cy, cz);
      mapGroup.add(coralGroup);
      obstacles.push({
        mesh: coralGroup,
        type: 'coral',
        label: `Rạn San Hô Phát Quang #${i + 1}`,
        radius: 0.85,
        position: new THREE.Vector3(cx, cy + 0.6, cz),
      });

      const kelpMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.65 });
      const kelp = new THREE.Mesh(new THREE.ConeGeometry(0.18, 4.2 + (i % 3) * 1.1, 6), kelpMat);
      kelp.position.set(cx + 0.9, cy + 2.1, cz - 0.6);
      mapGroup.add(kelp);
      kelpStalks.push({ mesh: kelp, phase: i * 0.9 });
    }

    // Hydrothermal Black-Smoker Vents at (-68, 60) & (66, -66)
    const ventRockMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.92, metalness: 0.12 });
    const ventLavaMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    [
      { x: -68, z: 60 },
      { x: 66, z: -66 },
    ].forEach((vt, idx) => {
      const vy = getTerrainElevationAt(vt.x, vt.z, 0, 'ocean').y;
      const vGroup = new THREE.Group();
      for (let c = 0; c < 3; c++) {
        const ch = 2.8 + c * 1.1;
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.35, ch, 9), ventRockMat);
        cone.position.set((c - 1) * 1.35, ch / 2, (c % 2) * 0.8);
        cone.castShadow = true;
        vGroup.add(cone);
        const ember = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), ventLavaMat);
        ember.position.set((c - 1) * 1.35, ch - 0.1, (c % 2) * 0.8);
        vGroup.add(ember);
      }
      const vLight = new THREE.PointLight(0xf97316, 1.5, 20);
      vLight.position.set(0, 4.2, 0);
      vGroup.add(vLight);
      streetLightList.push(vLight);
      vGroup.position.set(vt.x, vy, vt.z);
      mapGroup.add(vGroup);
      obstacles.push({
        mesh: vGroup,
        type: 'rock',
        label: `Miệng Núi Lửa Thủy Nhiệt #${idx + 1}`,
        radius: 2.8,
        position: new THREE.Vector3(vt.x, vy + 1.5, vt.z),
      });
    });

    // Poseidon Underwater Research Habitat Dome at (64, 62)
    const poseidonY = getTerrainElevationAt(64, 62, 0, 'ocean').y;
    const poseidonGroup = new THREE.Group();
    const pBase = new THREE.Mesh(
      new THREE.CylinderGeometry(5.2, 5.8, 1.2, 24),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 })
    );
    pBase.position.y = 0.6;
    poseidonGroup.add(pBase);
    const pDome = new THREE.Mesh(
      new THREE.SphereGeometry(4.8, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.62,
        roughness: 0.15,
      })
    );
    pDome.position.y = 1.1;
    poseidonGroup.add(pDome);
    const pCore = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.4, 2.2),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.5 })
    );
    pCore.position.y = 1.8;
    poseidonGroup.add(pCore);
    const pLight = new THREE.PointLight(0x22d3ee, 1.65, 24);
    pLight.position.set(0, 4.5, -5.5);
    poseidonGroup.add(pLight);
    streetLightList.push(pLight);
    poseidonGroup.position.set(64, poseidonY, 62);
    mapGroup.add(poseidonGroup);
    obstacles.push({
      mesh: poseidonGroup,
      type: 'building',
      label: 'Trạm Nghiên Cứu Poseidon Đáy Biển',
      radius: 5.8,
      position: new THREE.Vector3(64, poseidonY + 1.8, 62),
    });

    // Sunken Atlantean Stone Pillars & Temple Arch at (-64, -64)
    const ruinY = getTerrainElevationAt(-64, -64, 0, 'ocean').y;
    const ruinGroup = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 });
    [-3.2, 3.2].forEach((px, pIdx) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 5.2, 12), stoneMat);
      col.position.set(px, 2.6, 0);
      col.castShadow = true;
      ruinGroup.add(col);
      obstacles.push({
        mesh: col,
        type: 'rock',
        label: `Cột Đá Cổ Đại Đáy Biển #${pIdx + 1}`,
        radius: 0.9,
        position: new THREE.Vector3(-64 + px, ruinY + 1.5, -64),
      });
    });
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.95, 1.35), stoneMat);
    lintel.position.y = 5.4;
    ruinGroup.add(lintel);
    const pearl = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), new THREE.MeshBasicMaterial({ color: 0x67e8f9 }));
    pearl.position.set(0, 1.6, 0);
    ruinGroup.add(pearl);
    ruinGroup.position.set(-64, ruinY, -64);
    mapGroup.add(ruinGroup);

    // Sunken Research Submarine Capsule
    const subGroup = new THREE.Group();
    const subMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.5, roughness: 0.38 });
    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(1.7, 5.2, 8, 18), subMat);
    hull.rotation.z = Math.PI / 2;
    hull.rotation.y = 0.4;
    hull.position.y = 1.6;
    hull.castShadow = true;
    subGroup.add(hull);
    const viewport = new THREE.Mesh(
      new THREE.SphereGeometry(0.65, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9 })
    );
    viewport.position.set(2.4, 1.8, 0.9);
    subGroup.add(viewport);
    const subLight = new THREE.PointLight(0x22d3ee, 1.75, 22);
    subLight.position.set(2.5, 2.5, 1.5);
    subGroup.add(subLight);
    streetLightList.push(subLight);
    subGroup.position.set(-22, getTerrainElevationAt(-22, -26, 0, 'ocean').y, -26);
    mapGroup.add(subGroup);
    obstacles.push({
      mesh: subGroup,
      type: 'box',
      label: 'Tàu Ngầm Nghiên Cứu Đáy Biển Nautilus',
      radius: 3.4,
      position: new THREE.Vector3(-22, 1.5, -26),
      halfSize: new THREE.Vector3(3.4, 2.0, 2.1),
    });

    // Rising Underwater Air Bubbles Particle System across 200m seabed
    const bubbleCount = 520;
    const bubblePos = new Float32Array(bubbleCount * 3);
    for (let i = 0; i < bubbleCount; i++) {
      bubblePos[i * 3] = (seededRand(i * 1.1) - 0.5) * 165;
      bubblePos[i * 3 + 1] = seededRand(i * 2.2) * 18;
      bubblePos[i * 3 + 2] = (seededRand(i * 3.3) - 0.5) * 165;
    }
    const bubbleGeo = new THREE.BufferGeometry();
    bubbleGeo.setAttribute('position', new THREE.BufferAttribute(bubblePos, 3));
    const bubbles = new THREE.Points(
      bubbleGeo,
      new THREE.PointsMaterial({ color: 0xa5f3fc, size: 0.3, transparent: true, opacity: 0.72 })
    );
    mapGroup.add(bubbles);

    // Dynamic Autonomous Underwater Vehicle (AUV) + Manta Drone
    const auvGroup = new THREE.Group();
    const auvHull = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.42, 1.4, 6, 14),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.4, roughness: 0.3 })
    );
    auvHull.rotation.z = Math.PI / 2;
    auvHull.position.y = 1.05;
    auvGroup.add(auvHull);
    const auvBeam = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9 })
    );
    auvBeam.position.set(0.9, 1.05, 0);
    auvGroup.add(auvBeam);
    mapGroup.add(auvGroup);
    const auvObs: ObstacleObject = {
      mesh: auvGroup,
      type: 'agv',
      label: 'Tàu Lặn Tự Hành AUV Đáy Biển',
      radius: 1.0,
      position: new THREE.Vector3(24, 1.0, 24),
      isDynamic: true,
    };
    obstacles.push(auvObs);
    dynamicActors.push({
      id: 'ocean_auv',
      label: 'Aqua AUV',
      color: '#22d3ee',
      group: auvGroup,
      obstacleRef: auvObs,
      updateMotion: (elapsed) => {
        const ax = 22 + Math.cos(elapsed * 0.32) * 11;
        const az = 22 + Math.sin(elapsed * 0.32) * 11;
        const ay = getTerrainElevationAt(ax, az, 0, 'ocean').y + Math.sin(elapsed * 1.8) * 0.15;
        auvGroup.position.set(ax, ay, az);
        auvGroup.rotation.y = Math.atan2(-Math.sin(elapsed * 0.32), Math.cos(elapsed * 0.32)) - Math.PI / 2;
        auvObs.position.set(ax, ay + 0.8, az);
      },
    });

    const mantaGroup = new THREE.Group();
    const mantaBody = new THREE.Mesh(
      new THREE.ConeGeometry(1.1, 2.2, 4),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.4 })
    );
    mantaBody.rotation.x = Math.PI / 2;
    mantaBody.scale.set(1.8, 0.25, 1.0);
    mantaGroup.add(mantaBody);
    mapGroup.add(mantaGroup);
    dynamicActors.push({
      id: 'manta_drone',
      label: 'Manta Glider',
      color: '#c084fc',
      group: mantaGroup,
      updateMotion: (elapsed) => {
        const mx = Math.cos(elapsed * 0.25) * 28;
        const mz = Math.sin(elapsed * 0.25) * 28;
        mantaGroup.position.set(mx, 6.4 + Math.sin(elapsed * 2.4) * 0.5, mz);
        mantaGroup.rotation.y = Math.atan2(-Math.sin(elapsed * 0.25), Math.cos(elapsed * 0.25));
      },
    });

    // Bioluminescent Jellyfish Drone Actor orbiting Poseidon & Sunken Ruins
    const jellyGroup = new THREE.Group();
    const jBell = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
      new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.78 })
    );
    jellyGroup.add(jBell);
    for (let t = 0; t < 4; t++) {
      const tent = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.02, 1.4, 5),
        new THREE.MeshBasicMaterial({ color: 0x67e8f9 })
      );
      tent.position.set(Math.cos((t * Math.PI) / 2) * 0.3, -0.65, Math.sin((t * Math.PI) / 2) * 0.3);
      jellyGroup.add(tent);
    }
    mapGroup.add(jellyGroup);
    dynamicActors.push({
      id: 'abyssal_jelly',
      label: 'Sứa Phát Quang 4D',
      color: '#f472b6',
      group: jellyGroup,
      updateMotion: (elapsed) => {
        const a = elapsed * 0.19;
        jellyGroup.position.set(Math.cos(a) * 58, 5.2 + Math.sin(elapsed * 2.0) * 0.85, Math.sin(a) * 58);
        jellyGroup.rotation.y += 0.02;
      },
    });

    const applyTheme = (theme: EnvironmentTheme) => {
      if (theme === 'night_drive') {
        skyDome.setPalette('#031b2e', '#021220', '#020b14', 0);
        scene.background = new THREE.Color(0x020f1c);
        scene.fog = new THREE.FogExp2(0x020f1c, 0.0072);
      } else {
        skyDome.setPalette('#0d5982', '#063352', '#041f35', 0);
        scene.background = new THREE.Color(0x04243e);
        scene.fog = new THREE.FogExp2(0x04243e, 0.0056);
      }
    };
    applyTheme('cyber_lab');

    return {
      floorMat,
      outerApronMat,
      streetLightList,
      skyDome,
      updateThemed: (elapsed, dt) => {
        for (const k of kelpStalks) {
          k.mesh.rotation.z = Math.sin(elapsed * 1.4 + k.phase) * 0.14;
          k.mesh.rotation.x = Math.cos(elapsed * 1.1 + k.phase) * 0.08;
        }
        rayMat.opacity = 0.055 + Math.sin(elapsed * 1.2) * 0.018;
        for (let i = 0; i < sunRays.length; i++) {
          sunRays[i].rotation.y += dt * 0.08;
        }
        const pos = bubbleGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < bubbleCount; i++) {
          let y = pos.getY(i) + dt * 2.1;
          if (y > 18) y = 0.2;
          pos.setY(i, y);
        }
        pos.needsUpdate = true;
      },
      applyTheme,
      setGraphics5DEnabled: (enabled) => {
        sunRays.forEach((ray) => {
          ray.visible = enabled;
        });
      },
    };
  }

  // =========================================================================
  // MAP 3: THẢO NGUYÊN (EMERALD MEADOW STEPPE 5D)
  // =========================================================================
  if (mapId === 'meadow') {
    const texSize = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = texSize;
    canvas.height = texSize;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#255a2c';
    ctx.fillRect(0, 0, texSize, texSize);

  // Rich organic meadow variation, clover patches & wildflower speckles
  for (let i = 0; i < 1200; i++) {
    const gx = seededRand(i * 2.1) * texSize;
    const gy = seededRand(i * 4.3) * texSize;
    const r = 3 + seededRand(i * 6.5) * 18;
    const rnd = seededRand(i * 8.1);
    ctx.fillStyle =
      rnd > 0.86
        ? 'rgba(250, 204, 21, 0.14)'
        : rnd > 0.45
        ? 'rgba(54, 138, 66, 0.22)'
        : 'rgba(18, 64, 30, 0.26)';
    ctx.beginPath();
    ctx.arc(gx, gy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const padC = texSize / 2;
  ctx.fillStyle = 'rgba(120, 86, 54, 0.85)';
  ctx.beginPath();
  ctx.arc(padC, padC, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Winding crystal creek stream & pebbled banks across Meadow South sector
  const worldSpanM = ARENA_HALF_SIZE * 2;
  const toPxM = (m: number) => ((m + ARENA_HALF_SIZE) / worldSpanM) * texSize;
  const toScaleM = (m: number) => (m / worldSpanM) * texSize;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#856b49';
  ctx.lineWidth = toScaleM(6.8);
  ctx.beginPath();
  for (let xm = -96; xm <= 96; xm += 8) {
    const zm = 52 + Math.sin(xm * 0.05) * 10;
    if (xm === -96) ctx.moveTo(toPxM(xm), toPxM(zm));
    else ctx.lineTo(toPxM(xm), toPxM(zm));
  }
  ctx.stroke();

  ctx.strokeStyle = '#0ea5e9';
  ctx.lineWidth = toScaleM(4.4);
  ctx.beginPath();
  for (let xm = -96; xm <= 96; xm += 8) {
    const zm = 52 + Math.sin(xm * 0.05) * 10;
    if (xm === -96) ctx.moveTo(toPxM(xm), toPxM(zm));
    else ctx.lineTo(toPxM(xm), toPxM(zm));
  }
  ctx.stroke();

  paintGuidanceLoopsOnCanvas(ctx, texSize, '#fef08a', '#ffffff', '#6d4c32');

  const floorTex = new THREE.CanvasTexture(canvas);
  floorTex.colorSpace = THREE.SRGBColorSpace;
  floorTex.anisotropy = anisotropy;

  const meadowRelief = createMicroReliefMaps('meadow', anisotropy);
  const floorGeo = createDisplacedTerrainGeometry('meadow', 112);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    bumpMap: meadowRelief.bumpMap,
    bumpScale: 0.034,
    roughnessMap: meadowRelief.roughnessMap,
    roughness: 0.88,
    metalness: 0.02,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.receiveShadow = true;
  mapGroup.add(floorMesh);

  const outerApronMat = new THREE.MeshStandardMaterial({
    color: 0x2a5c2f,
    bumpMap: meadowRelief.bumpMap,
    bumpScale: 0.03,
    roughness: 0.94,
    metalness: 0.01,
  });
  const outerApron = new THREE.Mesh(new THREE.PlaneGeometry(540, 540), outerApronMat);
  outerApron.rotation.x = -Math.PI / 2;
  outerApron.position.y = -0.04;
  mapGroup.add(outerApron);

  // Sunlit Atmospheric Sky Dome & Distant Rolling Green Mountain Ridge
  const skyDome = createAtmosphericSkyDome('#1d4ed8', '#60a5fa', '#bae6fd', 0, 'rgba(254, 240, 138, 0.45)');
  mapGroup.add(skyDome.mesh);
  mapGroup.add(buildHorizonRidgeRing(0x1f5c34, 156, 7, 24, 64));

  // Wooden Ranch Fence Perimeter
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x784b2a, roughness: 0.88 });

  // 3D Shimmering Creek Water Surface inside recessed channel + Arched Timber Bridge at (0, 52)
  const creekCurvePts: THREE.Vector3[] = [];
  for (let xm = -94; xm <= 94; xm += 4) {
    const zm = 52 + Math.sin(xm * 0.05) * 10;
    const bedY = getTerrainElevationAt(xm, zm, 0, 'meadow').y;
    creekCurvePts.push(new THREE.Vector3(xm, bedY + 0.34, zm));
  }
  const creekSegs = creekCurvePts.length - 1;
  const waterPos = new Float32Array(creekCurvePts.length * 2 * 3);
  const waterIdx: number[] = [];
  for (let i = 0; i < creekCurvePts.length; i++) {
    const p = creekCurvePts[i];
    const hw = 2.4;
    waterPos[i * 6] = p.x;
    waterPos[i * 6 + 1] = p.y;
    waterPos[i * 6 + 2] = p.z - hw;
    waterPos[i * 6 + 3] = p.x;
    waterPos[i * 6 + 4] = p.y;
    waterPos[i * 6 + 5] = p.z + hw;
    if (i < creekSegs) {
      const a = i * 2;
      waterIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.BufferAttribute(waterPos, 3));
  waterGeo.setIndex(waterIdx);
  waterGeo.computeVertexNormals();
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.12,
    metalness: 0.35,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
  });
  mapGroup.add(new THREE.Mesh(waterGeo, waterMat));

  const bridgeGeo = new THREE.PlaneGeometry(MEADOW_BRIDGE_SPEC.halfWidth * 2, MEADOW_BRIDGE_SPEC.halfLength * 2, 6, 28);
  bridgeGeo.rotateX(-Math.PI / 2);
  const bPos = bridgeGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bPos.count; i++) {
    const lx = bPos.getX(i);
    const lz = bPos.getZ(i);
    const { y } = getTerrainElevationAt(MEADOW_BRIDGE_SPEC.centerX + lx, MEADOW_BRIDGE_SPEC.centerZ + lz, 0, 'meadow');
    bPos.setY(i, y + 0.02);
  }
  bridgeGeo.computeVertexNormals();
  const bridgeMesh = new THREE.Mesh(
    bridgeGeo,
    new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.85, metalness: 0.05 })
  );
  bridgeMesh.position.set(MEADOW_BRIDGE_SPEC.centerX, 0, MEADOW_BRIDGE_SPEC.centerZ);
  bridgeMesh.receiveShadow = true;
  bridgeMesh.castShadow = true;
  mapGroup.add(bridgeMesh);

  [-MEADOW_BRIDGE_SPEC.halfWidth + 0.15, MEADOW_BRIDGE_SPEC.halfWidth - 0.15].forEach((rx) => {
    for (let s = -3; s <= 3; s++) {
      const pz = MEADOW_BRIDGE_SPEC.centerZ + s * 2.2;
      const py = getTerrainElevationAt(rx, pz, 0, 'meadow').y;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.18), woodMat);
      post.position.set(rx, py + 0.36, pz);
      mapGroup.add(post);
    }
  });
  [
    { w: fullW, d: 0.35, x: 0, z: ARENA_HALF_SIZE },
    { w: fullW, d: 0.35, x: 0, z: -ARENA_HALF_SIZE },
    { w: 0.35, d: fullW, x: ARENA_HALF_SIZE, z: 0 },
    { w: 0.35, d: fullW, x: -ARENA_HALF_SIZE, z: 0 },
  ].forEach((b) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.85, b.d), woodMat);
    rail.position.set(b.x, 0.425, b.z);
    mapGroup.add(rail);
    obstacles.push({
      mesh: rail,
      type: 'wall',
      label: 'Hàng Rào Gỗ Thảo Nguyên',
      radius: Math.max(b.w, b.d) / 2,
      position: rail.position,
      halfSize: new THREE.Vector3(b.w / 2, 0.425, b.d / 2),
    });
  });

  // Oak & Pine Trees + Wildflower Patches + Hay Bales across 200m
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
  const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.82 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.8 });
  const hayMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.9 });

  for (let i = 0; i < 48; i++) {
    const ang = i * 2.39996 + 0.2;
    const dist = 16 + seededRand(i * 5.9) * 70;
    const tx = Math.cos(ang) * dist;
    const tz = Math.sin(ang) * dist;
    if (Math.hypot(tx - 30, tz + 30) < 20) continue;
    if (tx < -14 && tx > -48 && tz > 14 && tz < 40) continue;
    if (Math.hypot(tx + 66, tz + 64) < 11) continue;
    if (Math.hypot(tx + 68, tz - 62) < 12) continue;
    if (Math.abs(tz - (52 + Math.sin(tx * 0.05) * 10)) < 4.2) continue;
    if (Math.abs(tx) < 4.5 && Math.abs(tz - 52) < 9.5) continue;

    const ty = getTerrainElevationAt(tx, tz, 0, 'meadow').y;
    if (i % 3 === 0) {
      const hay = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.15, 16), hayMat);
      hay.rotation.z = Math.PI / 2;
      hay.position.set(tx, ty + 0.72, tz);
      hay.castShadow = true;
      mapGroup.add(hay);
      obstacles.push({
        mesh: hay,
        type: 'box',
        label: `Cuộn Rơm Thảo Nguyên #${i + 1}`,
        radius: 0.9,
        position: new THREE.Vector3(tx, ty + 0.7, tz),
      });
    } else {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.2, 8), trunkMat);
      trunk.position.y = 1.1;
      trunk.castShadow = true;
      tree.add(trunk);
      if (i % 2 === 0) {
        [
          { x: 0, y: 3.0, z: 0, r: 1.35 },
          { x: 0.72, y: 2.65, z: 0.35, r: 0.95 },
          { x: -0.68, y: 2.7, z: -0.35, r: 1.0 },
        ].forEach((c) => {
          const lobe = new THREE.Mesh(new THREE.DodecahedronGeometry(c.r, 1), leafMat1);
          lobe.position.set(c.x, c.y, c.z);
          lobe.castShadow = true;
          tree.add(lobe);
        });
      } else {
        [
          { y: 2.3, r: 1.55, h: 1.9 },
          { y: 3.3, r: 1.2, h: 1.75 },
          { y: 4.2, r: 0.8, h: 1.45 },
        ].forEach((tier) => {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 9), leafMat2);
          cone.position.y = tier.y;
          cone.castShadow = true;
          tree.add(cone);
        });
      }
      tree.position.set(tx, ty, tz);
      mapGroup.add(tree);
      obstacles.push({
        mesh: tree,
        type: 'tree',
        label: `Cây Xanh Thảo Nguyên #${i + 1}`,
        radius: 0.65,
        position: new THREE.Vector3(tx, ty + 1.0, tz),
      });
    }
  }

  // Instanced Wildflower Blooms dotting the 200m Meadow
  const flowerCount = 180;
  const flowerGeo = new THREE.DodecahedronGeometry(0.16, 0);
  const flowerMat = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  const flowerMesh = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  const fMat4 = new THREE.Matrix4();
  const fCol = new THREE.Color();
  const fPalette = [0xfef08a, 0xf472b6, 0xc084fc, 0xfb923c];
  for (let i = 0; i < flowerCount; i++) {
    let fx = (seededRand(i * 3.9 + 1) - 0.5) * 165;
    let fz = (seededRand(i * 7.1 + 2) - 0.5) * 165;
    const creekCenter = 52 + Math.sin(fx * 0.05) * 10;
    if (
      Math.hypot(fx, fz) < 9.0 ||
      Math.abs(fz - creekCenter) < 3.6 ||
      (Math.abs(fx) < 3.8 && Math.abs(fz - 52) < 9.2)
    ) {
      fx = (seededRand(i * 11.3 + 5) - 0.5) * 140;
      fz = -15 - seededRand(i * 5.7 + 3) * 65;
    }
    const fy = getTerrainElevationAt(fx, fz, 0, 'meadow').y;
    const sc = 0.85 + seededRand(i * 2.3) * 0.65;
    fMat4.makeScale(sc, 0.7, sc);
    fMat4.setPosition(fx, fy + 0.12, fz);
    flowerMesh.setMatrixAt(i, fMat4);
    fCol.setHex(fPalette[i % fPalette.length]);
    flowerMesh.setColorAt(i, fCol);
  }
  flowerMesh.instanceMatrix.needsUpdate = true;
  if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true;
  flowerMesh.computeBoundingSphere();
  mapGroup.add(flowerMesh);

  // Traditional Dutch Stone & Timber Windmill at (-66, -64)
  const wmY = getTerrainElevationAt(-66, -64, 0, 'meadow').y;
  const windmillGroup = new THREE.Group();
  const wmBody = new THREE.Mesh(
    new THREE.CylinderGeometry(1.75, 2.55, 7.2, 12),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 })
  );
  wmBody.position.y = 3.6;
  wmBody.castShadow = true;
  windmillGroup.add(wmBody);
  const wmRoof = new THREE.Mesh(
    new THREE.ConeGeometry(2.15, 2.2, 12),
    new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.75 })
  );
  wmRoof.position.y = 8.1;
  windmillGroup.add(wmRoof);
  const wmSailHub = new THREE.Group();
  wmSailHub.position.set(0, 6.8, 2.05);
  for (let s = 0; s < 4; s++) {
    const sArm = new THREE.Group();
    sArm.rotation.z = (s * Math.PI) / 2;
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.4, 0.14), woodMat);
    spar.position.y = 2.2;
    sArm.add(spar);
    const canvasPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 3.4, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.9 })
    );
    canvasPanel.position.set(0.45, 2.4, 0.05);
    sArm.add(canvasPanel);
    wmSailHub.add(sArm);
  }
  windmillGroup.add(wmSailHub);
  windmillGroup.position.set(-66, wmY, -64);
  windmillGroup.rotation.y = 0.65;
  mapGroup.add(windmillGroup);
  obstacles.push({
    mesh: windmillGroup,
    type: 'building',
    label: 'Cối Xay Gió Cổ Điển Thảo Nguyên',
    radius: 3.1,
    position: new THREE.Vector3(-66, wmY + 2.0, -64),
  });

  // Countryside Farmhouse & Silo Barn at (-68, 62)
  const farmY = getTerrainElevationAt(-68, 62, 0, 'meadow').y;
  const farmGroup = new THREE.Group();
  const barnWalls = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 3.6, 5.4),
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.8 })
  );
  barnWalls.position.y = 1.8;
  barnWalls.castShadow = true;
  farmGroup.add(barnWalls);
  const barnRoof = new THREE.Mesh(
    new THREE.ConeGeometry(5.6, 2.6, 4),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 })
  );
  barnRoof.position.y = 4.9;
  barnRoof.rotation.y = Math.PI / 4;
  farmGroup.add(barnRoof);
  const siloBody = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.4, 6.2, 16),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.45, roughness: 0.35 })
  );
  siloBody.position.set(5.2, 3.1, 0);
  farmGroup.add(siloBody);
  const siloCap = new THREE.Mesh(
    new THREE.SphereGeometry(1.4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.5 })
  );
  siloCap.position.set(5.2, 6.2, 0);
  farmGroup.add(siloCap);
  farmGroup.position.set(-68, farmY, 62);
  mapGroup.add(farmGroup);
  obstacles.push({
    mesh: farmGroup,
    type: 'building',
    label: 'Trang Trại & Kho Ngũ Cốc Thảo Nguyên',
    radius: 5.8,
    position: new THREE.Vector3(-68, farmY + 1.8, 62),
  });

  // Wooden Creek Footbridge at (26, 61)
  const brY = getTerrainElevationAt(26, 61, 0, 'meadow').y;
  const bridgeGroup = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.28, 7.2), woodMat);
  deck.position.y = 0.32;
  bridgeGroup.add(deck);
  [-1.7, 1.7].forEach((bx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 7.2), woodMat);
    rail.position.set(bx, 0.76, 0);
    bridgeGroup.add(rail);
  });
  bridgeGroup.position.set(26, brY, 61);
  mapGroup.add(bridgeGroup);

  // Spinning Wind Turbines on the 200m Steppe Horizon
  const turbineRotors: THREE.Group[] = [];
  const towerMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.3 });
  [
    { x: -34, z: -34 },
    { x: 38, z: 36 },
    { x: 74, z: -64 },
    { x: -76, z: 18 },
  ].forEach((wt, idx) => {
    const wy = getTerrainElevationAt(wt.x, wt.z, 0, 'meadow').y;
    const tGroup = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 9.5, 14), towerMat);
    pole.position.y = 4.75;
    pole.castShadow = true;
    tGroup.add(pole);

    const hub = new THREE.Group();
    hub.position.set(0, 9.4, 0.45);
    for (let b = 0; b < 3; b++) {
      const bladePivot = new THREE.Group();
      bladePivot.rotation.z = (b * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.8, 0.08), towerMat);
      blade.position.y = 1.9;
      bladePivot.add(blade);
      hub.add(bladePivot);
    }
    tGroup.add(hub);
    turbineRotors.push(hub);

    tGroup.position.set(wt.x, wy, wt.z);
    tGroup.rotation.y = idx * 0.7;
    mapGroup.add(tGroup);
    obstacles.push({
      mesh: tGroup,
      type: 'sign',
      label: `Tuabin Gió Thảo Nguyên #${idx + 1}`,
      radius: 0.75,
      position: new THREE.Vector3(wt.x, wy + 1.5, wt.z),
    });
  });

  // Fluffy Drifting Clouds Overhead across 200m
  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  for (let i = 0; i < 14; i++) {
    const c = new THREE.Group();
    for (let p = 0; p < 3; p++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(2.9 + (p % 2) * 0.9, 10, 10), cloudMat);
      puff.position.set((p - 1) * 2.4, (p % 2) * 0.6, 0);
      puff.scale.set(1.4, 0.75, 1.0);
      c.add(puff);
    }
    c.position.set((seededRand(i * 3.1) - 0.5) * 220, 30 + (i % 3) * 5, (seededRand(i * 7.3) - 0.5) * 220);
    cloudGroup.add(c);
  }
  mapGroup.add(cloudGroup);

  // Dynamic Agri-Rover & Survey Hawk Drone
  const agriGroup = new THREE.Group();
  const agriHull = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.55, 1.8),
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.45 })
  );
  agriHull.position.y = 0.48;
  agriHull.castShadow = true;
  agriGroup.add(agriHull);
  mapGroup.add(agriGroup);
  const agriObs: ObstacleObject = {
    mesh: agriGroup,
    type: 'agv',
    label: 'Robot Nông Nghiệp Thảo Nguyên (Agri-Rover)',
    radius: 1.0,
    position: new THREE.Vector3(-25, 0, 24),
    isDynamic: true,
  };
  obstacles.push(agriObs);
  dynamicActors.push({
    id: 'meadow_rover',
    label: 'Agri Rover',
    color: '#84cc16',
    group: agriGroup,
    obstacleRef: agriObs,
    updateMotion: (elapsed) => {
      const ax = -26 + Math.cos(elapsed * 0.3) * 10;
      const az = 26 + Math.sin(elapsed * 0.3) * 10;
      const ay = getTerrainElevationAt(ax, az, 0, 'meadow').y;
      agriGroup.position.set(ax, ay, az);
      agriGroup.rotation.y = Math.atan2(-Math.sin(elapsed * 0.3), Math.cos(elapsed * 0.3));
      agriObs.position.set(ax, ay + 0.5, az);
    },
  });

  const surveyDrone = new THREE.Group();
  const sdCore = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.25, 0.85),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.4 })
  );
  surveyDrone.add(sdCore);
  mapGroup.add(surveyDrone);
  dynamicActors.push({
    id: 'meadow_drone',
    label: 'Survey Drone',
    color: '#facc15',
    group: surveyDrone,
    updateMotion: (elapsed) => {
      const dx = Math.cos(elapsed * 0.36) * 28;
      const dz = Math.sin(elapsed * 0.36) * 28;
      surveyDrone.position.set(dx, 7.0 + Math.sin(elapsed * 2.2) * 0.4, dz);
      surveyDrone.rotation.y += 0.04;
    },
  });

  // Gliding Scenic Hot Air Balloon in Meadow Sky
  const balloonGroup = new THREE.Group();
  const envelope = new THREE.Mesh(
    new THREE.SphereGeometry(2.4, 16, 14),
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.6 })
  );
  envelope.scale.set(1, 1.25, 1);
  envelope.position.y = 3.2;
  balloonGroup.add(envelope);
  const stripeBand = new THREE.Mesh(
    new THREE.CylinderGeometry(2.38, 2.2, 0.85, 16),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 })
  );
  stripeBand.position.y = 3.2;
  balloonGroup.add(stripeBand);
  const basket = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.75, 0.95),
    woodMat
  );
  basket.position.y = 0.2;
  balloonGroup.add(basket);
  mapGroup.add(balloonGroup);
  dynamicActors.push({
    id: 'meadow_balloon',
    label: 'Khinh Khí Cầu',
    color: '#f43f5e',
    group: balloonGroup,
    updateMotion: (elapsed) => {
      const a = elapsed * 0.14;
      balloonGroup.position.set(Math.cos(a) * 54, 16.5 + Math.sin(elapsed * 1.1) * 1.1, Math.sin(a) * 54);
      balloonGroup.rotation.y += 0.008;
    },
  });

  const applyTheme = (theme: EnvironmentTheme) => {
    if (theme === 'golden_sunset') {
      skyDome.setPalette('#311847', '#9d4347', '#f59e0b', 0.25);
      scene.background = new THREE.Color(0xd97742);
      scene.fog = new THREE.FogExp2(0xd97742, 0.0046);
    } else if (theme === 'night_drive') {
      skyDome.setPalette('#020617', '#0f172a', '#1e293b', 0.9);
      scene.background = new THREE.Color(0x0b1628);
      scene.fog = new THREE.FogExp2(0x0b1628, 0.0068);
    } else {
      skyDome.setPalette('#1d4ed8', '#60a5fa', '#bae6fd', 0);
      scene.background = new THREE.Color(0x7dd3fc);
      scene.fog = new THREE.FogExp2(0x9bd6f8, 0.0022);
    }
  };
  applyTheme('daylight_city');

  return {
    floorMat,
    outerApronMat,
    streetLightList,
    skyDome,
    updateThemed: (_elapsed, dt) => {
      for (const hub of turbineRotors) {
        hub.rotation.z += dt * 1.45;
      }
      wmSailHub.rotation.z -= dt * 0.65;
      cloudGroup.position.x = ((cloudGroup.position.x + dt * 0.65 + 110) % 220) - 110;
    },
    applyTheme,
  };
  }

  // =========================================================================
  // MAP 4: ĐƯỜNG ĐUA GRAND PRIX 5D (F1 CIRCUIT ARENA)
  // =========================================================================
  if (mapId === 'racetrack') {
    const texSize = 2048;
    const canvas = document.createElement('canvas');
    canvas.width = texSize;
    canvas.height = texSize;
    const ctx = canvas.getContext('2d')!;
    const worldSpan = ARENA_HALF_SIZE * 2;
    const toPx = (m: number) => ((m + ARENA_HALF_SIZE) / worldSpan) * texSize;
    const toScale = (m: number) => (m / worldSpan) * texSize;

    // Turf infield base
    ctx.fillStyle = '#1d4d2f';
    ctx.fillRect(0, 0, texSize, texSize);
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = seededRand(i * 4.7) > 0.5 ? 'rgba(34,197,94,0.09)' : 'rgba(15,45,25,0.14)';
      ctx.beginPath();
      ctx.arc(seededRand(i * 2.3) * texSize, seededRand(i * 5.1) * texSize, 8 + seededRand(i * 7.3) * 32, 0, Math.PI * 2);
      ctx.fill();
    }

    // F1 Gravel Runoff Trap surrounding the outer banked circuit
    ctx.save();
    ctx.translate(toPx(0), toPx(0));
    ctx.scale(1, 62 / 74);
    ctx.strokeStyle = '#92795b';
    ctx.lineWidth = toScale(21.5);
    ctx.beginPath();
    ctx.arc(0, 0, toScale(84.5), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Main sweeping GP circuit tarmac ribbon (wide outer circuit + central paddock)
    const drawAsphaltOval = (cx: number, cz: number, rx: number, rz: number, widthM: number) => {
      ctx.save();
      ctx.translate(toPx(cx), toPx(cz));
      ctx.scale(1, rz / rx);
      // Red/white FIA rumble kerb rim
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = toScale(widthM + 1.8);
      ctx.beginPath();
      ctx.arc(0, 0, toScale(rx), 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#f8fafc';
      ctx.setLineDash([34, 34]);
      ctx.lineWidth = toScale(widthM + 1.8);
      ctx.beginPath();
      ctx.arc(0, 0, toScale(rx), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Fresh dark rubberized asphalt lane
      ctx.strokeStyle = '#1e232d';
      ctx.lineWidth = toScale(widthM);
      ctx.beginPath();
      ctx.arc(0, 0, toScale(rx), 0, Math.PI * 2);
      ctx.stroke();

      // Subtle racing-line rubber groove
      ctx.strokeStyle = 'rgba(8, 11, 16, 0.52)';
      ctx.lineWidth = toScale(widthM * 0.45);
      ctx.beginPath();
      ctx.arc(0, 0, toScale(rx), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };

    // Expanded 200m Grand Prix outer international loop & Northeast technical race oval
    drawAsphaltOval(0, 0, 74, 62, 10.6);
    drawAsphaltOval(30, -30, 18, 13, 6.2);

    // Pit Entry / Exit Lane connecting West straight to Pit Garage
    ctx.fillStyle = '#1e232d';
    ctx.fillRect(toPx(-74), toPx(-28), toScale(8.5), toScale(56));
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    ctx.strokeRect(toPx(-74), toPx(-28), toScale(8.5), toScale(56));

    // Central F1 Starting Grid & Paddock Plaza
    ctx.fillStyle = '#202632';
    ctx.fillRect(toPx(-14), toPx(-14), toScale(28), toScale(28));
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 6;
    ctx.strokeRect(toPx(-14), toPx(-14), toScale(28), toScale(28));

    [0, -3.6, 3.6].forEach((gz) => {
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(toPx(-1.1), toPx(gz + 0.6));
      ctx.lineTo(toPx(-1.1), toPx(gz + 1.2));
      ctx.lineTo(toPx(1.1), toPx(gz + 1.2));
      ctx.lineTo(toPx(1.1), toPx(gz + 0.6));
      ctx.stroke();
    });

    const drawCheckeredStrip = (mx: number, mz: number, wMeters: number, dMeters: number) => {
      const cols = 10;
      const rows = 2;
      const cw = toScale(wMeters / cols);
      const ch = toScale(dMeters / rows);
      const sx = toPx(mx - wMeters / 2);
      const sy = toPx(mz - dMeters / 2);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
          ctx.fillRect(sx + c * cw, sy + r * ch, cw, ch);
        }
      }
    };
    drawCheckeredStrip(0, 2.6, 4.4, 0.9);
    drawCheckeredStrip(0, 7.6, 1.4, 4.2);
    drawCheckeredStrip(30, -17.0, 1.4, 5.2);
    drawCheckeredStrip(0, 62.0, 1.6, 8.8);

    paintGuidanceLoopsOnCanvas(ctx, texSize, '#facc15', '#f43f5e', '#1e293b');

    const floorTex = new THREE.CanvasTexture(canvas);
    floorTex.colorSpace = THREE.SRGBColorSpace;
    floorTex.anisotropy = anisotropy;

    const raceRelief = createMicroReliefMaps('racetrack', anisotropy);
    const floorGeo = createDisplacedTerrainGeometry('racetrack', 112);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      bumpMap: raceRelief.bumpMap,
      bumpScale: 0.022,
      roughnessMap: raceRelief.roughnessMap,
      roughness: 0.62,
      metalness: 0.08,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.receiveShadow = true;
    mapGroup.add(floorMesh);

    const outerApronMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.88,
      metalness: 0.06,
    });
    const outerApron = new THREE.Mesh(new THREE.PlaneGeometry(540, 540), outerApronMat);
    outerApron.rotation.x = -Math.PI / 2;
    outerApron.position.y = -0.04;
    mapGroup.add(outerApron);

    const skyDome = createAtmosphericSkyDome('#1e1b4b', '#7c2d12', '#f59e0b', 0.15, 'rgba(253, 186, 116, 0.5)');
    mapGroup.add(skyDome.mesh);
    mapGroup.add(buildHorizonRidgeRing(0x1f2937, 158, 7, 22, 64));

    // Steel FIA Perimeter Guardrails
    const barrierMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.55, roughness: 0.35 });
    const barrierRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
    [
      { w: fullW, d: 0.55, x: 0, z: ARENA_HALF_SIZE },
      { w: fullW, d: 0.55, x: 0, z: -ARENA_HALF_SIZE },
      { w: 0.55, d: fullW, x: ARENA_HALF_SIZE, z: 0 },
      { w: 0.55, d: fullW, x: -ARENA_HALF_SIZE, z: 0 },
    ].forEach((b, idx) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(b.w, 1.15, b.d), idx % 2 === 0 ? barrierMat : barrierRedMat);
      wall.position.set(b.x, 0.575, b.z);
      wall.receiveShadow = true;
      mapGroup.add(wall);
      obstacles.push({
        mesh: wall,
        type: 'wall',
        label: 'Rào Chắn Đường Đua FIA',
        radius: Math.max(b.w, b.d) / 2,
        position: wall.position,
        halfSize: new THREE.Vector3(b.w / 2, 0.575, b.d / 2),
      });
    });

    // FIA Start/Finish LED Race Gantries (over track at (30, -17) and main straight (0, 12.5))
    const steelTrussMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.28 });
    const gantrySignMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    });
    const buildGantry = (gx: number, gz: number, span: number, labelPrefix: string) => {
      const gy = getTerrainElevationAt(gx, gz, 0, 'racetrack').y;
      const gGroup = new THREE.Group();
      [-span / 2, span / 2].forEach((lz, legIdx) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.2, 0.5), steelTrussMat);
        leg.position.set(0, 2.1, lz);
        leg.castShadow = true;
        gGroup.add(leg);
        obstacles.push({
          mesh: leg,
          type: 'sign',
          label: `${labelPrefix} Trụ #${legIdx + 1}`,
          radius: 0.45,
          position: new THREE.Vector3(gx, gy + 1.0, gz + lz),
        });
      });
      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.9, span + 0.8), gantrySignMat);
      deck.position.set(0, 4.35, 0);
      gGroup.add(deck);

      // 5 glowing FIA Start Lights
      for (let l = -2; l <= 2; l++) {
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 10, 10),
          new THREE.MeshBasicMaterial({ color: l === 0 ? 0x22c55e : 0xef4444 })
        );
        bulb.position.set(-0.46, 4.35, l * 0.9);
        gGroup.add(bulb);
      }
      gGroup.position.set(gx, gy, gz);
      mapGroup.add(gGroup);
    };
    buildGantry(30, -17.0, 8.8, 'Cổng GP Đông Bắc');
    buildGantry(0, 12.2, 9.6, 'Cổng Xuất Phát Paddock');

    // Foreground Red-White Tire Stacks & FIA Trackside Pylons flanking the Paddock corners
    const paddockTireRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.72 });
    const paddockTireWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
    [
      { x: -11.5, z: -11.5 },
      { x: 11.5, z: -11.5 },
      { x: -11.5, z: 11.5 },
      { x: 11.5, z: 11.5 },
    ].forEach((pt, idx) => {
      const py = getTerrainElevationAt(pt.x, pt.z, 0, 'racetrack').y;
      const st = new THREE.Group();
      for (let s = 0; s < 3; s++) {
        const tMesh = new THREE.Mesh(
          new THREE.TorusGeometry(0.42, 0.18, 8, 16),
          (idx + s) % 2 === 0 ? paddockTireRed : paddockTireWhite
        );
        tMesh.rotation.x = Math.PI / 2;
        tMesh.position.y = 0.2 + s * 0.34;
        st.add(tMesh);
      }
      st.position.set(pt.x, py, pt.z);
      mapGroup.add(st);
      obstacles.push({
        mesh: st,
        type: 'barrel',
        label: `Rào Lốp Paddock #${idx + 1}`,
        radius: 0.68,
        position: new THREE.Vector3(pt.x, py + 0.5, pt.z),
      });
    });

    // Dual Grandstands (South Straight & North Straight) + F1 Podium & Scoring Tower
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.75 });
    const seatRedMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.55 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.3 });
    [
      { x: -2, z: -84, ry: 0, label: 'Khán Đài Nam Grand Prix 200m' },
      { x: 4, z: 84, ry: Math.PI, label: 'Khán Đài Bắc Grand Prix 200m' },
    ].forEach((gs) => {
      const gsY = getTerrainElevationAt(gs.x, gs.z, 0, 'racetrack').y;
      const grandstand = new THREE.Group();
      for (let tier = 0; tier < 4; tier++) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(28, 0.8, 1.45), tier % 2 === 0 ? seatRedMat : concreteMat);
        bench.position.set(0, 0.5 + tier * 0.85, -tier * 1.25);
        bench.castShadow = true;
        grandstand.add(bench);
      }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(29, 0.38, 6.4), canopyMat);
      roof.position.set(0, 4.9, -2.0);
      roof.rotation.x = 0.14;
      grandstand.add(roof);
      grandstand.position.set(gs.x, gsY, gs.z);
      grandstand.rotation.y = gs.ry;
      mapGroup.add(grandstand);
      obstacles.push({
        mesh: grandstand,
        type: 'building',
        label: gs.label,
        radius: 14.5,
        position: new THREE.Vector3(gs.x, gsY + 2.0, gs.z),
        halfSize: new THREE.Vector3(14.5, 2.5, 3.6),
      });
    });

    // Multi-Bay F1 Pit Garage Complex (West Paddock at -86, 4) + 12m Race Scoring Pylon (18, 22)
    const pitY = getTerrainElevationAt(-86, 4, 0, 'racetrack').y;
    const pitGroup = new THREE.Group();
    const pitBody = new THREE.Mesh(
      new THREE.BoxGeometry(6.5, 4.6, 26),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 })
    );
    pitBody.position.y = 2.3;
    pitBody.castShadow = true;
    pitGroup.add(pitBody);
    const pitStrip = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.45, 26.2),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e })
    );
    pitStrip.position.y = 4.4;
    pitGroup.add(pitStrip);
    const pitLight = new THREE.PointLight(0xfbbf24, 2.4, 30, 1.5);
    pitLight.position.set(5.5, 5.0, 0);
    pitGroup.add(pitLight);
    streetLightList.push(pitLight);
    pitGroup.position.set(-86, pitY, 4);
    mapGroup.add(pitGroup);
    obstacles.push({
      mesh: pitGroup,
      type: 'building',
      label: 'Tổ Hợp 5 Garage Pit Lane F1',
      radius: 13.5,
      position: new THREE.Vector3(-86, pitY + 2.2, 4),
      halfSize: new THREE.Vector3(3.4, 2.3, 13.2),
    });

    // Race Scoring Tower Pylon & Victory Podium at (18, 22)
    const pylonY = getTerrainElevationAt(18, 22, 0, 'racetrack').y;
    const pylonGroup = new THREE.Group();
    const pylonShaft = new THREE.Mesh(new THREE.BoxGeometry(2.2, 11.5, 2.2), canopyMat);
    pylonShaft.position.y = 5.75;
    pylonShaft.castShadow = true;
    pylonGroup.add(pylonShaft);
    [0x22c55e, 0xfacc15, 0xf43f5e, 0x38bdf8].forEach((cHex, idx) => {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.72, 2.35), new THREE.MeshBasicMaterial({ color: cHex }));
      slot.position.y = 4.2 + idx * 1.9;
      pylonGroup.add(slot);
    });
    pylonGroup.position.set(18, pylonY, 22);
    mapGroup.add(pylonGroup);
    obstacles.push({
      mesh: pylonGroup,
      type: 'sign',
      label: 'Tháp Bảng Xếp Hạng Grand Prix',
      radius: 1.8,
      position: new THREE.Vector3(18, pylonY + 2.5, 22),
      halfSize: new THREE.Vector3(1.2, 5.5, 1.2),
    });

    // 8 Stadium Floodlight Towers across 200m F1 Circuit + 5D Volumetric Floodlight Cones
    const floodPoleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.72, roughness: 0.3 });
    const floodGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfde047,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    const stadiumVolumetricMat = new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.024,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const stadiumBeams: THREE.Mesh[] = [];
    const stadiumConeGeo = new THREE.ConeGeometry(5.2, 18.0, 14, 1, true);
    stadiumConeGeo.translate(0, -9.0, 0);

    [
      { x: -86, z: -84 },
      { x: 86, z: -84 },
      { x: -86, z: 84 },
      { x: 86, z: 84 },
      { x: -50, z: -50 },
      { x: 50, z: 50 },
    ].forEach((ft, idx) => {
      const fy = getTerrainElevationAt(ft.x, ft.z, 0, 'racetrack').y;
      const tower = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 12.5, 10), floodPoleMat);
      pole.position.y = 6.25;
      pole.castShadow = true;
      tower.add(pole);
      const bank = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.15, 0.38), floodGlowMat);
      bank.position.y = 12.6;
      bank.lookAt(new THREE.Vector3(-ft.x, 2, -ft.z));
      tower.add(bank);

      const sBeam = new THREE.Mesh(stadiumConeGeo, stadiumVolumetricMat);
      sBeam.position.y = 12.5;
      const toCenter = new THREE.Vector3(-ft.x, -11.0, -ft.z).normalize();
      sBeam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), toCenter);
      tower.add(sBeam);
      stadiumBeams.push(sBeam);

      tower.position.set(ft.x, fy, ft.z);
      mapGroup.add(tower);
      obstacles.push({
        mesh: tower,
        type: 'sign',
        label: `Trụ Đèn Sân Vận Động #${idx + 1}`,
        radius: 0.5,
        position: new THREE.Vector3(ft.x, fy + 1.0, ft.z),
      });
    });

    // Red & White Stacked Racing Tire Barriers flanking outer 200m GP Chicanes
    const tireRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.72 });
    const tireWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const tx = Math.cos(ang) * 82.5;
      const tz = Math.sin(ang) * 69.5;
      if (Math.abs(tz) < 12) continue;
      const ty = getTerrainElevationAt(tx, tz, 0, 'racetrack').y;
      const stack = new THREE.Group();
      for (let s = 0; s < 3; s++) {
        const torus = new THREE.Mesh(
          new THREE.TorusGeometry(0.48, 0.22, 8, 16),
          (i + s) % 2 === 0 ? tireRedMat : tireWhiteMat
        );
        torus.rotation.x = Math.PI / 2;
        torus.position.y = 0.2 + s * 0.36;
        stack.add(torus);
      }
      stack.position.set(tx, ty, tz);
      mapGroup.add(stack);
      obstacles.push({
        mesh: stack,
        type: 'barrel',
        label: `Rào Lốp An Toàn #${i + 1}`,
        radius: 0.75,
        position: new THREE.Vector3(tx, ty + 0.5, tz),
      });
    }

    // Dynamic 4D Actors: Dual Rival AI Formula Karts racing the 200m circuit + Cam Drone
    const buildFormulaKart = (colorHex: number, helmetHex: number) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.38, 2.3),
        new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.55, roughness: 0.25 })
      );
      body.position.y = 0.35;
      body.castShadow = true;
      g.add(body);
      const wingRear = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.12, 0.44),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 })
      );
      wingRear.position.set(0, 0.78, -0.98);
      g.add(wingRear);
      const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 12, 12),
        new THREE.MeshStandardMaterial({ color: helmetHex, metalness: 0.4, roughness: 0.2 })
      );
      helmet.position.set(0, 0.72, 0.1);
      g.add(helmet);
      const tailLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.12, 0.08),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      tailLed.position.set(0, 0.42, -1.16);
      g.add(tailLed);
      return g;
    };

    const kart1Group = buildFormulaKart(0xe11d48, 0xfacc15);
    mapGroup.add(kart1Group);
    const kart1Obs: ObstacleObject = {
      mesh: kart1Group,
      type: 'agv',
      label: 'Xe Đua AI Formula JetBot #77',
      radius: 1.15,
      position: new THREE.Vector3(74, 0, 0),
      isDynamic: true,
    };
    obstacles.push(kart1Obs);
    dynamicActors.push({
      id: 'gp_rival_kart',
      label: 'F1 Kart #77',
      color: '#f43f5e',
      group: kart1Group,
      obstacleRef: kart1Obs,
      updateMotion: (elapsed) => {
        const ang = elapsed * 0.28;
        const kx = Math.cos(ang) * 74;
        const kz = Math.sin(ang) * 62;
        const ky = getTerrainElevationAt(kx, kz, 0, 'racetrack').y;
        kart1Group.position.set(kx, ky, kz);
        kart1Group.rotation.y = Math.atan2(-Math.sin(ang) * 74, Math.cos(ang) * 62);
        kart1Obs.position.set(kx, ky + 0.45, kz);
      },
    });

    const kart2Group = buildFormulaKart(0x0284c7, 0xf8fafc);
    mapGroup.add(kart2Group);
    const kart2Obs: ObstacleObject = {
      mesh: kart2Group,
      type: 'agv',
      label: 'Xe Đua AI Formula JetBot #12',
      radius: 1.15,
      position: new THREE.Vector3(-74, 0, 0),
      isDynamic: true,
    };
    obstacles.push(kart2Obs);
    dynamicActors.push({
      id: 'gp_rival_kart_2',
      label: 'F1 Kart #12',
      color: '#38bdf8',
      group: kart2Group,
      obstacleRef: kart2Obs,
      updateMotion: (elapsed) => {
        const ang = elapsed * 0.31 + Math.PI;
        const kx = Math.cos(ang) * 71;
        const kz = Math.sin(ang) * 59;
        const ky = getTerrainElevationAt(kx, kz, 0, 'racetrack').y;
        kart2Group.position.set(kx, ky, kz);
        kart2Group.rotation.y = Math.atan2(-Math.sin(ang) * 71, Math.cos(ang) * 59);
        kart2Obs.position.set(kx, ky + 0.45, kz);
      },
    });

    const camDrone = new THREE.Group();
    camDrone.add(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.22, 0.95),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 0.6 })
      )
    );
    mapGroup.add(camDrone);
    dynamicActors.push({
      id: 'gp_cam_drone',
      label: 'Cam Drone',
      color: '#38bdf8',
      group: camDrone,
      updateMotion: (elapsed) => {
        const a = elapsed * 0.42;
        camDrone.position.set(Math.cos(a) * 58, 11.2 + Math.sin(elapsed * 2.4) * 0.45, Math.sin(a) * 46);
        camDrone.rotation.y = -a;
      },
    });

    const applyTheme = (theme: EnvironmentTheme) => {
      if (theme === 'night_drive') {
        skyDome.setPalette('#020617', '#0f172a', '#1e293b', 0.92);
        scene.background = new THREE.Color(0x060c1a);
        scene.fog = new THREE.FogExp2(0x060c1a, 0.0048);
        pitLight.intensity = 1.8;
      } else if (theme === 'daylight_city') {
        skyDome.setPalette('#1d4ed8', '#38bdf8', '#e0f2fe', 0);
        scene.background = new THREE.Color(0x7dd3fc);
        scene.fog = new THREE.FogExp2(0x93c5fd, 0.0022);
        pitLight.intensity = 0.7;
      } else if (theme === 'cyber_lab') {
        skyDome.setPalette('#090d1a', '#1e1b4b', '#312e81', 0.52);
        scene.background = new THREE.Color(0x0b1022);
        scene.fog = new THREE.FogExp2(0x0b1022, 0.0034);
        pitLight.intensity = 1.4;
      } else {
        skyDome.setPalette('#1e1b4b', '#9a3412', '#f59e0b', 0.16);
        scene.background = new THREE.Color(0xb45309);
        scene.fog = new THREE.FogExp2(0x9a3412, 0.003);
        pitLight.intensity = 1.2;
      }
    };
    applyTheme('golden_sunset');

    return {
      floorMat,
      outerApronMat,
      streetLightList,
      skyDome,
      updateThemed: (elapsed) => {
        gantrySignMat.emissiveIntensity = 0.62 + Math.sin(elapsed * 3.2) * 0.14;
        stadiumVolumetricMat.opacity = 0.022 + Math.sin(elapsed * 1.4) * 0.006;
      },
      applyTheme,
      setGraphics5DEnabled: (enabled) => {
        stadiumBeams.forEach((b) => {
          b.visible = enabled;
        });
      },
    };
  }

  // =========================================================================
  // MAP 5: RỪNG THÔNG GIÁNG SINH 5D (CHRISTMAS PINE FOREST 5D)
  // =========================================================================
  const texSize = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = texSize;
  canvas.height = texSize;
  const ctx = canvas.getContext('2d')!;
  const worldSpan = ARENA_HALF_SIZE * 2;
  const toPx = (m: number) => ((m + ARENA_HALF_SIZE) / worldSpan) * texSize;
  const toScale = (m: number) => (m / worldSpan) * texSize;

  // Fresh alpine powder snow base with drifted shadow ripples
  ctx.fillStyle = '#dce8f4';
  ctx.fillRect(0, 0, texSize, texSize);
  for (let i = 0; i < 850; i++) {
    ctx.fillStyle = seededRand(i * 3.1) > 0.45 ? 'rgba(255,255,255,0.42)' : 'rgba(148,163,184,0.22)';
    ctx.beginPath();
    ctx.arc(seededRand(i * 1.9) * texSize, seededRand(i * 6.7) * texSize, 12 + seededRand(i * 9.1) * 48, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp Winter Cobblestone Snowflake Courtyard around spawn (0,0) (geometric pattern, no blurry floor letters)
  const padC = texSize / 2;
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(padC, padC, toScale(6.2), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(224, 242, 254, 0.65)';
  ctx.lineWidth = 4;
  for (let a = 0; a < 4; a++) {
    const ang = (a * Math.PI) / 4;
    const arm = toScale(3.6);
    ctx.beginPath();
    ctx.moveTo(padC - Math.cos(ang) * arm, padC - Math.sin(ang) * arm);
    ctx.lineTo(padC + Math.cos(ang) * arm, padC + Math.sin(ang) * arm);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(padC, padC, toScale(2.1), 0, Math.PI * 2);
  ctx.stroke();

  // North Alpine Sled Slope track markings at (0, -34)
  const sledGrad = ctx.createRadialGradient(toPx(0), toPx(-34), toScale(1.5), toPx(0), toPx(-34), toScale(11.5));
  sledGrad.addColorStop(0, 'rgba(240, 249, 255, 0.72)');
  sledGrad.addColorStop(0.7, 'rgba(186, 230, 253, 0.35)');
  sledGrad.addColorStop(1, 'rgba(220, 232, 244, 0)');
  ctx.fillStyle = sledGrad;
  ctx.beginPath();
  ctx.arc(toPx(0), toPx(-34), toScale(11.5), 0, Math.PI * 2);
  ctx.fill();

  paintGuidanceLoopsOnCanvas(ctx, texSize, '#dc2626', '#0284c7', '#64748b');

  const floorTex = new THREE.CanvasTexture(canvas);
  floorTex.colorSpace = THREE.SRGBColorSpace;
  floorTex.anisotropy = anisotropy;

  const snowRelief = createMicroReliefMaps('christmas_forest', anisotropy);
  const floorGeo = createDisplacedTerrainGeometry('christmas_forest', 112);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    bumpMap: snowRelief.bumpMap,
    bumpScale: 0.036,
    roughnessMap: snowRelief.roughnessMap,
    roughness: 0.84,
    metalness: 0.05,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.receiveShadow = true;
  mapGroup.add(floorMesh);

  const outerApronMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    bumpMap: snowRelief.bumpMap,
    bumpScale: 0.03,
    roughness: 0.9,
    metalness: 0.02,
  });
  const outerApron = new THREE.Mesh(new THREE.PlaneGeometry(540, 540), outerApronMat);
  outerApron.rotation.x = -Math.PI / 2;
  outerApron.position.y = -0.04;
  mapGroup.add(outerApron);

  // Arctic Aurora Twilight Sky Dome + Snow-Capped Distant Peaks
  const skyDome = createAtmosphericSkyDome('#040b1c', '#0f294a', '#2b4f7c', 0.85, 'rgba(52, 211, 153, 0.36)');
  mapGroup.add(skyDome.mesh);
  mapGroup.add(buildHorizonRidgeRing(0x334e68, 158, 9, 28, 64));

  // Alpine Timber Split-Rail Perimeter
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
  [
    { w: fullW, d: 0.4, x: 0, z: ARENA_HALF_SIZE },
    { w: fullW, d: 0.4, x: 0, z: -ARENA_HALF_SIZE },
    { w: 0.4, d: fullW, x: ARENA_HALF_SIZE, z: 0 },
    { w: 0.4, d: fullW, x: -ARENA_HALF_SIZE, z: 0 },
  ].forEach((b) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.9, b.d), timberMat);
    rail.position.set(b.x, 0.45, b.z);
    mapGroup.add(rail);
    obstacles.push({
      mesh: rail,
      type: 'wall',
      label: 'Hàng Rào Gỗ Rừng Thông',
      radius: Math.max(b.w, b.d) / 2,
      position: rail.position,
      halfSize: new THREE.Vector3(b.w / 2, 0.45, b.d / 2),
    });
  });

  // Frozen Ice Pond in Southwest-North clearing (-30, -24) seated flush in basin
  const pondY = getTerrainElevationAt(-30, -24, 0, 'christmas_forest').y;
  const icePond = new THREE.Mesh(
    new THREE.CircleGeometry(7.2, 36),
    new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.06, metalness: 0.34 })
  );
  icePond.rotation.x = -Math.PI / 2;
  icePond.position.set(-30, pondY + 0.028, -24);
  icePond.receiveShadow = true;
  mapGroup.add(icePond);

  // Cozy Wooden Alpine Log Cabin (-19, -20) with Glowing Hearth & Snow Roof
  const cabinY = getTerrainElevationAt(-19, -20, 0, 'christmas_forest').y;
  const cabin = new THREE.Group();
  const cabinWalls = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 3.2, 4.6),
    new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.88 })
  );
  cabinWalls.position.y = 1.6;
  cabinWalls.castShadow = true;
  cabin.add(cabinWalls);
  const snowRoofMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
  const roofMesh = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.3, 4), snowRoofMat);
  roofMesh.position.y = 4.35;
  roofMesh.rotation.y = Math.PI / 4;
  roofMesh.castShadow = true;
  cabin.add(roofMesh);
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 1.8, 0.75),
    new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.85 })
  );
  chimney.position.set(1.4, 4.6, -0.8);
  cabin.add(chimney);
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.85,
  });
  [-1.4, 1.4].forEach((wx) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.14), windowGlowMat);
    win.position.set(wx, 1.75, 2.32);
    cabin.add(win);
  });
  const cabinLight = new THREE.PointLight(0xfbbf24, 1.5, 22, 1.6);
  cabinLight.position.set(0, 2.4, 4.2);
  cabin.add(cabinLight);
  streetLightList.push(cabinLight);
  cabin.position.set(-19, cabinY, -20);
  cabin.rotation.y = 0.55;
  mapGroup.add(cabin);
  obstacles.push({
    mesh: cabin,
    type: 'building',
    label: 'Nhà Gỗ Giáng Sinh Ấm Áp',
    radius: 3.6,
    position: new THREE.Vector3(-19, cabinY + 1.6, -20),
    halfSize: new THREE.Vector3(3.0, 1.8, 2.6),
  });

  // Centerpiece Giant Ornamented Christmas Tree at (14, 14)
  const heroX = 14;
  const heroZ = 14;
  const heroY = getTerrainElevationAt(heroX, heroZ, 0, 'christmas_forest').y;
  const heroTree = new THREE.Group();
  const pineGreenMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.82 });
  const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.75 });
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });

  const heroTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.52, 2.4, 10), barkMat);
  heroTrunk.position.y = 1.2;
  heroTrunk.castShadow = true;
  heroTree.add(heroTrunk);

  const ornamentColors = [0xef4444, 0xfacc15, 0x38bdf8, 0xec4899];
  [
    { y: 2.7, r: 2.4, h: 2.4 },
    { y: 4.1, r: 1.9, h: 2.2 },
    { y: 5.4, r: 1.4, h: 1.9 },
    { y: 6.5, r: 0.85, h: 1.5 },
  ].forEach((tier, tIdx) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 12), pineGreenMat);
    cone.position.y = tier.y;
    cone.castShadow = true;
    heroTree.add(cone);

    const bulbCount = Math.max(4, 9 - tIdx * 2);
    for (let b = 0; b < bulbCount; b++) {
      const ba = (b / bulbCount) * Math.PI * 2 + tIdx * 0.45;
      const col = ornamentColors[(b + tIdx) % ornamentColors.length];
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 8, 8),
        new THREE.MeshBasicMaterial({ color: col })
      );
      bulb.position.set(Math.cos(ba) * (tier.r * 0.82), tier.y - tier.h * 0.28, Math.sin(ba) * (tier.r * 0.82));
      heroTree.add(bulb);
    }
  });

  // Glowing Golden Christmas Star Topper
  const star = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    new THREE.MeshBasicMaterial({ color: 0xfde047 })
  );
  star.position.y = 7.55;
  heroTree.add(star);

  const treeLight = new THREE.PointLight(0xfde047, 1.4, 20, 1.6);
  treeLight.position.set(0, 4.2, 2.4);
  heroTree.add(treeLight);
  streetLightList.push(treeLight);

  // Wrapped Gift Boxes beneath Hero Tree
  [
    { dx: 1.4, dz: 1.2, col: 0xef4444, s: 0.72 },
    { dx: -1.5, dz: 1.0, col: 0x3b82f6, s: 0.65 },
    { dx: 0.4, dz: -1.6, col: 0xf59e0b, s: 0.68 },
  ].forEach((g) => {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(g.s, g.s, g.s),
      new THREE.MeshStandardMaterial({ color: g.col, roughness: 0.45 })
    );
    box.position.set(g.dx, g.s / 2, g.dz);
    box.castShadow = true;
    heroTree.add(box);
  });

  const treeHaloCanvas = document.createElement('canvas');
  treeHaloCanvas.width = 128;
  treeHaloCanvas.height = 128;
  const thCtx = treeHaloCanvas.getContext('2d')!;
  const thGrad = thCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  thGrad.addColorStop(0, 'rgba(253, 224, 71, 0.72)');
  thGrad.addColorStop(0.5, 'rgba(245, 158, 11, 0.24)');
  thGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
  thCtx.fillStyle = thGrad;
  thCtx.fillRect(0, 0, 128, 128);
  const heroTreeHaloMat = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(treeHaloCanvas),
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const heroTreeHalo = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 8.5), heroTreeHaloMat);
  heroTreeHalo.rotation.x = -Math.PI / 2;
  heroTreeHalo.position.y = 0.08;
  heroTree.add(heroTreeHalo);

  heroTree.position.set(heroX, heroY, heroZ);
  mapGroup.add(heroTree);
  obstacles.push({
    mesh: heroTree,
    type: 'tree',
    label: 'Cây Thông Giáng Sinh Khổng Lồ',
    radius: 1.9,
    position: new THREE.Vector3(heroX, heroY + 1.5, heroZ),
  });

  // 5D Shimmering Arctic Aurora Borealis Ribbons in Northern Night Sky
  const auroraCanvas = document.createElement('canvas');
  auroraCanvas.width = 512;
  auroraCanvas.height = 128;
  const aCtx = auroraCanvas.getContext('2d')!;
  const aVert = aCtx.createLinearGradient(0, 0, 0, 128);
  aVert.addColorStop(0, 'rgba(16, 185, 129, 0)');
  aVert.addColorStop(0.35, 'rgba(52, 211, 153, 0.65)');
  aVert.addColorStop(0.65, 'rgba(34, 211, 238, 0.45)');
  aVert.addColorStop(1, 'rgba(139, 92, 246, 0)');
  aCtx.fillStyle = aVert;
  aCtx.fillRect(0, 0, 512, 128);
  const auroraTex = new THREE.CanvasTexture(auroraCanvas);
  auroraTex.colorSpace = THREE.SRGBColorSpace;
  const auroraMat = new THREE.MeshBasicMaterial({
    map: auroraTex,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: false,
  });
  const auroraRibbons: THREE.Mesh[] = [];
  [
    { x: -24, y: 22, z: -102, w: 128, h: 18, ry: 0.22 },
    { x: 28, y: 26, z: -110, w: 124, h: 16, ry: -0.26 },
  ].forEach((ar) => {
    const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(ar.w, ar.h, 16, 1), auroraMat);
    const posAttr = ribbon.geometry.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < posAttr.count; v++) {
      const vx = posAttr.getX(v);
      posAttr.setZ(v, Math.sin(vx * 0.06) * 8.5);
    }
    ribbon.geometry.computeVertexNormals();
    ribbon.position.set(ar.x, ar.y, ar.z);
    ribbon.rotation.y = ar.ry;
    mapGroup.add(ribbon);
    auroraRibbons.push(ribbon);
  });

  // Jolly Snowmen & Candy-Cane Lantern Bollards around Winter Plaza
  const buildSnowman = (sx: number, sz: number, idx: number) => {
    const sy = getTerrainElevationAt(sx, sz, 0, 'christmas_forest').y;
    const sm = new THREE.Group();
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.65, 14, 12), snowCapMat);
    b1.position.y = 0.6;
    b1.castShadow = true;
    sm.add(b1);
    const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 12), snowCapMat);
    b2.position.y = 1.42;
    sm.add(b2);
    const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), snowCapMat);
    b3.position.y = 2.04;
    sm.add(b3);
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.28, 8),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 })
    );
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 2.04, 0.36);
    sm.add(nose);
    const hat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.38, 10),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 })
    );
    hat.position.y = 2.42;
    sm.add(hat);
    sm.position.set(sx, sy, sz);
    sm.lookAt(new THREE.Vector3(0, sy, 0));
    mapGroup.add(sm);
    obstacles.push({
      mesh: sm,
      type: 'sign',
      label: `Người Tuyết Giáng Sinh #${idx}`,
      radius: 0.72,
      position: new THREE.Vector3(sx, sy + 0.8, sz),
    });
  };
  buildSnowman(-10.5, 11.5, 1);
  buildSnowman(11.0, -10.5, 2);

  // Candy-Cane Festive Lantern Bollards & Foreground Ornamented Pine Trio around Winter Plaza
  const candyRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
  const candyWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  [
    { x: -9.5, z: -9.5 },
    { x: 9.5, z: 9.5 },
    { x: -10.5, z: 4.5 },
    { x: 10.5, z: -4.5 },
  ].forEach((cp, idx) => {
    const cy = getTerrainElevationAt(cp.x, cp.z, 0, 'christmas_forest').y;
    const post = new THREE.Group();
    for (let seg = 0; seg < 6; seg++) {
      const part = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.36, 10),
        seg % 2 === 0 ? candyRedMat : candyWhiteMat
      );
      part.position.y = 0.18 + seg * 0.36;
      post.add(part);
    }
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    globe.position.y = 2.45;
    post.add(globe);
    post.position.set(cp.x, cy, cp.z);
    mapGroup.add(post);
    obstacles.push({
      mesh: post,
      type: 'sign',
      label: `Đèn Kẹo Giáng Sinh #${idx + 1}`,
      radius: 0.28,
      position: new THREE.Vector3(cp.x, cy + 0.8, cp.z),
    });
  });

  // 3 Decorative Medium Ornamented Pines framing the Winter Courtyard view
  [
    { x: -11.5, z: -11.5 },
    { x: 12.0, z: -11.5 },
    { x: -12.5, z: 11.5 },
  ].forEach((fp, idx) => {
    const fy = getTerrainElevationAt(fp.x, fp.z, 0, 'christmas_forest').y;
    const fPine = new THREE.Group();
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 1.8, 8), barkMat);
    tr.position.y = 0.9;
    tr.castShadow = true;
    fPine.add(tr);
    [
      { y: 2.1, r: 1.5, h: 1.75 },
      { y: 3.15, r: 1.15, h: 1.5 },
      { y: 4.05, r: 0.78, h: 1.2 },
    ].forEach((tier, tIdx) => {
      const c = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 9), pineGreenMat);
      c.position.y = tier.y;
      c.castShadow = true;
      fPine.add(c);
      const sc = new THREE.Mesh(new THREE.ConeGeometry(tier.r * 0.76, tier.h * 0.4, 9), snowCapMat);
      sc.position.y = tier.y + tier.h * 0.32;
      fPine.add(sc);
      for (let b = 0; b < 4; b++) {
        const ba = (b / 4) * Math.PI * 2 + tIdx * 0.5;
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 8, 8),
          new THREE.MeshBasicMaterial({ color: ornamentColors[(b + tIdx + idx) % ornamentColors.length] })
        );
        orb.position.set(Math.cos(ba) * (tier.r * 0.8), tier.y - tier.h * 0.25, Math.sin(ba) * (tier.r * 0.8));
        fPine.add(orb);
      }
    });
    const topStar = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 0),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    topStar.position.y = 4.82;
    fPine.add(topStar);
    fPine.position.set(fp.x, fy, fp.z);
    mapGroup.add(fPine);
    obstacles.push({
      mesh: fPine,
      type: 'tree',
      label: `Cây Thông Trang Trí #${idx + 1}`,
      radius: 0.8,
      position: new THREE.Vector3(fp.x, fy + 1.0, fp.z),
    });
  });

  // Santa's Grand Alpine Toy Workshop at (-64, -58) & Festive Holiday Gazebo at (62, 62)
  const workshopY = getTerrainElevationAt(-64, -58, 0, 'christmas_forest').y;
  const workshop = new THREE.Group();
  const wsBody = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 4.2, 6.8),
    new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.85 })
  );
  wsBody.position.y = 2.1;
  wsBody.castShadow = true;
  workshop.add(wsBody);
  const wsRoof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 3.2, 4), snowCapMat);
  wsRoof.position.y = 5.8;
  wsRoof.rotation.y = Math.PI / 4;
  workshop.add(wsRoof);
  [-2.6, 0, 2.6].forEach((wx) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 0.16), windowGlowMat);
    win.position.set(wx, 2.2, 3.44);
    workshop.add(win);
  });
  workshop.position.set(-64, workshopY, -58);
  workshop.rotation.y = 0.42;
  mapGroup.add(workshop);
  obstacles.push({
    mesh: workshop,
    type: 'building',
    label: 'Xưởng Đồ Chơi Ông Già Noel',
    radius: 6.2,
    position: new THREE.Vector3(-64, workshopY + 2.1, -58),
    halfSize: new THREE.Vector3(5.0, 2.2, 3.8),
  });

  // Festive Winter Gazebo at (62, 62)
  const gazY = getTerrainElevationAt(62, 62, 0, 'christmas_forest').y;
  const gazebo = new THREE.Group();
  for (let p = 0; p < 6; p++) {
    const pa = (p / 6) * Math.PI * 2;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.4, 8), candyRedMat);
    pillar.position.set(Math.cos(pa) * 3.2, 1.7, Math.sin(pa) * 3.2);
    gazebo.add(pillar);
  }
  const gazRoof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 2.0, 6), snowCapMat);
  gazRoof.position.y = 4.4;
  gazebo.add(gazRoof);
  const gazLantern = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 10), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
  gazLantern.position.y = 3.2;
  gazebo.add(gazLantern);
  gazebo.position.set(62, gazY, 62);
  mapGroup.add(gazebo);
  obstacles.push({
    mesh: gazebo,
    type: 'building',
    label: 'Đình Vọng Tuyết Giáng Sinh',
    radius: 3.6,
    position: new THREE.Vector3(62, gazY + 1.5, 62),
  });

  // Expanded Forest of 54 Snow-Capped Pine Trees across 200m valley
  for (let i = 0; i < 54; i++) {
    const ang = i * 2.39996 + 0.45;
    const dist = 16 + seededRand(i * 6.3) * 70;
    const tx = Math.cos(ang) * dist;
    const tz = Math.sin(ang) * dist;
    if (Math.hypot(tx - heroX, tz - heroZ) < 6) continue;
    if (Math.hypot(tx - 30, tz + 30) < 20) continue;
    if (tx < -14 && tx > -48 && tz > 14 && tz < 40) continue;
    if (Math.hypot(tx + 30, tz + 24) < 8.5) continue;
    if (Math.hypot(tx + 64, tz + 58) < 11) continue;
    if (Math.hypot(tx - 62, tz - 62) < 9) continue;

    const ty = getTerrainElevationAt(tx, tz, 0, 'christmas_forest').y;
    const pine = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.1, 8), barkMat);
    trunk.position.y = 1.05;
    trunk.castShadow = true;
    pine.add(trunk);

    [
      { y: 2.35, r: 1.55, h: 1.85 },
      { y: 3.45, r: 1.2, h: 1.65 },
      { y: 4.35, r: 0.8, h: 1.35 },
    ].forEach((tier) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 9), pineGreenMat);
      cone.position.y = tier.y;
      cone.castShadow = true;
      pine.add(cone);
      const snowCap = new THREE.Mesh(new THREE.ConeGeometry(tier.r * 0.78, tier.h * 0.42, 9), snowCapMat);
      snowCap.position.y = tier.y + tier.h * 0.32;
      pine.add(snowCap);
    });
    pine.position.set(tx, ty, tz);
    mapGroup.add(pine);
    obstacles.push({
      mesh: pine,
      type: 'tree',
      label: `Thông Tuyết Giáng Sinh #${i + 1}`,
      radius: 0.7,
      position: new THREE.Vector3(tx, ty + 1.0, tz),
    });
  }

  // Warm Holiday Wooden Lantern Posts guiding paths around r = 36m
  for (let l = 0; l < 8; l++) {
    const la = (l / 8) * Math.PI * 2 + 0.32;
    const lx = Math.cos(la) * 36;
    const lz = Math.sin(la) * 36;
    const ly = getTerrainElevationAt(lx, lz, 0, 'christmas_forest').y;
    const post = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 3.2, 7), barkMat);
    pole.position.y = 1.6;
    post.add(pole);
    const lantern = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.55, 0.45),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    lantern.position.y = 3.35;
    post.add(lantern);
    post.position.set(lx, ly, lz);
    mapGroup.add(post);
  }

  // 5D Soft Falling Snowflakes Particle System across 200m valley
  const snowCanvas = document.createElement('canvas');
  snowCanvas.width = 32;
  snowCanvas.height = 32;
  const sCtx = snowCanvas.getContext('2d')!;
  const sGrad = sCtx.createRadialGradient(16, 16, 2, 16, 16, 15);
  sGrad.addColorStop(0, 'rgba(255,255,255,0.95)');
  sGrad.addColorStop(0.5, 'rgba(226,232,240,0.55)');
  sGrad.addColorStop(1, 'rgba(255,255,255,0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 32, 32);
  const snowSpriteTex = new THREE.CanvasTexture(snowCanvas);

  const snowCount = 1100;
  const snowPos = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (seededRand(i * 2.1) - 0.5) * 180;
    snowPos[i * 3 + 1] = seededRand(i * 4.7) * 24;
    snowPos[i * 3 + 2] = (seededRand(i * 8.3) - 0.5) * 180;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowPoints = new THREE.Points(
    snowGeo,
    new THREE.PointsMaterial({
      color: 0xffffff,
      map: snowSpriteTex,
      size: 0.44,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
  );
  mapGroup.add(snowPoints);

  // Dynamic 4D Actors: Flying Santa Sleigh + Arctic Winter Snow Rover
  const sleighGroup = new THREE.Group();
  const sleighBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.55, 1.8),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.25 })
  );
  sleighBody.position.y = 0.25;
  sleighGroup.add(sleighBody);
  const giftBag = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 })
  );
  giftBag.position.set(0, 0.62, -0.35);
  sleighGroup.add(giftBag);
  const rudolphNose = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff2e2e })
  );
  rudolphNose.position.set(0, 0.4, 1.85);
  sleighGroup.add(rudolphNose);
  mapGroup.add(sleighGroup);
  dynamicActors.push({
    id: 'santa_sleigh',
    label: 'Xe Trượt Santa',
    color: '#ef4444',
    group: sleighGroup,
    updateMotion: (elapsed) => {
      const a = elapsed * 0.34;
      const sx = Math.cos(a) * 28;
      const sz = Math.sin(a) * 22;
      const sy = 9.0 + Math.sin(elapsed * 1.8) * 0.9;
      sleighGroup.position.set(sx, sy, sz);
      sleighGroup.rotation.y = Math.atan2(-Math.sin(a) * 28, Math.cos(a) * 22);
    },
  });

  const snowRover = new THREE.Group();
  const srHull = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.52, 1.85),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.42 })
  );
  srHull.position.y = 0.45;
  srHull.castShadow = true;
  snowRover.add(srHull);
  const srBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  srBeacon.position.y = 0.86;
  snowRover.add(srBeacon);
  mapGroup.add(snowRover);
  const snowRoverObs: ObstacleObject = {
    mesh: snowRover,
    type: 'agv',
    label: 'Robot Tuần Tra Tuyết (Snow Rover)',
    radius: 1.05,
    position: new THREE.Vector3(-28, 0, 26),
    isDynamic: true,
  };
  obstacles.push(snowRoverObs);
  dynamicActors.push({
    id: 'snow_rover',
    label: 'Snow Rover',
    color: '#38bdf8',
    group: snowRover,
    obstacleRef: snowRoverObs,
    updateMotion: (elapsed) => {
      const a = elapsed * 0.28;
      const ax = -28 + Math.cos(a) * 9.5;
      const az = 26 + Math.sin(a) * 9.5;
      const ay = getTerrainElevationAt(ax, az, 0, 'christmas_forest').y;
      snowRover.position.set(ax, ay, az);
      snowRover.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a));
      snowRoverObs.position.set(ax, ay + 0.45, az);
    },
  });

  // Outer Forest Snowgroomer Patrol Rover
  const groomer = new THREE.Group();
  const grBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.72, 2.2),
    new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.35 })
  );
  grBody.position.y = 0.55;
  groomer.add(grBody);
  const grBlade = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.45, 0.25),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.65, roughness: 0.3 })
  );
  grBlade.position.set(0, 0.32, 1.25);
  groomer.add(grBlade);
  mapGroup.add(groomer);
  const groomerObs: ObstacleObject = {
    mesh: groomer,
    type: 'agv',
    label: 'Xe Dọn Tuyết Vành Đai',
    radius: 1.25,
    position: new THREE.Vector3(68, 0, 0),
    isDynamic: true,
  };
  obstacles.push(groomerObs);
  dynamicActors.push({
    id: 'snow_groomer',
    label: 'Xe Dọn Tuyết',
    color: '#fb7185',
    group: groomer,
    obstacleRef: groomerObs,
    updateMotion: (elapsed) => {
      const a = -elapsed * 0.16;
      const gx = Math.cos(a) * 68;
      const gz = Math.sin(a) * 68;
      const gy = getTerrainElevationAt(gx, gz, 0, 'christmas_forest').y;
      groomer.position.set(gx, gy, gz);
      groomer.rotation.y = Math.atan2(Math.sin(a), -Math.cos(a));
      groomerObs.position.set(gx, gy + 0.5, gz);
    },
  });

  const applyTheme = (theme: EnvironmentTheme) => {
    if (theme === 'daylight_city') {
      skyDome.setPalette('#1e40af', '#60a5fa', '#dbeafe', 0);
      scene.background = new THREE.Color(0x93c5fd);
      scene.fog = new THREE.FogExp2(0xbfdbfe, 0.0024);
      cabinLight.intensity = 0.9;
      treeLight.intensity = 0.85;
    } else if (theme === 'golden_sunset') {
      skyDome.setPalette('#1e1b4b', '#831843', '#fb923c', 0.28);
      scene.background = new THREE.Color(0x7c2d12);
      scene.fog = new THREE.FogExp2(0x7c2d12, 0.0032);
      cabinLight.intensity = 1.35;
      treeLight.intensity = 1.2;
    } else if (theme === 'cyber_lab') {
      skyDome.setPalette('#030b1c', '#0f294a', '#1e3a5f', 0.65);
      scene.background = new THREE.Color(0x0b1930);
      scene.fog = new THREE.FogExp2(0x0b1930, 0.0034);
      cabinLight.intensity = 1.5;
      treeLight.intensity = 1.35;
    } else {
      skyDome.setPalette('#040b1c', '#0f294a', '#2b4f7c', 0.85);
      scene.background = new THREE.Color(0x081428);
      scene.fog = new THREE.FogExp2(0x081428, 0.0036);
      cabinLight.intensity = 1.65;
      treeLight.intensity = 1.45;
    }
  };
  applyTheme('night_drive');

  return {
    floorMat,
    outerApronMat,
    streetLightList,
    skyDome,
    updateThemed: (elapsed, dt) => {
      const pos = snowGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < snowCount; i++) {
        let y = pos.getY(i) - dt * (1.8 + (i % 5) * 0.25);
        let x = pos.getX(i) + Math.sin(elapsed * 0.8 + i) * dt * 0.45;
        if (y < 0.1) y = 24;
        if (x > 90) x = -90;
        if (x < -90) x = 90;
        pos.setY(i, y);
        pos.setX(i, x);
      }
      pos.needsUpdate = true;
      star.rotation.y += dt * 1.4;
      heroTreeHaloMat.opacity = 0.42 + Math.sin(elapsed * 2.4) * 0.1;
      auroraMat.opacity = 0.34 + Math.sin(elapsed * 0.85) * 0.1;
      auroraRibbons.forEach((rb, idx) => {
        rb.position.y = (idx === 0 ? 22 : 26) + Math.sin(elapsed * 0.55 + idx) * 1.1;
      });
    },
    applyTheme,
    setGraphics5DEnabled: (enabled) => {
      heroTreeHalo.visible = enabled;
      auroraRibbons.forEach((rb) => {
        rb.visible = enabled;
      });
    },
  };
}

export function clearGroupAndDispose(group: THREE.Group) {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else if (mat) {
      mat.dispose();
    }
  });
  group.clear();
}

export type { DynamicActorRadarBlip };
