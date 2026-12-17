const express = require("express");
const path = require("path");
const app = express();
app.use(express.static(path.join(__dirname, "public")));
app.get("/healthz", (_req, res) => res.json({ ok: true, game: "nova-3d-explorer" }));
const port = process.env.PORT || 10000;
app.listen(port, "0.0.0.0", () => console.log("NOVA 3D Explorer listening on " + port));
