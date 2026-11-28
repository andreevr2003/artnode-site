import { json, guard } from "../../_lib/auth.js";

// ?id=XXXX            -> detaliile comenzii
// ?id=XXXX&item=0&file=image  -> imaginea portretului
// ?id=XXXX&item=0&file=guide  -> fișierul text cu pașii de țesere
export async function onRequestGet({ request, env }) {
  const denied = await guard(request, env);
  if (denied) return denied;
  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  if (!/^[A-Z0-9]{8}$/.test(id)) return json({ error: "ID invalid." }, 400);

  const file = url.searchParams.get("file");
  if (file) {
    const idx = Number(url.searchParams.get("item"));
    if (!Number.isInteger(idx) || idx < 0) return json({ error: "Articol invalid." }, 400);
    const row = await env.DB.prepare("SELECT image, guide FROM order_items WHERE order_id = ? AND idx = ?").bind(id, idx).first();
    if (!row) return json({ error: "Nu există." }, 404);
    if (file === "guide") {
      return new Response(row.guide || "", {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": `attachment; filename="artnode-${id}-pasi-${idx + 1}.txt"`,
          "Cache-Control": "no-store",
        },
      });
    }
    if (file === "image") {
      const m = String(row.image).match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
      if (!m) return json({ error: "Imagine invalidă." }, 404);
      const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
      return new Response(bytes, { headers: { "Content-Type": m[1], "Cache-Control": "private, max-age=3600" } });
    }
    return json({ error: "Fișier necunoscut." }, 400);
  }

  const order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(id).first();
  if (!order) return json({ error: "Comanda nu există." }, 404);
  const { results } = await env.DB.prepare(
    "SELECT idx, summary, quantity, unit_price, mono, length(guide) AS guide_len FROM order_items WHERE order_id = ? ORDER BY idx"
  ).bind(id).all();
  return json({ order, items: results });
}
