/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type SimulationMapId =
  | 'original'
  | 'moon'
  | 'ocean'
  | 'meadow'
  | 'racetrack'
  | 'christmas_forest';

export interface SimulationMapInfo {
  id: SimulationMapId;
  shortName: string;
  nameVi: string;
  tag: string;
  subtitle: string;
  gravityLabel: string;
  accentColor: string;
}

export type LineTrackId = 'auto' | 'roundabout' | 'race_track' | 'warehouse_agv';

export type WeatherType = 'clear' | 'rain' | 'wind_dust' | 'dense_fog' | 'snow' | 'cyclone';

export type TimeScaleOption = 0.5 | 1 | 2 | 4;

export type DisplayQuality = 'performance' | 'balanced' | 'ultra';

export interface DynamicActorRadarBlip {
  id: string;
  label: string;
  x: number;
  z: number;
  color: string;
}

export type AutoStatusCode =
  | 'MANUAL'
  | 'CLEAR'
  | 'CAUTIOUS'
  | 'AVOIDING_LEFT'
  | 'AVOIDING_RIGHT'
  | 'BACKUP_PIVOT'
  | 'LINE_LOCKED'
  | 'LINE_ACQUIRING'
  | 'LINE_OBSTACLE_AVOID';

export interface TelemetryData {
  leftMotorSpeed: number; // RPM (-200 to +200)
  rightMotorSpeed: number; // RPM (-200 to +200)
  linearVelocity: number; // m/s
  angularVelocity: number; // rad/s
  batteryVoltage: number; // Volts (e.g. 12.4V)
  batteryPercent: number; // 0 - 100%
  wifiSignalDbm: number; // e.g. -42 dBm
  cpuTemp: number; // Celsius
  gpuUsage: number; // %
  closestObstacleDist: number; // meters
  headingDeg: number; // 0 - 360 degrees
  currentMode: 'manual' | 'obstacle_avoidance' | 'line_follower';
  posX: number; // Arena X position in meters
  posZ: number; // Arena Z position in meters
  mapId?: SimulationMapId;
  elevationY?: number; // 3D surface elevation (meters)
  pitchDeg?: number; // Forward terrain slope pitch (degrees)
  rollDeg?: number; // Lateral terrain roll tilt (degrees)
  surfaceGrip?: number; // 0 - 100% effective surface traction
  gForce?: number; // Combined 3D inertial G-force
  tireSlipPercent?: number; // 0 - 100% wheel traction slip
  airTempC?: number; // Ambient world temperature (Celsius)
  weather?: WeatherType;
  terrainSurfaceType?: string;
  terrainLabelVi?: string;
  driftPhysicsEnabled?: boolean;
  isDrifting?: boolean;
  driftAngleDeg?: number;
  dynamicActors?: DynamicActorRadarBlip[];
  autoStatus?: AutoStatusCode;
  targetGapDeg?: number;
  lineError?: number; // -1 (left) to +1 (right)
  lineDetected?: boolean;
  lineConfidence?: number; // 0 - 100%
  activeTrackId?: Exclude<LineTrackId, 'auto'>;
}

export type EnvironmentTheme = 'cyber_lab' | 'daylight_city' | 'golden_sunset' | 'night_drive';

export type MapZoneId = 'dock' | 'city' | 'track' | 'warehouse' | 'maze';

export interface MapZoneInfo {
  id: MapZoneId;
  nameVi: string;
  nameEn: string;
  tag: string;
  description: string;
  spawnPos: { x: number; y: number; z: number; heading: number };
  color: string;
}

export type DriveDirection = 'forward' | 'backward' | 'left' | 'right' | 'stop';

export interface DriveInputs {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
}

export type CameraViewMode =
  | 'orbit'
  | 'chase'
  | 'fpv'
  | 'top'
  | 'wheel'
  | 'lidar'
  | 'cinematic';

export interface LidarScanPoint {
  angleDeg: number;
  distance: number;
}

export type ActiveTab = 'sim' | 'code' | 'model3d' | 'anatomy' | 'sensors' | 'cmu';

export type RenderShaderStyle = 'pbr' | 'wireframe' | 'xray' | 'clay' | 'thermal';

export type ModelVariant = 'rplidar' | 'standard' | 'stereo';

export interface Model3DOptions {
  renderStyle: RenderShaderStyle;
  chassisColor: string;
  autoRotate: boolean;
  autoRotateSpeed: number;
  showDimensions: boolean;
  showWireframeMesh: boolean;
  modelVariant: ModelVariant;
  visibleParts: {
    wheels: boolean;
    motorBoard: boolean;
    jetsonNano: boolean;
    ports: boolean;
    lidar: boolean;
    camera: boolean;
    antennas: boolean;
    stereo?: boolean;
  };
}

export interface DimensionInfo {
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  wheelTrackMm: number;
  wheelDiameterMm: number;
  groundClearanceMm: number;
  weightGrams: number;
  verticesCount: number;
  trianglesCount: number;
}

export type ComponentViewMode = 'assembly' | 'exploded' | 'ghost' | 'solo';

export interface JetBotComponentInfo {
  id: string;
  name: string;
  nameVi: string;
  category: 'mechanical' | 'electronic' | 'sensor' | 'compute';
  description: string;
  functions: string[];
  aiRole: string;
  hardwareInterface: {
    protocol: string;
    pinout: string;
    voltage: string;
    powerConsumption: string;
  };
  rosNode: {
    packageName: string;
    launchCommand: string;
    topics: string[];
  };
  practicalNotes: string;
  specs: Record<string, string>;
  explodeOffset: { x: number; y: number; z: number };
  realPhotos?: Array<{
    url: string;
    caption: string;
    perspective: string;
  }>;
}

export interface ComponentHotspot {
  id: string;
  nameVi: string;
  index: number;
  screenX: number;
  screenY: number;
  visible: boolean;
  distance: number;
}

export interface GhostFrame {
  t: number; // seconds elapsed since recording start
  x: number;
  y: number;
  z: number;
  heading: number; // radians
  pitch: number; // radians
  roll: number; // radians
  speed: number; // linear velocity m/s
  leftWheelAngle: number; // cumulative radians
  rightWheelAngle: number; // cumulative radians
}

export interface GhostRecording {
  id: string;
  name: string;
  mapId: SimulationMapId;
  weather: WeatherType;
  createdAt: number;
  durationSec: number;
  distanceMeters: number;
  maxSpeedMs: number;
  frames: GhostFrame[];
}

export type GhostPlaybackStatus = 'idle' | 'recording' | 'ready' | 'playing' | 'paused';

export interface GhostReplaySnapshot {
  status: GhostPlaybackStatus;
  isRecording: boolean;
  activeRecordingId: string | null;
  activeRecordingName: string | null;
  activeRecordingMapId: SimulationMapId | null;
  recordingDurationSec: number;
  recordingDistanceMeters: number;
  recordingFrameCount: number;
  recentBufferFrames: number;
  playbackTimeSec: number;
  playbackDurationSec: number;
  playbackSpeed: 0.5 | 1 | 2;
  loopEnabled: boolean;
  showNeonTrail: boolean;
  ghostPose: {
    x: number;
    y: number;
    z: number;
    headingDeg: number;
    speedMs: number;
  } | null;
  activeTrailPreview: Array<{ x: number; z: number }>;
  savedRecordings: GhostRecording[];
}

