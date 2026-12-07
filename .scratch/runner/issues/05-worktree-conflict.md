# 05: worktree 衝突

**What to build:** 同一個 repo 的另一個 worktree 正在跑同一條指令時，啟動會被擋下並提示是哪個 worktree，並提供「停止那邊、改啟動這邊」。

**Blocked by:** 01

**Status:** resolved

- [x] 另一個 worktree（同 `runner.repo`、`runner.command`，不同 `runner.root`）有運作中的執行時，啟動被擋下，view model 帶出衝突的 worktree（核心模組測試）
- [x] 「停止那邊、改啟動這邊」先完成那邊的停止流程，再啟動這邊（核心模組測試）
- [ ] 清單顯示提示與按鈕（手動驗收）
- [x] RECIPE「Done when」補上本票項目

## Answer

**做法**
- core.js：新增 `conflictOf`（同 repo、同指令、不同 `runner.root`、狀態為運作中的終端機）；`start` 在 `already-running` 之後回 `{ ok:false, reason:"worktree-conflict", conflict:{ root, terminal } }`；view model 每條指令多 `conflict`（本 worktree 已在運作時為 null）；新增 `stopThenStart(ctx, name)`：對衝突的 worktree 跑完整停止流程（`stop` 以對方的 root 為 ctx），再 `start`。
- main.js：有 `conflict` 的列下方多一行提示「另一個 worktree 正在跑：<root>」與「停止那邊、改啟動這邊」按鈕，按下呼叫 `stopThenStart`。
- RECIPE.md「Done when」補票 05 項目。

**TDD**：已載入 `mattpocock-skills:tdd`。第一次失敗：`start is refused while another worktree...`（actual `[true, undefined]`，預期 `[false, "worktree-conflict"]`）與 `runner(...).stopThenStart is not a function`。
**驗證**：`node --test` 28 通過、0 失敗；`herdr-app check mods/runner` 通過。突變測試由主 session 於整批 merge 後執行，本票跳過。

**未完成**
- 清單的提示與按鈕畫面：待使用者在 Herdr 手動驗收（未安裝 mod；步驟見 RECIPE.md 票 05）。

**給後續票**
- `commandView` 多了 `conflict` 欄位；已結束或被停止的另一 worktree 不算衝突。全部啟動若遇到 `worktree-conflict` 應視為該條失敗並回報，不要自動停止對方。
