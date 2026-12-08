// Preserve the complete tracked/untracked implementation without creating a commit.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
if (process.argv[2] === '--verify') {
    const folder = path.resolve(process.argv[3]);
    const manifest = JSON.parse(fs.readFileSync(path.join(folder, 'checkpoint.json')));
    for (const [file, expected] of Object.entries(manifest.hashes))
        assert.equal(hash(path.join(folder, 'files', file)), expected, file);
    console.log('PASS:', Object.keys(manifest.hashes).length, 'checkpoint file hashes;', folder);
} else {
    const label = process.argv[2];
    if (!/^[a-z0-9-]+$/.test(label || '')) throw Error('Supply a checkpoint label.');
    const folder = path.resolve('.local-review/checkpoints', label);
    if (fs.existsSync(folder)) throw Error('Checkpoint exists; choose another label.');
    const git = args => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
    const hashes = {};
    const files = [...new Set(git(['ls-files', '-z', '--cached', '--others', '--exclude-standard']).split('\0').filter(Boolean))];
    for (const file of files) {
        if (!fs.existsSync(file)) continue;
        const target = path.join(folder, 'files', file);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(file, target);
        hashes[file.replaceAll('\\', '/')] = hash(file);
        assert.equal(hash(target), hash(file), file + ' copy');
    }
    fs.writeFileSync(path.join(folder, 'checkpoint.json'), JSON.stringify({
        created: new Date().toISOString(), head: git(['rev-parse', 'HEAD']).trim(),
        branch: git(['branch', '--show-current']).trim(), hashes
    }, null, 2));
    fs.writeFileSync(path.join(folder, 'working-tree.patch'), git(['diff', '--binary', 'HEAD']));
    fs.writeFileSync(path.join(folder, 'status.txt'), git(['status', '--short']));
    fs.writeFileSync(path.join(folder, 'RECOVER.txt'),
        'This checkpoint contains all existing tracked and non-ignored untracked files, including artwork, audio, docs and tools.\n' +
        'It does not alter Git history or contain .git, ignored local-review inputs, or browser saves.\n' +
        'Verify: node tools/checkpoint.mjs --verify "' + folder + '"\n' +
        'Play the checkpoint: open files/index.html directly.\n' +
        'To recover: first preserve newer work, then copy the desired files from files/ back to the same relative paths in the repository.\n' +
        'For an exact independent recovery, copy files/ to an empty folder. Do not overwrite newer work without reviewing it.\n');
    console.log('Verified checkpoint:', folder, '(' + Object.keys(hashes).length + ' files)');
}
