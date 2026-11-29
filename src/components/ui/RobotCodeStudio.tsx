/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  Play,
  Square,
  RotateCcw,
  Code2,
  Blocks,
  BookOpen,
  Terminal,
  Trash2,
  Plus,
  ArrowUp,
  ArrowDown,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { TelemetryData } from '../../types/jetbot';
import {
  blocksToPythonCode,
  DEFAULT_CODE_BLOCKS,
  ROBOT_CODE_PRESETS,
  RobotCodeBlock,
  RobotCodeBlockType,
  RobotLiveSensorSnapshot,
  runRobotProgram,
} from '../../utils/robotCodeRunner';

interface ConsoleEntry {
  id: number;
  time: string;
  text: string;
  level: 'info' | 'warn' | 'error' | 'cmd';
}

interface RobotCodeStudioProps {
  telemetry: TelemetryData;
  onSetScriptMotors: (leftNorm: number, rightNorm: number) => void;
  onClearScriptMotors: () => void;
  onSetHeadlights: (on: boolean) => void;
  onGetLiveSensors: () => RobotLiveSensorSnapshot;
  onResetRobot: () => void;
}

const BLOCK_LABELS: Record<RobotCodeBlockType, { label: string; badgeClass: string }> = {
  headlights: { label: 'Đèn Pha', badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  repeat: { label: 'Lặp N Lần', badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/40' },
  forward: { label: 'Tiến Tới', badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  backward: { label: 'Lùi Lại', badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/40' },
  left: { label: 'Xoay Trái', badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' },
  right: { label: 'Xoay Phải', badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' },
  motors: { label: '2 Bánh Vi Sai', badgeClass: 'bg-blue-500/20 text-blue-300 border-blue-500/40' },
  sleep: { label: 'Chờ (Giây)', badgeClass: 'bg-slate-600/30 text-slate-300 border-slate-500/40' },
  if_obstacle: { label: 'Nếu LiDAR Gần', badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
  print: { label: 'In Console', badgeClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40' },
  stop: { label: 'Dừng Xe', badgeClass: 'bg-red-500/20 text-red-300 border-red-500/40' },
};

const QUICK_SNIPPETS = [
  { label: 'forward()', snippet: 'robot.forward(0.65)\ntime.sleep(1.0)\n' },
  { label: 'right()', snippet: 'robot.right(0.55)\ntime.sleep(0.85)\n' },
  { label: 'left()', snippet: 'robot.left(0.55)\ntime.sleep(0.85)\n' },
  { label: 'set_motors()', snippet: 'robot.set_motors(0.7, 0.35)\n' },
  { label: 'if LiDAR', snippet: 'if lidar.min_front() < 1.2:\n    robot.left(0.6)\n    time.sleep(0.6)\n' },
  { label: 'dò vạch', snippet: 'err = robot.line_error()\nrobot.set_motors(0.55 + err * 0.4, 0.55 - err * 0.4)\n' },
  { label: 'print()', snippet: 'print(f"X={round(robot.pos_x(),1)}, LiDAR={round(lidar.min_front(),2)}m")\n' },
];

export const RobotCodeStudio: React.FC<RobotCodeStudioProps> = ({
  telemetry,
  onSetScriptMotors,
  onClearScriptMotors,
  onSetHeadlights,
  onGetLiveSensors,
  onResetRobot,
}) => {
  const [editorMode, setEditorMode] = useState<'python' | 'blocks' | 'api'>('python');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(ROBOT_CODE_PRESETS[0].id);
  const [code, setCode] = useState<string>(ROBOT_CODE_PRESETS[0].code);
  const [blocks, setBlocks] = useState<RobotCodeBlock[]>(DEFAULT_CODE_BLOCKS);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [activeLine, setActiveLine] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [logs, setLogs] = useState<ConsoleEntry[]>([
    {
      id: 1,
      time: '00:00',
      text: 'Sẵn sàng! Chọn bài mẫu hoặc viết Python rồi bấm "Chạy Code" để điều khiển JetBot 5D.',
      level: 'info',
    },
  ]);

  const abortRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const consoleEndRef = useRef<HTMLDivElement | null>(null);
  const logSeqRef = useRef<number>(2);

  const appendLog = (text: string, level: ConsoleEntry['level'] = 'info') => {
    const now = new Date();
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    const id = logSeqRef.current++;
    setLogs((prev) => [...prev.slice(-60), { id, time: `${mm}:${ss}`, text, level }]);
  };

  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  // Abort active script safely if user switches out of Code tab
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      onClearScriptMotors();
    };
  }, [onClearScriptMotors]);

  const handleStop = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    onClearScriptMotors();
    setIsRunning(false);
    setActiveLine(null);
    appendLog('■ Đã dừng chương trình & ngắt nguồn 2 bánh xe.', 'warn');
  };

  const handleRunSource = async (sourceToRun: string) => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const ac = new AbortController();
    abortRef.current = ac;
    setErrorMsg(null);
    setIsRunning(true);
    setActiveLine(null);
    appendLog('▶ Bắt đầu biên dịch & chạy chương trình JetBot...', 'cmd');

    try {
      await runRobotProgram(
        sourceToRun,
        {
          setMotors: (l, r) => onSetScriptMotors(l, r),
          stop: () => onClearScriptMotors(),
          setHeadlights: (on) => onSetHeadlights(on),
          getSensors: () => onGetLiveSensors(),
          onLog: (msg, level = 'info') => appendLog(msg, level),
          onActiveLine: (ln) => setActiveLine(ln),
        },
        ac.signal
      );
      if (!ac.signal.aborted) {
        onClearScriptMotors();
        appendLog('✓ Chương trình chạy xong hoàn tất.', 'cmd');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      appendLog(`✖ Lỗi: ${msg}`, 'error');
      onClearScriptMotors();
    } finally {
      if (abortRef.current === ac) {
        abortRef.current = null;
        setIsRunning(false);
        setActiveLine(null);
      }
    }
  };

  const handleRunClick = () => {
    const source = editorMode === 'blocks' ? blocksToPythonCode(blocks) : code;
    if (editorMode === 'blocks') {
      setCode(source);
    }
    void handleRunSource(source);
  };

  const handleLoadPreset = (presetId: string) => {
    const preset = ROBOT_CODE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    if (isRunning) handleStop();
    setSelectedPresetId(preset.id);
    setCode(preset.code);
    if (preset.blocks) setBlocks(preset.blocks);
    setErrorMsg(null);
    setEditorMode('python');
    appendLog(`Đã nạp bài mẫu: "${preset.titleVi}"`, 'cmd');
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = code.slice(0, start) + '    ' + code.slice(end);
      setCode(next);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 4;
      });
    }
  };

  const insertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      setCode((prev) => prev + '\n' + snippet);
      return;
    }
    const start = el.selectionStart ?? code.length;
    const end = el.selectionEnd ?? code.length;
    const next = code.slice(0, start) + snippet + code.slice(end);
    setCode(next);
    setErrorMsg(null);
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = start + snippet.length;
    });
  };

  const addBlock = (type: RobotCodeBlockType) => {
    const id = `blk_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const defaults: Record<RobotCodeBlockType, Partial<RobotCodeBlock>> = {
      forward: { speed: 0.65, duration: 1.2 },
      backward: { speed: 0.5, duration: 1.0 },
      left: { speed: 0.55, duration: 0.8 },
      right: { speed: 0.55, duration: 0.8 },
      motors: { leftSpeed: 0.7, rightSpeed: 0.35, duration: 1.5 },
      sleep: { duration: 1.0 },
      repeat: { count: 4 },
      if_obstacle: { threshold: 1.3, turnDir: 'left' },
      headlights: { headlightsOn: true },
      print: { message: 'JetBot đang chạy tốt!' },
      stop: {},
    };
    setBlocks((prev) => [...prev, { id, type, ...defaults[type] }]);
  };

  const updateBlock = (id: string, patch: Partial<RobotCodeBlock>) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const moveBlock = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= blocks.length) return;
    setBlocks((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const removeBlock = (id: string) => {
    setBlocks((prev) => prev.filter((b) => b.id !== id));
  };

  const handleSyncBlocksToPython = () => {
    const py = blocksToPythonCode(blocks);
    setCode(py);
    setEditorMode('python');
    appendLog('Đã xuất các khối lệnh thành mã nguồn Python.', 'cmd');
  };

  const lineNumbers = code.split('\n');

  return (
    <section
      aria-label="Studio Lập Trình JetBot"
      className="absolute top-3 bottom-3 left-3 z-20 w-[calc(100%-1.5rem)] sm:w-[465px] lg:w-[500px] bg-slate-950/95 border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
    >
      {/* 1. Studio Header */}
      <div className="px-3.5 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center space-x-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
            <Code2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-extrabold text-white truncate">
              Lập Trình Xe JetBot (Python IDE)
            </h2>
            <p className="text-[10px] text-slate-400 truncate">
              Viết code trực tiếp &bull; Xe 3D thực thi thời gian thực
            </p>
          </div>
        </div>

        <span
          className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border shrink-0 ${
            isRunning
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
              : 'bg-slate-800 text-slate-300 border-slate-700'
          }`}
        >
          {isRunning ? (activeLine ? `CHẠY DÒNG #${activeLine}` : 'ĐANG CHẠY') : 'SẴN SÀNG'}
        </span>
      </div>

      {/* 2. Mode Switcher + Run Controls */}
      <div className="px-3 py-2 bg-slate-900/70 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center space-x-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
          <button
            type="button"
            onClick={() => setEditorMode('python')}
            className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
              editorMode === 'python'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Code Python</span>
          </button>
          <button
            type="button"
            onClick={() => setEditorMode('blocks')}
            className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
              editorMode === 'blocks'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Blocks className="w-3.5 h-3.5" />
            <span>Xếp Khối</span>
          </button>
          <button
            type="button"
            onClick={() => setEditorMode('api')}
            className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
              editorMode === 'api'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Hàm API</span>
          </button>
        </div>

        <div className="flex items-center space-x-1.5">
          <button
            type="button"
            onClick={handleRunClick}
            className="flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold transition shadow-md shadow-emerald-600/20"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Chạy Code</span>
          </button>

          <button
            type="button"
            onClick={handleStop}
            disabled={!isRunning}
            className={`flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition ${
              isRunning
                ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-500'
                : 'bg-slate-800/60 text-slate-500 border-slate-700 cursor-not-allowed'
            }`}
          >
            <Square className="w-3 h-3 fill-current" />
            <span>Dừng</span>
          </button>

          <button
            type="button"
            onClick={() => {
              handleStop();
              onResetRobot();
              appendLog('↺ Đã đưa xe về tâm bản đồ (X=0, Z=0).', 'cmd');
            }}
            title="Đưa xe về gốc tọa độ (0,0)"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 3. Preset Library Bar */}
      <div className="px-3 py-1.5 bg-slate-950 border-b border-slate-800/80 flex flex-wrap items-center gap-1 shrink-0">
        <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        <span className="text-[10px] font-bold text-slate-400 shrink-0 mr-0.5">Bài mẫu:</span>
        {ROBOT_CODE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => handleLoadPreset(preset.id)}
            title={preset.descriptionVi}
            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border whitespace-nowrap transition ${
              selectedPresetId === preset.id
                ? 'bg-emerald-950/90 text-emerald-300 border-emerald-500/60'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-600'
            }`}
          >
            {preset.titleVi}
          </button>
        ))}
      </div>

      {/* 4. Main Workspace Body */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {editorMode === 'python' && (
          <>
            {/* Code Editor with Line Gutter */}
            <div className="flex-1 min-h-0 flex bg-[#090d16] font-mono text-xs overflow-hidden relative">
              <div
                aria-hidden="true"
                className="w-10 py-2.5 bg-slate-950 border-r border-slate-800/80 text-right select-none overflow-hidden shrink-0"
              >
                {lineNumbers.map((_, idx) => {
                  const ln = idx + 1;
                  const isActive = activeLine === ln;
                  return (
                    <div
                      key={ln}
                      className={`px-2 leading-5 text-[11px] ${
                        isActive ? 'bg-emerald-500/25 text-emerald-300 font-bold' : 'text-slate-600'
                      }`}
                    >
                      {ln}
                    </div>
                  );
                })}
              </div>

              <textarea
                ref={textareaRef}
                aria-label="Trình soạn thảo mã Python cho JetBot"
                spellCheck={false}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                onKeyDown={handleEditorKeyDown}
                className="flex-1 w-full h-full py-2.5 px-3 bg-transparent text-emerald-100 leading-5 resize-none focus:outline-none overflow-auto font-mono text-xs selection:bg-emerald-500/30"
              />
            </div>

            {/* Quick Snippets Bar */}
            <div className="px-2.5 py-1.5 bg-slate-900 border-t border-slate-800 flex items-center space-x-1 overflow-x-auto shrink-0">
              <span className="text-[10px] text-slate-400 font-bold shrink-0 mr-1">Chèn nhanh:</span>
              {QUICK_SNIPPETS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => insertSnippet(item.snippet)}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 font-mono text-[10px] whitespace-nowrap transition"
                >
                  + {item.label}
                </button>
              ))}
            </div>
          </>
        )}

        {editorMode === 'blocks' && (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-slate-950">
            {/* Block Palette */}
            <div className="p-2.5 border-b border-slate-800 bg-slate-900/60 shrink-0">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Thêm khối lệnh vào chuỗi:
                </span>
                <button
                  type="button"
                  onClick={handleSyncBlocksToPython}
                  className="text-[10px] font-bold text-emerald-400 hover:text-emerald-300 underline"
                >
                  Xuất sang Python &rarr;
                </button>
              </div>
              <div className="flex flex-wrap gap-1">
                {(Object.keys(BLOCK_LABELS) as RobotCodeBlockType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => addBlock(type)}
                    className={`flex items-center space-x-1 px-2 py-1 rounded-md text-[10px] font-bold border transition hover:brightness-110 ${BLOCK_LABELS[type].badgeClass}`}
                  >
                    <Plus className="w-3 h-3" />
                    <span>{BLOCK_LABELS[type].label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Active Block Sequence */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
              {blocks.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-500">
                  Chưa có khối lệnh nào. Hãy bấm các nút phía trên để thêm!
                </div>
              ) : (
                blocks.map((blk, idx) => (
                  <div
                    key={blk.id}
                    className="flex items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-2 text-[11px]"
                  >
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <span className="text-[10px] font-mono text-slate-500 w-4">{idx + 1}.</span>
                      <span
                        className={`px-2 py-0.5 rounded font-bold border text-[10px] ${BLOCK_LABELS[blk.type].badgeClass}`}
                      >
                        {BLOCK_LABELS[blk.type].label}
                      </span>

                      {(blk.type === 'forward' ||
                        blk.type === 'backward' ||
                        blk.type === 'left' ||
                        blk.type === 'right') && (
                        <div className="flex items-center gap-1.5 text-slate-300">
                          <label className="text-[10px] text-slate-400">Tốc độ:</label>
                          <input
                            type="number"
                            step="0.05"
                            min="0.1"
                            max="1"
                            value={blk.speed ?? 0.6}
                            onChange={(e) => updateBlock(blk.id, { speed: parseFloat(e.target.value) || 0.5 })}
                            className="w-14 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-emerald-300 font-mono text-[11px]"
                          />
                          <label className="text-[10px] text-slate-400">Giây:</label>
                          <input
                            type="number"
                            step="0.1"
                            min="0.1"
                            max="10"
                            value={blk.duration ?? 1.0}
                            onChange={(e) => updateBlock(blk.id, { duration: parseFloat(e.target.value) || 1.0 })}
                            className="w-14 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-cyan-300 font-mono text-[11px]"
                          />
                        </div>
                      )}

                      {blk.type === 'motors' && (
                        <div className="flex items-center gap-1 text-slate-300">
                          <span className="text-[10px] text-slate-400">L:</span>
                          <input
                            type="number"
                            step="0.1"
                            min="-1"
                            max="1"
                            value={blk.leftSpeed ?? 0.6}
                            onChange={(e) => updateBlock(blk.id, { leftSpeed: parseFloat(e.target.value) || 0 })}
                            className="w-12 bg-slate-950 border border-slate-700 rounded px-1 py-0.5 text-blue-300 font-mono text-[11px]"
                          />
                          <span className="text-[10px] text-slate-400">R:</span>
                          <input
                            type="number"
                            step="0.1"
                            min="-1"
                            max="1"
                            value={blk.rightSpeed ?? 0.6}
                            onChange={(e) => updateBlock(blk.id, { rightSpeed: parseFloat(e.target.value) || 0 })}
                            className="w-12 bg-slate-950 border border-slate-700 rounded px-1 py-0.5 text-blue-300 font-mono text-[11px]"
                          />
                          <span className="text-[10px] text-slate-400">s:</span>
                          <input
                            type="number"
                            step="0.1"
                            min="0.1"
                            max="10"
                            value={blk.duration ?? 1.0}
                            onChange={(e) => updateBlock(blk.id, { duration: parseFloat(e.target.value) || 1.0 })}
                            className="w-12 bg-slate-950 border border-slate-700 rounded px-1 py-0.5 text-cyan-300 font-mono text-[11px]"
                          />
                        </div>
                      )}

                      {blk.type === 'sleep' && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] text-slate-400">Thời gian (s):</span>
                          <input
                            type="number"
                            step="0.1"
                            min="0.1"
                            max="15"
                            value={blk.duration ?? 1.0}
                            onChange={(e) => updateBlock(blk.id, { duration: parseFloat(e.target.value) || 1.0 })}
                            className="w-14 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-cyan-300 font-mono text-[11px]"
                          />
                        </div>
                      )}

                      {blk.type === 'repeat' && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] text-slate-400">Số lần các lệnh bên dưới:</span>
                          <input
                            type="number"
                            min="1"
                            max="20"
                            value={blk.count ?? 4}
                            onChange={(e) => updateBlock(blk.id, { count: parseInt(e.target.value, 10) || 1 })}
                            className="w-14 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-purple-300 font-mono text-[11px]"
                          />
                        </div>
                      )}

                      {blk.type === 'if_obstacle' && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] text-slate-400">&lt;</span>
                          <input
                            type="number"
                            step="0.1"
                            min="0.5"
                            max="5"
                            value={blk.threshold ?? 1.3}
                            onChange={(e) => updateBlock(blk.id, { threshold: parseFloat(e.target.value) || 1.3 })}
                            className="w-12 bg-slate-950 border border-slate-700 rounded px-1 py-0.5 text-rose-300 font-mono text-[11px]"
                          />
                          <span className="text-[10px] text-slate-400">m &rarr; Né:</span>
                          <select
                            value={blk.turnDir ?? 'left'}
                            onChange={(e) =>
                              updateBlock(blk.id, { turnDir: e.target.value === 'right' ? 'right' : 'left' })
                            }
                            className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-cyan-300 text-[11px]"
                          >
                            <option value="left">Trái</option>
                            <option value="right">Phải</option>
                          </select>
                        </div>
                      )}

                      {blk.type === 'headlights' && (
                        <button
                          type="button"
                          onClick={() => updateBlock(blk.id, { headlightsOn: !blk.headlightsOn })}
                          className={`px-2 py-0.5 rounded font-bold text-[10px] border ${
                            blk.headlightsOn
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          {blk.headlightsOn ? 'BẬT ĐÈN' : 'TẮT ĐÈN'}
                        </button>
                      )}

                      {blk.type === 'print' && (
                        <input
                          type="text"
                          value={blk.message ?? ''}
                          onChange={(e) => updateBlock(blk.id, { message: e.target.value })}
                          className="w-40 bg-slate-950 border border-slate-700 rounded px-2 py-0.5 text-indigo-200 text-[11px]"
                          placeholder="Nội dung..."
                        />
                      )}
                    </div>

                    <div className="flex items-center space-x-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveBlock(idx, -1)}
                        className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-400"
                        title="Di chuyển lên"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveBlock(idx, 1)}
                        className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-400"
                        title="Di chuyển xuống"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeBlock(blk.id)}
                        className="p-1 rounded bg-slate-800 hover:bg-rose-900/60 text-rose-400"
                        title="Xóa khối"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {editorMode === 'api' && (
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs text-slate-300 bg-slate-950">
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5">
              <h3 className="font-bold text-emerald-400">1. Điều Khiển Chuyển Động (`Robot`)</h3>
              <ul className="space-y-1 font-mono text-[11px]">
                <li><code className="text-cyan-300">robot.forward(0.6)</code> — Tiến thẳng (0.0 đến 1.0)</li>
                <li><code className="text-cyan-300">robot.backward(0.5)</code> — Lùi lại</li>
                <li><code className="text-cyan-300">robot.left(0.55)</code> — Xoay tại chỗ sang trái</li>
                <li><code className="text-cyan-300">robot.right(0.55)</code> — Xoay tại chỗ sang phải</li>
                <li><code className="text-cyan-300">robot.set_motors(L, R)</code> — Tốc độ 2 bánh độc lập (-1..1)</li>
                <li><code className="text-cyan-300">robot.stop()</code> — Phanh dừng 2 động cơ</li>
                <li><code className="text-cyan-300">robot.set_headlights(True)</code> — Bật / tắt đèn pha LED</li>
                <li><code className="text-cyan-300">time.sleep(1.5)</code> — Giữ trạng thái trong N giây</li>
              </ul>
            </div>

            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5">
              <h3 className="font-bold text-cyan-400">2. Đọc Cảm Biến Thời Gian Thực</h3>
              <ul className="space-y-1 font-mono text-[11px]">
                <li><code className="text-amber-300">lidar.min_front()</code> — Khoảng cách vật cản phía trước (m)</li>
                <li><code className="text-amber-300">lidar.min_left()</code> / <code className="text-amber-300">lidar.min_right()</code> — Trái / Phải (m)</li>
                <li><code className="text-amber-300">robot.line_error()</code> — Độ lệch vạch (-1.0 .. +1.0)</li>
                <li><code className="text-amber-300">robot.line_detected()</code> — True nếu thấy vạch dẫn hướng</li>
                <li><code className="text-amber-300">robot.pos_x()</code> / <code className="text-amber-300">robot.pos_z()</code> — Tọa độ trên bản đồ</li>
                <li><code className="text-amber-300">robot.elevation()</code> — Cao độ 3D đang đứng (m)</li>
              </ul>
            </div>

            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5">
              <h3 className="font-bold text-purple-400">3. Cấu Trúc Lệnh Python Hỗ Trợ</h3>
              <p className="text-[11px] text-slate-400">
                Hỗ trợ đầy đủ biến số, phép toán, f-string <code className="text-slate-200">print(f&quot;...&quot;)</code>, vòng lặp <code className="text-slate-200">for i in range(n):</code>, <code className="text-slate-200">while True:</code>, rẽ nhánh <code className="text-slate-200">if / elif / else</code>, <code className="text-slate-200">break</code> và <code className="text-slate-200">continue</code>.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* 5. Error Banner (if syntax/runtime error) */}
      {errorMsg && (
        <div className="px-3 py-1.5 bg-rose-950/90 border-t border-rose-500/60 flex items-center space-x-2 text-[11px] text-rose-200 shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span className="truncate font-medium">{errorMsg}</span>
        </div>
      )}

      {/* 6. Live Telemetry Strip + Serial Output Terminal */}
      <div className="h-36 border-t border-slate-800 bg-slate-950 flex flex-col shrink-0">
        <div className="px-3 py-1 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between text-[10px] font-mono">
          <div className="flex items-center space-x-2.5 text-slate-300">
            <span className="flex items-center space-x-1 text-emerald-400 font-bold">
              <Terminal className="w-3 h-3" />
              <span>CONSOLE</span>
            </span>
            <span className="text-cyan-300">
              LiDAR: {telemetry.closestObstacleDist.toFixed(2)}m
            </span>
            <span className="text-slate-400 hidden sm:inline">
              X:{telemetry.posX.toFixed(1)} Z:{telemetry.posZ.toFixed(1)}
            </span>
            <span className="text-amber-300">
              RPM {telemetry.leftMotorSpeed}/{telemetry.rightMotorSpeed}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setLogs([])}
            className="text-slate-400 hover:text-white transition flex items-center space-x-1"
            title="Xóa nhật ký"
          >
            <Trash2 className="w-3 h-3" />
            <span>Xóa</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-1.5 font-mono text-[11px] space-y-0.5">
          {logs.map((entry) => (
            <div
              key={entry.id}
              className={`flex items-start space-x-2 leading-4 ${
                entry.level === 'error'
                  ? 'text-rose-400'
                  : entry.level === 'warn'
                  ? 'text-amber-300'
                  : entry.level === 'cmd'
                  ? 'text-emerald-400'
                  : 'text-slate-300'
              }`}
            >
              <span className="text-slate-600 shrink-0">[{entry.time}]</span>
              <span className="break-words">{entry.text}</span>
            </div>
          ))}
          <div ref={consoleEndRef} />
        </div>
      </div>
    </section>
  );
};
