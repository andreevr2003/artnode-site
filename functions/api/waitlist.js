// Înscriere pe lista de așteptare (pagina /asteptare): { email, name, src, consent, hp }
import { isEmail } from "../_lib/mail.js";
import { json } from "../_lib/auth.js";

const MAX_TRIES = 20; // înscrieri la 15 minute de pe același IP (pe date mobile mulți oameni au același IP)
const WINDOW_MS = 15 * 60 * 1000;

async function tooMany(env, request) {
  const key = "wait:" + (request.headers.get("CF-Connecting-IP") || "necunoscut");
  try {
    await env.DB.prepare("DELETE FROM login_attempts WHERE ts < ?").bind(Date.now() - WINDOW_MS).run();
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ?").bind(key).first();
    if (row && row.n >= MAX_TRIES) return true;
    await env.DB.prepare("INSERT INTO login_attempts (ip, ts) VALUES (?, ?)").bind(key, Date.now()).run();
  } catch (e) { console.error("limita lista de asteptare:", e?.message); }
  return false;
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "Înscrierea nu este disponibilă momentan." }, 503);
  if (!(request.headers.get("content-type") || "").includes("application/json")) return json({ error: "Format invalid." }, 415);
  if (Number(request.headers.get("content-length") || 0) > 4096) return json({ error: "Cerere prea mare." }, 413);
  let b;
  try { b = await request.json(); } catch { return json({ error: "Date invalide." }, 400); }
  if (b?.hp) { console.warn("waitlist: capcana pentru roboti completata, inscrierea NU s-a salvat"); return json({ ok: true }); } // nu salvăm, dar nici nu-i spunem robotului
  const email = typeof b?.email === "string" ? b.email.trim().toLowerCase() : "";
  const name = typeof b?.name === "string" ? b.name.trim().replace(/\s+/g, " ").slice(0, 100) : "";
  if (!isEmail(email)) return json({ error: "Introdu o adresă de email validă." }, 400);
  if (!name) return json({ error: "Scrie-ți numele." }, 400);
  if (b?.consent !== true) return json({ error: "Bifează acordul ca să te putem anunța pe email." }, 400);
  const src = typeof b?.src === "string" && /^[a-z0-9_-]{1,30}$/i.test(b.src) ? b.src.toLowerCase() : "direct";
  if (await tooMany(env, request)) return json({ error: "Prea multe încercări. Încearcă din nou peste câteva minute." }, 429);

  const token = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");
  try {
    // același email a doua oară: actualizăm numele și îl reabonăm, fără să dublăm rândul
    await env.DB.prepare(
      `INSERT INTO waitlist (created_at, email, name, src, token) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET name = excluded.name, unsubscribed = 0`
    ).bind(new Date().toISOString(), email, name, src, token).run();
  } catch (e) {
    console.error("waitlist insert:", e?.message);
    return json({ error: "Nu am putut salva înscrierea. Încearcă din nou." }, 500);
  }
  return json({ ok: true });
}
