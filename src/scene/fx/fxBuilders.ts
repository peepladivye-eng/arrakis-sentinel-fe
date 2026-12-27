import {
  AdditiveBlending,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Mesh,
  Object3D,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { clampFxUnit, fxConfig, resolveFxColor } from '../../config/fx.config';
import type { FraudRingLink, FxVec3 } from './types';

const UP_AXIS = new Vector3(0, 1, 0);

/**
 * Counts draw-call-producing objects inside a Three.js subtree.
 * Hidden branches (`visible === false`) and empty InstancedMeshes (`count === 0`)
 * emit zero draw calls and are excluded.
 */
export function countThreeDrawCalls(root: Object3D): number {
  let calls = 0;

  function visit(node: Object3D): void {
    if (!node.visible) return;
    if (node instanceof InstancedMesh) {
      if (node.count > 0) calls += 1;
    } else if (node instanceof Mesh) {
      calls += 1;
    } else if (node.type === 'Line' || node.type === 'LineSegments' || node.type === 'Points') {
      calls += 1;
    }

    for (let i = 0; i < node.children.length; i += 1) {
      const child = node.children[i];
      if (child) visit(child);
    }
  }

  visit(root);
  return calls;
}

export function disposeObject3DTree(root: Object3D): void {
  const seenGeoms = new Set<BufferGeometry>();
  const seenMats = new Set<ShaderMaterial>();
  root.traverse((node) => {
    if (node instanceof Mesh) {
      if (node.geometry instanceof BufferGeometry && !seenGeoms.has(node.geometry)) {
        seenGeoms.add(node.geometry);
        node.geometry.dispose();
      }
      if (node.material instanceof ShaderMaterial && !seenMats.has(node.material)) {
        seenMats.add(node.material);
        node.material.dispose();
      }
    }
  });
}

/* -------------------------------------------------------------------------- */
/* 1. SpoofGlitch (2 draw calls)                                              */
/* -------------------------------------------------------------------------- */

export interface SpoofGlitchResources {
  shellGeometry: CylinderGeometry;
  shellMaterial: ShaderMaterial;
  ringGeometry: RingGeometry;
  ringMaterial: ShaderMaterial;
  dispose: () => void;
}

export function createSpoofGlitchResources(): SpoofGlitchResources {
  const cfg = fxConfig.spoofGlitch;
  const primary = new Color(resolveFxColor(cfg.colorToken));
  const accent = new Color(resolveFxColor(cfg.accentColorToken));

  const shellGeometry = new CylinderGeometry(
    cfg.shellRadius,
    cfg.shellRadius * 1.12,
    cfg.shellHeight,
    cfg.shellRadialSegments,
    1,
    true,
  );
  shellGeometry.translate(0, cfg.shellHeight * 0.5, 0);

  const shellMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: {
      uColor: { value: primary },
      uAccent: { value: accent },
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uIntensity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uIntensity;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float jitterBand = step(0.84, fract(sin(floor(uv.y * 10.0) * 12.9898 + floor(uTime * 14.0)) * 43758.5453));
        pos.x += jitterBand * 0.22 * uIntensity * (sin(uTime * 31.0) > 0.0 ? 1.0 : -1.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform vec3 uColor;
      uniform vec3 uAccent;
      uniform float uTime;
      uniform float uOpacity;
      void main() {
        float scan = 0.5 + 0.5 * sin(vUv.y * 42.0 - uTime * 16.0);
        float verticalFade = (1.0 - vUv.y) * smoothstep(0.0, 0.14, vUv.y);
        float glitchMix = step(0.72, fract(sin(vUv.y * 23.0 + floor(uTime * 12.0)) * 913.7));
        vec3 col = mix(uColor, uAccent, glitchMix * 0.7);
        float alpha = uOpacity * verticalFade * (0.45 + 0.55 * scan);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const ringGeometry = new RingGeometry(
    cfg.ringInnerRadius,
    cfg.ringOuterRadius,
    cfg.ringSegments,
  );
  ringGeometry.rotateX(-Math.PI / 2);

  const ringMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: {
      uColor: { value: accent },
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uOpacity;
      void main() {
        vec2 centered = vUv - 0.5;
        float angle = atan(centered.y, centered.x);
        float seg = smoothstep(0.18, 0.28, abs(sin(angle * 4.0 + uTime * 2.5)));
        float flicker = 0.6 + 0.4 * sin(uTime * 21.0 + angle * 2.0);
        float alpha = uOpacity * seg * flicker;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  return {
    shellGeometry,
    shellMaterial,
    ringGeometry,
    ringMaterial,
    dispose: () => {
      shellGeometry.dispose();
      shellMaterial.dispose();
      ringGeometry.dispose();
      ringMaterial.dispose();
    },
  };
}

export function buildSpoofGlitchGroup(position: FxVec3, flagged: boolean): Group {
  const res = createSpoofGlitchResources();
  const group = new Group();
  group.name = 'fx-spoof-glitch';
  group.position.set(position[0], position[1], position[2]);
  group.visible = flagged;

  const shell = new Mesh(res.shellGeometry, res.shellMaterial);
  shell.name = 'fx-spoof-glitch-shell';
  group.add(shell);

  const ring = new Mesh(res.ringGeometry, res.ringMaterial);
  ring.name = 'fx-spoof-glitch-ring';
  ring.position.y = fxConfig.spoofGlitch.ringYOffset;
  group.add(ring);

  return group;
}

/* -------------------------------------------------------------------------- */
/* 2. LedgerTamperPulse (2 draw calls)                                        */
/* -------------------------------------------------------------------------- */

export interface LedgerTamperPulseResources {
  beamGeometry: CylinderGeometry;
  beamMaterial: ShaderMaterial;
  ringGeometry: RingGeometry;
  ringMaterial: ShaderMaterial;
  dispose: () => void;
}

export function createLedgerTamperPulseResources(): LedgerTamperPulseResources {
  const cfg = fxConfig.ledgerTamperPulse;
  const beamColor = new Color(resolveFxColor(cfg.colorToken));
  const coreColor = new Color(resolveFxColor(cfg.coreColorToken));

  const beamGeometry = new CylinderGeometry(
    cfg.beamTopRadius,
    cfg.beamBaseRadius,
    cfg.beamMaxHeight,
    cfg.beamRadialSegments,
    1,
    true,
  );
  beamGeometry.translate(0, cfg.beamMaxHeight * 0.5, 0);

  const beamMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: {
      uColor: { value: beamColor },
      uCoreColor: { value: coreColor },
      uProgress: { value: 0 },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform vec3 uColor;
      uniform vec3 uCoreColor;
      uniform float uProgress;
      uniform float uOpacity;
      void main() {
        float verticalFade = pow(1.0 - vUv.y, 1.35) * smoothstep(0.0, 0.08, vUv.y);
        float pulseBand = exp(-pow((vUv.y - uProgress) * 6.0, 2.0));
        vec3 col = mix(uColor, uCoreColor, pulseBand * 0.8);
        float alpha = uOpacity * (verticalFade * 0.75 + pulseBand * 0.55);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const ringGeometry = new RingGeometry(cfg.ringInnerRatio, cfg.ringOuterRatio, cfg.ringSegments);
  ringGeometry.rotateX(-Math.PI / 2);

  const ringMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: {
      uColor: { value: beamColor },
      uCoreColor: { value: coreColor },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform vec3 uColor;
      uniform vec3 uCoreColor;
      uniform float uOpacity;
      void main() {
        float dist = length(vUv - 0.5) * 2.0;
        float edge = smoothstep(0.76, 0.96, dist) * (1.0 - smoothstep(0.96, 1.0, dist));
        vec3 col = mix(uColor, uCoreColor, edge);
        float alpha = uOpacity * (0.45 + 0.55 * edge);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  return {
    beamGeometry,
    beamMaterial,
    ringGeometry,
    ringMaterial,
    dispose: () => {
      beamGeometry.dispose();
      beamMaterial.dispose();
      ringGeometry.dispose();
      ringMaterial.dispose();
    },
  };
}

export function buildLedgerTamperPulseGroup(position: FxVec3, active: boolean): Group {
  const res = createLedgerTamperPulseResources();
  const group = new Group();
  group.name = 'fx-ledger-tamper-pulse';
  group.position.set(position[0], position[1], position[2]);
  group.visible = active;

  const beam = new Mesh(res.beamGeometry, res.beamMaterial);
  beam.name = 'fx-ledger-tamper-beam';
  group.add(beam);

  const ring = new Mesh(res.ringGeometry, res.ringMaterial);
  ring.name = 'fx-ledger-tamper-ring';
  ring.position.y = fxConfig.ledgerTamperPulse.ringYOffset;
  group.add(ring);

  return group;
}

/* -------------------------------------------------------------------------- */
/* 3. FraudRingLinks (2 instanced draw calls for ANY number of links)         */
/* -------------------------------------------------------------------------- */

export interface FraudRingLinksResources {
  lineGeometry: CylinderGeometry;
  lineMaterial: ShaderMaterial;
  beadGeometry: IcosahedronGeometry;
  beadMaterial: ShaderMaterial;
  dispose: () => void;
}

export interface LinkTransformScratch {
  start: Vector3;
  end: Vector3;
  mid: Vector3;
  dir: Vector3;
  quat: Quaternion;
  dummy: Object3D;
}

export function createLinkTransformScratch(): LinkTransformScratch {
  return {
    start: new Vector3(),
    end: new Vector3(),
    mid: new Vector3(),
    dir: new Vector3(),
    quat: new Quaternion(),
    dummy: new Object3D(),
  };
}

export function writeFraudLinkMatrix(
  link: FraudRingLink,
  scratch: LinkTransformScratch,
): number {
  const yOff = fxConfig.fraudRingLinks.yOffset;
  scratch.start.set(link.from[0], link.from[1] + yOff, link.from[2]);
  scratch.end.set(link.to[0], link.to[1] + yOff, link.to[2]);
  scratch.dir.subVectors(scratch.end, scratch.start);
  const length = Math.max(fxConfig.fraudRingLinks.minLinkLength, scratch.dir.length());
  scratch.mid.addVectors(scratch.start, scratch.end).multiplyScalar(0.5);
  scratch.dir.multiplyScalar(1 / length);
  scratch.quat.setFromUnitVectors(UP_AXIS, scratch.dir);

  scratch.dummy.position.copy(scratch.mid);
  scratch.dummy.quaternion.copy(scratch.quat);
  const thickness = 0.75 + 0.65 * clampFxUnit(link.strength);
  scratch.dummy.scale.set(thickness, length, thickness);
  scratch.dummy.updateMatrix();
  return length;
}

export function createFraudRingLinksResources(): FraudRingLinksResources {
  const cfg = fxConfig.fraudRingLinks;
  const lineColor = new Color(resolveFxColor(cfg.colorToken));
  const pulseColor = new Color(resolveFxColor(cfg.pulseColorToken));

  const lineGeometry = new CylinderGeometry(
    cfg.lineRadius,
    cfg.lineRadius,
    1,
    cfg.lineRadialSegments,
    1,
    false,
  );

  const lineMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uColor: { value: lineColor },
      uPulseColor: { value: pulseColor },
      uTime: { value: 0 },
      uBaseOpacity: { value: cfg.baseOpacity },
      uPulseSpeed: { value: cfg.pulseSpeedHz },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      attribute float aStrength;
      varying vec2 vUv;
      varying float vPhase;
      varying float vStrength;
      void main() {
        vUv = uv;
        vPhase = aPhase;
        vStrength = aStrength;
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying float vPhase;
      varying float vStrength;
      uniform vec3 uColor;
      uniform vec3 uPulseColor;
      uniform float uTime;
      uniform float uBaseOpacity;
      uniform float uPulseSpeed;
      void main() {
        float travel = fract(uTime * uPulseSpeed + vPhase);
        float d = abs(vUv.y - travel);
        float wrapped = min(d, 1.0 - d);
        float pulse = exp(-pow(wrapped * 9.0, 2.0));
        vec3 col = mix(uColor, uPulseColor, pulse);
        float alpha = (uBaseOpacity * (0.4 + 0.6 * vStrength)) + pulse * 0.5;
        gl_FragColor = vec4(col, min(1.0, alpha));
      }
    `,
  });

  const beadGeometry = new IcosahedronGeometry(cfg.beadRadius, cfg.beadDetail);

  const beadMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uColor: { value: pulseColor },
      uOpacity: { value: 0.92 },
    },
    vertexShader: /* glsl */ `
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        gl_FragColor = vec4(uColor, uOpacity);
      }
    `,
  });

  return {
    lineGeometry,
    lineMaterial,
    beadGeometry,
    beadMaterial,
    dispose: () => {
      lineGeometry.dispose();
      lineMaterial.dispose();
      beadGeometry.dispose();
      beadMaterial.dispose();
    },
  };
}

export function buildFraudRingLinksGroup(links: readonly FraudRingLink[]): Group {
  const group = new Group();
  group.name = 'fx-fraud-ring-links';
  if (links.length === 0) {
    group.visible = false;
    return group;
  }

  const res = createFraudRingLinksResources();
  const scratch = createLinkTransformScratch();
  const phases = new Float32Array(links.length);
  const strengths = new Float32Array(links.length);

  const lineMesh = new InstancedMesh(res.lineGeometry, res.lineMaterial, links.length);
  lineMesh.name = 'fx-fraud-ring-lines-instanced';
  const beadMesh = new InstancedMesh(res.beadGeometry, res.beadMaterial, links.length);
  beadMesh.name = 'fx-fraud-ring-beads-instanced';

  for (let i = 0; i < links.length; i += 1) {
    const link = links[i];
    if (!link) continue;
    writeFraudLinkMatrix(link, scratch);
    lineMesh.setMatrixAt(i, scratch.dummy.matrix);
    phases[i] = (i * fxConfig.fraudRingLinks.pulsePhaseSpread) % 1;
    strengths[i] = clampFxUnit(link.strength);

    scratch.dummy.position.copy(scratch.mid);
    scratch.dummy.quaternion.identity();
    scratch.dummy.scale.setScalar(1);
    scratch.dummy.updateMatrix();
    beadMesh.setMatrixAt(i, scratch.dummy.matrix);
  }

  res.lineGeometry.setAttribute('aPhase', new InstancedBufferAttribute(phases, 1));
  res.lineGeometry.setAttribute('aStrength', new InstancedBufferAttribute(strengths, 1));
  lineMesh.instanceMatrix.needsUpdate = true;
  beadMesh.instanceMatrix.needsUpdate = true;
  lineMesh.count = links.length;
  beadMesh.count = links.length;

  group.add(lineMesh);
  group.add(beadMesh);
  return group;
}

/* -------------------------------------------------------------------------- */
/* 4. QuarantineDome (2 draw calls)                                           */
/* -------------------------------------------------------------------------- */

export interface QuarantineDomeResources {
  domeGeometry: SphereGeometry;
  domeMaterial: ShaderMaterial;
  ringGeometry: RingGeometry;
  ringMaterial: ShaderMaterial;
  dispose: () => void;
}

export function createQuarantineDomeResources(): QuarantineDomeResources {
  const cfg = fxConfig.quarantineDome;
  const domeColor = new Color(resolveFxColor(cfg.colorToken));
  const ringColor = new Color(resolveFxColor(cfg.ringColorToken));

  const domeGeometry = new SphereGeometry(
    1,
    cfg.widthSegments,
    cfg.heightSegments,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.5,
  );

  const domeMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: {
      uColor: { value: domeColor },
      uRingColor: { value: ringColor },
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uFresnelPower: { value: cfg.fresnelPower },
      uGridFreq: { value: cfg.gridFrequency },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalDir = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      uniform vec3 uColor;
      uniform vec3 uRingColor;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uFresnelPower;
      uniform float uGridFreq;
      void main() {
        float ndotv = abs(dot(normalize(vNormalDir), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndotv, uFresnelPower);
        float lat = abs(sin(vLocalPos.y * uGridFreq * 3.14159));
        float lon = abs(sin(atan(vLocalPos.z, vLocalPos.x) * (uGridFreq * 0.5)));
        float gridLine = smoothstep(0.92, 0.99, max(lat, lon));
        float scan = smoothstep(0.82, 0.99, sin(vLocalPos.y * 8.0 - uTime * 2.8));
        vec3 col = mix(uColor, uRingColor, gridLine * 0.65 + scan * 0.35);
        float alpha = uOpacity * (0.28 + fresnel * 0.95 + gridLine * 0.45 + scan * 0.3);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, min(0.92, alpha));
      }
    `,
  });

  const ringGeometry = new RingGeometry(cfg.ringInnerRatio, cfg.ringOuterRatio, cfg.ringSegments);
  ringGeometry.rotateX(-Math.PI / 2);

  const ringMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: {
      uColor: { value: ringColor },
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uOpacity;
      void main() {
        vec2 c = vUv - 0.5;
        float angle = atan(c.y, c.x);
        float dash = smoothstep(0.15, 0.25, abs(sin(angle * 8.0 - uTime * 1.1)));
        float alpha = uOpacity * (0.35 + 0.65 * dash);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  return {
    domeGeometry,
    domeMaterial,
    ringGeometry,
    ringMaterial,
    dispose: () => {
      domeGeometry.dispose();
      domeMaterial.dispose();
      ringGeometry.dispose();
      ringMaterial.dispose();
    },
  };
}

export function buildQuarantineDomeGroup(position: FxVec3, radius: number, active: boolean): Group {
  const res = createQuarantineDomeResources();
  const group = new Group();
  group.name = 'fx-quarantine-dome';
  group.position.set(position[0], position[1], position[2]);
  group.visible = active;

  const dome = new Mesh(res.domeGeometry, res.domeMaterial);
  dome.name = 'fx-quarantine-dome-shell';
  dome.scale.setScalar(radius);
  group.add(dome);

  const ring = new Mesh(res.ringGeometry, res.ringMaterial);
  ring.name = 'fx-quarantine-dome-ring';
  ring.position.y = fxConfig.quarantineDome.ringYOffset;
  ring.scale.setScalar(radius);
  group.add(ring);

  return group;
}

/* -------------------------------------------------------------------------- */
/* 5. RescueBeacon (3 draw calls)                                             */
/* -------------------------------------------------------------------------- */

export interface RescueBeaconResources {
  routeMaterial: ShaderMaterial;
  beaconGeometry: CylinderGeometry;
  beaconMaterial: ShaderMaterial;
  ringGeometry: RingGeometry;
  ringMaterial: ShaderMaterial;
  dispose: () => void;
}

export function createRescueRouteCurve(from: FxVec3, to: FxVec3): CatmullRomCurve3 {
  const cfg = fxConfig.rescueBeacon;
  const start = new Vector3(from[0], from[1] + cfg.routeYOffset, from[2]);
  const end = new Vector3(to[0], to[1] + cfg.routeYOffset, to[2]);
  const distance = start.distanceTo(end);
  const lift = Math.max(
    cfg.routeArcHeightMin,
    Math.min(cfg.routeArcHeightMax, distance * cfg.routeArcHeightFactor),
  );
  const mid = new Vector3().addVectors(start, end).multiplyScalar(0.5);
  mid.y += lift;
  const q1 = new Vector3().lerpVectors(start, end, 0.25);
  q1.y += lift * 0.72;
  const q3 = new Vector3().lerpVectors(start, end, 0.75);
  q3.y += lift * 0.72;

  return new CatmullRomCurve3([start, q1, mid, q3, end]);
}

export function createRescueRouteGeometry(from: FxVec3, to: FxVec3): TubeGeometry {
  const cfg = fxConfig.rescueBeacon;
  const curve = createRescueRouteCurve(from, to);
  return new TubeGeometry(
    curve,
    cfg.routeTubularSegments,
    cfg.routeRadius,
    cfg.routeRadialSegments,
    false,
  );
}

export function createRescueBeaconResources(): RescueBeaconResources {
  const cfg = fxConfig.rescueBeacon;
  const primary = new Color(resolveFxColor(cfg.colorToken));
  const accent = new Color(resolveFxColor(cfg.accentColorToken));

  const routeMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uColor: { value: primary },
      uAccent: { value: accent },
      uTime: { value: 0 },
      uProgress: { value: 0.5 },
      uDashDensity: { value: cfg.routeDashDensity },
      uOpacity: { value: cfg.routeOpacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform vec3 uColor;
      uniform vec3 uAccent;
      uniform float uTime;
      uniform float uProgress;
      uniform float uDashDensity;
      uniform float uOpacity;
      void main() {
        float visibleMask = 1.0 - smoothstep(uProgress - 0.04, uProgress + 0.01, vUv.x);
        float headGlow = exp(-pow((vUv.x - uProgress) * 18.0, 2.0));
        float dash = smoothstep(0.35, 0.55, fract(vUv.x * uDashDensity - uTime * 1.6));
        vec3 col = mix(uColor, uAccent, headGlow);
        float alpha = uOpacity * (visibleMask * (0.35 + 0.65 * dash) + headGlow * 0.9);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, min(1.0, alpha));
      }
    `,
  });

  const beaconGeometry = new CylinderGeometry(
    cfg.beaconRadiusTop,
    cfg.beaconRadiusBottom,
    cfg.beaconHeight,
    cfg.beaconRadialSegments,
    1,
    true,
  );
  beaconGeometry.translate(0, cfg.beaconHeight * 0.5, 0);

  const beaconMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: {
      uColor: { value: primary },
      uAccent: { value: accent },
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform vec3 uColor;
      uniform vec3 uAccent;
      uniform float uTime;
      uniform float uOpacity;
      void main() {
        float verticalFade = pow(1.0 - vUv.y, 1.25);
        float band = 0.5 + 0.5 * sin(vUv.y * 18.0 - uTime * 5.0);
        vec3 col = mix(uColor, uAccent, band * 0.45);
        float alpha = uOpacity * verticalFade * (0.55 + 0.45 * band);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const ringGeometry = new RingGeometry(cfg.ringInnerRatio, cfg.ringOuterRatio, cfg.ringSegments);
  ringGeometry.rotateX(-Math.PI / 2);

  const ringMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: {
      uColor: { value: primary },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        gl_FragColor = vec4(uColor, uOpacity);
      }
    `,
  });

  return {
    routeMaterial,
    beaconGeometry,
    beaconMaterial,
    ringGeometry,
    ringMaterial,
    dispose: () => {
      routeMaterial.dispose();
      beaconGeometry.dispose();
      beaconMaterial.dispose();
      ringGeometry.dispose();
      ringMaterial.dispose();
    },
  };
}

export function buildRescueBeaconGroup(from: FxVec3, to: FxVec3, active: boolean): Group {
  const res = createRescueBeaconResources();
  const routeGeo = createRescueRouteGeometry(from, to);
  const group = new Group();
  group.name = 'fx-rescue-beacon';
  group.visible = active;

  const routeMesh = new Mesh(routeGeo, res.routeMaterial);
  routeMesh.name = 'fx-rescue-route';
  group.add(routeMesh);

  const beaconMesh = new Mesh(res.beaconGeometry, res.beaconMaterial);
  beaconMesh.name = 'fx-rescue-beacon-flare';
  beaconMesh.position.set(to[0], to[1], to[2]);
  group.add(beaconMesh);

  const ringMesh = new Mesh(res.ringGeometry, res.ringMaterial);
  ringMesh.name = 'fx-rescue-beacon-ring';
  ringMesh.position.set(to[0], to[1] + fxConfig.rescueBeacon.ringYOffset, to[2]);
  group.add(ringMesh);

  return group;
}
