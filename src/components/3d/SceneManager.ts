/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildJetBotModel, JetBotModelRefs } from './JetBotModel';
import {
  buildArenaEnvironment,
  ObstacleObject,
  ArenaEnvironmentRefs,
  ARENA_HALF_SIZE,
  ARENA_SAFE_BOUND,
  MAP_ZONES,
} from './ArenaEnvironment';
import {
  computeObstacleAvoidanceSteering,
  createInitialAvoidanceMemory,
  AvoidanceMemory,
  computePurePursuitLineFollow,
  LineFollowerState,
  GROUND_TRACK_LOOPS,
  GroundTrackKey,
  computeHarmonizedDrive,
  HARMONIZED_SPECS,
  DriveInputs,
  LidarScanPoint,
  getTerrainElevationAt,
  compute5DWeatherPhysics,
  computeMapPhysicsModifier,
  compute5DDynamicsState,
  compute5DGraphicsVisuals,
  computeDriftPhysicsStep,
} from '../../utils/robotics';
import { soundEngine } from '../../utils/audio';
import {
  AutoStatusCode,
  CameraViewMode,
  DriveDirection,
  EnvironmentTheme,
  LineTrackId,
  MapZoneId,
  ModelVariant,
  RenderShaderStyle,
  ComponentHotspot,
  DisplayQuality,
  SimulationMapId,
  TelemetryData,
  TimeScaleOption,
  WeatherType,
  GhostFrame,
  GhostRecording,
  GhostPlaybackStatus,
  GhostReplaySnapshot,
} from '../../types/jetbot';
import type { RobotLiveSensorSnapshot } from '../../utils/robotCodeRunner';
import { createGhostReplayVisuals, GhostReplayVisualsHandle } from './GhostReplayVisuals';
import {
  shouldCaptureGhostFrame,
  sampleGhostPose,
  computeRecordingStats,
  createGhostRecordingObject,
  loadGhostRecordings,
  saveGhostRecordings,
  buildRecordingPreviewPoints,
  MAX_GHOST_FRAMES,
  SampledGhostPose,
} from '../../utils/ghostReplay';


export interface SceneManagerCallbacks {
  onTelemetryUpdate: (telemetry: TelemetryData) => void;
  onLidarScan: (points: LidarScanPoint[], closestDist: number) => void;
  onComponentSelect: (componentId: string | null) => void;
  onComponentHover?: (hoverInfo: { id: string; nameVi: string; clientX: number; clientY: number } | null) => void;
  onHotspotsUpdate?: (hotspots: ComponentHotspot[]) => void;
  onGhostUpdate?: (snapshot: GhostReplaySnapshot) => void;
}

export class JetBotSceneManager {
  private container: HTMLDivElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private fpvCamera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private jetbot: JetBotModelRefs;
  private arena!: ArenaEnvironmentRefs;
  private obstacles: ObstacleObject[] = [];
  private updateShadow: (pos: THREE.Vector3, headingRad?: number) => void = () => {};
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;

  private maxAnisotropy = 4;
  private isSoftwareGl = false;
  private isDestroyed = false;
  private animFrameId = 0;
  private resizeObserver: ResizeObserver | null = null;
  private displayQuality: DisplayQuality = 'balanced';
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private graphics5dEnabled = true;

  // Real-time lighting, 4D/5D weather & multi-map features
  private headlightsEnabled = true;
  private laserBeamEnabled = true;
  private currentTheme: EnvironmentTheme = 'cyber_lab';
  private preferredNonMeadowTheme: EnvironmentTheme = 'cyber_lab';
  private currentMapId: SimulationMapId = 'original';
  private weather: WeatherType = 'clear';
  private timeScale: TimeScaleOption = 1;
  private dynamicTrafficEnabled = true;
  private hapticFeedbackEnabled = true;
  private driftPhysicsEnabled = false;
  private worldVelX = 0;
  private worldVelZ = 0;
  private lastIsDrifting = false;
  private lastDriftAngleDeg = 0;
  private lastDriftRollRad = 0;
  private cameraTrauma = 0;
  private terrainPitchRad = 0;
  private terrainRollRad = 0;
  private surfaceGrip = 99;
  private lastGForce = 1.0;
  private lastTireSlipPercent = 0;
  private lastAirTempC = 26;
  private prevLinearVel = 0;
  private simElapsed = 0;
  private baseKeyIntensity = 1.65;
  private lastLightningPeak = 0;
  private leftWheelWorld = new THREE.Vector3();
  private rightWheelWorld = new THREE.Vector3();

  // Kinematic state
  private robotPos = new THREE.Vector3(0, 0, 0);
  private robotHeading = 0; // radians (0 faces +Z)
  private leftRpm = 0;
  private rightRpm = 0;
  private speedPercent = 80;
  private driveDir: DriveDirection = 'stop';
  private driveInputs: DriveInputs = { forward: false, backward: false, left: false, right: false };
  private cameraMode: CameraViewMode = 'orbit';

  // Reusable zero-GC math helpers & cached LiDAR buffer
  private readonly _fwdVec = new THREE.Vector3();
  private readonly _rightVec = new THREE.Vector3();
  private readonly _tmpVecA = new THREE.Vector3();
  private readonly _tmpVecB = new THREE.Vector3();
  private readonly _tmpVecC = new THREE.Vector3();
  private readonly _cachedLidarPoints: LidarScanPoint[] = Array.from({ length: 72 }, (_, i) => {
    let deg = Math.round((i * 360) / 72);
    if (deg > 180) deg -= 360;
    return { angleDeg: deg, distance: 14.0 };
  });
  private lidarScanAcc = 0.1;

  // Enhanced Multi-Perspective Camera System
  private targetFov = 48;
  private cinematicAngle = 0;
  private fpvShakeTimer = 0;
  private activeLinearVel = 0;
  private activeAngularVel = 0;
  private lastTerrainSurfaceType = 'urban_asphalt';
  private lastTerrainLabelVi = 'Mặt Đường Nhựa Đô Thị';

  // Autopilot & Line-Follower state
  private isAutopilot = false;
  private isLineFollower = false;
  private avoidanceMemory: AvoidanceMemory = createInitialAvoidanceMemory();
  private lineFollowerState: LineFollowerState = { prevLateralError: 0, travelDir: 0 };
  private selectedLineTrack: LineTrackId = 'auto';
  private lastAutoStatus: AutoStatusCode = 'MANUAL';
  private lastTargetGapDeg = 0;
  private lastLineError = 0;
  private lastLineDetected = false;
  private lastLineConfidence = 0;
  private lastActiveTrackId: GroundTrackKey = 'roundabout';
  private lastSteerAngle = 0;
  private lastObstacleStop = false;

  // Programmable Script Motor Override & Live Sensor Cache
  private scriptMotorOverride = { active: false, leftNorm: 0, rightNorm: 0 };
  private lastMinFront = 14.0;
  private lastMinLeft = 14.0;
  private lastMinRight = 14.0;

  // Exploded view
  private currentExplode = 0;
  private targetExplode = 0;

  // 3D Model Studio state
  private autoRotateEnabled = false;
  private autoRotateSpeed = 1.0;
  private turntableAngle = 0;

  // Smooth damped camera transition state (canceled on user orbit/zoom)
  private cameraTransition: { camPos: THREE.Vector3; target: THREE.Vector3 } | null = null;

  // Component Focus & Isolation state
  private isolatedPartId: string | null = null;
  private isolatedMode: 'solo' | 'ghost' | 'none' = 'none';
  private hotspotsActive = false;
  private lastHotspotsSignature = '';

  // Timing & telemetry
  private lastTime = performance.now();
  private telemetryTimer = 0;
  private lidarTimer = 0;
  private batteryLevel = 88; // %

  // Ghost Replay 5D System
  private ghostVisuals!: GhostReplayVisualsHandle;
  private leftWheelAngle = 0;
  private rightWheelAngle = 0;
  private ghostRecordingActive = false;
  private ghostRecordingStartElapsed = 0;
  private ghostRecordingFrames: GhostFrame[] = [];
  private recentTrailFrames: GhostFrame[] = [];
  private recentTrailMapId: SimulationMapId = 'original';
  private savedGhostRecordings: GhostRecording[] = [];
  private activeGhostRecording: GhostRecording | null = null;
  private ghostStatus: GhostPlaybackStatus = 'idle';
  private ghostPlaybackTime = 0;
  private ghostPlaybackSpeed: 0.5 | 1 | 2 = 1;
  private ghostLoopEnabled = true;
  private ghostShowNeonTrail = true;
  private lastSampledGhostPose: SampledGhostPose | null = null;
  private lastGhostBroadcastElapsed = 0;

  // Interaction
  private raycaster = new THREE.Raycaster();
  private mouse = new THREE.Vector2();
  private pointerDownPos: { x: number; y: number } | null = null;
  private callbacks: SceneManagerCallbacks;

  constructor(container: HTMLDivElement, callbacks: SceneManagerCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    // 1. Detect Software GL
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2. Initialize Three.js Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    const maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.maxAnisotropy = maxAnisotropy;

    // 3. Scene & Studio Lighting
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0f1d);
    this.scene.fog = new THREE.FogExp2(0x0a0f1d, 0.0095);

    // Procedural Studio Environment Reflection calibrated for realistic metal/PCB/glass contrast
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environmentIntensity = 0.54;
      pmrem.dispose();
    } catch {
      console.warn('RoomEnvironment fallback');
    }

    // Key Light (follows robot dynamically across 200m arena)
    this.keyLight = new THREE.DirectionalLight(0xfff4e0, 1.65);
    this.keyLight.position.set(14, 24, 16);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = this.isSoftwareGl ? 1024 : 2048;
    this.keyLight.shadow.mapSize.height = this.isSoftwareGl ? 1024 : 2048;
    this.keyLight.shadow.camera.near = 1.0;
    this.keyLight.shadow.camera.far = 65;
    const d = 18;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0003;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Cool Hemisphere Fill Light
    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.68);
    this.hemiLight.position.set(0, 18, 0);
    this.scene.add(this.hemiLight);

    // Subtle Rim Light separating dark aluminum & tires from backdrop
    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 1.15);
    this.rimLight.position.set(-12, 8, -14);
    this.scene.add(this.rimLight);

    // 4. Cameras (Calibrated framing centered cleanly above ControlDock)
    const aspect = container.clientWidth / Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 420);
    this.camera.position.set(2.75, 2.38, 3.85);

    this.fpvCamera = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 180);
    this.fpvCamera.position.set(0, 0.65, 1.15);

    // Orbit Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 135.0;
    this.controls.target.set(0, 0.34, 0);

    // 5. Build Arena Environment & JetBot Model
    this.arena = buildArenaEnvironment(this.scene, {
      maxAnisotropy,
      mapId: this.currentMapId,
      theme: this.currentTheme,
      weather: this.weather,
      dynamicTraffic: this.dynamicTrafficEnabled,
    });
    this.obstacles = this.arena.obstacles;
    this.updateShadow = this.arena.updateShadowPosition;

    this.jetbot = buildJetBotModel({ isSoftwareGl: this.isSoftwareGl, maxAnisotropy });
    this.jetbot.rootGroup.add(this.fpvCamera);
    this.scene.add(this.jetbot.rootGroup);
    this.jetbot.setHeadlights(this.headlightsEnabled);
    this.jetbot.setLaserBeamVisible(this.laserBeamEnabled);
    this.jetbot.setGraphics5DEnabled(this.graphics5dEnabled);
    this.arena.setGraphics5DEnabled(this.graphics5dEnabled);

    this.ghostVisuals = createGhostReplayVisuals(
      this.scene,
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.savedGhostRecordings = loadGhostRecordings();
    if (this.savedGhostRecordings.length > 0) {
      this.activeGhostRecording = this.savedGhostRecordings[0];
      this.ghostStatus = 'ready';
      this.ghostVisuals.updateTrajectory(this.activeGhostRecording.frames);
      this.lastSampledGhostPose = sampleGhostPose(this.activeGhostRecording.frames, 0);
      this.ghostVisuals.updateGhostPose(this.lastSampledGhostPose, false);
    }
    this.emitGhostSnapshot();

    if (!this.isSoftwareGl) {
      try {
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        this.composer = new EffectComposer(this.renderer);
        this.composer.setPixelRatio(this.renderer.getPixelRatio());
        this.composer.setSize(w, h);
        const renderPass = new RenderPass(this.scene, this.camera);
        this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.14, 0.24, 0.96);
        const outputPass = new OutputPass();
        this.composer.addPass(renderPass);
        this.composer.addPass(this.bloomPass);
        this.composer.addPass(outputPass);
      } catch {
        this.composer = null;
        this.bloomPass = null;
      }
      this.renderer.compile(this.scene, this.camera);
    }

    // 6. Event Listeners & Container ResizeObserver
    window.addEventListener('resize', this.onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(container);
    }
    this.controls.addEventListener('start', this.onControlsStart);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);

    // Render Frame 1 immediately so canvas is painted on initial load, then enter paced loop
    this.updateSimulation(0.016);
    this.renderScene();
    this.startLoop();
  }

  private hotspotFrameCounter = 0;

  // Paced loop adhering to ultra-mode and threejs skill
  private startLoop = () => {
    const tick = () => {
      if (this.isDestroyed) return;

      const now = performance.now();
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;

      this.updateSimulation(dt);
      this.renderScene();
      this.updateHotspots();

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.animFrameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.animFrameId = requestAnimationFrame(tick);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.isDestroyed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.animFrameId = window.setTimeout(poll, 4);
      } else {
        if (sync) gl.deleteSync(sync);
        this.animFrameId = window.setTimeout(cb, 24);
      }
    };
    this.animFrameId = window.setTimeout(poll, 4);
  }

  /**
   * Main Physics & Kinematics Update
   */
  private onControlsStart = () => {
    this.cameraTransition = null;
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private updateSimulation(rawDt: number) {
    const dt = rawDt * this.timeScale;
    this.simElapsed += dt;
    const weatherPhys = compute5DWeatherPhysics(this.weather, this.simElapsed);
    const mapPhys = computeMapPhysicsModifier(this.currentMapId);
    const currentTerrain = getTerrainElevationAt(
      this.robotPos.x,
      this.robotPos.z,
      this.robotHeading,
      this.currentMapId
    );
    this.lastTerrainSurfaceType = currentTerrain.surfaceType;
    this.lastTerrainLabelVi = currentTerrain.terrainLabelVi;
    this.surfaceGrip = Math.max(
      18,
      Math.min(99, Math.round(weatherPhys.gripPercent * mapPhys.gripFactor * currentTerrain.localGripFactor))
    );

    if (this.cameraTrauma > 0) {
      this.cameraTrauma = Math.max(0, this.cameraTrauma - rawDt * 2.2);
    }

    // 1. Frame-rate independent damped Exploded View Interpolation
    if (Math.abs(this.currentExplode - this.targetExplode) > 0.001) {
      this.currentExplode = THREE.MathUtils.damp(this.currentExplode, this.targetExplode, 9, rawDt);
      if (Math.abs(this.currentExplode - this.targetExplode) <= 0.001) {
        this.currentExplode = this.targetExplode;
      }
      this.jetbot.setExplodeProgress(this.currentExplode);
    }

    // 2. Rotate RPLIDAR turret
    this.jetbot.updateLidarRotation(dt * 12); // ~110 RPM laser sweep

    // 3D Model Studio Turntable 360 Auto-Rotation
    if (this.autoRotateEnabled && this.driveDir === 'stop' && !this.isAutopilot && !this.isLineFollower) {
      this.turntableAngle += rawDt * 0.55 * this.autoRotateSpeed;
    }

    // 3. Determine Motor Commands based on Drive Mode
    const baseRpm = Math.round((this.speedPercent / 100) * 180);

    // Raycast 360° LiDAR (every frame in autonomous modes, 15Hz in manual to boost FPS)
    this.lidarScanAcc += rawDt;
    let lidarPoints = this._cachedLidarPoints;
    if (this.isAutopilot || this.isLineFollower || this.scriptMotorOverride.active || this.lidarScanAcc >= 0.066) {
      this.lidarScanAcc = 0;
      lidarPoints = this.calculateLidarScan();
    }
    let closestDist = Infinity;
    let minFront = 14.0;
    let minLeft = 14.0;
    let minRight = 14.0;
    for (const p of lidarPoints) {
      if (p.distance < closestDist) closestDist = p.distance;
      const absA = Math.abs(p.angleDeg);
      if (absA <= 35 && p.distance < minFront) minFront = p.distance;
      else if (p.angleDeg > 35 && p.angleDeg <= 115 && p.distance < minLeft) minLeft = p.distance;
      else if (p.angleDeg < -35 && p.angleDeg >= -115 && p.distance < minRight) minRight = p.distance;
    }
    this.lastMinFront = parseFloat(minFront.toFixed(2));
    this.lastMinLeft = parseFloat(minLeft.toFixed(2));
    this.lastMinRight = parseFloat(minRight.toFixed(2));

    let linearVel = 0;
    let angularVel = 0;

    if (this.isAutopilot) {
      // Autonomous Follow-The-Gap Obstacle Avoidance via 360° LiDAR
      const decision = computeObstacleAvoidanceSteering(
        lidarPoints,
        this.speedPercent,
        this.avoidanceMemory,
        dt
      );
      this.avoidanceMemory = decision.nextMemory;
      if (decision.emergencyStop) {
        soundEngine.playObstacleAlert();
      }

      const speedScale = Math.max(0.15, Math.min(2.0, this.speedPercent / 100));
      linearVel = decision.speedMultiplier * HARMONIZED_SPECS.maxLinearSpeed * speedScale * 0.88;
      // Convention: steerAngle > 0 turns LEFT (+heading), steerAngle < 0 turns RIGHT (-heading)
      angularVel = decision.steerAngle * HARMONIZED_SPECS.maxAngularSpeed * Math.min(1.45, speedScale) * 0.9;

      this.lastAutoStatus = decision.status;
      this.lastTargetGapDeg = decision.targetGapDeg;
      this.lastSteerAngle = decision.steerAngle;
      this.lastObstacleStop = decision.emergencyStop;

      const halfBase = HARMONIZED_SPECS.effectiveWheelBase / 2;
      const vLeft = linearVel - angularVel * halfBase;
      const vRight = linearVel + angularVel * halfBase;
      this.leftRpm = Math.round((vLeft / HARMONIZED_SPECS.maxLinearSpeed) * (speedScale * 180));
      this.rightRpm = Math.round((vRight / HARMONIZED_SPECS.maxLinearSpeed) * (speedScale * 180));
    } else if (this.isLineFollower) {
      // Pure Pursuit + PD Camera Line Tracking with LiDAR obstacle safety
      const lineDecision = computePurePursuitLineFollow(
        this.robotPos.x,
        this.robotPos.z,
        this.robotHeading,
        this.selectedLineTrack,
        this.speedPercent,
        lidarPoints,
        this.lineFollowerState,
        dt
      );
      this.lineFollowerState = lineDecision.nextState;

      const speedScale = Math.max(0.15, Math.min(2.0, this.speedPercent / 100));
      linearVel = lineDecision.speedMultiplier * HARMONIZED_SPECS.maxLinearSpeed * Math.min(1.85, Math.max(0.8, speedScale));
      angularVel = lineDecision.steerAngle * HARMONIZED_SPECS.maxAngularSpeed * Math.min(1.4, Math.max(0.95, speedScale * 0.95));

      if (lineDecision.status === 'LINE_OBSTACLE_AVOID' && lineDecision.speedMultiplier === 0) {
        soundEngine.playObstacleAlert();
        angularVel = lineDecision.steerAngle * HARMONIZED_SPECS.maxAngularSpeed * 0.55;
      }

      this.lastAutoStatus = lineDecision.status;
      this.lastLineError = parseFloat(lineDecision.lateralError.toFixed(3));
      this.lastLineDetected = lineDecision.lineDetected;
      this.lastLineConfidence = lineDecision.confidence;
      this.lastActiveTrackId = lineDecision.trackKey;
      this.lastSteerAngle = lineDecision.steerAngle;
      this.lastObstacleStop = lineDecision.status === 'LINE_OBSTACLE_AVOID';

      const halfBase = HARMONIZED_SPECS.effectiveWheelBase / 2;
      const vLeft = linearVel - angularVel * halfBase;
      const vRight = linearVel + angularVel * halfBase;
      this.leftRpm = Math.round((vLeft / HARMONIZED_SPECS.maxLinearSpeed) * (speedScale * 180));
      this.rightRpm = Math.round((vRight / HARMONIZED_SPECS.maxLinearSpeed) * (speedScale * 180));
    } else if (this.scriptMotorOverride.active) {
      // Python / Block Code Direct Differential Drive Override
      const lineSample = computePurePursuitLineFollow(
        this.robotPos.x,
        this.robotPos.z,
        this.robotHeading,
        this.selectedLineTrack,
        this.speedPercent,
        lidarPoints,
        this.lineFollowerState,
        dt
      );
      this.lastLineError = parseFloat(lineSample.lateralError.toFixed(3));
      this.lastLineDetected = lineSample.lineDetected;
      this.lastLineConfidence = lineSample.confidence;
      this.lastActiveTrackId = lineSample.trackKey;

      const vLeft = this.scriptMotorOverride.leftNorm * HARMONIZED_SPECS.maxLinearSpeed;
      const vRight = this.scriptMotorOverride.rightNorm * HARMONIZED_SPECS.maxLinearSpeed;
      linearVel = (vRight + vLeft) / 2;
      angularVel = (vRight - vLeft) / HARMONIZED_SPECS.effectiveWheelBase;
      this.leftRpm = Math.round(this.scriptMotorOverride.leftNorm * 180);
      this.rightRpm = Math.round(this.scriptMotorOverride.rightNorm * 180);
      this.lastAutoStatus = 'CLEAR';
      this.lastTargetGapDeg = 0;
      this.lastSteerAngle = Math.max(-1, Math.min(1, angularVel / HARMONIZED_SPECS.maxAngularSpeed));
      this.lastObstacleStop = Math.abs(linearVel) < 0.05 && Math.abs(angularVel) < 0.05;
    } else {
      // Manual Harmonized Drive
      const harmonized = computeHarmonizedDrive(this.driveInputs, this.speedPercent);
      linearVel = harmonized.linearVelocity;
      angularVel = harmonized.angularVelocity;
      this.leftRpm = harmonized.leftRpm;
      this.rightRpm = harmonized.rightRpm;
      this.lastAutoStatus = 'MANUAL';
      this.lastTargetGapDeg = 0;
      this.lastObstacleStop = false;
    }

    // Apply 5D surface traction, terrain zone & map physics responsiveness
    linearVel *= weatherPhys.tractionMultiplier * mapPhys.speedFactor * currentTerrain.localSpeedFactor;
    angularVel *= weatherPhys.angularDampingMultiplier * mapPhys.dampingFactor;

    const effectiveGripRatio = Math.max(
      0.22,
      Math.min(1.05, (weatherPhys.gripPercent / 100) * mapPhys.gripFactor * currentTerrain.localGripFactor)
    );
    const driftStep = computeDriftPhysicsStep({
      driftEnabled: this.driftPhysicsEnabled,
      worldVelX: this.worldVelX,
      worldVelZ: this.worldVelZ,
      headingRad: this.robotHeading,
      targetLinearVel: linearVel,
      targetAngularVel: angularVel,
      mapId: this.currentMapId,
      surfaceType: currentTerrain.surfaceType,
      effectiveGrip: effectiveGripRatio,
      dt,
    });
    this.worldVelX = driftStep.nextWorldVelX;
    this.worldVelZ = driftStep.nextWorldVelZ;
    this.lastIsDrifting = driftStep.isDrifting;
    this.lastDriftAngleDeg = driftStep.driftSlipAngleDeg;

    const effectiveLinearSpeed = this.driftPhysicsEnabled
      ? Math.hypot(this.worldVelX, this.worldVelZ) * (linearVel < -0.05 ? -1 : 1)
      : linearVel;
    const effectiveAngularVel = driftStep.effectiveAngularVel;

    this.activeLinearVel = effectiveLinearSpeed;
    this.activeAngularVel = effectiveAngularVel;

    const dyn5d = compute5DDynamicsState({
      linearVel: effectiveLinearSpeed,
      angularVel: effectiveAngularVel,
      prevLinearVel: this.prevLinearVel,
      mapId: this.currentMapId,
      weather: this.weather,
      dt,
      localGripFactor: currentTerrain.localGripFactor,
      localRoughness: currentTerrain.localRoughness,
      driftSlipPercentBoost: driftStep.driftSlipPercentBoost,
      driftLateralSpeed: driftStep.lateralSlipSpeed,
    });
    this.prevLinearVel = effectiveLinearSpeed;
    this.lastGForce = dyn5d.gForce;
    this.lastTireSlipPercent = dyn5d.tireSlipPercent;
    this.lastAirTempC = dyn5d.airTempC;

    // Sound engine motor pitch + tire slip acoustics
    soundEngine.updateMotorSound(Math.max(Math.abs(this.leftRpm), Math.abs(this.rightRpm)));
    if (dyn5d.tireSlipPercent >= 38) {
      soundEngine.playTireSlip(dyn5d.tireSlipPercent);
    }

    // 4. Integrate Harmonized Kinematics & 5D Terrain/Weather/Drift Physics
    const forwardStep = effectiveLinearSpeed * dt;
    const turnStep = (effectiveAngularVel + weatherPhys.windTorque) * dt;

    this.robotHeading += turnStep;
    this.jetbot.rootGroup.rotation.y = this.robotHeading + this.turntableAngle;

    const nextPos = this._tmpVecA.copy(this.robotPos);
    if (this.driftPhysicsEnabled) {
      nextPos.x += this.worldVelX * dt;
      nextPos.z += this.worldVelZ * dt;
    } else {
      const forwardVec = this._fwdVec.set(
        Math.sin(this.robotHeading),
        0,
        Math.cos(this.robotHeading)
      );
      nextPos.addScaledVector(forwardVec, forwardStep);
    }
    if (
      (Math.abs(effectiveLinearSpeed) > 0.08 || this.weather === 'cyclone') &&
      (weatherPhys.windDriftX !== 0 || weatherPhys.windDriftZ !== 0)
    ) {
      nextPos.x += weatherPhys.windDriftX * dt;
      nextPos.z += weatherPhys.windDriftZ * dt;
    }
    if (this.hapticFeedbackEnabled && this.weather === 'cyclone' && Math.abs(weatherPhys.windTorque) > 0.18) {
      this.cameraTrauma = Math.min(0.28, this.cameraTrauma + rawDt * 0.45);
    }
    let canMove = true;

    // 200m Arena boundary check
    if (Math.abs(nextPos.x) > ARENA_SAFE_BOUND || Math.abs(nextPos.z) > ARENA_SAFE_BOUND) {
      canMove = false;
    }

    if (canMove) {
      for (const obs of this.obstacles) {
        if (obs.halfSize) {
          const dx = Math.abs(nextPos.x - obs.position.x);
          const dz = Math.abs(nextPos.z - obs.position.z);
          if (dx < obs.halfSize.x + 0.55 && dz < obs.halfSize.z + 0.55) {
            canMove = false;
            break;
          }
        } else {
          const dx = nextPos.x - obs.position.x;
          const dz = nextPos.z - obs.position.z;
          const d = Math.hypot(dx, dz);
          if (d < obs.radius + 0.5) {
            canMove = false;
            break;
          }
        }
      }
    }

    if (canMove) {
      const prevTerrain = getTerrainElevationAt(this.robotPos.x, this.robotPos.z, this.robotHeading, this.currentMapId);
      const nextTerrain = getTerrainElevationAt(nextPos.x, nextPos.z, this.robotHeading, this.currentMapId);

      if (this.hapticFeedbackEnabled && prevTerrain.onRampId !== nextTerrain.onRampId && Math.abs(linearVel) > 0.6) {
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.25);
      }

      nextPos.y = nextTerrain.y;
      this.terrainPitchRad = THREE.MathUtils.lerp(this.terrainPitchRad, nextTerrain.pitchRad, Math.min(1, dt * 12));
      this.terrainRollRad = THREE.MathUtils.lerp(this.terrainRollRad, nextTerrain.rollRad, Math.min(1, dt * 12));
      const targetDriftRoll = driftStep.isDrifting
        ? Math.sign(driftStep.lateralSlipSpeed) * driftStep.driftIntensity * 0.055
        : 0;
      this.lastDriftRollRad = THREE.MathUtils.lerp(this.lastDriftRollRad, targetDriftRoll, Math.min(1, dt * 10));

      this.robotPos.copy(nextPos);
      this.jetbot.rootGroup.position.copy(this.robotPos);
      this.jetbot.rootGroup.rotation.x = this.terrainPitchRad;
      this.jetbot.rootGroup.rotation.z = this.terrainRollRad + this.lastDriftRollRad;
      this.updateShadow(this.robotPos, this.robotHeading);

      const halfBase = HARMONIZED_SPECS.effectiveWheelBase / 2;
      const vLeft = linearVel - angularVel * halfBase;
      const vRight = linearVel + angularVel * halfBase;
      const leftWheelDelta = (vLeft / HARMONIZED_SPECS.effectiveWheelRadius) * dt;
      const rightWheelDelta = (vRight / HARMONIZED_SPECS.effectiveWheelRadius) * dt;
      this.leftWheelAngle += leftWheelDelta;
      this.rightWheelAngle += rightWheelDelta;
      this.jetbot.updateWheelRotations(leftWheelDelta, rightWheelDelta);
    } else {
      this.worldVelX = 0;
      this.worldVelZ = 0;
      if (Math.abs(forwardStep) > 0.005) {
        soundEngine.playCollisionThud();
        if (this.hapticFeedbackEnabled) {
          this.cameraTrauma = Math.min(1, Math.max(this.cameraTrauma, 0.52));
        }
      } else {
        soundEngine.playObstacleAlert();
      }
      if (this.isAutopilot) {
        this.avoidanceMemory = {
          turnBias: this.avoidanceMemory.turnBias !== 0 ? this.avoidanceMemory.turnBias : 1,
          backupTimer: 0.52,
        };
      }
    }

    const computedCpuTemp = 46 + Math.round((Math.abs(this.leftRpm) / 200) * 12);
    const gfx5d = compute5DGraphicsVisuals({
      linearVel,
      angularVel,
      gForce: dyn5d.gForce,
      tireSlipPercent: dyn5d.tireSlipPercent,
      weather: this.weather,
      mapId: this.currentMapId,
      cpuTemp: computedCpuTemp,
      graphics5d: this.graphics5dEnabled,
    });
    if (this.bloomPass) {
      this.bloomPass.strength = gfx5d.bloomStrength;
    }

    // Dynamic Suspension Body Tilting, Fan Cooling, Antenna Flex & Brake Light Response
    const isBraking =
      this.driveInputs.backward ||
      this.lastObstacleStop ||
      (this.driveDir === 'stop' && Math.abs(linearVel) > 0.05);
    const turnDir = this.driveInputs.left ? -1 : this.driveInputs.right ? 1 : 0;
    this.jetbot.updateMotionDynamics(linearVel, angularVel, isBraking, turnDir, dt, {
      cpuTemp: computedCpuTemp,
      roughnessAmp: dyn5d.roughnessAmp,
      elapsed: this.simElapsed,
      tireSlipPercent: dyn5d.tireSlipPercent,
      underglowColorHex: gfx5d.underglowColorHex,
      underglowIntensity: gfx5d.underglowIntensity,
      headlightBeamOpacity: gfx5d.headlightBeamOpacity,
      thermalGlowIntensity: gfx5d.thermalGlowIntensity,
    });
    this.jetbot.updateAutonomyVisuals({
      mode: this.isAutopilot ? 'obstacle_avoidance' : this.isLineFollower ? 'line_follower' : 'manual',
      steerAngle: this.lastSteerAngle,
      targetGapDeg: this.lastTargetGapDeg,
      lineError: this.lastLineError,
      lineDetected: this.lastLineDetected,
      isObstacleStop: this.lastObstacleStop,
    });

    // Dynamic 4D/5D Environment Animations + Wheel Contact Wake Plumes
    this.arena.updateEnvironment(dt, this.robotPos);
    if (this.currentExplode < 0.05) {
      this.jetbot.leftWheel.getWorldPosition(this.leftWheelWorld);
      this.jetbot.rightWheel.getWorldPosition(this.rightWheelWorld);
      this.leftWheelWorld.y = this.robotPos.y;
      this.rightWheelWorld.y = this.robotPos.y;
      this.arena.emitWheelWake(
        this.leftWheelWorld,
        this.rightWheelWorld,
        this.robotHeading,
        canMove ? linearVel : 0,
        dyn5d.tireSlipPercent,
        dt
      );
    }

    // 5D Storm Lightning Illumination Pulse + Distant Thunder SFX
    const flash = this.arena.getLightningFlash();
    if (flash > 0.85 && this.lastLightningPeak <= 0.85) {
      soundEngine.playThunderRumble();
      if (this.hapticFeedbackEnabled) {
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.14);
      }
    }
    this.lastLightningPeak = flash;
    this.keyLight.intensity = this.baseKeyIntensity + flash * 1.9;

    // Track robot dynamically with directional key light frustum
    this.keyLight.position.set(this.robotPos.x + 14, 24, this.robotPos.z + 16);
    this.keyLight.target.position.set(this.robotPos.x, 0, this.robotPos.z);
    this.keyLight.target.updateMatrixWorld();

    // 4B. Ghost Replay Recording, Recent Trail Buffer & Hologram Playback
    this.updateGhostReplayStep(rawDt, canMove ? linearVel : 0);

    // 5. Camera Damping & 5D Haptic Updates
    this.updateCameras(rawDt);

    // 6. Broadcast Telemetry periodically
    this.telemetryTimer += rawDt;
    if (this.telemetryTimer >= 0.1) {
      this.telemetryTimer = 0;
      const headingDeg = Math.round(((-this.robotHeading * 180) / Math.PI) % 360);
      const normalizedHeading = (headingDeg + 360) % 360;
      if (this.ghostRecordingActive || this.ghostStatus === 'playing') {
        this.emitGhostSnapshot();
      }

      this.callbacks.onTelemetryUpdate({
        leftMotorSpeed: this.leftRpm,
        rightMotorSpeed: this.rightRpm,
        linearVelocity: parseFloat(linearVel.toFixed(2)),
        angularVelocity: parseFloat(angularVel.toFixed(2)),
        batteryVoltage: parseFloat((11.4 + (this.batteryLevel / 100) * 1.2).toFixed(1)),
        batteryPercent: this.batteryLevel,
        wifiSignalDbm: -42,
        cpuTemp: computedCpuTemp,
        gpuUsage: this.isAutopilot || this.isLineFollower ? 78 : Math.round((Math.abs(this.leftRpm) / 200) * 45),
        closestObstacleDist: parseFloat(closestDist.toFixed(2)),
        headingDeg: normalizedHeading,
        currentMode: this.isAutopilot
          ? 'obstacle_avoidance'
          : this.isLineFollower
          ? 'line_follower'
          : 'manual',
        posX: parseFloat(this.robotPos.x.toFixed(2)),
        posZ: parseFloat(this.robotPos.z.toFixed(2)),
        mapId: this.currentMapId,
        elevationY: parseFloat(this.robotPos.y.toFixed(2)),
        pitchDeg: parseFloat(((-this.terrainPitchRad * 180) / Math.PI).toFixed(1)),
        rollDeg: parseFloat(((this.terrainRollRad * 180) / Math.PI).toFixed(1)),
        surfaceGrip: this.surfaceGrip,
        gForce: this.lastGForce,
        tireSlipPercent: this.lastTireSlipPercent,
        airTempC: this.lastAirTempC,
        weather: this.weather,
        terrainSurfaceType: this.lastTerrainSurfaceType,
        terrainLabelVi: this.lastTerrainLabelVi,
        driftPhysicsEnabled: this.driftPhysicsEnabled,
        isDrifting: this.lastIsDrifting,
        driftAngleDeg: this.lastDriftAngleDeg,
        dynamicActors: this.arena.getDynamicActorBlips(),
        autoStatus: this.lastAutoStatus,
        targetGapDeg: this.lastTargetGapDeg,
        lineError: this.lastLineError,
        lineDetected: this.lastLineDetected,
        lineConfidence: this.lastLineConfidence,
        activeTrackId: this.lastActiveTrackId,
      });

      this.callbacks.onLidarScan(lidarPoints, closestDist);
    }
  }

  /**
   * Zero-allocation scalar 360° raycast across the 200m proving ground.
   */
  private calculateLidarScan(): LidarScanPoint[] {
    const numRays = 72;
    const angleStep = (Math.PI * 2) / numRays;
    const bound = ARENA_HALF_SIZE - 0.2;
    const ox = this.robotPos.x;
    const oz = this.robotPos.z;
    const obsList = this.obstacles;
    const obsLen = obsList.length;

    for (let i = 0; i < numRays; i++) {
      const worldAngle = this.robotHeading + i * angleStep;
      const rdx = Math.sin(worldAngle);
      const rdz = Math.cos(worldAngle);
      let minDistance = 14.0;

      if (Math.abs(rdx) > 1e-5) {
        const tx1 = (bound - ox) / rdx;
        if (tx1 > 0 && tx1 < minDistance && Math.abs(oz + rdz * tx1) <= bound + 0.1) minDistance = tx1;
        const tx2 = (-bound - ox) / rdx;
        if (tx2 > 0 && tx2 < minDistance && Math.abs(oz + rdz * tx2) <= bound + 0.1) minDistance = tx2;
      }
      if (Math.abs(rdz) > 1e-5) {
        const tz1 = (bound - oz) / rdz;
        if (tz1 > 0 && tz1 < minDistance && Math.abs(ox + rdx * tz1) <= bound + 0.1) minDistance = tz1;
        const tz2 = (-bound - oz) / rdz;
        if (tz2 > 0 && tz2 < minDistance && Math.abs(ox + rdx * tz2) <= bound + 0.1) minDistance = tz2;
      }

      for (let j = 0; j < obsLen; j++) {
        const obs = obsList[j];
        const px = obs.position.x;
        const pz = obs.position.z;
        if (obs.halfSize) {
          const hx = obs.halfSize.x;
          const hz = obs.halfSize.z;
          // Fast broadphase distance check
          if (Math.abs(px - ox) - hx > minDistance && Math.abs(pz - oz) - hz > minDistance) continue;
          let tmin = (px - hx - ox) / (rdx || 1e-8);
          let tmax = (px + hx - ox) / (rdx || 1e-8);
          if (tmin > tmax) { const tmp = tmin; tmin = tmax; tmax = tmp; }
          let tzmin = (pz - hz - oz) / (rdz || 1e-8);
          let tzmax = (pz + hz - oz) / (rdz || 1e-8);
          if (tzmin > tzmax) { const tmp = tzmin; tzmin = tzmax; tzmax = tmp; }
          if (!(tmin > tzmax || tzmin > tmax)) {
            const hitT = tmin > tzmin ? tmin : tzmin;
            if (hitT > 0 && hitT < minDistance) minDistance = hitT;
          }
        } else {
          const toX = px - ox;
          const toZ = pz - oz;
          const proj = toX * rdx + toZ * rdz;
          if (proj > 0 && proj < minDistance) {
            const lenSq = toX * toX + toZ * toZ;
            const perpSq = lenSq - proj * proj;
            const rSq = obs.radius * obs.radius;
            if (perpSq <= rSq) {
              const hitDist = proj - Math.sqrt(Math.max(0, rSq - perpSq));
              if (hitDist > 0 && hitDist < minDistance) minDistance = hitDist;
            }
          }
        }
      }

      this._cachedLidarPoints[i].distance = minDistance;
    }

    return this._cachedLidarPoints;
  }

  private updateCameras(dt: number) {
    // 1. Dynamic Smooth FOV transition
    if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.targetFov, Math.min(1, dt * 7));
      this.camera.updateProjectionMatrix();
    }

    const fwdVec = this._fwdVec.set(Math.sin(this.robotHeading), 0, Math.cos(this.robotHeading));
    const rightVec = this._rightVec.set(Math.cos(this.robotHeading), 0, -Math.sin(this.robotHeading));

    if (this.cameraMode === 'chase') {
      this.controls.enabled = false;
      const speedNorm = Math.min(1.8, Math.abs(this.activeLinearVel) / HARMONIZED_SPECS.maxLinearSpeed);
      this.targetFov = 54 + speedNorm * (this.graphics5dEnabled ? 7.5 : 5.0);

      const dist = 3.9 + speedNorm * 0.45;
      const height = 1.95 + (this.driveInputs.backward ? 0.35 : 0) - this.terrainPitchRad * 1.1;
      const lateralSwing = this.graphics5dEnabled ? -this.activeAngularVel * 0.14 : 0;
      const targetCamPos = this._tmpVecA
        .copy(this.robotPos)
        .addScaledVector(fwdVec, -dist)
        .addScaledVector(rightVec, lateralSwing);
      targetCamPos.y += height;

      const lookTarget = this._tmpVecB
        .copy(this.robotPos)
        .addScaledVector(fwdVec, 2.2);
      lookTarget.y += 0.45 - this.terrainPitchRad * 1.6;

      this.camera.position.lerp(targetCamPos, Math.min(1, dt * 8.5));
      this.controls.target.lerp(lookTarget, Math.min(1, dt * 9.5));
      this.camera.lookAt(this.controls.target);

    } else if (this.cameraMode === 'fpv') {
      this.controls.enabled = false;
      const speedNorm = Math.min(1.6, Math.abs(this.activeLinearVel) / HARMONIZED_SPECS.maxLinearSpeed);
      this.targetFov = 82 + (this.graphics5dEnabled ? speedNorm * 4 : 0);

      const camMount = this._tmpVecA
        .copy(this.robotPos)
        .addScaledVector(fwdVec, 1.15);
      camMount.y += 0.62;

      if (Math.abs(this.leftRpm) > 5 || Math.abs(this.rightRpm) > 5) {
        this.fpvShakeTimer += dt * 32;
        camMount.y += Math.sin(this.fpvShakeTimer) * 0.004;
        camMount.x += Math.cos(this.fpvShakeTimer * 0.5) * 0.0028;
      }

      const lookTarget = this._tmpVecB
        .copy(camMount)
        .addScaledVector(fwdVec, 12.0);
      lookTarget.y -= 0.15 + this.terrainPitchRad * 11.5;

      this.camera.position.lerp(camMount, Math.min(1, dt * 16));
      this.controls.target.lerp(lookTarget, Math.min(1, dt * 16));
      this.camera.lookAt(this.controls.target);

    } else if (this.cameraMode === 'top') {
      this.controls.enabled = false;
      this.targetFov = 38; // Crisp telephoto bird's-eye perspective
      const targetCamPos = this._tmpVecA.set(this.robotPos.x, this.robotPos.y + 14.2, this.robotPos.z + 0.02);
      this.camera.position.lerp(targetCamPos, Math.min(1, dt * 6.5));
      this.controls.target.lerp(this.robotPos, Math.min(1, dt * 8));
      this.camera.lookAt(this.controls.target);

    } else if (this.cameraMode === 'wheel') {
      this.controls.enabled = false;
      const speedNorm = Math.min(1.6, Math.abs(this.activeLinearVel) / HARMONIZED_SPECS.maxLinearSpeed);
      this.targetFov = 68 + (this.graphics5dEnabled ? speedNorm * 6 : 0); // Dynamic ground stance
      // Low perspective right next to the left wheel rim and ground
      const wheelCamPos = this._tmpVecA
        .copy(this.robotPos)
        .addScaledVector(rightVec, -1.42)
        .addScaledVector(fwdVec, -0.6);
      wheelCamPos.y += 0.34;

      const lookTarget = this._tmpVecB
        .copy(this.robotPos)
        .addScaledVector(fwdVec, 2.0)
        .addScaledVector(rightVec, -0.2);
      lookTarget.y += 0.22;

      this.camera.position.lerp(wheelCamPos, Math.min(1, dt * 8.5));
      this.controls.target.lerp(lookTarget, Math.min(1, dt * 9.5));
      this.camera.lookAt(this.controls.target);

    } else if (this.cameraMode === 'lidar') {
      this.controls.enabled = false;
      this.targetFov = 72; // Turret overview
      // Perched directly above the spinning RPLIDAR unit
      const lidarTurretPos = this._tmpVecA
        .copy(this.robotPos)
        .addScaledVector(fwdVec, -0.25);
      lidarTurretPos.y += 1.55;

      const lookTarget = this._tmpVecB
        .copy(this.robotPos)
        .addScaledVector(fwdVec, 6.5);
      lookTarget.y += 0.75;

      this.camera.position.lerp(lidarTurretPos, Math.min(1, dt * 8.5));
      this.controls.target.lerp(lookTarget, Math.min(1, dt * 9.5));
      this.camera.lookAt(this.controls.target);

    } else if (this.cameraMode === 'cinematic') {
      this.controls.enabled = false;
      this.targetFov = 44; // Showcase telephoto
      this.cinematicAngle += dt * 0.42; // Smooth studio rotation

      const radius = 4.4;
      const height = 1.95 + Math.sin(this.cinematicAngle * 1.5) * 0.45;
      const cinematicPos = this._tmpVecA.set(
        this.robotPos.x + Math.sin(this.cinematicAngle) * radius,
        this.robotPos.y + height,
        this.robotPos.z + Math.cos(this.cinematicAngle) * radius
      );

      const lookTarget = this._tmpVecB.copy(this.robotPos);
      lookTarget.y += 0.45;
      this.camera.position.lerp(cinematicPos, Math.min(1, dt * 4.5));
      this.controls.target.lerp(lookTarget, Math.min(1, dt * 6.5));
      this.camera.lookAt(this.controls.target);

    } else {
      // 'orbit' mode:
      this.controls.enabled = true;
      this.targetFov = this.isolatedPartId && this.isolatedMode !== 'none' ? 38 : 48;

      if (this.cameraTransition) {
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.cameraTransition.camPos.x, 8.5, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.cameraTransition.camPos.y, 8.5, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.cameraTransition.camPos.z, 8.5, dt);
        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.cameraTransition.target.x, 9.5, dt);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.cameraTransition.target.y, 9.5, dt);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.cameraTransition.target.z, 9.5, dt);

        if (
          this.camera.position.distanceTo(this.cameraTransition.camPos) < 0.02 &&
          this.controls.target.distanceTo(this.cameraTransition.target) < 0.02
        ) {
          this.camera.position.copy(this.cameraTransition.camPos);
          this.controls.target.copy(this.cameraTransition.target);
          this.cameraTransition = null;
        }
      } else if (this.isolatedPartId && this.isolatedMode !== 'none') {
        const b = this.jetbot.getPartBounding(this.isolatedPartId);
        if (b) {
          this.controls.target.lerp(b.center, Math.min(1, dt * 6));
        }
      }
      this.controls.update();
    }

    // Apply subtle 5D tactile haptic shake when trauma > 0 (impact / ramp shock)
    if (this.hapticFeedbackEnabled && this.cameraTrauma > 0.005) {
      const shake = this.cameraTrauma * this.cameraTrauma * 0.14;
      this.camera.position.x += (Math.random() * 2 - 1) * shake;
      this.camera.position.y += (Math.random() * 2 - 1) * shake * 0.7;
      this.camera.position.z += (Math.random() * 2 - 1) * shake;
    }
  }

  private renderScene() {
    if (
      this.composer &&
      !this.isSoftwareGl &&
      this.graphics5dEnabled &&
      this.displayQuality !== 'performance'
    ) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private findRaycastComponent(clientX: number, clientY: number): { id: string; label: string } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.mouse, this.camera);
    const intersects = this.raycaster.intersectObjects(this.jetbot.rootGroup.children, true);

    for (const hit of intersects) {
      if (hit.object.userData?.isGuideVisual) continue;
      let curr: THREE.Object3D | null = hit.object;
      while (curr && curr !== this.jetbot.rootGroup) {
        if (curr.userData && curr.userData.id) {
          return {
            id: curr.userData.id,
            label: curr.userData.label || curr.userData.id,
          };
        }
        curr = curr.parent;
      }
    }
    return null;
  }

  private onPointerDown = (event: MouseEvent) => {
    this.pointerDownPos = { x: event.clientX, y: event.clientY };
  };

  // Pointer Up selects 3D component only on genuine click (< 6px drag) so orbit drags never hijack tabs
  private onPointerUp = (event: MouseEvent) => {
    if (!this.pointerDownPos) return;
    const dist = Math.hypot(event.clientX - this.pointerDownPos.x, event.clientY - this.pointerDownPos.y);
    this.pointerDownPos = null;
    if (dist >= 6) return;

    const hit = this.findRaycastComponent(event.clientX, event.clientY);
    if (hit) {
      soundEngine.playClick();
      this.callbacks.onComponentSelect(hit.id);
    }
  };

  // Pointer Move for Interactive 3D Cursor & Component Hover
  private onPointerMove = (event: MouseEvent) => {
    if (this.isDestroyed || !this.renderer) return;
    const hit = this.findRaycastComponent(event.clientX, event.clientY);
    if (hit) {
      this.container.style.cursor = 'pointer';
      if (this.callbacks.onComponentHover) {
        this.callbacks.onComponentHover({
          id: hit.id,
          nameVi: hit.label,
          clientX: event.clientX,
          clientY: event.clientY,
        });
      }
      return;
    }

    this.container.style.cursor = 'default';
    if (this.callbacks.onComponentHover) {
      this.callbacks.onComponentHover(null);
    }
  };

  // Real-time 3D to Screen Hotspot Projections (active when anatomy overlay is shown)
  private updateHotspots = () => {
    if (!this.callbacks.onHotspotsUpdate || !this.hotspotsActive || this.isDestroyed || !this.container) return;

    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;

    const parts = [
      { id: 'wheels', nameVi: '1. Bánh Xe & TT Motor' },
      { id: 'motorBoard', nameVi: '2. Mạch Waveshare' },
      { id: 'jetson', nameVi: '3. NVIDIA Jetson Nano' },
      { id: 'ports', nameVi: '4. Cổng Kết Nối & GPIO' },
      { id: 'lidar', nameVi: '5. Cảm Biến RPLIDAR' },
      { id: 'camera', nameVi: '6. Camera Sony 8MP' },
      { id: 'antennas', nameVi: '7. Anten Kép SMA' },
    ];

    const hotspots: ComponentHotspot[] = [];
    const tempVec = new THREE.Vector3();
    const worldCenter = new THREE.Vector3();

    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p.id === 'wheels') {
        // Anchor pin directly on the Left Wheel tire/rim so bilateral wheel explosion is unmistakable
        this.jetbot.leftWheel.updateMatrixWorld(true);
        this.jetbot.leftWheel.getWorldPosition(worldCenter);
      } else {
        const b = this.jetbot.getPartBounding(p.id);
        if (!b) continue;
        worldCenter.copy(b.center);
      }

      tempVec.copy(worldCenter);
      tempVec.project(this.camera);

      const isFacing = tempVec.z < 1 && tempVec.z > -1;
      const screenX = ((tempVec.x + 1) / 2) * w;
      const screenY = ((-tempVec.y + 1) / 2) * h;
      const dist = this.camera.position.distanceTo(worldCenter);

      hotspots.push({
        id: p.id,
        nameVi: p.nameVi,
        index: i + 1,
        screenX,
        screenY,
        visible: isFacing && screenX >= -20 && screenX <= w + 20 && screenY >= -20 && screenY <= h + 20,
        distance: dist,
      });
    }

    const sig = hotspots
      .map((hs) => `${hs.id}:${Math.round(hs.screenX)},${Math.round(hs.screenY)},${hs.visible ? 1 : 0}`)
      .join('|');
    if (sig !== this.lastHotspotsSignature) {
      this.lastHotspotsSignature = sig;
      this.callbacks.onHotspotsUpdate(hotspots);
    }
  };

  private onResize = () => {
    if (!this.container || this.isDestroyed) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
      this.bloomPass?.resolution.set(w, h);
    }
    this.renderScene();
  };

  // Public Control APIs
  public setDriveDirection(dir: DriveDirection) {
    this.driveDir = dir;
    this.driveInputs = {
      forward: dir === 'forward',
      backward: dir === 'backward',
      left: dir === 'left',
      right: dir === 'right',
    };
    if (dir !== 'stop') {
      this.scriptMotorOverride.active = false;
      soundEngine.startMotorSound();
    }
  }

  public setDriveInputs(inputs: Partial<DriveInputs>) {
    this.driveInputs = { ...this.driveInputs, ...inputs };
    const isMoving =
      this.driveInputs.forward ||
      this.driveInputs.backward ||
      this.driveInputs.left ||
      this.driveInputs.right;
    if (isMoving) {
      soundEngine.startMotorSound();
    }
  }

  public setSpeedPercent(pct: number) {
    this.speedPercent = pct;
  }

  public setAutopilot(active: boolean) {
    this.isAutopilot = active;
    this.telemetryTimer = 0.1;
    if (active) {
      this.isLineFollower = false;
      this.scriptMotorOverride.active = false;
      this.driveDir = 'stop';
      this.avoidanceMemory = createInitialAvoidanceMemory();
      soundEngine.startMotorSound();
    }
  }

  public setLineFollower(active: boolean) {
    this.isLineFollower = active;
    this.telemetryTimer = 0.1;
    if (active) {
      this.isAutopilot = false;
      this.scriptMotorOverride.active = false;
      this.driveDir = 'stop';
      this.lineFollowerState = { prevLateralError: 0, travelDir: 0 };
      soundEngine.startMotorSound();
    }
  }

  public setScriptMotorCommand(leftNorm: number, rightNorm: number) {
    this.isAutopilot = false;
    this.isLineFollower = false;
    this.scriptMotorOverride = {
      active: true,
      leftNorm: Math.max(-1, Math.min(1, leftNorm)),
      rightNorm: Math.max(-1, Math.min(1, rightNorm)),
    };
    if (Math.abs(leftNorm) > 0.01 || Math.abs(rightNorm) > 0.01) {
      soundEngine.startMotorSound();
    }
  }

  public clearScriptMotorCommand() {
    this.scriptMotorOverride = { active: false, leftNorm: 0, rightNorm: 0 };
  }

  public getLiveSensorSnapshot(): RobotLiveSensorSnapshot {
    const headingDeg = (Math.round(((-this.robotHeading * 180) / Math.PI) % 360) + 360) % 360;
    return {
      minFront: this.lastMinFront,
      minLeft: this.lastMinLeft,
      minRight: this.lastMinRight,
      lineError: this.lastLineError,
      lineDetected: this.lastLineDetected,
      posX: parseFloat(this.robotPos.x.toFixed(2)),
      posZ: parseFloat(this.robotPos.z.toFixed(2)),
      headingDeg,
      elevationY: parseFloat(this.robotPos.y.toFixed(2)),
      activeTrackId: this.lastActiveTrackId,
    };
  }

  public setLineTrack(trackId: LineTrackId, warpToTrack = false) {
    this.selectedLineTrack = trackId;
    this.lineFollowerState = { prevLateralError: 0, travelDir: 0 };
    if (warpToTrack && trackId !== 'auto') {
      const spawn = GROUND_TRACK_LOOPS[trackId].spawn;
      const elev = getTerrainElevationAt(spawn.x, spawn.z, spawn.heading, this.currentMapId);
      this.terrainPitchRad = elev.pitchRad;
      this.robotPos.set(spawn.x, elev.y, spawn.z);
      this.robotHeading = spawn.heading;
      this.jetbot.rootGroup.position.copy(this.robotPos);
      this.jetbot.rootGroup.rotation.y = this.robotHeading;
      this.jetbot.rootGroup.rotation.x = this.terrainPitchRad;
      this.updateShadow(this.robotPos, this.robotHeading);
      this.lastActiveTrackId = trackId;
      this.telemetryTimer = 0.1;

      if (this.cameraMode === 'orbit') {
        const targetCenter = this.robotPos.clone().add(new THREE.Vector3(0, 0.45, 0));
        this.controls.target.copy(targetCenter);
        this.camera.position.set(
          this.robotPos.x - Math.sin(this.robotHeading) * 4.4,
          this.robotPos.y + 2.6,
          this.robotPos.z - Math.cos(this.robotHeading) * 4.4
        );
        this.camera.lookAt(targetCenter);
        this.controls.update();
      }
      soundEngine.playClick();
    }
  }

  public getLineTrack(): LineTrackId {
    return this.selectedLineTrack;
  }

  public setExplodedView(progress: number) {
    this.targetExplode = Math.max(0, Math.min(1, progress));
  }

  public setCameraView(mode: CameraViewMode) {
    this.cameraMode = mode;
    if (mode === 'orbit') {
      this.controls.enabled = true;
      this.targetFov = 46;
      const currentDist = this.camera.position.distanceTo(this.robotPos);
      if (currentDist < 2.0 || currentDist > 20.0) {
        this.camera.position.set(this.robotPos.x + 2.75, this.robotPos.y + 2.38, this.robotPos.z + 3.85);
      }
      this.controls.target.copy(this._tmpVecA.set(this.robotPos.x, this.robotPos.y + 0.34, this.robotPos.z));
    } else if (mode === 'cinematic') {
      const dx = this.camera.position.x - this.robotPos.x;
      const dz = this.camera.position.z - this.robotPos.z;
      this.cinematicAngle = Math.atan2(dx, dz);
    }
  }

  public cycleCamera(): CameraViewMode {
    const modes: CameraViewMode[] = ['orbit', 'chase', 'fpv', 'top', 'wheel', 'lidar', 'cinematic'];
    const idx = modes.indexOf(this.cameraMode);
    const nextMode = modes[(idx + 1) % modes.length];
    this.setCameraView(nextMode);
    return nextMode;
  }

  public getCameraView(): CameraViewMode {
    return this.cameraMode;
  }

  public resetRobotPosition() {
    this.scriptMotorOverride = { active: false, leftNorm: 0, rightNorm: 0 };
    this.robotPos.set(0, 0, 0);
    this.robotHeading = 0;
    this.terrainPitchRad = 0;
    this.terrainRollRad = 0;
    this.prevLinearVel = 0;
    this.worldVelX = 0;
    this.worldVelZ = 0;
    this.lastIsDrifting = false;
    this.lastDriftAngleDeg = 0;
    this.lastDriftRollRad = 0;
    this.cameraTrauma = 0;
    this.avoidanceMemory = createInitialAvoidanceMemory();
    this.lineFollowerState = { prevLateralError: 0, travelDir: 0 };
    this.jetbot.rootGroup.position.set(0, 0, 0);
    this.jetbot.rootGroup.rotation.set(0, 0, 0);
    this.updateShadow(this.robotPos, 0);
    this.telemetryTimer = 0.1;
    this.setCameraView('orbit');
  }

  // ==========================================
  // 3D MODEL STUDIO APIS
  // ==========================================

  public setRenderStyle(style: RenderShaderStyle) {
    this.jetbot.setRenderStyle(style);
  }

  public setChassisColor(hex: number) {
    this.jetbot.setChassisColor(hex);
  }

  public setPartVisibility(partId: string, visible: boolean) {
    this.jetbot.setPartVisibility(partId, visible);
  }

  public setDimensionsVisible(visible: boolean) {
    this.jetbot.setDimensionsVisible(visible);
  }

  public setModelVariant(variant: ModelVariant) {
    this.jetbot.setVariant(variant);
  }

  public getMeshStats(): { vertices: number; triangles: number; meshes: number } {
    return this.jetbot.getMeshStats();
  }

  public setHotspotsEnabled(enabled: boolean) {
    this.hotspotsActive = enabled;
    if (enabled) {
      this.lastHotspotsSignature = '';
    }
  }

  public setInspectionOrbitRange(allowUnderview: boolean) {
    this.controls.maxPolarAngle = allowUnderview ? Math.PI * 0.66 : Math.PI / 2 - 0.02;
  }

  public setAutoRotate(enabled: boolean, speed = 1.0) {
    this.autoRotateEnabled = enabled;
    this.autoRotateSpeed = speed;
    if (!enabled) {
      this.turntableAngle = 0;
      this.jetbot.rootGroup.rotation.y = this.robotHeading;
    }
  }

  public resetTurntableHeading() {
    this.autoRotateEnabled = false;
    this.turntableAngle = 0;
    this.jetbot.rootGroup.rotation.y = this.robotHeading;
  }

  public setHighlightedPart(partId: string | null) {
    this.jetbot.setHighlightedPart(partId);
  }

  public setPresetView(view: 'isometric' | 'top' | 'front' | 'side' | 'bottom') {
    this.cameraMode = 'orbit';
    this.controls.enabled = true;
    this.controls.maxPolarAngle = Math.PI * 0.66;
    this.targetFov = 46;

    const exp = Math.max(this.currentExplode, this.targetExplode);
    const center = this.robotPos.clone().add(new THREE.Vector3(0, 0.55 + exp * 0.45, 0));
    const scale = 1 + exp * 0.25;
    let camPos: THREE.Vector3;

    if (view === 'isometric') {
      camPos = center.clone().add(new THREE.Vector3(2.85 * scale, 1.75 * scale, 2.85 * scale));
    } else if (view === 'top') {
      camPos = center.clone().add(new THREE.Vector3(0, 4.15 * scale, 0.08));
    } else if (view === 'front') {
      camPos = center.clone().add(new THREE.Vector3(0, 0.35, 3.25 * scale));
    } else if (view === 'side') {
      camPos = center.clone().add(new THREE.Vector3(3.25 * scale, 0.35, 0));
    } else {
      camPos = new THREE.Vector3(
        this.robotPos.x + 1.85 * scale,
        0.12,
        this.robotPos.z + 1.85 * scale
      );
    }

    this.cameraTransition = { camPos, target: center };
  }

  public focusOnComponent(partId: string | null, mode: 'solo' | 'ghost' | 'none' = 'ghost') {
    this.isolatedPartId = partId;
    this.isolatedMode = mode;
    this.jetbot.isolatePart(partId, mode);
    this.jetbot.setHighlightedPart(partId);

    if (partId) {
      // Snap currentExplode if close or read live bounding after updating world matrix
      const b = this.jetbot.getPartBounding(partId);
      if (b) {
        this.cameraMode = 'orbit';
        this.controls.enabled = true;
        this.targetFov = 38;
        const dist = Math.max(0.95, b.radius * 2.35);
        const camPos = b.center.clone().add(new THREE.Vector3(dist * 0.72, dist * 0.52, dist * 0.85));
        this.cameraTransition = { camPos, target: b.center.clone() };
      }
    } else {
      this.isolatedPartId = null;
      this.isolatedMode = 'none';
      this.cameraMode = 'orbit';
      this.controls.enabled = true;
      this.targetFov = 48;
      const exp = Math.max(this.currentExplode, this.targetExplode);
      const center = this.robotPos.clone().add(new THREE.Vector3(0, 0.58 + exp * 0.64, 0));
      const scale = 1 + exp * 0.45;
      const camPos = center.clone().add(new THREE.Vector3(3.15 * scale, 1.85 * scale, 3.35 * scale));
      this.cameraTransition = { camPos, target: center };
    }
  }

  public teleportToZone(zoneId: MapZoneId) {
    const zone = MAP_ZONES.find((z) => z.id === zoneId) || MAP_ZONES[0];
    const elev = getTerrainElevationAt(zone.spawnPos.x, zone.spawnPos.z, zone.spawnPos.heading, this.currentMapId);
    this.terrainPitchRad = elev.pitchRad;
    this.robotPos.set(zone.spawnPos.x, Math.max(zone.spawnPos.y, elev.y), zone.spawnPos.z);
    this.robotHeading = zone.spawnPos.heading;
    this.jetbot.rootGroup.position.copy(this.robotPos);
    this.jetbot.rootGroup.rotation.y = this.robotHeading;
    this.jetbot.rootGroup.rotation.x = this.terrainPitchRad;
    this.updateShadow(this.robotPos, this.robotHeading);

    this.driveDir = 'stop';
    this.driveInputs = { forward: false, backward: false, left: false, right: false };
    this.avoidanceMemory = createInitialAvoidanceMemory();
    this.lineFollowerState = { prevLateralError: 0, travelDir: 0 };
    this.activeLinearVel = 0;
    this.activeAngularVel = 0;
    this.prevLinearVel = 0;
    this.worldVelX = 0;
    this.worldVelZ = 0;
    this.lastIsDrifting = false;
    this.lastDriftAngleDeg = 0;
    this.lastDriftRollRad = 0;
    this.leftRpm = 0;
    this.rightRpm = 0;
    this.telemetryTimer = 0.1;

    const backX = -Math.sin(this.robotHeading) * 4.8;
    const backZ = -Math.cos(this.robotHeading) * 4.8;
    const targetCenter = this.robotPos.clone().add(new THREE.Vector3(0, 0.45, 0));
    this.controls.target.copy(targetCenter);
    this.camera.position.set(this.robotPos.x + backX, this.robotPos.y + 2.65, this.robotPos.z + backZ);
    this.camera.lookAt(targetCenter);
    this.controls.update();

    soundEngine.playClick();
  }

  public setMap(mapId: SimulationMapId) {
    if (this.currentMapId === mapId) return;
    if (this.ghostRecordingActive) {
      this.ghostRecordingActive = false;
      this.ghostRecordingFrames = [];
    }
    this.currentMapId = mapId;
    this.arena.disposeArena();
    this.arena = buildArenaEnvironment(this.scene, {
      maxAnisotropy: this.maxAnisotropy,
      mapId,
      theme: this.currentTheme,
      weather: this.weather,
      dynamicTraffic: this.dynamicTrafficEnabled,
    });
    this.obstacles = this.arena.obstacles;
    this.updateShadow = this.arena.updateShadowPosition;
    this.arena.setGraphics5DEnabled(this.graphics5dEnabled);
    soundEngine.setMapAcoustics(mapId);

    // Auto-tune lighting theme cleanly for new map signature
    if (mapId === 'meadow') {
      this.setEnvironmentTheme('daylight_city');
    } else if (mapId === 'racetrack') {
      this.setEnvironmentTheme('golden_sunset');
    } else if (mapId === 'christmas_forest') {
      this.setEnvironmentTheme('night_drive');
    } else {
      this.setEnvironmentTheme(this.preferredNonMeadowTheme);
    }

    this.resetRobotPosition();
    this.camera.position.set(2.75, 2.38, 3.85);
    this.controls.target.set(0, 0.34, 0);
    this.controls.update();
    soundEngine.playClick();
  }

  public getMap(): SimulationMapId {
    return this.currentMapId;
  }

  public toggleHeadlights(): boolean {
    this.headlightsEnabled = !this.headlightsEnabled;
    this.jetbot.setHeadlights(this.headlightsEnabled);
    soundEngine.playClick();
    return this.headlightsEnabled;
  }

  public setHeadlights(enabled: boolean) {
    this.headlightsEnabled = enabled;
    this.jetbot.setHeadlights(enabled);
  }

  public getHeadlightsState(): boolean {
    return this.headlightsEnabled;
  }

  public toggleLaserBeam(): boolean {
    this.laserBeamEnabled = !this.laserBeamEnabled;
    this.jetbot.setLaserBeamVisible(this.laserBeamEnabled);
    soundEngine.playClick();
    return this.laserBeamEnabled;
  }

  public getLaserBeamState(): boolean {
    return this.laserBeamEnabled;
  }

  public setEnvironmentTheme(theme: EnvironmentTheme) {
    this.currentTheme = theme;
    if (this.currentMapId === 'original' || this.currentMapId === 'moon' || this.currentMapId === 'ocean') {
      this.preferredNonMeadowTheme = theme;
    }
    this.arena.setTheme(theme);

    if (theme === 'daylight_city') {
      this.keyLight.color.setHex(0xfff7e6);
      this.baseKeyIntensity = 2.05;
      this.keyLight.intensity = this.baseKeyIntensity;
      this.hemiLight.color.setHex(0xdbeafe);
      this.hemiLight.groundColor.setHex(0x334155);
      this.hemiLight.intensity = 0.82;
      this.rimLight.color.setHex(0xe0f2fe);
      this.rimLight.intensity = 0.58;
      this.scene.environmentIntensity = 0.46;
      this.renderer.toneMappingExposure = 0.94;
    } else if (theme === 'golden_sunset') {
      this.keyLight.color.setHex(0xfdba74);
      this.baseKeyIntensity = 2.1;
      this.keyLight.intensity = this.baseKeyIntensity;
      this.hemiLight.color.setHex(0xfb7185);
      this.hemiLight.groundColor.setHex(0x1e1b2e);
      this.hemiLight.intensity = 0.78;
      this.rimLight.color.setHex(0xf59e0b);
      this.rimLight.intensity = 1.15;
      this.scene.environmentIntensity = 0.58;
      this.renderer.toneMappingExposure = 1.02;
    } else if (theme === 'night_drive') {
      this.keyLight.color.setHex(0x93c5fd);
      this.baseKeyIntensity = 0.92;
      this.keyLight.intensity = this.baseKeyIntensity;
      this.hemiLight.color.setHex(0x1e3a8a);
      this.hemiLight.groundColor.setHex(0x020617);
      this.hemiLight.intensity = 0.48;
      this.rimLight.color.setHex(0x38bdf8);
      this.rimLight.intensity = 1.15;
      this.scene.environmentIntensity = 0.34;
      this.renderer.toneMappingExposure = 0.98;
    } else {
      // cyber_lab
      this.keyLight.color.setHex(0xfff4e0);
      this.baseKeyIntensity = 1.65;
      this.keyLight.intensity = this.baseKeyIntensity;
      this.hemiLight.color.setHex(0x93c5fd);
      this.hemiLight.groundColor.setHex(0x0f172a);
      this.hemiLight.intensity = 0.68;
      this.rimLight.color.setHex(0x38bdf8);
      this.rimLight.intensity = 1.15;
      this.scene.environmentIntensity = 0.54;
      this.renderer.toneMappingExposure = 0.98;
    }
    soundEngine.playClick();
  }

  public getEnvironmentTheme(): EnvironmentTheme {
    return this.currentTheme;
  }

  public setWeather(weather: WeatherType) {
    this.weather = weather;
    this.arena.setWeather(weather);
    soundEngine.setWeatherAmbience(weather);
    soundEngine.playClick();
  }

  public setTimeScale(scale: TimeScaleOption) {
    this.timeScale = scale;
    soundEngine.playClick();
  }

  public setDynamicTraffic(enabled: boolean) {
    this.dynamicTrafficEnabled = enabled;
    this.arena.setDynamicTrafficEnabled(enabled);
    soundEngine.playClick();
  }

  public setHapticFeedback(enabled: boolean) {
    this.hapticFeedbackEnabled = enabled;
    if (!enabled) this.cameraTrauma = 0;
    soundEngine.playClick();
  }

  public setDisplayQuality(quality: DisplayQuality) {
    this.displayQuality = quality;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    if (quality === 'performance') {
      this.renderer.setPixelRatio(this.isSoftwareGl ? 0.85 : 1);
      this.renderer.shadowMap.enabled = false;
      this.keyLight.castShadow = false;
    } else if (quality === 'ultra') {
      this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.keyLight.castShadow = !this.isSoftwareGl;
    } else {
      this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.keyLight.castShadow = !this.isSoftwareGl;
    }
    this.onResize();
    soundEngine.playClick();
  }

  public getDisplayQuality(): DisplayQuality {
    return this.displayQuality;
  }

  public setGraphics5DEnabled(enabled: boolean) {
    this.graphics5dEnabled = enabled;
    this.jetbot.setGraphics5DEnabled(enabled);
    this.arena.setGraphics5DEnabled(enabled);
    soundEngine.playClick();
  }

  public getGraphics5DEnabled(): boolean {
    return this.graphics5dEnabled;
  }

  public setDriftPhysicsEnabled(enabled: boolean) {
    this.driftPhysicsEnabled = enabled;
    if (!enabled) {
      this.worldVelX = 0;
      this.worldVelZ = 0;
      this.lastIsDrifting = false;
      this.lastDriftAngleDeg = 0;
      this.lastDriftRollRad = 0;
    }
    this.telemetryTimer = 0.1;
    soundEngine.playClick();
  }

  public getDriftPhysicsEnabled(): boolean {
    return this.driftPhysicsEnabled;
  }

  // ==========================================
  // GHOST REPLAY 5D APIS & STEPPER
  // ==========================================

  private captureCurrentFrame(t: number, speed: number): GhostFrame {
    return {
      t: parseFloat(t.toFixed(4)),
      x: parseFloat(this.robotPos.x.toFixed(4)),
      y: parseFloat(this.robotPos.y.toFixed(4)),
      z: parseFloat(this.robotPos.z.toFixed(4)),
      heading: parseFloat(this.robotHeading.toFixed(4)),
      pitch: parseFloat(this.terrainPitchRad.toFixed(4)),
      roll: parseFloat(this.terrainRollRad.toFixed(4)),
      speed: parseFloat(speed.toFixed(3)),
      leftWheelAngle: parseFloat(this.leftWheelAngle.toFixed(4)),
      rightWheelAngle: parseFloat(this.rightWheelAngle.toFixed(4)),
    };
  }

  private updateGhostReplayStep(rawDt: number, linearVel: number) {
    // 1. Update rolling recent buffer (reset if map switched)
    if (this.recentTrailMapId !== this.currentMapId) {
      this.recentTrailMapId = this.currentMapId;
      this.recentTrailFrames = [];
    }
    const lastRecent =
      this.recentTrailFrames.length > 0 ? this.recentTrailFrames[this.recentTrailFrames.length - 1] : null;
    if (
      shouldCaptureGhostFrame(lastRecent, {
        t: this.simElapsed,
        x: this.robotPos.x,
        y: this.robotPos.y,
        z: this.robotPos.z,
        heading: this.robotHeading,
        speed: linearVel,
      })
    ) {
      this.recentTrailFrames.push(this.captureCurrentFrame(this.simElapsed, linearVel));
      if (this.recentTrailFrames.length > 1400) {
        this.recentTrailFrames.shift();
      }
      if (!this.ghostRecordingActive && this.recentTrailFrames.length % 12 === 0) {
        this.emitGhostSnapshot();
      }
    }

    // 2. Capture active Ghost recording
    if (this.ghostRecordingActive) {
      const recElapsed = Math.max(0, this.simElapsed - this.ghostRecordingStartElapsed);
      const lastRec =
        this.ghostRecordingFrames.length > 0
          ? this.ghostRecordingFrames[this.ghostRecordingFrames.length - 1]
          : null;
      if (
        this.ghostRecordingFrames.length < MAX_GHOST_FRAMES &&
        shouldCaptureGhostFrame(lastRec, {
          t: recElapsed,
          x: this.robotPos.x,
          y: this.robotPos.y,
          z: this.robotPos.z,
          heading: this.robotHeading,
          speed: linearVel,
        })
      ) {
        this.ghostRecordingFrames.push(this.captureCurrentFrame(recElapsed, linearVel));
        if (this.ghostRecordingFrames.length >= 2) {
          this.ghostVisuals.updateTrajectory(this.ghostRecordingFrames);
        }
      }
    }

    // 3. Advance Holographic Ghost Replay
    let replayProgress = 1.0;
    let isReplayActive = false;
    let showGhostModel = false;

    if (this.activeGhostRecording && this.activeGhostRecording.frames.length >= 2) {
      const totalDur = Math.max(0.05, this.activeGhostRecording.durationSec);
      if (this.ghostStatus === 'playing') {
        this.ghostPlaybackTime += rawDt * this.ghostPlaybackSpeed;
        if (this.ghostPlaybackTime >= totalDur) {
          if (this.ghostLoopEnabled) {
            this.ghostPlaybackTime = this.ghostPlaybackTime % totalDur;
          } else {
            this.ghostPlaybackTime = totalDur;
            this.ghostStatus = 'paused';
            this.emitGhostSnapshot();
          }
        }
      }

      if (this.ghostStatus === 'playing' || this.ghostStatus === 'paused') {
        isReplayActive = true;
        showGhostModel = true;
        const sampled = sampleGhostPose(this.activeGhostRecording.frames, this.ghostPlaybackTime);
        this.lastSampledGhostPose = sampled;
        if (sampled) {
          replayProgress = sampled.progress;
          this.ghostVisuals.updateGhostPose(sampled, true);
        }
      } else {
        this.ghostVisuals.updateGhostPose(null, false);
      }
    } else {
      this.ghostVisuals.updateGhostPose(null, false);
    }

    const hasTrailToRender =
      this.ghostShowNeonTrail &&
      ((this.ghostRecordingActive && this.ghostRecordingFrames.length >= 2) ||
        (!this.ghostRecordingActive &&
          this.activeGhostRecording !== null &&
          this.activeGhostRecording.mapId === this.currentMapId));

    this.ghostVisuals.updateAnimation(
      this.simElapsed,
      replayProgress,
      hasTrailToRender,
      isReplayActive && !this.ghostRecordingActive
    );

    if (showGhostModel && this.simElapsed - this.lastGhostBroadcastElapsed > 0.25) {
      this.lastGhostBroadcastElapsed = this.simElapsed;
    }
  }

  public getGhostSnapshot(): GhostReplaySnapshot {
    const activeFrames = this.ghostRecordingActive
      ? this.ghostRecordingFrames
      : this.activeGhostRecording?.frames ?? [];
    const liveStats = this.ghostRecordingActive
      ? computeRecordingStats(this.ghostRecordingFrames)
      : null;
    const isPlayingOrPaused = this.ghostStatus === 'playing' || this.ghostStatus === 'paused';
    const pose = isPlayingOrPaused ? this.lastSampledGhostPose : null;
    const headingDeg = pose ? (Math.round(((-pose.heading * 180) / Math.PI) % 360) + 360) % 360 : 0;

    return {
      status: this.ghostStatus,
      isRecording: this.ghostRecordingActive,
      activeRecordingId: this.activeGhostRecording?.id ?? null,
      activeRecordingName: this.activeGhostRecording?.name ?? null,
      activeRecordingMapId: this.activeGhostRecording?.mapId ?? null,
      recordingDurationSec: liveStats
        ? liveStats.durationSec
        : this.activeGhostRecording?.durationSec ?? 0,
      recordingDistanceMeters: liveStats
        ? liveStats.distanceMeters
        : this.activeGhostRecording?.distanceMeters ?? 0,
      recordingFrameCount: this.ghostRecordingActive
        ? this.ghostRecordingFrames.length
        : this.activeGhostRecording?.frames.length ?? 0,
      recentBufferFrames: this.recentTrailFrames.length,
      playbackTimeSec: parseFloat(this.ghostPlaybackTime.toFixed(2)),
      playbackDurationSec: this.activeGhostRecording?.durationSec ?? 0,
      playbackSpeed: this.ghostPlaybackSpeed,
      loopEnabled: this.ghostLoopEnabled,
      showNeonTrail: this.ghostShowNeonTrail,
      ghostPose: pose
        ? {
            x: parseFloat(pose.x.toFixed(2)),
            y: parseFloat(pose.y.toFixed(2)),
            z: parseFloat(pose.z.toFixed(2)),
            headingDeg,
            speedMs: parseFloat(Math.abs(pose.speed).toFixed(2)),
          }
        : null,
      activeTrailPreview:
        this.ghostRecordingActive ||
        (this.activeGhostRecording && this.activeGhostRecording.mapId === this.currentMapId)
          ? buildRecordingPreviewPoints(activeFrames, 72)
          : [],
      savedRecordings: this.savedGhostRecordings,
    };
  }

  private emitGhostSnapshot() {
    this.callbacks.onGhostUpdate?.(this.getGhostSnapshot());
  }

  public startGhostRecording() {
    this.ghostRecordingActive = true;
    this.ghostStatus = 'recording';
    this.ghostRecordingStartElapsed = this.simElapsed;
    this.ghostPlaybackTime = 0;
    this.lastSampledGhostPose = null;
    this.ghostRecordingFrames = [this.captureCurrentFrame(0, this.activeLinearVel)];
    this.ghostVisuals.clearTrajectory();
    this.ghostVisuals.updateGhostPose(null, false);
    soundEngine.playClick();
    this.emitGhostSnapshot();
  }

  public stopAndSaveGhostRecording(customName?: string): GhostRecording | null {
    if (!this.ghostRecordingActive) return null;
    const finalElapsed = Math.max(0.05, this.simElapsed - this.ghostRecordingStartElapsed);
    this.ghostRecordingFrames.push(this.captureCurrentFrame(finalElapsed, this.activeLinearVel));
    this.ghostRecordingActive = false;

    const saved = createGhostRecordingObject({
      rawFrames: this.ghostRecordingFrames,
      mapId: this.currentMapId,
      weather: this.weather,
      existingCount: this.savedGhostRecordings.length,
      customName,
    });

    if (saved) {
      this.savedGhostRecordings = saveGhostRecordings([saved, ...this.savedGhostRecordings]);
      this.activeGhostRecording = saved;
      this.ghostStatus = 'ready';
      this.ghostPlaybackTime = 0;
      this.ghostShowNeonTrail = true;
      this.ghostVisuals.updateTrajectory(saved.frames);
    } else {
      this.ghostStatus = this.activeGhostRecording ? 'ready' : 'idle';
      if (this.activeGhostRecording && this.activeGhostRecording.mapId === this.currentMapId) {
        this.ghostVisuals.updateTrajectory(this.activeGhostRecording.frames);
      } else {
        this.ghostVisuals.clearTrajectory();
      }
    }

    soundEngine.playClick();
    this.emitGhostSnapshot();
    return saved;
  }

  public cancelGhostRecording() {
    if (!this.ghostRecordingActive) return;
    this.ghostRecordingActive = false;
    this.ghostRecordingFrames = [];
    this.ghostStatus = this.activeGhostRecording ? 'ready' : 'idle';
    if (this.activeGhostRecording && this.activeGhostRecording.mapId === this.currentMapId) {
      this.ghostVisuals.updateTrajectory(this.activeGhostRecording.frames);
    } else {
      this.ghostVisuals.clearTrajectory();
    }
    soundEngine.playClick();
    this.emitGhostSnapshot();
  }

  public saveRecentTrailAsGhost(customName?: string): GhostRecording | null {
    if (this.recentTrailFrames.length < 2) return null;
    const saved = createGhostRecordingObject({
      rawFrames: this.recentTrailFrames,
      mapId: this.currentMapId,
      weather: this.weather,
      existingCount: this.savedGhostRecordings.length,
      customName,
    });
    if (!saved) return null;

    this.savedGhostRecordings = saveGhostRecordings([saved, ...this.savedGhostRecordings]);
    this.activeGhostRecording = saved;
    this.ghostRecordingActive = false;
    this.ghostStatus = 'ready';
    this.ghostPlaybackTime = 0;
    this.ghostShowNeonTrail = true;
    this.ghostVisuals.updateTrajectory(saved.frames);
    soundEngine.playClick();
    this.emitGhostSnapshot();
    return saved;
  }

  public selectGhostRecording(id: string) {
    const found = this.savedGhostRecordings.find((r) => r.id === id);
    if (!found) return;
    this.ghostRecordingActive = false;
    this.activeGhostRecording = found;
    this.ghostPlaybackTime = 0;
    this.ghostStatus = 'ready';
    if (found.mapId !== this.currentMapId) {
      this.setMap(found.mapId);
    }
    this.ghostVisuals.updateTrajectory(found.frames);
    this.lastSampledGhostPose = sampleGhostPose(found.frames, 0);
    this.ghostVisuals.updateGhostPose(this.lastSampledGhostPose, false);
    soundEngine.playClick();
    this.emitGhostSnapshot();
  }

  public deleteGhostRecording(id: string) {
    this.savedGhostRecordings = saveGhostRecordings(
      this.savedGhostRecordings.filter((r) => r.id !== id)
    );
    if (this.activeGhostRecording?.id === id) {
      this.activeGhostRecording = this.savedGhostRecordings[0] ?? null;
      this.ghostPlaybackTime = 0;
      this.ghostStatus = this.activeGhostRecording ? 'ready' : 'idle';
      this.lastSampledGhostPose = null;
      if (this.activeGhostRecording && this.activeGhostRecording.mapId === this.currentMapId) {
        this.ghostVisuals.updateTrajectory(this.activeGhostRecording.frames);
      } else {
        this.ghostVisuals.clearTrajectory();
      }
      this.ghostVisuals.updateGhostPose(null, false);
    }
    soundEngine.playClick();
    this.emitGhostSnapshot();
  }

  public playGhostReplay() {
    if (this.ghostRecordingActive) {
      this.stopAndSaveGhostRecording();
    }
    if (!this.activeGhostRecording) return;
    if (this.activeGhostRecording.mapId !== this.currentMapId) {
      this.setMap(this.activeGhostRecording.mapId);
    }
    if (this.ghostPlaybackTime >= Math.max(0.05, this.activeGhostRecording.durationSec) - 0.02) {
      this.ghostPlaybackTime = 0;
    }
    this.ghostStatus = 'playing';
    this.ghostShowNeonTrail = true;
    this.ghostVisuals.updateTrajectory(this.activeGhostRecording.frames);
    soundEngine.playClick();
    this.emitGhostSnapshot();
  }

  public pauseGhostReplay() {
    if (this.ghostStatus === 'playing') {
      this.ghostStatus = 'paused';
      soundEngine.playClick();
      this.emitGhostSnapshot();
    }
  }

  public restartGhostReplay() {
    if (!this.activeGhostRecording) return;
    if (this.activeGhostRecording.mapId !== this.currentMapId) {
      this.setMap(this.activeGhostRecording.mapId);
    }
    this.ghostPlaybackTime = 0;
    this.ghostStatus = 'playing';
    this.ghostShowNeonTrail = true;
    this.ghostVisuals.updateTrajectory(this.activeGhostRecording.frames);
    soundEngine.playClick();
    this.emitGhostSnapshot();
  }

  public seekGhostReplay(progress01: number) {
    if (!this.activeGhostRecording) return;
    const clamped = Math.max(0, Math.min(1, progress01));
    this.ghostPlaybackTime = clamped * this.activeGhostRecording.durationSec;
    if (this.ghostStatus === 'ready') {
      this.ghostStatus = 'paused';
    }
    const sampled = sampleGhostPose(this.activeGhostRecording.frames, this.ghostPlaybackTime);
    this.lastSampledGhostPose = sampled;
    this.ghostVisuals.updateGhostPose(sampled, true);
    this.emitGhostSnapshot();
  }

  public setGhostPlaybackSpeed(speed: 0.5 | 1 | 2) {
    this.ghostPlaybackSpeed = speed;
    soundEngine.playClick();
    this.emitGhostSnapshot();
  }

  public setGhostLoop(loop: boolean) {
    this.ghostLoopEnabled = loop;
    soundEngine.playClick();
    this.emitGhostSnapshot();
  }

  public setGhostTrailVisible(visible: boolean) {
    this.ghostShowNeonTrail = visible;
    soundEngine.playClick();
    this.emitGhostSnapshot();
  }

  public captureSnapshot(): string {
    this.renderScene();
    return this.renderer.domElement.toDataURL('image/png');
  }


  public destroy() {
    this.isDestroyed = true;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.onResize);
    this.controls.removeEventListener('start', this.onControlsStart);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    cancelAnimationFrame(this.animFrameId);
    clearTimeout(this.animFrameId);
    this.ghostVisuals?.dispose();
    this.composer?.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
