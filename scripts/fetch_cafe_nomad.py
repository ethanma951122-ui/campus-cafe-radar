#!/usr/bin/env python3
"""Fetch Cafe Nomad public API, filter cafes near NTU, clean, output JSON.

Proposal step: 資料自動收集 (Cafe Nomad API base fields:
插座 socket / 限時 limited_time / 安靜度 quiet / 座標 latitude,longitude).

Usage:
    pip install -r scripts/requirements.txt
    python3 scripts/fetch_cafe_nomad.py [--radius-km 1.6] [--out data/cafe_nomad_ntu.json]

No API key is required (public endpoint). Cafe Nomad is community-reported
data and can be stale (old names, closed shops) — always cross-check
operating status/hours with web sources before adding a cafe to the site.
"""
import argparse
import json
import math
import os
from datetime import datetime, timezone

try:
    import requests
except ImportError:  # fallback so the script still runs without requests
    requests = None
    import urllib.request

API_URL = "https://cafenomad.tw/api/v1.2/cafes/taipei"
NTU = (25.0173, 121.5398)  # NTU main campus centre


def fetch_json(url):
    if requests is not None:
        resp = requests.get(url, timeout=30, headers={"User-Agent": "CampusCafeRadar/1.0"})
        resp.raise_for_status()
        return resp.json()
    req = urllib.request.Request(url, headers={"User-Agent": "CampusCafeRadar/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def haversine_km(lat1, lng1, lat2, lng2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def clean(records, radius_km):
    """Filter by distance, drop rows without coordinates, dedupe by id."""
    seen, out = set(), []
    for c in records:
        try:
            lat, lng = float(c["latitude"]), float(c["longitude"])
        except (TypeError, ValueError, KeyError):
            continue
        dist = haversine_km(NTU[0], NTU[1], lat, lng)
        if dist > radius_km or c.get("id") in seen:
            continue
        seen.add(c.get("id"))
        out.append({
            "name": (c.get("name") or "").strip(),
            "address": (c.get("address") or "").strip(),
            "latitude": lat,
            "longitude": lng,
            "distance_km_from_ntu": round(dist, 3),
            "socket": c.get("socket") or "",          # yes / maybe / no / ""
            "limited_time": c.get("limited_time") or "",
            "quiet": c.get("quiet"),
            "wifi": c.get("wifi"),
            "seat": c.get("seat"),
            "tasty": c.get("tasty"),
            "cheap": c.get("cheap"),
            "music": c.get("music"),
            "standing_desk": c.get("standing_desk"),
            "mrt": c.get("mrt") or "",
            "open_time_raw": c.get("open_time") or "",  # free text, inconsistent
            "url": c.get("url") or "",
        })
    out.sort(key=lambda x: x["distance_km_from_ntu"])
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--radius-km", type=float, default=1.6)
    ap.add_argument("--out", default="data/cafe_nomad_ntu.json")
    args = ap.parse_args()

    records = fetch_json(API_URL)
    cafes = clean(records, args.radius_km)

    # Optional pandas summary (proposal lists pandas); skipped if unavailable.
    try:
        import pandas as pd
        df = pd.DataFrame(cafes)
        print(df[["name", "distance_km_from_ntu", "socket", "limited_time", "quiet"]]
              .head(30).to_string(index=False))
    except ImportError:
        for c in cafes[:30]:
            print(c["name"], c["distance_km_from_ntu"], "km")

    payload = {
        "source": API_URL,
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "centre": {"name": "NTU", "latitude": NTU[0], "longitude": NTU[1]},
        "radius_km": args.radius_km,
        "total_taipei_records": len(records),
        "count": len(cafes),
        "note": "Community-reported data; may be stale. Cross-check operating "
                "status and hours before use.",
        "cafes": cafes,
    }
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    print(f"\nWrote {len(cafes)} cafes within {args.radius_km} km of NTU -> {args.out}")


if __name__ == "__main__":
    main()
