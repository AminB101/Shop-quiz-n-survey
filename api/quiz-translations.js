/**
 * Vercel Function: Quiz & Survey Translations
 * Returns localised strings for the quiz/survey embed widget.
 * Usage: GET /api/quiz-translations?locale=es
 *        GET /api/quiz-translations?locale=pt-BR
 */
// Keep translations bundled with the serverless function so deployment
// never depends on reading locale JSON from the runtime filesystem.
const LOCALE_TRANSLATIONS = {
    en: require('../locales/en.default.json'),
    es: require('../locales/es.json'),
    fr: require('../locales/fr.json'),
    ar: require('../locales/ar.json'),
    he: require('../locales/he.json'),
    de: require('../locales/de.json'),
    it: require('../locales/it.json'),
    ja: require('../locales/ja.json'),
    nl: require('../locales/nl.json'),
    da: require('../locales/da.json'),
    'pt-br': require('../locales/pt-BR.json'),
    'pt-pt': require('../locales/pt-PT.json'),
    pt: require('../locales/pt-BR.json'),
};

/**
 * Resolve an incoming locale string (e.g. "pt-BR", "es-ES", "EN") to the
 * key used in LOCALE_FILE_MAP.
 */
function resolveLocale(raw) {
    if (!raw) return 'en';

    const lower = raw.toLowerCase();

    // Exact match first (handles pt-br, pt-pt, etc.)
    if (LOCALE_TRANSLATIONS[lower]) return lower;

    // Try just the base language code (e.g. "es" from "es-ES")
    const base = lower.split(/[-_]/)[0];
    if (LOCALE_TRANSLATIONS[base]) return base;

    return 'en'; // fallback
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
        const translations = LOCALE_TRANSLATIONS[localeKey] || LOCALE_TRANSLATIONS.en;

        res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('X-Resolved-Locale', localeKey);
        return res.status(200).json(translations);
    } catch (err) {
        // Fallback to English if locale file is somehow missing
        try {
            const fallback = LOCALE_TRANSLATIONS.en;
            return res.status(200).json(fallback);
        } catch (e) {
            return res.status(500).json({ error: 'Translations unavailable' });
        }
    }
}
