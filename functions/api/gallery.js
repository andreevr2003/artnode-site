// Lista publică a lucrărilor din galerie (fără imagini; acestea vin din /api/gallery/image)
export async function onRequestGet({ env }) {
  if (!env.DB) return new Response(JSON.stringify({ items: [] }), { headers: { "Content-Type": "application/json" } });
  try {
    const { results } = await env.DB.prepare("SELECT id, title FROM gallery ORDER BY id DESC LIMIT 100").all();
    return new Response(JSON.stringify({ items: results }), {
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=60" },
    });
  } catch {
    return new Response(JSON.stringify({ items: [] }), { headers: { "Content-Type": "application/json" } });
  }
}
