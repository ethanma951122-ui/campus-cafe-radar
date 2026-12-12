# 校園咖啡廳雷達 | Campus Cafe Radar

台大公館周邊適合讀書的 15 間咖啡廳：地圖、營業時間／剩餘時間、讀書情境篩選
（深夜爆肝／插座多／小組討論／有鹹食）、即時空位回報（2 小時有效、15 分鐘冷卻、30 秒同步）與 Demo 模式。

## 架構

- `public/index.html` — 前端（Leaflet 地圖 + 咖啡廳卡片），咖啡廳資料在檔案內的 `CAFES` 陣列。
- `functions/api/[[path]].js` — Cloudflare Pages Functions：
  - `GET /api/reports`、`POST /api/reports` — 空位回報，存 Cloudflare D1。
  - `GET /api/tiles/{z}/{x}/{y}.png` — 底圖圖磚代理（設定 secret 時用 CARTO Voyager，
    未設定或 Voyager 失敗時改用 OpenStreetMap 標準圖磚）。key 只在伺服器端，不會出現在瀏覽器。
  - `GET /api/health` — 檢查 Voyager key 與 DB 是否已設定（不洩漏 key）。
- `schema.sql` — D1 資料表。
- `wrangler.toml` — Pages 設定（不含任何 secret；`database_id` 為 placeholder）。

底圖標示：Voyager 時為 © OpenStreetMap contributors © CARTO；
OpenStreetMap fallback 時為 © OpenStreetMap contributors（前端依 `/api/health` 自動切換）。

## 部署（Cloudflare Pages）

1. 建立 D1 資料庫 `campus-cafe-radar`，套用 `schema.sql`。
2. 建立 Pages 專案 `campus-cafe-radar`，綁定 D1 為 `DB`（Production 與 Preview）。
3. 設定 secret `CARTO_API_KEY`：Cloudflare Dashboard → Workers & Pages →
   `campus-cafe-radar` → Settings → Environment variables → 新增 Production secret。
   **不要把 key 寫進程式或 commit 到 GitHub。**
   未設定時圖磚代理自動改用 OpenStreetMap 標準圖磚，地圖仍可正常顯示
   （CARTO `light_all` 無 key 時會回傳「API KEY REQUIRED」圖磚，不能當 fallback）；
   設定 secret 並重新部署後自動切換為 Voyager。
4. 部署 `public/` 與 `functions/`。

## 本機開發

```bash
npx wrangler pages dev public
# 本機 D1：npx wrangler d1 execute campus-cafe-radar --local --file=schema.sql
# 本機 key（選用）：把 CARTO_API_KEY 寫在 .dev.vars（已 gitignore，切勿 commit）
```

## 協作

歡迎 fork 後送 Pull Request，或請 repo 擁有者在 Settings → Collaborators 加入協作者。
新增／修改咖啡廳請編輯 `public/index.html` 的 `CAFES` 陣列，並附上資料來源；
營業時間等資訊若來源互相矛盾，請保留卡片上的警告文字，不要直接寫死。
