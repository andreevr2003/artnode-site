export async function onRequestGet({ request, env }) {
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!env.DB || !Number.isInteger(id) || id < 1) return new Response("Not found", { status: 404 });
  const row = await env.DB.prepare("SELECT image FROM gallery WHERE id = ?").bind(id).first();
  const m = row && String(row.image).match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m) return new Response("Not found", { status: 404 });
  const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
  return new Response(bytes, { headers: { "Content-Type": m[1], "Cache-Control": "public, max-age=86400" } });
}
