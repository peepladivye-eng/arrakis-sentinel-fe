import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Color,
  DataTexture,
  DoubleSide,
  LinearFilter,
  RedFormat,
  ShaderMaterial,
  UnsignedByteType,
  Vector3,
} from 'three';
import { entityMaterialConfig, overlayConfig } from '../../config/entities.config';
import { getSceneColor } from '../scene.config';
import { DEFAULT_GRID_SIZE, packGridToUint8 } from '../entities/coords';
import { computeGroundedY, computeMarkerDistanceFade } from '../entities/grounding';
import { createDrapedGridGeometry } from '../entities/terrainDrape';
import type { HeightSampler, ScalarGrid } from '../entities/types';

export interface RiskOverlayProps {
  riskGrid: ScalarGrid;
  riskHiGrid?: ScalarGrid;
  showUpperBound?: boolean;
  gridSize?: number;
  sampleHeight?: HeightSampler;
  detailAmp?: number;
  visible?: boolean;
  opacity?: number;
  reducedMotion?: boolean;
}

const RISK_VERTEX = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RISK_FRAGMENT = /* glsl */ `
  uniform sampler2D uRiskTex;
  uniform sampler2D uRiskHiTex;
  uniform float uHasRiskHi;
  uniform float uShowUpperBound;
  uniform float uTime;
  uniform float uGridSize;
  uniform float uOpacity;
  uniform float uFade;
  uniform float uIsoLow;
  uniform float uIsoHigh;
  uniform float uIsoWidth;
  uniform float uPulseSpeed;
  uniform float uPulseAmp;
  uniform float uUpperTintOpacity;
  uniform float uReducedMotion;
  uniform vec3 uColorLow;
  uniform vec3 uColorMid;
  uniform vec3 uColorHigh;
  uniform vec3 uColorHiBound;

  varying vec2 vUv;

  float isoLine(sampler2D tex, vec2 uv, float level, float baseWidth) {
    float val = texture2D(tex, uv).r;
    float e = 1.0 / max(1.0, uGridSize);
    float gx = 0.5 * (texture2D(tex, uv + vec2(e, 0.0)).r - texture2D(tex, uv - vec2(e, 0.0)).r);
    float gy = 0.5 * (texture2D(tex, uv + vec2(0.0, e)).r - texture2D(tex, uv - vec2(0.0, e)).r);
    float grad = max(length(vec2(gx, gy)), 0.015);
    float distCells = abs(val - level) / grad;
    float widthCells = clamp(baseWidth * 18.0, 0.14, 0.42);
    return 1.0 - smoothstep(widthCells * 0.3, widthCells, distCells);
  }

  void main() {
    // Flip Y so row 0 of grid corresponds to north (top-left origin, +y down).
    vec2 gridUv = vec2(vUv.x, 1.0 - vUv.y);
    float r = texture2D(uRiskTex, gridUv).r;
    float rHi = mix(r, texture2D(uRiskHiTex, gridUv).r, uHasRiskHi);

    float activeVal = mix(r, max(r, rHi), uShowUpperBound * uHasRiskHi);

    // Soft heat layer gradient strictly using theme tokens.
    float lowMask = smoothstep(0.06, uIsoLow, r);
    float midMask = smoothstep(uIsoLow, uIsoHigh, r);
    vec3 heatColor = mix(uColorLow, uColorMid, midMask);
    heatColor = mix(heatColor, uColorHigh, smoothstep(uIsoHigh, 0.92, r));

    float heatAlpha = lowMask * 0.2 + midMask * 0.2 + smoothstep(uIsoHigh, 1.0, r) * 0.14;

    // Slow pulse for cells above 0.6 (disabled under reduced motion).
    float highZone = smoothstep(uIsoHigh - 0.02, uIsoHigh + 0.06, r);
    float pulseWave = 0.5 + 0.5 * sin(uTime * uPulseSpeed * 6.2831853);
    float pulse = mix(pulseWave * uPulseAmp, 0.0, uReducedMotion) * highZone;
    heatAlpha += pulse * 0.38;
    heatColor = mix(heatColor, uColorHigh * 1.18, pulse);

    // Thin crisp isolines at 0.3 and 0.6.
    float lineLow = isoLine(uRiskTex, gridUv, uIsoLow, uIsoWidth);
    float lineHigh = isoLine(uRiskTex, gridUv, uIsoHigh, uIsoWidth);
    float lineAlpha = max(lineLow * 0.72, lineHigh * 0.92);
    vec3 lineColor = mix(uColorMid, uColorHigh * 1.24, step(0.01, lineHigh));

    vec3 finalColor = mix(heatColor, lineColor, lineAlpha);
    float finalAlpha = max(heatAlpha, lineAlpha);

    // Optional upper-bound (R_hi) band and 0.6 isoline overlay.
    if (uShowUpperBound > 0.5 && uHasRiskHi > 0.5) {
      float band = smoothstep(uIsoLow * 0.6, uIsoHigh, rHi) * (1.0 - smoothstep(0.85, 1.0, r));
      float delta = max(0.0, rHi - r);
      float hatch = 0.6 + 0.4 * sin((vUv.x + vUv.y) * 180.0);
      float hiLineLow = isoLine(uRiskHiTex, gridUv, uIsoLow, uIsoWidth * 0.85) * 0.5;
      float hiLineHigh = isoLine(uRiskHiTex, gridUv, uIsoHigh, uIsoWidth * 0.85) * 0.82;
      float hiAlpha = max(delta * band * hatch * uUpperTintOpacity, max(hiLineLow, hiLineHigh));

      finalColor = mix(finalColor, uColorHiBound, clamp(hiAlpha, 0.0, 0.82));
      finalAlpha = max(finalAlpha, hiAlpha);
    }

    finalAlpha *= uOpacity * uFade;
    if (finalAlpha < 0.01 || activeVal < 0.02) discard;

    gl_FragColor = vec4(finalColor, clamp(finalAlpha, 0.0, 0.92));
  }
`;

function createScalarTexture(size: number): DataTexture {
  const data = new Uint8Array(size * size);
  const tex = new DataTexture(data, size, size, RedFormat, UnsignedByteType);
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Risk heatmap decal draped over the terrain heightfield with thin isolines at 0.3 & 0.6,
 * polygonOffset z-fighting protection, slow pulse above 0.6, distance fade, and R_hi toggle.
 */
export function RiskOverlay({
  riskGrid,
  riskHiGrid,
  showUpperBound = false,
  gridSize = DEFAULT_GRID_SIZE,
  sampleHeight,
  detailAmp = entityMaterialConfig.grounding.detailAmp,
  visible = true,
  opacity = overlayConfig.risk.defaultOpacity,
  reducedMotion = false,
}: RiskOverlayProps) {
  const { camera } = useThree();
  const centerVec = useMemo(() => new Vector3(0, 0, 0), []);

  const geometry = useMemo(() => {
    const drapedSampler = sampleHeight
      ? (cx: number, cy: number) => computeGroundedY(sampleHeight(cx, cy), 0, detailAmp, 0)
      : undefined;
    const yOff = sampleHeight
      ? overlayConfig.risk.yOffset
      : computeGroundedY(0, overlayConfig.risk.yOffset, detailAmp, 0);
    return createDrapedGridGeometry(
      gridSize,
      sampleHeight ? overlayConfig.risk.decalSegments : 1,
      yOff,
      drapedSampler,
    );
  }, [detailAmp, gridSize, sampleHeight]);

  const riskTex = useMemo(() => createScalarTexture(gridSize), [gridSize]);
  const riskHiTex = useMemo(() => createScalarTexture(gridSize), [gridSize]);

  const material = useMemo(() => {
    return new ShaderMaterial({
      vertexShader: RISK_VERTEX,
      fragmentShader: RISK_FRAGMENT,
      uniforms: {
        uRiskTex: { value: riskTex },
        uRiskHiTex: { value: riskHiTex },
        uHasRiskHi: { value: 0 },
        uShowUpperBound: { value: 0 },
        uTime: { value: 0 },
        uGridSize: { value: gridSize },
        uOpacity: { value: opacity },
        uFade: { value: 1 },
        uIsoLow: { value: overlayConfig.risk.isolineLow },
        uIsoHigh: { value: overlayConfig.risk.isolineHigh },
        uIsoWidth: { value: overlayConfig.risk.isolineWidth },
        uPulseSpeed: { value: overlayConfig.risk.pulseSpeedHz },
        uPulseAmp: { value: overlayConfig.risk.pulseAmplitude },
        uUpperTintOpacity: { value: overlayConfig.risk.upperBoundTintOpacity },
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
        uColorLow: { value: new Color(getSceneColor('spice')) },
        uColorMid: { value: new Color(getSceneColor('warn')) },
        uColorHigh: { value: new Color(getSceneColor('threat')) },
        uColorHiBound: { value: new Color(getSceneColor('threat')) },
      },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
  }, [riskTex, riskHiTex]); // eslint-disable-line react-hooks/exhaustive-deps

  const riskTexRef = useRef<DataTexture | null>(null);
  const riskHiTexRef = useRef<DataTexture | null>(null);
  const matRef = useRef<ShaderMaterial | null>(null);

  useEffect(() => {
    riskTexRef.current = riskTex;
    riskHiTexRef.current = riskHiTex;
    matRef.current = material;
    return () => {
      riskTexRef.current = null;
      riskHiTexRef.current = null;
      matRef.current = null;
    };
  }, [material, riskHiTex, riskTex]);

  useEffect(() => {
    const tex = riskTexRef.current;
    if (!tex) return;
    packGridToUint8(riskGrid, tex.image.data as Uint8Array);
    tex.needsUpdate = true;
  }, [riskGrid]);

  useEffect(() => {
    const tex = riskHiTexRef.current;
    if (riskHiGrid && tex) {
      packGridToUint8(riskHiGrid, tex.image.data as Uint8Array);
      tex.needsUpdate = true;
    }
    const mat = matRef.current;
    if (mat?.uniforms.uHasRiskHi) {
      mat.uniforms.uHasRiskHi.value = riskHiGrid ? 1 : 0;
    }
  }, [riskHiGrid]);

  useEffect(() => {
    const mat = matRef.current;
    if (!mat) return;
    const u = mat.uniforms;
    if (u.uShowUpperBound) u.uShowUpperBound.value = showUpperBound ? 1 : 0;
    if (u.uOpacity) u.uOpacity.value = opacity;
    if (u.uReducedMotion) u.uReducedMotion.value = reducedMotion ? 1 : 0;
  }, [opacity, reducedMotion, showUpperBound]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
      riskTex.dispose();
      riskHiTex.dispose();
    };
  }, [geometry, material, riskHiTex, riskTex]);

  useFrame((state) => {
    const mat = matRef.current;
    if (!mat) return;
    if (mat.uniforms.uTime) {
      mat.uniforms.uTime.value = state.clock.elapsedTime;
    }
    if (mat.uniforms.uFade) {
      const dist = camera.position.distanceTo(centerVec);
      mat.uniforms.uFade.value = Math.max(0.24, computeMarkerDistanceFade(dist));
    }
  });

  if (!visible) return null;

  return <mesh geometry={geometry} material={material} renderOrder={1} name="risk-overlay" />;
}
