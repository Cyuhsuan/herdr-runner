# 04: 全部啟停與其他 repo

**What to build:** 清單最上方加「全部啟動」「全部停止」。清單下方另一區列出其他 repo 正在跑的執行，可以直接停止。核心模組提供所有 repo 運作中執行的總數，給 my-tabs 按鈕使用。

**Blocked by:** 01

**Status:** resolved

- [x] 全部啟動依指令順序逐條啟動、不互相等待，略過已運作中的（核心模組測試）
- [x] 全部停止依相反順序逐條走停止流程（核心模組測試）
- [x] 清單 view model 列出其他 repo 運作中的執行（repo、指令、worktree），且可以停止它們（核心模組測試）
- [x] 提供所有 repo 運作中執行的總數（核心模組測試）
- [ ] 清單畫面顯示上述按鈕與「其他 repo」區（手動驗收）
- [x] RECIPE「Done when」補上本票項目

## Answer

**做法**
- `core.js` 匯出純函式 `runningCount(terminals)`：runner 標籤、live、pid 相符才算運作中；`statusOf` 也改用同一個 `isRunning`。
- `list` 的 view model 新增 `others: [{ repo, command, root, terminal }]`（其他 repo 運作中，新到舊）與 `runningTotal`；repo 未設定時也有。停止其他 repo 的執行：`stop({ repo, root }, command)`。
- `startAll(ctx)`：依指令順序逐條 `start`、不等就緒，已運作中的 `skipped: true`；`stopAll(ctx)`：反序逐條走完整停止流程，未運作的 `skipped: true`。結果為 `[{ name, ok, reason?, skipped, ... }]`；05 的 `worktree-conflict` 當該條失敗帶出（含 `conflict`），不自動停對方。
- `main.js`：清單上方「全部啟動／全部停止」，下方「其他 repo」區（停止鈕）；失敗理由顯示在錯誤列。

**驗證**：`node --test` 44 通過、0 失敗；`herdr-app check mods/runner` 通過。第一次失敗：`does not provide an export named 'runningCount'`。已載入 `mattpocock-skills:tdd`。突變測試由主 session 跑。

**未完成**：畫面項目待使用者在 Herdr 手動驗收（未安裝 mod，步驟見 RECIPE「Ticket 04」）。

**與票面不同**：「其他 repo」只含別的 repo；同 repo 其他 worktree 走 05 的衝突流程。「已移除」的指令列不在全部停止範圍內。
