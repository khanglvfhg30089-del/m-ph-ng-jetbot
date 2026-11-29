/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Compass,
  Lightbulb,
  Sun,
  Sunset,
  Moon,
  FlaskConical,
  Maximize2,
  Minimize2,
  Layers,
  Flag,
  Package,
  Building2,
  Route,
} from 'lucide-react';
import {
  EnvironmentTheme,
  LidarScanPoint,
  MapZoneId,
  SimulationMapId,
  TelemetryData,
} from '../../types/jetbot';
import { ARENA_HALF_SIZE } from '../3d/ArenaEnvironment';
import {
  ELEVATION_RAMPS,
  MEADOW_BRIDGE_SPEC,
  MOON_CRATER_SPOTS,
  ORIGINAL_OFFROAD_ZONE,
  SIMULATION_MAPS,
} from '../../utils/robotics';

interface MapRadarHUDProps {
  telemetry: TelemetryData;
  lidarPoints: LidarScanPoint[];
  currentMap: SimulationMapId;
  currentTheme: EnvironmentTheme;
  headlightsOn: boolean;
  laserBeamOn: boolean;
  isZenMode?: boolean;
  ghostTrailPreview?: Array<{ x: number; z: number }>;
  ghostPose?: { x: number; z: number; headingDeg: number } | null;
  onSelectZone: (zoneId: MapZoneId) => void;
  onSelectTheme: (theme: EnvironmentTheme) => void;
  onToggleHeadlights: () => void;
  onToggleLaserBeam: () => void;
}

export const MapRadarHUD: React.FC<MapRadarHUDProps> = ({
  telemetry,
  lidarPoints,
  currentMap,
  currentTheme,
  headlightsOn,
  laserBeamOn,
  isZenMode = false,
  ghostTrailPreview = [],
  ghostPose = null,
  onSelectZone,
  onSelectTheme,
  onToggleHeadlights,
  onToggleLaserBeam,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [activeZoneId, setActiveZoneId] = useState<MapZoneId>('dock');

  if (isZenMode) return null;

  const arenaSpan = ARENA_HALF_SIZE * 2; // 200m
  const toSvgCoord = (meters: number) => ((meters + ARENA_HALF_SIZE) / arenaSpan) * 100;
  const normX = toSvgCoord(telemetry.posX);
  const normY = toSvgCoord(telemetry.posZ);

  const activeMapMeta = SIMULATION_MAPS.find((m) => m.id === currentMap) || SIMULATION_MAPS[0];

  const handleZoneClick = (id: MapZoneId) => {
    setActiveZoneId(id);
    onSelectZone(id);
  };

  // Dynamic quadrant & radar accent tints matching active 3D world
  const radarLabels =
    currentMap === 'moon'
      ? { tl: 'HỐ APOLLO', tr: 'VÒNG QUỸ ĐẠO', bl: 'TRẠM NĂNG LƯỢNG', br: 'TRẠM ALPHA', bg: '#090d14' }
      : currentMap === 'ocean'
      ? { tl: 'TÀU NAUTILUS', tr: 'VỰC SAN HÔ', bl: 'DÒNG CHẢY SÂU', br: 'RẠN PHÁT QUANG', bg: '#041a2b' }
      : currentMap === 'meadow'
      ? { tl: 'ĐỒI THÔNG', tr: 'ĐƯỜNG ĐUA CỎ', bl: 'CỐI XAY GIÓ', br: 'THUNG LŨNG HOA', bg: '#0a1f12' }
      : currentMap === 'racetrack'
      ? { tl: 'KHÁN ĐÀI GP', tr: 'CỔNG XUẤT PHÁT', bl: 'KHU PIT LANE', br: 'CHICANE ĐUA', bg: '#111827' }
      : currentMap === 'christmas_forest'
      ? { tl: 'HỒ BĂNG', tr: 'TUYẾN TUẦN LỘC', bl: 'NHÀ GỖ SANTA', br: 'CÂY THÔNG LỚN', bg: '#0b1c2d' }
      : { tl: 'MÊ CUNG', tr: 'ĐƯỜNG ĐUA', bl: 'KHO AGV', br: 'ĐÔ THỊ', bg: '#020617' };

  return (
    <div className="pointer-events-auto flex flex-col items-end select-none">
      {/* Top Toggle Bar */}
      <div className="flex items-center space-x-1.5 mb-1">
        <button
          onClick={onToggleHeadlights}
          title={headlightsOn ? 'Tắt Đèn Pha LED' : 'Bật Đèn Pha LED'}
          className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center space-x-1.5 transition shadow-lg ${
            headlightsOn
              ? 'bg-amber-950/90 text-amber-300 border-amber-500/60 shadow-amber-950/40'
              : 'bg-slate-900/95 text-slate-400 border-slate-800 hover:text-slate-200'
          }`}
        >
          <Lightbulb className={`w-3.5 h-3.5 ${headlightsOn ? 'text-amber-400' : ''}`} />
          <span className="hidden sm:inline">Đèn Pha</span>
        </button>

        <button
          onClick={onToggleLaserBeam}
          title={laserBeamOn ? 'Ẩn Chùm Tia Laser' : 'Hiện Chùm Tia Laser'}
          className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center space-x-1.5 transition shadow-lg ${
            laserBeamOn
              ? 'bg-cyan-950/90 text-cyan-300 border-cyan-500/60 shadow-cyan-950/40'
              : 'bg-slate-900/95 text-slate-400 border-slate-800 hover:text-slate-200'
          }`}
        >
          <Compass className={`w-3.5 h-3.5 ${laserBeamOn ? 'text-cyan-400' : ''}`} />
          <span className="hidden sm:inline">Tia Laser</span>
        </button>

        {/* Lighting Atmosphere Mode Switcher */}
        <div className="flex items-center bg-slate-900/95 border border-slate-800 rounded-xl p-0.5 shadow-lg">
          <button
            onClick={() => onSelectTheme('cyber_lab')}
            title="Phòng Lab Công Nghệ"
            aria-label="Phòng Lab Công Nghệ"
            className={`p-1.5 rounded-lg transition ${
              currentTheme === 'cyber_lab'
                ? 'bg-cyan-500 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onSelectTheme('daylight_city')}
            title="Ban Ngày Nắng Sáng (Daylight)"
            aria-label="Ban Ngày Nắng Sáng"
            className={`p-1.5 rounded-lg transition ${
              currentTheme === 'daylight_city'
                ? 'bg-amber-400 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onSelectTheme('golden_sunset')}
            title="Hoàng Hôn Nắng Vàng (Golden Sunset)"
            aria-label="Hoàng Hôn Nắng Vàng"
            className={`p-1.5 rounded-lg transition ${
              currentTheme === 'golden_sunset'
                ? 'bg-orange-500 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sunset className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onSelectTheme('night_drive')}
            title="Ban Đêm Đèn Đường (Night Drive)"
            aria-label="Ban Đêm Đèn Đường"
            className={`p-1.5 rounded-lg transition ${
              currentTheme === 'night_drive'
                ? 'bg-indigo-500 text-white font-bold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          onClick={() => setIsExpanded(!isExpanded)}
          title={isExpanded ? 'Thu gọn bản đồ' : 'Mở rộng bản đồ sa hình'}
          className="p-1.5 rounded-xl bg-slate-900/95 hover:bg-slate-800 text-slate-300 border border-slate-800 shadow-lg transition"
        >
          {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Main Radar Minimap Widget */}
      {isExpanded && (
        <div className="w-56 sm:w-64 bg-slate-900/92 border border-slate-800/90 rounded-2xl p-1.5 shadow-2xl flex flex-col space-y-1">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-1">
            <div className="flex items-center space-x-1.5 min-w-0">
              <Compass className="w-3.5 h-3.5 shrink-0" style={{ color: activeMapMeta.accentColor }} />
              <h3 className="text-[11px] font-bold text-slate-100 tracking-wide truncate">
                {activeMapMeta.shortName} · 200m
              </h3>
            </div>
            <span className="font-mono text-[10px] text-slate-300 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800 shrink-0 tabular-nums">
              X:{telemetry.posX > 0 ? `+${telemetry.posX}` : telemetry.posX} Z:
              {telemetry.posZ > 0 ? `+${telemetry.posZ}` : telemetry.posZ}
            </span>
          </div>

          {/* Graphical Scaled 2D Radar Canvas */}
          <div
            className="relative w-32 h-32 xl:w-36 xl:h-36 mx-auto rounded-xl border border-slate-800 overflow-hidden shadow-inner"
            style={{ backgroundColor: radarLabels.bg }}
          >
            <svg className="w-full h-full" viewBox="0 0 100 100">
              {/* Background Quadrants */}
              <rect x="2" y="2" width="45" height="45" fill="#8b5cf6" fillOpacity="0.06" />
              <rect x="53" y="2" width="45" height="45" fill="#ec4899" fillOpacity="0.06" />
              <rect x="2" y="53" width="45" height="45" fill="#f59e0b" fillOpacity="0.06" />
              <rect x="53" y="53" width="45" height="45" fill="#38bdf8" fillOpacity="0.06" />

              {/* Outer Perimeter Ring */}
              <rect
                x="5"
                y="5"
                width="90"
                height="90"
                rx="4"
                fill="none"
                stroke="#334155"
                strokeWidth="2.0"
                strokeOpacity="0.6"
              />

              {/* Grand Prix 200m Outer Circuit when on racetrack */}
              {currentMap === 'racetrack' && (
                <ellipse
                  cx="50"
                  cy="50"
                  rx="37"
                  ry="31"
                  fill="none"
                  stroke="#f43f5e"
                  strokeWidth="1.5"
                  strokeOpacity="0.6"
                />
              )}

              {/* Central Roundabout (r = 7.6m -> 3.8% of 200m) */}
              <circle cx="50" cy="50" r="3.8" fill="none" stroke="#10b981" strokeWidth="0.8" strokeDasharray="1.5,1" />
              <circle cx="50" cy="50" r="2.2" fill="#047857" fillOpacity="0.7" />

              {/* Inner Race Track Oval centered at (30, -30) -> (65%, 35%) */}
              <ellipse
                cx="65"
                cy="35"
                rx="9"
                ry="6.5"
                fill="none"
                stroke="#ec4899"
                strokeWidth="1.1"
                strokeOpacity="0.65"
              />

              {/* Warehouse / Outer Loop (-46..-16, 16..38) -> (27%, 58%, 15x11) */}
              <rect
                x="27"
                y="58"
                width="15"
                height="11"
                rx="1.75"
                fill="none"
                stroke="#f59e0b"
                strokeWidth="1.0"
                strokeDasharray="2,1.2"
                strokeOpacity="0.65"
              />

              {/* 3D Elevation Ramps & Off-Road / Speed Bump Zones on Original Map */}
              {currentMap === 'original' && (
                <>
                  {ELEVATION_RAMPS.map((r) => (
                    <rect
                      key={r.id}
                      x={toSvgCoord(r.centerX - r.halfWidth)}
                      y={toSvgCoord(r.centerZ - r.halfLength)}
                      width={(r.halfWidth * 2 * 100) / arenaSpan}
                      height={(r.halfLength * 2 * 100) / arenaSpan}
                      rx="0.6"
                      fill="#fb923c"
                      fillOpacity="0.45"
                      stroke="#fed7aa"
                      strokeWidth="0.5"
                    />
                  ))}
                  <rect
                    x={toSvgCoord(ORIGINAL_OFFROAD_ZONE.minX)}
                    y={toSvgCoord(ORIGINAL_OFFROAD_ZONE.minZ)}
                    width={((ORIGINAL_OFFROAD_ZONE.maxX - ORIGINAL_OFFROAD_ZONE.minX) * 100) / arenaSpan}
                    height={((ORIGINAL_OFFROAD_ZONE.maxZ - ORIGINAL_OFFROAD_ZONE.minZ) * 100) / arenaSpan}
                    rx="0.8"
                    fill="#92400e"
                    fillOpacity="0.55"
                    stroke="#f59e0b"
                    strokeWidth="0.6"
                  />
                </>
              )}

              {/* Map 1 Moon: Crater Rings */}
              {currentMap === 'moon' &&
                MOON_CRATER_SPOTS.map((c, idx) => (
                  <circle
                    key={idx}
                    cx={toSvgCoord(c.x)}
                    cy={toSvgCoord(c.z)}
                    r={(c.r * 100) / arenaSpan}
                    fill="#1e293b"
                    fillOpacity="0.35"
                    stroke="#94a3b8"
                    strokeWidth="0.65"
                  />
                ))}

              {/* Map 2 Ocean: Coral Plateaus & Abyssal Trench */}
              {currentMap === 'ocean' && (
                <>
                  <circle cx={toSvgCoord(42)} cy={toSvgCoord(20)} r="7" fill="#2dd4bf" fillOpacity="0.22" stroke="#2dd4bf" strokeWidth="0.5" />
                  <circle cx={toSvgCoord(-44)} cy={toSvgCoord(-22)} r="6.5" fill="#f472b6" fillOpacity="0.2" stroke="#f472b6" strokeWidth="0.5" />
                  <path
                    d="M 4 68 Q 28 73 50 69 T 96 68"
                    fill="none"
                    stroke="#0284c7"
                    strokeWidth="2.8"
                    strokeOpacity="0.65"
                  />
                </>
              )}

              {/* Map 3 Meadow: Crystal Creek & Wooden Bridge */}
              {currentMap === 'meadow' && (
                <>
                  <path
                    d="M 4 75 Q 27 80 50 76 T 96 76"
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="2.2"
                    strokeOpacity="0.78"
                  />
                  <rect
                    x={toSvgCoord(MEADOW_BRIDGE_SPEC.centerX - MEADOW_BRIDGE_SPEC.halfWidth)}
                    y={toSvgCoord(MEADOW_BRIDGE_SPEC.centerZ - MEADOW_BRIDGE_SPEC.halfLength)}
                    width={(MEADOW_BRIDGE_SPEC.halfWidth * 2 * 100) / arenaSpan}
                    height={(MEADOW_BRIDGE_SPEC.halfLength * 2 * 100) / arenaSpan}
                    fill="#b45309"
                    stroke="#fde68a"
                    strokeWidth="0.5"
                  />
                </>
              )}

              {/* Map 5 Christmas Forest: Frozen Ice Lake & Sled Hill */}
              {currentMap === 'christmas_forest' && (
                <>
                  <circle
                    cx={toSvgCoord(-30)}
                    cy={toSvgCoord(-24)}
                    r="3.8"
                    fill="#7dd3fc"
                    fillOpacity="0.55"
                    stroke="#e0f2fe"
                    strokeWidth="0.6"
                  />
                  <circle
                    cx={toSvgCoord(0)}
                    cy={toSvgCoord(-34)}
                    r="4.8"
                    fill="#f8fafc"
                    fillOpacity="0.24"
                    stroke="#bae6fd"
                    strokeWidth="0.5"
                    strokeDasharray="1.5,1"
                  />
                </>
              )}

              {/* Zone Labels adapted per Map */}
              <text x="24" y="13" fill="#a78bfa" fontSize="3.8" fontWeight="bold" textAnchor="middle">
                {radarLabels.tl}
              </text>
              <text x="75" y="10" fill="#f472b6" fontSize="3.8" fontWeight="bold" textAnchor="middle">
                {radarLabels.tr}
              </text>
              <text x="24" y="90" fill="#fbbf24" fontSize="3.8" fontWeight="bold" textAnchor="middle">
                {radarLabels.bl}
              </text>
              <text x="75" y="90" fill="#38bdf8" fontSize="3.8" fontWeight="bold" textAnchor="middle">
                {radarLabels.br}
              </text>

              {/* Dynamic Actors */}
              {(telemetry.dynamicActors ?? []).map((actor) => {
                const ax = toSvgCoord(actor.x);
                const az = toSvgCoord(actor.z);
                return (
                  <g key={actor.id} transform={`translate(${ax}, ${az})`}>
                    <circle cx="0" cy="0" r="2.2" fill={actor.color} fillOpacity="0.28" />
                    <circle cx="0" cy="0" r="1.25" fill={actor.color} stroke="#0f172a" strokeWidth="0.5" />
                  </g>
                );
              })}

              {/* Real-Time LiDAR Points */}
              {lidarPoints.map((p, idx) => {
                if (idx % 2 !== 0) return null;
                const rad = ((telemetry.headingDeg + p.angleDeg) * Math.PI) / 180;
                const d = Math.min(p.distance, 18.0);
                const px = normX + (Math.sin(rad) * d * 100) / arenaSpan;
                const py = normY + (Math.cos(rad) * d * 100) / arenaSpan;
                const color = p.distance < 1.2 ? '#ef4444' : p.distance < 3.5 ? '#facc15' : '#06b6d4';
                return <circle key={idx} cx={px} cy={py} r="0.8" fill={color} fillOpacity="0.85" />;
              })}

              {/* Ghost Replay Neon Trajectory & Hologram Marker */}
              {ghostTrailPreview.length >= 2 && (
                <polyline
                  points={ghostTrailPreview
                    .map((pt) => `${toSvgCoord(pt.x).toFixed(2)},${toSvgCoord(pt.z).toFixed(2)}`)
                    .join(' ')}
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth="1.45"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity="0.88"
                />
              )}

              {ghostPose && (
                <g
                  transform={`translate(${toSvgCoord(ghostPose.x)}, ${toSvgCoord(ghostPose.z)}) rotate(${ghostPose.headingDeg})`}
                >
                  <circle cx="0" cy="0" r="2.8" fill="#a855f7" fillOpacity="0.35" />
                  <circle cx="0" cy="0" r="1.9" fill="#22d3ee" stroke="#e879f9" strokeWidth="0.8" />
                </g>
              )}

              {/* Robot Position & Heading Marker */}
              <g transform={`translate(${normX}, ${normY}) rotate(${telemetry.headingDeg})`}>
                <path d="M 0 0 L -7 15 A 16 16 0 0 0 7 15 Z" fill="#10b981" fillOpacity="0.35" />
                <circle cx="0" cy="0" r="2.6" fill="#10b981" stroke="#ffffff" strokeWidth="0.9" />
                <line x1="0" y1="0" x2="0" y2="4.2" stroke="#ffffff" strokeWidth="1.1" />
              </g>
            </svg>
            <div className="absolute inset-0 pointer-events-none border border-emerald-500/20 rounded-xl" />
          </div>

          {/* Quick Teleport Buttons */}
          <div className="space-y-1">
            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider block">
              Dịch Chuyển Nhanh Khu Vực:
            </span>
            <div className="grid grid-cols-2 gap-1">
              <button
                onClick={() => handleZoneClick('city')}
                className={`flex items-center space-x-1.5 p-1 rounded-lg border text-left transition ${
                  activeZoneId === 'city'
                    ? 'bg-cyan-950/70 border-cyan-500/60'
                    : 'bg-slate-950/80 hover:bg-slate-800 border-slate-800'
                }`}
              >
                <Building2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-200 whitespace-nowrap">Đông Nam</span>
              </button>

              <button
                onClick={() => handleZoneClick('warehouse')}
                className={`flex items-center space-x-1.5 p-1 rounded-lg border text-left transition ${
                  activeZoneId === 'warehouse'
                    ? 'bg-amber-950/70 border-amber-500/60'
                    : 'bg-slate-950/80 hover:bg-slate-800 border-slate-800'
                }`}
              >
                <Package className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-200 whitespace-nowrap">Tây Nam</span>
              </button>

              <button
                onClick={() => handleZoneClick('track')}
                className={`flex items-center space-x-1.5 p-1 rounded-lg border text-left transition ${
                  activeZoneId === 'track'
                    ? 'bg-pink-950/70 border-pink-500/60'
                    : 'bg-slate-950/80 hover:bg-slate-800 border-slate-800'
                }`}
              >
                <Route className="w-3.5 h-3.5 text-pink-400 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-200 whitespace-nowrap">Vòng Đua</span>
              </button>

              <button
                onClick={() => handleZoneClick('maze')}
                className={`flex items-center space-x-1.5 p-1 rounded-lg border text-left transition ${
                  activeZoneId === 'maze'
                    ? 'bg-purple-950/70 border-purple-500/60'
                    : 'bg-slate-950/80 hover:bg-slate-800 border-slate-800'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-200 whitespace-nowrap">Tây Bắc</span>
              </button>
            </div>

            <button
              onClick={() => handleZoneClick('dock')}
              className="w-full flex items-center justify-center space-x-1.5 py-1 px-2 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/80 border border-emerald-800/80 text-emerald-300 text-[11px] font-bold transition"
            >
              <Flag className="w-3 h-3 text-emerald-400" />
              <span>Về Điểm Xuất Phát Trung Tâm</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
