// The two controls for the paint: ‹ look › steps through the five looks (also
// with the left and right arrow keys) and the bulb switches warm and cool.
// Both choices are remembered. The paint itself (three.js and the shaders) is
// a separate download that starts once the page has settled.
import type { Look, Paint } from '../paint';

const LOOKS: [Look, string][] = [
  ['all', 'All four'],
  ['shards', 'Shards'],
  ['stone', 'Stone'],
  ['ribbon', 'Ribbon'],
  ['ink', 'Ink'],
];

const store = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode etc.: the choice still holds for this visit */
  }
};

export function initLook() {
  const root = document.documentElement;
  const label = document.querySelector<HTMLOutputElement>('[data-look]');
  const bulb = document.querySelector<HTMLButtonElement>('[data-mood-toggle]');
  if (!label || !bulb) return;

  const isCool = () => root.dataset.mood === 'cool';
  let saved: string | null = null;
  try {
    saved = localStorage.getItem('look');
  } catch {
    /* start with the default */
  }
  let at = Math.max(0, LOOKS.findIndex(([id]) => id === saved));
  label.textContent = LOOKS[at][1];
  bulb.setAttribute('aria-pressed', String(isCool()));

  /* ---- load the paint ---- */
  let paint: Paint | null = null;
  let loading: Promise<void> | undefined;
  const load = () =>
    (loading ??= import('../paint').then(({ startPaint }) => {
      paint = startPaint({ look: LOOKS[at][0], cool: isCool(), onFirstPaint: () => root.classList.add('is-painted') });
    }));

  // The hero shows a still of the painting, so nothing is missing while we
  // wait. Start on the first sign of life, or a few seconds after loading.
  const signs = ['pointermove', 'pointerdown', 'touchstart', 'wheel', 'scroll', 'keydown'] as const;
  const wakeUp = () => {
    signs.forEach((s) => removeEventListener(s, wakeUp));
    void load();
  };
  const arm = () => {
    signs.forEach((s) => addEventListener(s, wakeUp, { passive: true }));
    const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!saver) window.setTimeout(wakeUp, 3500);
  };
  if (document.readyState === 'complete') arm();
  else addEventListener('load', arm, { once: true });

  /* ---- controls ---- */
  const step = (by: number) => {
    at = (at + by + LOOKS.length) % LOOKS.length;
    label.textContent = LOOKS[at][1];
    store('look', LOOKS[at][0]);
    void load().then(() => paint?.look(LOOKS[at][0]));
  };
  document.querySelector('[data-look-prev]')?.addEventListener('click', () => step(-1));
  document.querySelector('[data-look-next]')?.addEventListener('click', () => step(1));
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return; // Sáfár's tabs use the arrows too
    if (e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return;
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });

  bulb.addEventListener('click', () => {
    const cool = !isCool();
    root.dataset.mood = cool ? 'cool' : 'warm';
    bulb.setAttribute('aria-pressed', String(cool));
    store('mood', root.dataset.mood);
    paint?.cool(cool);
  });
}
