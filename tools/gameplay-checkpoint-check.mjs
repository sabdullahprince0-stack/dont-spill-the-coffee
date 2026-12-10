// Portable verification of the manually approved game. Historical comparison
// snapshots and generated browser captures are deliberately not needed here.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const manifestFile = process.argv[2] || 'docs/stable-gameplay-manifest.json';
const manifest = JSON.parse(fs.readFileSync(path.join(root, manifestFile)));
for (const [file, expected] of Object.entries(manifest.files)) {
    const bytes = fs.readFileSync(path.join(root, file));
    const input = expected.encoding === 'text-lf' ? Buffer.from(bytes.toString('utf8').replaceAll('\r\n', '\n')) : bytes;
    assert.equal(createHash('sha256').update(input).digest('hex'), expected.sha256, 'approved contents: ' + file);
}
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    assert.ok(!/^(?:[a-z]+:|\/)/i.test(match[1]), 'local relative entry path');
    assert.ok(fs.existsSync(path.join(root, match[1])), 'entry file exists: ' + match[1]);
}
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
assert.equal(scripts.at(-1), 'js/main.js', 'entry point loads last');
assert.equal(/type="module"/.test(html), false, 'classic offline-compatible scripts');
const audio = JSON.parse(fs.readFileSync(path.join(root, 'assets/audio/jeepney/manifest.json')));
for (const clip of audio.assets) {
    const wrapper = fs.readFileSync(path.join(root, clip.file), 'utf8');
    const bytes = Buffer.from(wrapper.match(/= "([A-Za-z0-9+/=]+)";/)[1], 'base64');
    assert.equal(bytes.length, clip.bytes, 'audio byte count');
    assert.equal(bytes.toString('ascii', 0, 4), 'OggS', 'prepared Ogg header');
    assert.equal(createHash('sha256').update(bytes).digest('hex'), clip.sha256, 'licensed recording intact');
}
console.log('PASS:', Object.keys(manifest.files).length, 'approved game/asset files, local entry paths and both licensed audio payloads. No review snapshots required.');
