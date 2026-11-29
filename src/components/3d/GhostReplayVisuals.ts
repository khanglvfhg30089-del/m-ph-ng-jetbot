/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import type { GhostFrame } from '../../types/jetbot';
import { buildNeonPathGeometryData, SampledGhostPose } from '../../utils/ghostReplay';

export interface GhostReplayVisualsHandle {
  rootGroup: THREE.Group;
  updateTrajectory: (frames: GhostFrame[]) => void;
  clearTrajectory: () => void;
  updateGhostPose: (pose: SampledGhostPose | null, visible: boolean) => void;
  updateAnimation: (elapsedSec: number, replayProgress: number, showTrail: boolean, isReplayActive: boolean) => void;
  dispose: () => void;
}

const NEON_RIBBON_VERTEX_SHADER = `
  attribute float aProgress;
  varying vec2 vUv;
  varying float vProgress;

  void main() {
    vUv = uv;
    vProgress = aProgress;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NEON_RIBBON_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uReplayProgress;
  uniform float uIsPlaying;
  uniform float uOpacityScale;
  varying vec2 vUv;
  varying float vProgress;

  void main() {
    float centerDist = abs(vUv.y * 2.0 - 1.0);
    float core = exp(-centerDist * centerDist * 10.0);
    float halo = exp(-centerDist * 3.0) * 0.62;

    // Flowing directional neon energy waves along the trajectory
    float waveA = 0.5 + 0.5 * sin(vUv.x * 3.8 - uTime * 5.2);
    float waveB = 0.5 + 0.5 * sin(vUv.x * 11.5 - uTime * 9.6);
    float shimmer = pow(max(0.0, sin(vUv.x * 24.0 - uTime * 11.0) * cos(vUv.y * 14.0 + uTime * 3.6)), 6.0);

    // Rich 5D neon gradient: cyan -> electric violet -> mint near Ghost head
    vec3 neonCyan = vec3(0.10, 0.92, 1.00);
    vec3 neonViolet = vec3(0.68, 0.34, 1.00);
    vec3 neonMint = vec3(0.20, 1.00, 0.72);
    vec3 baseColor = mix(neonCyan, neonViolet, 0.38 + 0.32 * sin(vProgress * 9.0 - uTime * 1.8));
    baseColor = mix(baseColor, neonMint, waveA * 0.24);

    // Comet highlight following the Ghost JetBot during active replay
    float distToGhost = abs(vProgress - uReplayProgress);
    float ghostComet = uIsPlaying * exp(-distToGhost * 28.0);
    float traveledMask = mix(1.0, vProgress <= uReplayProgress ? 1.15 : 0.48, uIsPlaying);

    vec3 finalColor = baseColor * (0.72 + 0.35 * waveB) + vec3(0.85, 0.98, 1.0) * (core * 0.55 + shimmer * 0.9 + ghostComet * 0.85);

    float capFade = smoothstep(0.0, 0.012, vProgress) * smoothstep(1.0, 0.988, vProgress);
    float alpha = (core * 0.85 + halo * 0.55 + shimmer * 0.45 + ghostComet * 0.55) * capFade * traveledMask * uOpacityScale;
    gl_FragColor = vec4(finalColor, clamp(alpha, 0.0, 0.95));
  }
`;

const SPARKLE_VERTEX_SHADER = `
  attribute float aProgress;
  attribute float aPhase;
  attribute float aSeed;
  uniform float uTime;
  uniform float uReplayProgress;
  uniform float uIsPlaying;
  uniform float uPixelRatio;
  varying float vTwinkle;
  varying float vSeed;
  varying float vBoost;

  void main() {
    vSeed = aSeed;
    float twinkle = pow(0.5 + 0.5 * sin(uTime * 4.8 + aPhase * 3.7), 3.0);
    float ghostNear = uIsPlaying * exp(-abs(aProgress - uReplayProgress) * 24.0);
    vTwinkle = 0.28 + 0.72 * twinkle;
    vBoost = ghostNear;

    vec3 pos = position;
    pos.y += sin(uTime * 2.1 + aPhase) * 0.065;
    pos.x += cos(uTime * 1.7 + aPhase * 1.3) * 0.025;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float baseSize = (22.0 + 22.0 * aSeed) * (0.48 + 0.78 * twinkle + ghostNear * 0.95);
    gl_PointSize = clamp(baseSize * uPixelRatio / max(1.0, -mvPos.z), 2.5, 30.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SPARKLE_FRAGMENT_SHADER = `
  uniform float uOpacityScale;
  varying float vTwinkle;
  varying float vSeed;
  varying float vBoost;

  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    // 4-point crystalline sparkle star + soft radial glow
    float starX = exp(-abs(p.x) * 8.5) * exp(-abs(p.y) * 2.2);
    float starY = exp(-abs(p.y) * 8.5) * exp(-abs(p.x) * 2.2);
    float core = exp(-r * r * 7.5);
    float intensity = clamp(core * 0.95 + (starX + starY) * 0.7, 0.0, 1.0);

    vec3 colA = vec3(0.22, 0.96, 1.00);
    vec3 colB = vec3(0.86, 0.45, 1.00);
    vec3 colC = vec3(0.32, 1.00, 0.76);
    vec3 tint = vSeed < 0.42 ? colA : (vSeed < 0.78 ? colB : colC);
    vec3 finalCol = mix(tint, vec3(1.0), core * 0.65 + vBoost * 0.35);

    gl_FragColor = vec4(finalCol, intensity * vTwinkle * uOpacityScale);
  }
`;

function createGhostJetBotComposite(): {
  group: THREE.Group;
  leftWheel: THREE.Group;
  rightWheel: THREE.Group;
  lidarTurret: THREE.Group;
  haloRing: THREE.Mesh;
  materialsToDispose: THREE.Material[];
  geometriesToDispose: THREE.BufferGeometry[];
} {
  const group = new THREE.Group();
  group.name = 'GhostJetBotHologram';

  const materialsToDispose: THREE.Material[] = [];
  const geometriesToDispose: THREE.BufferGeometry[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometriesToDispose.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materialsToDispose.push(m);
    return m;
  };

  const matHoloBody = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.25,
      transparent: true,
      opacity: 0.50,
      depthWrite: false,
    })
  );

  const matHoloAccent = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      emissive: 0xa855f7,
      emissiveIntensity: 0.95,
      roughness: 0.25,
      metalness: 0.2,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    })
  );

  const matHoloEdge = trackMat(
    new THREE.LineBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    })
  );

  const matHoloRim = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  // 1. Primary Chassis Deck (Extrude silhouette matching JetBot footprint)
  const deckShape = new THREE.Shape();
  deckShape.moveTo(-0.62, -0.78);
  deckShape.lineTo(0.62, -0.78);
  deckShape.lineTo(0.70, -0.45);
  deckShape.lineTo(0.70, 0.56);
  deckShape.lineTo(0.46, 0.92);
  deckShape.lineTo(-0.46, 0.92);
  deckShape.lineTo(-0.70, 0.56);
  deckShape.lineTo(-0.70, -0.45);
  deckShape.closePath();

  const deckGeo = trackGeo(
    new THREE.ExtrudeGeometry(deckShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 1,
    })
  );
  deckGeo.rotateX(Math.PI / 2);
  const deckMesh = new THREE.Mesh(deckGeo, matHoloBody);
  deckMesh.position.y = 0.34;
  group.add(deckMesh);

  const deckEdges = new THREE.LineSegments(trackGeo(new THREE.EdgesGeometry(deckGeo, 20)), matHoloEdge);
  deckEdges.position.copy(deckMesh.position);
  group.add(deckEdges);

  // 2. Top Canopy / Jetson Compute Core
  const coreGeo = trackGeo(new THREE.BoxGeometry(0.86, 0.22, 0.96));
  const coreMesh = new THREE.Mesh(coreGeo, matHoloAccent);
  coreMesh.position.set(0, 0.56, -0.04);
  group.add(coreMesh);

  const coreEdges = new THREE.LineSegments(trackGeo(new THREE.EdgesGeometry(coreGeo)), matHoloEdge);
  coreEdges.position.copy(coreMesh.position);
  group.add(coreEdges);

  // 3. Left & Right Rotating Hologram Wheels
  const makeGhostWheel = (xPos: number) => {
    const wGroup = new THREE.Group();
    wGroup.position.set(xPos, 0.38, 0.02);

    const tireGeo = trackGeo(new THREE.CylinderGeometry(0.38, 0.38, 0.22, 20));
    tireGeo.rotateZ(Math.PI / 2);
    const tireMesh = new THREE.Mesh(tireGeo, matHoloBody);
    wGroup.add(tireMesh);

    const rimRingGeo = trackGeo(new THREE.TorusGeometry(0.28, 0.025, 8, 20));
    rimRingGeo.rotateY(Math.PI / 2);
    const rimMesh = new THREE.Mesh(rimRingGeo, matHoloRim);
    rimMesh.position.x = xPos < 0 ? -0.11 : 0.11;
    wGroup.add(rimMesh);

    // Cross spoke bar so wheel rotation is visibly readable
    const spokeGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.04, 0.56));
    const spokeMesh = new THREE.Mesh(spokeGeo, matHoloAccent);
    wGroup.add(spokeMesh);

    return wGroup;
  };

  const leftWheel = makeGhostWheel(-0.84);
  const rightWheel = makeGhostWheel(0.84);
  group.add(leftWheel);
  group.add(rightWheel);

  // 4. Spinning RPLIDAR Turret
  const lidarTurret = new THREE.Group();
  lidarTurret.position.set(0, 0.88, -0.05);
  const lidarBodyGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.26, 0.16, 18));
  lidarTurret.add(new THREE.Mesh(lidarBodyGeo, matHoloAccent));
  const lidarSweepGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.04, 0.08));
  const lidarSweep = new THREE.Mesh(lidarSweepGeo, matHoloRim);
  lidarSweep.position.y = 0.05;
  lidarTurret.add(lidarSweep);
  group.add(lidarTurret);

  // 5. Front CSI Camera Silhouette
  const camMastGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.32, 0.14));
  const camMast = new THREE.Mesh(camMastGeo, matHoloBody);
  camMast.position.set(0, 0.56, 0.82);
  group.add(camMast);

  const camEyeGeo = trackGeo(new THREE.SphereGeometry(0.085, 12, 12));
  const camEye = new THREE.Mesh(camEyeGeo, matHoloRim);
  camEye.position.set(0, 0.66, 0.90);
  group.add(camEye);

  // 6. Dual Rear Antennas
  [-0.54, 0.54].forEach((ax) => {
    const antGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.032, 0.72, 8));
    const ant = new THREE.Mesh(antGeo, matHoloBody);
    ant.position.set(ax, 0.74, -0.62);
    ant.rotation.x = -0.18;
    group.add(ant);
  });

  // 7. Ground Holographic Halo Ring
  const haloGeo = trackGeo(new THREE.RingGeometry(0.95, 1.16, 36));
  haloGeo.rotateX(-Math.PI / 2);
  const haloRing = new THREE.Mesh(
    haloGeo,
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    )
  );
  haloRing.position.y = 0.035;
  group.add(haloRing);

  return {
    group,
    leftWheel,
    rightWheel,
    lidarTurret,
    haloRing,
    materialsToDispose,
    geometriesToDispose,
  };
}

export function createGhostReplayVisuals(scene: THREE.Scene, pixelRatio = 1): GhostReplayVisualsHandle {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'GhostReplay5DVisuals';
  scene.add(rootGroup);

  const trailGroup = new THREE.Group();
  trailGroup.name = 'GhostNeonTrajectoryGroup';
  rootGroup.add(trailGroup);

  // Ribbon ShaderMaterial
  const ribbonMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uReplayProgress: { value: 1 },
      uIsPlaying: { value: 0 },
      uOpacityScale: { value: 1 },
    },
    vertexShader: NEON_RIBBON_VERTEX_SHADER,
    fragmentShader: NEON_RIBBON_FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  let ribbonGeo = new THREE.BufferGeometry();
  const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbonMesh.frustumCulled = false;
  ribbonMesh.renderOrder = 8;
  trailGroup.add(ribbonMesh);

  // Shimmering Neon Sparkle Particles
  const sparkleMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uReplayProgress: { value: 1 },
      uIsPlaying: { value: 0 },
      uPixelRatio: { value: Math.max(1, pixelRatio) },
      uOpacityScale: { value: 0.92 },
    },
    vertexShader: SPARKLE_VERTEX_SHADER,
    fragmentShader: SPARKLE_FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  let sparkleGeo = new THREE.BufferGeometry();
  const sparklePoints = new THREE.Points(sparkleGeo, sparkleMat);
  sparklePoints.frustumCulled = false;
  sparklePoints.renderOrder = 9;
  trailGroup.add(sparklePoints);

  // Start & Finish Holographic Waypoint Rings
  const markerRingGeo = new THREE.RingGeometry(0.46, 0.64, 28);
  markerRingGeo.rotateX(-Math.PI / 2);
  const startMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const endMat = new THREE.MeshBasicMaterial({
    color: 0xe879f9,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const startRing = new THREE.Mesh(markerRingGeo, startMat);
  const endRing = new THREE.Mesh(markerRingGeo, endMat);
  startRing.visible = false;
  endRing.visible = false;
  trailGroup.add(startRing);
  trailGroup.add(endRing);

  // Composite Holographic Ghost JetBot
  const ghostBot = createGhostJetBotComposite();
  ghostBot.group.visible = false;
  rootGroup.add(ghostBot.group);

  const updateTrajectory = (frames: GhostFrame[]) => {
    const data = buildNeonPathGeometryData(frames, {
      verticalOffset: 0.095,
      halfWidth: 0.28,
      sparklesPerSegment: 4,
      maxRibbonPoints: 520,
    });

    if (!data) {
      ribbonMesh.visible = false;
      sparklePoints.visible = false;
      startRing.visible = false;
      endRing.visible = false;
      return;
    }

    const nextRibbonGeo = new THREE.BufferGeometry();
    nextRibbonGeo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    nextRibbonGeo.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2));
    nextRibbonGeo.setAttribute('aProgress', new THREE.BufferAttribute(data.progressAttr, 1));
    nextRibbonGeo.setIndex(new THREE.BufferAttribute(data.indices, 1));
    nextRibbonGeo.computeBoundingSphere();
    ribbonGeo.dispose();
    ribbonGeo = nextRibbonGeo;
    ribbonMesh.geometry = ribbonGeo;
    ribbonMesh.visible = true;

    const nextSparkleGeo = new THREE.BufferGeometry();
    nextSparkleGeo.setAttribute('position', new THREE.BufferAttribute(data.sparklePositions, 3));
    nextSparkleGeo.setAttribute('aProgress', new THREE.BufferAttribute(data.sparkleProgress, 1));
    nextSparkleGeo.setAttribute('aPhase', new THREE.BufferAttribute(data.sparklePhases, 1));
    nextSparkleGeo.setAttribute('aSeed', new THREE.BufferAttribute(data.sparkleSeeds, 1));
    nextSparkleGeo.computeBoundingSphere();
    sparkleGeo.dispose();
    sparkleGeo = nextSparkleGeo;
    sparklePoints.geometry = sparkleGeo;
    sparklePoints.visible = true;

    const first = frames[0];
    const last = frames[frames.length - 1];
    startRing.position.set(first.x, first.y + 0.04, first.z);
    startRing.visible = true;
    endRing.position.set(last.x, last.y + 0.04, last.z);
    endRing.visible = true;
  };

  const clearTrajectory = () => {
    ribbonMesh.visible = false;
    sparklePoints.visible = false;
    startRing.visible = false;
    endRing.visible = false;
  };

  const updateGhostPose = (pose: SampledGhostPose | null, visible: boolean) => {
    if (!pose || !visible) {
      ghostBot.group.visible = false;
      return;
    }
    ghostBot.group.visible = true;
    ghostBot.group.position.set(pose.x, pose.y, pose.z);
    ghostBot.group.rotation.set(pose.pitch, pose.heading, pose.roll);
    ghostBot.leftWheel.rotation.x = pose.leftWheelAngle;
    ghostBot.rightWheel.rotation.x = pose.rightWheelAngle;
  };

  const updateAnimation = (
    elapsedSec: number,
    replayProgress: number,
    showTrail: boolean,
    isReplayActive: boolean
  ) => {
    trailGroup.visible = showTrail;
    ribbonMat.uniforms.uTime.value = elapsedSec;
    ribbonMat.uniforms.uReplayProgress.value = replayProgress;
    ribbonMat.uniforms.uIsPlaying.value = isReplayActive ? 1.0 : 0.0;

    sparkleMat.uniforms.uTime.value = elapsedSec;
    sparkleMat.uniforms.uReplayProgress.value = replayProgress;
    sparkleMat.uniforms.uIsPlaying.value = isReplayActive ? 1.0 : 0.0;

    if (ghostBot.group.visible) {
      ghostBot.lidarTurret.rotation.y = elapsedSec * 9.5;
      const pulse = 1.0 + Math.sin(elapsedSec * 4.2) * 0.06;
      ghostBot.haloRing.scale.set(pulse, pulse, 1);
    }
    if (startRing.visible) {
      const s = 1.0 + Math.sin(elapsedSec * 3.0) * 0.05;
      startRing.scale.set(s, s, 1);
      endRing.scale.set(s, s, 1);
    }
  };

  const dispose = () => {
    scene.remove(rootGroup);
    ribbonGeo.dispose();
    sparkleGeo.dispose();
    ribbonMat.dispose();
    sparkleMat.dispose();
    markerRingGeo.dispose();
    startMat.dispose();
    endMat.dispose();
    ghostBot.geometriesToDispose.forEach((g) => g.dispose());
    ghostBot.materialsToDispose.forEach((m) => m.dispose());
  };

  return {
    rootGroup,
    updateTrajectory,
    clearTrajectory,
    updateGhostPose,
    updateAnimation,
    dispose,
  };
}
