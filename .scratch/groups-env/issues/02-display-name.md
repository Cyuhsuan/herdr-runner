# 02: 顯示名稱

**What to build:** repo 可以有一個較短的顯示名稱，寫在腳本資料夾裡的 `name` 檔；清單上代表 repo 的地方用它，沒有時用 repo 代號。repo 代號、腳本資料夾、標籤都不變。規格見 `.scratch/groups-env/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0004。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 讀 `~/.config/runner/<repo 代號>/name` 的第一行（去掉前後空白）當顯示名稱；檔案不存在或為空時用 repo 代號（核心模組測試）
- [x] 清單 view model 帶出目前 repo 與其他 repo 執行各自的顯示名稱（核心模組測試）
- [x] `name` 是檔案，不會被當成指令（核心模組測試）
- [ ] 清單上目前 repo 與其他 repo 都顯示顯示名稱（手動驗收）
- [x] RECIPE「Done when」補上本票項目

## Answer

做法：核心模組的 `files` 新增 `readText(path)`（回傳字串或 null，照 `listDirs`／`exists` 的注入方式，`main.js` 以 `readFile` 實作）。`createRunner` 新增 `displayNameOf(repo)`：讀 `<scriptsRoot>/<repo>/name` 第一行去空白，空或不存在用 repo 代號。`list()` 的結果多了 `displayName`，`others` 每筆也多了 `displayName`（`repo` 欄位不變，停止仍用它）。`main.js` 的標題與「其他 repo」列改用顯示名稱。

驗證：
- `node --test`：74 通過、0 失敗。新增測試：「the display name is the first line of the repo's name file, trimmed」、「a missing or blank name file falls back to the repo id」、「an unconfigured repo still carries its display name」、「runs of other repos carry each repo's own display name」、「the name file is a file, so it is not a command」。
- 第一次失敗：上述前四個測試與既有的 others 測試（`displayName` 為 undefined / 欄位不符）。
- `herdr-app check mods/runner`：通過。
- 手動驗收（清單上目前 repo 與其他 repo 顯示顯示名稱）：待使用者在 Herdr 手動驗收，未安裝 mod。
- 突變測試由主 session 在整批 merge 後跑。已載入 `tdd` skill。

未完成：只有手動驗收項（已列在 RECIPE，標待驗收）。

給後續票：票 03 群組化可直接用 view 的 `displayName` 與 `others[].displayName`；「command 資料夾不含 `name`」靠 `listDirs` 只列資料夾，fake world 無法證明真實檔案系統，但規則未改。
