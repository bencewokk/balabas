// Adds .is-in to each [data-reveal] element the first time it scrolls into view.
// CSS (global.css, "scroll reveals") does the actual animating.
const targets = document.querySelectorAll<HTMLElement>('[data-reveal]');

const reveal = (el: Element) => el.classList.add('is-in');

if (!('IntersectionObserver' in window)) {
  targets.forEach(reveal);
} else {
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        reveal(entry.target);
        io.unobserve(entry.target);
      }
    },
    { threshold: 0.2, rootMargin: '0px 0px -8% 0px' },
  );
  targets.forEach((el) => io.observe(el));
}
