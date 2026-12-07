// Setări de site citite din config.js (același fișier pe care îl folosesc paginile).
// modAsteptare: "da" -> comenzile sunt închise, pagina principală duce la /asteptare.
export async function waitMode(env, request) {
  try {
    const res = env.ASSETS ? await env.ASSETS.fetch(new URL("/config.js", request.url)) : null;
    if (!res || !res.ok) return false;
    return /\bmodAsteptare\s*:\s*["']da["']/.test(await res.text());
  } catch (e) {
    console.error("config.js nu a putut fi citit:", e?.message);
    return false;
  }
}
