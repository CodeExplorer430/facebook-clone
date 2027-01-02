/**
 * Static hygiene, CSP/XSS safety, relative-path (GitHub Pages), syntax, and asset existence gate.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IGNORE_DIRS = new Set(['.git', 'node_modules', '_site', 'test-results', 'playwright-report']);

async function walk(dir, relBase = '') {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const out = [];
    for (const entry of entries) {
        if (IGNORE_DIRS.has(entry.name)) continue;
        const abs = path.join(dir, entry.name);
        const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
        if (entry.isDirectory()) out.push(...(await walk(abs, rel)));
        else out.push({ abs, rel });
    }
    return out;
}

const files = await walk(ROOT_DIR);
const errors = [];
const referencedAssets = new Set();
const swAssets = new Set();
const allJsModules = [];
const allCssFiles = [];
const allImageAssets = [];

for (const file of files) {
    const ext = path.extname(file.rel).toLowerCase();
    const content = ['.html', '.css', '.js', '.mjs'].includes(ext)
        ? await fs.readFile(file.abs, 'utf8')
        : '';

    if (ext === '.js' || ext === '.mjs') {
        try {
            execFileSync(process.execPath, ['--check', file.abs], { stdio: 'pipe' });
        } catch (err) {
            errors.push(`Syntax error in ${file.rel}: ${err.stderr?.toString() || err.message}`);
        }
    }

    if (ext === '.html') {
        const scriptMatches = Array.from(content.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi));
        const scriptOpenCount = (content.match(/<script\b/gi) || []).length;
        if (scriptOpenCount !== scriptMatches.length || scriptMatches.some((m) => m[1].trim().length > 0)) {
            errors.push(`${file.rel}: inline <script> body forbidden`);
        }
        if (/<[^>]*[\s/]on[a-z]+\s*=/i.test(content)) {
            errors.push(`${file.rel}: inline on* event handler forbidden`);
        }
        if (/<(?:script|link|img|iframe|video|audio|source|object|embed)\b[^>]*\b(?:href|src|srcset|poster|data)\s*=\s*["']?(?:https?:)?\/\//i.test(content)) {
            errors.push(`${file.rel}: external CDN or protocol-relative resource href/src forbidden`);
        }
        if (/autocomplete\s*=\s*["']?(?:username|current-password|new-password)["']?/i.test(content)) {
            errors.push(`${file.rel}: browser credential autofill attributes forbidden in demo shell`);
        }
        if (/\b(?:href|src|srcset|poster|data|action)\s*=\s*["']?(?:\/(?!\/)|(?:images|css|js)\/|home\.html|index\.html|404\.html|sw\.js|manifest\.webmanifest)/i.test(content)) {
            errors.push(`${file.rel}: root-absolute or unprefixed local path breaks GitHub Pages subpath hosting (must use ./...)`);
        }
        for (const match of content.matchAll(/(?:href|src)\s*=\s*["'](\.\/[^"'#?]+)["']/g)) {
            referencedAssets.add(match[1]);
        }
    }

    if (file.rel === 'sw.js') {
        if (/\beval\s*\(|new\s+Function\s*\(/.test(content)) {
            errors.push('sw.js: eval / new Function forbidden');
        }
        if (/\.innerHTML\b|\.outerHTML\b|\.insertAdjacentHTML\s*\(|document\.writeln?\s*\(/.test(content)) {
            errors.push('sw.js: unsafe HTML sink forbidden');
        }
        if (/['"`]\/(?:images|css|js|home\.html|index\.html|404\.html|sw\.js|manifest\.webmanifest)\b/.test(content)) {
            errors.push('sw.js: root-absolute asset/page path forbidden (must be relative ./...)');
        }
        const block = content.match(/const\s+CORE_ASSETS\s*=\s*\[([\s\S]*?)\];/);
        if (!block) {
            errors.push('sw.js: missing CORE_ASSETS array');
        } else {
            for (const match of block[1].matchAll(/['"]([^'"]+)['"]/g)) {
                const entry = match[1];
                if (!entry.startsWith('./')) {
                    errors.push(`sw.js: CORE_ASSETS entry must be relative (./...): ${entry}`);
                } else if (entry !== './') {
                    referencedAssets.add(entry);
                    swAssets.add(entry);
                }
            }
        }
    }

    if (file.rel === 'manifest.webmanifest') {
        try {
            const manifest = JSON.parse(await fs.readFile(file.abs, 'utf8'));
            if (typeof manifest.start_url !== 'string' || !manifest.start_url.startsWith('./')) {
                errors.push(`manifest.webmanifest: start_url must be relative: ${manifest.start_url}`);
            }
            if (typeof manifest.scope !== 'string' || !manifest.scope.startsWith('./')) {
                errors.push(`manifest.webmanifest: scope must be relative: ${manifest.scope}`);
            }
            for (const icon of manifest.icons || []) {
                if (typeof icon?.src === 'string' && icon.src.startsWith('./')) {
                    referencedAssets.add(icon.src);
                } else {
                    errors.push(`manifest.webmanifest: icon src must be relative: ${icon?.src}`);
                }
            }
        } catch (err) {
            errors.push(`manifest.webmanifest: invalid JSON (${err.message})`);
        }
    }

    if (file.rel.startsWith('images/') && ['.jpg', '.jpeg', '.png', '.webp', '.svg', '.gif'].includes(ext) && file.rel !== 'images/og-preview.jpg') {
        allImageAssets.push(`./${file.rel}`);
    }

    if (file.rel.startsWith('css/') && ext === '.css') {
        allCssFiles.push(`./${file.rel}`);
    }

    if (file.rel.startsWith('js/') && ext === '.js') {
        allJsModules.push(`./${file.rel}`);
        if (/\beval\s*\(|new\s+Function\s*\(/.test(content)) {
            errors.push(`${file.rel}: eval / new Function forbidden`);
        }
        if (/\.innerHTML\b|\.outerHTML\b|\.insertAdjacentHTML\s*\(|document\.writeln?\s*\(/.test(content)) {
            errors.push(`${file.rel}: unsafe innerHTML / outerHTML / insertAdjacentHTML / document.write forbidden`);
        }
        for (const match of content.matchAll(/['"`](\.\/images\/[^'"`${}]+)['"`]/g)) {
            referencedAssets.add(match[1]);
        }
        if (/['"`](?:\/(?:images|css|js|home\.html|index\.html|404\.html|sw\.js|manifest\.webmanifest)\b|(?:images|css|js)\/[^'"`]+|\.\.\/images\/|(?:home|index|404)\.html|sw\.js|manifest\.webmanifest)|(?:location\.(?:href\s*=|assign\s*\(|replace\s*\()|register\s*\(|fetch\s*\()\s*['"`]\//.test(content)) {
            errors.push(`${file.rel}: root-absolute or unprefixed local asset/page path forbidden (must be relative ./...)`);
        }
    }

    if (ext === '.css' && file.rel !== 'css/normalize.css') {
        if (/outline:\s*1px\s+solid\s+red/i.test(content)) {
            errors.push(`${file.rel}: leftover debug outline found`);
        }
        if (/Font Awesome/i.test(content)) {
            errors.push(`${file.rel}: legacy Font Awesome reference found`);
        }
        if (/@import\s+/i.test(content) || /url\(\s*["']?(?:https?:)?\/\//i.test(content)) {
            errors.push(`${file.rel}: external CSS @import or CDN url() forbidden`);
        }
        if (/url\(\s*["']?\/(?!\/)/i.test(content)) {
            errors.push(`${file.rel}: root-absolute url(/...) forbidden (must be relative)`);
        }
        for (const match of content.matchAll(/url\(\s*["']?(\.\.?\/[^"')]+)["']?\s*\)/gi)) {
            const resolved = path.relative(ROOT_DIR, path.resolve(path.dirname(file.abs), match[1]));
            referencedAssets.add(`./${resolved.replace(/\\/g, '/')}`);
        }
    }
}

for (const htmlShell of ['./index.html', './home.html', './404.html', './manifest.webmanifest']) {
    if (!swAssets.has(htmlShell)) {
        errors.push(`sw.js: core shell/manifest missing from CORE_ASSETS offline precache: ${htmlShell}`);
    }
}

for (const jsMod of allJsModules) {
    if (!swAssets.has(jsMod)) {
        errors.push(`sw.js: JS module missing from CORE_ASSETS offline precache: ${jsMod}`);
    }
}
for (const cssFile of allCssFiles) {
    if (!swAssets.has(cssFile)) {
        errors.push(`sw.js: CSS file missing from CORE_ASSETS offline precache: ${cssFile}`);
    }
}
for (const imgAsset of allImageAssets) {
    if (!swAssets.has(imgAsset)) {
        errors.push(`sw.js: image asset missing from CORE_ASSETS offline precache: ${imgAsset}`);
    }
}

for (const asset of referencedAssets) {
    const absAsset = path.resolve(ROOT_DIR, asset);
    try {
        await fs.access(absAsset);
    } catch {
        errors.push(`Missing referenced local asset: ${asset}`);
    }
}

// Check total image footprint budget (< 2.5 MB across all unique vendored image assets)
let imageBytes = 0;
for (const file of files) {
    const imgExt = path.extname(file.rel).toLowerCase();
    if (file.rel.startsWith('images/') && ['.jpg', '.jpeg', '.png', '.webp', '.svg', '.gif'].includes(imgExt)) {
        const stat = await fs.stat(file.abs);
        imageBytes += stat.size;
    }
}
const MAX_IMAGE_BYTES = 2.5 * 1024 * 1024;
if (imageBytes > MAX_IMAGE_BYTES) {
    errors.push(`Image directory size ${(imageBytes / 1024 / 1024).toFixed(2)} MB exceeds 2.50 MB budget`);
}

if (errors.length) {
    console.error(`[check:static] FAIL (${errors.length} issues):`);
    for (const issue of errors) console.error(`  - ${issue}`);
    process.exit(1);
}

console.log(
    `[check:static] PASS — syntax, CSP/XSS hygiene, relative paths, ${referencedAssets.size} local assets, and ${(imageBytes / 1024).toFixed(0)} KB image budget verified.`
);
