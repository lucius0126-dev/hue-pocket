# hue-pocket
拾色 Hue Pocket — 相機取色與隨身配色工具

## 同網域衣櫥

- 拾色主站：`https://color.bidezato.com/`
- 隨身衣櫥：`https://color.bidezato.com/wardrobe/`
- `CNAME`、既有 PWA manifest、`hue-pocket-v1` 本機筆記資料和每日色彩文章更新流程保持原樣。
- 拾色 Service Worker 僅快取原有精確資產清單；明確忽略 `/wardrobe` 與 `/wardrobe/` 下的全部請求，不提供跨應用首頁 fallback。

### 同步衣櫥發布檔

將最終檢查過的衣櫥 `dist/` 內容放入本 repository 的 `wardrobe/` 目錄（`wardrobe/index.html` 為入口），不要複製整個開發專案、`.openai/`、使用者備份或測試資料。建置程式只會發布 `scripts/build_site.py` 內的 `WARDROBE_FILES`、可選的 `THIRD_PARTY_NOTICES.md` / `.txt`、`assets/**/*.svg` 和 `licenses/**/*.txt`。缺少必要執行檔、模型或 ONNX Runtime 檔時會中止建置。

同步後執行：

```sh
python -m unittest discover -s tests -p "test_*.py"
node --test tests/service-worker.test.mjs
python scripts/build_site.py --previous-url https://color.bidezato.com/trend-news.json
```

最終 `_site/` 會同時保留拾色主站與 `wardrobe/` 子目錄。推送 `main` 會由既有 GitHub Actions workflow 自動部署整個 `_site/`；每日 cron 維持 `23 22 * * *`。
