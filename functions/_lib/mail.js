// Trimitere email prin Resend + șabloane pentru clienți.
export const esc = (v = "") =>
  String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const isEmail = (v) =>
  typeof v === "string" && v.length <= 254 && /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(v);

export const mailReady = (env) => !!(env.RESEND_API_KEY && env.ORDER_FROM);

export async function sendMail(env, { to, subject, html, attachments, replyTo, headers }) {
  if (!mailReady(env) || !to) return false;
  try {
    const body = { from: env.ORDER_FROM, to: [to], subject, html };
    if (attachments?.length) body.attachments = attachments;
    if (replyTo) body.reply_to = replyTo;
    if (headers) body.headers = headers;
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
    <b>Comanda #${esc(o.id)}</b><br>${o.discount ? `Reducere (cod ${esc(o.discount_code)}): −${esc(o.discount)} lei<br>` : ""}Total: ${esc(o.total)} lei · Plată: ${esc(o.payment || "-")}</p>`;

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
  return { subject, html: layout(subject, hello + textToHtml(body) + unsub, origin) };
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

// Emailul de bun venit pe lista de așteptare, cu codul personal de reducere.
export function welcomeMail({ name, code, origin, unsubUrl }) {
  const box = `<div style="background:#f8efe2;border:2px dashed #8e2f3c;border-radius:12px;padding:16px;margin:16px 0;text-align:center">
    <div style="font-size:13px;color:#6b4f3c">Codul tău personal</div>
    <div style="font:700 28px/1.3 'Courier New',monospace;letter-spacing:3px;color:#8e2f3c">${esc(code)}</div>
    <div style="font-size:14px">−10% la un portret</div></div>`;
  const body = `<p>Salut, ${esc(name)}!</p>
    <p>Ești pe lista de așteptare ArtNode. Te anunțăm pe acest email imediat ce deschidem comenzile.</p>
    <p>Ca mulțumire, ai un cod personal de reducere:</p>${box}
    <p>Îl introduci în coș, la comandă, în câmpul <b>„Cod de reducere”</b>. Reducerea de 10% se aplică la un portret (cel mai scump din coș), o singură dată. Codul e doar al tău.</p>
    <p>Până atunci, poți încerca gratis cum ar arăta portretul tău din ață: <a href="${esc(origin)}/asteptare" style="color:#8e2f3c">${esc(origin.replace(/^https?:\/\//, ""))}/asteptare</a></p>`;
  const unsub = `<p style="font-size:12px;color:#6b4f3c">Primești acest email pentru că te-ai înscris pe lista de așteptare ArtNode. <a href="${esc(unsubUrl)}" style="color:#6b4f3c">Dezabonează-te</a></p>`;
  return { subject: `Codul tău ArtNode: −10% la portret (${code})`, html: layout("Bun venit pe lista ArtNode!", body + unsub, origin) };
}
