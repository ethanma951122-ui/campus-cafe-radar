#!/usr/bin/env python3
"""Check that cafe hours in public/index.html and src/cafe-hours.js agree.

The frontend disables seat-report buttons for closed cafes and the Worker
rejects reports for closed cafes; both must use the same hours. Run after
editing hours in either file:  python3 scripts/check_hours_sync.py
"""
import json, re, sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
html = (root / "public/index.html").read_text(encoding="utf-8")
cafes = json.loads(re.search(r"const CAFES=(\[.*?\]);\n", html, re.S).group(1))
front = {c["id"]: c["hours"] for c in cafes}
server_src = (root / "src/cafe-hours.js").read_text(encoding="utf-8")
server = {}
for m in re.finditer(r"^\s*(cafe_\d+):\s*(\[.*\]),\s*//", server_src, re.M):
    server[m.group(1)] = json.loads(m.group(2))
bad = [cid for cid in front if front[cid] != server.get(cid)]
bad += [cid for cid in server if cid not in front]
if bad:
    print("Hours out of sync for:", ", ".join(sorted(bad)))
    sys.exit(1)
print(f"OK: hours in sync for {len(front)} cafes")
