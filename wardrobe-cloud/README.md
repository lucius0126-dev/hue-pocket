# 衣櫥雲端同步服務

獨立 Node.js / PostgreSQL 服務，只儲存瀏覽器加密後的衣櫥索引與照片。不處理去背、不讀取原始照片，也不需要接觸既有 ERP 的資料表。

## 啟動與部署

```sh
npm ci
npm run check
npm test
npm start
```

執行版本為 Node.js 24 或 25，Render 使用 `NODE_VERSION=24.22.1`（或部署時已驗證的 24.x 修補版本）。`server.mjs` 綁定 `0.0.0.0:$PORT`，預設 10000；健康檢查 `/healthz` 會實際查詢資料庫。

必要環境變數：

| 名稱 | 用途 |
| --- | --- |
| `DATABASE_URL` | PostgreSQL 連線字串；應使用部署平台的秘密環境變數，不得放入 Git。 |
| `ALLOWED_ORIGINS` | 可選，以逗號分隔完整來源；預設只有 `https://color.bidezato.com`。本機測試需明確加入 localhost 的來源與埠。 |
| `TRUST_PROXY` | 在 Render 單層代理後設 `1`；Render 的 `RENDER=true` 也會選用單層設定。其他環境預設不信任轉送 IP。 |
| `PORT` | 部署平台提供，預設 10000。 |
| `MAX_WARDROBES` | 全服務衣櫥數上限，預設4。資料庫鎖防止並行建立超額；同一同步碼的冪等重試不佔新名額。必須評估資料庫容量後才能提高。 |

資料庫在啟動時建立 `wardrobe_cloud` 與 `wardrobe_cloud_blobs`。缺少資料庫或初始化失敗時會停止，沒有記憶體或臨時磁碟的正式環境替代方案。Postgres 容量、備份、費用由部署平台管理；部署前應選擇不會自動到期的儲存方案。

在包含其他應用的 repository 中可使用：

- Build command：`npm ci --prefix cloud`
- Start command：`npm start --prefix cloud`
- Health check path：`/healthz`

`cloud/` 不能放入公開靜態網站的發布清單；只部署到後端執行服務。前端只需 API URL，不需資料庫密碼。

## API 合約

每個受保護請求都使用 `Authorization: Bearer <token>`，token 為 **32 bytes 的 canonical base64url 編碼，恰好 43 字元**。伺服器只保存 wire token 字串的 SHA-256，不保存 token 或同步碼。瀏覽器應從私人同步碼以獨立用途衍生驗證 token 和 AES 金鑰；不可將私人同步碼或 token 放在 URL。

| 方法與路徑 | 行為 |
| --- | --- |
| `POST /v1/wardrobes` | 建立衣櫥，回傳 `{id,revision}`（201）。相同 token 重試取得同一衣櫥（200），避免網路中斷造成孤兒。 |
| `GET /v1/wardrobes/:id` | 回傳 `{revision,manifest,updatedAt}`；空衣櫥的 manifest 為 null，其他為標準 base64 的加密 bytes。 |
| `PUT /v1/wardrobes/:id` | JSON `{expectedRevision,manifest}`；僅當 revision 符合才更新，回傳 `{revision,updatedAt}`。 |
| `HEAD /v1/wardrobes/:id/blobs/:sha256` | 驗證身分後查詢照片是否存在（200／404），回傳 Content-Length，沒有內容。 |
| `PUT /v1/wardrobes/:id/blobs/:sha256` | `application/octet-stream` 加密 bytes。新照片201，已有相同識別碼200並保留原有內容。回傳 `{created,size}`。 |
| `GET /v1/wardrobes/:id/blobs/:sha256` | 驗證身分後回傳原加密 bytes。 |

衣櫥 ID 是 UUID，照片識別碼是 64 字元小寫十六進位 SHA-256。所有未知衣櫥與錯誤 token 都回401。不同衣櫥不能探查或讀取彼此照片，即使知道相同照片識別碼。

索引讀取回傳 `ETag: "<revision>"` 與 `X-Wardrobe-Revision`，可用 `If-None-Match` 取得304，減少自動輪詢流量。回應一律禁止共用快取。CORS僅允許指定的完整來源，沒有萬用來源或cookie認證。

錯誤格式為 `{error:{code,message}}`。版本衝突是409且含頂層 `revision`。前端應先下載最新索引並三方合併，再重試；不能直接用新revision覆蓋另一裝置修改。429/503可能帶 `Retry-After`，前端應退避重試。

## 容量與限制

- 加密索引：29 bytes～2 MiB（標準base64解碼後）。
- 單張加密照片：29 bytes～24 MiB；照片格式與解密結果由前端驗證。
- 每個雲端衣櫥：最多150 MiB加密照片、5000筆照片blob；相同blob不重複計量。
- 全服務預設最多4個衣櫥，因此照片內容最多600 MiB；資料庫本身仍需預留索引、WAL及管理空間。達上限回`SERVICE_CAPACITY`，不會自動擴容或新增付費資源。
- 目前沒有自動刪除舊blob，刪除或替換照片後的舊blob仍計入容量，保留以防其他裝置尚未合併。新增回收功能時必須連同revision和裝置離線合併設計，避免刪掉尚在使用的圖片。
- 每IP最多10次建立請求／小時；API最多1200次／5分鐘；同服務同時最多4個照片上傳。限制保存在程序記憶體，適用目前單實例部署，不是跨實例的全域限制。
- 不提供同步碼重設、電子郵件驗證或帳號找回。私人同步碼是存取與解密憑證，使用者需保存。

## 驗證

`npm test` 在隔離的HTTP測試服務確認驗證隔離、競爭版本衝突、不可變照片、quota錯誤、大小限制、CORS、請求節流及資料庫健康檢查。測試用記憶體store僅存在於 `tests/api.test.mjs`。

設定秘密環境變數 `TEST_DATABASE_URL` 後，另執行真正PostgreSQL整合測試，驗證相同token的競爭建立、row lock、revision compare-and-swap與blob去重。測試會在資料庫建立隨機命名的暫用schema，完成後刪除該schema，不操作既有應用資料表。尚未提供此變數時該項測試明確標記SKIP。

`npm test` 也會使用開發相依的PGlite執行實際PostgreSQL SQL，驗證建表、版本CAS、容量上限與rollback、加密bytes隔離、關閉後重開的資料持久化。PGlite只有單一後端連線，adapter會序列化完整交易；真正Postgres的多連線鎖競爭仍由上面的整合測試驗證。

本機瀏覽器端到端測試可用 `node dev-server.mjs`。該入口只綁定 `127.0.0.1:4190`，資料寫入系統暫存目錄的獨立 `wardrobe-cloud-dev-*` 目錄，僅允許localhost來源，且拒絕`NODE_ENV=production`或Render環境。可透過`DEV_PORT`、`DEV_ALLOWED_ORIGINS`調整本機埠與來源；要測試重啟後持久化，可把印出的暫存路徑設為`WARDROBE_DEV_DATA_DIR`。這個入口不在正式啟動腳本中，正式部署可使用`npm ci --omit=dev`排除PGlite。

依據：[Express 5 API](https://expressjs.com/en/5x/api/)、[node-postgres交易](https://node-postgres.com/features/transactions)、[Render Node版本](https://render.com/docs/node-version)。
