// Materials and the small vocabulary the scenes are written in.
import * as THREE from 'three';
import { FORM_FRAGMENT, FORM_VERTEX, WALL_FRAGMENT, WALL_VERTEX } from './shaders';

export type Vec3 = [number, number, number];

/** Direction the light comes from, shared by the shading and the shadow camera. */
export const LIGHT = new THREE.Vector3(-0.35, 1, 0.75).normalize();

/** Longest list of text boxes the wall shader accepts per canvas. */
export const MAX_WORDS = 14;

const color = (hex: string) => ({ value: new THREE.Color(hex) });

/** Uniforms used by both programs. `uCool` eases between the two palettes. */
export const shared = {
  uCool: { value: 0 },
  uLight: { value: LIGHT },
  uFreq: { value: 1 },
  uTintW: color('#e0b5b3'),
  uTintC: color('#a8c7d9'),
  uPaperW: color('#f6f0e4'),
  uPaperC: color('#e8eef2'),
  uShadowMap: { value: null as THREE.Texture | null },
  uShadowMatrix: { value: new THREE.Matrix4() },
};

export const formMaterial = new THREE.ShaderMaterial({
  uniforms: shared,
  side: THREE.DoubleSide,
  extensions: { derivatives: true },
  vertexShader: FORM_VERTEX,
  fragmentShader: FORM_FRAGMENT,
});

export const wall = {
  tColor: { value: null as THREE.Texture | null },
  tNormal: { value: null as THREE.Texture | null },
  tDepth: { value: null as THREE.Texture | null },
  uRes: { value: new THREE.Vector2() },
  uUse: { value: new THREE.Vector2(1, 1) },
  uK: { value: 1 },
  uNear: { value: 1 },
  uFar: { value: 80 },
  uSeed: { value: 0 },
  uBoil: { value: 0 },
  uMode: { value: 0 },
  uTime: { value: 0 },
  uAt: { value: new THREE.Vector2() },
  uPath: { value: new Array<number>(17).fill(0) },
  uHalf: { value: 160 },
  uAlong: { value: 0 },
  uInk: { value: 0 },
  uWet: { value: 0 },
  uReach: { value: new THREE.Vector3(0.5, 0.5, 0.4) },
  uWords: { value: Array.from({ length: MAX_WORDS }, () => new THREE.Vector4()) },
  uFloor: { value: new Array<number>(MAX_WORDS).fill(1) },
  uCount: { value: 0 },
  uCool: shared.uCool,
  uPaperW: shared.uPaperW,
  uPaperC: shared.uPaperC,
  uInkW: color('#4a2f21'),
  uInkC: color('#3b2f36'),
  uWashW: color('#fff'),
  uWashC: color('#fff'),
  uWash2W: color('#fff'),
  uWash2C: color('#fff'),
};

export const wallMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthTest: false,
  depthWrite: false,
  uniforms: wall,
  vertexShader: WALL_VERTEX,
  fragmentShader: WALL_FRAGMENT,
});

/* ------------------------------------------------------------- pigments */

/** [warm, cool] for every pigment. */
const INKS = {
  grass: ['#a9b860', '#6e9e9b'], moss: ['#c4b45c', '#83b2aa'], soil: ['#b07a52', '#5d6e8c'], rock: ['#c7a68c', '#8e9fb2'],
  trunk: ['#a1613c', '#5b6aa0'], leaf: ['#86a84c', '#5c8fa3'], amber: ['#d08e3c', '#7ea7c4'], pine: ['#5e8a4e', '#4e7891'],
  cream: ['#edc79a', '#bcd6ea'], brick: ['#b5523a', '#4f6fa0'], white: ['#f4dfc4', '#d9e9f3'], wood: ['#c38a57', '#7f8eaa'],
  steel: ['#7a6f9a', '#5670a8'], glow: ['#f3c76e', '#a3dceb'], red: ['#d1452f', '#4a78bd'], deep: ['#9f2f2a', '#3b5590'],
  sky: ['#6fb3b8', '#6fbde0'], plum: ['#a2577e', '#7d74c0'], tan: ['#e0a878', '#9fb9dc'], bun: ['#d99a4e', '#8aa2cf'],
  meat: ['#7d4630', '#4a4f73'], lettuce: ['#93b24a', '#5fa6a0'], cheese: ['#f0b83f', '#a9d6e6'], road: ['#b9a99a', '#8794a8'],
} as const;

export type Ink = keyof typeof INKS;

/* ---------------------------------------------------- repeatable random */

let state = 7;
export const reseed = (n: number) => {
  state = n;
};
export const rnd = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const pick = <T,>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)];

/* --------------------------------------------------------------- shapes */

/**
 * Jitter the corners, flatten the faces and store both palettes on every
 * vertex. `ink` can be a function of the face index. `po` is where the paint
 * noise is sampled, so the texture sticks to the shape when it moves.
 */
export function mesh(geo: THREE.BufferGeometry, ink: Ink | ((face: number) => Ink), jitter = 0.04): THREE.Mesh {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const seen = new Map<string, Vec3>();
  for (let i = 0; i < pos.count; i++) {
    const id = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => v.toFixed(3)).join();
    let o = seen.get(id);
    if (!o) seen.set(id, (o = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]));
    pos.setXYZ(i, pos.getX(i) + o[0] * jitter, pos.getY(i) + o[1] * jitter, pos.getZ(i) + o[2] * jitter);
  }
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const src = g.attributes.position.array as Float32Array;
  const n = g.attributes.position.count;
  const cw = new Float32Array(n * 3);
  const cc = new Float32Array(n * 3);
  const po = new Float32Array(n * 3);
  const warm = new THREE.Color();
  const cool = new THREE.Color();
  const [ox, oy, oz] = [rnd() * 40, rnd() * 40, rnd() * 40];
  for (let f = 0; f < n; f += 3) {
    const v = 1 + (rnd() - 0.5) * 0.15;
    const [w, c] = INKS[typeof ink === 'function' ? ink(f / 3) : ink];
    warm.set(w);
    cool.set(c);
    for (let i = f * 3; i < f * 3 + 9; i += 3) {
      cw.set([warm.r * v, warm.g * v, warm.b * v], i);
      cc.set([cool.r * v, cool.g * v, cool.b * v], i);
      po.set([src[i] + ox, src[i + 1] + oy, src[i + 2] + oz], i);
    }
  }
  g.setAttribute('cw', new THREE.BufferAttribute(cw, 3));
  g.setAttribute('cc', new THREE.BufferAttribute(cc, 3));
  g.setAttribute('po', new THREE.BufferAttribute(po, 3));
  return new THREE.Mesh(g, formMaterial);
}

export const put = <T extends THREE.Object3D>(o: T, [x, y, z]: Vec3 = [0, 0, 0], [rx, ry, rz]: Vec3 = [0, 0, 0]): T => {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  return o;
};

export const box = (w: number, h: number, d: number, ink: Ink, p?: Vec3, r?: Vec3, j = 0.03) =>
  put(mesh(new THREE.BoxGeometry(w, h, d), ink, Math.min(j, Math.min(w, h, d) * 0.4)), p, r);

export const cyl = (top: number, bottom: number, h: number, sides: number, ink: Ink, p?: Vec3, r?: Vec3, j = 0.03) =>
  put(mesh(new THREE.CylinderGeometry(top, bottom, h, sides), ink, Math.min(j, h * 0.4)), p, r);

export const group = (kids: THREE.Object3D[], p?: Vec3, r?: Vec3) => {
  const g = new THREE.Group();
  g.add(...kids);
  return put(g, p, r);
};

/** Loose triangles from a flat list of corners. */
export const faces = (corners: Vec3[], ink: Ink | ((face: number) => Ink), j = 0.02) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(corners.flat()), 3));
  return mesh(g, ink, j);
};

const spin = (): Vec3 => [rnd() * 6, rnd() * 6, rnd() * 6];

/** A boulder: `detail` 0 has 20 faces, 1 has 80. */
export const stone = (r: number, ink: Ink, p: Vec3, scale: Vec3 = [1, 1, 1], detail = 0) => {
  const m = put(mesh(new THREE.IcosahedronGeometry(r, detail), ink, r * (detail ? 0.42 : 0.34)), p, spin());
  m.scale.set(...scale);
  return m;
};

/** A stretched splinter. */
export const shard = (r: number, ink: Ink, p: Vec3) => {
  const m = put(mesh(new THREE.TetrahedronGeometry(r, 0), ink, r * 0.5), p, spin());
  m.scale.set(0.6 + rnd(), 0.5 + rnd() * 1.6, 0.35 + rnd() * 0.5);
  return m;
};
