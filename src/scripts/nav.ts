// Sticky nav: turns into a solid strip once scrolled, and slides the
// highlighter under the link of the section you're currently reading.
export function initNav() {
  const nav = document.querySelector<HTMLElement>('[data-nav]');
  const list = document.querySelector<HTMLElement>('[data-nav-links]');
  if (!nav || !list) return;

  const links = [...list.querySelectorAll<HTMLAnchorElement>('a[data-section]')];
  const sections = links
    .map((a) => document.getElementById(a.dataset.section!))
    .filter((s): s is HTMLElement => s !== null);

  let active: string | null = null;
  let queued = false;
  // After a nav click, keep that section highlighted until the visitor
  // scrolls by hand (About sits near the bottom, so scroll position alone
  // would report Contact).
  let pinned: string | null = null;

  const place = () => {
    const link = links.find((a) => a.dataset.section === active);
    if (!link) {
      // No section yet (still in the hero): shrink the bar where it is.
      list.style.setProperty('--hl-w', '0px');
      return;
    }
    const l = link.getBoundingClientRect();
    const ul = list.getBoundingClientRect();
    list.style.setProperty('--hl-x', `${l.left - ul.left}px`);
    list.style.setProperty('--hl-w', `${l.width}px`);
  };

  // Phones only (CSS decides): hide the strip while scrolling down, show it on the way up.
  let lastY = window.scrollY;

  const update = () => {
    queued = false;
    const y = window.scrollY;
    nav.classList.toggle('is-stuck', y > 4);
    if (Math.abs(y - lastY) > 6) {
      nav.classList.toggle('is-hidden', y > lastY && y > 160);
      lastY = y;
    }

    // Active = last section whose top has passed 40% of the viewport.
    const line = window.innerHeight * 0.4;
    let next: string | null = null;
    for (const s of sections) if (s.getBoundingClientRect().top <= line) next = s.id;
    // The footer is short: count it as active once we hit the bottom.
    const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    if (atBottom && sections.length) next = sections[sections.length - 1].id;
    if (pinned) next = pinned;

    if (next !== active) {
      active = next;
      links.forEach((a) =>
        a.dataset.section === active ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'),
      );
      place();
    }
  };

  const schedule = () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(update);
    }
  };

  links.forEach((a) =>
    a.addEventListener('click', () => {
      pinned = a.dataset.section ?? null;
      schedule();
    }),
  );
  const unpin = () => {
    if (pinned) {
      pinned = null;
      schedule();
    }
  };
  for (const ev of ['wheel', 'touchstart', 'keydown'] as const) {
    window.addEventListener(ev, unpin, { passive: true });
  }

  // keyboard focus in the nav or the stepper beside it always brings both back
  for (const el of [nav, nav.nextElementSibling]) el?.addEventListener('focusin', () => nav.classList.remove('is-hidden'));

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', () => {
    schedule();
    place();
  });
  document.fonts?.ready.then(place);
  // First measurement on the next frame, so it doesn't force a layout during load.
  schedule();
}
