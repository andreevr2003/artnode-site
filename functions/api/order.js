const MAX_BODY_BYTES = 8 * 1024 * 1024;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

export async function onRequestPost({ request, env }) {
  if (!env.RESEND_API_KEY || !env.ORDER_TO || !env.ORDER_FROM) {
    return json({ error: "Serviciul de comenzi nu este configurat încă." }, 503);
  }
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) return json({ error: "Format invalid." }, 415);
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BODY_BYTES) return json({ error: "Imaginile sunt prea mari. Încearcă un portret cu dimensiune mai mică." }, 413);

  let data;
  try { data = await request.json(); } catch { return json({ error: "Datele comenzii nu sunt valide." }, 400); }
  const customer = data?.customer;
  const items = data?.items;
  if (!customer?.name || !customer?.phone || !customer?.address || !Array.isArray(items) || items.length < 1 || items.length > 5) {
    return json({ error: "Completează numele, telefonul, adresa și verifică produsele din coș." }, 400);
  }
  if (items.some((i) => !i || typeof i.summary !== "string" || !Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > 10 || typeof i.image !== "string" || !/^data:image\/(jpeg|png|webp);base64,/.test(i.image))) {
    return json({ error: "Unul dintre portrete nu este valid. Reîncarcă portretul în coș și încearcă din nou." }, 400);
  }

  const orderId = crypto.randomUUID().slice(0, 8).toUpperCase();
  const total = Number(data.total);
  if (!Number.isFinite(total) || total <= 0 || total > 1000000) return json({ error: "Totalul comenzii nu este valid." }, 400);

  const attachments = items.map((item, index) => {
    const match = item.image.match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
    const ext = match[1] === "jpeg" ? "jpg" : match[1];
    return { filename: `artnode-${orderId}-portret-${index + 1}.${ext}`, content: match[2] };
  });
  const itemRows = items.map((item, index) => `
    <h3>Portret ${index + 1} × ${item.quantity}</h3>
    <pre style="white-space:pre-wrap;font-family:Arial,sans-serif">${escapeHtml(item.summary)}</pre>
    <p>Preț unitar: ${escapeHtml(item.unitPrice)} MDL</p>
    <p>Imaginea este atașată emailului.</p>
  `).join("");
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:720px;margin:auto;color:#30251f">
      <h1>Comandă nouă ArtNode #${orderId}</h1>
      <h2>Date client</h2>
      <p><b>Nume:</b> ${escapeHtml(customer.name)}</p>
      <p><b>Telefon:</b> ${escapeHtml(customer.phone)}</p>
      <p><b>Adresă:</b> ${escapeHtml(customer.address)}</p>
      <p><b>Plată:</b> ${escapeHtml(data.payment || "Nespecificată")}</p>
      ${customer.note ? `<p><b>Observații:</b> ${escapeHtml(customer.note)}</p>` : ""}
      ${itemRows}
      <h2>Total: ${escapeHtml(total)} MDL</h2>
    </div>`;

  const resendResponse = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Authorization": `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.ORDER_FROM,
      to: [env.ORDER_TO],
      subject: `Comandă nouă ArtNode #${orderId}`,
      html,
      attachments,
    }),
  });
  if (!resendResponse.ok) {
    // Nu expunem cheia sau răspunsul furnizorului în browser.
    return json({ error: "Emailul nu a putut fi trimis momentan. Încearcă din nou puțin mai târziu." }, 502);
  }
  return json({ ok: true, orderId }, 201);
}
