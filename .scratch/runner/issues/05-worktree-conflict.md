# 05: worktree 衝突

**What to build:** 同一個 repo 的另一個 worktree 正在跑同一條指令時，啟動會被擋下並提示是哪個 worktree，並提供「停止那邊、改啟動這邊」。

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] 另一個 worktree（同 `runner.repo`、`runner.command`，不同 `runner.root`）有運作中的執行時，啟動被擋下，view model 帶出衝突的 worktree（核心模組測試）
- [ ] 「停止那邊、改啟動這邊」先完成那邊的停止流程，再啟動這邊（核心模組測試）
- [ ] 清單顯示提示與按鈕（手動驗收）
- [ ] RECIPE「Done when」補上本票項目
