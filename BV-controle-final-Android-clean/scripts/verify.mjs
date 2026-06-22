import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const html = fs.readFileSync(path.join(root, 'www/index.html'), 'utf8');
const sources = fs.readdirSync(path.join(root, 'src'))
  .filter(file => file.endsWith('.js'))
  .map(file => fs.readFileSync(path.join(root, 'src', file), 'utf8'))
  .join('\n');

const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(match => match[1]));
const referenced = new Set([...sources.matchAll(/\$\(['"]#([^'"]+)['"]\)/g)].map(match => match[1]));
const missing = [...referenced].filter(id => !ids.has(id));
if (missing.length) {
  console.error(`Éléments HTML manquants : ${missing.join(', ')}`);
  process.exit(1);
}

const forbidden = ['openScanBtn', 'scanInput', 'mode Scan', 'document detection'];
const forbiddenFound = forbidden.filter(term => sources.includes(term) || html.includes(term));
if (forbiddenFound.length) {
  console.error(`Références Scan résiduelles : ${forbiddenFound.join(', ')}`);
  process.exit(1);
}

const manifest = fs.readFileSync(path.join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
if (!manifest.includes('android.permission.CAMERA')) {
  console.error('Permission CAMERA absente du manifeste Android.');
  process.exit(1);
}

console.log(`Vérification réussie : ${referenced.size} éléments d’interface, Photo uniquement, permission caméra présente.`);
