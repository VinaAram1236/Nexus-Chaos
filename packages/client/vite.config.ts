import { defineConfig } from 'vite';

export default defineConfig({
  base: '/Nexus-Chaos/',
  server: {
    host: '0.0.0.0',
    port: 5173,
    open: true
  },
  build: {
    outDir: 'dist'
  }
});
