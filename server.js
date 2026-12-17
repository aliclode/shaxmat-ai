const express = require("express");
const path = require("path");
const { Chess } = require("chess.js");

const app = express();
const PORT = process.env.PORT || 10000;
app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));

app.get("/healthz", (_req, res) => res.status(200).json({ ok: true }));
app.get("/api/status", (_req, res) => res.json({
  geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  groqConfigured: Boolean(process.env.GROQ_API_KEY),
  models: {
    gemini: process.env.GEMINI_MODEL || "gemini-3.8-flash",
    groq: process.env.GROQ_MODEL || "llama-3.3-70b-versatile"
  }
}));

function extractMove(text, legalMoves) {
  const value = String(text || "").toLowerCase().trim();
  const candidates = value.match(/[a-h][1-8][a-h][1-8][qrbn]?/g) || [];
  return candidates.find(move => legalMoves.includes(move)) || null;
}

function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

async function askGemini(prompt) {
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY sozlanmagan.");
  const models = [...new Set([
    process.env.GEMINI_MODEL || "gemini-3.8-flash",
    process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite"
  ])];
  let lastError;
  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0, maxOutputTokens: 64 }
          })
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
          const text = data.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("\n") || "";
          if (text.trim()) return { text, model };
          lastError = new Error("Gemini bo‘sh javob qaytardi.");
          break;
        }
        const message = data.error?.message || `Gemini API xatosi (${response.status})`;
        lastError = new Error(message);
        console.warn(`Gemini ${model}: HTTP ${response.status} — ${message.slice(0, 240)}`);
        // A daily quota error will not improve by retrying the same model.
        if (response.status === 429) break;
        if (![500, 502, 503, 504].includes(response.status)) break;
      } catch (error) {
        lastError = error;
      }
      if (attempt === 0) await delay(700);
    }
  }
  throw new Error(`Gemini asosiy va zaxira modeli javob bermadi: ${lastError?.message || "noma’lum xato"}`);
}

async function askGroq(prompt) {
  if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY sozlanmagan.");
  const model = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: "You are a chess move selector. Output exactly one UCI move from the supplied legal-move list. No reasoning, no punctuation, no extra words." },
            { role: "user", content: prompt }
          ],
          temperature: 0,
          max_tokens: 32
        })
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        const text = data.choices?.[0]?.message?.content || "";
        if (text.trim()) return { text, model };
        lastError = new Error("Groq bo‘sh javob qaytardi.");
        if (data.choices?.[0]?.finish_reason === "length") {
          lastError = new Error("Groq javobi token chegarasida uzildi. GROQ_MODEL qiymatini tekshiring.");
          break;
        }
      } else {
        lastError = new Error(data.error?.message || `Groq API xatosi (${response.status})`);
        console.warn(`Groq HTTP ${response.status}: ${lastError.message.slice(0, 240)}`);
        if (response.status === 429 || response.status < 500) break;
      }
    } catch (error) { lastError = error; }
    if (attempt === 0) await delay(700);
  }
  throw new Error(lastError?.message || "Groq vaqtincha javob bermadi.");
}

app.post("/api/move", async (req, res) => {
  const { fen, history, player } = req.body || {};
  if (player !== "Gemini" && player !== "Groq") {
    return res.status(400).json({ error: "O‘yinchi nomi noto‘g‘ri." });
  }
  if (typeof fen !== "string" || fen.length > 200 || !Array.isArray(history) || history.length > 500) {
    return res.status(400).json({ error: "Shaxmat holati noto‘g‘ri yuborildi." });
  }

  // Never trust a browser-supplied legal-move list: calculate it on the server.
  let game;
  try { game = new Chess(fen); }
  catch { return res.status(400).json({ error: "FEN holati yaroqsiz." }); }
  const legalMoves = game.moves({ verbose: true }).map(m => m.from + m.to + (m.promotion || ""));
  if (!legalMoves.length) return res.status(409).json({ error: "Bu holatda qonuniy yurish qolmagan." });

  const expectedPlayer = game.turn() === "w" ? "Groq" : "Gemini";
  if (player !== expectedPlayer) {
    return res.status(409).json({ error: `Hozir ${expectedPlayer} yurishi kerak.` });
  }

  const prompt = [
    "Choose the strongest practical chess move for the side to move.",
    "Return exactly one UCI move, copied character-for-character from the legal list. No explanation.",
    `Position FEN: ${fen}`,
    `Recent moves SAN: ${history.slice(-24).join(" ")}`,
    `LEGAL UCI MOVES: ${legalMoves.join(" ")}`
  ].join("\n");

  try {
    const result = player === "Gemini" ? await askGemini(prompt) : await askGroq(prompt);
    const move = extractMove(result.text, legalMoves);
    if (!move) {
      console.warn(`${player} response was not a legal listed move:`, result.text.slice(0, 180));
      return res.status(422).json({ error: `${player} qonuniy yurish tanlay olmadi. “Qayta urinish” tugmasini bosing.` });
    }
    res.set("Cache-Control", "no-store");
    return res.json({ move, provider: player, model: result.model });
  } catch (error) {
    console.error(`${player} move failed:`, error.message);
    return res.status(502).json({ error: error.message || `${player} bilan aloqa uzildi.` });
  }
});

app.use(express.static(path.join(__dirname, "public"), { maxAge: "1h" }));
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, "0.0.0.0", () => console.log(`SHAXMAT AI listening on port ${PORT}`));
