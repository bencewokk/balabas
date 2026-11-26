// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://balabas.be',
  devToolbar: { enabled: false },
  // Inline the (small) CSS so it doesn't block first paint.
  build: { inlineStylesheets: 'always' },
});
