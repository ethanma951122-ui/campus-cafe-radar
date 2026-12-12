#!/usr/bin/env python3
"""Crawl review/blog pages you supply and extract plain text for AI structuring.

Proposal step: 爬蟲補充 PTT / 食記 / 評論的飲品、鹹食、環境描述。

Usage:
    pip install -r scripts/requirements.txt
    python3 scripts/crawl_reviews.py --cafe "未央咖啡店" URL [URL ...]
    # -> data/reviews/<cafe>.txt  (title + extracted paragraphs)

Only fetch pages you have the right to read; respect each site's robots.txt
and terms, keep request volume low, and do not republish full article text.
Extracted text is an intermediate input for scripts/ai_structure.py.
"""
import argparse
import os
import re
import sys

try:
    import requests
except ImportError:
    requests = None
    import urllib.request

try:
    from bs4 import BeautifulSoup
except ImportError:
    BeautifulSoup = None


def fetch(url):
    headers = {"User-Agent": "CampusCafeRadar/1.0 (course project)"}
    if requests is not None:
        resp = requests.get(url, timeout=30, headers=headers)
        resp.raise_for_status()
        resp.encoding = resp.apparent_encoding or "utf-8"
        return resp.text
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read().decode("utf-8", errors="replace")


def extract_text(html):
    if BeautifulSoup is not None:
        soup = BeautifulSoup(html, "html.parser")
        for tag in soup(["script", "style", "nav", "footer", "header"]):
            tag.decompose()
        title = soup.title.get_text(strip=True) if soup.title else ""
        paras = [p.get_text(" ", strip=True) for p in soup.find_all("p")]
        return title, "\n".join(p for p in paras if len(p) > 20)
    # Minimal fallback without BeautifulSoup: strip tags crudely.
    title_m = re.search(r"<title[^>]*>(.*?)</title>", html, re.S | re.I)
    text = re.sub(r"<(script|style)[\s\S]*?</\1>", "", html, flags=re.I)
    text = re.sub(r"<[^>]+>", "\n", text)
    lines = [ln.strip() for ln in text.splitlines() if len(ln.strip()) > 20]
    return (title_m.group(1).strip() if title_m else ""), "\n".join(lines)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cafe", required=True, help="cafe name, used as output filename")
    ap.add_argument("urls", nargs="+")
    args = ap.parse_args()

    if BeautifulSoup is None:
        print("note: beautifulsoup4 not installed, using crude tag-strip fallback",
              file=sys.stderr)
    os.makedirs("data/reviews", exist_ok=True)
    out_path = os.path.join("data/reviews", re.sub(r"[\\/:*?\"<>|]", "_", args.cafe) + ".txt")
    chunks = []
    for url in args.urls:
        title, text = extract_text(fetch(url))
        chunks.append(f"# {title}\n# source: {url}\n\n{text}\n")
        print(f"fetched {url} -> {len(text)} chars")
    with open(out_path, "w", encoding="utf-8") as f:
        f.write("\n".join(chunks))
    print(f"Wrote {out_path}")


if __name__ == "__main__":
    main()
