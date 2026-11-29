/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SimulationMapId, SimulationMapInfo, WeatherType } from '../types/jetbot';

export const ARENA_HALF_SIZE = 100.0; // 200m x 200m expanded proving ground
export const ARENA_SAFE_BOUND = 98.2;

export const SIMULATION_MAPS: SimulationMapInfo[] = [
  {
    id: 'original',
    shortName: 'Map Gốc',
    nameVi: 'Map Gốc — Đô Thị & Đua CMU 200m',
    tag: 'SA HÌNH 5D',
    subtitle: 'Đại lộ 200m, Trạm Sạc EV, Cảng Cần Cẩu AGV, Đường Đua & Mê Cung SLAM',
    gravityLabel: '1.00 G',
    accentColor: '#10b981',
  },
  {
    id: 'moon',
    shortName: '1. Mặt Trăng',
    nameVi: 'Map 1 — Căn Cứ Mặt Trăng',
    tag: 'LUNAR 0.16G',
    subtitle: 'Bề mặt hố thiên thạch, trọng lực thấp 0.16G, trạm Apollo & bầu trời sao',
    gravityLabel: '0.16 G',
    accentColor: '#94a3b8',
  },
  {
    id: 'ocean',
    shortName: '2. Đáy Biển',
    nameVi: 'Map 2 — Vực Thẳm Đáy Biển',
    tag: 'ABYSSAL 40M',
    subtitle: 'San hô phát quang, tảo biển, bọt khí, tàu ngầm & dòng nước áp suất cao',
    gravityLabel: 'Áp suất 40m',
    accentColor: '#06b6d4',
  },
  {
    id: 'meadow',
    shortName: '3. Thảo Nguyên',
    nameVi: 'Map 3 — Thảo Nguyên Xanh',
    tag: 'MEADOW 5D',
    subtitle: 'Đồng cỏ xanh mướt, đồi thoai thoải, cối xay gió, hoa dại & bầu trời nắng',
    gravityLabel: '1.00 G',
    accentColor: '#84cc16',
  },
  {
    id: 'racetrack',
    shortName: '4. Đường Đua',
    nameVi: 'Map 4 — Trường Đua Grand Prix 5D',
    tag: 'GRAND PRIX 5D',
    subtitle: 'Đường đua F1 nhựa đường bám cao, gờ kerb đỏ-trắng, cổng LED, khán đài & xe đua AI 4D',
    gravityLabel: '1.00 G',
    accentColor: '#f43f5e',
  },
  {
    id: 'christmas_forest',
    shortName: '5. Giáng Sinh',
    nameVi: 'Map 5 — Rừng Thông Giáng Sinh 5D',
    tag: 'WINTER 5D',
    subtitle: 'Rừng thông tuyết phủ, cabin gỗ ấm áp, tuần lộc Santa 4D & hiệu ứng tuyết rơi 5D',
    gravityLabel: '1.00 G',
    accentColor: '#ef4444',
  },
];

export interface ElevationRampSpec {
  id: string;
  label: string;
  centerX: number;
  centerZ: number;
  halfWidth: number;
  halfLength: number;
  peakHeight: number;
  axis: 'x' | 'z'; // direction of travel up/down the ramp
}

export const ELEVATION_RAMPS: ElevationRampSpec[] = [
  {
    id: 'north_ramp',
    label: 'Cầu Dốc Kiểm Tra Độ Dốc Bắc (North Calibration Ramp)',
    centerX: 0,
    centerZ: 22.0,
    halfWidth: 2.3,
    halfLength: 5.0,
    peakHeight: 0.42,
    axis: 'z',
  },
  {
    id: 'west_ramp',
    label: 'Gờ Dốc Hấp Thụ Xung Lực Tây (West Suspension Bridge)',
    centerX: -22.0,
    centerZ: 0,
    halfWidth: 5.0,
    halfLength: 2.3,
    peakHeight: 0.36,
    axis: 'x',
  },
  {
    id: 'race_crest',
    label: 'Đồi Tốc Độ Đường Đua CMU (East Track Crest)',
    centerX: 48.0,
    centerZ: -30.0,
    halfWidth: 2.4,
    halfLength: 5.2,
    peakHeight: 0.38,
    axis: 'z',
  },
  {
    id: 'south_bridge',
    label: 'Cầu Vượt Đại Lộ Nam 200m (South Avenue Overpass)',
    centerX: 0,
    centerZ: 62.0,
    halfWidth: 3.0,
    halfLength: 6.5,
    peakHeight: 0.56,
    axis: 'z',
  },
  {
    id: 'east_boulevard_ramp',
    label: 'Cầu Dốc Đại Lộ Đông 200m (East Boulevard Ramp)',
    centerX: 62.0,
    centerZ: 0,
    halfWidth: 6.5,
    halfLength: 3.0,
    peakHeight: 0.48,
    axis: 'x',
  },
];

export interface MoonCraterSpec {
  x: number;
  z: number;
  r: number;
}

export const MOON_CRATER_SPOTS: MoonCraterSpec[] = [
  { x: 24, z: 24, r: 4.5 },
  { x: -25, z: -24, r: 5.2 },
  { x: -42, z: -8, r: 3.8 },
  { x: 44, z: 12, r: 4.0 },
  { x: -12, z: -42, r: 4.4 },
  { x: 14, z: 42, r: 3.6 },
  { x: 74, z: 54, r: 6.2 },
  { x: -74, z: 16, r: 5.8 },
  { x: 12, z: -76, r: 6.0 },
  { x: -22, z: 76, r: 5.4 },
];

export const ORIGINAL_OFFROAD_ZONE = {
  minX: 13.5,
  maxX: 28.5,
  minZ: 13.5,
  maxZ: 27.5,
} as const;

export const MEADOW_BRIDGE_SPEC = {
  centerX: 0,
  centerZ: 52,
  halfWidth: 3.2,
  halfLength: 8.2,
  peakHeight: 0.64,
} as const;

export interface TerrainSurfaceSample {
  y: number;
  onRampId: string | null;
  surfaceType: string;
  terrainLabelVi: string;
  localGripFactor: number;
  localSpeedFactor: number;
  localRoughness: number;
}

export interface TerrainElevationResult extends TerrainSurfaceSample {
  pitchRad: number;
  rollRad: number;
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function distToEllipseNorm(x: number, z: number, cx: number, cz: number, rx: number, rz: number): number {
  return Math.hypot((x - cx) / rx, (z - cz) / rz);
}

function sampleRawTerrainAndSurface(x: number, z: number, mapId: SimulationMapId): TerrainSurfaceSample {
  if (mapId === 'original') {
    let y = 0;
    let onRampId: string | null = null;
    let surfaceType = 'urban_asphalt';
    let terrainLabelVi = 'Mặt Đường Nhựa Đô Thị';
    let localGripFactor = 1.0;
    let localSpeedFactor = 1.0;
    let localRoughness = 0.0028;

    // 1. 3D Calibration Ramps & Overpasses
    for (const r of ELEVATION_RAMPS) {
      const dx = x - r.centerX;
      const dz = z - r.centerZ;
      if (Math.abs(dx) <= r.halfWidth && Math.abs(dz) <= r.halfLength) {
        const along = r.axis === 'z' ? dz : dx;
        const halfSpan = r.axis === 'z' ? r.halfLength : r.halfWidth;
        const t = along / halfSpan;
        const phase = (t + 1) * Math.PI * 0.5;
        const h = Math.sin(phase);
        const val = r.peakHeight * h * h;
        if (val > y) {
          y = val;
          onRampId = r.id;
          surfaceType = 'ramp_deck';
          terrainLabelVi = 'Cầu Dốc Thử Nghiệm 3D';
          localGripFactor = 0.97;
          localRoughness = 0.0024;
        }
      }
    }

    // 2. Urban Boulevard Speed Bumps (South & East test strips)
    const onSouthBumps = Math.abs(x) <= 3.6 && z >= 35.5 && z <= 46.5;
    const onEastBumps = Math.abs(z) <= 3.6 && x >= 35.5 && x <= 46.5;
    if (!onRampId && (onSouthBumps || onEastBumps)) {
      const coord = onSouthBumps ? z : x;
      let bumpH = 0;
      for (const center of [38.0, 41.0, 44.0]) {
        const d = Math.abs(coord - center);
        if (d < 0.72) {
          const h = Math.cos((d / 0.72) * (Math.PI * 0.5));
          bumpH = Math.max(bumpH, 0.14 * h * h);
        }
      }
      if (bumpH > y) y = bumpH;
      onRampId = onSouthBumps ? 'south_speed_bumps' : 'east_speed_bumps';
      surfaceType = 'speed_bumps';
      terrainLabelVi = 'Gờ Giảm Tốc Đô Thị';
      localGripFactor = 0.92;
      localSpeedFactor = 0.94;
      localRoughness = 0.0095;
    }

    // 3. Gravel & Cobble Off-Road Suspension Test Pad (SE inner quadrant)
    if (
      !onRampId &&
      x >= ORIGINAL_OFFROAD_ZONE.minX &&
      x <= ORIGINAL_OFFROAD_ZONE.maxX &&
      z >= ORIGINAL_OFFROAD_ZONE.minZ &&
      z <= ORIGINAL_OFFROAD_ZONE.maxZ
    ) {
      const featherX = Math.min(
        smoothstep01(ORIGINAL_OFFROAD_ZONE.minX, ORIGINAL_OFFROAD_ZONE.minX + 1.4, x),
        smoothstep01(ORIGINAL_OFFROAD_ZONE.maxX, ORIGINAL_OFFROAD_ZONE.maxX - 1.4, x)
      );
      const featherZ = Math.min(
        smoothstep01(ORIGINAL_OFFROAD_ZONE.minZ, ORIGINAL_OFFROAD_ZONE.minZ + 1.4, z),
        smoothstep01(ORIGINAL_OFFROAD_ZONE.maxZ, ORIGINAL_OFFROAD_ZONE.maxZ - 1.4, z)
      );
      const mask = featherX * featherZ;
      const mogul = 0.5 + 0.5 * Math.sin(x * 1.45) * Math.cos(z * 1.35);
      y = Math.max(y, mask * (0.04 + 0.13 * mogul));
      onRampId = 'offroad_gravel_pad';
      surfaceType = 'gravel_offroad';
      terrainLabelVi = 'Đường Sỏi Off-Road';
      localGripFactor = 0.79;
      localSpeedFactor = 0.87;
      localRoughness = 0.0135;
    } else if (!onRampId) {
      // 4. High-Grip Racing Oval vs Cobblestone Plaza
      const trackEllipse = distToEllipseNorm(x, z, 30, -30, 18, 13);
      const centerR = Math.hypot(x, z);
      if (Math.abs(trackEllipse - 1.0) <= 0.18) {
        surfaceType = 'race_asphalt';
        terrainLabelVi = 'Nhựa Đua Bám Cao CMU';
        localGripFactor = 1.05;
        localSpeedFactor = 1.04;
        localRoughness = 0.0018;
      } else if (centerR >= 9.2 && centerR <= 16.5) {
        surfaceType = 'cobblestone_plaza';
        terrainLabelVi = 'Quảng Trường Đá Cuội';
        localGripFactor = 0.94;
        localRoughness = 0.0052;
      }
    }

    return {
      y,
      onRampId,
      surfaceType,
      terrainLabelVi,
      localGripFactor,
      localSpeedFactor,
      localRoughness,
    };
  }

  const dist = Math.hypot(x, z);
  const spawnBlend = smoothstep01(8.2, 16.5, dist);

  // MAP 1: MOON (Crater rims + recessed bowls + lunar basalt ridges + Apollo pad)
  if (mapId === 'moon') {
    if (dist <= 8.2) {
      return {
        y: 0,
        onRampId: null,
        surfaceType: 'lunar_pad',
        terrainLabelVi: 'Bãi Đáp Titan Apollo',
        localGripFactor: 1.05,
        localSpeedFactor: 1.02,
        localRoughness: 0.002,
      };
    }

    const baseRegolith =
      spawnBlend * (0.28 * (1 + Math.sin(x * 0.075) * Math.cos(z * 0.075)) * 0.5);
    const ridgeWave = Math.max(0, 1 - Math.abs(Math.sin(x * 0.055 + z * 0.042)));
    const basaltRidge = smoothstep01(28, 52, dist) * 0.44 * ridgeWave * ridgeWave;

    let craterDelta = 0;
    let inCrater = false;
    for (const c of MOON_CRATER_SPOTS) {
      const d = Math.hypot(x - c.x, z - c.z);
      if (d < c.r * 1.65) {
        const normD = d / c.r;
        const rimBump = 0.42 * Math.exp(-Math.pow((normD - 1.02) / 0.24, 2));
        const bowlDip = -0.22 * Math.exp(-Math.pow(normD / 0.62, 2));
        craterDelta += rimBump + bowlDip;
        if (normD < 1.28) inCrater = true;
      }
    }

    const y = Math.max(0.02, baseRegolith + basaltRidge + spawnBlend * craterDelta);
    if (inCrater) {
      return {
        y,
        onRampId: 'moon_crater',
        surfaceType: 'lunar_crater',
        terrainLabelVi: 'Hố Thiên Thạch Mịn',
        localGripFactor: 0.69,
        localSpeedFactor: 0.86,
        localRoughness: 0.0115,
      };
    }
    if (basaltRidge > 0.24) {
      return {
        y,
        onRampId: 'moon_basalt_ridge',
        surfaceType: 'basalt_ridge',
        terrainLabelVi: 'Sống Núi Đá Bazan',
        localGripFactor: 0.88,
        localSpeedFactor: 0.94,
        localRoughness: 0.009,
      };
    }
    return {
      y,
      onRampId: y > 0.16 ? 'moon_relief' : null,
      surfaceType: 'lunar_regolith',
      terrainLabelVi: 'Đất Bụi Mặt Trăng',
      localGripFactor: 0.78,
      localSpeedFactor: 0.92,
      localRoughness: 0.0065,
    };
  }

  // MAP 2: OCEAN (Abyssal deep trench + Coral reef plateaus + Submarine sand dunes)
  if (mapId === 'ocean') {
    if (dist <= 8.2) {
      return {
        y: 0,
        onRampId: null,
        surfaceType: 'aqua_pad',
        terrainLabelVi: 'Sàn Thép Trạm Aqua-40m',
        localGripFactor: 1.0,
        localSpeedFactor: 1.0,
        localRoughness: 0.0022,
      };
    }

    // Directional sandbar ripples
    const dunePhase = x * 0.11 + z * 0.055 + Math.sin(z * 0.04) * 1.4;
    const sandDune = spawnBlend * 0.28 * (0.55 + 0.45 * Math.sin(dunePhase));

    // Elevated Coral Reef Plateaus (East-South & West-North)
    const eastReefMask = 1 - smoothstep01(10.5, 17.5, Math.hypot(x - 42, z - 20));
    const westReefMask = 1 - smoothstep01(10.0, 16.5, Math.hypot(x + 44, z + 22));
    const reefPlateau = Math.max(eastReefMask, westReefMask) * 0.56;

    // Deep winding Abyssal Ocean Trench across Z ~ 38
    const trenchZ = 38 + Math.sin(x * 0.045) * 9.0;
    const distToTrench = Math.abs(z - trenchZ);
    const trenchDepth = -0.72 * Math.exp(-Math.pow(distToTrench / 5.2, 2)) * smoothstep01(12, 22, dist);

    const y = sandDune + reefPlateau + trenchDepth;
    if (trenchDepth < -0.22) {
      return {
        y,
        onRampId: 'ocean_abyssal_trench',
        surfaceType: 'abyssal_trench',
        terrainLabelVi: 'Rãnh Vực Thẳm Sâu',
        localGripFactor: 0.73,
        localSpeedFactor: 0.82,
        localRoughness: 0.006,
      };
    }
    if (reefPlateau > 0.22) {
      return {
        y,
        onRampId: 'ocean_coral_plateau',
        surfaceType: 'coral_plateau',
        terrainLabelVi: 'Thềm Đá Rạn San Hô',
        localGripFactor: 0.89,
        localSpeedFactor: 0.92,
        localRoughness: 0.0058,
      };
    }
    return {
      y,
      onRampId: y > 0.16 ? 'ocean_sand_dunes' : null,
      surfaceType: 'seabed_sand',
      terrainLabelVi: 'Cồn Cát Đáy Biển',
      localGripFactor: 0.81,
      localSpeedFactor: 0.9,
      localRoughness: 0.0036,
    };
  }

  // MAP 3: MEADOW (Rolling hills + recessed crystal creek ford + arched wooden bridge + cobblestone courtyard)
  if (mapId === 'meadow') {
    if (dist <= 7.8) {
      return {
        y: 0,
        onRampId: null,
        surfaceType: 'meadow_courtyard',
        terrainLabelVi: 'Sân Đá Thảo Nguyên',
        localGripFactor: 1.0,
        localSpeedFactor: 1.0,
        localRoughness: 0.0028,
      };
    }

    // Arched Wooden Bridge spanning the Creek at (0, 52)
    const bdx = Math.abs(x - MEADOW_BRIDGE_SPEC.centerX);
    const bdz = z - MEADOW_BRIDGE_SPEC.centerZ;
    if (bdx <= MEADOW_BRIDGE_SPEC.halfWidth && Math.abs(bdz) <= MEADOW_BRIDGE_SPEC.halfLength) {
      const t = bdz / MEADOW_BRIDGE_SPEC.halfLength;
      const phase = (t + 1) * Math.PI * 0.5;
      const h = Math.sin(phase);
      return {
        y: MEADOW_BRIDGE_SPEC.peakHeight * h * h,
        onRampId: 'meadow_timber_bridge',
        surfaceType: 'timber_bridge',
        terrainLabelVi: 'Cầu Gỗ Bắc Qua Suối',
        localGripFactor: 0.95,
        localSpeedFactor: 1.0,
        localRoughness: 0.0034,
      };
    }

    // Rolling pastoral hills
    const hills =
      spawnBlend *
      (0.46 * (0.5 + 0.5 * Math.sin(x * 0.064) * Math.cos(z * 0.064)) +
        smoothstep01(24, 58, dist) * 0.42 * (0.5 + 0.5 * Math.sin(x * 0.038 - z * 0.042)));

    // Crystal Creek channel matching ThemedMapBuilders creek curve (z = 52 + sin(x * 0.05) * 10)
    const creekZ = 52 + Math.sin(x * 0.05) * 10;
    const distCreek = Math.abs(z - creekZ);
    const creekDip = -0.58 * Math.exp(-Math.pow(distCreek / 2.8, 2));
    const y = hills + creekDip;

    if (distCreek <= 3.1) {
      return {
        y,
        onRampId: 'meadow_creek_ford',
        surfaceType: 'creek_ford',
        terrainLabelVi: 'Lòng Suối Đá Cuội',
        localGripFactor: 0.67,
        localSpeedFactor: 0.76,
        localRoughness: 0.0078,
      };
    }
    if (hills > 0.42) {
      return {
        y,
        onRampId: 'meadow_grass_hills',
        surfaceType: 'grass_hills',
        terrainLabelVi: 'Đồi Cỏ Thảo Nguyên',
        localGripFactor: 0.89,
        localSpeedFactor: 0.95,
        localRoughness: 0.0056,
      };
    }
    return {
      y,
      onRampId: y > 0.18 ? 'meadow_relief' : null,
      surfaceType: 'wildflower_meadow',
      terrainLabelVi: 'Đồng Cỏ Hoa Dại',
      localGripFactor: 0.92,
      localSpeedFactor: 0.97,
      localRoughness: 0.0048,
    };
  }

  // MAP 4: RACETRACK (Superelevated banked F1 oval corners + speed crest + gravel runoff trap + F1 paddock)
  if (mapId === 'racetrack') {
    if (Math.abs(x) <= 13.5 && Math.abs(z) <= 13.5) {
      return {
        y: 0,
        onRampId: null,
        surfaceType: 'f1_paddock',
        terrainLabelVi: 'Bãi Xuất Phát F1 Paddock',
        localGripFactor: 1.06,
        localSpeedFactor: 1.04,
        localRoughness: 0.0014,
      };
    }

    // Outer 200m Grand Prix oval (rx = 74, rz = 62) with authentic banked outer rim!
    const uOuter = distToEllipseNorm(x, z, 0, 0, 74, 62);
    const bankRise = smoothstep01(0.90, 1.07, uOuter);
    const bankOuterFall = 1 - smoothstep01(1.08, 1.15, uOuter);
    // Bank highest in turns (when |x| is large along hairpins, moderate on straights)
    const turnIntensity = 0.45 + 0.55 * Math.pow(Math.abs(x) / Math.max(1, Math.hypot(x, z)), 1.4);
    const bankedOvalHeight = bankRise * bankOuterFall * 0.78 * turnIntensity;

    // Speed crest on Northeast technical oval straight (30, -30)
    const crestDist = Math.hypot(x - 48, z + 30);
    const techCrest = crestDist < 7.5 ? 0.34 * Math.exp(-Math.pow(crestDist / 3.8, 2)) : 0;

    // Gentle infield undulations
    const infieldWave =
      uOuter < 0.85
        ? spawnBlend * 0.2 * (0.5 + 0.5 * Math.sin(x * 0.065) * Math.cos(z * 0.065))
        : 0;

    const y = bankedOvalHeight + techCrest + infieldWave;
    if (Math.abs(uOuter - 1.0) <= 0.11) {
      return {
        y,
        onRampId: bankedOvalHeight > 0.18 ? 'racetrack_banked_corner' : null,
        surfaceType: 'banked_asphalt',
        terrainLabelVi: bankedOvalHeight > 0.22 ? 'Cua Nghiêng Grand Prix' : 'Đường Đua Nhựa GP',
        localGripFactor: 1.12,
        localSpeedFactor: 1.08,
        localRoughness: 0.0014,
      };
    }
    if (uOuter > 1.12 && uOuter < 1.32) {
      return {
        y,
        onRampId: 'racetrack_gravel_trap',
        surfaceType: 'gravel_trap',
        terrainLabelVi: 'Bẫy Sỏi Giảm Tốc F1',
        localGripFactor: 0.64,
        localSpeedFactor: 0.74,
        localRoughness: 0.0145,
      };
    }
    const uTech = distToEllipseNorm(x, z, 30, -30, 18, 13);
    if (Math.abs(uTech - 1.0) <= 0.22) {
      return {
        y,
        onRampId: techCrest > 0.12 ? 'racetrack_tech_crest' : null,
        surfaceType: 'tech_asphalt',
        terrainLabelVi: 'Đường Đua Kỹ Thuật',
        localGripFactor: 1.06,
        localSpeedFactor: 1.04,
        localRoughness: 0.0018,
      };
    }
    return {
      y,
      onRampId: y > 0.16 ? 'racetrack_infield' : null,
      surfaceType: 'track_turf',
      terrainLabelVi: 'Thảm Cỏ Trường Đua',
      localGripFactor: 0.86,
      localSpeedFactor: 0.92,
      localRoughness: 0.0052,
    };
  }

  // MAP 5: CHRISTMAS FOREST (Frozen ice pond + snowdrifts + sled slope + cobblestone winter square)
  if (dist <= 6.5) {
    return {
      y: 0,
      onRampId: null,
      surfaceType: 'winter_cobble',
      terrainLabelVi: 'Quảng Trường Tuyết',
      localGripFactor: 0.96,
      localSpeedFactor: 1.0,
      localRoughness: 0.003,
    };
  }

  // Frozen Ice Pond centered at (-30, -24) radius 7.4m
  const pondDist = Math.hypot(x + 30, z + 24);
  if (pondDist <= 8.4) {
    const pondMask = 1 - smoothstep01(5.8, 8.4, pondDist);
    // Keep pond floor subtly recessed and glassy flat
    const baseSnow = spawnBlend * 0.26;
    const y = Math.max(0.02, baseSnow * (1 - pondMask * 0.65));
    if (pondDist <= 7.2) {
      return {
        y,
        onRampId: 'christmas_ice_pond',
        surfaceType: 'frozen_ice',
        terrainLabelVi: 'Hồ Băng Trơn Trượt',
        localGripFactor: 0.42,
        localSpeedFactor: 0.96,
        localRoughness: 0.0012,
      };
    }
  }

  // Alpine snow drifts + gentle sled hill at North clearing (0, -34)
  const driftHills =
    spawnBlend *
    (0.42 * (0.5 + 0.5 * Math.sin(x * 0.072) * Math.cos(z * 0.072)) +
      smoothstep01(28, 60, dist) * 0.46 * (0.5 + 0.5 * Math.cos(x * 0.048 + z * 0.04)));
  const sledDist = Math.hypot(x, z + 34);
  const sledHill = sledDist < 12.0 ? 0.52 * Math.exp(-Math.pow(sledDist / 6.2, 2)) : 0;
  const y = driftHills + sledHill;

  if (sledHill > 0.2) {
    return {
      y,
      onRampId: 'christmas_sled_hill',
      surfaceType: 'sled_slope',
      terrainLabelVi: 'Dốc Trượt Tuyết 5D',
      localGripFactor: 0.66,
      localSpeedFactor: 0.92,
      localRoughness: 0.0068,
    };
  }
  if (y > 0.38) {
    return {
      y,
      onRampId: 'christmas_snow_drift',
      surfaceType: 'deep_snow_drift',
      terrainLabelVi: 'Đụn Tuyết Xốp Dày',
      localGripFactor: 0.71,
      localSpeedFactor: 0.83,
      localRoughness: 0.0095,
    };
  }
  return {
    y,
    onRampId: y > 0.16 ? 'christmas_snow_trail' : null,
    surfaceType: 'packed_snow',
    terrainLabelVi: 'Đường Tuyết Nén',
    localGripFactor: 0.85,
    localSpeedFactor: 0.94,
    localRoughness: 0.0046,
  };
}

/**
 * Computes exact ground height Y, pitch/roll angles, and local terrain surface physics
 * at any arena coordinate (x, z) for the active map world.
 */
export function getTerrainElevationAt(
  x: number,
  z: number,
  headingRad = 0,
  mapId: SimulationMapId = 'original'
): TerrainElevationResult {
  const center = sampleRawTerrainAndSurface(x, z, mapId);
  const eps = 0.08;
  const yXp = sampleRawTerrainAndSurface(x + eps, z, mapId).y;
  const yXm = sampleRawTerrainAndSurface(x - eps, z, mapId).y;
  const yZp = sampleRawTerrainAndSurface(x, z + eps, mapId).y;
  const yZm = sampleRawTerrainAndSurface(x, z - eps, mapId).y;

  const gradX = (yXp - yXm) / (2 * eps);
  const gradZ = (yZp - yZm) / (2 * eps);

  const fwdSlope = Math.sin(headingRad) * gradX + Math.cos(headingRad) * gradZ;
  const leftSlope = Math.cos(headingRad) * gradX - Math.sin(headingRad) * gradZ;
  const pitchRad = Math.abs(fwdSlope) < 1e-5 ? 0 : -Math.atan(fwdSlope);
  const rollRad = Math.abs(leftSlope) < 1e-5 ? 0 : Math.atan(leftSlope);

  return {
    ...center,
    pitchRad,
    rollRad,
  };
}

/**
 * Returns surface grip and mobility modifiers unique to each 3D map world.
 */
export function computeMapPhysicsModifier(mapId: SimulationMapId): {
  gripFactor: number;
  speedFactor: number;
  dampingFactor: number;
  gravityLabel: string;
} {
  if (mapId === 'moon') {
    return { gripFactor: 0.78, speedFactor: 0.9, dampingFactor: 1.12, gravityLabel: '0.16 G' };
  }
  if (mapId === 'ocean') {
    return { gripFactor: 0.82, speedFactor: 0.78, dampingFactor: 0.88, gravityLabel: '40m Depth' };
  }
  if (mapId === 'meadow') {
    return { gripFactor: 0.91, speedFactor: 0.95, dampingFactor: 1.03, gravityLabel: '1.00 G' };
  }
  if (mapId === 'racetrack') {
    return { gripFactor: 1.06, speedFactor: 1.08, dampingFactor: 0.96, gravityLabel: '1.00 G' };
  }
  if (mapId === 'christmas_forest') {
    return { gripFactor: 0.74, speedFactor: 0.88, dampingFactor: 1.14, gravityLabel: '1.00 G' };
  }
  return { gripFactor: 1.0, speedFactor: 1.0, dampingFactor: 1.0, gravityLabel: '1.00 G' };
}

/**
 * 5D weather & surface physics modifiers affecting tire grip, speed scaling,
 * crosswind/cyclone gust drift, rotational wind torque, and atmospheric fog density.
 */
export function compute5DWeatherPhysics(
  weather: WeatherType,
  elapsedSec = 0
): {
  gripPercent: number;
  tractionMultiplier: number;
  angularDampingMultiplier: number;
  windDriftX: number;
  windDriftZ: number;
  windTorque: number;
  fogDensityMultiplier: number;
  labelVi: string;
  physicsEffectVi: string;
} {
  if (weather === 'rain') {
    return {
      gripPercent: 74,
      tractionMultiplier: 0.91,
      angularDampingMultiplier: 1.09,
      windDriftX: 0,
      windDriftZ: 0,
      windTorque: 0,
      fogDensityMultiplier: 1.35,
      labelVi: 'Mưa Rào 5D',
      physicsEffectVi: 'Mặt sàn ướt -25% bám · Quán tính trượt cao',
    };
  }
  if (weather === 'wind_dust') {
    return {
      gripPercent: 92,
      tractionMultiplier: 0.97,
      angularDampingMultiplier: 1.02,
      windDriftX: 0.045,
      windDriftZ: 0.018,
      windTorque: 0,
      fogDensityMultiplier: 1.25,
      labelVi: 'Gió Bụi',
      physicsEffectVi: 'Gió thổi nhẹ 0.05 m/s · Bụi khô -7% bám',
    };
  }
  if (weather === 'dense_fog') {
    return {
      gripPercent: 84,
      tractionMultiplier: 0.92,
      angularDampingMultiplier: 1.08,
      windDriftX: 0,
      windDriftZ: 0,
      windTorque: 0,
      fogDensityMultiplier: 3.6,
      labelVi: 'Sương Mù Dày Đặc',
      physicsEffectVi: 'Ẩm mặt đường 84% bám · Kéo 0.92x · Tầm nhìn ngắn',
    };
  }
  if (weather === 'snow') {
    return {
      gripPercent: 64,
      tractionMultiplier: 0.84,
      angularDampingMultiplier: 1.22,
      windDriftX: 0.024,
      windDriftZ: 0.012,
      windTorque: 0,
      fogDensityMultiplier: 1.55,
      labelVi: 'Tuyết Rơi 5D',
      physicsEffectVi: 'Băng tuyết 64% bám · Lực kéo 0.84x · Đánh lái trễ',
    };
  }
  if (weather === 'cyclone') {
    const gustX = 0.19 + Math.sin(elapsedSec * 1.35) * 0.12;
    const gustZ = 0.09 + Math.cos(elapsedSec * 1.1) * 0.1;
    const windTorque = parseFloat((0.22 * Math.sin(elapsedSec * 1.7 + 0.6)).toFixed(4));
    return {
      gripPercent: 68,
      tractionMultiplier: 0.86,
      angularDampingMultiplier: 1.18,
      windDriftX: parseFloat(gustX.toFixed(4)),
      windDriftZ: parseFloat(gustZ.toFixed(4)),
      windTorque,
      fogDensityMultiplier: 1.5,
      labelVi: 'Gió Lốc Xoáy',
      physicsEffectVi: 'Gió xoáy xô ngang ±0.31 m/s · Lệch lái trực tiếp',
    };
  }
  return {
    gripPercent: 99,
    tractionMultiplier: 1.0,
    angularDampingMultiplier: 1.0,
    windDriftX: 0,
    windDriftZ: 0,
    windTorque: 0,
    fogDensityMultiplier: 1.0,
    labelVi: 'Trời Quang',
    physicsEffectVi: 'Mặt sàn khô tối ưu 99% bám · Không nhiễu gió',
  };
}

export interface DriftPhysicsParams {
  driftEnabled: boolean;
  worldVelX: number;
  worldVelZ: number;
  headingRad: number;
  targetLinearVel: number;
  targetAngularVel: number;
  mapId: SimulationMapId;
  surfaceType?: string;
  effectiveGrip: number;
  dt: number;
}

export interface DriftPhysicsResult {
  nextWorldVelX: number;
  nextWorldVelZ: number;
  effectiveAngularVel: number;
  lateralSlipSpeed: number;
  driftSlipAngleDeg: number;
  driftIntensity: number;
  driftSlipPercentBoost: number;
  isDrifting: boolean;
}

/**
 * Simulates high-speed lateral tire slip, power-sliding momentum, and controlled oversteer
 * when 'Drift Physics' mode is active (especially pronounced on racetrack circuits and low-grip zones).
 */
export function computeDriftPhysicsStep(params: DriftPhysicsParams): DriftPhysicsResult {
  const safeDt = Math.max(0.004, Math.min(0.1, params.dt));
  const sinH = Math.sin(params.headingRad);
  const cosH = Math.cos(params.headingRad);
  const targetVx = sinH * params.targetLinearVel;
  const targetVz = cosH * params.targetLinearVel;

  if (!params.driftEnabled) {
    return {
      nextWorldVelX: targetVx,
      nextWorldVelZ: targetVz,
      effectiveAngularVel: params.targetAngularVel,
      lateralSlipSpeed: 0,
      driftSlipAngleDeg: 0,
      driftIntensity: 0,
      driftSlipPercentBoost: 0,
      isDrifting: false,
    };
  }

  const grip = Math.max(0.22, Math.min(1.1, params.effectiveGrip));
  const absTargetSpeed = Math.abs(params.targetLinearVel);
  const absTurn = Math.abs(params.targetAngularVel);
  const currentSpeed = Math.hypot(params.worldVelX, params.worldVelZ);

  const isRacingTrackContext =
    params.mapId === 'racetrack' ||
    params.surfaceType === 'banked_asphalt' ||
    params.surfaceType === 'tech_asphalt' ||
    params.surfaceType === 'race_asphalt' ||
    params.surfaceType === 'f1_paddock';

  // Project existing world velocity onto chassis forward (sinH, cosH) and outward right (cosH, -sinH)
  const fwdComp = params.worldVelX * sinH + params.worldVelZ * cosH;
  const latComp = params.worldVelX * cosH - params.worldVelZ * sinH;

  const isHighSpeedCorner =
    (absTargetSpeed > 1.2 || currentSpeed > 1.2) && absTurn > 0.42;

  // Forward throttle stays responsive; lateral grip breaks cleanly during high-speed cornering
  const fwdGripRate = isRacingTrackContext ? 11.5 * Math.max(0.55, grip) : 9.8 * Math.max(0.48, grip);
  let latGripRate: number;
  if (absTargetSpeed < 0.12 && currentSpeed < 0.28) {
    // Crisp settle when stopping
    latGripRate = 12.5;
  } else if (isHighSpeedCorner) {
    const cornerEnergy = Math.min(1.0, Math.max(0, (Math.max(absTargetSpeed, currentSpeed) - 1.1) / 2.2));
    const trackCompoundFactor = isRacingTrackContext ? 1.45 : 2.1;
    latGripRate = Math.max(1.15, trackCompoundFactor * grip * (1.15 - cornerEnergy * 0.48));
  } else {
    latGripRate = (isRacingTrackContext ? 5.2 : 6.4) * Math.max(0.45, grip);
  }

  const fwdAlpha = 1 - Math.exp(-fwdGripRate * safeDt);
  const nextFwd = fwdComp + (params.targetLinearVel - fwdComp) * fwdAlpha;
  const nextLat = latComp * Math.exp(-latGripRate * safeDt);

  const nextWorldVelX = sinH * nextFwd + cosH * nextLat;
  const nextWorldVelZ = cosH * nextFwd - sinH * nextLat;

  const nextSpeed = Math.hypot(nextWorldVelX, nextWorldVelZ);
  const absLat = Math.abs(nextLat);
  const driftIntensity = Math.min(1, Math.max(0, (absLat - 0.14) / 1.35));
  const driftSlipAngleDeg =
    nextSpeed > 0.3
      ? Math.round((Math.atan2(absLat, Math.max(0.25, Math.abs(nextFwd))) * 180) / Math.PI)
      : 0;
  const isDrifting = driftIntensity > 0.16 && nextSpeed > 0.75;

  // Controlled rear-end oversteer bite while cornering in drift mode
  const oversteerGain =
    isHighSpeedCorner && isRacingTrackContext
      ? 1 + Math.min(0.32, driftIntensity * 0.28 + 0.1)
      : isHighSpeedCorner
      ? 1 + Math.min(0.22, driftIntensity * 0.2)
      : 1;

  const driftSlipPercentBoost = Math.round(
    driftIntensity * (isRacingTrackContext ? 44 : 34) + (isHighSpeedCorner ? 12 : 0)
  );

  return {
    nextWorldVelX,
    nextWorldVelZ,
    effectiveAngularVel: params.targetAngularVel * oversteerGain,
    lateralSlipSpeed: nextLat,
    driftSlipAngleDeg,
    driftIntensity,
    driftSlipPercentBoost,
    isDrifting,
  };
}

export interface Dynamics5DResult {
  gForce: number;
  tireSlipPercent: number;
  roughnessAmp: number;
  airTempC: number;
}

/**
 * Computes realistic 5D inertial G-forces, tire traction slip percentage, road-roughness
 * micro-suspension amplitude, and ambient world temperature.
 */
export function compute5DDynamicsState(params: {
  linearVel: number;
  angularVel: number;
  prevLinearVel: number;
  mapId: SimulationMapId;
  weather: WeatherType;
  dt: number;
  localGripFactor?: number;
  localRoughness?: number;
  driftSlipPercentBoost?: number;
  driftLateralSpeed?: number;
}): Dynamics5DResult {
  const safeDt = Math.max(0.008, params.dt);
  const weatherPhys = compute5DWeatherPhysics(params.weather);
  const mapPhys = computeMapPhysicsModifier(params.mapId);
  const localGrip = params.localGripFactor ?? 1.0;
  const effectiveGrip = Math.max(0.22, Math.min(1.05, (weatherPhys.gripPercent / 100) * mapPhys.gripFactor * localGrip));

  const rawLongAccel = (params.linearVel - params.prevLinearVel) / safeDt;
  const longAccel = Math.max(-7.5, Math.min(7.5, rawLongAccel * 0.35));
  const cycloneBuffet = params.weather === 'cyclone' ? 0.65 : 0;
  const driftLatG = Math.abs(params.driftLateralSpeed ?? 0) * 1.35;
  const latAccel = Math.abs(params.linearVel * params.angularVel) * 0.45 + cycloneBuffet + driftLatG;
  const inertialG = Math.hypot(longAccel, latAccel) / 9.81;

  const baseG = params.mapId === 'moon' ? 0.16 : params.mapId === 'ocean' ? 0.85 : 1.0;
  const gForce = parseFloat(Math.hypot(baseG, inertialG).toFixed(2));

  // Tire slip emerges noticeably during sharp cornering, abrupt braking, low-grip terrain, or Drift Physics slides
  const lateralLoad = Math.abs(params.angularVel) * (0.22 + Math.abs(params.linearVel) * 0.16);
  const tractionLoad = Math.abs(longAccel) * 0.045 + lateralLoad;
  const gripAllowance = effectiveGrip * 0.42;
  const driftBoost = Math.max(0, params.driftSlipPercentBoost ?? 0);
  let tireSlipPercent = 0;
  if (Math.abs(params.linearVel) > 0.08 || Math.abs(params.angularVel) > 0.12 || driftBoost > 0) {
    const baseRollSlip = Math.round(Math.max(0, 1 - effectiveGrip) * 14);
    const excess = Math.max(0, tractionLoad - gripAllowance * 0.35);
    const maxCap = driftBoost > 0 ? 96 : 72;
    tireSlipPercent = Math.round(
      Math.min(maxCap, baseRollSlip + (excess / Math.max(0.22, effectiveGrip)) * 34 + driftBoost)
    );
  }

  const baseRoughness =
    params.localRoughness ??
    (params.mapId === 'moon'
      ? 0.0065
      : params.mapId === 'meadow'
      ? 0.0055
      : params.mapId === 'christmas_forest'
      ? 0.0062
      : params.mapId === 'racetrack'
      ? 0.0018
      : params.mapId === 'ocean'
      ? 0.0022
      : 0.003);
  const weatherRoughBoost =
    params.weather === 'snow' ? 0.0026 : params.weather === 'cyclone' ? 0.0042 : 0;
  const roughnessAmp =
    Math.abs(params.linearVel) > 0.1
      ? (baseRoughness + weatherRoughBoost) * Math.min(1.4, Math.abs(params.linearVel) / 2.0)
      : params.weather === 'cyclone'
      ? 0.0028
      : 0;

  let airTempC = 26;
  if (params.mapId === 'moon') airTempC = -18;
  else if (params.mapId === 'ocean') airTempC = params.weather === 'snow' ? 2 : 4;
  else if (params.mapId === 'meadow') {
    airTempC =
      params.weather === 'snow'
        ? -2
        : params.weather === 'dense_fog'
        ? 16
        : params.weather === 'rain'
        ? 19
        : params.weather === 'cyclone'
        ? 18
        : 24;
  } else if (params.mapId === 'racetrack') {
    airTempC =
      params.weather === 'snow'
        ? -1
        : params.weather === 'dense_fog'
        ? 19
        : params.weather === 'rain'
        ? 22
        : params.weather === 'cyclone'
        ? 21
        : params.weather === 'wind_dust'
        ? 32
        : 29;
  } else if (params.mapId === 'christmas_forest') {
    airTempC =
      params.weather === 'snow'
        ? -14
        : params.weather === 'cyclone'
        ? -11
        : params.weather === 'rain'
        ? -8
        : -6;
  } else {
    airTempC =
      params.weather === 'snow'
        ? -3
        : params.weather === 'dense_fog'
        ? 18
        : params.weather === 'rain'
        ? 21
        : params.weather === 'cyclone'
        ? 20
        : params.weather === 'wind_dust'
        ? 29
        : 26;
  }

  return {
    gForce,
    tireSlipPercent,
    roughnessAmp,
    airTempC,
  };
}

export interface Graphics5DVisualsParams {
  linearVel: number;
  angularVel: number;
  gForce: number;
  tireSlipPercent: number;
  weather: WeatherType;
  mapId: SimulationMapId;
  cpuTemp: number;
  graphics5d: boolean;
}

export interface Graphics5DVisualsResult {
  headlightBeamOpacity: number;
  underglowColorHex: number;
  underglowIntensity: number;
  thermalGlowIntensity: number;
  speedVignetteOpacity: number;
  rainLensOpacity: number;
  floorWetRoughness: number;
  bloomStrength: number;
}

/**
 * Computes deterministic 5D optical/visual feedback intensities (bloom, volumetric headlights,
 * traction telemetry underglow, Jetson heatsink thermal glow, wet road roughness, and peripheral lens optics).
 */
export function compute5DGraphicsVisuals(params: Graphics5DVisualsParams): Graphics5DVisualsResult {
  const dryRoughness =
    params.mapId === 'moon'
      ? 0.94
      : params.mapId === 'ocean'
      ? 0.78
      : params.mapId === 'meadow'
      ? 0.92
      : params.mapId === 'racetrack'
      ? 0.62
      : params.mapId === 'christmas_forest'
      ? 0.84
      : 0.88;

  if (!params.graphics5d) {
    return {
      headlightBeamOpacity: 0,
      underglowColorHex: 0x10b981,
      underglowIntensity: 0,
      thermalGlowIntensity: 0,
      speedVignetteOpacity: 0,
      rainLensOpacity: 0,
      floorWetRoughness: params.weather === 'rain' ? 0.22 : dryRoughness,
      bloomStrength: 0,
    };
  }

  const absSpeed = Math.abs(params.linearVel);
  const absTurn = Math.abs(params.angularVel);

  const isAtmosphericDark =
    params.mapId === 'christmas_forest' ||
    params.mapId === 'ocean' ||
    params.mapId === 'moon' ||
    params.weather === 'rain' ||
    params.weather === 'dense_fog' ||
    params.weather === 'snow' ||
    params.weather === 'cyclone';
  const headlightBeamOpacity = parseFloat(
    (isAtmosphericDark ? 0.085 : 0.055 + Math.min(0.03, absSpeed * 0.008)).toFixed(3)
  );

  let underglowColorHex = 0x10b981; // Emerald steady grip
  if (params.tireSlipPercent >= 44 || params.gForce >= 1.45) {
    underglowColorHex = 0xf43f5e; // Crimson high-G / heavy slip
  } else if (params.tireSlipPercent >= 26) {
    underglowColorHex = 0xf59e0b; // Amber traction warning
  } else if (absSpeed > 1.2 || absTurn > 0.8) {
    underglowColorHex = 0x22d3ee; // Cyan dynamic cruise
  }

  const underglowIntensity = parseFloat(
    Math.min(
      0.45,
      0.16 +
        Math.min(0.14, absSpeed * 0.035) +
        Math.min(0.15, params.tireSlipPercent * 0.0025)
    ).toFixed(3)
  );

  const thermalGlowIntensity = parseFloat(
    Math.max(0.08, Math.min(0.55, (params.cpuTemp - 40) / 36)).toFixed(3)
  );

  const speedVignetteOpacity = parseFloat(
    Math.max(0, Math.min(0.36, ((absSpeed - 1.8) / 4.2) * 0.34)).toFixed(3)
  );

  const rainLensOpacity = params.weather === 'rain' ? 0.22 : 0;
  const floorWetRoughness = params.weather === 'rain' ? 0.15 : dryRoughness;

  const bloomStrength =
    params.mapId === 'christmas_forest' || params.mapId === 'ocean'
      ? 0.16
      : params.mapId === 'racetrack'
      ? 0.15
      : 0.12;

  return {
    headlightBeamOpacity,
    underglowColorHex,
    underglowIntensity,
    thermalGlowIntensity,
    speedVignetteOpacity,
    rainLensOpacity,
    floorWetRoughness,
    bloomStrength,
  };
}


export const JETBOT_SPECS = {
  wheelBase: 0.14, // distance between left and right wheels in meters (140mm)
  wheelRadius: 0.0325, // wheel radius in meters (65mm diameter)
  maxRpm: 200, // max motor RPM at 12V
  maxSpeedMs: 0.68, // max linear velocity (~0.68 m/s)
  safeObstacleDistance: 0.8, // safe stop/turn threshold in meters
  dangerObstacleDistance: 0.35, // emergency stop threshold in meters
};

/**
 * Calculates linear and angular velocity from left and right motor RPM.
 * Differential drive forward kinematics.
 */
export function computeDifferentialKinematics(
  leftRpm: number,
  rightRpm: number,
  wheelRadius = JETBOT_SPECS.wheelRadius,
  wheelBase = JETBOT_SPECS.wheelBase
) {
  const vLeft = ((leftRpm * 2 * Math.PI) / 60) * wheelRadius;
  const vRight = ((rightRpm * 2 * Math.PI) / 60) * wheelRadius;

  const linearVelocity = (vRight + vLeft) / 2;
  const angularVelocity = (vRight - vLeft) / wheelBase;

  return {
    linearVelocity,
    angularVelocity,
    vLeft,
    vRight,
  };
}

/**
 * Computes motor RPMs from linear and angular velocity commands.
 * Inverse kinematics for differential drive.
 */
export function computeInverseKinematics(
  linearVelocity: number,
  angularVelocity: number,
  wheelRadius = JETBOT_SPECS.wheelRadius,
  wheelBase = JETBOT_SPECS.wheelBase
) {
  const vLeft = linearVelocity - (angularVelocity * wheelBase) / 2;
  const vRight = linearVelocity + (angularVelocity * wheelBase) / 2;

  const leftRpm = (vLeft / (2 * Math.PI * wheelRadius)) * 60;
  const rightRpm = (vRight / (2 * Math.PI * wheelRadius)) * 60;

  return {
    leftRpm: Math.max(-JETBOT_SPECS.maxRpm, Math.min(JETBOT_SPECS.maxRpm, leftRpm)),
    rightRpm: Math.max(-JETBOT_SPECS.maxRpm, Math.min(JETBOT_SPECS.maxRpm, rightRpm)),
  };
}

export interface DriveInputs {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
}

export const HARMONIZED_SPECS = {
  maxLinearSpeed: 3.25, // arena m/s at 100% speed (up to 6.5 m/s at 200% Turbo)
  maxAngularSpeed: 2.75, // rad/s (~157 deg/s) at 100% speed
  effectiveWheelBase: 1.68, // distance between left and right wheel centers in arena units
  effectiveWheelRadius: 0.38, // wheel radius in arena units
};

/**
 * Computes harmonized linear and angular velocity so forward motion and
 * steering turns are mutually compatible, smooth, and realistic.
 */
export function computeHarmonizedDrive(
  inputs: DriveInputs,
  speedPercent: number
): {
  linearVelocity: number;
  angularVelocity: number;
  leftRpm: number;
  rightRpm: number;
} {
  const speedScale = Math.max(0.1, Math.min(2.0, speedPercent / 100));
  const baseLinear = HARMONIZED_SPECS.maxLinearSpeed * speedScale;
  const baseAngular = HARMONIZED_SPECS.maxAngularSpeed * Math.min(1.45, speedScale);

  let linear = 0;
  let angular = 0;

  if (inputs.forward && !inputs.backward) {
    linear = baseLinear;
  } else if (inputs.backward && !inputs.forward) {
    linear = -baseLinear * 0.78; // reverse slightly slower
  }

  // Steering:
  // In Three.js with robot facing +Z:
  // - Turning RIGHT turns towards -X (decreasing heading, angular < 0; left wheel spins faster)
  // - Turning LEFT turns towards +X (increasing heading, angular > 0; right wheel spins faster)
  if (inputs.left && !inputs.right) {
    angular = linear !== 0 ? baseAngular * 0.75 : baseAngular;
  } else if (inputs.right && !inputs.left) {
    angular = linear !== 0 ? -baseAngular * 0.75 : -baseAngular;
  }

  const halfBase = HARMONIZED_SPECS.effectiveWheelBase / 2;
  const vLeft = linear - angular * halfBase;
  const vRight = linear + angular * halfBase;

  const leftRpm = Math.round((vLeft / HARMONIZED_SPECS.maxLinearSpeed) * (speedScale * 180));
  const rightRpm = Math.round((vRight / HARMONIZED_SPECS.maxLinearSpeed) * (speedScale * 180));

  return {
    linearVelocity: linear,
    angularVelocity: angular,
    leftRpm,
    rightRpm,
  };
}

/**
 * Evaluates simulated LiDAR sector readings using Follow-The-Gap (FTG) with safety bubble
 * inflation and hysteresis turn-commit memory to navigate obstacles without oscillation.
 * Convention: angleDeg = 0 is front, positive is LEFT, negative is RIGHT.
 * steerAngle > 0 turns LEFT (heading increases), steerAngle < 0 turns RIGHT (heading decreases).
 */
export interface LidarScanPoint {
  angleDeg: number;
  distance: number; // meters from robot center
}

export interface AvoidanceMemory {
  turnBias: -1 | 0 | 1;
  backupTimer: number; // seconds remaining in committed reverse+pivot recovery
}

export interface ObstacleAvoidanceDecision {
  steerAngle: number; // -1 (hard right) to +1 (hard left)
  speedMultiplier: number; // negative = reverse
  emergencyStop: boolean;
  targetGapDeg: number;
  minFrontDist: number;
  minLeftDist: number;
  minRightDist: number;
  status: 'CLEAR' | 'CAUTIOUS' | 'AVOIDING_LEFT' | 'AVOIDING_RIGHT' | 'BACKUP_PIVOT';
  nextMemory: AvoidanceMemory;
}

export function createInitialAvoidanceMemory(): AvoidanceMemory {
  return { turnBias: 0, backupTimer: 0 };
}

export function computeObstacleAvoidanceSteering(
  scanPoints: LidarScanPoint[],
  baseSpeedPercent: number,
  memory?: AvoidanceMemory,
  dt = 0.05
): ObstacleAvoidanceDecision {
  const CRITICAL_FRONT_DIST = 1.02;
  const CAUTION_FRONT_DIST = 2.65;
  const SIDE_REPEL_DIST = 1.35;
  const GAP_OPEN_THRESHOLD = 1.45;

  let minFrontDist = Infinity;
  let minLeftDist = Infinity;
  let minRightDist = Infinity;
  let leftSum = 0;
  let leftCount = 0;
  let rightSum = 0;
  let rightCount = 0;

  const forwardPts: LidarScanPoint[] = [];

  for (const point of scanPoints) {
    const a = point.angleDeg;
    const absA = Math.abs(a);
    if (absA <= 36) {
      if (point.distance < minFrontDist) minFrontDist = point.distance;
    }
    if (a > 36 && a <= 115) {
      if (point.distance < minLeftDist) minLeftDist = point.distance;
      leftSum += Math.min(point.distance, 8.0);
      leftCount++;
    } else if (a < -36 && a >= -115) {
      if (point.distance < minRightDist) minRightDist = point.distance;
      rightSum += Math.min(point.distance, 8.0);
      rightCount++;
    }
    if (absA <= 115) {
      forwardPts.push(point);
    }
  }

  const avgLeft = leftCount > 0 ? leftSum / leftCount : minLeftDist;
  const avgRight = rightCount > 0 ? rightSum / rightCount : minRightDist;
  const prevBias = memory?.turnBias ?? 0;
  let backupTimer = Math.max(0, (memory?.backupTimer ?? 0) - dt);

  const pickTurnSide = (): -1 | 1 => {
    const scoreLeft = minLeftDist + avgLeft * 0.25 + (prevBias === 1 ? 0.35 : 0);
    const scoreRight = minRightDist + avgRight * 0.25 + (prevBias === -1 ? 0.35 : 0);
    return scoreLeft >= scoreRight ? 1 : -1;
  };

  if (minFrontDist < CRITICAL_FRONT_DIST || backupTimer > 0) {
    const isFreshEmergency = minFrontDist < CRITICAL_FRONT_DIST;
    if (isFreshEmergency && backupTimer <= 0) {
      backupTimer = 0.42;
    }
    const turnDir: -1 | 1 = prevBias !== 0 && !isFreshEmergency ? prevBias : pickTurnSide();
    const speedMult = minFrontDist < 0.85 ? -0.35 : -0.15;
    return {
      steerAngle: turnDir * 1.0,
      speedMultiplier: speedMult,
      emergencyStop: true,
      targetGapDeg: turnDir * 90,
      minFrontDist,
      minLeftDist,
      minRightDist,
      status: 'BACKUP_PIVOT',
      nextMemory: { turnBias: turnDir, backupTimer },
    };
  }

  let bestAngle = 0;
  let bestScore = -Infinity;

  for (const pt of forwardPts) {
    let effectiveClearance = Math.min(pt.distance, 7.5);
    for (const obsPt of forwardPts) {
      if (obsPt.distance < GAP_OPEN_THRESHOLD) {
        const angDiff = Math.abs(pt.angleDeg - obsPt.angleDeg);
        if (angDiff < 24) {
          const penalty = (1 - angDiff / 24) * (GAP_OPEN_THRESHOLD - obsPt.distance) * 1.8;
          effectiveClearance -= penalty;
        }
      }
    }

    const rad = (pt.angleDeg * Math.PI) / 180;
    const forwardAlignment = Math.cos(rad * 0.72);
    const biasBonus =
      prevBias !== 0 && Math.sign(pt.angleDeg) === prevBias && Math.abs(pt.angleDeg) > 10
        ? 0.25
        : 0;

    const score = effectiveClearance * (0.68 + 0.32 * forwardAlignment) + biasBonus;
    if (score > bestScore) {
      bestScore = score;
      bestAngle = pt.angleDeg;
    }
  }

  const speedScaleFactor = Math.max(0.4, Math.min(1.0, baseSpeedPercent / 100));
  if (minFrontDist < CAUTION_FRONT_DIST) {
    const closeness =
      1 -
      Math.max(
        0,
        Math.min(1, (minFrontDist - CRITICAL_FRONT_DIST) / (CAUTION_FRONT_DIST - CRITICAL_FRONT_DIST))
      );
    let steerNorm = bestAngle / 65;
    if (Math.abs(steerNorm) < 0.45) {
      steerNorm = pickTurnSide() * (0.55 + closeness * 0.35);
    }
    const clampedSteer = Math.max(-1, Math.min(1, steerNorm));
    const speedMultiplier = Math.max(0.28, 1.0 - closeness * 0.68);
    const turnBias: -1 | 1 = clampedSteer >= 0 ? 1 : -1;

    return {
      steerAngle: clampedSteer,
      speedMultiplier,
      emergencyStop: false,
      targetGapDeg: Math.round(bestAngle),
      minFrontDist,
      minLeftDist,
      minRightDist,
      status: clampedSteer >= 0 ? 'AVOIDING_LEFT' : 'AVOIDING_RIGHT',
      nextMemory: { turnBias, backupTimer: 0 },
    };
  }

  let cruiseSteer = Math.abs(bestAngle) > 12 ? (bestAngle / 95) * 0.45 : 0;
  if (minLeftDist < SIDE_REPEL_DIST) {
    cruiseSteer -= ((SIDE_REPEL_DIST - minLeftDist) / SIDE_REPEL_DIST) * 0.45;
  }
  if (minRightDist < SIDE_REPEL_DIST) {
    cruiseSteer += ((SIDE_REPEL_DIST - minRightDist) / SIDE_REPEL_DIST) * 0.45;
  }
  cruiseSteer = Math.max(-0.75, Math.min(0.75, cruiseSteer));

  const isCautious =
    minLeftDist < SIDE_REPEL_DIST ||
    minRightDist < SIDE_REPEL_DIST ||
    Math.abs(cruiseSteer) > 0.25 * speedScaleFactor;

  return {
    steerAngle: cruiseSteer,
    speedMultiplier: isCautious ? 0.85 : 1.0,
    emergencyStop: false,
    targetGapDeg: Math.round(bestAngle),
    minFrontDist,
    minLeftDist,
    minRightDist,
    status: isCautious ? 'CAUTIOUS' : 'CLEAR',
    nextMemory: { turnBias: Math.abs(cruiseSteer) > 0.15 ? (cruiseSteer > 0 ? 1 : -1) : 0, backupTimer: 0 },
  };
}

/**
 * Line follower PID steering calculation.
 */
export function computeLineFollowerCommand(
  lateralError: number,
  baseSpeedPercent: number,
  prevLateralError = lateralError,
  dt = 0.05
) {
  const kp = 0.85;
  const kd = 0.14;
  const safeDt = Math.max(0.008, dt);
  const derivative = Math.max(-4, Math.min(4, (lateralError - prevLateralError) / safeDt));
  const steer = -(lateralError * kp + derivative * kd);
  const absErr = Math.min(1.5, Math.abs(lateralError));
  const speedScale = Math.max(0.38, 1.0 - absErr * 0.52);
  const clampedSteer = Math.max(-1, Math.min(1, steer));
  return {
    steerAngle: clampedSteer,
    speedMultiplier: speedScale * Math.max(0.5, Math.min(1.0, baseSpeedPercent / 100 + 0.15)),
  };
}

export type GroundTrackKey = 'roundabout' | 'race_track' | 'warehouse_agv';

export interface TrackWaypoint {
  x: number;
  z: number;
}

function buildRoundedRectLoop(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  cornerRadius: number,
  pointsPerSide = 24
): TrackWaypoint[] {
  const r = Math.min(cornerRadius, (maxX - minX) / 2.2, (maxZ - minZ) / 2.2);
  const pts: TrackWaypoint[] = [];
  const corners = [
    { cx: maxX - r, cz: maxZ - r, startA: 0, endA: Math.PI / 2, nextEdgeStart: { x: maxX - r, z: maxZ }, nextEdgeEnd: { x: minX + r, z: maxZ } },
    { cx: minX + r, cz: maxZ - r, startA: Math.PI / 2, endA: Math.PI, nextEdgeStart: { x: minX, z: maxZ - r }, nextEdgeEnd: { x: minX, z: minZ + r } },
    { cx: minX + r, cz: minZ + r, startA: Math.PI, endA: (3 * Math.PI) / 2, nextEdgeStart: { x: minX + r, z: minZ }, nextEdgeEnd: { x: maxX - r, z: minZ } },
    { cx: maxX - r, cz: minZ + r, startA: (3 * Math.PI) / 2, endA: Math.PI * 2, nextEdgeStart: { x: maxX, z: minZ + r }, nextEdgeEnd: { x: maxX, z: maxZ - r } },
  ];
  const arcSteps = Math.max(8, Math.floor(pointsPerSide * 0.5));
  const edgeSteps = Math.max(12, pointsPerSide);
  for (const c of corners) {
    for (let i = 0; i < arcSteps; i++) {
      const a = c.startA + ((c.endA - c.startA) * i) / arcSteps;
      pts.push({ x: c.cx + Math.cos(a) * r, z: c.cz + Math.sin(a) * r });
    }
    for (let i = 0; i < edgeSteps; i++) {
      const t = i / edgeSteps;
      pts.push({
        x: c.nextEdgeStart.x + (c.nextEdgeEnd.x - c.nextEdgeStart.x) * t,
        z: c.nextEdgeStart.z + (c.nextEdgeEnd.z - c.nextEdgeStart.z) * t,
      });
    }
  }
  return pts;
}

/**
 * Ground track loops calibrated to match the expanded 120m x 120m ArenaEnvironment textures.
 */
export const GROUND_TRACK_LOOPS: Record<
  GroundTrackKey,
  { nameVi: string; waypoints: TrackWaypoint[]; spawn: { x: number; z: number; heading: number } }
> = {
  roundabout: {
    nameVi: 'Vòng Xuyến Trung Tâm',
    waypoints: Array.from({ length: 140 }, (_, i) => {
      const a = (i / 140) * Math.PI * 2;
      return { x: Math.cos(a) * 7.6, z: Math.sin(a) * 7.6 };
    }),
    spawn: { x: 0, z: 7.6, heading: Math.PI / 2 },
  },
  race_track: {
    nameVi: 'Đường Đua CMU 200m',
    waypoints: Array.from({ length: 180 }, (_, i) => {
      const a = (i / 180) * Math.PI * 2;
      return { x: 30 + Math.cos(a) * 18.0, z: -30 + Math.sin(a) * 13.0 };
    }),
    spawn: { x: 30, z: -17.0, heading: Math.PI / 2 },
  },
  warehouse_agv: {
    nameVi: 'Tuyến AGV Kho Hàng',
    waypoints: buildRoundedRectLoop(-46.0, -16.0, 16.0, 38.0, 3.5, 28),
    spawn: { x: -31.0, z: 16.0, heading: Math.PI / 2 },
  },
};

/**
 * Selects the nearest painted guidance track loop to the robot's current position.
 */
export function findNearestGroundTrack(posX: number, posZ: number): GroundTrackKey {
  let bestKey: GroundTrackKey = 'roundabout';
  let bestDistSq = Infinity;
  (Object.keys(GROUND_TRACK_LOOPS) as GroundTrackKey[]).forEach((key) => {
    for (const wp of GROUND_TRACK_LOOPS[key].waypoints) {
      const dx = posX - wp.x;
      const dz = posZ - wp.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestKey = key;
      }
    }
  });
  return bestKey;
}

export interface LineFollowerState {
  prevLateralError: number;
  travelDir: 1 | -1 | 0;
  lastTrackKey?: GroundTrackKey;
}

export interface PurePursuitLineDecision {
  steerAngle: number;
  speedMultiplier: number;
  lateralError: number;
  distToLine: number;
  lineDetected: boolean;
  confidence: number;
  trackKey: GroundTrackKey;
  targetPoint: TrackWaypoint;
  status: 'LINE_LOCKED' | 'LINE_ACQUIRING' | 'LINE_OBSTACLE_AVOID';
  nextState: LineFollowerState;
}

/**
 * Pure-Pursuit + PD Camera Line Tracking controller with heading-aware loop direction,
 * automatic track acquisition, and LiDAR obstacle-aware lateral offset / braking.
 */
export function computePurePursuitLineFollow(
  posX: number,
  posZ: number,
  headingRad: number,
  requestedTrack: 'auto' | GroundTrackKey,
  baseSpeedPercent: number,
  scanPoints: LidarScanPoint[] = [],
  state: LineFollowerState = { prevLateralError: 0, travelDir: 0 },
  dt = 0.05
): PurePursuitLineDecision {
  const trackKey: GroundTrackKey =
    requestedTrack === 'auto' ? findNearestGroundTrack(posX, posZ) : requestedTrack;
  const pts = GROUND_TRACK_LOOPS[trackKey].waypoints;
  const n = pts.length;

  let closestIdx = 0;
  let closestDistSq = Infinity;
  for (let i = 0; i < n; i++) {
    const dx = pts[i].x - posX;
    const dz = pts[i].z - posZ;
    const dSq = dx * dx + dz * dz;
    if (dSq < closestDistSq) {
      closestDistSq = dSq;
      closestIdx = i;
    }
  }
  const distToLine = Math.sqrt(closestDistSq);
  const closestPt = pts[closestIdx];

  const fwdX = Math.sin(headingRad);
  const fwdZ = Math.cos(headingRad);
  const nextPt = pts[(closestIdx + 1) % n];
  const prevPt = pts[(closestIdx - 1 + n) % n];
  const tangX = nextPt.x - prevPt.x;
  const tangZ = nextPt.z - prevPt.z;
  const dot = fwdX * tangX + fwdZ * tangZ;

  let travelDir: 1 | -1 =
    state.lastTrackKey === trackKey && state.travelDir !== 0
      ? state.travelDir
      : dot >= 0
      ? 1
      : -1;

  if (state.lastTrackKey === trackKey && Math.abs(dot) > 0.01) {
    const tangLen = Math.hypot(tangX, tangZ) || 1;
    const cosHeading = (dot / tangLen) * travelDir;
    if (cosHeading < -0.65 && distToLine > 1.2) {
      travelDir = dot >= 0 ? 1 : -1;
    }
  }

  const lookaheadMeters = distToLine > 2.2 ? 2.6 : 1.75;
  let accum = 0;
  let targetIdx = closestIdx;
  for (let step = 0; step < n / 2; step++) {
    const cur = pts[targetIdx];
    const nxtIdx = (targetIdx + travelDir + n) % n;
    const nxt = pts[nxtIdx];
    accum += Math.hypot(nxt.x - cur.x, nxt.z - cur.z);
    targetIdx = nxtIdx;
    if (accum >= lookaheadMeters) break;
  }
  const rawTarget = pts[targetIdx];

  let minFront = Infinity;
  let leftSpace = 0;
  let rightSpace = 0;
  for (const pt of scanPoints) {
    if (Math.abs(pt.angleDeg) <= 32 && pt.distance < minFront) {
      minFront = pt.distance;
    }
    if (pt.angleDeg > 25 && pt.angleDeg <= 75) leftSpace += Math.min(pt.distance, 4.0);
    if (pt.angleDeg < -25 && pt.angleDeg >= -75) rightSpace += Math.min(pt.distance, 4.0);
  }

  let lateralOffsetMeters = 0;
  let obstacleSlowFactor = 1.0;
  let isObstacleAvoiding = false;
  if (minFront < 1.05) {
    obstacleSlowFactor = 0.0;
    isObstacleAvoiding = true;
    lateralOffsetMeters = leftSpace >= rightSpace ? -1.1 : 1.1;
  } else if (minFront < 2.2) {
    isObstacleAvoiding = true;
    obstacleSlowFactor = 0.55;
    lateralOffsetMeters = leftSpace >= rightSpace ? -0.95 : 0.95;
  }

  const rightX = -Math.cos(headingRad);
  const rightZ = Math.sin(headingRad);
  const targetPoint: TrackWaypoint = {
    x: rawTarget.x + rightX * lateralOffsetMeters,
    z: rawTarget.z + rightZ * lateralOffsetMeters,
  };

  const closestDx = closestPt.x - posX;
  const closestDz = closestPt.z - posZ;
  const closestLocalRight = -closestDx * Math.cos(headingRad) + closestDz * Math.sin(headingRad);
  const lateralError = Math.max(-1, Math.min(1, closestLocalRight / 1.4));

  const targetDx = targetPoint.x - posX;
  const targetDz = targetPoint.z - posZ;
  const localFwd = targetDx * fwdX + targetDz * fwdZ;
  const localRight = -targetDx * Math.cos(headingRad) + targetDz * Math.sin(headingRad);
  const localLeft = -localRight;

  const angleToTarget = Math.atan2(localLeft, localFwd);

  const safeDt = Math.max(0.008, dt);
  const dErr = Math.max(-4, Math.min(4, (lateralError - state.prevLateralError) / safeDt));

  const steerCmd = Math.sin(angleToTarget) * 1.15 - dErr * 0.06;
  const steerAngle = Math.max(-1, Math.min(1, steerCmd));

  const turnSlow = Math.max(0.45, 1.0 - Math.abs(angleToTarget) * 0.42);
  const baseScale = Math.max(0.55, Math.min(1.0, baseSpeedPercent / 100 + 0.15));
  const speedMultiplier = obstacleSlowFactor === 0 ? 0 : turnSlow * obstacleSlowFactor * baseScale;

  const lineDetected = distToLine < 2.4;
  const confidence = lineDetected
    ? Math.round(Math.max(45, Math.min(99, 99 - distToLine * 20)))
    : Math.round(Math.max(12, 42 - Math.min(30, distToLine * 3)));

  const status: PurePursuitLineDecision['status'] = isObstacleAvoiding
    ? 'LINE_OBSTACLE_AVOID'
    : lineDetected
    ? 'LINE_LOCKED'
    : 'LINE_ACQUIRING';

  return {
    steerAngle,
    speedMultiplier,
    lateralError,
    distToLine,
    lineDetected,
    confidence,
    trackKey,
    targetPoint,
    status,
    nextState: {
      prevLateralError: lateralError,
      travelDir,
      lastTrackKey: trackKey,
    },
  };
}

/**
 * Interpolates exploded view component coordinates.
 */
export function getExplodedPosition(
  basePosition: { x: number; y: number; z: number },
  explodeOffset: { x: number; y: number; z: number },
  progress: number
) {
  const eased = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
  return {
    x: basePosition.x + explodeOffset.x * eased,
    y: basePosition.y + explodeOffset.y * eased,
    z: basePosition.z + explodeOffset.z * eased,
  };
}

export interface Vec3Offset {
  x: number;
  y: number;
  z: number;
}

export interface JetBotExplodedOffsets {
  eased: number;
  chassis: Vec3Offset;
  leftWheel: Vec3Offset;
  rightWheel: Vec3Offset;
  motorBoard: Vec3Offset;
  jetson: Vec3Offset;
  topDeck: Vec3Offset;
  lidar: Vec3Offset;
  camera: Vec3Offset;
  antennas: Vec3Offset;
  stereoCamera: Vec3Offset;
}

/**
 * Computes symmetric multi-axis exploded offsets for every JetBot sub-assembly.
 */
export function computeJetBotExplodedOffsets(progress: number): JetBotExplodedOffsets {
  const p = Math.max(0, Math.min(1, progress));
  const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;

  return {
    eased,
    chassis: { x: 0, y: (-0.1 * eased) || 0, z: 0 },
    leftWheel: { x: (-0.46 * eased) || 0, y: 0, z: 0 },
    rightWheel: { x: (0.46 * eased) || 0, y: 0, z: 0 },
    motorBoard: { x: 0, y: (0.26 * eased) || 0, z: 0 },
    jetson: { x: 0, y: (0.62 * eased) || 0, z: 0 },
    topDeck: { x: 0, y: (0.98 * eased) || 0, z: 0 },
    lidar: { x: 0, y: (1.34 * eased) || 0, z: 0 },
    camera: { x: 0, y: (0.22 * eased) || 0, z: (0.46 * eased) || 0 },
    antennas: { x: 0, y: (0.42 * eased) || 0, z: (-0.42 * eased) || 0 },
    stereoCamera: { x: 0, y: (0.26 * eased) || 0, z: (0.5 * eased) || 0 },
  };
}

export const ALL_CAMERA_MODES = [
  'orbit',
  'chase',
  'fpv',
  'top',
  'wheel',
  'lidar',
  'cinematic',
] as const;

export type SupportedCameraMode = typeof ALL_CAMERA_MODES[number];

export function getNextCameraMode(current: string): SupportedCameraMode {
  const idx = ALL_CAMERA_MODES.indexOf(current as SupportedCameraMode);
  if (idx === -1) return 'orbit';
  return ALL_CAMERA_MODES[(idx + 1) % ALL_CAMERA_MODES.length];
}

export function getCameraFov(mode: string): number {
  switch (mode) {
    case 'fpv':
      return 82;
    case 'top':
      return 38;
    case 'wheel':
      return 68;
    case 'lidar':
      return 72;
    case 'cinematic':
      return 44;
    case 'chase':
      return 56;
    case 'orbit':
    default:
      return 48;
  }
}
