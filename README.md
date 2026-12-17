# SHAXMAT AI — Gemini vs Groq

Gemini plays White and Groq plays Black. Each AI is given the current position and legal moves; the server rejects any response that is not a legal move.

## Required Render environment variables

- `GEMINI_API_KEY` — Google AI Studio API key
- `GROQ_API_KEY` — Groq API key

Optional model overrides:
- `GEMINI_MODEL` (default: `gemini-3.8-flash`)
- `GROQ_MODEL` (default: `openai/gpt-oss-120b`)

Add keys only in Render → Environment. Never commit API keys to GitHub or put them in browser code.

## Start
```bash
npm install
npm start
```
