import fs from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { build } from 'vite';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');

async function runBuild() {
  fs.rmSync(DIST, { recursive: true, force: true });

  // 1. Build popup + copy public/ (manifest.json + icons)
  await build({
    root: ROOT,
    configFile: false,
    plugins: [react()],
    publicDir: path.join(ROOT, 'public'),
    build: {
      outDir: DIST,
      emptyOutDir: true,
      sourcemap: false,
      rollupOptions: {
        input: {
          popup: path.join(ROOT, 'popup.html'),
        },
      },
    },
  });

  // 2. Build MV3 service worker (background.js) as a standalone ES bundle
  await build({
    root: ROOT,
    configFile: false,
    publicDir: false,
    build: {
      outDir: DIST,
      emptyOutDir: false,
      sourcemap: false,
      lib: {
        entry: path.join(ROOT, 'src/background/index.ts'),
        formats: ['es'],
        fileName: () => 'background.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  // 3. Build content script (content.js) as a standalone IIFE bundle
  await build({
    root: ROOT,
    configFile: false,
    publicDir: false,
    build: {
      outDir: DIST,
      emptyOutDir: false,
      sourcemap: false,
      lib: {
        entry: path.join(ROOT, 'src/content/index.ts'),
        name: 'FormSaathiContent',
        formats: ['iife'],
        fileName: () => 'content.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  // Verify no source maps exist in production output (PRD 10.1)
  const files = fs.readdirSync(DIST, { recursive: true });
  const mapFiles = files.filter((f) => String(f).endsWith('.map'));
  if (mapFiles.length > 0) {
    throw new Error(`Source maps are disallowed in extension dist/: ${mapFiles.join(', ')}`);
  }

  console.log(`Built FormSaathi extension cleanly to ${DIST}`);
}

runBuild().catch((err) => {
  console.error(err);
  process.exit(1);
});
