// Campus Cafe Radar Worker (Cloudflare Workers + static assets)
// Non-API requests are served from the ASSETS binding (public/).
// Routes:
//   GET  /api/reports            latest seat report per cafe (last 1 hour) + serverTime
//   POST /api/reports            { cafeId, status: green|yellow|red, clientId }
//   GET  /api/tiles/{z}/{x}/{y}.png   Basemap tile proxy (CARTO Voyager if CARTO_API_KEY secret is set,
//                                     else OpenStreetMap standard tiles as fallback)
//   GET  /api/health             { ok, voyagerConfigured, dbConfigured }
// Seat reports for cafes closed at server time (Asia/Taipei) are rejected.
// The CARTO API key is read only from env.CARTO_API_KEY (Cloudflare secret).
// It is never sent to the browser and never appears in tile URLs the client sees.

import { CAFE_HOURS, isCafeOpen } from "./cafe-hours.js";

const CAFE_IDS = new Set(Object.keys(CAFE_HOURS));
const STATUSES = new Set(["green", "yellow", "red"]);
// Seat status is current for 1 hour; after that it is unknown.
// The same reporter may update a cafe every 5 minutes.
const REPORT_TTL = 60 * 60 * 1000;
const COOLDOWN = 5 * 60 * 1000;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

async function hashText(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function handleReportsGet(env) {
  if (!env.DB) return json({ error: "DB binding not configured", serverTime: Date.now(), reports: [] }, 500);
  const since = Date.now() - REPORT_TTL;
  const { results } = await env.DB.prepare(
    `SELECT cafe_id, status, created_at FROM reports
     WHERE created_at >= ? AND id IN (SELECT MAX(id) FROM reports WHERE created_at >= ? GROUP BY cafe_id)`
  ).bind(since, since).all();
  return json({
    serverTime: Date.now(),
    // Hide reports for cafes that have since closed; they are no longer current.
    reports: (results || [])
      .filter((r) => isCafeOpen(r.cafe_id))
      .map((r) => ({ cafeId: r.cafe_id, status: r.status, ts: r.created_at })),
  });
}

async function handleReportsPost(request, env) {
  if (!env.DB) return json({ error: "DB binding not configured" }, 500);
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid JSON" }, 400); }
  const { cafeId, status, clientId } = body || {};
  if (!CAFE_IDS.has(cafeId)) return json({ error: "unknown cafeId" }, 400);
  if (!STATUSES.has(status)) return json({ error: "unknown status" }, 400);
  if (!isCafeOpen(cafeId)) {
    return json({ error: "已打烊，無法回報空位", code: "cafe_closed", serverTime: Date.now() }, 409);
  }

  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const reporterHash = await hashText(`${clientId || "anon"}|${ip}`);
  const now = Date.now();

  const last = await env.DB.prepare(
    "SELECT created_at FROM reports WHERE cafe_id = ? AND reporter_hash = ? ORDER BY created_at DESC LIMIT 1"
  ).bind(cafeId, reporterHash).first();
  if (last && now - last.created_at < COOLDOWN) {
    return json({ error: "同一間店 5 分鐘內只能回報一次" }, 429);
  }

  await env.DB.prepare(
    "INSERT INTO reports (cafe_id, status, reporter_hash, created_at) VALUES (?, ?, ?, ?)"
  ).bind(cafeId, status, reporterHash, now).run();
  // Opportunistic cleanup of expired rows.
  await env.DB.prepare("DELETE FROM reports WHERE created_at < ?").bind(now - REPORT_TTL).run();
  return json({ ok: true, serverTime: now });
}

async function handleTile(env, z, x, y) {
  const zi = Number(z), xi = Number(x), yi = Number(y);
  if (![zi, xi, yi].every(Number.isInteger) || zi < 0 || zi > 19 || xi < 0 || yi < 0 || xi >= 2 ** zi || yi >= 2 ** zi) {
    return new Response("invalid tile", { status: 400 });
  }
  const sub = "abcd"[(xi + yi) % 4];
  const cacheInit = { cf: { cacheTtl: 86400, cacheEverything: true } };
  // OpenStreetMap standard tiles as the keyless fallback. (CARTO light_all
  // without a key now returns "API KEY REQUIRED" error tiles, so it cannot
  // be used as a fallback.) Identify the app per OSM tile usage policy and
  // rely on HTTP caching; tiles are fetched on demand only, never in bulk.
  const fetchOsm = () => fetch(`https://tile.openstreetmap.org/${zi}/${xi}/${yi}.png`, {
    ...cacheInit,
    headers: { "User-Agent": "CampusCafeRadar/1.0 (+https://campus-cafe-radar.ntu-cafe-radar.workers.dev/)" },
  });
  let res = null;
  let basemap = "osm-fallback";
  if (env.CARTO_API_KEY) {
    // CARTO Voyager raster tiles; key stays server-side.
    res = await fetch(
      `https://${sub}.basemaps.cartocdn.com/rastertiles/voyager/${zi}/${xi}/${yi}.png?key=${encodeURIComponent(env.CARTO_API_KEY)}`,
      cacheInit
    );
    if (res.ok) {
      basemap = "voyager";
    } else {
      // Voyager failed (bad key / quota): fall back to OSM rather than a blank map.
      res = await fetchOsm();
    }
  } else {
    res = await fetchOsm();
  }
  if (!res.ok) return new Response("tile unavailable", { status: 502 });
  return new Response(res.body, {
    headers: {
      "Content-Type": res.headers.get("Content-Type") || "image/png",
      "Cache-Control": "public, max-age=86400",
      "X-Basemap": basemap,
    },
  });
}

export default {
  async fetch(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;

  if (!path.startsWith("/api/")) {
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("not found", { status: 404 });
  }

  if (path === "/api/health") {
    return json({ ok: true, voyagerConfigured: Boolean(env.CARTO_API_KEY), dbConfigured: Boolean(env.DB), serverTime: Date.now() });
  }
  if (path === "/api/reports" && request.method === "GET") return handleReportsGet(env);
  if (path === "/api/reports" && request.method === "POST") return handleReportsPost(request, env);

  const tile = path.match(/^\/api\/tiles\/(\d+)\/(\d+)\/(\d+)\.png$/);
  if (tile && request.method === "GET") return handleTile(env, tile[1], tile[2], tile[3]);

  return json({ error: "not found" }, 404);
  },
};
