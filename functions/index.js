// artnode.md/ : cât timp comenzile sunt închise (config.js: modAsteptare: "da"), pagina cu coș și comandă
// nu se deschide; vizitatorul ajunge pe /asteptare (generator gratuit + înscriere). ?src=… se păstrează.
import { waitMode } from "./_lib/site.js";

export async function onRequestGet({ request, env, next }) {
  if (!(await waitMode(env, request))) return next();
  const url = new URL(request.url);
  return new Response(null, { status: 302, headers: { Location: "/asteptare" + url.search, "Cache-Control": "no-store" } });
}
