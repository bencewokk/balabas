/** Encode every character as an HTML entity. Browsers decode it, naive email scrapers don't. */
export const toEntities = (s: string): string =>
  Array.from(s, (c) => `&#${c.codePointAt(0)};`).join('');

const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Raw HTML for an anchor whose href (and optionally label) is entity-encoded. */
export function obfuscatedLink(href: string, label: string, className = '', encodeLabel = false): string {
  const cls = className ? ` class="${className}"` : '';
  return `<a href="${toEntities(href)}"${cls}>${encodeLabel ? toEntities(label) : escapeHtml(label)}</a>`;
}
