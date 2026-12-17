const express = require("express");
const path = require("path");
const app = express();
app.use(express.json({limit:"32kb"}));
app.use(express.static(path.join(__dirname, "public")));
app.get("/healthz", (_req,res)=>res.json({ok:true, game:"swordsman-duel"}));

app.post("/api/ai-action", async (req,res) => {
  const key = process.env.GROQ_API_KEY;
  if (!key) return res.status(503).json({error:"GROQ_API_KEY sozlanmagan"});
  const s = req.body || {};
  const safe = {
    self:{x:Number(s.ai?.x)||0,z:Number(s.ai?.z)||0,hp:Number(s.ai?.hp)||100},
    enemy:{x:Number(s.player?.x)||0,z:Number(s.player?.z)||0,hp:Number(s.player?.hp)||100},
    distance:Number(s.distance)||0,
    arena:{min:-13,max:13}
  };
  const prompt = `Sen real vaqtli 3D qilichbozlik o'yinidagi mustaqil raqib AI'san. O'z personajingni (self) boshqar. Raqib (enemy) koordinatasi va holatini hisobga ol. Arena chegarasi -13..13. Maqsad: raqibni yengish, lekin zarbadan qochish, masofani saqlash, aylanib o'tish, hujum vaqtini tanlash. Har chaqiruvda keyingi taxminan 0.8 soniyalik harakatni tanla. Faqat JSON qaytar: {"moveX":-1..1,"moveZ":-1..1,"attack":true|false,"dodge":true|false,"reason":"qisqa izoh"}. Raqibga juda yaqin va old tomonda bo'lsang attack=true. Zarba xavfi bo'lsa dodge=true. Raqibni quv, ammo devorga tiqilma. Holat: ${JSON.stringify(safe)}`;
  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method:"POST",
      headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
      body:JSON.stringify({model:"llama-3.3-70b-versatile",temperature:0.65,max_tokens:120,response_format:{type:"json_object"},messages:[{role:"system",content:"You control a game character. Output valid JSON only."},{role:"user",content:prompt}]})
    });
    const data = await response.json();
    if (!response.ok) return res.status(response.status).json({error:data.error?.message || "Groq API xatosi"});
    const raw = data.choices?.[0]?.message?.content || "{}";
    const a = JSON.parse(raw);
    res.json({moveX:Math.max(-1,Math.min(1,Number(a.moveX)||0)),moveZ:Math.max(-1,Math.min(1,Number(a.moveZ)||0)),attack:!!a.attack,dodge:!!a.dodge,reason:String(a.reason||"").slice(0,90)});
  } catch(e) { res.status(502).json({error:"AI javobini olishda xatolik",detail:e.message}); }
});

const port = process.env.PORT || 10000;
app.listen(port, "0.0.0.0", ()=>console.log("Swordsman Duel server listening on "+port));