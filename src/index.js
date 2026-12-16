// Campus Cafe Radar Worker (Cloudflare Workers + static assets)
// Non-API requests are served from the ASSETS binding (public/).
// Routes:
//   GET  /api/reports            latest seat report per cafe (last 1 hour) + recent feeling-tag counts + serverTime
//   POST /api/reports            { cafeId, status: green|yellow|red, clientId, tags?: feeling tags }
//   GET  /api/stats?cafeId=...   hourly busy/empty aggregate from historical reports (no reporter identity)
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
// Historical rows are kept for the 熱門時段 aggregate; only the last hour is
// ever shown as current status. Rows older than this are pruned.
const HISTORY_RETENTION = 180 * 24 * 60 * 60 * 1000;
const FEELING_TAGS = new Set(["安靜", "有點吵", "適合討論", "插座多", "冷氣強"]);

// Backward-compatible schema migration: add the tags column if missing.
let schemaReady = null;
function ensureSchema(env) {
  if (!schemaReady) {
    schemaReady = (async () => {
      const { results } = await env.DB.prepare("PRAGMA table_info(reports)").all();
      if (!(results || []).some((r) => r.name === "tags")) {
        await env.DB.prepare("ALTER TABLE reports ADD COLUMN tags TEXT").run();
      }
    })().catch((e) => { schemaReady = null; throw e; });
  }
  return schemaReady;
}
function parseTags(raw) {
  try {
    const arr = JSON.parse(raw || "[]");
    return Array.isArray(arr) ? arr.filter((t) => FEELING_TAGS.has(t)) : [];
  } catch { return []; }
}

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
  await ensureSchema(env);
  const since = Date.now() - REPORT_TTL;
  const { results } = await env.DB.prepare(
    `SELECT cafe_id, status, created_at FROM reports
     WHERE created_at >= ? AND id IN (SELECT MAX(id) FROM reports WHERE created_at >= ? GROUP BY cafe_id)`
  ).bind(since, since).all();
  // Aggregate feeling tags from all reports in the last hour.
  const tagRows = await env.DB.prepare(
    "SELECT cafe_id, tags FROM reports WHERE created_at >= ? AND tags IS NOT NULL"
  ).bind(since).all();
  const tagCounts = {};
  for (const row of tagRows.results || []) {
    for (const t of parseTags(row.tags)) {
      tagCounts[row.cafe_id] = tagCounts[row.cafe_id] || {};
      tagCounts[row.cafe_id][t] = (tagCounts[row.cafe_id][t] || 0) + 1;
    }
  }
  return json({
    serverTime: Date.now(),
    // Hide reports for cafes that have since closed; they are no longer current.
    reports: (results || [])
      .filter((r) => isCafeOpen(r.cafe_id))
      .map((r) => ({ cafeId: r.cafe_id, status: r.status, ts: r.created_at, tagCounts: tagCounts[r.cafe_id] || {} })),
  });
}

async function handleReportsPost(request, env) {
  if (!env.DB) return json({ error: "DB binding not configured" }, 500);
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid JSON" }, 400); }
  const { cafeId, status, clientId, tags } = body || {};
  if (!CAFE_IDS.has(cafeId)) return json({ error: "unknown cafeId" }, 400);
  if (!STATUSES.has(status)) return json({ error: "unknown status" }, 400);
  let cleanTags = [];
  if (tags !== undefined) {
    if (!Array.isArray(tags) || tags.length > FEELING_TAGS.size || tags.some((t) => !FEELING_TAGS.has(t))) {
      return json({ error: "unknown feeling tag" }, 400);
    }
    cleanTags = [...new Set(tags)];
  }
  await ensureSchema(env);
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
    "INSERT INTO reports (cafe_id, status, reporter_hash, created_at, tags) VALUES (?, ?, ?, ?, ?)"
  ).bind(cafeId, status, reporterHash, now, cleanTags.length ? JSON.stringify(cleanTags) : null).run();
  // Opportunistic cleanup of very old rows only; recent history is kept for
  // the 熱門時段 aggregate even though it no longer shows as current status.
  await env.DB.prepare("DELETE FROM reports WHERE created_at < ?").bind(now - HISTORY_RETENTION).run();
  return json({ ok: true, serverTime: now });
}

async function handleStats(url, env) {
  if (!env.DB) return json({ error: "DB binding not configured" }, 500);
  const cafeId = url.searchParams.get("cafeId");
  if (!CAFE_IDS.has(cafeId)) return json({ error: "unknown cafeId" }, 400);
  // Taipei hour (UTC+8) bucketed in SQL; aggregate only, no reporter identity.
  const { results } = await env.DB.prepare(
    `SELECT CAST(((created_at / 3600000) + 8) % 24 AS INTEGER) AS hour,
            COUNT(*) AS total,
            SUM(CASE WHEN status = 'green' THEN 1 ELSE 0 END) AS green,
            SUM(CASE WHEN status = 'yellow' THEN 1 ELSE 0 END) AS yellow,
            SUM(CASE WHEN status = 'red' THEN 1 ELSE 0 END) AS red
     FROM reports WHERE cafe_id = ? GROUP BY hour ORDER BY hour`
  ).bind(cafeId).all();
  await ensureSchema(env);
  // Feeling-tag counts per Taipei hour for the 安靜度預報 (aggregate only).
  const tagRows = await env.DB.prepare(
    `SELECT CAST(((created_at / 3600000) + 8) % 24 AS INTEGER) AS hour, tags
     FROM reports WHERE cafe_id = ? AND tags IS NOT NULL`
  ).bind(cafeId).all();
  const tagByHour = {};
  for (const row of tagRows.results || []) {
    const t = tagByHour[row.hour] || (tagByHour[row.hour] = { quietTags: 0, noisyTags: 0 });
    for (const tag of parseTags(row.tags)) {
      if (tag === "安靜") t.quietTags++;
      if (tag === "有點吵") t.noisyTags++;
    }
  }
  const hours = (results || []).map((r) => ({
    hour: r.hour, total: r.total, green: r.green, yellow: r.yellow, red: r.red,
    quietTags: tagByHour[r.hour]?.quietTags || 0,
    noisyTags: tagByHour[r.hour]?.noisyTags || 0,
  }));
  return json({
    cafeId,
    totalReports: hours.reduce((a, h) => a + h.total, 0),
    hours,
    serverTime: Date.now(),
  });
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
  if (path === "/api/stats" && request.method === "GET") return handleStats(url, env);

  const tile = path.match(/^\/api\/tiles\/(\d+)\/(\d+)\/(\d+)\.png$/);
  if (tile && request.method === "GET") return handleTile(env, tile[1], tile[2], tile[3]);

  return json({ error: "not found" }, 404);
  },
};
