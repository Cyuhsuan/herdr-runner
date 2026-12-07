# 02: 顯示名稱

**What to build:** repo 可以有一個較短的顯示名稱，寫在腳本資料夾裡的 `name` 檔；清單上代表 repo 的地方用它，沒有時用 repo 代號。repo 代號、腳本資料夾、標籤都不變。規格見 `.scratch/groups-env/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0004。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] 讀 `~/.config/runner/<repo 代號>/name` 的第一行（去掉前後空白）當顯示名稱；檔案不存在或為空時用 repo 代號（核心模組測試）
- [ ] 清單 view model 帶出目前 repo 與其他 repo 執行各自的顯示名稱（核心模組測試）
- [ ] `name` 是檔案，不會被當成指令（核心模組測試）
- [ ] 清單上目前 repo 與其他 repo 都顯示顯示名稱（手動驗收）
- [ ] RECIPE「Done when」補上本票項目
