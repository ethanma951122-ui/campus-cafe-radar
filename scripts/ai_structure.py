#!/usr/bin/env python3
"""AI structuring step: review text -> structured cafe fields.

Proposal step: AI 結構化與避坑 (風格標籤 / 招牌與低消 / 一句話介紹 / 潛在避坑卡).

Usage:
    # No key needed: writes a ready-to-paste prompt file
    python3 scripts/ai_structure.py --cafe "未央咖啡店" --input data/reviews/未央咖啡店.txt
    # -> data/ai_prompts/未央咖啡店.prompt.md

    # With your own key (never commit it): OpenAI-compatible chat endpoint
    AI_API_KEY=... AI_BASE_URL=https://api.openai.com/v1 AI_MODEL=gpt-4o-mini \
        python3 scripts/ai_structure.py --cafe "未央咖啡店" --input data/reviews/未央咖啡店.txt
    # -> data/ai_structured/未央咖啡店.json

Rules baked into the prompt: only use facts present in the input text;
unknown fields must be "待確認", never invented.
"""
import argparse
import json
import os
import re
import sys

SCHEMA = {
    "style_tags": ["文青/復古/明亮 等風格標籤，2-4 個"],
    "signature": "招牌品項；原文沒寫就填 待確認",
    "minimum_spend": "低消；原文沒寫就填 待確認",
    "one_line_intro": "一句話介紹（30 字內）",
    "pitfalls": ["潛在避坑：冷氣過強/禁談話/插座少/限時/只收現金 等，原文有提才寫"],
    "savoury_food": "有無鹹食：有/無/待確認",
}

PROMPT_TEMPLATE = """你是咖啡廳資料整理員。請只根據下方評論原文，整理「{cafe}」的結構化資料。
嚴格規則：
1. 只能使用原文出現的事實，不可推測或補充常識。
2. 原文沒寫的欄位一律填「待確認」，pitfalls 沒提到的不要寫。
3. 只輸出 JSON，不要加說明文字，格式如下：
{schema}

評論原文：
---
{text}
---
"""


def build_prompt(cafe, text):
    return PROMPT_TEMPLATE.format(
        cafe=cafe, schema=json.dumps(SCHEMA, ensure_ascii=False, indent=2), text=text[:12000])


def call_ai(prompt):
    """OpenAI-compatible chat completions; key comes from env, never from repo."""
    import requests
    resp = requests.post(
        os.environ.get("AI_BASE_URL", "https://api.openai.com/v1").rstrip("/") + "/chat/completions",
        headers={"Authorization": f"Bearer {os.environ['AI_API_KEY']}"},
        json={"model": os.environ.get("AI_MODEL", "gpt-4o-mini"),
              "messages": [{"role": "user", "content": prompt}],
              "temperature": 0},
        timeout=60,
    )
    resp.raise_for_status()
    return resp.json()["choices"][0]["message"]["content"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cafe", required=True)
    ap.add_argument("--input", required=True, help="review text file from crawl_reviews.py")
    args = ap.parse_args()

    with open(args.input, encoding="utf-8") as f:
        text = f.read()
    prompt = build_prompt(args.cafe, text)
    safe = re.sub(r"[\\/:*?\"<>|]", "_", args.cafe)

    if not os.environ.get("AI_API_KEY"):
        os.makedirs("data/ai_prompts", exist_ok=True)
        out = f"data/ai_prompts/{safe}.prompt.md"
        with open(out, "w", encoding="utf-8") as f:
            f.write(prompt)
        print(f"No AI_API_KEY set; wrote prompt file instead of fake AI output: {out}")
        print("Paste it into Gemini/ChatGPT/Claude, or re-run with AI_API_KEY set.")
        return

    result = call_ai(prompt)
    parsed = json.loads(re.search(r"\{[\s\S]*\}", result).group(0))
    os.makedirs("data/ai_structured", exist_ok=True)
    out = f"data/ai_structured/{safe}.json"
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"cafe": args.cafe, **parsed}, f, ensure_ascii=False, indent=2)
    print(f"Wrote {out}")
    print(json.dumps(parsed, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    sys.exit(main())
