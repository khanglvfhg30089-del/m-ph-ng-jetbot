/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  CloudRain,
  Wind,
  SunMedium,
  CloudFog,
  Snowflake,
  Tornado,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { WeatherType } from '../../types/jetbot';
import { compute5DWeatherPhysics } from '../../utils/robotics';

interface Weather5DPanelProps {
  weather: WeatherType;
  isZenMode?: boolean;
  onSelectWeather: (weather: WeatherType) => void;
}

const WEATHER_OPTIONS: Array<{
  id: WeatherType;
  label: string;
  title: string;
  Icon: React.ComponentType<{ className?: string }>;
  activeClass: string;
}> = [
  {
    id: 'clear',
    label: 'Quang',
    title: 'Trời Quang — Độ bám chuẩn 99%',
    Icon: SunMedium,
    activeClass: 'bg-emerald-500/20 border-emerald-400 text-emerald-200',
  },
  {
    id: 'rain',
    label: 'Mưa 5D',
    title: 'Mưa Rào 5D — Sàn ướt 74% bám & sấm sét',
    Icon: CloudRain,
    activeClass: 'bg-cyan-500/20 border-cyan-400 text-cyan-200',
  },
  {
    id: 'wind_dust',
    label: 'Gió Bụi',
    title: 'Gió Bụi — Trôi nhẹ theo gió ngang',
    Icon: Wind,
    activeClass: 'bg-amber-500/20 border-amber-400 text-amber-200',
  },
  {
    id: 'dense_fog',
    label: 'Sương Mù',
    title: 'Sương Mù Dày Đặc — Tầm nhìn ngắn & đường ẩm 84% bám',
    Icon: CloudFog,
    activeClass: 'bg-slate-400/20 border-slate-300 text-slate-100',
  },
  {
    id: 'snow',
    label: 'Tuyết Rơi',
    title: 'Tuyết Rơi 5D — Băng tuyết trơn trượt mạnh 64% bám',
    Icon: Snowflake,
    activeClass: 'bg-sky-400/20 border-sky-300 text-sky-100',
  },
  {
    id: 'cyclone',
    label: 'Gió Lốc',
    title: 'Gió Lốc Xoáy — Gió giật xô ngang & xoay lệch hướng JetBot',
    Icon: Tornado,
    activeClass: 'bg-rose-500/20 border-rose-400 text-rose-200',
  },
];

export const Weather5DPanel: React.FC<Weather5DPanelProps> = ({
  weather,
  isZenMode = false,
  onSelectWeather,
}) => {
  const [isOpen, setIsOpen] = useState(true);

  if (isZenMode) return null;

  const phys = compute5DWeatherPhysics(weather);
  const driftSpeed = Math.hypot(phys.windDriftX, phys.windDriftZ);

  return (
    <div className="pointer-events-auto w-56 sm:w-60 bg-slate-900/92 border border-slate-800/90 rounded-2xl shadow-2xl overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-3 py-1.5 flex items-center justify-between bg-slate-950/75 hover:bg-slate-800/75 border-b border-slate-800/80 transition text-left"
      >
        <div className="flex items-center space-x-1.5 min-w-0">
          <CloudFog className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="text-[11px] font-bold tracking-wide text-slate-100 truncate">
            Thời Tiết 5D
          </span>
        </div>
        <div className="flex items-center space-x-1.5 shrink-0">
          <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-200 border border-sky-500/40">
            {phys.labelVi}
          </span>
          {isOpen ? (
            <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          )}
        </div>
      </button>

      {isOpen && (
        <div className="p-2 space-y-2 text-xs">
          <div className="grid grid-cols-3 gap-1">
            {WEATHER_OPTIONS.map((opt) => {
              const Icon = opt.Icon;
              const active = weather === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.title}
                  onClick={() => onSelectWeather(opt.id)}
                  className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-lg border text-[10.5px] font-semibold transition ${
                    active
                      ? opt.activeClass
                      : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 mb-0.5" />
                  <span className="leading-tight whitespace-nowrap">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="bg-slate-950/85 border border-slate-800 rounded-xl p-1.5 font-mono text-[10px] space-y-1 tabular-nums">
            <div className="grid grid-cols-3 gap-1 text-center">
              <div>
                <span className="text-slate-400 block text-[9px]">Độ Bám</span>
                <span className={phys.gripPercent < 80 ? 'text-amber-300 font-bold' : 'text-emerald-300 font-bold'}>
                  {phys.gripPercent}%
                </span>
              </div>
              <div className="border-x border-slate-800">
                <span className="text-slate-400 block text-[9px]">Lực Kéo</span>
                <span className="text-cyan-300 font-bold">{phys.tractionMultiplier.toFixed(2)}x</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[9px]">Gió Đẩy</span>
                <span className={driftSpeed > 0.1 ? 'text-rose-300 font-bold' : 'text-slate-200 font-bold'}>
                  {driftSpeed > 0 ? `${driftSpeed.toFixed(2)}m/s` : '0.00'}
                </span>
              </div>
            </div>
            <p className="text-[9.5px] font-sans text-slate-300 text-center border-t border-slate-800/80 pt-1 leading-snug">
              {phys.physicsEffectVi}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
