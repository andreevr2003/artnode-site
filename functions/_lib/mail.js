// Trimitere email prin Resend + șabloane pentru clienți.
export const esc = (v = "") =>
  String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const isEmail = (v) =>
  typeof v === "string" && v.length <= 254 && /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(v);

export const mailReady = (env) => !!(env.RESEND_API_KEY && env.ORDER_FROM);

export async function sendMail(env, { to, subject, html, attachments, replyTo }) {
  if (!mailReady(env) || !to) return false;
  try {
    const body = { from: env.ORDER_FROM, to: [to], subject, html };
    if (attachments?.length) body.attachments = attachments;
    if (replyTo) body.reply_to = replyTo;
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) console.error("Resend error", r.status, (await r.text()).slice(0, 300));
    return r.ok;
  } catch (e) {
    console.error("Resend fetch failed", e?.message);
    return false;
  }
}

function layout(title, bodyHtml, origin) {
  return `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#30251f;line-height:1.5">
    <h2 style="color:#8e2f3c;margin-bottom:8px">${esc(title)}</h2>
    ${bodyHtml}
    <hr style="border:0;border-top:1px solid #e5d5bd;margin:20px 0">
    <p style="font-size:12px;color:#6b4f3c">ArtNode · <a href="${esc(origin)}">${esc(origin.replace(/^https?:\/\//, ""))}</a></p>
  </div>`;
}

const STATUS_TEXT = {
  confirmata: ["Comanda ta a fost confirmată", "Am confirmat comanda ta și urmează să începem lucrul la tablou."],
  in_lucru: ["Tabloul tău este în lucru", "Am început să țesem portretul tău din ață. Te anunțăm când este gata."],
  gata: ["Tabloul tău este gata", "Portretul tău este gata. Te contactăm în curând pentru livrare sau ridicare."],
  livrata: ["Comanda a fost livrată", "Mulțumim că ai ales ArtNode! Ne-ar face plăcere să vedem tabloul la tine acasă."],
  anulata: ["Comanda a fost anulată", "Comanda ta a fost anulată. Dacă ai întrebări sau ai greșit ceva, răspunde la acest email sau contactează-ne."],
};

const orderBox = (o) =>
  `<p style="background:#f8efe2;border-radius:8px;padding:10px 14px;margin:12px 0">
    <b>Comanda #${esc(o.id)}</b><br>Total: ${esc(o.total)} lei · Plată: ${esc(o.payment || "-")}</p>`;

// Email de confirmare la plasarea comenzii
export function confirmationMail(o, origin) {
  return {
    subject: `Am primit comanda ta ArtNode #${o.id}`,
    html: layout(
      "Mulțumim pentru comandă!",
      `<p>Salut, ${esc(o.name)}!</p><p>Am primit comanda ta și o verificăm. Te vom anunța pe acest email la fiecare etapă (confirmare, lucru, gata, livrare).</p>${orderBox(o)}`,
      origin
    ),
  };
}

// Email la schimbarea statusului (sau null dacă statusul nu are mesaj)
export function statusMail(status, o, origin) {
  const t = STATUS_TEXT[status];
  if (!t) return null;
  return {
    subject: `Comanda ArtNode #${o.id}: ${t[0].toLowerCase()}`,
    html: layout(t[0], `<p>Salut, ${esc(o.name)}!</p><p>${esc(t[1])}</p>${orderBox(o)}`, origin),
  };
}

export function paidMail(o, origin) {
  return {
    subject: `Am primit plata pentru comanda ArtNode #${o.id}`,
    html: layout("Plata a fost primită", `<p>Salut, ${esc(o.name)}!</p><p>Am primit plata pentru comanda ta. Mulțumim!</p>${orderBox(o)}`, origin),
  };
}

// ---------- lista de așteptare ----------
// Textul scris în admin (simplu, fără HTML): rândurile goale despart paragrafele, linkurile devin clicabile.
export function textToHtml(text) {
  return String(text).trim().split(/\n\s*\n/).map((p) =>
    `<p>${esc(p.trim()).replace(/\n/g, "<br>").replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#8e2f3c">$1</a>')}</p>`
  ).join("");
}

export function waitlistMail({ subject, body, name, origin, unsubUrl }) {
  const hello = name ? `<p>Salut, ${esc(name)}!</p>` : "";
  const unsub = `<p style="font-size:12px;color:#6b4f3c">Primești acest email pentru că te-ai înscris pe lista de așteptare ArtNode. <a href="${esc(unsubUrl)}" style="color:#6b4f3c">Dezabonează-te</a></p>`;
  return { subject, html: layout(subject, hello + textToHtml(body), origin) + unsub };
}

// Până la 100 de emailuri într-un singur apel Resend (/emails/batch). Totul sau nimic.
export async function sendBatch(env, emails) {
  if (!mailReady(env)) return { ok: false, error: "Emailul nu este configurat (RESEND_API_KEY / ORDER_FROM)." };
  try {
    const r = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(emails.map((e) => ({ from: env.ORDER_FROM, ...e }))),
    });
    if (r.ok) return { ok: true };
    const t = await r.text();
    let msg = t.slice(0, 300);
    try { msg = JSON.parse(t).message || msg; } catch {}
    console.error("Resend batch error", r.status, msg);
    return { ok: false, status: r.status, error: msg };
  } catch (e) {
    return { ok: false, error: e?.message || "Resend nu răspunde." };
  }
}
