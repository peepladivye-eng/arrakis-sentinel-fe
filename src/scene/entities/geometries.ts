import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  OctahedronGeometry,
  Shape,
  SphereGeometry,
} from 'three';
import type { EntityGeometryKind, TrustRingShape } from '../../config/entities.config';

function mergeGeometries(parts: BufferGeometry[]): BufferGeometry {
  let totalVertices = 0;
  const nonIndexedParts = parts.map((part) => {
    const g = part.index ? part.toNonIndexed() : part;
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    const pos = g.getAttribute('position');
    totalVertices += pos.count;
    return g;
  });

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);

  let offset = 0;
  for (const part of nonIndexedParts) {
    const pos = part.getAttribute('position');
    const norm = part.getAttribute('normal');
    for (let i = 0; i < pos.count; i += 1) {
      const dst = (offset + i) * 3;
      positions[dst] = pos.getX(i);
      positions[dst + 1] = pos.getY(i);
      positions[dst + 2] = pos.getZ(i);
      if (norm) {
        normals[dst] = norm.getX(i);
        normals[dst + 1] = norm.getY(i);
        normals[dst + 2] = norm.getZ(i);
      }
    }
    offset += pos.count;
    part.dispose();
  }

  for (const part of parts) {
    part.dispose();
  }

  const merged = new BufferGeometry();
  merged.setAttribute('position', new BufferAttribute(positions, 3));
  merged.setAttribute('normal', new BufferAttribute(normals, 3));
  merged.computeBoundingSphere();
  return merged;
}

function buildCrawlerGeometry(): BufferGeometry {
  const hull = new BoxGeometry(0.95, 0.36, 1.35);
  hull.translate(0, 0.28, 0);

  const cab = new BoxGeometry(0.62, 0.28, 0.56);
  cab.translate(0, 0.58, -0.18);

  const leftTrack = new BoxGeometry(0.22, 0.22, 1.48);
  leftTrack.translate(-0.52, 0.14, 0);

  const rightTrack = new BoxGeometry(0.22, 0.22, 1.48);
  rightTrack.translate(0.52, 0.14, 0);

  const drum = new CylinderGeometry(0.18, 0.18, 0.88, 8);
  drum.rotateZ(Math.PI / 2);
  drum.translate(0, 0.22, 0.72);

  return mergeGeometries([hull, cab, leftTrack, rightTrack, drum]);
}

function buildDotGeometry(): BufferGeometry {
  const body = new OctahedronGeometry(0.46, 0);
  body.scale(1.0, 0.72, 1.35);
  body.translate(0, 0.36, 0);

  const pod = new CylinderGeometry(0.22, 0.28, 0.35, 6);
  pod.translate(0, 0.58, -0.05);

  return mergeGeometries([body, pod]);
}

function buildDomeGeometry(): BufferGeometry {
  const base = new CylinderGeometry(0.82, 0.92, 0.24, 12);
  base.translate(0, 0.12, 0);

  const mainDome = new SphereGeometry(0.68, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  mainDome.translate(0, 0.24, 0);

  const annex = new SphereGeometry(0.32, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  annex.translate(0.56, 0.22, 0.28);

  return mergeGeometries([base, mainDome, annex]);
}

function buildTowerGeometry(): BufferGeometry {
  const plinth = new CylinderGeometry(0.82, 0.96, 0.28, 8);
  plinth.translate(0, 0.14, 0);

  const stackA = new CylinderGeometry(0.44, 0.58, 1.15, 8);
  stackA.translate(-0.14, 0.84, 0);

  const stackB = new CylinderGeometry(0.24, 0.3, 1.55, 8);
  stackB.translate(0.32, 1.02, -0.18);

  const cap = new ConeGeometry(0.28, 0.36, 8);
  cap.translate(-0.14, 1.6, 0);

  return mergeGeometries([plinth, stackA, stackB, cap]);
}

function buildTankGeometry(): BufferGeometry {
  const base = new BoxGeometry(1.18, 0.16, 1.18);
  base.translate(0, 0.08, 0);

  const tankA = new CylinderGeometry(0.36, 0.36, 0.92, 12);
  tankA.translate(-0.24, 0.62, 0);

  const tankB = new CylinderGeometry(0.28, 0.28, 0.72, 12);
  tankB.translate(0.3, 0.52, 0.12);

  return mergeGeometries([base, tankA, tankB]);
}

function buildPylonGeometry(): BufferGeometry {
  const foot = new CylinderGeometry(0.32, 0.46, 0.22, 6);
  foot.translate(0, 0.11, 0);

  const mast = new CylinderGeometry(0.1, 0.2, 1.35, 6);
  mast.translate(0, 0.86, 0);

  const beacon = new OctahedronGeometry(0.26, 0);
  beacon.translate(0, 1.68, 0);

  return mergeGeometries([foot, mast, beacon]);
}

function buildWingGeometry(): BufferGeometry {
  const fuselage = new ConeGeometry(0.24, 1.25, 6);
  fuselage.rotateX(Math.PI / 2);
  fuselage.translate(0, 0.12, 0.12);

  const wingShape = new Shape();
  wingShape.moveTo(0, 0.36);
  wingShape.lineTo(0.95, -0.35);
  wingShape.lineTo(0.75, -0.52);
  wingShape.lineTo(0, -0.14);
  wingShape.lineTo(-0.75, -0.52);
  wingShape.lineTo(-0.95, -0.35);
  wingShape.closePath();

  const wings = new ExtrudeGeometry(wingShape, { depth: 0.08, bevelEnabled: false });
  wings.rotateX(-Math.PI / 2);
  wings.translate(0, 0.08, -0.05);

  return mergeGeometries([fuselage, wings]);
}

function buildGenericGeometry(): BufferGeometry {
  const marker = new OctahedronGeometry(0.55, 0);
  marker.translate(0, 0.58, 0);

  const base = new CylinderGeometry(0.42, 0.5, 0.16, 6);
  base.translate(0, 0.08, 0);

  return mergeGeometries([base, marker]);
}

export function createEntityGeometry(kind: EntityGeometryKind): BufferGeometry {
  switch (kind) {
    case 'crawler':
      return buildCrawlerGeometry();
    case 'dot':
      return buildDotGeometry();
    case 'dome':
      return buildDomeGeometry();
    case 'tower':
      return buildTowerGeometry();
    case 'tank':
      return buildTankGeometry();
    case 'pylon':
      return buildPylonGeometry();
    case 'wing':
      return buildWingGeometry();
    case 'generic':
      return buildGenericGeometry();
  }
}

function createShieldShape(scale: number): Shape {
  const s = new Shape();
  s.moveTo(0, 0.5 * scale);
  s.lineTo(0.42 * scale, 0.32 * scale);
  s.lineTo(0.36 * scale, -0.14 * scale);
  s.lineTo(0, -0.5 * scale);
  s.lineTo(-0.36 * scale, -0.14 * scale);
  s.lineTo(-0.42 * scale, 0.32 * scale);
  s.closePath();
  return s;
}

export function createTrustGlyphGeometry(shape: TrustRingShape): BufferGeometry {
  if (shape === 'triangle') {
    const tri = new Shape();
    tri.moveTo(0, 0.48);
    tri.lineTo(0.48, -0.38);
    tri.lineTo(-0.48, -0.38);
    tri.closePath();
    const plate = new ExtrudeGeometry(tri, { depth: 0.08, bevelEnabled: false });
    plate.rotateX(-Math.PI / 2);

    const bar = new BoxGeometry(0.09, 0.06, 0.28);
    bar.translate(0, 0.11, -0.02);
    const dot = new BoxGeometry(0.1, 0.06, 0.1);
    dot.translate(0, 0.11, 0.2);
    return mergeGeometries([plate, bar, dot]);
  }

  const shield = new ExtrudeGeometry(createShieldShape(1.0), { depth: 0.08, bevelEnabled: false });
  shield.rotateX(-Math.PI / 2);

  if (shape === 'check-shield') {
    const shortLeg = new BoxGeometry(0.24, 0.07, 0.09);
    shortLeg.rotateY(Math.PI / 4);
    shortLeg.translate(-0.1, 0.12, 0.05);

    const longLeg = new BoxGeometry(0.42, 0.07, 0.09);
    longLeg.rotateY(-Math.PI / 4);
    longLeg.translate(0.08, 0.12, -0.03);
    return mergeGeometries([shield, shortLeg, longLeg]);
  }

  const crossA = new BoxGeometry(0.5, 0.07, 0.09);
  crossA.rotateY(Math.PI / 4);
  crossA.translate(0, 0.12, 0);

  const crossB = new BoxGeometry(0.5, 0.07, 0.09);
  crossB.rotateY(-Math.PI / 4);
  crossB.translate(0, 0.12, 0);
  return mergeGeometries([shield, crossA, crossB]);
}
