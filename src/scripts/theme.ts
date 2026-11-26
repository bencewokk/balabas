// Blueprint mode toggle. The saved choice is applied before paint by the
// inline script in Base.astro; this just flips it and animates the switch.
const KEY = 'theme';
const COLORS = { paper: '#F3EEE3', blueprint: '#1C3A6B' };

export function initTheme() {
  const btn = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
  if (!btn) return;
  const root = document.documentElement;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');

  const isBlueprint = () => root.dataset.theme === 'blueprint';

  const apply = (blueprint: boolean) => {
    if (blueprint) root.dataset.theme = 'blueprint';
    else delete root.dataset.theme;
    btn.setAttribute('aria-pressed', String(blueprint));
    if (meta) meta.content = blueprint ? COLORS.blueprint : COLORS.paper;
    try {
      localStorage.setItem(KEY, blueprint ? 'blueprint' : 'paper');
    } catch {
      /* private mode etc. — the toggle still works for this visit */
    }
  };

  btn.setAttribute('aria-pressed', String(isBlueprint()));

  btn.addEventListener('click', () => {
    const next = !isBlueprint();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!document.startViewTransition || reduce) {
      apply(next);
      return;
    }

    // Sweep the new theme in as a circle growing out of the lamp.
    const r = btn.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

    const transition = document.startViewTransition(() => apply(next));
    transition.ready
      .then(() => {
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 650, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)', pseudoElement: '::view-transition-new(root)' },
        );
      })
      .catch(() => {});
  });
}
