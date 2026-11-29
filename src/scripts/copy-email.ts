// Any link marked [data-copy-email] copies its email address on click and
// scribbles "copied!" (the .copy__note inside its [data-copy-holder]).
// Falls back to the normal mailto link if the clipboard isn't available.
export function initCopyEmail() {
  if (!navigator.clipboard) return;

  document.querySelectorAll<HTMLAnchorElement>('[data-copy-email]').forEach((link, i) => {
    const holder = link.closest<HTMLElement>('[data-copy-holder]');
    if (!holder) return;
    const status = holder.querySelector<HTMLElement>('[data-copy-status]');
    const hint = holder.querySelector<HTMLElement>('[data-copy-hint]');

    const email = decodeURIComponent(link.href.replace(/^mailto:/, '').split('?')[0]);
    link.title = `Click to copy ${email}`;
    if (hint) {
      hint.id ||= `copy-hint-${i}`;
      link.setAttribute('aria-describedby', hint.id);
    }

    let timer: number | undefined;

    link.addEventListener('click', (e) => {
      // Let modified / middle clicks behave like a normal mailto link.
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();

      navigator.clipboard.writeText(email).then(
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
  });
}
