import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://thayercraft.pages.dev',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
});
