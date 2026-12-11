// The API only to the application's own page, for every View program (a route "/*", as SELect's,
// is told by the path). The server listens on this
// computer and has no password; without this any web page open in the browser could call it
// (a GET by an <img>, a POST of a form, the whole API through a name of its own that resolves
// to 127.0.0.1: DNS rebinding). Asked of every route of /api (decided by the route the router
// matched, so /%61pi/… is /api/… too); the files of the page need nothing:
// - Host: a name of this computer, when it listens on one (else a page of another site on
//   127.0.0.1 through its own name)
// - Origin, when the browser sends one: this server's own
// - Sec-Fetch-Site (every current browser and WebView2 sends it): same-origin, or none (an
//   address typed, a link from another program); never cross-site nor same-site (another
//   server on 127.0.0.1, another port, is "same-site")
// A client that is not a browser (curl, a script of this computer) sends neither Origin nor
// Sec-Fetch-Site: what a program of this computer could do anyway.
//
//   registerSiteGuard(app, { host: cli.host })
//   registerSiteGuard(app, { host, passive: (url) => url.startsWith("/api/page/") })
// passive: the routes whose pictures, stylesheets and fonts a page of no origin of its own may
// load (a page served with CSP sandbox: its requests count as another site's); a GET with
// Sec-Fetch-Dest image, style or font only, never a script, a fetch or a navigation

import type { FastifyInstance, FastifyRequest } from "fastify";

const LOOPBACK_BIND = /^(127\.\d+\.\d+\.\d+|localhost|::1|\[::1\])$/i;
const LOOPBACK_HOST = /^(127\.\d+\.\d+\.\d+|localhost|\[::1\])(:\d+)?$/i;

/** a request of the API: by its matched route, else by its decoded path */
export function isApi(req: FastifyRequest): boolean {
  const route = req.routeOptions?.url;
  // a wildcard route (SELect's "/*" serves the page and the API alike): by the path
  if (typeof route === "string" && !route.includes("*")) return route === "/api" || route.startsWith("/api/");
  try {
    const p = decodeURIComponent(req.url.split("?")[0] ?? "").replace(/\/{2,}/g, "/").toLowerCase();
    return p === "/api" || p.startsWith("/api/");
  } catch {
    return true;
  }
}

/** why the request is refused, or null */
export function refusal(req: FastifyRequest, loopbackOnly: boolean): string | null {
  const host = req.headers.host ?? "";
  if (loopbackOnly && !LOOPBACK_HOST.test(host)) return "not this server (Host)";
  const origin = req.headers.origin;
  if (origin && origin !== "null") {
    let own = false;
    try {
      own = new URL(origin).host.toLowerCase() === host.toLowerCase();
    } catch {
      own = false;
    }
    if (!own) return "another site's page (Origin)";
  } else if (origin === "null") return "a page without an origin (Origin: null)";
  const site = req.headers["sec-fetch-site"];
  if (site && site !== "same-origin" && site !== "none") return `another site's page (${site})`;
  return null;
}

const PASSIVE_DEST = new Set(["image", "style", "font"]);

export function registerSiteGuard(app: FastifyInstance, o: { host: string; passive?: (url: string) => boolean }): void {
  const loopbackOnly = LOOPBACK_BIND.test(o.host);
  app.addHook("onRequest", async (req, reply) => {
    if (!isApi(req)) return;
    if (o.passive && req.method === "GET" && PASSIVE_DEST.has(String(req.headers["sec-fetch-dest"] ?? "")) && o.passive(req.url) && (!loopbackOnly || LOOPBACK_HOST.test(req.headers.host ?? ""))) return;
    const why = refusal(req, loopbackOnly);
    if (why) return reply.code(403).send({ error: why });
  });
}
