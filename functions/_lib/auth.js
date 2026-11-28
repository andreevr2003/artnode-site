// Utilitare comune pentru panoul de administrare.
const enc = new TextEncoder();
const COOKIE = "an_admin";
const SESSION_MS = 7 * 24 * 3600 * 1000;

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function sign(secret, message) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

export const adminConfigured = (env) => !!env.ADMIN_PASSWORD && String(env.ADMIN_PASSWORD).length >= 8;
const secretOf = (env) => "artnode:" + (env.SESSION_SECRET || env.ADMIN_PASSWORD);

export async function checkPassword(env, input) {
  const a = await sign(secretOf(env), "pw:" + String(input));
  const b = await sign(secretOf(env), "pw:" + env.ADMIN_PASSWORD);
  return safeEqual(a, b);
}

export async function makeCookie(env) {
  const exp = Date.now() + SESSION_MS;
  const sig = await sign(secretOf(env), "sess:" + exp);
  return `${COOKIE}=${exp}.${sig}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_MS / 1000}`;
}

export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

export async function isAdmin(request, env) {
  if (!adminConfigured(env)) return false;
  const raw = (request.headers.get("cookie") || "").split(";").map((s) => s.trim()).find((s) => s.startsWith(COOKIE + "="));
  if (!raw) return false;
  const [exp, sig] = raw.slice(COOKIE.length + 1).split(".");
  if (!/^\d+$/.test(exp || "") || Number(exp) < Date.now() || !sig) return false;
  return safeEqual(sig, await sign(secretOf(env), "sess:" + exp));
}

// POST-urile trebuie să vină de pe același site (protecție CSRF, împreună cu SameSite=Strict).
export const sameOrigin = (request) => request.headers.get("origin") === new URL(request.url).origin;

// Returnează un Response de eroare dacă accesul nu e permis, altfel null.
export async function guard(request, env, { write = false } = {}) {
  if (!adminConfigured(env)) return json({ error: "Panoul admin nu este configurat (lipsește ADMIN_PASSWORD)." }, 503);
  if (!env.DB) return json({ error: "Baza de date nu este conectată (binding DB)." }, 503);
  if (write && !sameOrigin(request)) return json({ error: "Cerere refuzată." }, 403);
  if (!(await isAdmin(request, env))) return json({ error: "Neautorizat." }, 401);
  return null;
}

export const STATUSES = ["noua", "confirmata", "in_lucru", "gata", "livrata", "anulata"];
