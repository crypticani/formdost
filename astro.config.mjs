import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';

export default defineConfig({
  site: 'https://formdost.crypticani.dev',
  output: 'static',
  integrations: [tailwind()],
});
