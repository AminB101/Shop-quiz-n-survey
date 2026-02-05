// vercel-backend/api/index.js
// Vercel Serverless Function for AI Virtual Staging
// Uses Google Gemini API (Nano Banana / Gemini 2.5 Flash Image)

const fetch = require('node-fetch');

// Environment Variables
// GOOGLE_API_KEY: Your Gemini API Key from Google AI Studio
// GEMINI_MODEL: Optional, defaults to "gemini-2.5-flash-image" (Nano Banana)
const GOOGLE_API_KEY = process.env.GOOGLE_API_KEY;
const MODEL_NAME = process.env.GEMINI_MODEL || 'gemini-2.5-flash-image';

export default async function handler(req, res) {
    // CORS Headers
    res.setHeader('Access-Control-Allow-Credentials', true);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
    res.setHeader(
        'Access-Control-Allow-Headers',
        'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
    );

    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    if (!GOOGLE_API_KEY) {
        console.error('Missing GOOGLE_API_KEY');
        return res.status(500).json({ error: 'Server configuration error: Missing API Key' });
    }

    try {
        const { room_image, product_image_url, variant_id } = req.body;

        if (!room_image || !product_image_url) {
            return res.status(400).json({ error: 'Missing room_image or product_image_url' });
        }

        // Prepare prompt for virtual staging
        // We send the room image + product image + text prompt
        const prompt = "Generate a photorealistic image of this room with the product provided placed naturally in the space. Maintain the lighting and perspective of the room. The product should be the focal point but integrated realistically.";

        // Construct request for Google Gemini API (REST)
        // Structure depends on the specific model capability (multimodal generation)
        // Using standard generateContent structure for Gemini 1.5+

        // Convert base64 data URL to raw base64 if needed, or just send text if URL supported
        // Gemini API usually accepts inlineData for images

        // 1. Process Room Image (Data URL)
        // Format: "data:image/png;base64,..."
        const roomMimeMatch = room_image.match(/^data:(image\/[a-zA-Z+]+);base64,/);
        const roomMimeType = roomMimeMatch ? roomMimeMatch[1] : "image/jpeg";
        const roomBase64 = room_image.split(',')[1];

        // 2. Process Product Image (URL)
        let productBase64 = '';
        let productMimeType = "image/jpeg";
        try {
            const prodResp = await fetch(product_image_url);
            if (!prodResp.ok) throw new Error('Failed to fetch product image');

            const contentType = prodResp.headers.get('content-type');
            if (contentType) productMimeType = contentType;

            const prodBuffer = await prodResp.buffer();
            productBase64 = prodBuffer.toString('base64');
        } catch (e) {
            console.error('Failed to fetch product image:', e);
            return res.status(400).json({ error: 'Failed to access product image URL' });
        }

        const payload = {
            contents: [
                {
                    parts: [
                        { text: prompt },
                        {
                            inline_data: {
                                mime_type: roomMimeType,
                                data: roomBase64
                            }
                        },
                        {
                            inline_data: {
                                mime_type: productMimeType,
                                data: productBase64
                            }
                        }
                    ]
                }
            ]
            // generationConfig: { response_mime_type: "image/jpeg" } // Removed: Not supported by generateContent for image output
        };

        // NOTE: This endpoint usage assumes the model supports `generateContent` with image output.
        // If "Nano Banana" uses a specific different endpoint (like "predict" on Vertex), this might need adjustment.
        // Falling back to standard Gemini API URL structure.
        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_NAME}:generateContent?key=${GOOGLE_API_KEY}`;

        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        const result = await response.json();

        if (!response.ok) {
            console.error('Gemini API Error:', result);
            throw new Error(result.error?.message || 'Gemini API Failed');
        }

        // Parse response - assuming Gemini returns image data or a link
        // Standard text Gemini returns candidates[0].content.parts[0].text
        // Image gen models often return artifacts.

        // If the model returns base64 image in text or inline_data:
        let generatedImage = null;

        // Check for inline data (image)
        if (result.candidates?.[0]?.content?.parts?.[0]?.inline_data) {
            const imgPart = result.candidates[0].content.parts[0].inline_data;
            generatedImage = `data:${imgPart.mime_type};base64,${imgPart.data}`;
        }
        // Check if it returns a URL in text (some models do)
        else if (result.candidates?.[0]?.content?.parts?.[0]?.text) {
            // Fallback: mostly text models do this, but sometimes they output links
            console.warn('Model returned text, not image object directly. Check model capabilities.');
        }

        if (generatedImage) {
            return res.status(200).json({ image_url: generatedImage });
        } else {
            // Mock fallback if we are testing or model didn't return image
            return res.status(200).json({
                image_url: room_image,
                warning: 'Model did not return an image. Check if MODEL_NAME supports image generation.',
                debug: result
            });
        }

    } catch (error) {
        console.error('Proxy Error Full Stack:', error);
        return res.status(500).json({
            error: 'Backend Generation Failed',
            details: error.message,
            stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
    }
}
