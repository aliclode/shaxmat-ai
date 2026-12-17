const express = require("express");
const path = require("path");
const app = express();
const PORT = process.env.PORT || 10000;
app.use(express.json({ limit: "32kb" }));

app.get("/healthz", (_req, res) => res.status(200).send("ok"));
app.get("/api/status", (_req, res) => res.json({
  geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  groqConfigured: Boolean(process.env.GROQ_API_KEY)
}));

function extractUci(text) {
  const match = String(text || "").match(/\b([a-h][1-8][a-h][1-8][qrbn]?)\b/i);
  return match ? match[1].toLowerCase() : null;
}

async function askGemini(prompt) {
  const primaryModel = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const fallbackModel = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite";
  const models = [...new Set([primaryModel, fallbackModel])];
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
            generationConfig: { temperature: 0.1, maxOutputTokens: 100 }
          })
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
          console.log(`Gemini response received from model: ${model}`);
          return data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("\n") || "";
        }
        const message = data.error?.message || `Gemini API xatosi (${response.status})`;
        console.error(`Gemini API error on ${model}:`, response.status, message);
        lastError = new Error(message);
        if (![429, 500, 502, 503, 504].includes(response.status)) throw lastError;
      } catch (error) {
        lastError = error;
        if (attempt === 1) break;
      }
      if (attempt < 1) await new Promise(resolve => setTimeout(resolve, 1200));
    }
    console.warn(`Gemini model ${model} ishlamadi; keyingi model sinab ko'riladi.`);
  }
  throw new Error(`Gemini asosiy va zaxira modellari vaqtincha javob bermadi. Keyinroq qayta urinib ko'ring. Tafsilot: ${lastError?.message || "noma'lum xato"}`);
}

async function askGroq(prompt) {
  const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: "You are a chess engine interface. Return exactly one legal UCI move and nothing else." },
        { role: "user", content: prompt }
      ],
      temperature: 0.1,
      reasoning_effort: "low",
      max_completion_tokens: 512
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Groq API error:", response.status, data);
    throw new Error(data.error?.message || `Groq API xatosi (${response.status})`);
  }
  const choice = data.choices?.[0];
  const content = choice?.message?.content || "";
  if (!content.trim()) {
    console.error("Groq returned empty content:", {
      finish_reason: choice?.finish_reason,
      usage: data.usage
    });
    throw new Error("Groq bo‘sh javob qaytardi. Token limiti yoki model javobini tekshirish kerak.");
  }
  return content;
}

app.post("/api/move", async (req, res) => {
  const { fen, history, legalMoves, player } = req.body || {};
  const isGemini = player === "Gemini";
  const provider = isGemini ? "Gemini" : "Groq";
  const apiKey = isGemini ? process.env.GEMINI_API_KEY : process.env.GROQ_API_KEY;
  if (!apiKey) return res.status(503).json({ error: `${provider} API kaliti Render Environment’da sozlanmagan.` });
  if (typeof fen !== "string" || !Array.isArray(legalMoves) || legalMoves.length === 0) {
    return res.status(400).json({ error: "Shaxmat holati yoki qonuniy yurishlar noto‘g‘ri yuborildi." });
  }
  if (legalMoves.length > 250 || legalMoves.some(m => typeof m !== "string" || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m))) {
    return res.status(400).json({ error: "Yurishlar ro‘yxati noto‘g‘ri." });
  }
  const prompt = [
    "You are playing a serious chess game. Choose the strongest move you can find.",
    "Return exactly one move in UCI format, such as e2e4 or e7e8q. No explanation, punctuation, markdown, or extra text.",
    `Current position (FEN): ${fen}`,
    `Moves played (SAN): ${Array.isArray(history) ? history.slice(-40).join(" ") : ""}`,
    `Legal moves (choose exactly one from this list): ${legalMoves.join(", ")}`
  ].join("\n");
  try {
    const raw = isGemini ? await askGemini(prompt) : await askGroq(prompt);
    const move = extractUci(raw);
    if (!move || !legalMoves.includes(move)) {
      console.warn(`${provider} returned an illegal/unreadable move:`, raw);
      return res.status(422).json({ error: `${provider} qonuniy yurish qaytarmadi. Qayta urinib ko‘ring.` });
    }
    res.json({ move, provider });
  } catch (error) {
    res.status(502).json({ error: error.message || `${provider} bilan bog‘lanib bo‘lmadi.` });
  }
});

app.use(express.static(path.join(__dirname, "public")));
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, "0.0.0.0", () => console.log(`Gemini vs Groq Chess server listening on ${PORT}`));
