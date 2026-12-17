# OQ QILICHBOZ — DUEL

Real-time 3D duel: human player versus Groq-controlled AI. Three.js is loaded from jsDelivr CDN.

## Render
- Runtime: Node
- Build: `npm install`
- Start: `npm start`
- Health check: `/healthz`
- Set `GROQ_API_KEY` in Render environment variables.

## Controls
- Desktop: WASD / arrows, Space to attack, Shift to dodge.
- Mobile: joystick, Attack and Dodge buttons.

The AI requests tactical decisions from Groq about every 0.85 seconds. A local fallback behavior keeps the opponent moving if the API is temporarily unavailable.
