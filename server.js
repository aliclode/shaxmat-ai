const express = require("express");
const path = require("path");
const app = express();
const PORT = process.env.PORT || 10000;

const engineFiles = {
  "stockfish-17.1-lite-single-03e3232.js": {
    url: "https://cdn.jsdelivr.net/npm/stockfish@17.1.0/bin/stockfish-17.1-lite-single-03e3232.js",
    type: "text/javascript; charset=utf-8"
  },
  "stockfish-17.1-lite-single-03e3232.wasm": {
    url: "https://cdn.jsdelivr.net/npm/stockfish@17.1.0/bin/stockfish-17.1-lite-single-03e3232.wasm",
    type: "application/wasm"
  }
};

app.get("/healthz", (_req, res) => res.status(200).send("ok"));

app.get("/engine/:file", async (req, res) => {
  const asset = engineFiles[req.params.file];
  if (!asset) return res.status(404).send("Engine file not found");
  try {
    const upstream = await fetch(asset.url);
    if (!upstream.ok) return res.status(502).send("Engine asset could not be loaded");
    res.set("Content-Type", asset.type);
    res.set("Cache-Control", "public, max-age=86400");
    const data = Buffer.from(await upstream.arrayBuffer());
    res.status(200).send(data);
  } catch (error) {
    console.error("Stockfish asset proxy error:", error);
    res.status(502).send("Engine asset loading failed");
  }
});

app.use(express.static(path.join(__dirname, "public")));
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, "0.0.0.0", () => console.log(`Chess AI server listening on ${PORT}`));
