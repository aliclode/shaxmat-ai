const express = require("express");
const path = require("path");
const app = express();
app.use(express.json({limit:"32kb"}));
app.use(express.static(path.join(__dirname, "public")));
app.get("/healthz", (_req,res)=>res.json({ok:true, game:"nova-run-ai-race"}));

app.post("/api/ai-action", async (req,res) => {
  const key = process.env.GROQ_API_KEY;
  if (!key) return res.status(503).json({error:"GROQ_API_KEY sozlanmagan"});
  const s = req.body || {};
  const obstacles = Array.isArray(s.obstacles) ? s.obstacles.slice(0,12).map(o => ({
    lane: Math.max(-1,Math.min(1,Number(o.lane)||0)),
    type: ["block","bar","low"].includes(o.type) ? o.type : "block",
    meters: Math.max(0,Math.min(30,Number(o.meters)||0))
  })) : [];
  const state = {
    distance: Math.max(0,Math.min(10000,Number(s.distance)||0)),
    lane: Math.max(-1,Math.min(1,Number(s.lane)||0)),
    score: Math.max(0,Math.min(9999,Number(s.score)||0)),
    obstacles
  };
  const prompt = `Sen NOVA RUN o‘yinidagi mustaqil poygachi AI'san. Uchta yo‘lak mavjud: -1 chap, 0 markaz, 1 o‘ng. Blokdan sakrab o‘tish kerak (jump=true); past to‘siqdan egilib o‘tish kerak (slide=true). Harakat xavfli bo‘lsa, boshqa bo‘sh yo‘lakni tanla. Kristallarni yig‘ishga harakat qil, lekin to‘siqqa urilma. Har safar keyingi qarorni tanla. Faqat JSON qaytar: {"lane":-1|0|1,"jump":true|false,"slide":true|false,"reason":"qisqa izoh"}. Holat: ${JSON.stringify(state)}`;
  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method:"POST",
      headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
      body:JSON.stringify({model:"llama-3.3-70b-versatile",temperature:0.35,max_tokens:100,response_format:{type:"json_object"},messages:[{role:"system",content:"You are an autonomous runner in a harmless obstacle-racing game. Return valid JSON only."},{role:"user",content:prompt}]})
    });
    const data = await response.json();
    if (!response.ok) return res.status(response.status).json({error:data.error?.message || "Groq API xatosi"});
    const a = JSON.parse(data.choices?.[0]?.message?.content || "{}");
    res.json({lane:Math.max(-1,Math.min(1,Math.round(Number(a.lane)||0))),jump:!!a.jump,slide:!!a.slide,reason:String(a.reason||"").slice(0,80)});
  } catch(e) { res.status(502).json({error:"AI javobini olishda xatolik"}); }
});
const port = process.env.PORT || 10000;
app.listen(port, "0.0.0.0", ()=>console.log("NOVA RUN server listening on "+port));