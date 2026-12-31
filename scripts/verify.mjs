/**
 * Authoritative local verification entrypoint (Gate B1).
 * Executes fast-to-slow checks sequentially with zero-warning discipline.
 */

import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const unitTests = fs.readdirSync(path.join(ROOT_DIR, 'tests/unit'))
    .filter((name) => name.endsWith('.test.mjs'))
    .sort()
    .map((name) => `tests/unit/${name}`);

const STEPS = [
    { name: 'check:sizes', args: ['scripts/check-file-sizes.mjs'] },
    { name: 'check:static', args: ['scripts/check-static.mjs'] },
    { name: 'test:unit', args: ['--test', ...unitTests] },
    { name: 'test:e2e', args: ['tests/e2e/run-e2e.mjs'] },
];

const started = Date.now();
for (const step of STEPS) {
    console.log(`\n=== Running ${step.name} ===`);
    const result = spawnSync(process.execPath, step.args, {
        cwd: ROOT_DIR,
        stdio: 'inherit',
        env: process.env,
    });
    if (result.status !== 0) {
        console.error(`\n[verify] FAILED at step "${step.name}" (exit ${result.status ?? 1}).`);
        process.exit(result.status ?? 1);
    }
}

const elapsedSec = ((Date.now() - started) / 1000).toFixed(2);
console.log(`\n[verify] ALL GATES PASSED in ${elapsedSec}s (0 errors, 0 warnings).`);
