// Verifică un cod de reducere din coș, fără să-l consume: { code } -> { ok, code, percent } sau { error }.
// Codul se consumă doar când comanda e trimisă (functions/api/order.js).
import { json } from "../_lib/auth.js";
import { normCode, checkCode, DISCOUNT_PERCENT } from "../_lib/discount.js";

const MAX_TRIES = 20, WINDOW_MS = 15 * 60 * 1000; // încercări la 15 minute de pe același IP (contra ghicirii codurilor)

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "Codurile de reducere nu sunt disponibile momentan." }, 503);
  let b;
  try { b = await request.json(); } catch { return json({ error: "Cerere invalidă." }, 400); }
  const key = "code:" + (request.headers.get("CF-Connecting-IP") || "necunoscut");
  try {
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND ts >= ?").bind(key, Date.now() - WINDOW_MS).first();
    if (row && row.n >= MAX_TRIES) return json({ error: "Prea multe încercări. Încearcă din nou peste 15 minute." }, 429);
    await env.DB.prepare("INSERT INTO login_attempts (ip, ts) VALUES (?, ?)").bind(key, Date.now()).run();
  } catch (e) { console.error("limita coduri:", e?.message); }
  const code = normCode(b?.code);
  const r = await checkCode(env, code);
  return r.ok ? json({ ok: true, code, percent: DISCOUNT_PERCENT }) : json({ error: r.error }, 400);
}
