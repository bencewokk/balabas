// Generates the favicon set and the Open Graph card into /public.
// Text is converted to vector paths with opentype.js (using the same Fontsource
// fonts as the site), then rasterised with sharp, so no browser is needed.
//
//   npm run brand
//
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import opentype from 'opentype.js';
import sharp from 'sharp';

const root = new URL('..', import.meta.url);
const out = (p) => fileURLToPath(new URL(`public/${p}`, root));
const loadFont = async (pkg, file) =>
  opentype.parse(
    (await readFile(fileURLToPath(new URL(`node_modules/@fontsource/${pkg}/files/${file}`, root)))).buffer,
  );

const franklin800 = await loadFont('libre-franklin', 'libre-franklin-latin-800-normal.woff');
const caveat = await loadFont('caveat', 'caveat-latin-600-normal.woff');

const C = {
  wall: '#060606',
  text: '#F4EEE2',
  soft: '#CFC8BB',
  mark: '#FF7A63',
  wash: '#B5523A',
};

// opentype.js 2.0's toPathData() sometimes emits "NaN" for valid points,
// so serialise the commands ourselves.
const n = (v) => Math.round(v * 100) / 100;
function toD(commands) {
  return commands
    .map((c) => {
      switch (c.type) {
        case 'M':
        case 'L':
          return `${c.type}${n(c.x)} ${n(c.y)}`;
        case 'Q':
          return `Q${n(c.x1)} ${n(c.y1)} ${n(c.x)} ${n(c.y)}`;
        case 'C':
          return `C${n(c.x1)} ${n(c.y1)} ${n(c.x2)} ${n(c.y2)} ${n(c.x)} ${n(c.y)}`;
        default:
          return 'Z';
      }
    })
    .join('');
}

/** Text as an SVG path. Returns { d, width }. */
function text(font, str, x, y, size, letterSpacing = 0) {
  const opts = { kerning: true, letterSpacing };
  return {
    d: toD(font.getPath(str, x, y, size, opts).commands),
    width: font.getAdvanceWidth(str, size, opts),
  };
}

/** Skewed highlighter bar under a word whose baseline is at y. */
function highlighter(x, y, width, size) {
  const top = y - 0.27 * size;
  const bottom = y + 0.09 * size;
  const pad = 0.06 * size;
  const slant = Math.tan((8 * Math.PI) / 180) * (bottom - top);
  const l = x - pad;
  const r = x + width + pad;
  return `M${l + slant} ${top}H${r + slant}L${r} ${bottom}H${l}Z`;
}

/* ------------------------------------------------------------------ favicon */
function faviconSvg({ background = false, size = 64 } = {}) {
  const bb = text(franklin800, 'BB', 0, 0, 1, -0.02);
  const fontSize = 46 / bb.width;
  const capHeight = 0.72 * fontSize;
  const x = 32 - (bb.width * fontSize) / 2;
  const baseline = 32 + capHeight / 2;
  const glyphs = text(franklin800, 'BB', x, baseline, fontSize, -0.02);
  const pad = background ? 10 : 0; // breathing room for iOS home-screen icons
  const vb = 64 + pad * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-pad} ${-pad} ${vb} ${vb}">
  <rect x="${-pad}" y="${-pad}" width="${vb}" height="${vb}" fill="${C.wall}"/>
  <path d="${highlighter(x, baseline, bb.width * fontSize, fontSize)}" fill="${C.wash}"/>
  <path d="${glyphs.d}" fill="${C.text}"/>
</svg>`;
}

/** Minimal .ico container holding PNG images. */
function ico(pngs) {
  const header = Buffer.alloc(6 + pngs.length * 16);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = header.length;
  pngs.forEach(({ size, data }, i) => {
    const e = 6 + i * 16;
    header.writeUInt8(size >= 256 ? 0 : size, e);
    header.writeUInt8(size >= 256 ? 0 : size, e + 1);
    header.writeUInt8(0, e + 2);
    header.writeUInt8(0, e + 3);
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(data.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...pngs.map((p) => p.data)]);
}

await writeFile(out('favicon.svg'), faviconSvg());
const png = (svg, size) => sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png().toBuffer();
const ico16 = await png(faviconSvg(), 16);
const ico32 = await png(faviconSvg(), 32);
await writeFile(out('favicon.ico'), ico([{ size: 16, data: ico16 }, { size: 32, data: ico32 }]));
await writeFile(out('apple-touch-icon.png'), await png(faviconSvg({ background: true, size: 180 }), 180));

/* ----------------------------------------------------------------- OG card */
// The hero still (npm run stills) with the name set over its empty side.
function ogSvg() {
  const [W, H, left, size] = [1200, 630, 64, 142];
  const hello = text(caveat, 'szia, hi, hoi', left + 4, 142, 46);
  const line1 = text(franklin800, 'Balabás', left - 6, 278, size, -0.035);
  const line2 = text(franklin800, 'Bence', left - 6, 408, size, -0.035);
  const domain = text(caveat, 'balabas.be', left + 4, 508, 56);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <path d="${hello.d}" fill="${C.mark}" transform="rotate(-2 ${left} 142)"/>
  <path d="${line1.d}" fill="${C.text}"/>
  <path d="${highlighter(left - 6, 408, line2.width, size)}" fill="${C.wash}"/>
  <path d="${line2.d}" fill="${C.text}"/>
  <path d="${domain.d}" fill="${C.mark}" transform="rotate(-2 ${left} 508)"/>
</svg>`;
}

const still = fileURLToPath(new URL('src/assets/paint/hero-warm.webp', root));
await sharp(still)
  .resize(1200, 750)
  .extract({ left: 0, top: 20, width: 1200, height: 630 })
  .composite([{ input: Buffer.from(ogSvg()) }])
  .png({ compressionLevel: 9, palette: true, quality: 90 })
  .toFile(out('og.png'));

console.log('Wrote favicon.svg, favicon.ico, apple-touch-icon.png, og.png to /public');
