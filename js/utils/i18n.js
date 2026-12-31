/**
 * Lightweight zero-dependency i18n helper (EN, FIL, ES, FR) with safe fallback & interpolation.
 */

import { EN_FIL_MESSAGES } from './i18nEnFil.js';
import { ES_FR_MESSAGES } from './i18nEsFr.js';

export const MESSAGES = { ...EN_FIL_MESSAGES, ...ES_FR_MESSAGES };

export const SUPPORTED_LOCALES = [
    { code: 'en', label: 'English (US)' },
    { code: 'fil', label: 'Filipino' },
    { code: 'es', label: 'Español' },
    { code: 'fr', label: 'Français (France)' },
];

export function isValidLocale(code) {
    return Object.prototype.hasOwnProperty.call(MESSAGES, code);
}

export function mapLangLabelToLocale(label) {
    const clean = String(label || '').toLowerCase();
    if (clean.startsWith('filipino')) return 'fil';
    if (clean.startsWith('español') || clean.startsWith('espanol')) return 'es';
    if (clean.startsWith('français') || clean.startsWith('francais')) return 'fr';
    if (clean.startsWith('english')) return 'en';
    return null;
}

export function t(key, vars = {}, locale = 'en') {
    const dict = isValidLocale(locale) ? MESSAGES[locale] : MESSAGES.en;
    const hasLocal = Object.prototype.hasOwnProperty.call(dict, key);
    const hasEn = Object.prototype.hasOwnProperty.call(MESSAGES.en, key);
    let str = hasLocal ? dict[key] : (hasEn ? MESSAGES.en[key] : String(key));
    for (const [k, v] of Object.entries(vars || {})) {
        str = str.replaceAll(`{${k}}`, String(v));
    }
    return str;
}
