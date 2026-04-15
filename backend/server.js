const express = require('express');
const path = require('path');
const { AccessToken } = require('livekit-server-sdk');
const cors = require('cors');
const app = express();

// ─────────────────────────────────────────────
//  HARDCODED CONFIG — change these values
// ─────────────────────────────────────────────
const LIVEKIT_API_KEY    = 'APIxZoS7iH7iqiF';       // LiveKit API key
const LIVEKIT_API_SECRET = 'jwBDK8NF1dbjvfF4WmhzRfYKmf7FWvZK3r6KaHJFYKDB';    // LiveKit API secret
const LIVEKIT_SERVER_URL = 'wss://personalspotify-9lacd01m.livekit.cloud';      // Your self-hosted LiveKit WS URL

const ROOM_PASSWORD = 'secret123';                     // Hardcoded room password
// ─────────────────────────────────────────────

app.use(express.static(path.join(__dirname, '.')));
app.use(express.json());
app.use(cors({
    origin: 'http://127.0.0.1:5501',
    methods: ['GET', 'POST'],
}));

const PORT = process.env.PORT || 3000;

// Serve index.html
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
});

// ─────────────────────────────────────────────
//  TOKEN ENDPOINT
//  POST /api/token
//  Body: { roomName, userName, password }
//  Returns: { token, serverUrl }
// ─────────────────────────────────────────────
app.post('/api/token', async (req, res) => {
    const { roomName, userName, password } = req.body;

    if (!roomName || !userName) {
        return res.status(400).json({ error: 'roomName and userName are required' });
    }

    if (password !== ROOM_PASSWORD) {
        return res.status(401).json({ error: 'Incorrect room password' });
    }

    try {
        const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
            identity: userName,
            name: userName,
            ttl: '6h',
        });

        at.addGrant({
            roomJoin: true,
            room: roomName,
            canPublish: true,
            canSubscribe: true,
            canPublishData: true,
        });

        const token = await at.toJwt();
        res.json({ token, serverUrl: LIVEKIT_SERVER_URL });
    } catch (err) {
        console.error('Token generation error:', err);
        res.status(500).json({ error: 'Failed to generate token' });
    }
});

app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Internal Server Error' });
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`LiveKit server: ${LIVEKIT_SERVER_URL}`);
});