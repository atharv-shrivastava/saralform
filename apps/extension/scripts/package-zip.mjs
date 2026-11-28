import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PKG_PATH = path.join(ROOT, 'package.json');
const OUT_DIR = path.join(ROOT, 'dist-zip');

function addDirToZip(zip, dirPath, baseDir) {
  const entries = fs
    .readdirSync(dirPath, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      addDirToZip(zip, fullPath, baseDir);
    } else {
      const content = fs.readFileSync(fullPath);
      // Fixed timestamp for reproducible ZIP builds
      zip.file(relPath, content, { date: new Date('2026-11-29T00:00:00Z') });
    }
  }
}

async function runPackage() {
  if (!fs.existsSync(DIST)) {
    throw new Error('dist/ does not exist. Run build before packaging.');
  }
  const pkg = JSON.parse(fs.readFileSync(PKG_PATH, 'utf8'));
  const zipName = `formsaathi-extension-v${pkg.version}.zip`;
  const zipPath = path.join(OUT_DIR, zipName);

  const zip = new JSZip();
  addDirToZip(zip, DIST, DIST);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
  fs.writeFileSync(zipPath, buffer);
  console.log(`Packaged extension ZIP: ${zipPath} (${buffer.length} bytes)`);
}

runPackage().catch((err) => {
  console.error(err);
  process.exit(1);
});
