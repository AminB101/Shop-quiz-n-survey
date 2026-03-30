const { google } = require('googleapis');

// Environment Variables
// GOOGLE_SERVICE_ACCOUNT_KEY: JSON string of service account key
// GOOGLE_SHEET_ID: ID of the Google Sheet to store responses

export default async function handler(req, res) {
    // CORS Headers
    res.setHeader('Access-Control-Allow-Credentials', true);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader(
        'Access-Control-Allow-Headers',
        'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
    );

    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

    if (!process.env.GOOGLE_SERVICE_ACCOUNT_KEY || !process.env.GOOGLE_SHEET_ID) {
        console.error('Missing Google Sheets Configuration');
        return res.status(500).json({ error: 'Server configuration error: Missing Sheet ID or Credentials' });
    }

    try {
        // Initialize Auth
        const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY);
        const auth = new google.auth.GoogleAuth({
            credentials,
            scopes: ['https://www.googleapis.com/auth/spreadsheets'],
        });

        const sheets = google.sheets({ version: 'v4', auth });
        const spreadsheetId = process.env.GOOGLE_SHEET_ID;

        // POST: Save Survey Response
        if (req.method === 'POST') {
            const { surveyId, type, action, response, url, details, locale } = req.body;

            const values = [[
                new Date().toISOString(),
                surveyId || 'unknown',
                type || 'unknown',
                action || 'view',
                typeof response === 'object' ? JSON.stringify(response) : response || '',
                details || '',
                url || '',
                locale || ''
            ]];

            await sheets.spreadsheets.values.append({
                spreadsheetId,
                range: 'Sheet1!A:H',
                valueInputOption: 'USER_ENTERED',
                requestBody: { values },
            });

            return res.status(200).json({ success: true });
        }

        // GET: Fetch Data for Dashboard
        if (req.method === 'GET') {
            const result = await sheets.spreadsheets.values.get({
                spreadsheetId,
                range: 'Sheet1!A:G',
            });

            const rows = result.data.values || [];
            // Transform rows to objects
            const headers = ['timestamp', 'surveyId', 'type', 'action', 'response', 'details', 'url', 'locale'];
            const data = rows.slice(1).map(row => {
                const obj = {};
                headers.forEach((h, i) => {
                    obj[h] = row[i];
                });
                return obj;
            });

            return res.status(200).json({ data });
        }

        return res.status(405).json({ error: 'Method Not Allowed' });

    } catch (error) {
        console.error('Sheet API Error:', error);
        return res.status(500).json({
            error: 'Google Sheets Operation Failed',
            details: error.message
        });
    }
}
