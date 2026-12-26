// The compositions. None of them is a picture of something; each borrows a
// rhythm: land that came apart, columns, a pulse, stripes, nested frames, a flock.
import * as THREE from 'three';
import { box, cyl, faces, group, pick, reseed, rnd, shard, stone, type Ink, type Vec3 } from './brush';

/** Two wash colours, each as [warm, cool]. */
export type Wash = [string, string, string, string];

export interface Composition {
  add: THREE.Object3D[];
  cam: Vec3;
  look: Vec3;
  fov: number;
  /** Heart of the composition [x, y] (0-1 across the canvas) and how far it holds together. */
  reach: Vec3;
  wash: Wash;
  anim?: (time: number) => void;
}

export type SceneName = 'land' | 'columns' | 'pulse' | 'stripes' | 'frames' | 'flock';

/* =============================================================== SHARDS */

export const SHARDS: Record<SceneName, () => Composition> = {
  // Land that has come apart, with four long sails turning through it.
  land() {
    const tones: Ink[] = ['amber', 'red', 'grass', 'sky', 'cream', 'plum', 'brick', 'moss', 'glow'];
    const mass = [
      stone(2.0, 'grass', [0.1, 0.4, 0], [1.35, 0.62, 1.1], 1),
      stone(1.7, 'brick', [-0.5, -1.1, 0.2], [1.1, 0.95, 1], 1),
      stone(1.2, 'amber', [1.9, -0.6, 0.6], [1, 1.2, 0.9]),
      stone(1.05, 'plum', [-2.2, 0.1, 0.4], [1, 1.35, 0.9]),
      stone(0.95, 'sky', [1.2, 1.55, 0.3], [1.1, 1, 1]),
      stone(0.8, 'glow', [-0.9, 1.6, 0.7]),
      stone(0.7, 'red', [0.6, -2.4, 0.5], [0.8, 1.6, 0.8]),
    ];
    const bits = Array.from({ length: 46 }, (_, i) => {
      const angle = i * 2.4;
      const r = 2.5 + Math.sqrt(i) * 0.52;
      const m = shard(0.62 - i * 0.0085, pick(tones), [Math.cos(angle) * r * 1.15, Math.sin(angle) * r * 0.85, (rnd() - 0.5) * 3]);
      return { m, angle, r, off: rnd() * 6 };
    });
    const sail: Vec3[] = [[0.1, 0.5, 0], [0.62, 4.9, 0.25], [-0.12, 4.6, 0], [0.1, 0.5, 0], [-0.12, 4.6, 0], [-0.2, 0.7, -0.1]];
    const sails = group(
      [0, 1, 2, 3].map((i) => group([faces(sail, i % 2 ? 'white' : 'cream', 0.12)], [0, 0, 0], [0, 0, i * 1.5708])),
      [0.7, 0.9, 1.7],
      [0.25, -0.35, 0],
    );
    const all = group([...mass, ...bits.map((b) => b.m), sails]);
    const homes = mass.map((m) => ({ z: m.position.z, turn: m.rotation.y }));
    return {
      add: [all], cam: [0, 1.4, 15], look: [0, 0, 0], fov: 38, reach: [0.52, 0.5, 0.5],
      wash: ['#e08a45', '#4a97cc', '#b8436a', '#5f63c0'],
      anim(t) {
        sails.rotation.z = t * 0.16;
        all.rotation.y = Math.sin(t * 0.12) * 0.28;
        mass.forEach((m, i) => {
          m.rotation.y = homes[i].turn + Math.sin(t * 0.3 + i) * 0.05;
          m.position.z = homes[i].z + Math.sin(t * 0.5 + i * 2) * 0.04;
        });
        for (const { m, angle, r, off } of bits) {
          const a = angle + t * 0.02;
          m.position.x = Math.cos(a) * r * 1.15;
          m.position.y = Math.sin(a) * r * 0.85 + Math.sin(t * 0.5 + off) * 0.12;
          m.rotation.z = off + t * 0.08;
        }
      },
    };
  },

  // A field of six-sided columns, breathing. Half skyline, half racking.
  columns() {
    const tones: Ink[] = ['tan', 'plum', 'sky', 'brick', 'cream', 'amber', 'tan', 'steel'];
    const cols: { m: THREE.Mesh; h: number; off: number }[] = [];
    for (let i = -5; i <= 5; i++) {
      for (let j = -5; j <= 5; j++) {
        const x = i * 1.08 + (j % 2) * 0.54;
        const z = j * 0.94;
        const d = Math.hypot(x, z);
        if (d > 5.1 || rnd() < d * 0.07) continue;
        const h = 0.6 + Math.max(0, 1 - d / 5) * 5 * (0.45 + rnd() * 0.75);
        const m = cyl(0.6, 0.6, 1, 6, pick(tones), [x, h / 2 - 2, z], [0, rnd() * 0.2, 0], 0.07);
        m.scale.y = h;
        cols.push({ m, h, off: rnd() * 6 });
      }
    }
    return {
      add: [group(cols.map((c) => c.m), [0, 0, 0], [0, 0.3, 0.1])],
      cam: [6.5, 8.5, 12], look: [0, -0.4, 0], fov: 38, reach: [0.5, 0.52, 0.46],
      wash: ['#c9604a', '#4682c4', '#d9a04f', '#46a3b0'],
      anim(t) {
        for (const { m, h, off } of cols) {
          m.scale.y = h * (1 + Math.sin(t * 0.45 + off) * 0.1);
          m.position.y = m.scale.y / 2 - 2;
        }
      },
    };
  },

  // Ribbons that jump like a heartbeat, with beads running along them.
  pulse() {
    const bump = (x: number, at: number, size: number, tight: number) => size * Math.exp(-((x - at) ** 2) * tight);
    const beat = (x: number) => bump(x, 0.2, 2.9, 5) - bump(x, 0.95, 1.9, 6) - bump(x, -0.7, 0.7, 5) + bump(x, 2.6, 0.7, 1.4) + bump(x, -2.6, 0.45, 1.6);
    type Strand = { ink: Ink; dy: number; z: number; amp: number };
    const strands: Strand[] = [
      { ink: 'red', dy: 0, z: 0, amp: 1 },
      { ink: 'cream', dy: 0.55, z: -1.6, amp: 0.8 },
      { ink: 'sky', dy: -0.65, z: 1.5, amp: 0.75 },
      { ink: 'plum', dy: 1.1, z: -3.1, amp: 0.55 },
    ];
    const height = (s: Strand, x: number) => beat(x - s.z * 0.35) * s.amp + s.dy + Math.sin(x * 0.6 + s.z) * 0.35;
    const band = (s: Strand) => {
      const corners: Vec3[] = [];
      const step = 0.42;
      const w = (x: number) => 0.55 + 0.28 * Math.sin(x * 1.7 + s.z);
      for (let x = -7; x < 7; x += step) {
        const n = x + step;
        const a: Vec3 = [x, height(s, x), s.z - w(x)];
        const b: Vec3 = [n, height(s, n), s.z - w(n)];
        const c: Vec3 = [x, height(s, x) - 0.3, s.z + w(x)];
        const d: Vec3 = [n, height(s, n) - 0.3, s.z + w(n)];
        corners.push(a, c, b, b, c, d);
      }
      return faces(corners, s.ink, 0.1);
    };
    const beads = strands.flatMap((s) =>
      [0, 1, 2].map((i) => ({ s, m: stone(0.3 + rnd() * 0.16, pick<Ink>(['glow', 'red', 'white', 'sky']), [0, 0, 0]), at: i / 3 + rnd() * 0.2 })),
    );
    const all = group([...strands.map(band), ...beads.map((b) => b.m)], [0, 0, 0], [0.25, -0.35, 0.06]);
    return {
      add: [all], cam: [0, 4.2, 14], look: [0, 0.3, 0], fov: 40, reach: [0.5, 0.52, 0.5],
      wash: ['#b8303f', '#3f74c4', '#d98a55', '#4fa9b8'],
      anim(t) {
        all.rotation.y = -0.35 + Math.sin(t * 0.15) * 0.12;
        for (const { s, m, at } of beads) {
          const x = (((t * 0.035 + at) % 1) - 0.5) * 13;
          m.position.set(x, height(s, x) + 0.35, s.z);
          m.rotation.y = t * 0.3 + at * 9;
        }
      },
    };
  },

  // Awning stripes let loose: folded fans whose blades never close.
  stripes() {
    const fan = (r: number, n: number, a: Ink, b: Ink, turn: number) => {
      const wedge = (i: number) => {
        const t0 = (i / n) * turn;
        const t1 = ((i + 1) / n) * turn;
        const at = (t: number, k: number, y: number): Vec3 => [Math.cos(t) * r * k, y + Math.sin(t * 3) * 0.12 * r, Math.sin(t) * r * k];
        const up = (i % 2 ? 0.1 : -0.02) * r;
        const [o0, o1] = [at(t0, 0.12, 0.42 * r), at(t1, 0.12, 0.42 * r)];
        const [m0, m1] = [at(t0, 0.62, 0.3 * r + up), at(t1, 0.62, 0.3 * r + up)];
        const [e0, e1] = [at(t0, 1, -0.14 * r), at(t1, 1, -0.14 * r)];
        return faces([o0, m0, o1, o1, m0, m1, m0, e0, m1, m1, e0, e1], i % 2 ? a : b, 0.05 * r);
      };
      return Array.from({ length: n }, (_, i) => {
        const m = wedge(i);
        const t = ((i + 0.5) / n) * turn;
        const d = (0.25 + rnd() * 1.15) * r * 0.42;
        const home: Vec3 = [Math.cos(t) * d, (rnd() - 0.5) * r * 0.7, Math.sin(t) * d];
        m.rotation.set((rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.7);
        return { m, home };
      }).filter(() => rnd() > 0.12);
    };
    const fans = [
      { blades: fan(3.1, 13, 'white', 'red', 5.4), p: [-0.9, 0.2, 0] as Vec3, r: [0.95, 0, 0.5] as Vec3 },
      { blades: fan(1.9, 9, 'cream', 'amber', 4.2), p: [2.9, -1.8, 1.2] as Vec3, r: [1.1, 0.4, -0.5] as Vec3 },
      { blades: fan(1.4, 8, 'white', 'plum', 4.0), p: [-3.4, 2.6, -0.6] as Vec3, r: [0.9, 0, 0.9] as Vec3 },
    ];
    const dots = Array.from({ length: 18 }, (_, i) =>
      stone(0.14 + rnd() * 0.3, pick<Ink>(['bun', 'lettuce', 'red', 'glow']), [Math.cos(i * 2.4) * (3 + rnd() * 2.6), Math.sin(i * 2.4) * (2.2 + rnd() * 1.8), rnd() * 2 - 1]),
    );
    return {
      add: [...fans.map((f) => group(f.blades.map((b) => b.m), f.p, f.r)), ...dots],
      cam: [0, 2.6, 14], look: [0, 0, 0], fov: 42, reach: [0.5, 0.5, 0.5],
      wash: ['#e39a3f', '#4a8fd0', '#c4473a', '#58b0a8'],
      anim(t) {
        fans.forEach((f, i) =>
          f.blades.forEach(({ m, home }, j) => {
            const k = 1 + Math.sin(t * 0.35 + j * 0.9 + i) * 0.16;
            m.position.set(home[0] * k, home[1] * k, home[2] * k);
          }),
        );
        dots.forEach((d, i) => { d.position.z = Math.sin(t * 0.4 + i) * 0.8; });
      },
    };
  },

  // Frames inside frames, twisting towards something lit; scraps slip out.
  frames() {
    const tones: Ink[] = ['steel', 'wood', 'plum', 'sky', 'trunk', 'steel', 'amber', 'pine'];
    const rings = tones.map((ink, i) => {
      const [w, h, t] = [5.4 - i * 0.58, 4.1 - i * 0.44, 0.34 - i * 0.02];
      return group(
        [
          box(w, t, 0.4, ink, [0, h / 2, 0], undefined, 0.12),
          box(w, t, 0.4, ink, [0, -h / 2, 0], undefined, 0.12),
          box(t, h, 0.4, ink, [-w / 2, 0, 0], undefined, 0.12),
          box(t, h, 0.4, ink, [w / 2, 0, 0], undefined, 0.12),
        ],
        [i * 0.12, -i * 0.07, 1.8 - i * 0.95],
        [0, 0, i * 0.13],
      );
    });
    const core = stone(0.85, 'glow', [0.9, -0.5, -4.2], [1, 1, 1], 1);
    const fold: Vec3[] = [[0, 0, 0.9], [-0.7, 0.16, -0.6], [0, -0.22, -0.5], [0, 0, 0.9], [0, -0.22, -0.5], [0.7, 0.16, -0.6]];
    const scraps = Array.from({ length: 13 }, (_, i) => {
      const m = faces(fold, i % 3 ? 'white' : 'red', 0.05);
      m.scale.setScalar(0.55 + rnd() * 0.5);
      return { m, at: i / 13 };
    });
    return {
      add: [group([...rings, core]), ...scraps.map((s) => s.m)],
      cam: [-3.4, 2.2, 13], look: [0.1, 0, -0.6], fov: 38, reach: [0.5, 0.5, 0.47],
      wash: ['#4f9a78', '#3a86c4', '#d98f3a', '#7a68c4'],
      anim(t) {
        rings.forEach((r, i) => { r.rotation.z = i * 0.13 + Math.sin(t * 0.22 - i * 0.35) * 0.16; });
        core.rotation.y = t * 0.2;
        for (const { m, at } of scraps) {
          const k = (at + t * 0.018) % 1;
          const a = at * 40;
          m.position.set(0.9 + Math.cos(a) * k * 5.6 + k * 1.5, -0.4 + Math.sin(a) * k * 3.2 + k * 1.6, -3.6 + k * 8);
          m.rotation.set(-0.4 + Math.sin(t * 0.5 + a) * 0.3, a, Math.sin(t * 0.6 + a) * 0.5);
        }
      },
    };
  },

  // Folded scraps taking off in a curve, small and far to large and close.
  flock() {
    const fold: Vec3[] = [[0, 1.05, 0], [-0.95, -0.55, 0.25], [-0.06, -0.35, -0.3], [0, 1.05, 0], [-0.06, -0.35, -0.3], [0.95, -0.55, 0.25]];
    const birds = Array.from({ length: 30 }, () => faces(fold, pick<Ink>(['white', 'red', 'cream', 'amber', 'sky', 'plum', 'red']), 0.16));
    return {
      add: birds, cam: [0, 0.5, 15], look: [0, 0, 0], fov: 40, reach: [0.55, 0.5, 0.52],
      wash: ['#cf5a3c', '#4384d6', '#e0a34f', '#62b4d0'],
      anim(t) {
        birds.forEach((m, i) => {
          const k = (i / 30 + t * 0.007) % 1;
          const a = 4.5 - k * 5.4;
          const r = 0.7 + k * 5.0 + Math.sin(i * 7.3) * 0.9;
          m.position.set(Math.cos(a) * r * 1.15 + 0.5, Math.sin(a) * r * 0.8 + Math.sin(t * 0.7 + i) * 0.14, -2 + k * 4.5);
          m.scale.setScalar(0.4 + k * 1.35);
          m.rotation.set(Math.sin(t * 0.9 + i * 2) * 0.6, Math.sin(i * 3.1) * 0.7, a - 0.6 + Math.sin(i * 5.7) * 0.6);
        });
      },
    };
  },
};

/* ================================================================== INK */

// A crumpled sheet of facets that only shows through where the ink is deep.
const veil = (inks: Ink[], wash: Wash) => (): Composition => {
  const [n, m] = [8, 7];
  const grid: Vec3[] = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) grid.push([(i / n - 0.5) * 17 + (rnd() - 0.5) * 1.5, (j / m - 0.5) * 14 + (rnd() - 0.5) * 1.4, (rnd() - 0.5) * 3.2]);
  const corners: Vec3[] = [];
  for (let j = 0; j < m; j++) {
    for (let i = 0; i < n; i++) {
      const at = j * (n + 1) + i;
      const [a, b, c, d] = [grid[at], grid[at + 1], grid[at + n + 1], grid[at + n + 2]];
      corners.push(...(rnd() > 0.5 ? [a, b, d, a, d, c] : [a, b, c, b, d, c]));
    }
  }
  const sheet = group([faces(corners, () => pick(inks), 0)]);
  return {
    add: [sheet], cam: [0, 0, 14], look: [0, 0, 0], fov: 44, reach: [0.5, 0.5, 0.56], wash,
    anim(t) {
      sheet.rotation.z = Math.sin(t * 0.05) * 0.12;
      sheet.position.x = Math.sin(t * 0.07) * 0.5;
    },
  };
};

export const INK: Record<SceneName, () => Composition> = {
  land: veil(['amber', 'red', 'plum', 'brick', 'amber', 'sky'], ['#e8733c', '#3f86d0', '#a83a7a', '#6257c4']),
  columns: veil(['sky', 'pine', 'cream', 'leaf', 'sky'], ['#2f9a94', '#2f7fb8', '#d9a24a', '#54b8c4']),
  pulse: veil(['red', 'deep', 'plum', 'brick', 'cream'], ['#c8293c', '#3566c8', '#7a3a8c', '#3fa4c0']),
  stripes: veil(['amber', 'glow', 'red', 'bun', 'cream'], ['#f0a02e', '#4a9ad8', '#d2432e', '#6a62cc']),
  frames: veil(['pine', 'leaf', 'steel', 'glow', 'pine'], ['#2f8f5e', '#2f8f9a', '#5a4fa8', '#4a78d0']),
  flock: veil(['plum', 'red', 'amber', 'sky', 'cream'], ['#b83a6a', '#3a78d8', '#f08a3a', '#58bcd4']),
};

/* =============================================================== RIBBON */

/** World units per 100 css px of page: the ribbon is laid out in page space. */
export const UNIT = 100;

export interface Ribbon {
  objects: THREE.Object3D[];
  anim(time: number): void;
}

/**
 * One folded strip, plus three thin threads winding around it.
 * `line(y)` gives the x (in px) it passes through at page height y.
 */
export function ribbon(line: (y: number) => number, height: number, wide: number): Ribbon {
  reseed(404);
  const stops: [x: number, y: number, slope: number][] = [];
  for (let y = -260; y < height + 260; ) {
    const x = line(y);
    const slope = (line(y + 4) - x) / 4;
    stops.push([x, y, slope]);
    y += (0.62 * UNIT) / Math.sqrt(1 + slope * slope);
  }
  // pigment drifts through this list from the top of the page to the bottom
  const hues: Ink[] = ['amber', 'red', 'cream', 'plum', 'sky', 'cream', 'red', 'deep', 'plum', 'amber', 'glow', 'cream', 'leaf', 'pine', 'sky', 'plum', 'red', 'amber'];
  const hue = (i: number) => hues[Math.min(hues.length - 1, Math.max(0, Math.floor((i / stops.length) * hues.length + (rnd() - 0.5) * 2.6)))];

  const n = stops.length - 1;
  const strips = ([[1, 0, 0, 0.3], [0.2, 1.05, 0, 0.62], [0.13, 1.35, 2.4, 0.8], [0.09, 0.8, 4.4, 1.05]] as const).map(([w, orbit, phase, turn]) => {
    const wob = stops.map(() => [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]);
    const segment = Array.from({ length: n }, (_, i) => hue(i));
    const m = faces(Array.from({ length: n * 12 }, (): Vec3 => [0, 0, 0]), (f) => (rnd() > 0.82 ? hue(Math.floor(f / 4)) : segment[Math.floor(f / 4)]), 0);
    m.frustumCulled = false;
    const pos = m.geometry.attributes.position as THREE.BufferAttribute;
    const po = m.geometry.attributes.po as THREE.BufferAttribute;
    let first = true;
    const bend = (t: number) => {
      const edges = stops.map(([x, y, slope], i): [Vec3, Vec3, Vec3] => {
        const len = Math.hypot(1, slope);
        const [nx, ny] = [1 / len, slope / len];
        const a = i * turn + Math.sin(i * 0.23 + phase) * 1.1 + t * 0.09 + phase;
        const o = i * 0.36 + phase + t * 0.07;
        const cx = x / UNIT + nx * Math.cos(o) * orbit * wide;
        const cy = -y / UNIT + ny * Math.cos(o) * orbit * wide;
        const cz = Math.sin(o) * orbit * 1.3;
        const [j, k, l, h] = wob[i];
        const hw = wide * w * (0.86 + 0.34 * Math.sin(i * 0.31 + phase) + j * 0.5);
        const c = Math.cos(a) * 0.82 + 0.3;
        const z = Math.sin(a) * 0.95;
        const fold = 0.34 * w * wide * (i % 2 ? 1 : -1);
        return [
          [cx - nx * hw * c, cy - ny * hw * c + k * 0.3 * w, cz - hw * z],
          [cx + l * 0.2 * w, cy + h * 0.2 * w, cz + fold],
          [cx + nx * hw * c, cy + ny * hw * c + l * 0.3 * w, cz + hw * z],
        ];
      });
      let q = 0;
      for (let i = 0; i < n; i++) {
        const [a, b, c] = edges[i];
        const [d, e, g] = edges[i + 1];
        for (const v of [a, d, b, b, d, e, b, e, c, c, e, g]) pos.setXYZ(q++, v[0], v[1], v[2]);
      }
      pos.needsUpdate = true;
      if (first) {
        first = false;
        (po.array as Float32Array).set(pos.array as Float32Array);
        po.needsUpdate = true;
      }
    };
    return { m, bend };
  });
  const flakes = stops
    .filter(() => rnd() > 0.55)
    .map(([x, y]) => ({
      m: shard(0.1 + rnd() * rnd() * 0.42, pick<Ink>(['amber', 'red', 'cream', 'sky', 'plum', 'glow']), [x / UNIT + (rnd() - 0.5) * 5 * wide, -y / UNIT + (rnd() - 0.5) * 1.4, rnd() * 2 - 1]),
      off: rnd() * 6,
    }));

  let last = -1;
  return {
    objects: [...strips.map((s) => s.m), ...flakes.map((f) => f.m)],
    anim(t) {
      if (t === last) return;
      last = t;
      strips.forEach((s) => s.bend(t));
      for (const { m, off } of flakes) m.rotation.z = off + Math.sin(t * 0.3 + off) * 0.5;
    },
  };
}

/* ================================================================ STONE */

export interface Rock extends Composition {
  all: THREE.Group;
  /** `open` 0-1 pulls the chunks apart; `turn` rotates the whole thing. */
  pose(time: number, open: number, turn: number): void;
}

/** Big chunks around a lit core. */
export function rock(): Rock {
  reseed(88);
  const p = new THREE.IcosahedronGeometry(3.5, 1).attributes.position as THREE.BufferAttribute;
  const seen = new Map<string, THREE.Vector3>();
  const corners: THREE.Vector3[] = [];
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    const id = v.toArray().map((c) => c.toFixed(2)).join();
    let moved = seen.get(id);
    if (!moved) {
      moved = v.clone().multiplyScalar(0.8 + rnd() * 0.42).add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.6));
      seen.set(id, moved);
    }
    corners.push(moved);
  }
  // neighbours share a colour family, so the rock turns slowly from warm to cool
  const tones: Ink[] = ['cream', 'glow', 'amber', 'bun', 'brick', 'red', 'deep', 'plum', 'steel', 'sky', 'sky'];
  const tone = (c: THREE.Vector3) => tones[Math.max(0, Math.min(10, Math.round(5 - c.y * 1.15 + c.x * 0.75 + (rnd() - 0.5) * 2.4)))];

  const chunks: { m: THREE.Mesh; home: THREE.Vector3; tip: THREE.Vector3; pull: number }[] = [];
  for (let i = 0; i < corners.length; i += 3) {
    const tri = [corners[i], corners[i + 1], corners[i + 2]];
    const c = new THREE.Vector3().add(tri[0]).add(tri[1]).add(tri[2]).divideScalar(3);
    const dig = 0.62 + rnd() * 0.16;
    const outer = tri.map((v) => v.clone().sub(c).multiplyScalar(0.97).toArray() as Vec3);
    const inner = tri.map((v) => v.clone().multiplyScalar(dig).sub(c).toArray() as Vec3);
    const sides = [0, 1, 2].flatMap((a): Vec3[] => {
      const b = (a + 1) % 3;
      return [outer[a], inner[a], outer[b], outer[b], inner[a], inner[b]];
    });
    const m = faces([outer[0], outer[1], outer[2], inner[0], inner[2], inner[1], ...sides], tone(c), 0.05);
    chunks.push({ m, home: c, tip: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5), pull: 0.5 + rnd() * 1.1 });
  }
  const core = stone(1.7, 'glow', [0, 0, 0], [1, 1, 1], 1);
  const dust = Array.from({ length: 40 }, () => ({
    m: shard(0.08 + rnd() * 0.26, pick(tones), [0, 0, 0]),
    dir: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(4 + rnd() * 4.5),
  }));
  const all = group([...chunks.map((c) => c.m), core, ...dust.map((d) => d.m)]);
  return {
    add: [all], all, cam: [0, 0.8, 16], look: [0, 0, 0], fov: 40, reach: [0.5, 0.5, 0.78],
    wash: ['#d9643c', '#3f7fd0', '#8f3f86', '#48b0c0'],
    pose(t, open, turn) {
      all.rotation.set(0.25 + Math.sin(t * 0.07) * 0.12, turn + t * 0.035, turn * 0.22);
      for (const { m, home, tip, pull } of chunks) {
        m.position.copy(home).multiplyScalar(1 + open * pull * 0.95);
        m.rotation.set(tip.x * open * 2.6, tip.y * open * 2.6 + Math.sin(t * 0.2 + pull * 9) * 0.05, tip.z * open * 2.6);
      }
      dust.forEach(({ m, dir }, i) => m.position.copy(dir).multiplyScalar(0.45 + open * 0.75 + Math.sin(t * 0.2 + i) * 0.03));
      core.rotation.y = t * 0.1;
    },
  };
}

