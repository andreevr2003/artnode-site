import { esc as escapeHtml, isEmail, mailReady, sendMail, confirmationMail } from "../_lib/mail.js";
import { waitMode } from "../_lib/site.js";
import { normCode, checkCode, discountFor } from "../_lib/discount.js";

const MAX_BODY_BYTES = 8 * 1024 * 1024;
const MAX_GUIDE_CHARS = 600000;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function textToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

// Prețurile reale se citesc din config.js (același fișier pe care îl folosește pagina),
// ca un client să nu poată trimite alt preț. Valorile de mai jos sunt doar rezervă.
const PRICE_DEFAULTS = { pretMono: 900, pretColorUna: 1549, pretColorMulte: 1799, supraFire: 100 };
async function loadPrices(env, request) {
  const prices = { ...PRICE_DEFAULTS };
  try {
    const res = env.ASSETS ? await env.ASSETS.fetch(new URL("/config.js", request.url)) : null;
    if (res && res.ok) {
      const txt = await res.text();
      for (const k of Object.keys(prices)) {
        const m = txt.match(new RegExp("\\b" + k + "\\s*:\\s*[\"']?(\\d+)"));
        if (m) prices[k] = Number(m[1]);
      }
    }
  } catch (e) { console.error("config.js nu a putut fi citit:", e?.message); }
  return prices;
}
function allowedPrices(p, mono) {
  const base = mono ? [p.pretMono] : [p.pretColorUna, p.pretColorMulte];
  return base.flatMap((b) => [b, b + p.supraFire]);
}

// Protecție contra comenzilor false: cel mult MAX_ORDERS comenzi la 15 minute de pe aceeași adresă IP.
// Folosește tabelul login_attempts (cheie "order:<ip>"). Fereastra e aceeași ca la login,
// fiindcă login.js șterge toate rândurile mai vechi de 15 minute.
const MAX_ORDERS = 5;
const ORDER_WINDOW_MS = 15 * 60 * 1000;
async function tooManyOrders(env, request) {
  if (!env.DB) return false;
  const key = "order:" + (request.headers.get("CF-Connecting-IP") || "necunoscut");
  try {
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND ts >= ?")
      .bind(key, Date.now() - ORDER_WINDOW_MS).first();
    if (row && row.n >= MAX_ORDERS) return true;
    await env.DB.prepare("INSERT INTO login_attempts (ip, ts) VALUES (?, ?)").bind(key, Date.now()).run();
  } catch (e) { console.error("limita de comenzi:", e?.message); } // nu blocăm comenzile reale dacă tabelul lipsește
  return false;
}

export async function onRequestPost({ request, env }) {
  if (await waitMode(env, request)) return json({ error: "Comenzile se deschid în curând. Înscrie-te pe artnode.md/asteptare și te anunțăm." }, 503);
  const emailReady = mailReady(env) && !!env.ORDER_TO;
  if (!emailReady && !env.DB) return json({ error: "Serviciul de comenzi nu este configurat încă." }, 503);

  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) return json({ error: "Format invalid." }, 415);
  if (Number(request.headers.get("content-length") || 0) > MAX_BODY_BYTES) {
    return json({ error: "Imaginile sunt prea mari. Încearcă un portret cu dimensiune mai mică." }, 413);
  }
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return json({ error: "Imaginile sunt prea mari. Încearcă un portret cu dimensiune mai mică." }, 413);

  let data;
  try { data = JSON.parse(raw); } catch { return json({ error: "Datele comenzii nu sunt valide." }, 400); }
  if (data?.hp) return json({ error: "Comanda nu a putut fi trimisă." }, 400); // câmp capcană pentru roboți
  const customer = data?.customer;
  const items = data?.items;
  const str = (v, max) => typeof v === "string" && v.length > 0 && v.length <= max;
  if (!isEmail(customer?.email)) return json({ error: "Introdu o adresă de email validă." }, 400);
  if (!str(customer?.name, 200) || !str(customer?.phone, 60) || !str(customer?.address, 500) || !Array.isArray(items) || items.length < 1 || items.length > 5) {
    return json({ error: "Completează numele, telefonul, adresa și verifică produsele din coș." }, 400);
  }
  if (customer.note && (typeof customer.note !== "string" || customer.note.length > 2000)) {
    return json({ error: "Observațiile sunt prea lungi." }, 400);
  }
  if (items.some((i) =>
    !i || typeof i.summary !== "string" || i.summary.length > 5000 ||
    !Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > 10 ||
    !Number.isFinite(Number(i.unitPrice)) || Number(i.unitPrice) <= 0 ||
    typeof i.image !== "string" || !/^data:image\/(jpeg|png|webp);base64,/.test(i.image) ||
    (i.guide !== undefined && (typeof i.guide !== "string" || i.guide.length > MAX_GUIDE_CHARS))
  )) {
    return json({ error: "Unul dintre portrete nu este valid. Reîncarcă portretul în coș și încearcă din nou." }, 400);
  }

  if (data.acceptTerms !== true) {
    return json({ error: "Bifează că ești de acord cu Termenii și condițiile." }, 400);
  }
  const prices = await loadPrices(env, request);
  if (items.some((i) => !allowedPrices(prices, !!i.mono).includes(Math.round(Number(i.unitPrice))))) {
    return json({ error: "Prețurile s-au actualizat. Reîncarcă pagina și adaugă din nou portretul în coș." }, 400);
  }

  // cod personal de reducere (lista de așteptare): −10% la un portret, cel mai scump din coș
  let discountCode = null, discount = 0;
  if (data.discountCode) {
    if (!env.DB) return json({ error: "Codurile de reducere nu sunt disponibile momentan." }, 503);
    discountCode = normCode(data.discountCode);
    const chk = await checkCode(env, discountCode);
    if (!chk.ok) return json({ error: chk.error }, 400);
    discount = discountFor(items.map((i) => Math.round(Number(i.unitPrice))));
  }
  const total = Number(data.total);
  const expected = items.reduce((s, i) => s + i.quantity * Number(i.unitPrice), 0) - discount;
  if (!Number.isFinite(total) || total <= 0 || total > 1000000 || Math.round(total) !== Math.round(expected)) {
    return json({ error: "Totalul comenzii nu este valid." }, 400);
  }
  if (await tooManyOrders(env, request)) {
    return json({ error: "Ai trimis mai multe comenzi într-un timp scurt. Încearcă din nou peste 15 minute sau scrie-ne." }, 429);
  }
  const payment = typeof data.payment === "string" ? data.payment.slice(0, 120) : "Nespecificată";
  const note = customer.note || "";
  const orderId = crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
  // consumăm codul ÎNAINTE de a salva comanda: două comenzi simultane cu același cod -> doar una trece
  if (discountCode) {
    const claim = await env.DB.prepare("UPDATE waitlist SET code_order = ? WHERE code = ? AND code_order IS NULL").bind(orderId, discountCode).run();
    if ((claim.meta?.changes ?? 0) !== 1) return json({ error: "Acest cod de reducere a fost deja folosit." }, 400);
  }

  // 1) Salvăm comanda în baza de date (dacă e conectată), ca să nu se piardă.
  let saved = false;
  if (env.DB) {
    const insertItems = () =>
        items.map((it, idx) =>
          env.DB.prepare(
            "INSERT INTO order_items (order_id, idx, summary, quantity, unit_price, mono, image, guide) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
          ).bind(orderId, idx, it.summary, it.quantity, Math.round(Number(it.unitPrice)), it.mono ? 1 : 0, it.image, it.guide || "")
        );
    const createdAt = new Date().toISOString();
    try {
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO orders (id, created_at, status, paid, name, phone, email, address, payment, note, total, discount_code, discount) VALUES (?, ?, 'noua', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        ).bind(orderId, createdAt, customer.name, customer.phone, customer.email, customer.address, payment, note, Math.round(total), discountCode, discount),
        ...insertItems(),
      ]);
      saved = true;
    } catch (e0) {
      console.error("D1 insert (cu reducere) a eșuat:", e0?.message);
    }
    if (!saved) try {
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO orders (id, created_at, status, paid, name, phone, email, address, payment, note, total) VALUES (?, ?, 'noua', 0, ?, ?, ?, ?, ?, ?, ?)"
        ).bind(orderId, createdAt, customer.name, customer.phone, customer.email, customer.address, payment, note, Math.round(total)),
        ...insertItems(),
      ]);
      saved = true;
    } catch (e) {
      console.error("D1 insert (cu email) a eșuat:", e?.message);
      try { // baza nu a fost migrată încă (lipsește coloana email): salvăm fără ea
        await env.DB.batch([
          env.DB.prepare(
            "INSERT INTO orders (id, created_at, status, paid, name, phone, address, payment, note, total) VALUES (?, ?, 'noua', 0, ?, ?, ?, ?, ?, ?)"
          ).bind(orderId, createdAt, customer.name, customer.phone, customer.address, payment, note, Math.round(total)),
          ...insertItems(),
        ]);
        saved = true;
      } catch (e2) {
        console.error("D1 insert failed", e2?.message);
      }
    }
  }

  // 2) Trimitem emailul cu imaginile și fișierele cu pașii de țesere.
  let emailed = false;
  if (emailReady) {
    const attachments = [];
    items.forEach((item, index) => {
      const match = item.image.match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
      const ext = match[1] === "jpeg" ? "jpg" : match[1];
      attachments.push({ filename: `artnode-${orderId}-portret-${index + 1}.${ext}`, content: match[2] });
      if (item.guide) {
        attachments.push({ filename: `artnode-${orderId}-pasi-${index + 1}.txt`, content: textToBase64(item.guide) });
      }
    });
    const itemRows = items.map((item, index) => `
      <h3>Portret ${index + 1} × ${item.quantity}</h3>
      <pre style="white-space:pre-wrap;font-family:Arial,sans-serif">${escapeHtml(item.summary)}</pre>
      <p>Preț unitar: ${escapeHtml(item.unitPrice)} MDL</p>
      <p>Atașat: <b>artnode-${orderId}-portret-${index + 1}</b> (imaginea)${item.guide ? ` și <b>artnode-${orderId}-pasi-${index + 1}.txt</b> (pașii de țesere)` : " (fără fișier cu pași)"}.</p>
    `).join("");
    const adminUrl = new URL(request.url).origin + "/admin";
    const html = `
      <div style="font-family:Arial,sans-serif;max-width:720px;margin:auto;color:#30251f">
        <h1>Comandă nouă ArtNode #${orderId}</h1>
        <h2>Date client</h2>
        <p><b>Nume:</b> ${escapeHtml(customer.name)}</p>
        <p><b>Telefon:</b> ${escapeHtml(customer.phone)}</p>
        <p><b>Email:</b> ${escapeHtml(customer.email)}</p>
        <p><b>Adresă:</b> ${escapeHtml(customer.address)}</p>
        <p><b>Plată:</b> ${escapeHtml(payment)}</p>
        ${note ? `<p><b>Observații:</b> ${escapeHtml(note)}</p>` : ""}
        ${itemRows}
        ${discount ? `<p><b>Reducere:</b> cod ${escapeHtml(discountCode)}, −${escapeHtml(discount)} MDL (10% la un portret)</p>` : ""}
        <h2>Total: ${escapeHtml(Math.round(total))} MDL</h2>
        ${saved ? `<p><a href="${escapeHtml(adminUrl)}">Deschide panoul de administrare</a></p>` : ""}
      </div>`;
    const [ownerOk] = await Promise.all([
      sendMail(env, { to: env.ORDER_TO, subject: `Comandă nouă ArtNode #${orderId}`, html, attachments, replyTo: customer.email }),
      (() => {
        const m = confirmationMail({ id: orderId, name: customer.name, total: Math.round(total), payment, discount, discount_code: discountCode }, new URL(request.url).origin);
        return sendMail(env, { to: customer.email, subject: m.subject, html: m.html, replyTo: env.REPLY_TO });
      })(),
    ]);
    emailed = ownerOk;
    if (saved && env.DB) {
      try { await env.DB.prepare("UPDATE orders SET email_sent = ? WHERE id = ?").bind(emailed ? 1 : 0, orderId).run(); } catch {}
    }
  }

  if (!saved && !emailed) {
    // comanda nu a ajuns nicăieri: eliberăm codul, ca să poată fi folosit la reîncercare
    if (discountCode) { try { await env.DB.prepare("UPDATE waitlist SET code_order = NULL WHERE code = ? AND code_order = ?").bind(discountCode, orderId).run(); } catch {} }
    // Nu expunem cheia sau răspunsul furnizorului în browser.
    return json({ error: "Comanda nu a putut fi trimisă momentan. Încearcă din nou puțin mai târziu." }, 502);
  }
  return json({ ok: true, orderId }, 201);
}
