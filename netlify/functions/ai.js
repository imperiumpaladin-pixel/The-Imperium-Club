// Secure proxy to OpenAI. The API key and access code live in Netlify environment variables, never in the page.
const H = { "Content-Type": "application/json" };
const out = (code, obj) => ({ statusCode: code, headers: H, body: JSON.stringify(obj) });

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return out(405, { error: "POST only" });
  if (!process.env.OPENAI_API_KEY || !process.env.ACCESS_CODE) return out(500, { error: "Server not configured: set OPENAI_API_KEY and ACCESS_CODE in Netlify." });
  if ((event.body || "").length > 5500000) return out(413, { error: "Upload too large. Send fewer or smaller screenshots." });
  let b;
  try { b = JSON.parse(event.body || "{}"); } catch (e) { return out(400, { error: "Bad request" }); }
  if (typeof b.code !== "string" || b.code !== process.env.ACCESS_CODE) return out(401, { error: "Wrong access code" });
  if (!Array.isArray(b.messages) || b.messages.length === 0 || b.messages.length > 40) return out(400, { error: "Bad messages" });
  const ok = new Set(["user", "assistant", "tool"]);
  if (!b.messages.every((m) => m && ok.has(m.role))) return out(400, { error: "Bad message role" });

  const payload = { model: process.env.OPENAI_MODEL || "gpt-4o", messages: b.messages, temperature: 0 };
  if (Array.isArray(b.tools) && b.tools.length && b.tools.length <= 10) payload.tools = b.tools;
  if (b.json) payload.response_format = { type: "json_object" };

  try {
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + process.env.OPENAI_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const j = await r.json();
    if (!r.ok) return out(502, { error: (j.error && j.error.message) || "OpenAI error" });
    return out(200, j);
  } catch (e) {
    return out(502, { error: "Could not reach OpenAI" });
  }
};
