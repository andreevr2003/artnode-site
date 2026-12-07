// Dezabonare de pe lista de așteptare: link din email (GET) și „one-click” din Gmail/Outlook (POST).
import { esc } from "../_lib/mail.js";

async function unsubscribe(env, token) {
  if (!env.DB || !/^[0-9a-f]{32}$/.test(token || "")) return false;
  const r = await env.DB.prepare("UPDATE waitlist SET unsubscribed = 1 WHERE token = ?").bind(token).run();
  return (r.meta?.changes ?? 0) > 0;
}

const page = (title, text, origin) => new Response(
  `<!DOCTYPE html><html lang="ro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)} · ArtNode</title>
<style>body{font-family:system-ui,sans-serif;background:#f8efe2;color:#30251f;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px}main{max-width:440px;background:#fffaf3;border:1px solid #e5d5bd;border-radius:16px;padding:28px;text-align:center}h1{color:#8e2f3c;font-size:22px}a{color:#8e2f3c}</style></head>
<body><main><h1>${esc(title)}</h1><p>${esc(text)}</p><p><a href="${esc(origin)}/">Înapoi la ArtNode</a></p></main></body></html>`,
  { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
);

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const ok = await unsubscribe(env, url.searchParams.get("t"));
  return ok
    ? page("Te-ai dezabonat", "Nu îți mai trimitem emailuri despre lansare. Dacă te răzgândești, te poți înscrie din nou pe artnode.md/asteptare.", url.origin)
    : page("Link invalid", "Linkul de dezabonare nu este valid sau a expirat. Scrie-ne și te scoatem noi de pe listă.", url.origin);
}

export async function onRequestPost({ request, env }) {
  await unsubscribe(env, new URL(request.url).searchParams.get("t"));
  return new Response(null, { status: 204 });
}
