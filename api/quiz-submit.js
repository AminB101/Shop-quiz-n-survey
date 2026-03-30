/**
 * Vercel Function: Quiz Submit Handler
 * Ported from Netlify Function
 */
const { createClient } = require('@supabase/supabase-js');

export default async function handler(req, res) {
    // Enable CORS
    res.setHeader('Access-Control-Allow-Credentials', true)
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT')
    res.setHeader(
        'Access-Control-Allow-Headers',
        'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
    )

    if (req.method === 'OPTIONS') {
        res.status(200).end()
        return
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    // Initialize Supabase
    const SUPABASE_URL = process.env.SUPABASE_URL;
    const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
    const KLAVIYO_API_KEY = process.env.KLAVIYO_PRIVATE_KEY;

    if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
        return res.status(500).json({ error: 'Server configuration error: Missing Supabase credentials' });
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

    try {
        const payload = req.body;

        const {
            quiz_id,
            store_domain,
            answers,
            email,
            session_id,
            timestamp,
            locale
        } = payload;

        if (!quiz_id || !store_domain || !answers) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        const quizProfile = calculateQuizProfile(quiz_id, answers);
        const products = await getRecommendedProducts(supabase, store_domain, quizProfile);

        // Store response
        const { data, error } = await supabase
            .from('quiz_responses')
            .insert([{
                quiz_id,
                store_domain,
                answers,
                quiz_profile: quizProfile,
                email: email || null,
                session_id: session_id || null,
                locale: locale || null,
                recommended_products: products.map(p => p.id),
                created_at: timestamp || new Date().toISOString()
            }])
            .select();

        if (error) {
            console.error('Supabase error:', error);
            return res.status(500).json({ error: 'Database error', details: error.message });
        }

        // Sync to Klaviyo if email provided
        if (email && KLAVIYO_API_KEY) {
            await syncQuizToKlaviyo(KLAVIYO_API_KEY, {
                email,
                quiz_id,
                quizProfile,
                answers,
                store_domain,
                products
            });
        }

        return res.status(200).json({
            success: true,
            id: data[0]?.id,
            profile: quizProfile,
            products: products
        });

    } catch (err) {
        console.error('Handler error:', err);
        return res.status(500).json({ error: 'Internal server error', details: err.message });
    }
}

function calculateQuizProfile(quizId, answers) {
    const profile = {
        primary_style: null,
        secondary_style: null,
        room_type: null,
        budget_range: null,
        tags: [],
        scores: {}
    };

    const styleScores = {};
    const roomScores = {};

    for (const answer of answers) {
        const { question_id, option_id } = answer;

        if (option_id.match(/japandi|modern|rustic|coastal|minimalist|boho|scandinavian|industrial/)) {
            const style = option_id.toLowerCase();
            styleScores[style] = (styleScores[style] || 0) + 1;
            profile.tags.push(`style:${style}`);
        }

        if (option_id.match(/living|bedroom|kitchen|office|bathroom|entryway/)) {
            const room = option_id.toLowerCase().replace('-', '_');
            roomScores[room] = (roomScores[room] || 0) + 1;
            profile.room_type = room;
            profile.tags.push(`room:${room}`);
        }

        if (question_id.includes('budget') || option_id.match(/under|over|\d+-\d+/)) {
            profile.budget_range = option_id;
        }
    }

    const sortedStyles = Object.entries(styleScores).sort((a, b) => b[1] - a[1]);
    if (sortedStyles[0]) profile.primary_style = sortedStyles[0][0];
    if (sortedStyles[1]) profile.secondary_style = sortedStyles[1][0];

    profile.scores = { styles: styleScores, rooms: roomScores };
    return profile;
}

async function getRecommendedProducts(supabase, storeDomain, profile) {
    try {
        const { data: products, error } = await supabase
            .from('products_cache')
            .select('*')
            .eq('store_domain', storeDomain)
            .limit(100);

        if (error || !products) return [];

        const scored = products.map(product => {
            let score = 0;
            const tags = (product.tags || '').toLowerCase();

            if (profile.primary_style && tags.includes(`style:${profile.primary_style}`)) score += 3;
            if (profile.secondary_style && tags.includes(`style:${profile.secondary_style}`)) score += 1;
            if (profile.room_type && tags.includes(`room:${profile.room_type}`)) score += 2;

            if (profile.budget_range) {
                const price = product.price / 100;
                if (profile.budget_range === 'under-50' && price < 50) score += 2;
                else if (profile.budget_range === '50-150' && price >= 50 && price <= 150) score += 2;
                else if (profile.budget_range === '150-300' && price >= 150 && price <= 300) score += 2;
                else if (profile.budget_range === 'over-300' && price > 300) score += 2;
            }
            return { ...product, _score: score };
        });

        return scored
            .filter(p => p._score > 0)
            .sort((a, b) => b._score - a._score)
            .slice(0, 8);
    } catch (err) {
        return [];
    }
}

async function syncQuizToKlaviyo(apiKey, { email, quiz_id, quizProfile, answers, store_domain, products }) {
    try {
        await fetch('https://a.klaviyo.com/api/profiles/', {
            method: 'POST',
            headers: {
                'Authorization': `Klaviyo-API-Key ${apiKey}`,
                'Content-Type': 'application/json',
                'revision': '2026-01-15'
            },
            body: JSON.stringify({
                data: {
                    type: 'profile',
                    attributes: {
                        email,
                        properties: {
                            [`quiz_${quiz_id}_style`]: quizProfile.primary_style,
                            last_quiz_date: new Date().toISOString()
                        }
                    }
                }
            })
        });
    } catch (err) { }
}
