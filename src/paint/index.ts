// The live paint behind the page. One WebGL context paints every canvas in turn
// and copies the result into that canvas, so there can be many without the cost
// of many contexts.
//
// Looks:
//   all     one body of paint that turns from shards to stone to ribbon to ink as you scroll
//   shards  a composition per section        stone   one rock, fixed, that opens on the way down
//   ribbon  a strip down the whole page       ink     a cloud per section
//
// What it needs from the page: #page around everything, [data-scene] on the
// sections, [data-words] around their text, and [data-thin] on anything else
// the paint should thin out behind.
import * as THREE from 'three';
import { LIGHT, MAX_WORDS, reseed, shared, wall, wallMaterial, type Vec3 } from './brush';
import { createMorph } from './morph';
import { INK, SHARDS, UNIT, ribbon, rock, type Composition, type Ribbon, type SceneName, type Wash } from './scenes';

export type Look = 'all' | 'shards' | 'stone' | 'ribbon' | 'ink';

export interface Paint {
  look(next: Look): void;
  cool(on: boolean): void;
  /** For tests: true once everything on screen has been painted. */
  settled(): boolean;
}

/** How the wall shader treats a canvas. Matches uMode in shaders.ts. */
const MODE = { shards: 0, ink: 1, ribbon: 2, fixed: 3 } as const;

type Rect = [left: number, top: number, right: number, bottom: number];

interface Sheet {
  el: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  scene: THREE.Scene;
  cam: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  mode: number;
  reach: Vec3;
  wash: Wash;
  anim?: (time: number) => void;
  /** Called when the page layout changes. */
  layout?: (w: number, h: number) => void;
  seed: number;
  fixed: boolean;
  /** Extra px painted around the canvas and cropped off, so tiles join without a seam. */
  pad: number;
  /** Centre height and half-size of what the light has to cover, in world units. */
  y: number;
  span: number;
  // shader mix, see uAlong / uInk / uWet
  at: [number, number];
  path?: number[];
  half: number;
  along: number;
  ink: number;
  wet: number;
  // bookkeeping
  words: { rect: Rect; floor: number }[];
  k: number;
  w: number; h: number; p: number; W: number; H: number;
  seen: boolean; done: boolean; stale: boolean; dirty: boolean; fadeIn: boolean;
  due: number;
  mood: number;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const $ = (sel: string) => document.querySelector<HTMLElement>(sel);
const $$ = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];

/** The box around the words themselves, not around the column they sit in. */
const inkBox = (el: Element): DOMRect => {
  const r = document.createRange();
  r.selectNodeContents(el);
  return r.getBoundingClientRect();
};

const isNarrow = (w: number) => w < 860;

export function startPaint(start: { look: Look; cool: boolean; onFirstPaint: () => void }): Paint | null {
  const page = $('#page');
  if (!page) return null;
  let gl: THREE.WebGLRenderer;
  try {
    gl = new THREE.WebGLRenderer({ alpha: true, antialias: false });
  } catch {
    return null; // the still image in the hero stays
  }
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let isCool = start.cool;
  shared.uCool.value = isCool ? 1 : 0;

  gl.setPixelRatio(1);
  gl.autoClear = false;

  /* ---------------------------------------------------------- targets */

  const lightCam = new THREE.OrthographicCamera(-7, 7, 7, -7, 1, 60);
  const toUv = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const aimLight = (y: number, span: number) => {
    lightCam.left = lightCam.bottom = -span;
    lightCam.right = lightCam.top = span;
    lightCam.updateProjectionMatrix();
    lightCam.position.copy(LIGHT).multiplyScalar(26);
    lightCam.position.y += y;
    lightCam.lookAt(0, y, 0);
    lightCam.updateMatrixWorld();
    shared.uShadowMatrix.value.copy(toUv).multiply(lightCam.projectionMatrix).multiply(lightCam.matrixWorldInverse);
  };
  const shadowRT = new THREE.WebGLRenderTarget(1024, 1024);
  const colorRT = new THREE.WebGLRenderTarget(4, 4);
  const normalRT = new THREE.WebGLRenderTarget(4, 4);
  colorRT.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  shared.uShadowMap.value = shadowRT.texture;
  wall.tColor.value = colorRT.texture;
  wall.tNormal.value = normalRT.texture;
  wall.tDepth.value = colorRT.depthTexture;
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  const normalMat = new THREE.MeshNormalMaterial({ flatShading: true, side: THREE.DoubleSide });
  const quad = new THREE.Scene();
  const quadCam = new THREE.Camera();
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), wallMaterial);
  plane.frustumCulled = false;
  quad.add(plane);

  /* ----------------------------------------------- where the text sits */

  const texts = $$('[data-words] > *, [data-thin]');
  // big type can take more colour behind it than small type
  const boxes = () => texts.map((el) => ({ b: inkBox(el), floor: /^H[123]$/.test(el.tagName) ? 0.3 : 0.1 }));
  const near = (all: ReturnType<typeof boxes>, x: number, y: number, w: number, h: number) =>
    all
      .filter(({ b }) => b.width > 0 && b.right > x - 170 && b.left < x + w + 170 && b.bottom > y - 170 && b.top < y + h + 170)
      .slice(0, MAX_WORDS)
      .map(({ b, floor }) => ({ rect: [b.left - x, b.top - y, b.right - x, b.bottom - y] as Rect, floor }));
  const blocks = () =>
    $$('[data-words]').map((el) => {
      const b = [...el.children].map(inkBox).filter((r) => r.width > 0);
      return {
        left: Math.min(...b.map((r) => r.left)), right: Math.max(...b.map((r) => r.right)),
        top: Math.min(...b.map((r) => r.top)), bottom: Math.max(...b.map((r) => r.bottom)),
      };
    });

  /** The ribbon's line down the page: always on the side the text isn't. */
  const trail = (w: number, h: number) => {
    const top = page.getBoundingClientRect().top;
    const small = isNarrow(w);
    const stops: [y: number, x: number][] = [[-300, w * 0.7]];
    blocks().forEach((r, i) => {
      const mid = (r.top + r.bottom) / 2 - top;
      if (small) stops.push([mid, w * (i % 2 ? 0.3 : 0.7)], [r.bottom - top + w * 0.4, w * 0.5]);
      else stops.push([mid, (r.left + r.right) / 2 < w / 2 ? w * 0.76 : w * 0.23]);
    });
    stops.push([h + 300, w * (small ? 0.55 : 0.6)]);
    const line = (y: number) => {
      let i = 0;
      while (i < stops.length - 2 && y > stops[i + 1][0]) i++;
      const [a, xa] = stops[i];
      const [b, xb] = stops[i + 1];
      return xa + (xb - xa) * smooth(clamp((y - a) / (b - a))) + Math.sin(y / 170) * w * 0.035;
    };
    return { line, wide: clamp(w / 900, 0.8, 1.5) };
  };

  /* ----------------------------------------------------------- canvases */

  const canvas = (cls: string, host: HTMLElement) => {
    const el = document.createElement('canvas');
    el.className = `paint ${cls}`;
    el.setAttribute('aria-hidden', 'true');
    host.prepend(el);
    return el;
  };
  const sheet = (el: HTMLCanvasElement, cam: Sheet['cam'], objects: THREE.Object3D[], rest: Partial<Sheet> & Pick<Sheet, 'mode' | 'reach' | 'wash'>): Sheet => {
    const scene = new THREE.Scene();
    if (objects.length) scene.add(...objects);
    return {
      el, ctx: el.getContext('2d')!, scene, cam, seed: 1, fixed: false, pad: 0, y: 0, span: 7,
      at: [0, 0], half: 160, along: 0, ink: 0, wet: 0, words: [], k: 1, w: 0, h: 0, p: 0, W: 0, H: 0,
      seen: false, done: false, stale: true, dirty: false, fadeIn: false, due: 0, mood: -1, ...rest,
    };
  };
  const camera = ({ fov, cam, look }: Pick<Composition, 'fov' | 'cam' | 'look'>) => {
    const c = new THREE.PerspectiveCamera(fov, 1, 1, 80);
    c.position.set(...cam);
    c.lookAt(...look);
    return c;
  };

  /* -------------------------------------------------------------- looks */

  const perSection = (set: Record<SceneName, () => Composition>, mode: number) => () =>
    $$('[data-scene]').map((host, i) => {
      reseed(11 + i * 97);
      const c = set[host.dataset.scene as SceneName]();
      return sheet(canvas('paint--section', host), camera(c), c.add, { mode, reach: c.reach, wash: c.wash, anim: c.anim, seed: i + 1 });
    });

  const RIBBON_WASHES: Wash[] = [
    ['#e08a45', '#4a97cc', '#b8436a', '#5f63c0'],
    ['#b8303f', '#3f74c4', '#d98a55', '#4fa9b8'],
    ['#8f4a96', '#4a6ad0', '#d9742f', '#4ab0b8'],
  ];
  /** The ribbon is one mesh in page space, seen through a stack of flat, tiled canvases. */
  const ribbonTiles = (w: number, h: number): Sheet[] => {
    const { line, wide } = trail(w, h);
    const strip = ribbon(line, h, wide);
    const tile = clamp(w * 0.6, 520, 760);
    const pad = 48;
    const count = Math.ceil(h / tile);
    const root = new THREE.Group();
    root.add(...strip.objects);
    root.position.x = -w / 2 / UNIT;
    const tiles = Array.from({ length: count }, (_, i) => {
      const top = i * tile;
      const hh = Math.min(tile, h - top);
      const el = canvas('paint--tile', page);
      el.style.top = `${top}px`;
      el.style.height = `${hh}px`;
      const [halfW, halfH] = [(w / 2 + pad) / UNIT, (hh / 2 + pad) / UNIT];
      const cam = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 1, 50);
      const y = -(top + hh / 2) / UNIT;
      cam.position.set(0, y, 20);
      return sheet(el, cam, [], {
        mode: MODE.ribbon, reach: [0.5, 0.5, 0.5], wash: RIBBON_WASHES[Math.min(2, Math.floor((i / Math.max(1, count - 1)) * 3))],
        anim: strip.anim, seed: 0, pad, y, span: Math.max(w, hh) / 2 / UNIT + 2,
        at: [0, -(top + hh + pad)], half: wide * UNIT * 1.25,
        path: Array.from({ length: 17 }, (_, k) => line(top - pad + (k / 16) * (hh + 2 * pad)) + pad),
      });
    });
    const scene = new THREE.Scene();
    scene.add(root);
    tiles.forEach((t) => { t.scene = scene; }); // all tiles look at the same strip
    return tiles;
  };

  const scrollEnd = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);

  const fixedStone = (): Sheet[] => {
    const stone = rock();
    const s = sheet(canvas('paint--fixed', document.body), camera(stone), stone.add, { mode: MODE.fixed, reach: [...stone.reach], wash: stone.wash, seed: 5, span: 9, fixed: true, seen: true });
    let x = -1;
    let open = 0;
    s.anim = (t) => {
      const [w, h] = [innerWidth, innerHeight];
      const small = isNarrow(w);
      const p = clamp(scrollY / scrollEnd());
      const offCentre = (b: { top: number; bottom: number }) => Math.abs(b.top + b.bottom - h);
      const now = blocks().sort((a, b) => offCentre(a) - offCentre(b))[0];
      const goalX = small ? 0.5 : (now.left + now.right) / 2 < w / 2 ? 0.76 : 0.22; // side-step the text
      const goalOpen = Math.sin(Math.PI * Math.min(1, p * 1.02)) ** 0.8; // open on the way down, close at the end
      if (x < 0 || calm) [x, open] = [goalX, goalOpen];
      else [x, open] = [x + (goalX - x) * 0.09, open + (goalOpen - open) * 0.16];
      stone.all.position.x = (x - 0.5) * 2 * 16 * Math.tan((stone.fov * Math.PI) / 360) * (w / h);
      stone.all.scale.setScalar(small ? 0.8 : 1.36);
      s.reach[0] = x;
      stone.pose(t, open, p * 4.2);
    };
    return [s];
  };

  /** Shards > stone > ribbon > ink, tied to the scroll. */
  const allFour = (): Sheet[] => {
    const wrap = (c: Composition) => { const g = new THREE.Group(); g.add(...c.add); return g; };
    reseed(11);
    const land = SHARDS.land();
    const stone = rock();
    reseed(500);
    const ink = INK.flock();
    const strip = new THREE.Group();
    const states: { g: THREE.Group; reach: Vec3; wash: Wash }[] = [
      { g: wrap(land), reach: [0.7, 0.5, 0.5], wash: land.wash },
      { g: wrap(stone), reach: [0.24, 0.5, 0.78], wash: stone.wash },
      { g: strip, reach: [0.5, 0.5, 0.9], wash: RIBBON_WASHES[1] },
      { g: wrap(ink), reach: [0.68, 0.5, 0.76], wash: ink.wash },
    ];
    const morph = createMorph();
    const view = { fov: 40, cam: [0, 0, 16] as Vec3, look: [0, 0, 0] as Vec3 };
    const tall = 2 * 16 * Math.tan(Math.PI / 9); // world height of the screen
    const s = sheet(canvas('paint--fixed', document.body), camera(view), [...states.map((x) => x.g), morph.mesh], {
      mode: MODE.fixed, reach: [0.5, 0.5, 0.5], wash: [...land.wash], seed: 7, span: 9, fixed: true, seen: true, path: new Array<number>(17).fill(0),
    });

    let line = (_: number) => 0;
    let wide = 1;
    let body: Ribbon | null = null;
    let [from, till] = [0, 0]; // the ribbon only has to exist from the projects down
    s.layout = (w, h) => {
      ({ line, wide } = trail(w, h));
      from = $('#work')!.getBoundingClientRect().top + scrollY - 420;
      till = $('#contact')!.getBoundingClientRect().top + scrollY + 260;
      body = ribbon((y) => line(y + from), till - from, wide);
      strip.clear();
      strip.add(...body.objects);
      morph.reset();
    };

    const [mix, next] = [new THREE.Color(), new THREE.Color()];
    let at = -1; // 0 shards, 1 stone, 2 ribbon, 3 ink, and everything in between
    s.anim = (t) => {
      const [w, h] = [innerWidth, innerHeight];
      const small = isNarrow(w);
      const left = Math.max(0, scrollEnd() - scrollY);
      // each change happens while the next section comes up the screen
      const turn = (el: HTMLElement | null, start: number, end: number) => {
        if (!el) return 0;
        const top = el.getBoundingClientRect().top;
        const stop = Math.max(end * h, top - left); // the page may run out first
        return clamp((start * h - top) / Math.max(1, start * h - stop));
      };
      const goal = turn($('#about [data-words]'), 1.02, 0.3) + turn($('#work h2'), 0.98, 0.12) + turn($('#contact [data-words]'), 1.05, 0.32);
      const want = calm ? Math.round(goal) : goal;
      at = at < 0 || calm || Math.abs(want - at) < 0.002 ? want : at + (want - at) * 0.22;
      const i = Math.min(3, Math.floor(at + 1e-6));
      const f = i === 3 || at - i < 0.004 ? 0 : at - i;
      const share = (n: number) => Math.max(0, 1 - Math.abs(at - n));

      const place = (n: number, x: number, y: number, z: number) => {
        states[n].g.position.set((x - 0.5) * tall * (w / h), y, 0);
        states[n].g.scale.setScalar(z);
      };
      place(0, small ? 0.5 : 0.72, small ? -tall * 0.12 : 0.1, small ? 0.8 : 1.22);
      place(1, small ? 0.5 : 0.23, 0, small ? 0.8 : 1.3);
      place(3, small ? 0.5 : 0.68, 0, small ? 0.9 : 1.15);
      const px = tall / h; // world units per css px, so the ribbon scrolls with the page
      strip.scale.setScalar(UNIT * px);
      strip.position.set((-w / 2) * px, (h / 2 - (from - scrollY)) * px, 0);

      if (share(0)) land.anim?.(t);
      if (share(1)) stone.pose(t, 0.1 + Math.max(0, at - 1) * 0.8 + Math.max(0, 1 - at) * 0.5, 0.9 + at * 1.1);
      if (share(2)) body?.anim(t);
      if (share(3)) ink.anim?.(t);

      // pure states are painted as they are; in between, the triangles travel
      states.forEach((x, n) => { x.g.visible = f === 0 && n === i; });
      morph.mesh.visible = f > 0;
      if (f > 0) morph.run(i, states[i].g, states[i + 1].g, f);

      const [a, b, e] = [states[i], states[Math.min(3, i + 1)], smooth(f)];
      s.reach = a.reach.map((v, n) => v + (b.reach[n] - v) * e) as Vec3;
      if (small) s.reach[0] = 0.5;
      s.wash = a.wash.map((c, n) => `#${mix.set(c).lerp(next.set(b.wash[n]), e).getHexString()}`) as Wash;
      s.along = smooth(share(2));
      s.ink = Math.max(0, at - 2);
      s.wet = Math.sin(Math.PI * f) * 0.8;
      s.path = Array.from({ length: 17 }, (_, n) => line(scrollY + (n / 16) * h));
      s.half = wide * UNIT * 1.25;
      s.at[1] = -(clamp(scrollY, from, till) - from); // while it is a ribbon, its wash scrolls with the page
    };
    return [s];
  };

  const build: Record<Exclude<Look, 'ribbon'>, () => Sheet[]> = {
    all: allFour, stone: fixedStone, shards: perSection(SHARDS, MODE.shards), ink: perSection(INK, MODE.ink),
  };
  const built: Partial<Record<Look, Sheet[]>> = {};

  /* ------------------------------------------------------------- layout */

  let look: Look = start.look;
  let active: Sheet[] = [];
  let [maxW, maxH] = [4, 4];
  let sharp = 1.25;
  // full-screen canvases are big on a laptop and small on a phone
  const fixedSharp = () => (isNarrow(innerWidth) ? Math.min(1.5, sharp * 1.2) : 1);
  let fps = 10; // drawn "on twos", like hand-painted animation

  const relayRibbon = () => {
    const old = built.ribbon ?? [];
    old.forEach((s) => { eyes.unobserve(s.el); s.el.remove(); });
    active = built.ribbon = ribbonTiles(page.clientWidth, page.clientHeight);
    active.forEach((s) => eyes.observe(s.el));
  };

  const measure = () => {
    if (look === 'ribbon') relayRibbon();
    active.forEach((s) => s.layout?.(page.clientWidth, page.clientHeight));
    const all = boxes();
    maxW = maxH = 4;
    for (const s of active) {
      const k = (s.k = Math.min(devicePixelRatio || 1, s.fixed ? fixedSharp() : sharp));
      const r = s.el.getBoundingClientRect();
      s.w = Math.max(8, Math.round(r.width * k));
      s.h = Math.max(8, Math.round(r.height * k));
      s.p = Math.round(s.pad * k);
      s.W = s.w + 2 * s.p;
      s.H = s.h + 2 * s.p;
      s.words = near(all, r.left - s.pad, r.top - s.pad, r.width + 2 * s.pad, r.height + 2 * s.pad);
      s.stale = true;
      maxW = Math.max(maxW, s.W);
      maxH = Math.max(maxH, s.H);
      if (s.cam instanceof THREE.PerspectiveCamera) {
        s.cam.aspect = s.W / s.H;
        s.cam.updateProjectionMatrix();
      }
    }
    gl.setSize(maxW, maxH, false);
    colorRT.setSize(maxW, maxH);
    normalRT.setSize(maxW, maxH);
  };

  let first = true;

  /* -------------------------------------------------------------- paint */

  const [flat, white, none] = [new THREE.Color(0.5, 0.5, 1), new THREE.Color(1, 1, 1), new THREE.Color(0, 0, 0)];
  const pass = (target: THREE.WebGLRenderTarget, s: Sheet, cam: THREE.Camera, material: THREE.Material | null, clear: THREE.Color, alpha: number) => {
    s.scene.overrideMaterial = material;
    gl.setRenderTarget(target);
    gl.setClearColor(clear, alpha);
    gl.clear();
    gl.render(s.scene, cam);
    s.scene.overrideMaterial = null;
  };

  const paint = (s: Sheet, now: number) => {
    const time = calm ? 6 : now / 1000 + s.seed * 3;
    s.anim?.(time);
    if (s.fixed) s.words = near(boxes(), 0, 0, innerWidth, innerHeight);

    aimLight(s.y, s.span);
    pass(shadowRT, s, lightCam, depthMat, white, 1);
    for (const rt of [colorRT, normalRT]) {
      rt.viewport.set(0, 0, s.W, s.H);
      rt.scissor.set(0, 0, s.W, s.H);
    }
    pass(colorRT, s, s.cam, null, none, 0);
    pass(normalRT, s, s.cam, normalMat, flat, 1);

    wall.uMode.value = s.mode;
    wall.uTime.value = time;
    wall.uNear.value = s.cam.near;
    wall.uFar.value = s.cam.far;
    wall.uAt.value.set(...s.at);
    if (s.path) wall.uPath.value = s.path;
    wall.uHalf.value = s.half;
    wall.uAlong.value = s.along;
    wall.uInk.value = s.ink;
    wall.uWet.value = s.wet;
    wall.uRes.value.set(s.W, s.H);
    wall.uUse.value.set(s.W / maxW, s.H / maxH);
    wall.uK.value = s.k;
    wall.uSeed.value = s.seed;
    wall.uBoil.value = calm ? 0 : Math.floor(now / 340) % 3; // the outlines wobble a few times a second
    wall.uWashW.value.set(s.wash[0]);
    wall.uWashC.value.set(s.wash[1]);
    wall.uWash2W.value.set(s.wash[2]);
    wall.uWash2C.value.set(s.wash[3]);
    wall.uReach.value.set(...s.reach);
    wall.uCount.value = s.words.length;
    s.words.forEach(({ rect, floor }, i) => {
      wall.uWords.value[i].set(...rect);
      wall.uFloor.value[i] = floor;
    });
    gl.setRenderTarget(null);
    gl.setViewport(0, 0, s.W, s.H);
    gl.setClearColor(white, 0);
    gl.clear();
    gl.render(quad, quadCam);

    if (s.stale) {
      s.el.width = s.w;
      s.el.height = s.h;
      s.stale = false;
    } else s.ctx.clearRect(0, 0, s.w, s.h);
    s.ctx.drawImage(gl.domElement, s.p, maxH - s.H + s.p, s.w, s.h, 0, 0, s.w, s.h);
    s.done = true;
    s.dirty = false;
    s.mood = shared.uCool.value;
    if (s.fadeIn) {
      s.fadeIn = false;
      requestAnimationFrame(() => s.el.classList.remove('is-away'));
    }
    if (first) {
      first = false;
      start.onFirstPaint();
    }
  };

  /* --------------------------------------------------------------- loop */

  // One canvas per frame at most: first paints, then whatever is on screen and most overdue.
  let [raf, last, slow, moved] = [0, performance.now(), 0, 0];
  let eased = calm;
  let lost = false;
  const fresh = (s: Sheet) => !s.done || s.stale;
  const wake = () => { if (!lost) raf ||= requestAnimationFrame(tick); };

  function tick(now: number) {
    raf = 0;
    const goal = isCool ? 1 : 0;
    const c = shared.uCool;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    // a machine that can't keep up steps down once: fewer pixels, fewer frames
    slow = dt > 0.045 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 30 && !eased) {
      eased = true;
      sharp = 1;
      fps = 6;
      measure();
    }
    c.value = calm || Math.abs(goal - c.value) < 0.01 ? goal : c.value + (goal - c.value) * Math.min(1, dt * 5);

    const waiting = active.filter((s) => fresh(s) || s.dirty || s.mood !== c.value || (s.seen && !calm));
    const [next] = waiting
      .filter((s) => s.due <= now || fresh(s))
      .sort((a, b) => Number(fresh(b)) - Number(fresh(a)) || Number(b.seen) - Number(a.seen) || a.due - b.due);
    if (next && (next.seen || fresh(next) || c.value === goal)) {
      paint(next, now);
      next.due = now + (next.fixed && now - moved < 900 ? 30 : 1000 / fps); // smoother while scrolling
    }
    if (waiting.length && !document.hidden) wake();
  }

  const eyes = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const s = active.find((x) => x.el === e.target);
        if (s) s.seen = e.isIntersecting;
      }
      wake();
    },
    { rootMargin: '80px' },
  );

  /* ------------------------------------------------------------- switch */

  let gone = 0;
  const show = (next: Look) => {
    const old = active.map((s) => s.el);
    window.clearTimeout(gone);
    for (const set of Object.values(built)) set?.forEach((s) => { s.el.hidden = !old.includes(s.el); });
    look = next;
    if (next !== 'ribbon') active = built[next] ??= build[next]();
    active.forEach((s) => { s.el.hidden = false; });
    measure(); // builds the ribbon's tiles
    // the old look fades out under the new one
    active.forEach((s) => {
      s.el.classList.toggle('is-away', old.length > 0 || first);
      s.fadeIn = true;
      if (!s.fixed) {
        eyes.unobserve(s.el);
        eyes.observe(s.el);
      }
    });
    old.forEach((el) => el.classList.add('is-away'));
    gone = window.setTimeout(() => {
      old.forEach((el) => { if (!active.some((s) => s.el === el)) el.hidden = true; });
    }, 480);
    wake();
  };

  /* ------------------------------------------------------------- events */

  const shape = () => `${page.clientWidth}x${page.clientHeight}x${innerWidth}`;
  show(look);
  let size = shape();
  new ResizeObserver(() => {
    if (size === shape()) return;
    size = shape();
    measure();
    wake();
  }).observe(page);
  addEventListener('resize', () => {
    if (!active[0]?.fixed) return;
    measure();
    wake();
  });
  addEventListener('scroll', () => {
    const s = active[0];
    if (!s?.fixed) return;
    moved = performance.now();
    s.due = Math.min(s.due, moved + 30);
    s.dirty = true;
    wake();
  }, { passive: true });
  document.addEventListener('visibilitychange', wake);
  gl.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true; // keep the last frame on the wall
  });
  gl.domElement.addEventListener('webglcontextrestored', () => {
    lost = false;
    measure();
    wake();
  });

  return {
    look: (next) => { if (next !== look) show(next); },
    cool: (on) => { isCool = on; wake(); },
    settled: () => active.length > 0 && active.every((s) => s.done && !s.stale && !s.dirty),
  };
}
