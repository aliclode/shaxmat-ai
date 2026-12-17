const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 10000;

app.disable("x-powered-by");
app.get("/healthz", (_req, res) => res.status(200).json({ ok: true, app: "uzbekistan-map" }));
app.use(express.static(path.join(__dirname, "public"), { maxAge: "1h" }));
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Uzbekistan map is running on port ${PORT}`);
});
