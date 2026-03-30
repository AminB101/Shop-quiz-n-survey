/**
 * Vercel Function: Quiz & Survey Translations
 * Returns localised strings for the quiz/survey embed widget.
 * Usage: GET /api/quiz-translations?locale=es
 *        GET /api/quiz-translations?locale=pt-BR
 */
const path = require('path');
const fs = require('fs');

// Maps a normalised locale code to its JSON filename (without .json)
const LOCALE_FILE_MAP = {
    'en':    'en.default',
    'es':    'es',
    'fr':    'fr',
    'ar':    'ar',
    'he':    'he',
    'de':    'de',
    'it':    'it',
    'ja':    'ja',
    'nl':    'nl',
    'da':    'da',
    'pt-br': 'pt-BR',
    'pt-pt': 'pt-PT',
    'pt':    'pt-BR',   // generic 'pt' defaults to Brazilian Portuguese
};

/**
 * Resolve an incoming locale string (e.g. "pt-BR", "es-ES", "EN") to the
 * key used in LOCALE_FILE_MAP.
 */
function resolveLocale(raw) {
    if (!raw) return 'en';

    const lower = raw.toLowerCase();

    // Exact match first (handles pt-br, pt-pt, etc.)
    if (LOCALE_FILE_MAP[lower]) return lower;

    // Try just the base language code (e.g. "es" from "es-ES")
    const base = lower.split(/[-_]/)[0];
    if (LOCALE_FILE_MAP[base]) return base;

    return 'en'; // fallback
}

function readLocaleFile(localeKey) {
    const filename = LOCALE_FILE_MAP[localeKey];
    const filePath = path.join(process.cwd(), 'locales', `${filename}.json`);
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

    if (req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const localeKey = resolveLocale(req.query.locale);

    try {
        const translations = readLocaleFile(localeKey);

        res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.status(200).json(translations);
    } catch (err) {
        // Fallback to English if locale file is somehow missing
        try {
            const fallback = readLocaleFile('en');
            return res.status(200).json(fallback);
        } catch (e) {
            return res.status(500).json({ error: 'Translations unavailable' });
        }
    }
}
