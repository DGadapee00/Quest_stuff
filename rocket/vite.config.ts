import { defineConfig } from 'vite';
// Relative paths, so the build works from any folder on any host.
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 900 } });
