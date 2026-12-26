// Renders the four stills of the hero painting (warm/cool, wide/phone) that
// show before the live paint loads. Run it after changing the hero composition.
//
//   npm run build && npm run preview        in one terminal
//   npm i --no-save playwright && npx playwright install chromium   once
//   npm run stills                          in another
//
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import sharp from 'sharp';

const { chromium } = createRequire(import.meta.url)('playwright');
const site = process.env.SITE ?? 'http://localhost:4321';
const out = (name) => fileURLToPath(new URL(`../src/assets/paint/${name}.webp`, import.meta.url));

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const [suffix, width, height, scale] of [['', 1440, 900, 1], ['-phone', 390, 844, 1.5]]) {
  for (const mood of ['warm', 'cool']) {
    // reduced motion freezes the painting at a fixed moment, so the stills are repeatable
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: 'reduce', colorScheme: mood === 'cool' ? 'dark' : 'light' });
    await page.goto(site);
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(5, 5); // wakes the paint
    await page.waitForSelector('html.is-painted', { timeout: 60_000 });
    await page.waitForTimeout(500);
    const png = await page.evaluate(() => document.querySelector('.paint--fixed').toDataURL('image/png'));
    const file = await sharp(Buffer.from(png.split(',')[1], 'base64')).flatten({ background: '#060606' }).webp({ quality: 62, effort: 6 }).toBuffer();
    await writeFile(out(`hero-${mood}${suffix}`), file);
    console.log(`hero-${mood}${suffix}.webp`, Math.round(file.length / 1024), 'KB');
    await page.close();
  }
}
await browser.close();
