// Immutable local playtest snapshots preserve uncommitted work between passes.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
const label = process.argv[2];
if (!/^[a-z0-9-]+$/.test(label || '')) throw Error('Supply a snapshot label.');
const destination = path.resolve('.local-review/counterbalance-assistance', label);
if (fs.existsSync(destination)) throw Error('Snapshot already exists: ' + destination);
fs.mkdirSync(destination, { recursive: true });
for (const file of ['index.html', 'README.md', 'js', 'css', 'assets'])
    fs.cpSync(file, path.join(destination, file), { recursive: true });
const hashes = {};
function inventory(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) inventory(file);
        else hashes[path.relative(destination, file).replaceAll('\\', '/')] = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    }
}
inventory(destination);
fs.writeFileSync(path.join(destination, 'hashes.json'), JSON.stringify(hashes, null, 2));
console.log(destination);
