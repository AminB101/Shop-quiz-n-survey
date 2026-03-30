/**
 * Vercel Function: Quiz & Survey Translations
 * Returns localised strings for the quiz/survey embed widget.
 * Usage: GET /api/quiz-translations?locale=es
 */
const path = require('path');
const fs = require('fs');

const SUPPORTED_LOCALES = ['en', 'es', 'fr', 'de', 'it', 'pt', 'nl'];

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

    // Normalise locale: "es-ES" → "es", "ES" → "es"
    const rawLocale = (req.query.locale || 'en').toLowerCase().split(/[-_]/)[0];
    const locale = SUPPORTED_LOCALES.includes(rawLocale) ? rawLocale : 'en';

    try {
        const filePath = path.join(process.cwd(), 'locales', `${locale}.json`);
        const content = fs.readFileSync(filePath, 'utf8');
        const translations = JSON.parse(content);

        // Cache for 1 hour in CDN / browser
        res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.status(200).json(translations);
    } catch (err) {
        // Fallback to English if locale file is somehow missing
        try {
            const fallbackPath = path.join(process.cwd(), 'locales', 'en.json');
            const content = fs.readFileSync(fallbackPath, 'utf8');
            return res.status(200).json(JSON.parse(content));
        } catch (e) {
            return res.status(500).json({ error: 'Translations unavailable' });
        }
    }
}
