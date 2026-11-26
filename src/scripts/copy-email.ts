// Clicking the contact email copies it and scribbles "copied!" next to it.
// Falls back to the normal mailto link if the clipboard isn't available.
export function initCopyEmail() {
  const link = document.querySelector<HTMLAnchorElement>('[data-copy-email]');
  const holder = link?.closest<HTMLElement>('[data-copy-holder]');
  const status = holder?.querySelector<HTMLElement>('[data-copy-status]');
  if (!link || !holder || !navigator.clipboard) return;

  const email = link.href.replace(/^mailto:/, '').split('?')[0];
  link.title = 'Click to copy';
  link.setAttribute('aria-describedby', 'copy-email-hint');

  let timer: number | undefined;

  link.addEventListener('click', (e) => {
    // Let modified / middle clicks behave like a normal mailto link.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();

    navigator.clipboard.writeText(decodeURIComponent(email)).then(
      () => {
        holder.classList.remove('is-copied');
        void holder.offsetWidth; // restart the scribble animation on repeat clicks
        holder.classList.add('is-copied');
        if (status) status.textContent = 'Email address copied to clipboard';
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          holder.classList.remove('is-copied');
          if (status) status.textContent = '';
        }, 2200);
      },
      () => {
        window.location.href = link.href;
      },
    );
  });
}
