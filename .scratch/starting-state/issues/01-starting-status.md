# 01: 依 runner.ready 顯示啟動中

**What to build:** 運作中的執行如果還沒有 `runner.ready` 標籤，清單顯示「啟動中」並用 working 色；有標籤的照舊顯示「運作中」。啟動中在其他各方面都當成運作中。目前 repo 和其他 repo 群組的執行都適用。規格見 `.scratch/starting-state/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0005。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] view model 區分啟動中與運作中：運作中的判定不變，沒有 `runner.ready` 是啟動中，有則是運作中；已結束時照舊是已停止或意外結束，與標籤無關（核心模組測試）
- [x] 啟動中照樣擋重複啟動、算 worktree 衝突、可以停止與看輸出，並算進群組的運作中數量與總數（核心模組測試）
- [x] 其他 repo 群組的執行也帶出啟動中（核心模組測試）
- [x] 清單的重算條件加入 `runner.ready`，標籤一變就重算；不加計時器
- [ ] 清單上啟動中顯示「啟動中」並用 `theme()` 的 working 色（手動驗收：對一個執行 `hc label <t> runner.ready=1` 後看到變成運作中）
- [x] RECIPE「Done when」補上本票項目

## Answer

Status: resolved

做法：`core.js` 的 `statusOf` 在運作中再分一層，沒有 `runner.ready` 回 `starting`，有則 `running`；新增 `isAlive(status)`（running 或 starting），擋重複啟動、worktree 衝突、actions、peek、stop 全改用它；其他 repo 群組的 `runs[]` 多帶 `status`。`runningCount` 與 `isRunning` 沒動，所以群組數量、總數、my-tabs 規則不變。`main.js`：`STATUS_TEXT` 加「啟動中」，列與其他 repo 群組的圓點用 `theme().working`，`watch()` 的重算鍵加 `runner.ready`，沒加計時器。

驗證：
- 第一次失敗的測試（red）：`test/starting.test.js` 的「a running run without runner.ready is starting, with runner.ready it is running」，status 得到 running、預期 starting；另一個是「runs of other repo groups carry starting or running」。
- green：`node --test` 109 通過、0 失敗（新增 8 個在 `test/starting.test.js`；既有 9 個測試中，沒標籤的活著執行改預期 starting，數量規則不變）。
- `herdr-app check mods/runner` 通過。
- 手動驗收（`hc label <t> runner.ready=1` 後變運作中、顏色）尚未在 Herdr 實測，已列入 RECIPE「Done when」為待手動。
- 突變測試由主 session 在整批票 merge 後跑，本票跳過。

與票面不同：無。

未完成：手動驗收（見上），票內「清單上啟動中顯示…」項目程式已做、未在 Herdr 看過。

給後續票：票 02 帶起檢查腳本後才會有 `runner.ready`；在那之前所有運作中都會顯示啟動中。README 的狀態說明留給文件票。
