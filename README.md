# 校園咖啡廳雷達 | Campus Cafe Radar

台大公館周邊適合讀書的 15 間咖啡廳：地圖、營業時間／剩餘時間、讀書情境篩選
（深夜爆肝／插座多／小組討論／有鹹食）、即時空位回報（2 小時有效、15 分鐘冷卻、30 秒同步）與 Demo 模式。

網站（Cloudflare Worker）：https://campus-cafe-radar.ethanma951122.workers.dev/
舊網址 https://campus-cafe-radar.pages.dev/ 會轉址到 Worker 網址。

## 架構

- `public/index.html` — 前端（Leaflet 地圖 + 咖啡廳卡片），咖啡廳資料在檔案內的 `CAFES` 陣列。
  以 Workers static assets 託管（`wrangler.toml` 的 `[assets]`，binding 為 `ASSETS`）。
- `src/index.js` — Cloudflare Worker：
  - `GET /api/reports`、`POST /api/reports` — 空位回報，存 Cloudflare D1（binding `DB`）。
  - `GET /api/tiles/{z}/{x}/{y}.png` — 底圖圖磚代理（設定 secret 時用 CARTO Voyager，
    未設定或 Voyager 失敗時改用 OpenStreetMap 標準圖磚）。key 只在伺服器端，不會出現在瀏覽器。
  - `GET /api/health` — 檢查 Voyager key 與 DB 是否已設定（不洩漏 key）。
  - 其他路徑交給 static assets。
- `schema.sql` — D1 資料表。
- `wrangler.toml` — Workers 設定（不含任何 secret；D1 `database_id` 為非機密識別碼，
  讓 Workers Builds 能綁定既有資料庫；`keep_vars = true` 保留 Dashboard 設定的變數）。

底圖標示：Voyager 時為 © OpenStreetMap contributors © CARTO；
OpenStreetMap fallback 時為 © OpenStreetMap contributors（前端依 `/api/health` 自動切換）。

## 部署（Cloudflare Workers）

1. 建立 D1 資料庫 `campus-cafe-radar`，套用 `schema.sql`（已部署環境沿用既有資料庫）。
2. 部署 Worker `campus-cafe-radar`，綁定 D1 為 `DB`、static assets 為 `ASSETS`，
   並啟用 workers.dev 子網域。
3. 設定 secret `CARTO_API_KEY`：Cloudflare Dashboard → Workers & Pages →
   `campus-cafe-radar`（Worker）→ Settings → Variables and Secrets → 新增 secret。
   **不要把 key 寫進程式或 commit 到 GitHub。**
   未設定時圖磚代理自動改用 OpenStreetMap 標準圖磚，地圖仍可正常顯示
   （CARTO `light_all` 無 key 時會回傳「API KEY REQUIRED」圖磚，不能當 fallback）；
   設定 secret 並重新部署後自動切換為 Voyager。
4. GitHub 自動部署（Workers Builds）已連接：push 到 `main` 會自動建置並部署
   （root directory `/`、build command 留空、deploy command `npx wrangler deploy`）。
   `keep_vars = true` 會保留 Dashboard 設定的變數；secret 永遠保留且不進 repo。

## 本機開發

```bash
npx wrangler dev
# 本機 D1：npx wrangler d1 execute campus-cafe-radar --local --file=schema.sql
# 本機 key（選用）：把 CARTO_API_KEY 寫在 .dev.vars（已 gitignore，切勿 commit）
```

## 協作

歡迎 fork 後送 Pull Request，或請 repo 擁有者在 Settings → Collaborators 加入協作者。
Cloudflare 端可邀請協作者為此 Worker 的 Individual Workers Editor，
權限只限這個 Worker，不會開放帳號內其他專案。
新增／修改咖啡廳請編輯 `public/index.html` 的 `CAFES` 陣列，並附上資料來源；
營業時間等資訊若來源互相矛盾，請保留卡片上的警告文字，不要直接寫死。
