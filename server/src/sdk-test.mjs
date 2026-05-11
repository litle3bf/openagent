import "dotenv/config";
import Anthropic from "@anthropic-ai/sdk";
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
console.log("messages methods:", Object.keys(Object.getPrototypeOf(client.messages)));
const t0 = Date.now();
try {
  const stream = client.messages.stream({
    model: "claude-haiku-4-5-20251001",
    max_tokens: 50,
    system: [{ type: "text", text: "Be terse." }],
    messages: [{ role: "user", content: "diga oi" }],
  });
  stream.on("text", (d) => process.stdout.write(d));
  const final = await stream.finalMessage();
  console.log(`\n[done in ${Date.now()-t0}ms] stop=${final.stop_reason} usage=${JSON.stringify(final.usage)}`);
} catch (e) {
  console.log(`[ERROR after ${Date.now()-t0}ms] ${e.message || e}`);
  if (e.error) console.log("api error:", JSON.stringify(e.error));
  if (e.status) console.log("http status:", e.status);
}
