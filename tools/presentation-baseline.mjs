// Isolate story/layout changes from the two separately approved changes.
// The published minimap checkpoint remains the immutable physics/art oracle.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {makeGame, root} from './refactor-check.mjs';

export const presentationRef = '002764b93990f001ef074cb54be20d40be8232c1';
const original = file => execFileSync('git', ['show', presentationRef + ':' + file], {cwd: root, encoding: 'utf8'}).replaceAll('\r\n', '\n');
export const approvedControls = original('js/cup-controls.js')
    .replace('    const rate = 48 * Math.PI / 180, limit = 1.05;', `    // 60% faster than the approved 48 degrees/s retention controls. Keyboard,
    // touch and forecasts all use this same rate; the combined limit stays put.
    const rate = 76.8 * Math.PI / 180, limit = 1.05;
    const centerTime = .18 / 1.6;`)
    .replace('            // Bounded speed with an exponential finish: no teleport to upright.', `            // Speed up the whole upright return, including its exponential tail.
            // Keep real angular motion so the existing liquid still reacts.`)
    .replace('dt / .18', 'dt / centerTime');
export const approvedRoutes = original('js/routes.js')
    .replace('if (i === 2) {', 'if (i === 2 || i === 5) {')
    .replace("// Keep City Traffic's original street and tint while the PNG is unavailable.", "// Keep each route's original street and tint while its PNG is unavailable.")
    .replace("art.street.src = 'assets/route02-custom.png';", "art.street.src = i === 2 ? 'assets/route02-custom.png' : 'assets/route03-custom.png';");

export function assertPresentationSources() {
    for (const [file, expected] of [['js/cup-controls.js', approvedControls], ['js/routes.js', approvedRoutes]])
        assert.equal(fs.readFileSync(root + file, 'utf8').replaceAll('\r\n', '\n'), expected, 'exact approved change: ' + file);
    const adapters = new Set(['index.html', 'js/main.js', 'js/ui.js', 'js/endings.js', 'js/render.js', 'js/cup-controls.js', 'js/routes.js']);
    const manifest = JSON.parse(fs.readFileSync(root + 'docs/presentation-manifest.json'));
    let protectedFiles = 0;
    for (const [file, spec] of Object.entries(manifest.files)) if (!adapters.has(file)) {
        const bytes = fs.readFileSync(root + file);
        const input = spec.encoding === 'text-lf' ? Buffer.from(bytes.toString('utf8').replaceAll('\r\n', '\n')) : bytes;
        assert.equal(createHash('sha256').update(input).digest('hex'), spec.sha256, 'published runtime/artwork intact: ' + file);
        protectedFiles++;
    }
    return protectedFiles;
}

export function makePresentationBaseline(options = {}) {
    const h = makeGame(false, {...options, ref: presentationRef});
    // Exact source transformations above are independently asserted, never a
    // copy of arbitrary current gameplay code into the comparison model.
    vm.runInContext(approvedControls, h.context);
    return h;
}
