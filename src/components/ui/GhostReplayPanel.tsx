/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Circle,
  Square,
  Repeat,
  Eye,
  EyeOff,
  Trash2,
  ChevronDown,
  ChevronUp,
  Sparkles,
  BookmarkPlus,
} from 'lucide-react';
import type { GhostReplaySnapshot } from '../../types/jetbot';

interface GhostReplayPanelProps {
  ghostState: GhostReplaySnapshot;
  isZenMode?: boolean;
  onStartRecording: () => void;
  onStopAndSaveRecording: () => void;
  onCancelRecording: () => void;
  onSaveRecentTrail: () => void;
  onSelectRecording: (id: string) => void;
  onDeleteRecording: (id: string) => void;
  onPlay: () => void;
  onPause: () => void;
  onRestart: () => void;
  onSeek: (progress01: number) => void;
  onSetSpeed: (speed: 0.5 | 1 | 2) => void;
  onToggleLoop: () => void;
  onToggleTrailVisible: () => void;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  if (mins > 0) {
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }
  return `${secs}.${tenths}s`;
}

export const GhostReplayPanel: React.FC<GhostReplayPanelProps> = ({
  ghostState,
  isZenMode = false,
  onStartRecording,
  onStopAndSaveRecording,
  onCancelRecording,
  onSaveRecentTrail,
  onSelectRecording,
  onDeleteRecording,
  onPlay,
  onPause,
  onRestart,
  onSeek,
  onSetSpeed,
  onToggleLoop,
  onToggleTrailVisible,
}) => {
  const [isOpen, setIsOpen] = useState(true);

  if (isZenMode) return null;

  const isRecording = ghostState.isRecording;
  const isPlaying = ghostState.status === 'playing';
  const hasActiveRun = Boolean(ghostState.activeRecordingId);
  const duration = Math.max(0.01, ghostState.playbackDurationSec);
  const progress01 = hasActiveRun ? Math.max(0, Math.min(1, ghostState.playbackTimeSec / duration)) : 0;

  const statusText = isRecording
    ? 'Đang ghi'
    : isPlaying
    ? 'Đang phát'
    : ghostState.status === 'paused'
    ? 'Tạm dừng'
    : hasActiveRun
    ? 'Sẵn sàng'
    : 'Trống';

  return (
    <section
      aria-label="Bảng điều khiển Ghost Replay 5D"
      className="pointer-events-auto w-56 sm:w-64 bg-slate-900/94 border border-slate-800/90 rounded-2xl shadow-2xl overflow-hidden"
    >
      {/* Header Accordion */}
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-3 py-1.5 flex items-center justify-between bg-slate-950/80 hover:bg-slate-800/75 border-b border-slate-800/80 transition text-left"
      >
        <div className="flex items-center space-x-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="text-[11px] font-bold tracking-wide text-slate-100 whitespace-nowrap truncate">
            Ghost Replay 5D
          </span>
        </div>
        <div className="flex items-center space-x-1.5 shrink-0">
          <span
            className={`text-[10px] font-mono font-semibold whitespace-nowrap ${
              isRecording
                ? 'text-rose-300'
                : isPlaying
                ? 'text-cyan-300'
                : 'text-slate-400'
            }`}
          >
            {statusText}
          </span>
          {isOpen ? (
            <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          )}
        </div>
      </button>

      {isOpen && (
        <div className="p-1.5 space-y-1 text-xs">
          {/* Primary Capture Row */}
          {isRecording ? (
            <div className="bg-rose-950/45 border border-rose-500/45 rounded-xl p-1.5 space-y-1">
              <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-rose-200 px-0.5">
                <span className="font-bold">ĐANG GHI QUỸ ĐẠO</span>
                <span>
                  {formatClock(ghostState.recordingDurationSec)} · {ghostState.recordingDistanceMeters.toFixed(1)}m
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onStopAndSaveRecording}
                  className="flex-1 flex items-center justify-center space-x-1 py-1 px-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold transition whitespace-nowrap"
                >
                  <Square className="w-3 h-3 fill-current shrink-0" />
                  <span>Dừng &amp; Lưu</span>
                </button>
                <button
                  type="button"
                  onClick={onCancelRecording}
                  className="py-1 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold transition whitespace-nowrap"
                >
                  Hủy
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onStartRecording}
                title="Bắt đầu ghi lại lịch sử di chuyển và hiển thị quỹ đạo neon 5D"
                className="flex-1 flex items-center justify-center space-x-1 py-1 px-2 rounded-xl bg-rose-500/18 hover:bg-rose-500/28 border border-rose-500/50 text-rose-200 text-[11px] font-bold transition whitespace-nowrap"
              >
                <Circle className="w-3 h-3 fill-rose-400 text-rose-400 shrink-0" />
                <span>Ghi Quỹ Đạo</span>
              </button>

              {ghostState.recentBufferFrames >= 3 && (
                <button
                  type="button"
                  onClick={onSaveRecentTrail}
                  title="Lưu ngay đoạn đường JetBot vừa di chuyển gần đây"
                  className="flex items-center justify-center space-x-1 py-1 px-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/45 text-cyan-200 text-[11px] font-semibold transition whitespace-nowrap shrink-0"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  <span>Lưu Vừa Đi</span>
                </button>
              )}
            </div>
          )}

          {/* Active Replay Timeline & Controls */}
          {!isRecording && hasActiveRun && (
            <div className="bg-slate-950/85 border border-slate-800 rounded-xl p-1.5 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] gap-1">
                <span className="font-semibold text-cyan-200 truncate">
                  {ghostState.activeRecordingName}
                </span>
                <span className="font-mono text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                  {ghostState.recordingDistanceMeters.toFixed(1)}m · {ghostState.recordingFrameCount}đ
                </span>
              </div>

              {/* Scrubber Slider */}
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  aria-label="Tua thời gian phát lại Ghost"
                  min={0}
                  max={1}
                  step={0.005}
                  value={progress01}
                  onChange={(e) => onSeek(parseFloat(e.target.value))}
                  className="flex-1 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                />
                <span className="font-mono text-[9.5px] text-slate-300 tabular-nums whitespace-nowrap shrink-0">
                  {formatClock(ghostState.playbackTimeSec)} / {formatClock(ghostState.playbackDurationSec)}
                </span>
              </div>

              {/* Playback Transport Bar */}
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={isPlaying ? onPause : onPlay}
                    aria-label={isPlaying ? 'Tạm dừng Ghost Replay' : 'Phát Ghost Replay'}
                    className={`flex items-center space-x-1 px-2 py-1 rounded-lg text-[10.5px] font-bold transition whitespace-nowrap ${
                      isPlaying
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                    }`}
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-3 h-3 fill-current shrink-0" />
                        <span>Tạm Dừng</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3 fill-current shrink-0" />
                        <span>Phát Ghost</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onRestart}
                    title="Phát lại từ đầu"
                    aria-label="Phát lại Ghost từ đầu"
                    className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Speed + Loop + Neon Trail Visibility */}
                <div className="flex items-center gap-0.5">
                  {([0.5, 1, 2] as const).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => onSetSpeed(spd)}
                      className={`px-1 py-0.5 rounded text-[9.5px] font-mono font-bold transition ${
                        ghostState.playbackSpeed === spd
                          ? 'bg-violet-500 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={onToggleLoop}
                    title={ghostState.loopEnabled ? 'Đang lặp vòng quỹ đạo' : 'Phát một lần'}
                    aria-label="Bật hoặc tắt lặp vòng Ghost Replay"
                    className={`p-1 rounded-lg transition ${
                      ghostState.loopEnabled
                        ? 'text-emerald-300 bg-emerald-500/15'
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <Repeat className="w-3 h-3" />
                  </button>

                  <button
                    type="button"
                    onClick={onToggleTrailVisible}
                    title={ghostState.showNeonTrail ? 'Ẩn đường neon 5D' : 'Hiện đường neon 5D'}
                    aria-label="Ẩn hoặc hiện đường neon quỹ đạo"
                    className={`p-1 rounded-lg transition ${
                      ghostState.showNeonTrail
                        ? 'text-cyan-300 bg-cyan-500/15'
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {ghostState.showNeonTrail ? (
                      <Eye className="w-3 h-3" />
                    ) : (
                      <EyeOff className="w-3 h-3" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Empty Hint */}
          {!isRecording && !hasActiveRun && (
            <p className="text-[10px] text-slate-400 text-center py-1 px-1 leading-snug">
              Nhấn <strong className="text-slate-200">Ghi Quỹ Đạo</strong> rồi lái JetBot để lưu lịch sử và tạo đường neon 5D.
            </p>
          )}

          {/* Saved Ghost Recordings Selector */}
          {ghostState.savedRecordings.length > 0 && (
            <div className="space-y-1 max-h-[64px] overflow-y-auto pr-0.5">
              {ghostState.savedRecordings.map((rec) => {
                const selected = rec.id === ghostState.activeRecordingId;
                return (
                  <div
                    key={rec.id}
                    className={`flex items-center justify-between rounded-lg border px-1.5 py-1 transition ${
                      selected
                        ? 'bg-cyan-950/55 border-cyan-500/50 text-cyan-100'
                        : 'bg-slate-950/75 border-slate-800/90 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectRecording(rec.id)}
                      className="flex-1 min-w-0 text-left flex items-center justify-between gap-1.5 pr-1"
                    >
                      <span className="text-[10.5px] font-semibold truncate">{rec.name}</span>
                      <span className="text-[9.5px] font-mono text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                        {rec.durationSec.toFixed(1)}s · {rec.distanceMeters.toFixed(0)}m
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Xóa bản ghi ${rec.name}`}
                      onClick={() => onDeleteRecording(rec.id)}
                      className="p-0.5 text-slate-500 hover:text-rose-400 transition shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
