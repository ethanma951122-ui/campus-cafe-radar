# 校園咖啡廳雷達 | Campus Cafe Radar

台大公館・台大城中・台科・師大・國北周邊適合讀書的 **122 間**咖啡廳（區域篩選：全部區域／台大公館 49／台大城中 33／台科 19／師大 28／國北 23，跨區店家可同時屬於多區）：互動地圖、店家詳情（介紹／風格標籤／招牌低消／
潛在避坑／Cafe Nomad 讀書條件評分）、搜尋、只看營業中、排序（評分／最晚打烊／還能待最久／價格低→高／我的評分高→低／離我最近／雨天推薦）、價格範圍顯示與價格篩選（依區間中點：NT$150 以下／150–200／200 以上，價格未知不列入）、個人評分（1–5 星，只存在使用者瀏覽器 localStorage，不上傳伺服器，可篩選「只看我評分過的」）、
讀書情境一鍵篩選（深夜爆肝／插座多／小組討論／有鹹食／不限時／安靜）、
「現在去還能待多久」剩餘時間與快打烊（1 小時內）提醒、即時空位近況（1 小時有效、每 5 分鐘可更新一次、超過 1 小時未更新顯示未知、30 秒同步）、
回報感覺標籤（安靜／有點吵／適合討論／插座多／冷氣強，近 1 小時彙總顯示）、🎲 幫我選一間（依目前篩選與空位加權隨機）、
🔖 想去清單收藏（只存在瀏覽器 localStorage，可只看收藏）、📍 定位距離與步行時間（只在裝置上計算，不上傳）、
🗓️ 未來 30 天「那天有什麼店」（依每週營業時間，臨時休館未計入）、☔ Open-Meteo 天氣提示與雨天推薦排序（座位多／不限時優先）、
📊 熱門時段（歷史回報分時彙總，資料不足時不顯示）與 Demo 模式。

網站（Cloudflare Worker）：https://campus-cafe-radar.ntu-cafe-radar.workers.dev/
（舊 pages.dev 網址已停用，請用上方 Worker 網址。）

## 與企劃書（第 32 組）的對照

| 企劃功能 | 實作 |
| --- | --- |
| 咖啡廳介紹文章、圖片、線上評論、地圖導航、空位回報 | 每間店有詳情頁（介紹、風格標籤、招牌／低消、避坑卡、Cafe Nomad 評分、整週營業時間、空位回報按鈕）；圖片以依風格設計的漸層圖像標題呈現（不冒用店家照片），實際照片與評論連到 Google Maps；導航按鈕連到 Google Maps 路線規劃 |
| 資料自動收集：Cafe Nomad API 基礎欄位（插座、限時、安靜度、座標） | `scripts/fetch_cafe_nomad.py` 抓公開 API、依與台大距離篩選、去重清理，輸出 `data/cafe_nomad_ntu.json`；網站卡片／詳情頁顯示比對到的 socket／limited_time／quiet／wifi／seat，並註明社群資料可能過時 |
| 爬蟲補充 PTT／食記／評論（飲品、鹹食、環境） | `scripts/crawl_reviews.py`（requests + BeautifulSoup4）抓使用者提供的文章網址、抽取內文成 `data/reviews/*.txt`；請遵守各站 robots.txt 與使用條款，不轉載全文 |
| AI 結構化與避坑（風格標籤、招牌／低消、一句話介紹、避坑卡） | `scripts/ai_structure.py` 內含 prompt 與 JSON schema，規則為「原文沒寫就填待確認、不可捏造」；無 API key 時產出可貼到 Gemini／ChatGPT／Claude 的 prompt 檔，不產生假 AI 輸出；有自己的 key（環境變數，勿 commit）時直接產出結構化 JSON。網站上的風格標籤／一句話介紹／避坑卡即依此 schema 整理，未查證欄位標「待確認」 |
| 互動地圖：即時空位近況（近 1 小時，逾時顯示未知）、情境篩選、剩餘時間 | Leaflet 地圖 + 圖釘依空位狀態變色；篩選含深夜爆肝／小組討論／有鹹食（宵夜續命）／插座多／不限時／安靜；卡片與詳情頁顯示「現在去還能待多久」（含跨夜營業） |
| 目標清單約 25–30 間 | 目前 122 間（2026-12-22 逐家重驗後移除已歇業 4 間：AGCT apartment、後台 Backstage Café、夢庵、NOTCH咖啡工場站前店，並修正營業時間／地址／座標／價格；此前 126 間，2026-12-16 匯入連鎖咖啡廳 46 間：路易莎、cama、星巴克、85度C、丹堤、客美多、怡客、伯朗、貳樓、莫凡彼、黑沃、咖啡弄、彼得好、西雅圖極品、上島珈琲、Cộng Cà Phê、NOTCH工場、KEY COFFEE、威爾貝克、興波等品牌在五校區周邊分店；已歇業或未查證分店不收錄，營業時間衝突者保留警告；此前 80 間，2026-12-15 再擴大至臺大城中校區（徐州路）一帶，新增 12 間：路易莎華山、星巴克紹興、客美多華山杭南、木白、左轉有書、咖啡梅、怡客忠杭、樂透咖啡、NOTCH本町、奧蘿茉北車、4F劇場咖啡、詩篇咖啡；此前 68 間為擴大至台科、師大、國北一帶，新增 28 間：台科 9 間（田心房、路易莎台科醫揚、星巴克長興、夢庵、BeansLab、EC coffee、Coffee loopy、光一肆號、RUFOUS）、師大 10 間（Sugar Man、久久咖啡、CoffeeMania、Jack & NaNa、路易莎師大、起初好好、羊毛與花永康、翌日、DOT、Jana café）、國北 9 間（典藏北教大、曬貓、小南通、浮生避難所、大爆咖啡、Moonshine敦南、passer、休習日、日淬）；原 40 間 + 2026-12-15 新增 15 間：雪可屋、立裴米緹咖啡館、書屋花甲Ｘ而立書店、秘氏咖啡、學校咖啡館、咖啡小自由、聲島咖啡、就諦書屋、小南風咖啡、a.se CAFE、極簡咖啡館、貓圖咖啡、咖啡黑潮、here work&coffee 台電大樓店、炭波波·喫茶）。價格範圍整理自公開菜單／食記（見 `data/price_ranges.json`），來源較弱者標「參考」，布拉格咖啡館價格約 NT$300–500。已歇業店家（如海邊的卡夫卡公館店、路燈咖啡公館店、h*ours cafe、彼克蕾）不收錄；來源矛盾處保留警告 |

工具對照：Python requests／BeautifulSoup4／pandas／json（`scripts/`）、
Gemini／ChatGPT／Claude（AI 結構化 prompt）、Leaflet.js 地圖、
GitHub + Cloudflare Workers（取代企劃的 GitHub Pages + Google Forms/Sheets：
空位回報改存 Cloudflare D1，key 只放伺服器端 secret）。

## 資料管線怎麼跑

```bash
pip install -r scripts/requirements.txt
# 1) Cafe Nomad 基礎資料（免 key）→ data/cafe_nomad_ntu.json
python3 scripts/fetch_cafe_nomad.py --radius-km 1.6
# 2) 爬評論／食記（自行提供網址）→ data/reviews/<店名>.txt
python3 scripts/crawl_reviews.py --cafe "未央咖啡店" <文章網址>
# 3) AI 結構化（無 key 產 prompt 檔；有 key 產 JSON）
python3 scripts/ai_structure.py --cafe "未央咖啡店" --input data/reviews/未央咖啡店.txt
```

注意：Cafe Nomad 為社群回報資料，可能過時（舊店名、已歇業仍收錄、地址略有出入）；
新增店家前請再用公開來源交叉核對營業狀態與時間，矛盾處在卡片保留警告，不要寫死。

## 架構

- `public/index.html` — 前端（Leaflet 地圖 + 咖啡廳卡片 + 詳情頁），資料在檔案內的 `CAFES` 陣列
  （含 `style`／`intro`／`signature`／`pitfalls`／`nomad` 結構化欄位）。
  以 Workers static assets 託管（`wrangler.toml` 的 `[assets]`，binding 為 `ASSETS`）。
- `src/index.js` — Cloudflare Worker：
  - `GET /api/reports`、`POST /api/reports` — 空位回報，存 Cloudflare D1（binding `DB`）。
    打烊中的店家（Asia/Taipei 時間，含跨夜營業）前端會停用回報按鈕，
    伺服器也會以 409 拒絕回報；Demo 模式同樣適用（回報為模擬資料）。
  - `GET /api/tiles/{z}/{x}/{y}.png` — 底圖圖磚代理（設定 secret 時用 CARTO Voyager，
    未設定或 Voyager 失敗時改用 OpenStreetMap 標準圖磚）。key 只在伺服器端，不會出現在瀏覽器。
  - `GET /api/stats?cafeId=...` — 熱門時段：歷史回報依台北時間分時彙總（只回彙總，不含回報者身分）。
    回報歷史保留 180 天供彙總；只有近 1 小時會顯示為即時近況。`reports.tags` 欄位由 Worker 啟動時自動遷移新增。
  - `GET /api/health` — 檢查 Voyager key 與 DB 是否已設定（不洩漏 key）。
  - 其他路徑交給 static assets。
- `schema.sql` — D1 資料表。
- `scripts/`、`data/` — 資料收集／爬蟲／AI 結構化管線與範例輸出（見上）。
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
   改網站內容／程式請改 GitHub 並 push `main`；key 與設定才去 Cloudflare Dashboard。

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
新增／修改咖啡廳請編輯 `public/index.html` 的 `CAFES` 陣列，並同步更新
`src/cafe-hours.js` 的營業時間（伺服器以此判斷打烊、拒絕空位回報；
新店 id 需同時出現在該檔才會被接受），改完執行
`python3 scripts/check_hours_sync.py` 確認前後端時間一致，並附上資料來源；
營業時間等資訊若來源互相矛盾，請保留卡片上的警告文字，不要直接寫死。

<!-- Workers Builds reconnect verification: 2026-12-22 -->
