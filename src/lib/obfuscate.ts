/** Encode every character as an HTML entity. Browsers decode it, naive email scrapers don't. */
export const toEntities = (s: string): string =>
  Array.from(s, (c) => `&#${c.codePointAt(0)};`).join('');

const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Raw HTML for an anchor whose href (and optionally label) is entity-encoded.
 * `attrs` are extra attribute names/values, e.g. { 'data-copy-email': '' }.
 */
export function obfuscatedLink(
  href: string,
  label: string,
  className = '',
  encodeLabel = false,
  attrs: Record<string, string> = {},
): string {
  const cls = className ? ` class="${className}"` : '';
  const extra = Object.entries(attrs)
    .map(([k, v]) => ` ${k}="${escapeHtml(v)}"`)
    .join('');
  return `<a href="${toEntities(href)}"${cls}${extra}>${encodeLabel ? toEntities(label) : escapeHtml(label)}</a>`;
}
