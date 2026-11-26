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
const franklin400 = await loadFont('libre-franklin', 'libre-franklin-latin-400-normal.woff');
const caveat = await loadFont('caveat', 'caveat-latin-600-normal.woff');

const C = {
  paper: '#F3EEE3',
  grid: '#E6DFD0',
  ink: '#1B1B1B',
  marker: '#E0402F',
  highlight: '#FFD43B',
  white: '#FFFFFF',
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
  const fontSize = 30 / bb.width;
  const capHeight = 0.72 * fontSize;
  const x = 27.5 - (bb.width * fontSize) / 2;
  const baseline = 27.5 + capHeight / 2;
  const glyphs = text(franklin800, 'BB', x, baseline, fontSize, -0.02);
  const pad = background ? 10 : 0; // breathing room for iOS home-screen icons
  const vb = 64 + pad * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-pad} ${-pad} ${vb} ${vb}">
  ${background ? `<rect x="${-pad}" y="${-pad}" width="${vb}" height="${vb}" fill="${C.paper}"/>` : ''}
  <g transform="rotate(-6 32 32)">
    <rect x="11" y="11" width="47" height="47" fill="${C.ink}"/>
    <rect x="4" y="4" width="47" height="47" fill="${C.white}" stroke="${C.ink}" stroke-width="4"/>
    <path d="${highlighter(x, baseline, bb.width * fontSize, fontSize)}" fill="${C.highlight}"/>
    <path d="${glyphs.d}" fill="${C.ink}"/>
  </g>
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
function ogSvg() {
  const W = 1200;
  const H = 630;
  const left = 80;

  let grid = '';
  for (let x = 0; x <= W; x += 28) grid += `M${x} 0V${H}`;
  for (let y = 0; y <= H; y += 28) grid += `M0 ${y}H${W}`;

  const hello = text(caveat, 'szia, hi, hoi', left + 4, 118, 46);
  const nameSize = 168;
  const line1 = text(franklin800, 'Balabás', left - 6, 270, nameSize, -0.03);
  const line2 = text(franklin800, 'Bence', left - 6, 420, nameSize, -0.03);
  const intro = text(franklin400, 'Industrial Engineering at TU/e. Building stuff on the side.', left, 530, 32);

  // Cutout card on the right with the domain.
  const card = { x: 790, y: 150, w: 330, h: 150 };
  const domain = text(franklin800, 'balabas.be', 0, 0, 1, -0.02);
  const domainSize = 250 / domain.width;
  const domainPath = text(
    franklin800,
    'balabas.be',
    card.x + (card.w - 250) / 2,
    card.y + card.h / 2 + domainSize * 0.36,
    domainSize,
    -0.02,
  );
  // Caveat has no "→" glyph, so the arrow is drawn as a marker stroke instead.
  const pun = text(caveat, 'Balabás Be(nce)', 812, 372, 42);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${C.paper}"/>
  <path d="${grid}" stroke="${C.grid}" stroke-width="1.5"/>

  <path d="${hello.d}" fill="${C.marker}" transform="rotate(-2 ${left} 110)"/>
  <path d="${line1.d}" fill="${C.ink}"/>
  <path d="${highlighter(left - 6, 420, line2.width, nameSize)}" fill="${C.highlight}"/>
  <path d="${line2.d}" fill="${C.ink}"/>
  <path d="${intro.d}" fill="${C.ink}"/>

  <g transform="rotate(4 ${card.x + card.w / 2} ${card.y + card.h / 2})">
    <rect x="${card.x + 14}" y="${card.y + 14}" width="${card.w}" height="${card.h}" fill="${C.ink}"/>
    <rect x="${card.x}" y="${card.y}" width="${card.w}" height="${card.h}" fill="${C.white}" stroke="${C.ink}" stroke-width="5"/>
    <path d="${domainPath.d}" fill="${C.ink}"/>
  </g>

  <path d="${pun.d}" fill="${C.marker}" transform="rotate(-3 812 372)"/>
  <g fill="none" stroke="${C.marker}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M620 452 C720 470 840 450 900 400"/>
    <path d="M878 398 L902 397 L896 421"/>
    <path d="M1066 362 C1092 352 1100 338 1096 318"/>
    <path d="M1084 330 L1096 316 L1108 332"/>
  </g>
</svg>`;
}

await sharp(Buffer.from(ogSvg())).png({ compressionLevel: 9 }).toFile(out('og.png'));

console.log('Wrote favicon.svg, favicon.ico, apple-touch-icon.png, og.png to /public');
