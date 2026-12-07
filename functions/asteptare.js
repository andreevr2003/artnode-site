// artnode.md/asteptare -> aceeași pagină ca prima (generatorul), în „mod așteptare”:
// fără coș și comenzi, cu înscriere pe listă. Scriptul din index.html recunoaște adresa.
export async function onRequestGet({ request, env }) {
  const res = await env.ASSETS.fetch(new URL("/", request.url));
  const h = new Headers(res.headers);
  h.set("Cache-Control", "no-cache");
  return new Response(res.body, { status: res.status, headers: h });
}
