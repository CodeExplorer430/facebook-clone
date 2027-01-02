/**
 * v4.0 Section 6 Source File Size Gate.
 * Fails if any handwritten first-party source file exceeds 500 physical lines;
 * warns if any exceeds 400 physical lines.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_EXTS = new Set(['.html', '.css', '.js', '.mjs']);
const IGNORE_DIRS = new Set(['.git', 'node_modules', '_site', 'test-results', 'playwright-report']);
const VENDOR_EXCEPTIONS = new Set(['css/normalize.css']);

const WARN_LIMIT = 400;
const HARD_LIMIT = 500;

async function collectFiles(dir, relBase = '') {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const out = [];
    for (const entry of entries) {
        if (IGNORE_DIRS.has(entry.name)) continue;
        const abs = path.join(dir, entry.name);
        const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
            out.push(...(await collectFiles(abs, rel)));
        } else if (SOURCE_EXTS.has(path.extname(entry.name).toLowerCase())) {
            out.push({ abs, rel });
        }
    }
    return out;
}

const files = await collectFiles(ROOT_DIR);
const warnings = [];
const failures = [];

for (const file of files.sort((a, b) => a.rel.localeCompare(b.rel))) {
    if (VENDOR_EXCEPTIONS.has(file.rel)) continue;
    const content = await fs.readFile(file.abs, 'utf8');
    const lines = content.length === 0 ? 0 : content.replace(/\r?\n$/, '').split(/\r?\n/).length;
    if (lines > HARD_LIMIT) {
        failures.push(`${file.rel}: ${lines} lines (limit ${HARD_LIMIT})`);
    } else if (lines > WARN_LIMIT) {
        warnings.push(`${file.rel}: ${lines} lines (warn > ${WARN_LIMIT})`);
    }
}

console.log(`[check:sizes] Inspected ${files.length} source files (vendor exceptions: ${VENDOR_EXCEPTIONS.size}).`);

if (warnings.length) {
    console.error(`[check:sizes] WARNINGS (${warnings.length}):`);
    for (const w of warnings) console.error(`  - ${w}`);
}

if (failures.length) {
    console.error(`[check:sizes] FAILURES (${failures.length}):`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
}

if (warnings.length) {
    process.exit(1);
}

console.log('[check:sizes] PASS — 0 failures, 0 warnings.');
