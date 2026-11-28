import { json, adminConfigured, checkPassword, makeCookie, sameOrigin } from "../../_lib/auth.js";

const MAX_FAILS = 8;
const WINDOW_MS = 15 * 60 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: "Cerere refuzată." }, 403);
  if (!adminConfigured(env)) return json({ error: "Panoul admin nu este configurat (ADMIN_PASSWORD, minim 8 caractere)." }, 503);

  const ip = request.headers.get("cf-connecting-ip") || "necunoscut";
  const since = Date.now() - WINDOW_MS;
  try {
    if (env.DB) {
      await env.DB.prepare("DELETE FROM login_attempts WHERE ts < ?").bind(since).run();
      const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ?").bind(ip).first();
      if (row && row.n >= MAX_FAILS) return json({ error: "Prea multe încercări. Încearcă din nou peste 15 minute." }, 429);
    }
  } catch { /* tabelul poate lipsi dacă schema nu a fost rulată */ }

  let body;
  try { body = await request.json(); } catch { return json({ error: "Cerere invalidă." }, 400); }

  if (!(await checkPassword(env, body?.password ?? ""))) {
    try { if (env.DB) await env.DB.prepare("INSERT INTO login_attempts (ip, ts) VALUES (?, ?)").bind(ip, Date.now()).run(); } catch {}
    await sleep(600);
    return json({ error: "Parolă greșită." }, 401);
  }
  try { if (env.DB) await env.DB.prepare("DELETE FROM login_attempts WHERE ip = ?").bind(ip).run(); } catch {}
  return json({ ok: true }, 200, { "Set-Cookie": await makeCookie(env) });
}
