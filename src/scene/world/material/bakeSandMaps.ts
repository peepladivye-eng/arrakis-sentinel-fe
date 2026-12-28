import {
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { worldConfig } from '../../../config/world.config';

export interface BakedSandMaps {
  /** Tileable tangent-space ripple normal map (RGB = normal, A = ripple height). */
  readonly normalMap: Texture;
  /** Tileable sand surface map (R = roughness var, G = cavity AO, B = glitter mask, A = packed sand mask). */
  readonly surfaceMap: Texture;
  /** Releases both GPU render targets created at startup. */
  readonly dispose: () => void;
}

const BAKE_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4( position.xy, 0.0, 1.0 );
}
`;

const BAKE_COMMON_GLSL = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uSeed;

const float TAU = 6.28318530718;

// Periodic hash on an integer grid wrapped at "period" so every octave tiles seamlessly.
float pHash( vec2 p, vec2 period, float seed ) {
  vec2 w = mod( mod( p, period ) + period, period );
  vec2 q = w + vec2( seed * 19.31, -seed * 13.73 );
  return fract( sin( dot( q, vec2( 127.1, 311.7 ) ) ) * 43758.5453123 );
}

float pNoise( vec2 uv, vec2 period, float seed ) {
  vec2 p = uv * period;
  vec2 i = floor( p );
  vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  float a = pHash( i, period, seed );
  float b = pHash( i + vec2( 1.0, 0.0 ), period, seed );
  float c = pHash( i + vec2( 0.0, 1.0 ), period, seed );
  float d = pHash( i + vec2( 1.0, 1.0 ), period, seed );
  return mix( mix( a, b, u.x ), mix( c, d, u.x ), u.y );
}

// Asymmetric wind-ripple heightfield in [0, 1], periodic on [0, 1]^2.
float rippleHeight( vec2 uv ) {
  float warpA = pNoise( uv, vec2( 4.0, 4.0 ), uSeed + 1.0 ) * 2.0 - 1.0;
  float warpB = pNoise( uv, vec2( 8.0, 8.0 ), uSeed + 5.0 ) * 2.0 - 1.0;
  float phase = ( uv.x * 16.0 ) * TAU
    + sin( ( uv.y * 2.0 ) * TAU + warpA * 2.6 ) * 1.15
    + warpB * 0.85;
  // Asymmetric saw-softened wave mimics aeolian wind ripples (gentle back, sharper leeward crest).
  float s = sin( phase );
  float asym = sin( phase + 0.38 * sin( phase ) );
  float mainRipple = 0.5 + 0.5 * ( 0.65 * asym + 0.35 * s );

  float subPhase = ( uv.x * 32.0 + uv.y * 2.0 ) * TAU + warpB * 1.3;
  float microRipple = 0.5 + 0.5 * sin( subPhase + 0.25 * sin( subPhase ) );

  float grain = pNoise( uv, vec2( 64.0, 64.0 ), uSeed + 11.0 );
  float macroPatch = pNoise( uv, vec2( 6.0, 6.0 ), uSeed + 17.0 );
  return clamp( mainRipple * 0.68 + microRipple * 0.20 + macroPatch * 0.08 + grain * 0.04, 0.0, 1.0 );
}
`;

const BAKE_NORMAL_FRAGMENT = /* glsl */ `
${BAKE_COMMON_GLSL}

void main() {
  float eps = 1.0 / 512.0;
  float hL = rippleHeight( vUv - vec2( eps, 0.0 ) );
  float hR = rippleHeight( vUv + vec2( eps, 0.0 ) );
  float hD = rippleHeight( vUv - vec2( 0.0, eps ) );
  float hU = rippleHeight( vUv + vec2( 0.0, eps ) );
  float hC = rippleHeight( vUv );

  float strength = 16.0;
  vec3 n = normalize( vec3( ( hL - hR ) * strength, ( hD - hU ) * strength, 1.0 ) );
  gl_FragColor = vec4( n * 0.5 + 0.5, hC );
}
`;

const BAKE_SURFACE_FRAGMENT = /* glsl */ `
${BAKE_COMMON_GLSL}

void main() {
  float eps = 1.0 / 256.0;
  float hC = rippleHeight( vUv );
  float hL = rippleHeight( vUv - vec2( eps, 0.0 ) );
  float hR = rippleHeight( vUv + vec2( eps, 0.0 ) );
  float hD = rippleHeight( vUv - vec2( 0.0, eps ) );
  float hU = rippleHeight( vUv + vec2( 0.0, eps ) );

  // Curvature proxy: troughs have positive laplacian (higher occlusion), crests are exposed.
  float laplacian = ( hL + hR + hD + hU ) - 4.0 * hC;
  float cavityAo = clamp( 0.86 - laplacian * 1.9 + ( hC - 0.5 ) * 0.26, 0.35, 1.0 );

  // Wind-packed ridges are slightly smoother; loose sand troughs and grain patches are rougher.
  float patchN = pNoise( vUv, vec2( 6.0, 6.0 ), uSeed + 23.0 );
  float grainFine = pNoise( vUv, vec2( 128.0, 128.0 ), uSeed + 37.0 );
  float packedMask = clamp( smoothstep( 0.32, 0.78, hC ) * 0.7 + ( 1.0 - patchN ) * 0.3, 0.0, 1.0 );
  float roughnessVar = clamp( mix( 0.75, 0.25, packedMask ) + ( grainFine - 0.5 ) * 0.16, 0.0, 1.0 );

  // Sparse crisp quartz/silica glitter sparkles (higher density on wind-packed crests).
  float g1 = pNoise( vUv, vec2( 192.0, 192.0 ), uSeed + 53.0 );
  float g2 = pNoise( vUv + vec2( 0.37, 0.61 ), vec2( 256.0, 256.0 ), uSeed + 71.0 );
  float sparkle = smoothstep( 0.84, 0.99, g1 * g2 * 1.38 );
  float glitterMask = clamp( sparkle * ( 0.45 + 0.55 * packedMask ), 0.0, 1.0 );

  gl_FragColor = vec4( roughnessVar, cavityAo, glitterMask, packedMask );
}
`;

function createBakeTarget(size: number, maxAnisotropy: number): WebGLRenderTarget {
  const target = new WebGLRenderTarget(size, size, {
    format: RGBAFormat,
    type: UnsignedByteType,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
    stencilBuffer: false,
  });
  target.texture.wrapS = RepeatWrapping;
  target.texture.wrapT = RepeatWrapping;
  target.texture.minFilter = LinearMipmapLinearFilter;
  target.texture.magFilter = LinearFilter;
  target.texture.generateMipmaps = true;
  target.texture.anisotropy = maxAnisotropy;
  return target;
}

/**
 * Bakes tileable seeded sand ripple normal, roughness, cavity AO, and glitter maps
 * ONCE at startup into two mipmapped, anisotropic WebGLRenderTargets via a fragment pass.
 * Restores previous renderer state and immediately disposes temporary bake objects.
 */
export function bakeSandMaps(
  renderer: WebGLRenderer,
  seed: number = worldConfig.terrain.defaultSeed,
  resolution: number = worldConfig.terrain.bakeResolution,
): BakedSandMaps {
  const size = Math.max(64, Math.min(1024, resolution));
  const maxAniso = Math.min(
    worldConfig.terrain.maxAnisotropy,
    renderer.capabilities.getMaxAnisotropy(),
  );

  const normalTarget = createBakeTarget(size, maxAniso);
  const surfaceTarget = createBakeTarget(size, maxAniso);

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geometry = new PlaneGeometry(2, 2);
  const uniforms = { uSeed: { value: seed } };

  const normalMat = new ShaderMaterial({
    uniforms,
    vertexShader: BAKE_VERTEX_SHADER,
    fragmentShader: BAKE_NORMAL_FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });

  const surfaceMat = new ShaderMaterial({
    uniforms,
    vertexShader: BAKE_VERTEX_SHADER,
    fragmentShader: BAKE_SURFACE_FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });

  const quad = new Mesh(geometry, normalMat);
  const bakeScene = new Scene();
  bakeScene.add(quad);

  const prevTarget = renderer.getRenderTarget();
  const prevAutoClear = renderer.autoClear;
  renderer.autoClear = true;

  try {
    quad.material = normalMat;
    renderer.setRenderTarget(normalTarget);
    renderer.render(bakeScene, camera);

    quad.material = surfaceMat;
    renderer.setRenderTarget(surfaceTarget);
    renderer.render(bakeScene, camera);
  } finally {
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
    geometry.dispose();
    normalMat.dispose();
    surfaceMat.dispose();
  }

  return {
    normalMap: normalTarget.texture,
    surfaceMap: surfaceTarget.texture,
    dispose: () => {
      normalTarget.dispose();
      surfaceTarget.dispose();
    },
  };
}
