
const fetch = require('node-fetch');

export default async function handler(req, res) {
    // CORS Headers
    res.setHeader('Access-Control-Allow-Credentials', true);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
    res.setHeader(
        'Access-Control-Allow-Headers',
        'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
    );

    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

    const { shop_domain, api_token, product_id, page, per_page, all } = req.query;

    if (!shop_domain || !api_token) {
        return res.status(400).json({ error: 'Missing shop_domain or api_token' });
    }

    let url = new URL('https://judge.me/api/v1/reviews');
    url.searchParams.set('shop_domain', shop_domain);
    url.searchParams.set('api_token', api_token);
    if (page) url.searchParams.set('page', page);
    if (per_page) url.searchParams.set('per_page', per_page);

    // Logic for product filtering
    if (product_id && all !== 'true' && all !== '1') {
        url.searchParams.set('product_id', product_id);
    }

    try {
        const response = await fetch(url.toString(), {
            headers: {
                'Accept': 'application/json',
                'Content-Type': 'application/json'
            }
        });

        const data = await response.json();
        res.status(response.status).json(data);
    } catch (error) {
        console.error('Judge.me Proxy Error:', error);
        res.status(500).json({ error: 'Failed to proxy Judge.me API', details: error.message });
    }
}
