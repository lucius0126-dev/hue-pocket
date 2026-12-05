# 衣櫥雲端同步部署

這份設定已準備完成，尚未建立 Render 資源。需先取得使用者對持續月費的批准，再套用 Blueprint。

目標工作區為 **Lucius ERP**（`tea-d7ok0cv7f7vs73aua4fg`）。前端維持在 [拾色網域的衣櫥](https://color.bidezato.com/wardrobe/)，此部署只新增加密同步 API 與永久資料庫。

## 費用

以下依 2026-12-05 查閱的 [Render 官方價格](https://render.com/pricing.md) 計算本次新增資源的基本月費：

| 資源 | 設定 | 每月 USD |
| --- | --- | ---: |
| 同步 API | Free Web Service，0.1 CPU／512 MB | $0.00 |
| PostgreSQL 運算 | `0.1c-256mb`，0.1 CPU／256 MB | $6.00 |
| PostgreSQL 儲存 | 1 GB × $0.30／GB | $0.30 |
| 合計 | 一個 API、一個資料庫 | **$6.30** |

這是新增資源的基本費用，未含工作區既有帳單、稅金或超額用量。資料庫儲存自動擴充已關閉，避免隨用量自動增加儲存費。

Free API 閒置 15 分鐘會休眠，下次同步可能需約 1 分鐘喚醒。衣物資料存放 PostgreSQL，不依賴會隨重啟消失的 API 本機檔案。免費 PostgreSQL 建立後 30 天會到期，因此本設定採用付費資料庫。[免費方案限制](https://render.com/docs/free.md)

## 設定與來源

- Git repository：`https://github.com/lucius0126-dev/hue-pocket`，分支 `main`。
- 將本機 `cloud/` 內容同步到該 repository 的 `wardrobe-cloud/`，包括 `package-lock.json`；排除 `.env`、`node_modules/`、測試資料與任何憑證。
- Blueprint 路徑：`wardrobe-cloud/render.yaml`；API 的 `rootDir` 為 `wardrobe-cloud`。
- `pocket-wardrobe-sync` 和 `pocket-wardrobe-db` 都位於 Singapore；免費 Web Service 可向同工作區、同區域資料庫發出內網請求。[私人網路規則](https://render.com/docs/private-network.md)
- API 使用 `npm ci --omit=dev` 建置、`node server.mjs` 啟動，健康檢查為 `/healthz`。Node 固定為官方文件目前列出的 `24.22.1`。[Node 版本設定](https://render.com/docs/node-version.md)
- CORS 只允許 `https://color.bidezato.com`。`DATABASE_URL` 由 `fromDatabase.connectionString` 注入內網連線字串；資料庫 `ipAllowList: []` 關閉所有外網連線。連線憑證不寫進 Git。[Blueprint 參數與秘密值規則](https://render.com/docs/blueprint-spec.md)

## 批准後的部署步驟

1. 確認使用者已批准上述持續費用；確認工作區內沒有同名資源，避免意外接管既有服務。
2. 將已測試的後端與此 YAML 同步到 `wardrobe-cloud/`，提交並推送到 repository 的 `main`。
3. 在 Lucius ERP 工作區建立 Blueprint，選取上述 repository 與 `wardrobe-cloud/render.yaml`。先檢查計畫只新增本文件的兩個資源、資料庫 1 GB、月費符合批准範圍，再套用。
4. 等待 API 部署完成，確認其實際 HTTPS 位址的 `/healthz` 回傳 `200` 和 `{"ok":true}`。
5. 將前端同步服務設定改成剛建立的實際 API 位址；從衣櫥網域測試兩個獨立瀏覽器的建立／連接、照片同步、衝突處理和重新整理後持久化，再發布前端。

API 採 `autoDeployTrigger: commit`，後續 `main` 中 `wardrobe-cloud/` 的更新會自動部署。不要將尚未建立或未驗證的服務網址填入正式前端。

## 驗證狀態

已用 2026-12-05 取得的 [Render 官方 JSON Schema](https://render.com/schema/render.yaml.json) 和 Python `jsonschema` 驗證此 YAML。Schema 接受新方案 ID `0.1c-256mb`、`diskSizeGB: 1`、Singapore、`fromDatabase` 與空 IP allowlist。

此檢查只驗證結構；尚未進行 Render 平台的套用前計畫檢查或建立資源。未安裝 Render CLI，也未觸發部署。
