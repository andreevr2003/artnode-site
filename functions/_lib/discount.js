// Coduri personale de reducere pentru lista de așteptare.
// Regula: −10% la UN singur portret (cel mai scump din coș), o singură folosire, fără expirare.
export const DISCOUNT_PERCENT = 10;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // fără 0/O, 1/I, ca să nu se confunde la tastare

export function newCode() {
  const r = crypto.getRandomValues(new Uint8Array(6));
  return "AN-" + [...r].map((b) => ALPHABET[b % ALPHABET.length]).join("");
}

// „an-abc 123” -> „AN-ABC123”; null dacă nu are forma unui cod
export function normCode(v) {
  if (typeof v !== "string") return null;
  let s = v.toUpperCase().replace(/[\s_]/g, "");
  if (/^AN[A-Z0-9]{6}$/.test(s)) s = "AN-" + s.slice(2);
  return /^AN-[A-Z0-9]{6}$/.test(s) ? s : null;
}

// reducerea în lei: 10% din prețul celui mai scump portret (o bucată)
export const discountFor = (unitPrices) => Math.round((Math.max(0, ...unitPrices) * DISCOUNT_PERCENT) / 100);

// { ok:true } sau { error } — fără să consume codul
export async function checkCode(env, code) {
  if (!code) return { error: "Codul de reducere nu are forma corectă (ex: AN-K7P2QX)." };
  const row = await env.DB.prepare("SELECT code_order FROM waitlist WHERE code = ?").bind(code).first();
  if (!row) return { error: "Codul de reducere nu există. Verifică literele din email." };
  if (row.code_order) return { error: "Acest cod de reducere a fost deja folosit." };
  return { ok: true };
}
