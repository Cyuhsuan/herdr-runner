# 01: 依 runner.ready 顯示啟動中

**What to build:** 運作中的執行如果還沒有 `runner.ready` 標籤，清單顯示「啟動中」並用 working 色；有標籤的照舊顯示「運作中」。啟動中在其他各方面都當成運作中。目前 repo 和其他 repo 群組的執行都適用。規格見 `.scratch/starting-state/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0005。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] view model 區分啟動中與運作中：運作中的判定不變，沒有 `runner.ready` 是啟動中，有則是運作中；已結束時照舊是已停止或意外結束，與標籤無關（核心模組測試）
- [ ] 啟動中照樣擋重複啟動、算 worktree 衝突、可以停止與看輸出，並算進群組的運作中數量與總數（核心模組測試）
- [ ] 其他 repo 群組的執行也帶出啟動中（核心模組測試）
- [ ] 清單的重算條件加入 `runner.ready`，標籤一變就重算；不加計時器
- [ ] 清單上啟動中顯示「啟動中」並用 `theme()` 的 working 色（手動驗收：對一個執行 `hc label <t> runner.ready=1` 後看到變成運作中）
- [ ] RECIPE「Done when」補上本票項目

## Answer
