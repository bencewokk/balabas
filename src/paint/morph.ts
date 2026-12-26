// Morph between any two groups, triangle by triangle. Whichever side has fewer
// triangles lets the extra ones grow out of, or shrink into, their neighbours.
import * as THREE from 'three';
import { formMaterial, reseed, rnd } from './brush';

const SKINS = ['cw', 'cc', 'po'] as const;
type Skin = (typeof SKINS)[number];

const eachMesh = (root: THREE.Object3D, visit: (m: THREE.Mesh, a: Record<string, THREE.BufferAttribute>) => void) => {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) visit(o, o.geometry.attributes as Record<string, THREE.BufferAttribute>);
  });
};

/** Every corner of a group in world space, written into `into`. */
const corners = (root: THREE.Object3D, into: Float32Array) => {
  let w = 0;
  eachMesh(root, (m, a) => {
    const e = m.matrixWorld.elements;
    const s = a.position.array;
    for (let i = 0; i < s.length; i += 3) {
      const [x, y, z] = [s[i], s[i + 1], s[i + 2]];
      into[w++] = e[0] * x + e[4] * y + e[8] * z + e[12];
      into[w++] = e[1] * x + e[5] * y + e[9] * z + e[13];
      into[w++] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
  });
};

interface Side {
  p: Float32Array;
  skin: Record<Skin, Float32Array>;
  /** For each travelling triangle: which one it is on this side, and whether it really exists there. */
  host: [index: number, real: boolean][];
}

const read = (root: THREE.Object3D): Omit<Side, 'host'> & { count: number } => {
  let size = 0;
  eachMesh(root, (_, a) => { size += a.position.array.length; });
  const skin = { cw: new Float32Array(size), cc: new Float32Array(size), po: new Float32Array(size) };
  let at = 0;
  eachMesh(root, (_, a) => {
    for (const k of SKINS) skin[k].set(a[k].array as Float32Array, at);
    at += a.position.array.length;
  });
  const p = new Float32Array(size);
  corners(root, p);
  return { p, skin, count: size / 9 };
};

/** Pair triangles top to bottom, so nothing has to cross the whole screen. */
const order = (p: Float32Array) => {
  const n = p.length / 9;
  const rank = Array.from({ length: n }, (_, i) => p[i * 9 + 1] + p[i * 9 + 4] + p[i * 9 + 7] + (p[i * 9] + p[i * 9 + 3]) * 0.12);
  return rank.map((_, i) => i).sort((a, b) => rank[b] - rank[a]);
};

const smooth = (t: number) => t * t * (3 - 2 * t);

export function createMorph(capacity = 6000) {
  const geo = new THREE.BufferGeometry();
  const attr = (name: string) => {
    const a = new THREE.BufferAttribute(new Float32Array(capacity * 9), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, a);
    return a;
  };
  const position = attr('position');
  attr('normal'); // unused by the flat shading, but three's normal pass expects it
  const skins = { cw: attr('cw'), cc: attr('cc'), po: attr('po') };
  const mesh = new THREE.Mesh(geo, formMaterial);
  mesh.frustumCulled = false;

  type Flight = { wait: number; axis: THREE.Vector3; spin: number; dx: number; dy: number; dz: number };
  let pair: { id: number; a: Side; b: Side; count: number; flights: Flight[] } | null = null;
  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();

  const prepare = (id: number, from: THREE.Object3D, to: THREE.Object3D) => {
    const a = read(from);
    const b = read(to);
    const count = Math.min(capacity, Math.max(a.count, b.count));
    const host = (s: typeof a): Side['host'] => {
      const o = order(s.p);
      return Array.from({ length: count }, (_, j) => {
        const h = Math.floor((j * s.count) / count);
        return [o[h], j === 0 || Math.floor(((j - 1) * s.count) / count) !== h];
      });
    };
    reseed(900 + id);
    pair = {
      id, count,
      a: { ...a, host: host(a) },
      b: { ...b, host: host(b) },
      flights: Array.from({ length: count }, (_, j) => ({
        wait: rnd() * 0.65 + (j / count) * 0.35,
        axis: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(),
        spin: (rnd() - 0.5) * 3,
        dx: (rnd() - 0.5) * 3.4, dy: (rnd() - 0.5) * 2.6, dz: (rnd() - 0.2) * 3,
      })),
    };
    geo.setDrawRange(0, count * 3);
    return pair;
  };

  return {
    mesh,
    reset() { pair = null; },
    /** Pose the mesh `t` (0-1) of the way from one group to the other. */
    run(id: number, from: THREE.Object3D, to: THREE.Object3D, t: number) {
      const { a, b, count, flights } = pair?.id === id ? pair : prepare(id, from, to);
      corners(from, a.p);
      corners(to, b.p);
      const out = position.array as Float32Array;
      const spread = 0.55;
      for (let j = 0; j < count; j++) {
        const [ia, realA] = a.host[j];
        const [ib, realB] = b.host[j];
        const f = flights[j];
        const [A, B, J] = [ia * 9, ib * 9, j * 9];
        const e = smooth(Math.min(1, Math.max(0, t * (1 + spread) - f.wait * spread)));
        const mid = Math.sin(Math.PI * e);
        const ax = (a.p[A] + a.p[A + 3] + a.p[A + 6]) / 3;
        const ay = (a.p[A + 1] + a.p[A + 4] + a.p[A + 7]) / 3;
        const az = (a.p[A + 2] + a.p[A + 5] + a.p[A + 8]) / 3;
        const bx = (b.p[B] + b.p[B + 3] + b.p[B + 6]) / 3;
        const by = (b.p[B + 1] + b.p[B + 4] + b.p[B + 7]) / 3;
        const bz = (b.p[B + 2] + b.p[B + 5] + b.p[B + 8]) / 3;
        const cx = ax + (bx - ax) * e + f.dx * mid;
        const cy = ay + (by - ay) * e + f.dy * mid;
        const cz = az + (bz - az) * e + f.dz * mid;
        q.setFromAxisAngle(f.axis, f.spin * mid);
        const sa = realA ? 1 - e : 0;
        const sb = realB ? e : 0;
        for (let c = 0; c < 9; c += 3) {
          v.set(
            (a.p[A + c] - ax) * sa + (b.p[B + c] - bx) * sb,
            (a.p[A + c + 1] - ay) * sa + (b.p[B + c + 1] - by) * sb,
            (a.p[A + c + 2] - az) * sa + (b.p[B + c + 2] - bz) * sb,
          ).applyQuaternion(q);
          out[J + c] = cx + v.x;
          out[J + c + 1] = cy + v.y;
          out[J + c + 2] = cz + v.z;
        }
        for (const k of SKINS) {
          const [sA, sB, sO] = [a.skin[k], b.skin[k], skins[k].array as Float32Array];
          for (let c = 0; c < 9; c++) sO[J + c] = sA[A + c] + (sB[B + c] - sA[A + c]) * e;
        }
      }
      position.needsUpdate = true;
      for (const k of SKINS) skins[k].needsUpdate = true;
    },
  };
}
