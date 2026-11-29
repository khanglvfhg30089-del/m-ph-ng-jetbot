/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Clock,
  Bot,
  Activity,
  ScanEye,
  ChevronDown,
  ChevronUp,
  Mountain,
  Gauge,
  Sparkles,
  Flame,
} from 'lucide-react';
import { TelemetryData, TimeScaleOption } from '../../types/jetbot';

interface Sim5DPanelProps {
  timeScale: TimeScaleOption;
  dynamicTraffic: boolean;
  hapticFeedback: boolean;
  thermalHud: boolean;
  graphics5d: boolean;
  driftPhysics: boolean;
  telemetry: TelemetryData;
  isZenMode?: boolean;
  onSelectTimeScale: (scale: TimeScaleOption) => void;
  onToggleDynamicTraffic: () => void;
  onToggleHapticFeedback: () => void;
  onToggleThermalHud: () => void;
  onToggleGraphics5D: () => void;
  onToggleDriftPhysics: () => void;
}

export const Sim5DPanel: React.FC<Sim5DPanelProps> = ({
  timeScale,
  dynamicTraffic,
  hapticFeedback,
  thermalHud,
  graphics5d,
  driftPhysics,
  telemetry,
  isZenMode = false,
  onSelectTimeScale,
  onToggleDynamicTraffic,
  onToggleHapticFeedback,
  onToggleThermalHud,
  onToggleGraphics5D,
  onToggleDriftPhysics,
}) => {
  const [isOpen, setIsOpen] = useState(true);

  if (isZenMode) return null;

  const elevationY = telemetry.elevationY ?? 0;
  const pitchDeg = telemetry.pitchDeg ?? 0;
  const rollDeg = telemetry.rollDeg ?? 0;
  const surfaceGrip = telemetry.surfaceGrip ?? 99;
  const gForce = telemetry.gForce ?? 1.0;
  const tireSlip = telemetry.tireSlipPercent ?? 0;
  const airTempC = telemetry.airTempC ?? 26;

  return (
    <div className="pointer-events-auto w-56 sm:w-60 bg-slate-900/92 border border-slate-800/90 rounded-2xl shadow-2xl overflow-hidden">
        {/* Compact Accordion Header */}
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="w-full px-3 py-1.5 flex items-center justify-between bg-slate-950/75 hover:bg-slate-800/75 border-b border-slate-800/80 transition text-left"
        >
          <div className="flex items-center space-x-1.5 min-w-0">
            <Activity className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="text-[11px] font-bold tracking-wide text-slate-100 truncate">
              JetBot 5D Physics
            </span>
          </div>
          <div className="flex items-center space-x-1.5 shrink-0">
            <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
              {isOpen ? '5D LIVE' : `${timeScale}x · ${surfaceGrip}%`}
            </span>
            {isOpen ? (
              <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            )}
          </div>
        </button>

        {isOpen && (
          <div className="p-1.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between px-2 py-1 rounded-lg bg-gradient-to-r from-emerald-950/60 via-cyan-950/60 to-purple-950/60 border border-cyan-500/25 text-[9.5px] font-mono text-slate-300">
              <span className="text-emerald-300 font-semibold">3D PBR</span>
              <span className="text-slate-600">+</span>
              <span className="text-purple-300 font-semibold">4D Time</span>
              <span className="text-slate-600">+</span>
              <span className="text-cyan-300 font-semibold">5D Haptic</span>
            </div>
            {/* Live 5D Elevation, Slope, Grip, G-Force, Slip & Temp Telemetry */}
            <div className="bg-slate-950/85 border border-slate-800 rounded-xl p-1.5 font-mono text-[10px] space-y-1 tabular-nums">
              <div className="grid grid-cols-3 gap-1">
                <div className="flex flex-col items-center">
                  <span className="text-slate-400 flex items-center space-x-0.5">
                    <Mountain className="w-2.5 h-2.5 text-orange-400" />
                    <span>Cao Y</span>
                  </span>
                  <span className="text-orange-300 font-bold">{elevationY.toFixed(2)}m</span>
                </div>
                <div className="flex flex-col items-center border-x border-slate-800">
                  <span className="text-slate-400">Dốc/Nghiêng</span>
                  <span className="text-cyan-300 font-bold">
                    {pitchDeg}°/{rollDeg}°
                  </span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-slate-400 flex items-center space-x-0.5">
                    <Gauge className="w-2.5 h-2.5 text-emerald-400" />
                    <span>Độ Bám</span>
                  </span>
                  <span
                    className={`font-bold ${
                      surfaceGrip < 85 ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                  >
                    {surfaceGrip}%
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1 pt-1 border-t border-slate-800/80">
                <div className="flex flex-col items-center">
                  <span className="text-slate-400">Gia Tốc G</span>
                  <span className="text-indigo-300 font-bold">{gForce.toFixed(2)} G</span>
                </div>
                <div className="flex flex-col items-center border-x border-slate-800">
                  <span className="text-slate-400">Độ Trượt</span>
                  <span className={`font-bold ${tireSlip >= 35 ? 'text-amber-300' : 'text-slate-200'}`}>
                    {tireSlip}%
                  </span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-slate-400">Nhiệt M.Tr</span>
                  <span className="text-sky-300 font-bold">{airTempC}°C</span>
                </div>
              </div>

              <div className="pt-1 border-t border-slate-800/80 flex items-center justify-between gap-1 text-[9.5px]">
                <span className="text-slate-400 shrink-0">Địa hình:</span>
                <span className="text-emerald-300 font-semibold truncate">
                  {telemetry.terrainLabelVi ?? 'Mặt Đường Nhựa'}
                </span>
              </div>
            </div>

            {/* 4D Time Dilation */}
            <div className="flex items-center justify-between space-x-2">
              <span className="text-[10px] font-mono text-slate-400 uppercase flex items-center space-x-1 whitespace-nowrap">
                <Clock className="w-3 h-3 text-purple-400 shrink-0" />
                <span>Thời Gian 4D</span>
              </span>
              <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5 font-mono text-[10px]">
                {([0.5, 1, 2, 4] as TimeScaleOption[]).map((scale) => (
                  <button
                    key={scale}
                    type="button"
                    onClick={() => onSelectTimeScale(scale)}
                    className={`px-1.5 py-0.5 rounded-md transition font-bold ${
                      timeScale === scale
                        ? 'bg-purple-500 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {scale}x
                  </button>
                ))}
              </div>
            </div>

            {/* 5D Graphics, Sensory & Dynamic World Toggles (2x2 compact grid) */}
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={onToggleGraphics5D}
                title="Bật/Tắt hệ thống Đồ Họa 5D: Bloom quang học, tia đèn pha, hào quang bám đường & hiệu ứng khí quyển"
                className={`flex items-center justify-center space-x-1 py-1.5 px-2 rounded-xl border text-[11px] font-semibold transition ${
                  graphics5d
                    ? 'bg-emerald-950/70 border-emerald-400/70 text-emerald-200'
                    : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>Đồ Họa 5D</span>
              </button>

              <button
                type="button"
                onClick={onToggleDynamicTraffic}
                className={`flex items-center justify-center space-x-1 py-1.5 px-2 rounded-xl border text-[11px] font-semibold transition ${
                  dynamicTraffic
                    ? 'bg-amber-950/60 border-amber-500/50 text-amber-200'
                    : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Bot className="w-3.5 h-3.5 text-amber-400" />
                <span>AGV &amp; Drone</span>
              </button>

              <button
                type="button"
                onClick={onToggleHapticFeedback}
                className={`flex items-center justify-center space-x-1 py-1.5 px-2 rounded-xl border text-[11px] font-semibold transition ${
                  hapticFeedback
                    ? 'bg-rose-950/60 border-rose-500/50 text-rose-200'
                    : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Activity className="w-3.5 h-3.5 text-rose-400" />
                <span>Rung 5D</span>
              </button>

              <button
                type="button"
                onClick={onToggleThermalHud}
                className={`flex items-center justify-center space-x-1 py-1.5 px-2 rounded-xl border text-[11px] font-semibold transition ${
                  thermalHud
                    ? 'bg-cyan-950/70 border-cyan-400 text-cyan-200'
                    : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <ScanEye className="w-3.5 h-3.5 text-cyan-400" />
                <span>Thị Giác AI</span>
              </button>

              <button
                type="button"
                onClick={onToggleDriftPhysics}
                aria-pressed={driftPhysics}
                title="Bật/Tắt chế độ Drift Physics: mô phỏng trượt ngang khi vào cua tốc độ cao trên đường đua"
                className={`col-span-2 flex items-center justify-between py-1 px-2.5 rounded-xl border text-[11px] font-semibold transition ${
                  driftPhysics
                    ? telemetry.isDrifting
                      ? 'bg-rose-950/85 border-rose-400 text-rose-100'
                      : 'bg-orange-950/75 border-orange-400/75 text-orange-200'
                    : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="flex items-center space-x-1.5">
                  <Flame
                    className={`w-3.5 h-3.5 ${
                      driftPhysics
                        ? telemetry.isDrifting
                          ? 'text-rose-400'
                          : 'text-orange-400'
                        : 'text-slate-500'
                    }`}
                  />
                  <span>Drift Physics</span>
                </span>
                <span
                  className={`font-mono text-[9.5px] font-bold px-1.5 py-0.5 rounded border tabular-nums ${
                    driftPhysics
                      ? telemetry.isDrifting
                        ? 'bg-rose-500/25 border-rose-400/70 text-rose-200'
                        : 'bg-orange-500/20 border-orange-400/60 text-orange-200'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  {driftPhysics
                    ? telemetry.isDrifting
                      ? `DRIFT ${telemetry.driftAngleDeg ?? 0}°`
                      : 'ON'
                    : 'OFF'}
                </span>
              </button>
            </div>
          </div>
        )}
    </div>
  );
};
