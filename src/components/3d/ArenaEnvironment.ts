/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import {
  DynamicActorRadarBlip,
  EnvironmentTheme,
  MapZoneInfo,
  SimulationMapId,
  WeatherType,
} from '../../types/jetbot';
import {
  ARENA_HALF_SIZE,
  ARENA_SAFE_BOUND,
  ELEVATION_RAMPS,
  GROUND_TRACK_LOOPS,
  ORIGINAL_OFFROAD_ZONE,
  compute5DWeatherPhysics,
  getTerrainElevationAt,
} from '../../utils/robotics';
import {
  buildThemedMapWorld,
  clearGroupAndDispose,
  createAtmosphericSkyDome,
  DynamicActorInternal,
  ObstacleObject,
  SkyDomeController,
  ThemedMapResult,
} from './ThemedMapBuilders';

export { ARENA_HALF_SIZE, ARENA_SAFE_BOUND };
export type { ObstacleObject };

export const MAP_ZONES: MapZoneInfo[] = [
  {
    id: 'dock',
    nameVi: 'Vòng Xuyến Trung Tâm & Trạm Sạc AI',
    nameEn: 'Central AI Roundabout Hub',
    tag: 'HUB 01',
    description: 'Quảng trường vòng xoay 200m trung tâm với trạm sạc và 4 đại lộ kết nối toàn khu.',
    spawnPos: { x: 0, y: 0, z: 0, heading: 0 },
    color: '#10b981',
  },
  {
    id: 'city',
    nameVi: 'Đô Thị Thông Minh & Trạm EV 200m',
    nameEn: 'Autonomous Smart City',
    tag: 'ZONE A',
    description: 'Khu đô thị đa tầng với tòa nhà kính, trạm sạc EV, đại lộ và vạch qua đường.',
    spawnPos: { x: 38, y: 0, z: 38, heading: Math.PI / 4 },
    color: '#38bdf8',
  },
  {
    id: 'warehouse',
    nameVi: 'Cảng Logistics & Cần Cẩu AGV',
    nameEn: 'Logistics AGV Warehouse',
    tag: 'ZONE B',
    description: 'Cảng container cỡ lớn với cần cẩu dàn vàng-đen, kệ hàng công nghiệp và tuyến AGV tuần tra.',
    spawnPos: { x: -31, y: 0, z: 16, heading: Math.PI / 2 },
    color: '#f59e0b',
  },
  {
    id: 'track',
    nameVi: 'Trường Đua CMU & Tháp Điều Hành',
    nameEn: 'CMU High-Speed Circuit',
    tag: 'ZONE C',
    description: 'Đường đua bầu dục lớn kèm cổng xuất phát LED, tháp đo lường, khán đài và dốc 3D.',
    spawnPos: { x: 30, y: 0, z: -17.0, heading: Math.PI / 2 },
    color: '#ec4899',
  },
  {
    id: 'maze',
    nameVi: 'Mê Cung Định Vị SLAM 200m',
    nameEn: 'SLAM Labyrinth Proving Ground',
    tag: 'ZONE D',
    description: 'Mê cung hành lang rộng mở rộng kèm cọc phản xạ LiDAR và rover kiểm thử tự hành.',
    spawnPos: { x: -28, y: 0, z: -28, heading: -Math.PI / 2 },
    color: '#8b5cf6',
  },
];

export interface ArenaEnvironmentRefs {
  obstacles: ObstacleObject[];
  shadowPlane: THREE.Mesh;
  updateShadowPosition: (pos: THREE.Vector3, headingRad?: number) => void;
  updateEnvironment: (dt: number, robotPos?: THREE.Vector3) => void;
  emitWheelWake: (
    leftWheelPos: THREE.Vector3,
    rightWheelPos: THREE.Vector3,
    headingRad: number,
    linearVel: number,
    tireSlipPercent: number,
    dt: number
  ) => void;
  getLightningFlash: () => number;
  setTheme: (theme: EnvironmentTheme) => void;
  setWeather: (weather: WeatherType) => void;
  setDynamicTrafficEnabled: (enabled: boolean) => void;
  setGraphics5DEnabled: (enabled: boolean) => void;
  getDynamicActorBlips: () => DynamicActorRadarBlip[];
  disposeArena: () => void;
  arenaSize: number;
  mapId: SimulationMapId;
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 19.31 + 47.17) * 43758.5453;
  return x - Math.floor(x);
}

function createGroundMicroMaps(anisotropy: number) {
  const size = 256;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let i = 0; i < size * size; i++) {
    const n1 = seededRand(i * 1.13);
    const n2 = seededRand(i * 7.91);
    const pebble = n1 > 0.88 ? 235 : n1 < 0.12 ? 32 : 115 + (n2 - 0.5) * 64;
    const rough = Math.max(125, Math.min(255, 196 + (n2 - 0.5) * 78));

    const idx = i * 4;
    bImg.data[idx] = pebble;
    bImg.data[idx + 1] = pebble;
    bImg.data[idx + 2] = pebble;
    bImg.data[idx + 3] = 255;

    rImg.data[idx] = rough;
    rImg.data[idx + 1] = rough;
    rImg.data[idx + 2] = rough;
    rImg.data[idx + 3] = 255;
  }

  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(36, 36);
  bumpMap.anisotropy = anisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(36, 36);
  roughnessMap.anisotropy = anisotropy;

  return { bumpMap, roughnessMap };
}

function createTrafficSignTexture(type: 'stop' | 'speed30' | 'turn' | 'warning', anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  if (type === 'stop') {
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.beginPath();
    const cx = size / 2;
    const cy = size / 2;
    const R = 108;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const x = cx + Math.cos(a) * R;
      const y = cy + Math.sin(a) * R;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('STOP', cx, cy + 4);
  } else if (type === 'speed30') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 108, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 94px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('30', size / 2, size / 2 + 4);
  } else if (type === 'warning') {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 14;
    ctx.strokeRect(18, 18, size - 36, size - 36);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 124px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', size / 2, size / 2 + 8);
  } else {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 14;
    ctx.strokeRect(18, 18, size - 36, size - 36);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.moveTo(size * 0.35, size * 0.72);
    ctx.lineTo(size * 0.35, size * 0.45);
    ctx.quadraticCurveTo(size * 0.35, size * 0.3, size * 0.65, size * 0.3);
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.moveTo(size * 0.74, size * 0.3);
    ctx.lineTo(size * 0.56, size * 0.18);
    ctx.lineTo(size * 0.56, size * 0.42);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createCrateTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#a1622a';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(72, 40, 14, 0.14)';
  for (let y = 0; y < 256; y += 6) {
    ctx.fillRect(0, y, 256, 2);
  }
  ctx.fillStyle = '#d4a373';
  ctx.fillRect(108, 0, 40, 256);
  ctx.strokeStyle = '#6f421a';
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, 244, 244);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createGlassFacadeTexture(accentHex: number, anisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);

  const accentColor = new THREE.Color(accentHex);
  const accentCss = `rgba(${Math.round(accentColor.r * 255)}, ${Math.round(accentColor.g * 255)}, ${Math.round(accentColor.b * 255)}, 0.45)`;

  const cols = 8;
  const rows = 18;
  const cellW = w / cols;
  const cellH = h / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const rnd = seededRand(r * 31.7 + c * 17.3 + accentHex * 0.001);
      if (rnd > 0.68) {
        ctx.fillStyle = rnd > 0.88 ? '#fef3c7' : accentCss;
      } else if (rnd > 0.35) {
        ctx.fillStyle = '#1e293b';
      } else {
        ctx.fillStyle = '#131d2e';
      }
      ctx.fillRect(c * cellW + 3, r * cellH + 3, cellW - 6, cellH - 6);
    }
  }

  // Mullion grid
  ctx.strokeStyle = '#070b13';
  ctx.lineWidth = 3;
  for (let c = 0; c <= cols; c++) {
    ctx.beginPath();
    ctx.moveTo(c * cellW, 0);
    ctx.lineTo(c * cellW, h);
    ctx.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * cellH);
    ctx.lineTo(w, r * cellH);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createCorrugatedContainerBump(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  for (let x = 0; x < size; x++) {
    const wave = Math.sin((x / size) * Math.PI * 2 * 18) * 0.5 + 0.5;
    const shade = Math.round(70 + wave * 165);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(x, 0, 1, size);
  }
  // Top & bottom structural frame border
  ctx.fillStyle = '#e5e5e5';
  ctx.fillRect(0, 0, size, 12);
  ctx.fillRect(0, size - 12, size, 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

export function buildArenaEnvironment(
  scene: THREE.Scene,
  options?: {
    maxAnisotropy?: number;
    mapId?: SimulationMapId;
    theme?: EnvironmentTheme;
    weather?: WeatherType;
    dynamicTraffic?: boolean;
  }
): ArenaEnvironmentRefs {
  const anisotropy = options?.maxAnisotropy ?? 4;
  const mapId: SimulationMapId = options?.mapId ?? 'original';
  const arenaGroup = new THREE.Group();
  scene.add(arenaGroup);

  const obstacles: ObstacleObject[] = [];
  const dynamicActors: DynamicActorInternal[] = [];
  let streetLightList: THREE.Light[] = [];
  const trafficLightLenses: { red: THREE.Mesh; yellow: THREE.Mesh; green: THREE.Mesh; timer: number }[] = [];

  let floorMatRef: THREE.MeshStandardMaterial | null = null;
  let outerApronMatRef: THREE.MeshStandardMaterial;
  let themedResult: ThemedMapResult | null = null;
  let originalSkyDome: SkyDomeController | null = null;
  const streetLampCones: THREE.Mesh[] = [];
  let graphics5DEnabled = true;
  let activeTheme: EnvironmentTheme = options?.theme ?? 'cyber_lab';

  // =========================================================================
  // BUILD ACTIVE WORLD (ORIGINAL 120m PROVING GROUND VS MOON / OCEAN / MEADOW)
  // =========================================================================
  if (mapId !== 'original') {
    themedResult = buildThemedMapWorld(mapId, scene, arenaGroup, obstacles, dynamicActors, anisotropy);
    floorMatRef = themedResult.floorMat;
    outerApronMatRef = themedResult.outerApronMat;
    streetLightList = themedResult.streetLightList;
  } else {
    originalSkyDome = createAtmosphericSkyDome('#050914', '#0e1b33', '#172540', 0.45, 'rgba(56, 189, 248, 0.2)');
    arenaGroup.add(originalSkyDome.mesh);

    // Distant city horizon skyline ring (R = 148m) so the 200m arena sits inside a vast metropolitan horizon
    const skylineMat = new THREE.MeshStandardMaterial({
      color: 0x0b1220,
      roughness: 0.72,
      metalness: 0.35,
      emissive: 0x0f172a,
      emissiveIntensity: 0.35,
    });
    for (let i = 0; i < 42; i++) {
      const a = (i / 42) * Math.PI * 2;
      const dist = 144 + seededRand(i * 4.3) * 18;
      const bw = 7 + seededRand(i * 8.1) * 9;
      const bh = 18 + seededRand(i * 11.7) * 34;
      const bd = 7 + seededRand(i * 5.2) * 8;
      const bMesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), skylineMat);
      bMesh.position.set(Math.cos(a) * dist, bh / 2 - 0.5, Math.sin(a) * dist);
      bMesh.rotation.y = -a;
      arenaGroup.add(bMesh);
    }
    // -----------------------------------------------------------------------
    // ORIGINAL MAP: EXPANDED 200m x 200m 5D SMART PROVING GROUND
    // -----------------------------------------------------------------------
    const texSize = 2048;
    const canvas = document.createElement('canvas');
    canvas.width = texSize;
    canvas.height = texSize;
    const ctx = canvas.getContext('2d')!;

    const worldSpan = ARENA_HALF_SIZE * 2; // 200m
    const toPx = (meters: number) => ((meters + ARENA_HALF_SIZE) / worldSpan) * texSize;
    const toScale = (meters: number) => (meters / worldSpan) * texSize;

    // 1. Base Asphalt & Technical Grid
    ctx.fillStyle = '#0e1420';
    ctx.fillRect(0, 0, texSize, texSize);

    ctx.strokeStyle = '#1b2638';
    ctx.lineWidth = 1.4;
    for (let m = -ARENA_HALF_SIZE; m <= ARENA_HALF_SIZE; m += 4) {
      const p = toPx(m);
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, texSize);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(texSize, p);
      ctx.stroke();
    }

    // Inner & Outer Perimeter Ring Boulevards
    const innerRingPad = toPx(-54);
    ctx.strokeStyle = '#192232';
    ctx.lineWidth = toScale(4.6);
    ctx.strokeRect(innerRingPad, innerRingPad, toScale(108), toScale(108));

    const outerRingPad = toPx(-86);
    ctx.strokeStyle = '#182436';
    ctx.lineWidth = toScale(6.2);
    ctx.strokeRect(outerRingPad, outerRingPad, toScale(172), toScale(172));
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([18, 14]);
    ctx.strokeRect(outerRingPad, outerRingPad, toScale(172), toScale(172));
    ctx.setLineDash([]);

    // Quadrant Tints
    ctx.fillStyle = 'rgba(139, 92, 246, 0.04)';
    ctx.fillRect(0, 0, texSize / 2, texSize / 2);
    ctx.fillStyle = 'rgba(236, 72, 153, 0.04)';
    ctx.fillRect(texSize / 2, 0, texSize / 2, texSize / 2);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.04)';
    ctx.fillRect(0, texSize / 2, texSize / 2, texSize / 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.04)';
    ctx.fillRect(texSize / 2, texSize / 2, texSize / 2, texSize / 2);

    // 2. Main 8.4m Wide Connecting Avenues & Roundabout
    const qCenter = texSize / 2;
    const roadW = toScale(8.4);
    ctx.fillStyle = '#17202e';
    ctx.fillRect(0, qCenter - roadW / 2, texSize, roadW);
    ctx.fillRect(qCenter - roadW / 2, 0, roadW, texSize);

    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 4;
    ctx.setLineDash([24, 16]);
    ctx.beginPath();
    ctx.moveTo(0, qCenter);
    ctx.lineTo(texSize, qCenter);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(qCenter, 0);
    ctx.lineTo(qCenter, texSize);
    ctx.stroke();
    ctx.setLineDash([]);

    const rOuter = toScale(9.2);
    const rLine = toScale(7.6);
    const rInner = toScale(4.6);

    ctx.fillStyle = '#17202e';
    ctx.beginPath();
    ctx.arc(qCenter, qCenter, rOuter, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#070b12';
    ctx.lineWidth = toScale(0.95);
    ctx.beginPath();
    ctx.arc(qCenter, qCenter, rLine, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = toScale(0.28);
    ctx.beginPath();
    ctx.arc(qCenter, qCenter, rLine, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#064e3b';
    ctx.beginPath();
    ctx.arc(qCenter, qCenter, rInner, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CMU JETBOT 5D', qCenter, qCenter - 12);
    ctx.font = '14px monospace';
    ctx.fillText('HUB 01 • 200M', qCenter, qCenter + 12);

    const islandCurb = new THREE.Mesh(
      new THREE.RingGeometry(4.35, 4.75, 48),
      new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.4, metalness: 0.2 })
    );
    islandCurb.rotation.x = -Math.PI / 2;
    islandCurb.position.y = 0.025;
    islandCurb.receiveShadow = true;
    arenaGroup.add(islandCurb);

    // 3. Zone A Smart City Street Markings
    const drawZebraCrossing = (cx: number, cy: number, isVertical: boolean) => {
      ctx.fillStyle = '#dce3ec';
      const numStripes = 8;
      const stripeW = isVertical ? toScale(0.6) : toScale(3.4);
      const stripeH = isVertical ? toScale(3.4) : toScale(0.6);
      const spacing = toScale(0.85);
      for (let i = 0; i < numStripes; i++) {
        const offset = (i - numStripes / 2) * spacing;
        if (isVertical) ctx.fillRect(cx + offset, cy - stripeH / 2, stripeW, stripeH);
        else ctx.fillRect(cx - stripeW / 2, cy + offset, stripeW, stripeH);
      }
    };
    drawZebraCrossing(qCenter + toScale(10.5), qCenter, true);
    drawZebraCrossing(qCenter, qCenter + toScale(10.5), false);
    drawZebraCrossing(qCenter - toScale(10.5), qCenter, true);
    drawZebraCrossing(qCenter, qCenter - toScale(10.5), false);

    // 4. Zone B Warehouse AGV Loop (-46..-16, 16..38, r=3.5)
    const whX = toPx(-50);
    const whY = toPx(12);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 5;
    ctx.strokeRect(whX, whY, toScale(38), toScale(36));

    const agvX = toPx(-46);
    const agvY = toPx(16);
    const agvW = toScale(30);
    const agvH = toScale(22);
    const agvR = toScale(3.5);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = toScale(0.72);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(agvX, agvY, agvW, agvH, agvR);
    else ctx.rect(agvX, agvY, agvW, agvH);
    ctx.stroke();

    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = toScale(0.28);
    ctx.setLineDash([24, 12]);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(agvX, agvY, agvW, agvH, agvR);
    else ctx.rect(agvX, agvY, agvW, agvH);
    ctx.stroke();
    ctx.setLineDash([]);

    // 5. Zone C CMU Race Track Oval (center 30, -30; rx=18, rz=13)
    const trackCenterX = toPx(30);
    const trackCenterY = toPx(-30);
    const trackR1 = toScale(18.0);
    const trackR2 = toScale(13.0);

    ctx.strokeStyle = '#1b2230';
    ctx.lineWidth = toScale(6.2);
    ctx.beginPath();
    ctx.ellipse(trackCenterX, trackCenterY, trackR1, trackR2, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = toScale(1.1);
    ctx.beginPath();
    ctx.ellipse(trackCenterX, trackCenterY, trackR1, trackR2, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#020617';
    ctx.lineWidth = toScale(0.45);
    ctx.beginPath();
    ctx.ellipse(trackCenterX, trackCenterY, trackR1, trackR2, 0, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 48; i++) {
      const a1 = (i / 48) * Math.PI * 2;
      const a2 = ((i + 1) / 48) * Math.PI * 2;
      ctx.strokeStyle = i % 2 === 0 ? '#dc2626' : '#e2e8f0';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(trackCenterX, trackCenterY, trackR1 + toScale(3.2), trackR2 + toScale(3.2), 0, a1, a2);
      ctx.stroke();
    }

    const finishX = trackCenterX;
    const finishY = trackCenterY + trackR2;
    const fBoxW = toScale(0.65);
    const fBoxH = toScale(0.65);
    for (let r = 0; r < 2; r++) {
      for (let c = -4; c < 4; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f1f5f9' : '#090d16';
        ctx.fillRect(finishX + c * fBoxW, finishY - toScale(3.1) + r * fBoxH, fBoxW, fBoxH);
      }
    }

    ctx.fillStyle = '#ec4899';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('CMU 5D AUTONOMOUS CIRCUIT', trackCenterX, trackCenterY - toScale(2.5));

    // 6. Zone D SLAM Maze Markings + Outer EV Plaza Pad
    const mazeX = toPx(-92);
    const mazeY = toPx(-92);
    ctx.strokeStyle = '#7c3aed';
    ctx.lineWidth = 4;
    ctx.strokeRect(mazeX, mazeY, toScale(78), toScale(78));

    // EV Supercharger Plaza Pad at (66, 66)
    ctx.fillStyle = '#10242c';
    ctx.fillRect(toPx(57), toPx(57), toScale(18), toScale(18));
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 4;
    ctx.strokeRect(toPx(57), toPx(57), toScale(18), toScale(18));
    for (let b = 0; b < 3; b++) {
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(toPx(59 + b * 4.8), toPx(69), toScale(3.4), toScale(4.8));
    }

    // 7. Urban Cobblestone Plaza Ring (r = 9.2..16.5m)
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    ctx.lineWidth = toScale(7.2);
    ctx.setLineDash([toScale(1.1), toScale(0.35)]);
    ctx.beginPath();
    ctx.arc(qCenter, qCenter, toScale(12.85), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 8. Urban Boulevard Speed Bump Caution Striping (South z=38,41,44 & East x=38,41,44)
    [38, 41, 44].forEach((offset) => {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.72)';
      ctx.fillRect(toPx(-3.6), toPx(offset - 0.55), toScale(7.2), toScale(1.1));
      ctx.fillRect(toPx(offset - 0.55), toPx(-3.6), toScale(1.1), toScale(7.2));
    });

    // 9. Gravel Off-Road Suspension Test Zone (SE inner quadrant)
    const offW = ORIGINAL_OFFROAD_ZONE.maxX - ORIGINAL_OFFROAD_ZONE.minX;
    const offH = ORIGINAL_OFFROAD_ZONE.maxZ - ORIGINAL_OFFROAD_ZONE.minZ;
    ctx.fillStyle = '#473c31';
    ctx.fillRect(toPx(ORIGINAL_OFFROAD_ZONE.minX), toPx(ORIGINAL_OFFROAD_ZONE.minZ), toScale(offW), toScale(offH));
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.strokeRect(toPx(ORIGINAL_OFFROAD_ZONE.minX), toPx(ORIGINAL_OFFROAD_ZONE.minZ), toScale(offW), toScale(offH));
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(
      'OFF-ROAD GRAVEL TEST',
      toPx((ORIGINAL_OFFROAD_ZONE.minX + ORIGINAL_OFFROAD_ZONE.maxX) / 2),
      toPx(ORIGINAL_OFFROAD_ZONE.minZ + 1.3)
    );

    const floorTexture = new THREE.CanvasTexture(canvas);
    floorTexture.colorSpace = THREE.SRGBColorSpace;
    floorTexture.anisotropy = anisotropy;

    const groundMicro = createGroundMicroMaps(anisotropy);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTexture,
      bumpMap: groundMicro.bumpMap,
      bumpScale: 0.028,
      roughnessMap: groundMicro.roughnessMap,
      roughness: 0.84,
      metalness: 0.05,
      envMapIntensity: 0.18,
    });
    floorMatRef = floorMat;

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ARENA_HALF_SIZE * 2, ARENA_HALF_SIZE * 2), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    arenaGroup.add(floor);

    const outerApronMat = new THREE.MeshStandardMaterial({
      color: 0x0b101b,
      roughness: 0.94,
      metalness: 0.04,
      envMapIntensity: 0.08,
    });
    outerApronMatRef = outerApronMat;
    const outerApron = new THREE.Mesh(new THREE.PlaneGeometry(540, 540), outerApronMat);
    outerApron.rotation.x = -Math.PI / 2;
    outerApron.position.y = -0.025;
    outerApron.receiveShadow = true;
    arenaGroup.add(outerApron);

    // 3D Elevation Ramps matching robotics.ts ELEVATION_RAMPS
    ELEVATION_RAMPS.forEach((r) => {
      const segW = r.axis === 'x' ? 32 : 4;
      const segL = r.axis === 'z' ? 32 : 4;
      const rampGeo = new THREE.PlaneGeometry(r.halfWidth * 2, r.halfLength * 2, segW, segL);
      rampGeo.rotateX(-Math.PI / 2);
      const pos = rampGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i);
        const lz = pos.getZ(i);
        const { y } = getTerrainElevationAt(r.centerX + lx, r.centerZ + lz, 0, 'original');
        pos.setY(i, y + 0.012);
      }
      rampGeo.computeVertexNormals();
      const rampMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.65,
        metalness: 0.25,
      });
      const rampMesh = new THREE.Mesh(rampGeo, rampMat);
      rampMesh.position.set(r.centerX, 0, r.centerZ);
      rampMesh.receiveShadow = true;
      rampMesh.castShadow = true;
      arenaGroup.add(rampMesh);

      const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
      const edgeA = new THREE.Mesh(
        new THREE.BoxGeometry(r.axis === 'z' ? 0.14 : r.halfWidth * 2, 0.06, r.axis === 'z' ? r.halfLength * 2 : 0.14),
        stripeMat
      );
      edgeA.position.set(
        r.centerX + (r.axis === 'z' ? r.halfWidth : 0),
        0.04,
        r.centerZ + (r.axis === 'x' ? r.halfLength : 0)
      );
      arenaGroup.add(edgeA);
    });

    // 3D Urban Speed Bumps (South z=38,41,44 & East x=38,41,44)
    const speedBumpMatA = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55, metalness: 0.15 });
    const speedBumpMatB = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.68, metalness: 0.2 });
    const buildBumpMesh = (cx: number, cz: number, axis: 'x' | 'z') => {
      const w = axis === 'z' ? 7.2 : 1.44;
      const d = axis === 'z' ? 1.44 : 7.2;
      const geo = new THREE.PlaneGeometry(w, d, axis === 'x' ? 16 : 6, axis === 'z' ? 16 : 6);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i);
        const lz = pos.getZ(i);
        const { y } = getTerrainElevationAt(cx + lx, cz + lz, 0, 'original');
        pos.setY(i, y + 0.01);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, Math.round(cx + cz) % 2 === 0 ? speedBumpMatA : speedBumpMatB);
      mesh.position.set(cx, 0, cz);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      arenaGroup.add(mesh);
    };
    [38, 41, 44].forEach((offset) => {
      buildBumpMesh(0, offset, 'z');
      buildBumpMesh(offset, 0, 'x');
    });

    // Sculpted 3D Gravel & Cobble Off-Road Suspension Test Pad
    const offCenterX = (ORIGINAL_OFFROAD_ZONE.minX + ORIGINAL_OFFROAD_ZONE.maxX) / 2;
    const offCenterZ = (ORIGINAL_OFFROAD_ZONE.minZ + ORIGINAL_OFFROAD_ZONE.maxZ) / 2;
    const offWidth = ORIGINAL_OFFROAD_ZONE.maxX - ORIGINAL_OFFROAD_ZONE.minX;
    const offDepth = ORIGINAL_OFFROAD_ZONE.maxZ - ORIGINAL_OFFROAD_ZONE.minZ;
    const offRoadGeo = new THREE.PlaneGeometry(offWidth, offDepth, 32, 30);
    offRoadGeo.rotateX(-Math.PI / 2);
    const offPos = offRoadGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < offPos.count; i++) {
      const lx = offPos.getX(i);
      const lz = offPos.getZ(i);
      const { y } = getTerrainElevationAt(offCenterX + lx, offCenterZ + lz, 0, 'original');
      offPos.setY(i, y + 0.01);
    }
    offRoadGeo.computeVertexNormals();
    const offRoadMat = new THREE.MeshStandardMaterial({
      color: 0x6b5b49,
      bumpMap: groundMicro.bumpMap,
      bumpScale: 0.048,
      roughness: 0.94,
      metalness: 0.04,
    });
    const offRoadMesh = new THREE.Mesh(offRoadGeo, offRoadMat);
    offRoadMesh.position.set(offCenterX, 0, offCenterZ);
    offRoadMesh.receiveShadow = true;
    arenaGroup.add(offRoadMesh);

    // Outer Boundary Walls
    const fullW = ARENA_HALF_SIZE * 2;
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x161f30, roughness: 0.82, metalness: 0.14 });
    [
      { w: fullW, d: 0.7, x: 0, z: ARENA_HALF_SIZE },
      { w: fullW, d: 0.7, x: 0, z: -ARENA_HALF_SIZE },
      { w: 0.7, d: fullW, x: ARENA_HALF_SIZE, z: 0 },
      { w: 0.7, d: fullW, x: -ARENA_HALF_SIZE, z: 0 },
    ].forEach((b) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(b.w, 1.35, b.d), wallMat);
      wall.position.set(b.x, 0.675, b.z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      arenaGroup.add(wall);
      obstacles.push({
        mesh: wall,
        type: 'wall',
        label: 'Tường Ranh Giới Sa Hình 200m',
        radius: Math.max(b.w, b.d) / 2,
        position: wall.position,
        halfSize: new THREE.Vector3(b.w / 2, 0.675, b.d / 2),
      });
    });

    // Helper Prop Generators
    const crateTex = createCrateTexture(anisotropy);
    const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.85, metalness: 0.04 });
    const containerBumpTex = createCorrugatedContainerBump(anisotropy);

    const createSmartBuilding = (x: number, z: number, w: number, h: number, d: number, accentHex: number, label: string) => {
      const bGroup = new THREE.Group();
      const facadeTex = createGlassFacadeTexture(accentHex, anisotropy);
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({
          map: facadeTex,
          color: 0xffffff,
          roughness: 0.22,
          metalness: 0.66,
          envMapIntensity: 0.85,
        })
      );
      body.position.y = h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      bGroup.add(body);
      const roofTrim = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.24, 0.35, d + 0.24),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.8 })
      );
      roofTrim.position.y = h - 0.15;
      bGroup.add(roofTrim);
      const glow = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.14, 0.22, d + 0.14),
        new THREE.MeshBasicMaterial({ color: accentHex })
      );
      glow.position.y = h - 0.38;
      bGroup.add(glow);
      bGroup.position.set(x, 0, z);
      arenaGroup.add(bGroup);
      obstacles.push({
        mesh: bGroup,
        type: 'building',
        label,
        radius: Math.max(w, d) / 2,
        position: new THREE.Vector3(x, h / 2, z),
        halfSize: new THREE.Vector3(w / 2, h / 2, d / 2),
      });
    };

    const createTree = (x: number, z: number) => {
      const tGroup = new THREE.Group();
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.26, 2.0, 8),
        new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.9 })
      );
      trunk.position.y = 1.0;
      trunk.castShadow = true;
      tGroup.add(trunk);
      const crown = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.15, 1),
        new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.82 })
      );
      crown.position.y = 2.6;
      crown.castShadow = true;
      tGroup.add(crown);
      tGroup.position.set(x, 0, z);
      arenaGroup.add(tGroup);
      obstacles.push({
        mesh: tGroup,
        type: 'tree',
        label: 'Cây Xanh Đô Thị',
        radius: 0.5,
        position: new THREE.Vector3(x, 1.0, z),
      });
    };

    const createTrafficLight = (x: number, z: number, rotationY: number) => {
      const tlGroup = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35 });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 12), mat);
      pole.position.y = 1.6;
      tlGroup.add(pole);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.95, 0.35), mat);
      box.position.y = 3.25;
      tlGroup.add(box);
      const red = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xef4444, emissiveIntensity: 1.15 }));
      red.position.set(0, 3.52, 0.18);
      tlGroup.add(red);
      const yellow = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), new THREE.MeshStandardMaterial({ color: 0x854d0e, emissive: 0xeab308, emissiveIntensity: 0 }));
      yellow.position.set(0, 3.25, 0.18);
      tlGroup.add(yellow);
      const green = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), new THREE.MeshStandardMaterial({ color: 0x166534, emissive: 0x22c55e, emissiveIntensity: 0 }));
      green.position.set(0, 2.98, 0.18);
      tlGroup.add(green);
      trafficLightLenses.push({ red, yellow, green, timer: seededRand(x + z) * 6 });
      tlGroup.position.set(x, 0, z);
      tlGroup.rotation.y = rotationY;
      arenaGroup.add(tlGroup);
      obstacles.push({
        mesh: tlGroup,
        type: 'sign',
        label: 'Đèn Tín Hiệu Giao Thông',
        radius: 0.3,
        position: new THREE.Vector3(x, 0, z),
      });
    };

    const createTrafficSign = (x: number, z: number, type: 'stop' | 'speed30' | 'turn' | 'warning', rotY = 0) => {
      const sGroup = new THREE.Group();
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.055, 1.9, 10),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7 })
      );
      post.position.y = 0.95;
      sGroup.add(post);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.75, 0.05),
        new THREE.MeshStandardMaterial({ map: createTrafficSignTexture(type, anisotropy), roughness: 0.45 })
      );
      board.position.y = 2.05;
      sGroup.add(board);
      sGroup.position.set(x, 0, z);
      sGroup.rotation.y = rotY;
      arenaGroup.add(sGroup);
      obstacles.push({
        mesh: sGroup,
        type: 'sign',
        label: `Biển Báo ${type.toUpperCase()}`,
        radius: 0.35,
        position: new THREE.Vector3(x, 0, z),
      });
    };

    const createTrafficCone = (x: number, z: number, label: string) => {
      const cGroup = new THREE.Group();
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.85, 16),
        new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 })
      );
      cone.position.y = 0.44;
      cone.castShadow = true;
      cGroup.add(cone);
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.23, 0.16, 16),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x94a3b8, emissiveIntensity: 0.15 })
      );
      collar.position.y = 0.55;
      cGroup.add(collar);
      cGroup.position.set(x, 0, z);
      arenaGroup.add(cGroup);
      obstacles.push({ mesh: cGroup, type: 'cone', label, radius: 0.42, position: new THREE.Vector3(x, 0, z) });
    };

    const createContainer = (x: number, z: number, w: number, h: number, d: number, color: number, label: string) => {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({
          color,
          bumpMap: containerBumpTex,
          bumpScale: 0.04,
          roughness: 0.54,
          metalness: 0.38,
          envMapIntensity: 0.45,
        })
      );
      box.position.set(x, h / 2, z);
      box.castShadow = true;
      box.receiveShadow = true;
      arenaGroup.add(box);
      obstacles.push({
        mesh: box,
        type: 'container',
        label,
        radius: Math.max(w, d) / 2,
        position: box.position,
        halfSize: new THREE.Vector3(w / 2, h / 2, d / 2),
      });
    };

    const createRaceGantry = (x: number, z: number) => {
      const gGroup = new THREE.Group();
      const steel = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.28 });
      [-4.2, 4.2].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.8, 0.45), steel);
        leg.position.set(0, 1.9, lz);
        leg.castShadow = true;
        gGroup.add(leg);
        obstacles.push({
          mesh: leg,
          type: 'sign',
          label: 'Chân Cổng Xuất Phát Đường Đua CMU',
          radius: 0.42,
          position: new THREE.Vector3(x, 0, z + lz),
        });
      });
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.75, 9.2),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0xec4899, emissiveIntensity: 0.55 })
      );
      bar.position.set(0, 3.9, 0);
      gGroup.add(bar);
      gGroup.position.set(x, 0, z);
      arenaGroup.add(gGroup);
    };

    const createMazeWall = (x: number, z: number, len: number, rotate90: boolean) => {
      const wallW = rotate90 ? 0.55 : len;
      const wallD = rotate90 ? len : 0.55;
      const wallMesh = new THREE.Mesh(
        new THREE.BoxGeometry(wallW, 1.4, wallD),
        new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.7, metalness: 0.2 })
      );
      wallMesh.position.set(x, 0.7, z);
      wallMesh.castShadow = true;
      wallMesh.receiveShadow = true;
      arenaGroup.add(wallMesh);
      obstacles.push({
        mesh: wallMesh,
        type: 'wall',
        label: 'Tường Mê Cung SLAM',
        radius: Math.max(wallW, wallD) / 2,
        position: wallMesh.position,
        halfSize: new THREE.Vector3(wallW / 2, 0.7, wallD / 2),
      });
    };

    // Populate Zones across expanded 200m x 200m Proving Ground
    createTrafficLight(8.5, 8.5, 0);
    createTrafficLight(-8.5, 8.5, Math.PI / 2);
    createTrafficLight(-8.5, -8.5, Math.PI);
    createTrafficLight(8.5, -8.5, -Math.PI / 2);

    createTrafficSign(10.5, 11.5, 'stop', 0);
    createTrafficSign(18.0, 5.2, 'speed30', -Math.PI / 2);
    createTrafficSign(32.0, 5.2, 'warning', -Math.PI / 2);
    createTrafficSign(5.5, 48.0, 'turn', 0);
    createTrafficSign(-5.5, -48.0, 'speed30', Math.PI);

    // 4 Cardinal Overhead Highway Gantries framing the 200m Express Avenues
    const gantrySteelMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.3 });
    const gantryBoardMat = new THREE.MeshStandardMaterial({
      color: 0x064e3b,
      emissive: 0x10b981,
      emissiveIntensity: 0.42,
      roughness: 0.35,
    });
    [
      { x: 0, z: 44, rotY: 0 },
      { x: 0, z: -44, rotY: Math.PI },
      { x: 44, z: 0, rotY: Math.PI / 2 },
      { x: -44, z: 0, rotY: -Math.PI / 2 },
    ].forEach((hg, idx) => {
      const hgGroup = new THREE.Group();
      [-5.2, 5.2].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 5.2, 10), gantrySteelMat);
        leg.position.set(lx, 2.6, 0);
        leg.castShadow = true;
        hgGroup.add(leg);
        const legWorld = new THREE.Vector3(lx, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), hg.rotY).add(new THREE.Vector3(hg.x, 0, hg.z));
        obstacles.push({
          mesh: leg,
          type: 'sign',
          label: `Trụ Cổng Đại Lộ 200m #${idx + 1}`,
          radius: 0.35,
          position: legWorld,
        });
      });
      const beam = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.35, 0.35), gantrySteelMat);
      beam.position.set(0, 5.15, 0);
      hgGroup.add(beam);
      const signPanel = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.05, 0.22), gantryBoardMat);
      signPanel.position.set(0, 5.3, 0);
      hgGroup.add(signPanel);
      hgGroup.position.set(hg.x, 0, hg.z);
      hgGroup.rotation.y = hg.rotY;
      arenaGroup.add(hgGroup);
    });

    // Zone A: Expanded Smart City Skyline Towers, Trees & EV Supercharger Plaza (up to +90m)
    createSmartBuilding(38, 18, 8, 14, 8, 0x38bdf8, 'Tòa Nhà AI Hub Tower A1');
    createSmartBuilding(38, 38, 10, 19, 8, 0x10b981, 'Trung Tâm Điều Phối Smart City');
    createSmartBuilding(18, 42, 7, 11, 7, 0xf59e0b, 'Tháp Dữ Liệu Cloud Jetson');
    createSmartBuilding(76, 36, 11, 25, 10, 0x38bdf8, 'Tổ Hợp Tháp Kính Smart City 200m');
    createSmartBuilding(42, 74, 12, 22, 10, 0x22d3ee, 'Trung Tâm AI Đô Thị Phía Nam');
    createSmartBuilding(78, 76, 10, 28, 10, 0xa855f7, 'Tháp Điều Khiển Vệ Tinh 5G');
    createSmartBuilding(-18, -50, 9, 17, 8, 0x38bdf8, 'Tháp Nghiên Cứu Autonomous Lab');
    createSmartBuilding(16, -48, 8, 14, 8, 0xa855f7, 'Trung Tâm Dữ Liệu SLAM 5D');
    createTree(14, 14);
    createTree(28, 12);
    createTree(14, 30);
    createTree(30, 30);
    createTree(54, 48);
    createTree(26, 68);
    createTree(74, 20);
    createTrafficCone(16, 17, 'Cọc Tiêu Đô Thị A');

    // EV Robot Supercharger Canopy Station at (66, 61)
    const evGroup = new THREE.Group();
    const evCanopyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.25 });
    const evSolarMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x0284c7, emissiveIntensity: 0.25, metalness: 0.8, roughness: 0.2 });
    const evRoof = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.35, 5.2), evCanopyMat);
    evRoof.position.set(0, 4.1, 0);
    evRoof.rotation.x = -0.1;
    evGroup.add(evRoof);
    const evSolar = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.12, 4.6), evSolarMat);
    evSolar.position.set(0, 4.32, 0);
    evSolar.rotation.x = -0.1;
    evGroup.add(evSolar);
    [-4.8, 4.8].forEach((px) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 4.1, 10), evCanopyMat);
      col.position.set(px, 2.05, 0);
      evGroup.add(col);
    });
    [-3.2, 0, 3.2].forEach((cx) => {
      const charger = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 1.85, 0.45),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.6 })
      );
      charger.position.set(cx, 0.925, 0);
      evGroup.add(charger);
      const ledBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.18, 0.48),
        new THREE.MeshBasicMaterial({ color: 0x10b981 })
      );
      ledBar.position.set(cx, 1.55, 0);
      evGroup.add(ledBar);
    });
    evGroup.position.set(66, 0, 61);
    arenaGroup.add(evGroup);
    obstacles.push({
      mesh: evGroup,
      type: 'building',
      label: 'Trạm Sạc Siêu Nhanh Robot EV 5D',
      radius: 6.5,
      position: new THREE.Vector3(66, 1.5, 61),
      halfSize: new THREE.Vector3(6.6, 2.2, 2.2),
    });

    // Modern Avenue Streetlamps + 5D Volumetric Light Cones (covering inner & 200m outer avenues)
    const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.28 });
    const lampGlowMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });
    const lampVolumetricMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.032,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const lampConeGeo = new THREE.ConeGeometry(1.55, 4.25, 14, 1, true);
    [
      { x: 5.2, z: 16 },
      { x: -5.2, z: -16 },
      { x: 16, z: -5.2 },
      { x: -16, z: 5.2 },
      { x: 5.2, z: 74 },
      { x: -5.2, z: -74 },
      { x: 74, z: -5.2 },
      { x: -74, z: 5.2 },
    ].forEach((lp) => {
      const lGroup = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.4, 8), lampPoleMat);
      post.position.y = 2.2;
      lGroup.add(post);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.08), lampPoleMat);
      arm.position.set(lp.x > 0 ? -0.42 : 0.42, 4.35, 0);
      lGroup.add(arm);
      const bulbX = lp.x > 0 ? -0.75 : 0.75;
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.09, 0.22), lampGlowMat);
      bulb.position.set(bulbX, 4.28, 0);
      lGroup.add(bulb);

      const lampCone = new THREE.Mesh(lampConeGeo, lampVolumetricMat);
      lampCone.position.set(bulbX, 2.12, 0);
      lGroup.add(lampCone);
      streetLampCones.push(lampCone);

      lGroup.position.set(lp.x, 0, lp.z);
      arenaGroup.add(lGroup);
      obstacles.push({ mesh: lGroup, type: 'sign', label: 'Đèn Đường Đô Thị', radius: 0.24, position: new THREE.Vector3(lp.x, 0, lp.z) });
    });

    // Zone B: Expanded Logistics Warehouse Containers, Crates & Giant Gantry Crane (-68, 66)
    createContainer(-38, 46, 8, 3.2, 3.4, 0xd97706, 'Container Hàng Logistics A');
    createContainer(-24, 46, 8, 3.2, 3.4, 0x0284c7, 'Container Hàng Logistics B');
    createContainer(-70, 56, 9, 3.4, 3.6, 0x0f766e, 'Container Cảng Biển C1');
    createContainer(-70, 74, 9, 3.4, 3.6, 0xb91c1c, 'Container Cảng Biển C2');
    createContainer(-50, 72, 7.5, 3.2, 3.4, 0xd97706, 'Container Hàng Xuất Khẩu C3');
    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), crateMat);
    crate1.position.set(-14, 0.7, 27);
    crate1.castShadow = true;
    arenaGroup.add(crate1);
    obstacles.push({ mesh: crate1, type: 'box', label: 'Thùng Hàng Kho AGV 01', radius: 1.0, position: crate1.position, halfSize: new THREE.Vector3(0.7, 0.7, 0.7) });

    // Multi-Part Yellow & Charcoal Gantry Crane spanning Warehouse Yard (-68, 65)
    const craneGroup = new THREE.Group();
    const craneYellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.42, metalness: 0.35 });
    const craneDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 });
    [
      { lx: -6.5, lz: -5.5 },
      { lx: 6.5, lz: -5.5 },
      { lx: -6.5, lz: 5.5 },
      { lx: 6.5, lz: 5.5 },
    ].forEach((legPos, idx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 9.5, 0.55), craneYellowMat);
      leg.position.set(legPos.lx, 4.75, legPos.lz);
      leg.castShadow = true;
      craneGroup.add(leg);
      obstacles.push({
        mesh: leg,
        type: 'rack',
        label: `Chân Cần Cẩu Cảng AGV #${idx + 1}`,
        radius: 0.6,
        position: new THREE.Vector3(-68 + legPos.lx, 2.0, 65 + legPos.lz),
      });
    });
    const topGirderA = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.85, 0.75), craneYellowMat);
    topGirderA.position.set(0, 9.6, -5.5);
    craneGroup.add(topGirderA);
    const topGirderB = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.85, 0.75), craneYellowMat);
    topGirderB.position.set(0, 9.6, 5.5);
    craneGroup.add(topGirderB);
    const trolleyBridge = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.75, 11.8), craneDarkMat);
    trolleyBridge.position.set(1.2, 10.1, 0);
    craneGroup.add(trolleyBridge);
    const craneCab = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 1.35, 1.5),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.5 })
    );
    craneCab.position.set(1.2, 8.75, -1.8);
    craneGroup.add(craneCab);
    craneGroup.position.set(-68, 0, 65);
    arenaGroup.add(craneGroup);

    // Zone C: Race Gantry, Pylons & Expanded Race Control Timing Tower (72, -64)
    createRaceGantry(30, -17.0);
    createTrafficCone(20, -24, 'Pylon Đường Đua C1');
    createTrafficCone(40, -24, 'Pylon Đường Đua C2');

    const timingTower = new THREE.Group();
    const ttBase = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 12.5, 5.5),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.6 })
    );
    ttBase.position.y = 6.25;
    ttBase.castShadow = true;
    timingTower.add(ttBase);
    for (let tier = 0; tier < 3; tier++) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(5.7, 0.55, 5.7),
        new THREE.MeshBasicMaterial({ color: tier === 1 ? 0x22d3ee : 0xec4899 })
      );
      strip.position.y = 4.2 + tier * 3.5;
      timingTower.add(strip);
    }
    timingTower.position.set(72, 0, -64);
    arenaGroup.add(timingTower);
    obstacles.push({
      mesh: timingTower,
      type: 'building',
      label: 'Tháp Đo Thời Gian Trường Đua CMU',
      radius: 3.8,
      position: new THREE.Vector3(72, 6.2, -64),
      halfSize: new THREE.Vector3(2.9, 6.2, 2.9),
    });

    // Zone D: Expanded Wide-corridor SLAM Maze & Calibrated Outer Walls (up to -88m)
    createMazeWall(-30, -14, 16, false);
    createMazeWall(-42, -26, 18, true);
    createMazeWall(-30, -42, 18, false);
    createMazeWall(-14, -28, 16, true);
    createMazeWall(-26, -24, 10, false);
    createMazeWall(-32, -34, 10, true);
    // Outer SLAM Proving Corridors (wide >= 8m passages)
    createMazeWall(-62, -48, 24, false);
    createMazeWall(-76, -64, 24, true);
    createMazeWall(-54, -76, 26, false);
    createMazeWall(-60, -64, 14, true);
    createTrafficCone(-66, -58, 'Mốc Hiệu Chuẩn SLAM W1');
    createTrafficCone(-70, -72, 'Mốc Hiệu Chuẩn SLAM W2');

    // 5 Dynamic Actors across expanded 200m map
    const addDynamicGroundBot = (id: string, label: string, colorHex: number, colorCss: string, motion: (t: number, dt: number, g: THREE.Group, o: ObstacleObject) => void) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 0.55, 1.8),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.4 })
      );
      body.position.y = 0.42;
      body.castShadow = true;
      g.add(body);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), new THREE.MeshBasicMaterial({ color: colorHex }));
      beacon.position.y = 0.85;
      g.add(beacon);
      arenaGroup.add(g);
      const obs: ObstacleObject = { mesh: g, type: 'agv', label, radius: 1.05, position: new THREE.Vector3(), isDynamic: true };
      obstacles.push(obs);
      dynamicActors.push({
        id,
        label,
        color: colorCss,
        group: g,
        obstacleRef: obs,
        updateMotion: (t, dt) => motion(t, dt, g, obs),
      });
    };

    addDynamicGroundBot('agv_wh', 'Kho AGV', 0xf59e0b, '#f59e0b', (t, _dt, g, obs) => {
      const a = (t * 0.25) % (Math.PI * 2);
      const x = -31 + Math.cos(a) * 12;
      const z = 27 + Math.sin(a) * 8;
      g.position.set(x, 0, z);
      g.rotation.y = Math.atan2(-Math.sin(a) * 12, Math.cos(a) * 8);
      obs.position.set(x, 0.4, z);
    });
    addDynamicGroundBot('city_shuttle', 'Xe Buýt AI', 0x38bdf8, '#38bdf8', (t, _dt, g, obs) => {
      const x = 52;
      const z = 14 + Math.sin(t * 0.2) * 38;
      g.position.set(x, 0, z);
      g.rotation.y = Math.cos(t * 0.2) >= 0 ? 0 : Math.PI;
      obs.position.set(x, 0.4, z);
    });
    addDynamicGroundBot('slam_rover', 'SLAM Rover', 0xa855f7, '#a855f7', (t, _dt, g, obs) => {
      const x = -22 + Math.cos(t * 0.35) * 6.5;
      const z = -22 + Math.sin(t * 0.35) * 6.5;
      g.position.set(x, 0, z);
      g.rotation.y = -t * 0.35;
      obs.position.set(x, 0.4, z);
    });
    addDynamicGroundBot('outer_ring_patrol', 'Tuần Tra Vành Đai', 0x22d3ee, '#22d3ee', (t, _dt, g, obs) => {
      const a = t * 0.14;
      const x = Math.cos(a) * 84;
      const z = Math.sin(a) * 84;
      g.position.set(x, 0, z);
      g.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a));
      obs.position.set(x, 0.4, z);
    });

    const droneGroup = new THREE.Group();
    droneGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.2, 0.9), new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x10b981, emissiveIntensity: 0.4 })));
    arenaGroup.add(droneGroup);
    dynamicActors.push({
      id: 'aerial_drone',
      label: 'Drone 4D',
      color: '#10b981',
      group: droneGroup,
      updateMotion: (t, dt) => {
        droneGroup.position.set(Math.cos(t * 0.26) * 52, 9.2 + Math.sin(t * 2.1) * 0.45, Math.sin(t * 0.26) * 52);
        droneGroup.rotation.y += dt * 1.1;
      },
    });
  }

  // =========================================================================
  // SOFT PARTICLE SPRITES & WEATHER SYSTEM (ZERO BLOCKY PIXELS)
  // =========================================================================
  const softSpriteCanvas = document.createElement('canvas');
  softSpriteCanvas.width = 64;
  softSpriteCanvas.height = 64;
  const spCtx = softSpriteCanvas.getContext('2d')!;
  const spGrad = spCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  spGrad.addColorStop(0, 'rgba(255,255,255,0.95)');
  spGrad.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  spGrad.addColorStop(1, 'rgba(255,255,255,0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 64, 64);
  const softSpriteTex = new THREE.CanvasTexture(softSpriteCanvas);

  const rainStreakCanvas = document.createElement('canvas');
  rainStreakCanvas.width = 16;
  rainStreakCanvas.height = 64;
  const rsCtx = rainStreakCanvas.getContext('2d')!;
  const rsGrad = rsCtx.createLinearGradient(8, 0, 8, 64);
  rsGrad.addColorStop(0, 'rgba(186,230,253,0)');
  rsGrad.addColorStop(0.5, 'rgba(186,230,253,0.95)');
  rsGrad.addColorStop(1, 'rgba(186,230,253,0)');
  rsCtx.fillStyle = rsGrad;
  rsCtx.fillRect(6, 0, 4, 64);
  const rainStreakTex = new THREE.CanvasTexture(rainStreakCanvas);

  let currentWeather: WeatherType = options?.weather ?? 'clear';
  const rainCount = 700;
  const rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = (seededRand(i * 1.9) - 0.5) * 44;
    rainPos[i * 3 + 1] = seededRand(i * 3.7) * 18;
    rainPos[i * 3 + 2] = (seededRand(i * 5.1) - 0.5) * 44;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainPoints = new THREE.Points(
    rainGeo,
    new THREE.PointsMaterial({
      color: 0xbae6fd,
      map: rainStreakTex,
      size: 0.48,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );
  rainPoints.rotation.z = 0.12;
  rainPoints.visible = currentWeather === 'rain';
  arenaGroup.add(rainPoints);

  const dustCount = 380;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (seededRand(i * 2.3) - 0.5) * 48;
    dustPos[i * 3 + 1] = 0.25 + seededRand(i * 4.1) * 7.5;
    dustPos[i * 3 + 2] = (seededRand(i * 6.7) - 0.5) * 48;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustPoints = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      color: 0xfde68a,
      map: softSpriteTex,
      size: 0.34,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    })
  );
  dustPoints.visible = currentWeather === 'wind_dust';
  arenaGroup.add(dustPoints);

  // 5D Dense Fog Drifting Wisps
  const fogWispCount = 240;
  const fogWispPos = new Float32Array(fogWispCount * 3);
  for (let i = 0; i < fogWispCount; i++) {
    fogWispPos[i * 3] = (seededRand(i * 2.9 + 11) - 0.5) * 38;
    fogWispPos[i * 3 + 1] = 0.25 + seededRand(i * 4.3 + 5) * 2.9;
    fogWispPos[i * 3 + 2] = (seededRand(i * 6.1 + 7) - 0.5) * 38;
  }
  const fogWispGeo = new THREE.BufferGeometry();
  fogWispGeo.setAttribute('position', new THREE.BufferAttribute(fogWispPos, 3));
  const fogWispPoints = new THREE.Points(
    fogWispGeo,
    new THREE.PointsMaterial({
      color: 0xe2e8f0,
      map: softSpriteTex,
      size: 2.2,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    })
  );
  fogWispPoints.visible = currentWeather === 'dense_fog';
  arenaGroup.add(fogWispPoints);

  // 5D Global Snowfall Weather Particle System
  const snowWeatherCount = 720;
  const snowWeatherPos = new Float32Array(snowWeatherCount * 3);
  for (let i = 0; i < snowWeatherCount; i++) {
    snowWeatherPos[i * 3] = (seededRand(i * 3.3 + 2) - 0.5) * 44;
    snowWeatherPos[i * 3 + 1] = seededRand(i * 5.9 + 1) * 16;
    snowWeatherPos[i * 3 + 2] = (seededRand(i * 7.7 + 4) - 0.5) * 44;
  }
  const snowWeatherGeo = new THREE.BufferGeometry();
  snowWeatherGeo.setAttribute('position', new THREE.BufferAttribute(snowWeatherPos, 3));
  const snowWeatherPoints = new THREE.Points(
    snowWeatherGeo,
    new THREE.PointsMaterial({
      color: 0xf8fafc,
      map: softSpriteTex,
      size: 0.34,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    })
  );
  snowWeatherPoints.visible = currentWeather === 'snow';
  arenaGroup.add(snowWeatherPoints);

  // 5D Cyclone Swirling Vortex Debris Particles
  const cycloneCount = 440;
  const cyclonePos = new Float32Array(cycloneCount * 3);
  const cycloneMeta = new Float32Array(cycloneCount * 2); // radius, baseAngle
  for (let i = 0; i < cycloneCount; i++) {
    const r = 1.6 + seededRand(i * 2.1 + 3) * 16.5;
    const ang = seededRand(i * 4.9 + 7) * Math.PI * 2;
    const y = 0.2 + seededRand(i * 6.3 + 9) * 9.5;
    cycloneMeta[i * 2] = r;
    cycloneMeta[i * 2 + 1] = ang;
    cyclonePos[i * 3] = Math.cos(ang) * r;
    cyclonePos[i * 3 + 1] = y;
    cyclonePos[i * 3 + 2] = Math.sin(ang) * r;
  }
  const cycloneGeo = new THREE.BufferGeometry();
  cycloneGeo.setAttribute('position', new THREE.BufferAttribute(cyclonePos, 3));
  const cyclonePoints = new THREE.Points(
    cycloneGeo,
    new THREE.PointsMaterial({
      color: 0xfef3c7,
      map: softSpriteTex,
      size: 0.38,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    })
  );
  cyclonePoints.visible = currentWeather === 'cyclone';
  arenaGroup.add(cyclonePoints);

  // 5D Ambient Floating Atmospheric Motes (clear weather luminous pollen / plankton / frost / tech dust)
  const moteColor =
    mapId === 'ocean'
      ? 0x67e8f9
      : mapId === 'meadow'
      ? 0xfef08a
      : mapId === 'racetrack'
      ? 0xfda4af
      : mapId === 'christmas_forest'
      ? 0xe0f2fe
      : mapId === 'moon'
      ? 0xcbd5e1
      : 0x38bdf8;
  const moteCount = 140;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (seededRand(i * 3.1) - 0.5) * 32;
    motePos[i * 3 + 1] = 0.35 + seededRand(i * 5.7) * 6.2;
    motePos[i * 3 + 2] = (seededRand(i * 7.9) - 0.5) * 32;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motesPoints = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      color: moteColor,
      map: softSpriteTex,
      size: 0.22,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  motesPoints.visible = graphics5DEnabled && currentWeather === 'clear';
  arenaGroup.add(motesPoints);

  // 5D Raindrop Ground Splash Ripple Pool (expands smoothly around robot during rain)
  const rippleGeo = new THREE.RingGeometry(0.16, 0.22, 18);
  rippleGeo.rotateX(-Math.PI / 2);
  const ripplePool: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number; ox: number; oz: number }[] = [];
  for (let i = 0; i < 20; i++) {
    const rMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const rMesh = new THREE.Mesh(rippleGeo, rMat);
    const ox = (seededRand(i * 4.3 + 1) - 0.5) * 20;
    const oz = (seededRand(i * 8.9 + 3) - 0.5) * 20;
    rMesh.position.set(ox, 0.03, oz);
    rMesh.visible = false;
    arenaGroup.add(rMesh);
    ripplePool.push({ mesh: rMesh, mat: rMat, phase: seededRand(i * 2.7), ox, oz });
  }

  // =========================================================================
  // 5D TIRE WAKE PLUMES & TIRE TRACK STAMPS (ZERO PER-FRAME ALLOCATIONS)
  // =========================================================================

  const wakeCount = 150;
  const wakePos = new Float32Array(wakeCount * 3);
  const wakeVel = new Float32Array(wakeCount * 3);
  const wakeLife = new Float32Array(wakeCount);
  for (let i = 0; i < wakeCount; i++) {
    wakePos[i * 3 + 1] = -999;
    wakeLife[i] = 0;
  }
  const wakeGeo = new THREE.BufferGeometry();
  wakeGeo.setAttribute('position', new THREE.BufferAttribute(wakePos, 3));
  const wakeMat = new THREE.PointsMaterial({
    color:
      mapId === 'moon'
        ? 0xcbd5e1
        : mapId === 'ocean'
        ? 0x67e8f9
        : mapId === 'meadow'
        ? 0x84cc16
        : mapId === 'christmas_forest'
        ? 0xf8fafc
        : mapId === 'racetrack'
        ? 0x64748b
        : 0x94a3b8,
    map: softSpriteTex,
    size: mapId === 'moon' ? 0.34 : mapId === 'christmas_forest' ? 0.32 : mapId === 'ocean' ? 0.26 : 0.28,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const wakePoints = new THREE.Points(wakeGeo, wakeMat);
  wakePoints.frustumCulled = false;
  arenaGroup.add(wakePoints);
  let wakeCursor = 0;
  let wakeEmitAcc = 0;

  const trackCount = 220;
  const trackPos = new Float32Array(trackCount * 3);
  for (let i = 0; i < trackCount; i++) {
    trackPos[i * 3 + 1] = -999;
  }
  const trackGeo = new THREE.BufferGeometry();
  trackGeo.setAttribute('position', new THREE.BufferAttribute(trackPos, 3));
  const trackMat = new THREE.PointsMaterial({
    color:
      mapId === 'moon'
        ? 0x334155
        : mapId === 'ocean'
        ? 0x082f49
        : mapId === 'meadow'
        ? 0x4a3520
        : mapId === 'christmas_forest'
        ? 0x94a3b8
        : 0x060910,
    map: softSpriteTex,
    size: 0.27,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const trackPoints = new THREE.Points(trackGeo, trackMat);
  trackPoints.frustumCulled = false;
  arenaGroup.add(trackPoints);
  let trackCursor = 0;
  let lastTrackX = 0;
  let lastTrackZ = 0;

  // =========================================================================
  // MULTI-ZONE CONTACT AMBIENT OCCLUSION FOOTPRINT (GROUNDING)
  // =========================================================================
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const sCtx = shadowCanvas.getContext('2d')!;

  // Soft outer ambient penumbra
  const outerGrad = sCtx.createRadialGradient(128, 128, 20, 128, 128, 118);
  outerGrad.addColorStop(0, 'rgba(0,0,0,0.48)');
  outerGrad.addColorStop(0.58, 'rgba(0,0,0,0.22)');
  outerGrad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = outerGrad;
  sCtx.fillRect(0, 0, 256, 256);

  // Underbody rectangular deck AO
  const bodyGrad = sCtx.createRadialGradient(128, 128, 12, 128, 128, 66);
  bodyGrad.addColorStop(0, 'rgba(0,0,0,0.68)');
  bodyGrad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = bodyGrad;
  sCtx.fillRect(72, 60, 112, 136);

  // Crisp left & right tire contact occlusion ovals
  [64, 192].forEach((wx) => {
    const tireGrad = sCtx.createRadialGradient(wx, 124, 4, wx, 124, 34);
    tireGrad.addColorStop(0, 'rgba(0,0,0,0.92)');
    tireGrad.addColorStop(0.55, 'rgba(0,0,0,0.55)');
    tireGrad.addColorStop(1, 'rgba(0,0,0,0)');
    sCtx.fillStyle = tireGrad;
    sCtx.beginPath();
    sCtx.ellipse(wx, 124, 24, 46, 0, 0, Math.PI * 2);
    sCtx.fill();
  });

  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.55, 2.75),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false, opacity: 0.85 })
  );
  shadowPlane.rotation.order = 'YXZ';
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.014, 0);
  arenaGroup.add(shadowPlane);

  const updateShadowPosition = (pos: THREE.Vector3, headingRad = 0) => {
    shadowPlane.position.set(pos.x, pos.y + 0.014, pos.z);
    shadowPlane.rotation.y = headingRad;
  };

  let elapsedTime = 0;
  let lightningTimer = 7.5;
  let lightningFlash = 0;
  let trafficActive = options?.dynamicTraffic ?? true;

  const setDynamicTrafficEnabled = (enabled: boolean) => {
    trafficActive = enabled;
    dynamicActors.forEach((a) => {
      a.group.visible = enabled;
      if (a.obstacleRef && !enabled) {
        a.obstacleRef.position.set(999, -50, 999);
      }
    });
  };
  setDynamicTrafficEnabled(trafficActive);

  const emitWheelWake = (
    leftWheelPos: THREE.Vector3,
    rightWheelPos: THREE.Vector3,
    headingRad: number,
    linearVel: number,
    tireSlipPercent: number,
    dt: number
  ) => {
    const absSpeed = Math.abs(linearVel);
    const wakeAttr = wakeGeo.attributes.position as THREE.BufferAttribute;

    // 1. Advance active wake particles with map-authentic gravity/buoyancy
    const gravY = mapId === 'ocean' ? 0.65 : mapId === 'moon' ? -0.42 : -2.6;
    let wakeDirty = false;
    for (let i = 0; i < wakeCount; i++) {
      if (wakeLife[i] > 0) {
        wakeLife[i] -= dt * (mapId === 'moon' ? 0.65 : 1.15);
        if (wakeLife[i] <= 0) {
          wakePos[i * 3 + 1] = -999;
        } else {
          wakeVel[i * 3 + 1] += gravY * dt;
          wakePos[i * 3] += wakeVel[i * 3] * dt;
          wakePos[i * 3 + 1] = Math.max(leftWheelPos.y + 0.03, wakePos[i * 3 + 1] + wakeVel[i * 3 + 1] * dt);
          wakePos[i * 3 + 2] += wakeVel[i * 3 + 2] * dt;
        }
        wakeDirty = true;
      }
    }

    // 2. Emit new plumes + tire tracks when moving or slipping
    if (absSpeed > 0.22 || tireSlipPercent > 28) {
      wakeEmitAcc += dt * (absSpeed * 18 + tireSlipPercent * 0.45);
      const fwdX = Math.sin(headingRad);
      const fwdZ = Math.cos(headingRad);
      const signDir = linearVel >= 0 ? -1 : 1;

      while (wakeEmitAcc >= 1.0) {
        wakeEmitAcc -= 1.0;
        const src = wakeCursor % 2 === 0 ? leftWheelPos : rightWheelPos;
        const idx = wakeCursor * 3;
        wakeCursor = (wakeCursor + 1) % wakeCount;

        const spreadA = (Math.random() - 0.5) * 0.65;
        const spreadB = (Math.random() - 0.5) * 0.65;
        wakePos[idx] = src.x + spreadA * 0.18;
        wakePos[idx + 1] = src.y + 0.05;
        wakePos[idx + 2] = src.z + spreadB * 0.18;

        const kick = 0.45 + absSpeed * 0.32;
        wakeVel[idx] = fwdX * signDir * kick + spreadA * 0.65;
        wakeVel[idx + 1] = (mapId === 'moon' ? 0.72 : 0.48) + Math.random() * 0.42;
        wakeVel[idx + 2] = fwdZ * signDir * kick + spreadB * 0.65;
        wakeLife[Math.floor(idx / 3)] = 1.0;
        wakeDirty = true;
      }

      const cx = (leftWheelPos.x + rightWheelPos.x) * 0.5;
      const cz = (leftWheelPos.z + rightWheelPos.z) * 0.5;
      const trackSpacing = tireSlipPercent >= 42 ? 0.14 : 0.24;
      if (Math.hypot(cx - lastTrackX, cz - lastTrackZ) >= trackSpacing) {
        lastTrackX = cx;
        lastTrackZ = cz;
        const trackAttr = trackGeo.attributes.position as THREE.BufferAttribute;
        const stamp = (posVec: THREE.Vector3) => {
          const tIdx = trackCursor * 3;
          trackCursor = (trackCursor + 1) % trackCount;
          const groundY = getTerrainElevationAt(posVec.x, posVec.z, headingRad, mapId).y;
          trackPos[tIdx] = posVec.x;
          trackPos[tIdx + 1] = groundY + 0.022;
          trackPos[tIdx + 2] = posVec.z;
        };
        stamp(leftWheelPos);
        stamp(rightWheelPos);
        trackAttr.needsUpdate = true;
      }
    }

    if (wakeDirty) {
      wakeAttr.needsUpdate = true;
    }
  };

  const updateEnvironment = (dt: number, robotPos?: THREE.Vector3) => {
    elapsedTime += dt;
    trafficLightLenses.forEach((tl) => {
      tl.timer = (tl.timer + dt) % 9.5;
      const t = tl.timer;
      (tl.red.material as THREE.MeshStandardMaterial).emissiveIntensity = t < 4 ? 1.15 : 0;
      (tl.green.material as THREE.MeshStandardMaterial).emissiveIntensity = t >= 4 && t < 8 ? 1.15 : 0;
      (tl.yellow.material as THREE.MeshStandardMaterial).emissiveIntensity = t >= 8 ? 1.15 : 0;
    });

    if (trafficActive) {
      dynamicActors.forEach((a) => a.updateMotion(elapsedTime, dt));
    }

    if (themedResult) {
      themedResult.updateThemed(elapsedTime, dt);
    }

    if (lightningFlash > 0) {
      lightningFlash = Math.max(0, lightningFlash - dt * 4.5);
    }

    const rx = robotPos?.x ?? 0;
    const rz = robotPos?.z ?? 0;
    if (currentWeather === 'rain') {
      rainPoints.position.set(rx, 0, rz);
      const pos = rainGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < rainCount; i++) {
        let y = pos.getY(i) - dt * 22;
        if (y < 0) y = 18;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;

      if (mapId !== 'moon' && mapId !== 'ocean') {
        lightningTimer -= dt;
        if (lightningTimer <= 0) {
          lightningFlash = 1.0;
          lightningTimer = 9 + seededRand(elapsedTime * 3.1) * 7;
        }
      }

      if (graphics5DEnabled) {
        for (let i = 0; i < ripplePool.length; i++) {
          const rp = ripplePool[i];
          rp.phase = (rp.phase + dt * 1.8) % 1.0;
          const px = rx + rp.ox;
          const pz = rz + rp.oz;
          const py = getTerrainElevationAt(px, pz, 0, mapId).y + 0.03;
          rp.mesh.visible = true;
          rp.mesh.position.set(px, py, pz);
          const sc = 0.4 + rp.phase * 1.9;
          rp.mesh.scale.set(sc, 1, sc);
          rp.mat.opacity = (1 - rp.phase) * 0.42;
        }
      } else {
        ripplePool.forEach((rp) => {
          rp.mesh.visible = false;
        });
      }
    } else if (currentWeather === 'wind_dust') {
      ripplePool.forEach((rp) => {
        rp.mesh.visible = false;
      });
      dustPoints.position.set(rx, 0, rz);
      const pos = dustGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < dustCount; i++) {
        let x = pos.getX(i) + dt * 5.2;
        if (x > 24) x = -24;
        pos.setX(i, x);
      }
      pos.needsUpdate = true;
    } else if (currentWeather === 'dense_fog') {
      ripplePool.forEach((rp) => {
        rp.mesh.visible = false;
      });
      fogWispPoints.position.set(rx, 0, rz);
      const pos = fogWispGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < fogWispCount; i++) {
        let x = pos.getX(i) + dt * 0.85;
        if (x > 19) x = -19;
        pos.setX(i, x);
      }
      pos.needsUpdate = true;
    } else if (currentWeather === 'snow') {
      ripplePool.forEach((rp) => {
        rp.mesh.visible = false;
      });
      snowWeatherPoints.position.set(rx, 0, rz);
      const pos = snowWeatherGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < snowWeatherCount; i++) {
        let y = pos.getY(i) - dt * 2.9;
        if (y < 0.05) y = 16;
        const swayX = pos.getX(i) + Math.sin(elapsedTime * 1.4 + i) * dt * 0.65;
        pos.setY(i, y);
        pos.setX(i, swayX > 22 ? -22 : swayX < -22 ? 22 : swayX);
      }
      pos.needsUpdate = true;
    } else if (currentWeather === 'cyclone') {
      ripplePool.forEach((rp) => {
        rp.mesh.visible = false;
      });
      cyclonePoints.position.set(rx, 0, rz);
      const pos = cycloneGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < cycloneCount; i++) {
        const r = cycloneMeta[i * 2];
        const baseAng = cycloneMeta[i * 2 + 1];
        const swirlSpeed = 3.2 + (18.0 - r) * 0.16;
        const ang = baseAng + elapsedTime * swirlSpeed;
        let y = pos.getY(i) + dt * 2.4;
        if (y > 9.8) y = 0.25;
        pos.setX(i, Math.cos(ang) * r);
        pos.setY(i, y);
        pos.setZ(i, Math.sin(ang) * r);
      }
      pos.needsUpdate = true;
    } else {
      ripplePool.forEach((rp) => {
        rp.mesh.visible = false;
      });
      if (graphics5DEnabled) {
        motesPoints.position.set(rx, 0, rz);
        const pos = moteGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < moteCount; i++) {
          let y = pos.getY(i) + dt * 0.35;
          if (y > 6.5) y = 0.35;
          const x = pos.getX(i) + Math.sin(elapsedTime * 0.7 + i) * dt * 0.14;
          pos.setY(i, y);
          pos.setX(i, x > 16 ? -16 : x < -16 ? 16 : x);
        }
        pos.needsUpdate = true;
      }
    }
  };

  const getLightningFlash = () => lightningFlash;

  let baseFogDensity = (scene.fog as THREE.FogExp2 | null)?.density ?? 0.0044;

  const syncSurfaceAnd5DEffects = () => {
    motesPoints.visible = graphics5DEnabled && currentWeather === 'clear';
    if (!graphics5DEnabled || currentWeather !== 'rain') {
      ripplePool.forEach((rp) => {
        rp.mesh.visible = false;
      });
    }
    streetLampCones.forEach((c) => {
      c.visible = graphics5DEnabled && activeTheme !== 'daylight_city';
    });
    themedResult?.setGraphics5DEnabled?.(graphics5DEnabled);

    if (scene.fog && 'density' in scene.fog) {
      const fogMult = compute5DWeatherPhysics(currentWeather).fogDensityMultiplier;
      (scene.fog as THREE.FogExp2).density = baseFogDensity * fogMult;
    }

    if (floorMatRef) {
      const dryRoughness =
        mapId === 'moon'
          ? 0.94
          : mapId === 'ocean'
          ? 0.78
          : mapId === 'meadow'
          ? 0.92
          : mapId === 'racetrack'
          ? 0.62
          : mapId === 'christmas_forest'
          ? 0.84
          : 0.88;
      const dryMetalness = mapId === 'ocean' ? 0.1 : mapId === 'racetrack' ? 0.08 : 0.05;
      if (currentWeather === 'rain') {
        floorMatRef.roughness = graphics5DEnabled ? 0.15 : 0.22;
        floorMatRef.envMapIntensity = graphics5DEnabled ? 0.88 : 0.58;
        floorMatRef.metalness = graphics5DEnabled ? 0.16 : dryMetalness;
      } else if (currentWeather === 'dense_fog') {
        floorMatRef.roughness = Math.min(dryRoughness, 0.34);
        floorMatRef.envMapIntensity = graphics5DEnabled ? 0.45 : 0.24;
        floorMatRef.metalness = dryMetalness;
      } else if (currentWeather === 'snow') {
        floorMatRef.roughness = Math.min(dryRoughness, 0.46);
        floorMatRef.envMapIntensity = graphics5DEnabled ? 0.36 : 0.2;
        floorMatRef.metalness = dryMetalness;
      } else {
        floorMatRef.roughness = dryRoughness;
        floorMatRef.envMapIntensity = graphics5DEnabled ? 0.24 : 0.14;
        floorMatRef.metalness = dryMetalness;
      }
    }
  };

  const setWeather = (weather: WeatherType) => {
    currentWeather = weather;
    rainPoints.visible = weather === 'rain';
    dustPoints.visible = weather === 'wind_dust';
    fogWispPoints.visible = weather === 'dense_fog';
    snowWeatherPoints.visible = weather === 'snow';
    cyclonePoints.visible = weather === 'cyclone';
    if (weather === 'rain') {
      wakeMat.color.setHex(mapId === 'ocean' ? 0x67e8f9 : 0xbae6fd);
      trackMat.opacity = 0.72;
    } else if (weather === 'snow') {
      wakeMat.color.setHex(0xf8fafc);
      trackMat.opacity = 0.68;
    } else if (weather === 'dense_fog') {
      wakeMat.color.setHex(0xcbd5e1);
      trackMat.opacity = 0.62;
    } else if (weather === 'cyclone') {
      wakeMat.color.setHex(0xfde68a);
      trackMat.opacity = 0.58;
    } else {
      wakeMat.color.setHex(
        mapId === 'moon'
          ? 0xcbd5e1
          : mapId === 'ocean'
          ? 0x67e8f9
          : mapId === 'meadow'
          ? 0x84cc16
          : mapId === 'christmas_forest'
          ? 0xf8fafc
          : mapId === 'racetrack'
          ? 0x64748b
          : 0x94a3b8
      );
      trackMat.opacity = 0.54;
    }
    syncSurfaceAnd5DEffects();
  };

  const setTheme = (theme: EnvironmentTheme) => {
    activeTheme = theme;
    if (themedResult) {
      themedResult.applyTheme(theme);
      baseFogDensity = (scene.fog as THREE.FogExp2 | null)?.density ?? baseFogDensity;
      syncSurfaceAnd5DEffects();
      return;
    }
    if (theme === 'night_drive') {
      scene.background = new THREE.Color(0x030712);
      scene.fog = new THREE.FogExp2(0x030712, 0.0052);
      outerApronMatRef.color.setHex(0x040711);
      originalSkyDome?.setPalette('#01030a', '#050b1c', '#0b152a', 0.92);
      streetLightList.forEach((l) => (l.intensity = 3.8));
    } else if (theme === 'daylight_city') {
      scene.background = new THREE.Color(0x7dd3fc);
      scene.fog = new THREE.FogExp2(0xa5d8ff, 0.0026);
      outerApronMatRef.color.setHex(0x1e293b);
      originalSkyDome?.setPalette('#0369a1', '#38bdf8', '#bae6fd', 0);
      streetLightList.forEach((l) => (l.intensity = 0.4));
    } else if (theme === 'golden_sunset') {
      scene.background = new THREE.Color(0x4a2433);
      scene.fog = new THREE.FogExp2(0x5b2838, 0.0038);
      outerApronMatRef.color.setHex(0x2a1420);
      originalSkyDome?.setPalette('#1e1b4b', '#9d174d', '#fb923c', 0.22);
      streetLightList.forEach((l) => (l.intensity = 2.4));
    } else {
      scene.background = new THREE.Color(0x0a0f1d);
      scene.fog = new THREE.FogExp2(0x0e172c, 0.0044);
      outerApronMatRef.color.setHex(0x0b101b);
      originalSkyDome?.setPalette('#050914', '#0e1b33', '#172540', 0.48);
      streetLightList.forEach((l) => (l.intensity = 2.0));
    }
    baseFogDensity = (scene.fog as THREE.FogExp2 | null)?.density ?? baseFogDensity;
    syncSurfaceAnd5DEffects();
  };

  const setGraphics5DEnabled = (enabled: boolean) => {
    graphics5DEnabled = enabled;
    syncSurfaceAnd5DEffects();
  };

  setTheme(options?.theme ?? 'cyber_lab');
  setWeather(currentWeather);

  const getDynamicActorBlips = (): DynamicActorRadarBlip[] => {
    if (!trafficActive) return [];
    return dynamicActors.map((a) => ({
      id: a.id,
      label: a.label,
      x: parseFloat(a.group.position.x.toFixed(1)),
      z: parseFloat(a.group.position.z.toFixed(1)),
      color: a.color,
    }));
  };

  const disposeArena = () => {
    scene.remove(arenaGroup);
    clearGroupAndDispose(arenaGroup);
  };

  return {
    obstacles,
    shadowPlane,
    updateShadowPosition,
    updateEnvironment,
    emitWheelWake,
    getLightningFlash,
    setTheme,
    setWeather,
    setDynamicTrafficEnabled,
    setGraphics5DEnabled,
    getDynamicActorBlips,
    disposeArena,
    arenaSize: ARENA_HALF_SIZE * 2,
    mapId,
  };
}
