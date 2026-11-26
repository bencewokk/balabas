// Doodle mode: draw in marker on top of the page. Strokes are SVG paths in
// page coordinates, so they scroll with the content and scale crisply.
// Nothing is saved. Loaded on demand from main.ts.
const NS = 'http://www.w3.org/2000/svg';

type Point = [number, number];

let layer: SVGSVGElement | undefined;
let bar: HTMLElement | undefined;
let status: HTMLElement | undefined;
let toggleBtn: HTMLButtonElement | null = null;
let on = false;

const strokes: SVGPathElement[] = [];
let current: { path: SVGPathElement; points: Point[]; id: number } | null = null;
let frame = 0;

/* ------------------------------------------------------------- geometry */

const round = (n: number) => Math.round(n * 10) / 10;

/** Smooth path through the points: quadratic curves via segment midpoints. */
function toPath(points: Point[]): string {
  if (points.length === 1) {
    const [x, y] = points[0];
    return `M${x} ${y}l0.1 0.1`; // a dot
  }
  let d = `M${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [nx, ny] = points[i + 1];
    d += `Q${x} ${y} ${round((x + nx) / 2)} ${round((y + ny) / 2)}`;
  }
  const [lx, ly] = points[points.length - 1];
  return d + `L${lx} ${ly}`;
}

/** Keep the layer as big as the whole document. */
function sizeLayer() {
  if (!layer) return;
  const doc = document.documentElement;
  layer.setAttribute('width', String(doc.clientWidth));
  layer.setAttribute('height', String(doc.scrollHeight));
}

/* --------------------------------------------------------------- drawing */

function pagePoint(e: PointerEvent): Point {
  return [round(e.pageX), round(e.pageY)];
}

function onDown(e: PointerEvent) {
  if (!on || e.button !== 0) return;
  e.preventDefault();
  layer!.setPointerCapture(e.pointerId);
  const path = document.createElementNS(NS, 'path');
  path.classList.add('doodle__stroke');
  layer!.append(path);
  current = { path, points: [pagePoint(e)], id: e.pointerId };
  path.setAttribute('d', toPath(current.points));
}

function onMove(e: PointerEvent) {
  if (!current || e.pointerId !== current.id) return;
  const events = e.getCoalescedEvents?.() ?? [e];
  for (const ev of events) {
    const p = pagePoint(ev);
    const last = current.points[current.points.length - 1];
    // Skip sub-pixel jitter so paths stay small.
    if (Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) >= 1.5) current.points.push(p);
  }
  if (!frame) {
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (current) current.path.setAttribute('d', toPath(current.points));
    });
  }
}

function onUp(e: PointerEvent) {
  if (!current || e.pointerId !== current.id) return;
  current.path.setAttribute('d', toPath(current.points));
  strokes.push(current.path);
  current = null;
  updateBar();
}

function undo() {
  strokes.pop()?.remove();
  updateBar();
}

function clear() {
  strokes.splice(0).forEach((p) => p.remove());
  updateBar();
}

/* -------------------------------------------------------------- toolbar */

const undoKey = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘Z' : 'Ctrl+Z';

function buildBar() {
  bar = document.createElement('div');
  bar.className = 'doodle-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Doodle mode');
  bar.innerHTML = `
    <p class="doodle-bar__text">
      <strong>Doodle mode.</strong> Draw anywhere.
      <span class="doodle-bar__keys">
        <kbd>D</kbd>/<kbd>Esc</kbd> stop · <kbd>${undoKey}</kbd> undo · <kbd>C</kbd> clear
      </span>
    </p>
    <div class="doodle-bar__actions">
      <button type="button" data-act="undo">Undo</button>
      <button type="button" data-act="clear">Clear</button>
      <button type="button" data-act="done" class="is-primary">Done</button>
    </div>`;
  bar.addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLButtonElement>('button')?.dataset.act;
    if (act === 'undo') undo();
    if (act === 'clear') clear();
    if (act === 'done') toggle(toggleBtn);
  });
  document.body.append(bar);

  // Lives outside the bar, which is hidden while doodle mode is off.
  status = document.createElement('p');
  status.className = 'visually-hidden';
  status.setAttribute('aria-live', 'polite');
  document.body.append(status);
}

function updateBar() {
  if (!bar) return;
  const empty = strokes.length === 0;
  bar.querySelectorAll<HTMLButtonElement>('[data-act="undo"], [data-act="clear"]').forEach((b) => {
    b.disabled = empty;
  });
}

function announce(text: string) {
  if (status) status.textContent = text;
}

/* ------------------------------------------------------------- keyboard */

function onKey(e: KeyboardEvent) {
  if (!on) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    undo();
  } else if (e.key === 'Escape') {
    toggle(toggleBtn);
  } else if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'c' || e.key === 'C')) {
    clear();
  }
}

/* ---------------------------------------------------------------- public */

function setup() {
  layer = document.createElementNS(NS, 'svg');
  layer.classList.add('doodle');
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  sizeLayer();
  new ResizeObserver(sizeLayer).observe(document.body);

  layer.addEventListener('pointerdown', onDown);
  layer.addEventListener('pointermove', onMove);
  layer.addEventListener('pointerup', onUp);
  layer.addEventListener('pointercancel', onUp);
  document.addEventListener('keydown', onKey);

  buildBar();
}

export function toggle(btn: HTMLButtonElement | null) {
  toggleBtn = btn;
  if (!layer) setup();
  on = !on;
  sizeLayer();
  document.documentElement.classList.toggle('is-doodling', on);
  btn?.setAttribute('aria-pressed', String(on));
  updateBar();
  announce(on ? 'Doodle mode on. Draw anywhere on the page.' : 'Doodle mode off.');
}
