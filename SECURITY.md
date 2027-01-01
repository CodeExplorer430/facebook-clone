# Security Policy

## Scope

This project is a client-only static UI simulation with synthetic demo data stored exclusively in browser `localStorage` and IndexedDB (`fb_clone_media_v1`). It does not process real user accounts, credentials, or external API traffic.

## Controls Enforced

- Strict Content Security Policy (`script-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'`).
- Zero inline `<script>` blocks, zero inline `on*` event handlers, zero unsafe HTML sinks (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`), and zero external runtime CDN dependencies.
- XSS-safe DOM rendering (`textContent` for user input), ASCII control-char stripped URL protocol validation, strict image & codec-aware audio URL validation (`isSafeImageUrl()`, `isSafeAudioUrl()`), full 12-collection JSON backup sanitization, numeric Story sticker clamping, and `Object.hasOwn` prototype guards.

## Reporting a Vulnerability

If you discover a security issue (such as a DOM XSS vector or workflow permission issue), please open a private security advisory on GitHub or report it responsibly to the repository maintainer before public disclosure.
