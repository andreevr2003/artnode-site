import { json, guard, STATUSES } from "../../_lib/auth.js";
import { sendMail, statusMail, paidMail, isEmail, mailReady } from "../../_lib/mail.js";

// Lista comenzilor (fără imagini)
export async function onRequestGet({ request, env }) {
  const denied = await guard(request, env);
  if (denied) return denied;
  const { results } = await env.DB.prepare(
    `SELECT o.id, o.created_at, o.status, o.paid, o.name, o.phone, o.email, o.address, o.payment, o.note, o.total, o.discount_code, o.discount,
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
  const before = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(b.id).first();
  if (!before) return json({ error: "Comanda nu există." }, 404);
  await env.DB.prepare(`UPDATE orders SET ${sets.join(", ")} WHERE id = ?`).bind(...vals, b.id).run();

  // Anunțăm clientul pe email (dacă are adresă, Resend e configurat și nu s-a debifat „Trimite email”)
  let emailed = null;
  const origin = new URL(request.url).origin;
  if (b.notify !== false && isEmail(before.email) && mailReady(env)) {
    const jobs = [];
    if (b.status !== undefined && b.status !== before.status && b.status !== "noua") {
      const m = statusMail(b.status, before, origin);
      if (m) jobs.push(m);
    }
    if (b.paid !== undefined && b.paid && !before.paid) jobs.push(paidMail(before, origin));
    if (jobs.length) {
      const res = await Promise.all(jobs.map((m) => sendMail(env, { to: before.email, subject: m.subject, html: m.html, replyTo: env.REPLY_TO })));
      emailed = res.every(Boolean);
    }
  }
  return json({ ok: true, emailed });
}
