import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = ['deployment/Code.gs', 'deployment/Index.html', 'preview/index.html', 'START-HERE.html'];
for (const file of files) {
  const text = fs.readFileSync(path.join(root, file), 'utf8');
  if (file.endsWith('.gs')) new vm.Script(text, { filename: file });
  else {
    let count = 0;
    for (const match of text.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script\s*>/gi)) {
      new vm.Script(match[1], { filename: `${file}:script${++count}` });
    }
    if (!count) throw new Error('No scripts found in ' + file);
    if (!text.includes('lang="ko"')) throw new Error('Korean lang missing in ' + file);
  }
  console.log('Syntax OK:', file);
}
const live = fs.readFileSync(path.join(root, 'deployment/Index.html'), 'utf8');
if (live.includes('window.__PREVIEW_RAW__ =')) throw new Error('Live bundle must not embed the preview source snapshot.');
if (/<!-- (STYLES|CORE|DATA|GLASS|APP) -->/.test(live)) throw new Error('Unresolved template markers.');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'deployment/appsscript.json'), 'utf8'));
if (manifest.webapp.executeAs !== 'USER_ACCESSING' || manifest.webapp.access !== 'MYSELF') throw new Error('Unexpected identity settings.');
if (manifest.oauthScopes.length !== 1 || manifest.oauthScopes[0] !== 'https://www.googleapis.com/auth/drive.file') throw new Error('Expected a single file-level OAuth scope.');
if (manifest.timeZone !== 'Asia/Seoul') throw new Error('Unexpected timezone.');
console.log('Bundle and manifest checks passed.');
const guide = fs.readFileSync(path.join(root, 'START-HERE.html'), 'utf8');
const decode = text => text.replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
const names = ['Code.gs', 'Index.html', 'appsscript.json'];
for (let i = 0; i < names.length; i++) {
  const match = guide.match(new RegExp('<textarea id="code-' + i + '"[^>]*>([\\s\\S]*?)</textarea>'));
  if (!match || decode(match[1]) !== fs.readFileSync(path.join(root, 'deployment', names[i]), 'utf8')) throw new Error('Guide copy content differs from deployment/' + names[i]);
}
console.log('All three copyable deployment files match the originals.');

const install = path.join(root, 'install');
const launcherManifest = JSON.parse(fs.readFileSync(path.join(install, 'manifest.webmanifest'), 'utf8'));
if (launcherManifest.scope !== './' || launcherManifest.start_url !== './?source=app' || launcherManifest.display !== 'standalone') {
  throw new Error('Unexpected launcher scope or startup mode.');
}
for (const size of [192, 512]) {
  const icon = launcherManifest.icons.find(item => item.sizes === `${size}x${size}` && item.purpose === 'any');
  if (!icon) throw new Error(`Missing ${size}px launcher icon.`);
  const png = fs.readFileSync(path.join(install, icon.src));
  if (png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' || png.readUInt32BE(16) !== size || png.readUInt32BE(20) !== size) {
    throw new Error(`Incorrect size or format for ${icon.src}.`);
  }
}
for (const file of ['launcher.js', 'sw.js']) {
  new vm.Script(fs.readFileSync(path.join(install, file), 'utf8'), {filename: `install/${file}`});
}
console.log('Launcher manifest, icons, and JavaScript checks passed.');
