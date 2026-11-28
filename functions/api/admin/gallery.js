import { json, guard } from "../../_lib/auth.js";

const MAX_ITEMS = 60;
const MAX_IMAGE_CHARS = 2_200_000; // ~1,6 MB de imagine (limita unui rând D1 este 2 MB)

export async function onRequestGet({ request, env }) {
  const denied = await guard(request, env);
  if (denied) return denied;
  const { results } = await env.DB.prepare("SELECT id, title, created_at FROM gallery ORDER BY id DESC").all();
  return json({ items: results });
}

// { title, image }  -> adaugă;  { action: "delete", id } -> șterge
export async function onRequestPost({ request, env }) {
  const denied = await guard(request, env, { write: true });
  if (denied) return denied;
  let b;
  try { b = await request.json(); } catch { return json({ error: "Cerere invalidă." }, 400); }

  if (b?.action === "delete") {
    const id = Number(b.id);
    if (!Number.isInteger(id) || id < 1) return json({ error: "ID invalid." }, 400);
    await env.DB.prepare("DELETE FROM gallery WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }

  if (typeof b?.image !== "string" || !/^data:image\/(jpeg|png|webp);base64,/.test(b.image)) return json({ error: "Imagine invalidă." }, 400);
  if (b.image.length > MAX_IMAGE_CHARS) return json({ error: "Imaginea este prea mare." }, 413);
  const title = typeof b.title === "string" ? b.title.trim().slice(0, 120) : "";
  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM gallery").first();
  if (count.n >= MAX_ITEMS) return json({ error: `Maxim ${MAX_ITEMS} de lucrări în galerie.` }, 400);
  const r = await env.DB.prepare("INSERT INTO gallery (created_at, title, image) VALUES (?, ?, ?)").bind(new Date().toISOString(), title, b.image).run();
  return json({ ok: true, id: r.meta?.last_row_id });
}
