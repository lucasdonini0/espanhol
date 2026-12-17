// Copies the web app into www/ (used by the Android build).
import { cpSync, rmSync, mkdirSync } from 'node:fs';
rmSync('www', { recursive: true, force: true });
mkdirSync('www');
for (const f of ['index.html', 'manifest.webmanifest', 'css', 'js', 'icons']) cpSync(f, `www/${f}`, { recursive: true });
console.log('web files copied to www/');
