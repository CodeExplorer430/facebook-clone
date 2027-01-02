/**
 * Zero-dependency local HTTP static server with strict CSP and optional base-path prefix
 * (supports testing GitHub Pages /facebook-clone/ subpath locally).
 */

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
};

const CSP_HEADER = [
    "default-src 'self'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: data:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self'",
    "worker-src 'self'",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
].join('; ');

export async function startServer({ port = 4173, host = '127.0.0.1', basePath = '' } = {}) {
    const stripped = String(basePath || '').replace(/^\/+|\/+$/g, '');
    const normalizedBase = stripped ? `/${stripped}` : '';

    const server = http.createServer(async (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
            res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, HEAD' });
            res.end('Method Not Allowed');
            return;
        }
        try {
            const urlObj = new URL(req.url || '/', `http://${host}`);
            let reqPath = decodeURIComponent(urlObj.pathname);

            if (normalizedBase) {
                if (reqPath === normalizedBase) {
                    res.writeHead(302, { Location: `${normalizedBase}/index.html` });
                    res.end();
                    return;
                }
                if (!reqPath.startsWith(`${normalizedBase}/`)) {
                    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                    res.end(req.method === 'HEAD' ? undefined : 'Not Found');
                    return;
                }
                reqPath = reqPath.slice(normalizedBase.length);
            }

            if (reqPath === '/' || reqPath === '') reqPath = '/index.html';
            if (reqPath.includes('\\') || reqPath.includes('\0')) {
                res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end(req.method === 'HEAD' ? undefined : 'Forbidden');
                return;
            }

            const cleanSegments = reqPath.split('/').filter(Boolean);
            const blockedTop = new Set([
                'scripts', 'tests', 'node_modules', 'specs', 'docs',
                'package.json', 'package-lock.json', 'agents.md', 'readme.md',
                'changelog.md', 'plans.md', 'security.md', 'contributing.md', 'license',
            ]);
            if (cleanSegments.some((seg) => seg.startsWith('.')) || blockedTop.has((cleanSegments[0] || '').toLowerCase())) {
                res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end(req.method === 'HEAD' ? undefined : 'Forbidden');
                return;
            }

            const resolved = path.resolve(ROOT_DIR, `.${reqPath}`);
            if (resolved !== ROOT_DIR && !resolved.startsWith(ROOT_DIR + path.sep)) {
                res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end(req.method === 'HEAD' ? undefined : 'Forbidden');
                return;
            }

            const stat = await fs.stat(resolved);
            if (!stat.isFile()) {
                throw new Error('Not a file');
            }

            const ext = path.extname(resolved).toLowerCase();
            const content = await fs.readFile(resolved);
            res.writeHead(200, {
                'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
                'Content-Length': String(content.length),
                'X-Content-Type-Options': 'nosniff',
                'Referrer-Policy': 'no-referrer',
                'Content-Security-Policy': CSP_HEADER,
                'Cache-Control': 'no-store',
            });
            res.end(req.method === 'HEAD' ? undefined : content);
        } catch {
            try {
                const fallback404 = await fs.readFile(path.join(ROOT_DIR, '404.html'));
                res.writeHead(404, {
                    'Content-Type': 'text/html; charset=utf-8',
                    'Content-Length': String(fallback404.length),
                    'X-Content-Type-Options': 'nosniff',
                    'Referrer-Policy': 'no-referrer',
                    'Content-Security-Policy': CSP_HEADER,
                });
                res.end(req.method === 'HEAD' ? undefined : fallback404);
            } catch {
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end(req.method === 'HEAD' ? undefined : 'Not Found');
            }
        }
    });

    await new Promise((resolve) => server.listen(port, host, resolve));
    const address = server.address();
    const actualPort = typeof address === 'object' && address ? address.port : port;
    return {
        server,
        url: `http://${host}:${actualPort}${normalizedBase}`,
        close: () => new Promise((resolve) => server.close(resolve)),
    };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const portArgIdx = process.argv.indexOf('--port');
    const baseArgIdx = process.argv.indexOf('--base-path');
    const port = portArgIdx >= 0 ? Number(process.argv[portArgIdx + 1]) : 4173;
    const basePath = baseArgIdx >= 0 ? process.argv[baseArgIdx + 1] : '';

    const instance = await startServer({ port, basePath });
    console.log(`Serving facebook-clone at ${instance.url}/index.html`);

    const shutdown = async () => {
        await instance.close();
        process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
}
