// Lista de așteptare în admin.
// GET                 -> statistici, ultimele înscrieri, anunțurile trimise
// GET ?format=csv     -> toată lista (pentru Excel)
// POST {action:"test", subject, body}   -> trimite anunțul doar la ORDER_TO (tu), ca să vezi cum arată
// POST {action:"create", subject, body} -> salvează un anunț nou (nu trimite nimic)
// POST {action:"send", campaign}        -> trimite următoarea tranșă (max. 100) celor care nu l-au primit încă
import { json, guard } from "../../_lib/auth.js";
import { sendBatch, sendMail, waitlistMail, welcomeMail } from "../../_lib/mail.js";

const BATCH = 100; // limita Resend /emails/batch; pe planul gratuit e și limita pe zi

const remaining = (env, cid) =>
  env.DB.prepare("SELECT COUNT(*) AS n FROM waitlist WHERE unsubscribed = 0 AND last_campaign < ?").bind(cid).first().then((r) => r.n);

const csvCell = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@]/.test(s)) s = "'" + s; // Excel nu trebuie să execute formule venite din formular
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function onRequestGet({ request, env }) {
  const denied = await guard(request, env);
  if (denied) return denied;
  const url = new URL(request.url);

  if (url.searchParams.get("format") === "csv") {
    const { results } = await env.DB.prepare("SELECT created_at, email, name, src, unsubscribed, code, code_order FROM waitlist ORDER BY id").all();
    const rows = [["data", "email", "nume", "sursa", "dezabonat", "cod", "folosit la comanda"], ...results.map((r) => [r.created_at, r.email, r.name, r.src, r.unsubscribed ? "da" : "", r.code, r.code_order])];
    return new Response("﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="artnode-lista-asteptare-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const [tot, bySrc, recent, camps] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS total, SUM(unsubscribed = 0) AS active, SUM(code_order IS NOT NULL) AS used, SUM(unsubscribed = 0 AND code IS NOT NULL AND code_order IS NULL AND code_mailed_at IS NULL) AS unmailed FROM waitlist").first(),
    env.DB.prepare("SELECT src, COUNT(*) AS n FROM waitlist WHERE unsubscribed = 0 GROUP BY src ORDER BY n DESC").all(),
    env.DB.prepare("SELECT created_at, email, name, src, unsubscribed, code, code_order, code_mailed_at FROM waitlist ORDER BY id DESC LIMIT 200").all(),
    env.DB.prepare("SELECT id, created_at, subject, sent FROM waitlist_campaigns ORDER BY id DESC LIMIT 10").all(),
  ]);
  const campaigns = await Promise.all(camps.results.map(async (c) => ({ ...c, remaining: await remaining(env, c.id) })));
  return json({ total: tot.total || 0, active: tot.active || 0, used: tot.used || 0, unmailed: tot.unmailed || 0, bySrc: bySrc.results, recent: recent.results, campaigns, mailTo: env.ORDER_TO ? "da" : "" });
}

export async function onRequestPost({ request, env }) {
  const denied = await guard(request, env, { write: true });
  if (denied) return denied;
  let b;
  try { b = await request.json(); } catch { return json({ error: "Cerere invalidă." }, 400); }
  const origin = new URL(request.url).origin;
  const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

  if (b?.action === "test" || b?.action === "create") {
    const subject = text(b.subject, 150), body = text(b.body, 10000);
    if (!subject || !body) return json({ error: "Scrie subiectul și textul anunțului." }, 400);
    if (b.action === "test") {
      if (!env.ORDER_TO) return json({ error: "Lipsește ORDER_TO: nu știu unde să trimit testul." }, 503);
      const m = waitlistMail({ subject: "[TEST] " + subject, body, name: "Prenume", origin, unsubUrl: origin + "/api/dezabonare?t=test" });
      const ok = await sendMail(env, { to: env.ORDER_TO, ...m });
      return ok ? json({ ok: true }) : json({ error: "Testul nu a putut fi trimis (vezi setările Resend)." }, 502);
    }
    const r = await env.DB.prepare("INSERT INTO waitlist_campaigns (created_at, subject, body) VALUES (?, ?, ?)").bind(new Date().toISOString(), subject, body).run();
    const id = r.meta?.last_row_id;
    return json({ ok: true, campaign: id, remaining: await remaining(env, id) });
  }

  if (b?.action === "send") {
    const cid = Number(b.campaign);
    if (!Number.isInteger(cid) || cid < 1) return json({ error: "Anunț invalid." }, 400);
    const c = await env.DB.prepare("SELECT id, subject, body FROM waitlist_campaigns WHERE id = ?").bind(cid).first();
    if (!c) return json({ error: "Anunțul nu există." }, 404);
    const { results: to } = await env.DB.prepare(
      "SELECT id, email, name, token FROM waitlist WHERE unsubscribed = 0 AND last_campaign < ? ORDER BY id LIMIT ?"
    ).bind(cid, BATCH).all();
    if (!to.length) return json({ ok: true, sent: 0, remaining: 0 });
    const emails = to.map((p) => {
      const unsubUrl = `${origin}/api/dezabonare?t=${p.token}`;
      return {
        to: [p.email], ...waitlistMail({ subject: c.subject, body: c.body, name: p.name, origin, unsubUrl }),
        headers: { "List-Unsubscribe": `<${unsubUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
        ...(env.REPLY_TO ? { reply_to: env.REPLY_TO } : {}),
      };
    });
    const res = await sendBatch(env, emails);
    if (!res.ok) {
      const quota = res.status === 429 || /quota|limit/i.test(res.error || "");
      return json({ error: quota ? `Resend a refuzat: limita de emailuri e atinsă (${res.error}). Continuă mai târziu (pe planul gratuit: 100 pe zi).` : `Resend a refuzat trimiterea: ${res.error}` }, 502);
    }
    // marcăm exact tranșa trimisă: id-urile sunt consecutive în ordinea selecției (fără limita de 100 de parametri D1)
    await env.DB.prepare("UPDATE waitlist SET last_campaign = ? WHERE id BETWEEN ? AND ? AND unsubscribed = 0 AND last_campaign < ?")
      .bind(cid, to[0].id, to[to.length - 1].id, cid).run();
    await env.DB.prepare("UPDATE waitlist_campaigns SET sent = sent + ? WHERE id = ?").bind(to.length, cid).run();
    return json({ ok: true, sent: to.length, remaining: await remaining(env, cid) });
  }

  // emailurile cu cod care n-au plecat la înscriere (ex. limita zilnică Resend): următoarea tranșă de max. 100
  if (b?.action === "resendCodes") {
    const { results: to } = await env.DB.prepare(
      "SELECT id, email, name, token, code FROM waitlist WHERE unsubscribed = 0 AND code IS NOT NULL AND code_order IS NULL AND code_mailed_at IS NULL ORDER BY id LIMIT ?"
    ).bind(BATCH).all();
    if (!to.length) return json({ ok: true, sent: 0, remaining: 0 });
    const emails = to.map((p) => {
      const unsubUrl = `${origin}/api/dezabonare?t=${p.token}`;
      return { to: [p.email], ...welcomeMail({ name: p.name, code: p.code, origin, unsubUrl }),
        headers: { "List-Unsubscribe": `<${unsubUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }, ...(env.REPLY_TO ? { reply_to: env.REPLY_TO } : {}) };
    });
    const res = await sendBatch(env, emails);
    if (!res.ok) return json({ error: `Resend a refuzat trimiterea: ${res.error}` }, 502);
    await env.DB.prepare("UPDATE waitlist SET code_mailed_at = ? WHERE id BETWEEN ? AND ? AND code_mailed_at IS NULL AND code IS NOT NULL AND unsubscribed = 0 AND code_order IS NULL")
      .bind(new Date().toISOString(), to[0].id, to[to.length - 1].id).run();
    const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM waitlist WHERE unsubscribed = 0 AND code IS NOT NULL AND code_order IS NULL AND code_mailed_at IS NULL").first();
    return json({ ok: true, sent: to.length, remaining: left.n });
  }

  return json({ error: "Acțiune necunoscută." }, 400);
}
