/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useEffect, useState, useCallback } from 'react';
import { JetBotSceneManager } from './components/3d/SceneManager';
import { TopNav } from './components/ui/TopNav';
import { ModeTabs, ActiveTab } from './components/ui/ModeTabs';
import { ControlDock } from './components/ui/ControlDock';
import { SensorPanel } from './components/ui/SensorPanel';
import { ComponentInspector } from './components/ui/ComponentInspector';
import { ComponentHotspots3D } from './components/ui/ComponentHotspots3D';
import { DocsModal } from './components/ui/DocsModal';
import { CameraOverlayHUD } from './components/ui/CameraOverlayHUD';
import { Model3DStudio } from './components/ui/Model3DStudio';
import { MapRadarHUD } from './components/ui/MapRadarHUD';
import { Sim5DPanel } from './components/ui/Sim5DPanel';
import { Weather5DPanel } from './components/ui/Weather5DPanel';
import { GhostReplayPanel } from './components/ui/GhostReplayPanel';
import { RobotCodeStudio } from './components/ui/RobotCodeStudio';
import { Globe2, Orbit, Waves, Trees, Flag, TreePine } from 'lucide-react';
import { SIMULATION_MAPS, compute5DGraphicsVisuals } from './utils/robotics';
import { soundEngine } from './utils/audio';
import type { RobotLiveSensorSnapshot } from './utils/robotCodeRunner';
import {
  CameraViewMode,
  ComponentHotspot,
  ComponentViewMode,
  DisplayQuality,
  DriveDirection,
  DriveInputs,
  EnvironmentTheme,
  LidarScanPoint,
  LineTrackId,
  MapZoneId,
  ModelVariant,
  RenderShaderStyle,
  SimulationMapId,
  TelemetryData,
  TimeScaleOption,
  WeatherType,
  GhostReplaySnapshot,
} from './types/jetbot';

const HEADER_MAP_ICONS: Record<SimulationMapId, React.ComponentType<{ className?: string }>> = {
  original: Globe2,
  moon: Orbit,
  ocean: Waves,
  meadow: Trees,
  racetrack: Flag,
  christmas_forest: TreePine,
};


const initialTelemetry: TelemetryData = {
  leftMotorSpeed: 0,
  rightMotorSpeed: 0,
  linearVelocity: 0,
  angularVelocity: 0,
  batteryVoltage: 12.4,
  batteryPercent: 88,
  wifiSignalDbm: -42,
  cpuTemp: 46,
  gpuUsage: 12,
  closestObstacleDist: 3.8,
  headingDeg: 0,
  currentMode: 'manual',
  posX: 0,
  posZ: 0,
  autoStatus: 'MANUAL',
  targetGapDeg: 0,
  lineError: 0,
  lineDetected: false,
  lineConfidence: 0,
  activeTrackId: 'roundabout',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const managerRef = useRef<JetBotSceneManager | null>(null);

  // Application State
  const [activeTab, setActiveTab] = useState<ActiveTab>('sim');
  const activeTabRef = useRef<ActiveTab>(activeTab);
  activeTabRef.current = activeTab;
  const [telemetry, setTelemetry] = useState<TelemetryData>(initialTelemetry);
  const [lidarPoints, setLidarPoints] = useState<LidarScanPoint[]>([]);
  const [closestDist, setClosestDist] = useState<number>(3.8);

  // Controls State
  const [speedPercent, setSpeedPercent] = useState<number>(80);
  const [isAutopilot, setIsAutopilot] = useState<boolean>(false);
  const [isLineFollower, setIsLineFollower] = useState<boolean>(false);
  const [lineTrack, setLineTrack] = useState<LineTrackId>('auto');
  const [cameraMode, setCameraMode] = useState<CameraViewMode>('orbit');
  const [explodeProgress, setExplodeProgress] = useState<number>(0);
  const [selectedCompId, setSelectedCompId] = useState<string>('wheels');
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isDocsOpen, setIsDocsOpen] = useState<boolean>(false);
  const [hotspots, setHotspots] = useState<ComponentHotspot[]>([]);
  const [areHotspotsVisible, setAreHotspotsVisible] = useState<boolean>(true);
  const [hoveredComponent, setHoveredComponent] = useState<{ id: string; nameVi: string; clientX: number; clientY: number } | null>(null);

  // Proving Ground, 4-Map & 5D Realism Controls State
  const [currentMap, setCurrentMap] = useState<SimulationMapId>('original');
  const [headlightsOn, setHeadlightsOn] = useState<boolean>(true);
  const [laserBeamOn, setLaserBeamOn] = useState<boolean>(true);
  const [currentTheme, setCurrentTheme] = useState<EnvironmentTheme>('cyber_lab');
  const [weather, setWeather] = useState<WeatherType>('clear');
  const [timeScale, setTimeScale] = useState<TimeScaleOption>(1);
  const [dynamicTraffic, setDynamicTraffic] = useState<boolean>(true);
  const [hapticFeedback, setHapticFeedback] = useState<boolean>(true);
  const [thermalHud, setThermalHud] = useState<boolean>(false);
  const [graphics5d, setGraphics5d] = useState<boolean>(true);
  const [driftPhysics, setDriftPhysics] = useState<boolean>(false);
  const [isZenMode, setIsZenMode] = useState<boolean>(false);
  const [displayQuality, setDisplayQuality] = useState<DisplayQuality>('balanced');
  const [ghostState, setGhostState] = useState<GhostReplaySnapshot>({
    status: 'idle',
    isRecording: false,
    activeRecordingId: null,
    activeRecordingName: null,
    activeRecordingMapId: null,
    recordingDurationSec: 0,
    recordingDistanceMeters: 0,
    recordingFrameCount: 0,
    recentBufferFrames: 0,
    playbackTimeSec: 0,
    playbackDurationSec: 0,
    playbackSpeed: 1,
    loopEnabled: true,
    showNeonTrail: true,
    ghostPose: null,
    activeTrailPreview: [],
    savedRecordings: [],
  });

  // Persistent 3D Model Studio State (preserved across tab switches)
  const [studioStyle, setStudioStyle] = useState<RenderShaderStyle>('pbr');
  const [studioColorHex, setStudioColorHex] = useState<number>(0x15803d);
  const [studioVariant, setStudioVariant] = useState<ModelVariant>('rplidar');
  const [studioShowDimensions, setStudioShowDimensions] = useState<boolean>(false);
  const [studioAutoRotate, setStudioAutoRotate] = useState<boolean>(false);
  const [studioRotateSpeed, setStudioRotateSpeed] = useState<number>(1.0);
  const [studioSelectedPartId, setStudioSelectedPartId] = useState<string | null>(null);
  const [studioPartVisibilities, setStudioPartVisibilities] = useState<Record<string, boolean>>({
    wheels: true,
    motorBoard: true,
    jetsonNano: true,
    ports: true,
    lidar: true,
    camera: true,
    antennas: true,
    stereo: false,
  });

  // Initialize Three.js SceneManager once
  useEffect(() => {
    if (!mountRef.current) return;

    const manager = new JetBotSceneManager(mountRef.current, {
      onTelemetryUpdate: (data) => {
        setTelemetry(data);
      },
      onLidarScan: (points, minDist) => {
        setLidarPoints(points);
        setClosestDist(minDist);
      },
      onComponentSelect: (compId) => {
        if (!compId) return;
        if (activeTabRef.current === 'model3d') {
          setStudioSelectedPartId(compId);
          managerRef.current?.setHighlightedPart(compId);
        } else {
          setSelectedCompId(compId);
          setActiveTab('anatomy');
          managerRef.current?.setHotspotsEnabled(true);
          managerRef.current?.setInspectionOrbitRange(true);
          managerRef.current?.setHighlightedPart(compId);
        }
      },
      onComponentHover: (info) => {
        setHoveredComponent(info);
      },
      onHotspotsUpdate: (pts) => {
        setHotspots(pts);
      },
      onGhostUpdate: (snap) => {
        setGhostState(snap);
      },
    });

    managerRef.current = manager;

    return () => {
      manager.destroy();
      managerRef.current = null;
    };
  }, []);

  // Handlers for ControlDock
  const handleDriveStart = useCallback((dir: DriveDirection) => {
    managerRef.current?.setDriveDirection(dir);
  }, []);

  const handleDriveStop = useCallback(() => {
    managerRef.current?.setDriveDirection('stop');
  }, []);

  const handleDriveInputs = useCallback((inputs: Partial<DriveInputs>) => {
    managerRef.current?.setDriveInputs(inputs);
  }, []);

  const handleSpeedChange = useCallback((val: number) => {
    setSpeedPercent(val);
    managerRef.current?.setSpeedPercent(val);
  }, []);

  const handleToggleAutopilot = useCallback(() => {
    setIsAutopilot((prev) => {
      const next = !prev;
      if (next) setIsLineFollower(false);
      managerRef.current?.setAutopilot(next);
      return next;
    });
  }, []);

  const handleToggleLineFollower = useCallback(() => {
    setIsLineFollower((prev) => {
      const next = !prev;
      if (next) setIsAutopilot(false);
      managerRef.current?.setLineFollower(next);
      return next;
    });
  }, []);

  const handleSelectLineTrack = useCallback((trackId: LineTrackId, warpToTrack = true) => {
    setLineTrack(trackId);
    managerRef.current?.setLineTrack(trackId, warpToTrack && trackId !== 'auto');
    if (trackId !== 'auto') {
      setIsAutopilot(false);
      setIsLineFollower(true);
      managerRef.current?.setLineFollower(true);
    }
  }, []);

  const handleCameraChange = useCallback((mode: CameraViewMode) => {
    setCameraMode(mode);
    managerRef.current?.setCameraView(mode);
  }, []);

  const handleExplodeChange = useCallback((val: number) => {
    setExplodeProgress(val);
    managerRef.current?.setExplodedView(val);
  }, []);

  const handleResetPos = useCallback(() => {
    managerRef.current?.resetRobotPosition();
    managerRef.current?.setAutopilot(false);
    managerRef.current?.setLineFollower(false);
    setIsAutopilot(false);
    setIsLineFollower(false);
    setLineTrack('auto');
    setCameraMode('orbit');
  }, []);

  const handleToggleMute = useCallback(() => {
    const muted = soundEngine.toggleMute();
    setIsMuted(muted);
  }, []);

  // 3D Model Studio Handlers
  const handleSetRenderStyle = useCallback((style: RenderShaderStyle) => {
    setStudioStyle(style);
    managerRef.current?.setRenderStyle(style);
  }, []);

  const handleSetChassisColor = useCallback((hex: number) => {
    setStudioColorHex(hex);
    managerRef.current?.setChassisColor(hex);
  }, []);

  const handleSetPartVisibility = useCallback((partId: string, visible: boolean) => {
    setStudioPartVisibilities((prev) => ({ ...prev, [partId]: visible }));
    managerRef.current?.setPartVisibility(partId, visible);
  }, []);

  const handleSetAllPartsVisibility = useCallback((visible: boolean) => {
    setStudioPartVisibilities((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((k) => {
        next[k] = visible;
        managerRef.current?.setPartVisibility(k, visible);
      });
      return next;
    });
  }, []);

  const handleSetDimensionsVisible = useCallback((visible: boolean) => {
    setStudioShowDimensions(visible);
    managerRef.current?.setDimensionsVisible(visible);
  }, []);

  const handleSetModelVariant = useCallback((variant: ModelVariant) => {
    setStudioVariant(variant);
    setStudioPartVisibilities((prev) => ({
      ...prev,
      lidar: variant === 'rplidar',
      camera: variant !== 'stereo',
      stereo: variant === 'stereo',
    }));
    managerRef.current?.setModelVariant(variant);
  }, []);

  const handleSetAutoRotate = useCallback((enabled: boolean, speed?: number) => {
    setStudioAutoRotate(enabled);
    if (speed !== undefined) setStudioRotateSpeed(speed);
    managerRef.current?.setAutoRotate(enabled, speed);
  }, []);

  const handleSetPresetView = useCallback((view: 'isometric' | 'top' | 'front' | 'side' | 'bottom') => {
    managerRef.current?.setPresetView(view);
  }, []);

  const handleCaptureSnapshot = useCallback(() => {
    const dataUrl = managerRef.current?.captureSnapshot();
    if (dataUrl) {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `jetbot_3d_snapshot_${Date.now()}.png`;
      a.click();
    }
  }, []);

  const handleFocusPartIn3D = useCallback((partId: string, mode: ComponentViewMode, zoomToPart = false) => {
    setSelectedCompId(partId);
    if (mode === 'solo') {
      managerRef.current?.focusOnComponent(partId, 'solo');
    } else if (mode === 'ghost') {
      managerRef.current?.focusOnComponent(partId, 'ghost');
    } else if (zoomToPart) {
      managerRef.current?.focusOnComponent(partId, 'none');
    } else {
      managerRef.current?.focusOnComponent(null, 'none');
      managerRef.current?.setHighlightedPart(partId);
    }
  }, []);

  const handleSelectStudioPart = useCallback((partId: string | null) => {
    setStudioSelectedPartId(partId);
    managerRef.current?.setHighlightedPart(partId);
  }, []);

  const handleFocusStudioPart = useCallback((partId: string) => {
    setStudioSelectedPartId(partId);
    managerRef.current?.focusOnComponent(partId, 'none');
    managerRef.current?.setHighlightedPart(partId);
  }, []);

  const handleResetFullView = useCallback(() => {
    managerRef.current?.focusOnComponent(null, 'none');
  }, []);

  const handleSelectZone = useCallback((zoneId: MapZoneId) => {
    managerRef.current?.teleportToZone(zoneId);
  }, []);

  const handleSelectTheme = useCallback((theme: EnvironmentTheme) => {
    setCurrentTheme(theme);
    managerRef.current?.setEnvironmentTheme(theme);
  }, []);

  const handleToggleHeadlights = useCallback(() => {
    const next = managerRef.current?.toggleHeadlights();
    if (next !== undefined) setHeadlightsOn(next);
  }, []);

  const handleSelectMap = useCallback((mapId: SimulationMapId) => {
    setCurrentMap(mapId);
    managerRef.current?.setMap(mapId);
    const activeTheme = managerRef.current?.getEnvironmentTheme();
    if (activeTheme) {
      setCurrentTheme(activeTheme);
    }
    setIsAutopilot(false);
    setIsLineFollower(false);
    managerRef.current?.setAutopilot(false);
    managerRef.current?.setLineFollower(false);
  }, []);

  const handleToggleLaserBeam = useCallback(() => {
    const next = managerRef.current?.toggleLaserBeam();
    if (next !== undefined) setLaserBeamOn(next);
  }, []);

  const handleSelectWeather = useCallback((w: WeatherType) => {
    setWeather(w);
    managerRef.current?.setWeather(w);
  }, []);

  const handleSelectTimeScale = useCallback((scale: TimeScaleOption) => {
    setTimeScale(scale);
    managerRef.current?.setTimeScale(scale);
  }, []);

  const handleToggleDynamicTraffic = useCallback(() => {
    setDynamicTraffic((prev) => {
      const next = !prev;
      managerRef.current?.setDynamicTraffic(next);
      return next;
    });
  }, []);

  const handleToggleHapticFeedback = useCallback(() => {
    setHapticFeedback((prev) => {
      const next = !prev;
      managerRef.current?.setHapticFeedback(next);
      return next;
    });
  }, []);

  const handleToggleThermalHud = useCallback(() => {
    setThermalHud((prev) => {
      soundEngine.playClick();
      return !prev;
    });
  }, []);

  const handleToggleGraphics5D = useCallback(() => {
    setGraphics5d((prev) => {
      const next = !prev;
      managerRef.current?.setGraphics5DEnabled(next);
      return next;
    });
  }, []);

  const handleToggleDriftPhysics = useCallback(() => {
    setDriftPhysics((prev) => {
      const next = !prev;
      managerRef.current?.setDriftPhysicsEnabled(next);
      return next;
    });
  }, []);

  const handleToggleZenMode = useCallback(() => {
    setIsZenMode((prev) => {
      soundEngine.playClick();
      return !prev;
    });
  }, []);

  const handleChangeDisplayQuality = useCallback((quality: DisplayQuality) => {
    setDisplayQuality(quality);
    managerRef.current?.setDisplayQuality(quality);
  }, []);

  const handleSetScriptMotors = useCallback((leftNorm: number, rightNorm: number) => {
    setIsAutopilot(false);
    setIsLineFollower(false);
    managerRef.current?.setScriptMotorCommand(leftNorm, rightNorm);
  }, []);

  const handleClearScriptMotors = useCallback(() => {
    managerRef.current?.clearScriptMotorCommand();
  }, []);

  const handleSetHeadlightsScript = useCallback((on: boolean) => {
    setHeadlightsOn(on);
    managerRef.current?.setHeadlights(on);
  }, []);

  // Ghost Replay 5D Handlers
  const handleStartGhostRecording = useCallback(() => {
    managerRef.current?.startGhostRecording();
  }, []);

  const handleStopAndSaveGhostRecording = useCallback(() => {
    managerRef.current?.stopAndSaveGhostRecording();
  }, []);

  const handleCancelGhostRecording = useCallback(() => {
    managerRef.current?.cancelGhostRecording();
  }, []);

  const handleSaveRecentTrail = useCallback(() => {
    managerRef.current?.saveRecentTrailAsGhost();
  }, []);

  const handleSelectGhostRecording = useCallback((id: string) => {
    managerRef.current?.selectGhostRecording(id);
    const activeMap = managerRef.current?.getMap();
    const activeTheme = managerRef.current?.getEnvironmentTheme();
    if (activeMap) setCurrentMap(activeMap);
    if (activeTheme) setCurrentTheme(activeTheme);
  }, []);

  const handleDeleteGhostRecording = useCallback((id: string) => {
    managerRef.current?.deleteGhostRecording(id);
  }, []);

  const handlePlayGhost = useCallback(() => {
    managerRef.current?.playGhostReplay();
    const activeMap = managerRef.current?.getMap();
    const activeTheme = managerRef.current?.getEnvironmentTheme();
    if (activeMap) setCurrentMap(activeMap);
    if (activeTheme) setCurrentTheme(activeTheme);
  }, []);

  const handlePauseGhost = useCallback(() => {
    managerRef.current?.pauseGhostReplay();
  }, []);

  const handleRestartGhost = useCallback(() => {
    managerRef.current?.restartGhostReplay();
    const activeMap = managerRef.current?.getMap();
    const activeTheme = managerRef.current?.getEnvironmentTheme();
    if (activeMap) setCurrentMap(activeMap);
    if (activeTheme) setCurrentTheme(activeTheme);
  }, []);

  const handleSeekGhost = useCallback((progress01: number) => {
    managerRef.current?.seekGhostReplay(progress01);
  }, []);

  const handleSetGhostSpeed = useCallback((speed: 0.5 | 1 | 2) => {
    managerRef.current?.setGhostPlaybackSpeed(speed);
  }, []);

  const handleToggleGhostLoop = useCallback(() => {
    managerRef.current?.setGhostLoop(!ghostState.loopEnabled);
  }, [ghostState.loopEnabled]);

  const handleToggleGhostTrailVisible = useCallback(() => {
    managerRef.current?.setGhostTrailVisible(!ghostState.showNeonTrail);
  }, [ghostState.showNeonTrail]);

  const handleGetLiveSensors = useCallback((): RobotLiveSensorSnapshot => {
    return (
      managerRef.current?.getLiveSensorSnapshot() ?? {
        minFront: 14,
        minLeft: 14,
        minRight: 14,
        lineError: 0,
        lineDetected: false,
        posX: 0,
        posZ: 0,
        headingDeg: 0,
        elevationY: 0,
        activeTrackId: 'roundabout',
      }
    );
  }, []);

  const handleTabSelect = (tab: ActiveTab) => {
    setActiveTab(tab);
    managerRef.current?.setHotspotsEnabled(tab === 'anatomy');
    managerRef.current?.setInspectionOrbitRange(tab === 'model3d' || tab === 'anatomy');
    managerRef.current?.setDimensionsVisible(tab === 'model3d' ? studioShowDimensions : false);

    if (tab !== 'code') {
      managerRef.current?.clearScriptMotorCommand();
    }

    if (tab === 'cmu') {
      setIsDocsOpen(true);
    } else if (tab === 'anatomy') {
      handleDriveStop();
      setIsAutopilot(false);
      setIsLineFollower(false);
      setStudioAutoRotate(false);
      managerRef.current?.resetTurntableHeading();
      const nextExp = explodeProgress < 0.2 ? 0.65 : explodeProgress;
      if (explodeProgress < 0.2) {
        handleExplodeChange(nextExp);
      }
      managerRef.current?.focusOnComponent(null, 'none');
      managerRef.current?.setHighlightedPart(selectedCompId);
    } else if (tab === 'model3d') {
      handleDriveStop();
      setIsAutopilot(false);
      setIsLineFollower(false);
      managerRef.current?.focusOnComponent(null, 'none');
      managerRef.current?.setHighlightedPart(studioSelectedPartId);
      managerRef.current?.setPresetView('isometric');
    } else if (tab === 'code') {
      handleDriveStop();
      setIsAutopilot(false);
      setIsLineFollower(false);
      setStudioAutoRotate(false);
      managerRef.current?.resetTurntableHeading();
      managerRef.current?.setHighlightedPart(null);
      handleExplodeChange(0);
      managerRef.current?.focusOnComponent(null, 'none');
    } else if (tab === 'sim') {
      setStudioAutoRotate(false);
      managerRef.current?.resetTurntableHeading();
      managerRef.current?.setHighlightedPart(null);
      handleExplodeChange(0);
      managerRef.current?.focusOnComponent(null, 'none');
    }
  };

  const handleOpenAnatomy = useCallback((targetPartId?: string) => {
    const coreIds = new Set(['wheels', 'motorBoard', 'jetson', 'ports', 'lidar', 'camera', 'antennas']);
    const resolvedComp = targetPartId && coreIds.has(targetPartId) ? targetPartId : selectedCompId;
    if (targetPartId && coreIds.has(targetPartId)) {
      setSelectedCompId(targetPartId);
    }
    setActiveTab('anatomy');
    handleDriveStop();
    setIsAutopilot(false);
    setIsLineFollower(false);
    setStudioAutoRotate(false);
    managerRef.current?.resetTurntableHeading();
    managerRef.current?.setHotspotsEnabled(true);
    managerRef.current?.setInspectionOrbitRange(true);
    managerRef.current?.setDimensionsVisible(false);
    if (explodeProgress < 0.2) {
      handleExplodeChange(0.65);
    }
    setAreHotspotsVisible(true);
    managerRef.current?.focusOnComponent(null, 'none');
    managerRef.current?.setHighlightedPart(resolvedComp);
  }, [handleDriveStop, explodeProgress, handleExplodeChange, selectedCompId]);

  return (
    <div className="relative w-screen h-screen bg-slate-950 text-slate-100 flex flex-col overflow-hidden select-none">
      {/* 1. TOP HEADER & TELEMETRY */}
      <TopNav
        telemetry={telemetry}
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        onOpenDocs={() => setIsDocsOpen(true)}
        onResetPos={handleResetPos}
        onOpenAnatomy={() => handleOpenAnatomy()}
      />

      {/* 2. MODE NAVIGATION TABS & 6-MAP WORLD SELECTOR */}
      <div className="px-3 sm:px-4 py-1 bg-slate-900/60 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2 shrink-0 z-10">
        <ModeTabs activeTab={activeTab} onSelectTab={handleTabSelect} />

        {/* Dedicated 6-Map Selector Bar */}
        <div className="flex items-center space-x-1 bg-slate-950/80 border border-slate-800 rounded-xl p-0.5 overflow-x-auto max-w-full">
          <span className="hidden 2xl:inline text-[10px] font-mono uppercase tracking-wider text-slate-400 px-1.5">
            Chọn Map:
          </span>
          {SIMULATION_MAPS.map((m) => {
            const Icon = HEADER_MAP_ICONS[m.id];
            const active = currentMap === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSelectMap(m.id)}
                title={`${m.nameVi} — ${m.subtitle}`}
                className={`flex items-center space-x-1 px-1.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition ${
                  active
                    ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-slate-950' : 'text-slate-400'}`} />
                <span>{m.shortName}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. CENTRAL 3D VIEWPORT CONTAINER */}
      <main className="relative flex-1 w-full h-full overflow-hidden">
        {/* Full-bleed Three.js WebGL Mount Canvas */}
        <div ref={mountRef} className="absolute inset-0 w-full h-full bg-slate-950" />

        {/* Subtle 5D Peripheral Speed, Traction & Weather Lens Vignette (zero center occlusion, zero backdrop-blur) */}
        {activeTab === 'sim' && graphics5d && (() => {
          const lens = compute5DGraphicsVisuals({
            linearVel: telemetry.linearVelocity,
            angularVel: telemetry.angularVelocity,
            gForce: telemetry.gForce ?? 1.0,
            tireSlipPercent: telemetry.tireSlipPercent ?? 0,
            weather,
            mapId: currentMap,
            cpuTemp: telemetry.cpuTemp,
            graphics5d,
          });
          const slipAlert = (telemetry.tireSlipPercent ?? 0) >= 35;
          const weatherLensBoost =
            weather === 'dense_fog' || weather === 'snow' || weather === 'cyclone' ? 0.22 : 0;
          const edgeAlpha = Math.max(
            lens.rainLensOpacity,
            lens.speedVignetteOpacity,
            weatherLensBoost,
            slipAlert ? 0.24 : 0
          );
          if (edgeAlpha <= 0.01) return null;
          const tintRgb =
            weather === 'cyclone'
              ? '251, 191, 36'
              : weather === 'snow'
              ? '186, 230, 253'
              : weather === 'dense_fog'
              ? '203, 213, 225'
              : slipAlert
              ? '245, 158, 11'
              : weather === 'rain'
              ? '56, 189, 248'
              : '16, 185, 129';
          return (
            <div
              className="absolute inset-0 pointer-events-none z-10 transition-opacity duration-300"
              style={{
                background: `radial-gradient(circle at center, rgba(${tintRgb}, 0) 62%, rgba(${tintRgb}, ${(edgeAlpha * 0.42).toFixed(3)}) 100%)`,
              }}
            />
          );
        })()}

        {/* Dynamic Multi-Perspective Camera HUD & Floating Switcher (Simulation & Code tabs) */}
        {(activeTab === 'sim' || activeTab === 'code') && (
          <CameraOverlayHUD
            cameraMode={cameraMode}
            onCameraChange={handleCameraChange}
            telemetry={telemetry}
            onResetCamera={handleResetPos}
            isCodeMode={activeTab === 'code'}
            isZenMode={isZenMode}
            onToggleZenMode={handleToggleZenMode}
            displayQuality={displayQuality}
            onChangeDisplayQuality={handleChangeDisplayQuality}
          />
        )}

        {/* Interactive Python & Visual Block Coding Studio (Code tab) */}
        {activeTab === 'code' && (
          <RobotCodeStudio
            telemetry={telemetry}
            onSetScriptMotors={handleSetScriptMotors}
            onClearScriptMotors={handleClearScriptMotors}
            onSetHeadlights={handleSetHeadlightsScript}
            onGetLiveSensors={handleGetLiveSensors}
            onResetRobot={handleResetPos}
          />
        )}

        {/* 5D Neural Vision / Telemetry Frame + Artificial Horizon Overlay */}
        {activeTab === 'sim' && thermalHud && (
          <div className="absolute inset-0 pointer-events-none z-10 border-2 border-cyan-400/50">
            <div className="absolute inset-3 border border-cyan-500/20 rounded-2xl" />
            {/* Center 5D Artificial Horizon Pitch & Roll Ladder */}
            <svg
              viewBox="0 0 220 140"
              className="w-52 h-36 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-75"
            >
              <g
                transform={`translate(110 70) rotate(${-(telemetry.rollDeg ?? 0)}) translate(0 ${Math.max(
                  -24,
                  Math.min(24, (telemetry.pitchDeg ?? 0) * 1.6)
                )})`}
              >
                <line x1="-58" y1="0" x2="-18" y2="0" stroke="#22d3ee" strokeWidth="1.5" />
                <line x1="18" y1="0" x2="58" y2="0" stroke="#22d3ee" strokeWidth="1.5" />
                <line x1="-26" y1="-16" x2="-10" y2="-16" stroke="#22d3ee" strokeWidth="1" strokeOpacity="0.6" />
                <line x1="10" y1="-16" x2="26" y2="-16" stroke="#22d3ee" strokeWidth="1" strokeOpacity="0.6" />
                <line x1="-26" y1="16" x2="-10" y2="16" stroke="#22d3ee" strokeWidth="1" strokeOpacity="0.6" />
                <line x1="10" y1="16" x2="26" y2="16" stroke="#22d3ee" strokeWidth="1" strokeOpacity="0.6" />
              </g>
              <circle cx="110" cy="70" r="3" fill="none" stroke="#34d399" strokeWidth="1.4" />
            </svg>

            <div className="absolute bottom-4 right-4 px-2.5 py-1.5 rounded-lg bg-slate-950/90 border border-cyan-500/50 text-[10px] font-mono text-cyan-300 flex items-center space-x-2">
              <span>AI 5D</span>
              <span className="text-slate-600">|</span>
              <span>{(telemetry.gForce ?? 1.0).toFixed(2)}G</span>
              <span className="text-slate-600">|</span>
              <span className={(telemetry.tireSlipPercent ?? 0) >= 35 ? 'text-amber-300 font-bold' : ''}>
                TRƯỢT {telemetry.tireSlipPercent ?? 0}%
              </span>
              <span className="text-slate-600">|</span>
              <span>BÁM {telemetry.surfaceGrip ?? 99}%</span>
              <span className="text-slate-600">|</span>
              <span>{telemetry.airTempC ?? 26}°C</span>
            </div>
          </div>
        )}

        {/* 5D Physics & Dedicated Weather Control Column (Top-Left) */}
        {activeTab === 'sim' && !isZenMode && (
          <div className="absolute top-14 left-3 z-30 pointer-events-none select-none flex flex-col items-start gap-2">
            <Sim5DPanel
              timeScale={timeScale}
              dynamicTraffic={dynamicTraffic}
              hapticFeedback={hapticFeedback}
              thermalHud={thermalHud}
              graphics5d={graphics5d}
              driftPhysics={driftPhysics}
              telemetry={telemetry}
              isZenMode={isZenMode}
              onSelectTimeScale={handleSelectTimeScale}
              onToggleDynamicTraffic={handleToggleDynamicTraffic}
              onToggleHapticFeedback={handleToggleHapticFeedback}
              onToggleThermalHud={handleToggleThermalHud}
              onToggleGraphics5D={handleToggleGraphics5D}
              onToggleDriftPhysics={handleToggleDriftPhysics}
            />
            <Weather5DPanel
              weather={weather}
              isZenMode={isZenMode}
              onSelectWeather={handleSelectWeather}
            />
          </div>
        )}

        {/* Right HUD Column: 200m Proving Ground Map Radar + Ghost Replay 5D */}
        {(activeTab === 'sim' || activeTab === 'code') && !isZenMode && (
          <div className="absolute top-14 right-3 z-30 pointer-events-none select-none flex flex-col items-end gap-1.5">
            <MapRadarHUD
              telemetry={telemetry}
              lidarPoints={lidarPoints}
              currentMap={currentMap}
              currentTheme={currentTheme}
              headlightsOn={headlightsOn}
              laserBeamOn={laserBeamOn}
              isZenMode={isZenMode}
              ghostTrailPreview={ghostState.showNeonTrail ? ghostState.activeTrailPreview : []}
              ghostPose={ghostState.ghostPose}
              onSelectZone={handleSelectZone}
              onSelectTheme={handleSelectTheme}
              onToggleHeadlights={handleToggleHeadlights}
              onToggleLaserBeam={handleToggleLaserBeam}
            />
            {activeTab === 'sim' && (
              <GhostReplayPanel
                ghostState={ghostState}
                isZenMode={isZenMode}
                onStartRecording={handleStartGhostRecording}
                onStopAndSaveRecording={handleStopAndSaveGhostRecording}
                onCancelRecording={handleCancelGhostRecording}
                onSaveRecentTrail={handleSaveRecentTrail}
                onSelectRecording={handleSelectGhostRecording}
                onDeleteRecording={handleDeleteGhostRecording}
                onPlay={handlePlayGhost}
                onPause={handlePauseGhost}
                onRestart={handleRestartGhost}
                onSeek={handleSeekGhost}
                onSetSpeed={handleSetGhostSpeed}
                onToggleLoop={handleToggleGhostLoop}
                onToggleTrailVisible={handleToggleGhostTrailVisible}
              />
            )}
          </div>
        )}

        {/* OVERLAY VIEW 1: SENSORS & AI HUB */}
        {activeTab === 'sensors' && (
          <div className="absolute inset-0 bg-slate-950/85 overflow-y-auto z-20 p-2 sm:p-6 animate-fadeIn">
            <SensorPanel
              telemetry={telemetry}
              lidarPoints={lidarPoints}
              closestDist={closestDist}
            />
          </div>
        )}

        {/* OVERLAY VIEW 2: DEDICATED 3D MODEL STUDIO & CAD INSPECTOR */}
        {activeTab === 'model3d' && (
          <Model3DStudio
            selectedStyle={studioStyle}
            selectedColorHex={studioColorHex}
            selectedVariant={studioVariant}
            showDimensions={studioShowDimensions}
            autoRotate={studioAutoRotate}
            rotateSpeed={studioRotateSpeed}
            partVisibilities={studioPartVisibilities}
            explodeProgress={explodeProgress}
            selectedPartId={studioSelectedPartId}
            onSelectPart={handleSelectStudioPart}
            onFocusPart={handleFocusStudioPart}
            onSetExplode={handleExplodeChange}
            onSetRenderStyle={handleSetRenderStyle}
            onSetChassisColor={handleSetChassisColor}
            onSetPartVisibility={handleSetPartVisibility}
            onSetAllPartsVisibility={handleSetAllPartsVisibility}
            onSetDimensionsVisible={handleSetDimensionsVisible}
            onSetModelVariant={handleSetModelVariant}
            onSetAutoRotate={handleSetAutoRotate}
            onSetPresetView={handleSetPresetView}
            onCaptureSnapshot={handleCaptureSnapshot}
            onOpenAnatomy={handleOpenAnatomy}
            meshStats={managerRef.current?.getMeshStats()}
          />
        )}

        {/* OVERLAY VIEW 3: COMPONENT ANATOMY & EXPLODED INSPECTOR */}
        {activeTab === 'anatomy' && (
          <>
            <ComponentHotspots3D
              hotspots={hotspots}
              selectedId={selectedCompId}
              onSelectComponent={(id) => {
                setSelectedCompId(id);
                managerRef.current?.focusOnComponent(id, 'none');
              }}
              isVisible={areHotspotsVisible}
              onToggleVisible={() => setAreHotspotsVisible(!areHotspotsVisible)}
            />

            <div className="absolute inset-0 z-20 animate-fadeIn pointer-events-none">
              <ComponentInspector
                selectedId={selectedCompId}
                onSelectComponent={(id) => {
                  setSelectedCompId(id);
                }}
                explodeProgress={explodeProgress}
                onSetExplode={handleExplodeChange}
                onFocusPartIn3D={handleFocusPartIn3D}
                onResetFullView={handleResetFullView}
                areHotspotsVisible={areHotspotsVisible}
                onToggleHotspots={() => setAreHotspotsVisible(!areHotspotsVisible)}
              />
            </div>
          </>
        )}

        {/* Floating 3D Hover Tooltip for any interactive component */}
        {hoveredComponent && (
          <div
            style={{
              left: `${hoveredComponent.clientX + 14}px`,
              top: `${hoveredComponent.clientY - 34}px`,
            }}
            className="fixed pointer-events-none z-50 px-2.5 py-1 rounded-lg bg-slate-900/95 border border-emerald-500/80 text-emerald-300 text-xs font-bold shadow-2xl flex items-center space-x-1.5 animate-fadeIn"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>{hoveredComponent.nameVi}</span>
            <span className="text-[10px] text-slate-400 font-normal hidden sm:inline">
              {activeTab === 'model3d' ? '(Click để xem ảnh & chức năng)' : '(Click để xem chi tiết)'}
            </span>
          </div>
        )}


        {/* 4. UNIFIED COLLAPSIBLE BOTTOM CONTROL DOCK (Shown in Simulation tab) */}
        {activeTab === 'sim' && (
          <ControlDock
            telemetry={telemetry}
            speedPercent={speedPercent}
            onSpeedChange={handleSpeedChange}
            onDriveStart={handleDriveStart}
            onDriveStop={handleDriveStop}
            onDriveInputs={handleDriveInputs}
            isAutopilot={isAutopilot}
            onToggleAutopilot={handleToggleAutopilot}
            isLineFollower={isLineFollower}
            onToggleLineFollower={handleToggleLineFollower}
            lineTrack={lineTrack}
            onSelectLineTrack={handleSelectLineTrack}
            cameraMode={cameraMode}
            onCameraChange={handleCameraChange}
            explodeProgress={explodeProgress}
            onExplodeChange={handleExplodeChange}
            isZenMode={isZenMode}
            onToggleZenMode={handleToggleZenMode}
          />
        )}
      </main>

      {/* 5. CMU GUIDELINES & PROJECT DOCUMENTATION MODAL */}
      <DocsModal isOpen={isDocsOpen} onClose={() => setIsDocsOpen(false)} />
    </div>
  );
}
