import { json, guard, STATUSES } from "../../_lib/auth.js";

// Lista comenzilor (fără imagini)
export async function onRequestGet({ request, env }) {
  const denied = await guard(request, env);
  if (denied) return denied;
  const { results } = await env.DB.prepare(
    `SELECT o.id, o.created_at, o.status, o.paid, o.name, o.phone, o.address, o.payment, o.note, o.total,
            (SELECT COUNT(*) FROM order_items i WHERE i.order_id = o.id) AS items
       FROM orders o ORDER BY o.created_at DESC LIMIT 500`
  ).all();
  return json({ orders: results });
}

// Schimbă statusul și/sau marcajul „plătit”
export async function onRequestPost({ request, env }) {
  const denied = await guard(request, env, { write: true });
  if (denied) return denied;
  let b;
  try { b = await request.json(); } catch { return json({ error: "Cerere invalidă." }, 400); }
  if (!/^[A-Z0-9]{8}$/.test(b?.id || "")) return json({ error: "ID invalid." }, 400);
  const sets = [], vals = [];
  if (b.status !== undefined) {
    if (!STATUSES.includes(b.status)) return json({ error: "Status invalid." }, 400);
    sets.push("status = ?"); vals.push(b.status);
  }
  if (b.paid !== undefined) { sets.push("paid = ?"); vals.push(b.paid ? 1 : 0); }
  if (!sets.length) return json({ error: "Nimic de actualizat." }, 400);
  const r = await env.DB.prepare(`UPDATE orders SET ${sets.join(", ")} WHERE id = ?`).bind(...vals, b.id).run();
  if (!r.meta?.changes) return json({ error: "Comanda nu există." }, 404);
  return json({ ok: true });
}
