// Single entry for all client JS. Doodle mode is code-split and only
// downloaded the first time someone turns it on.
import './reveal';
import { initNav } from './nav';
import { initTheme } from './theme';
import { initCopyEmail } from './copy-email';
import { initTabs } from './tabs';

initNav();
initTheme();
initCopyEmail();
initTabs();

// ---- Doodle mode trigger: nav button or the "D" key ----
const doodleBtn = document.querySelector<HTMLButtonElement>('[data-doodle-toggle]');
let doodle: typeof import('./doodle') | undefined;

async function toggleDoodle() {
  doodle ??= await import('./doodle');
  doodle.toggle(doodleBtn);
}

doodleBtn?.addEventListener('click', toggleDoodle);

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
  if (e.key === 'd' || e.key === 'D') {
    e.preventDefault();
    toggleDoodle();
  }
});
