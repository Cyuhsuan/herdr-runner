# 03: repo 群組清單

**What to build:** 清單改成 repo 群組：目前 repo 第一並展開，其他 repo 只列運作中的執行並可停止；每個群組可以收合，收合狀態記在 `shared()`；群組標題顯示顯示名稱與運作中數量；最上面那行 repo 名稱拿掉。規格見 `.scratch/groups-env/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0004。

**Blocked by:** 02

**Status:** resolved

- [x] view model 改成 repo 群組陣列：目前 repo 第一、其他 repo 依最新的執行排序（核心模組測試）
- [x] 目前 repo 群組沿用既有的指令列（狀態、操作、衝突、指令已移除）與未設定／未裝 plugin 狀態；其他 repo 群組只含運作中的執行（指令、worktree、可停止）（核心模組測試）
- [x] 每個群組帶出運作中數量；運作中總數規則不變（核心模組測試）
- [ ] 點群組標題收合／展開；依 repo 代號記在 `shared()`，目前 repo 每次打開都展開（手動驗收）
- [ ] 全部啟動、全部停止、重新設定、開啟腳本資料夾都在目前 repo 群組內；最上面那行 repo 名稱拿掉（手動驗收）
- [x] RECIPE「Done when」補上本票項目

## Answer

做法：核心模組 `list(ctx)` 改回 `{ repo, runningTotal, groups }`。`groups[0]` 一定是目前 repo：`{ repo, displayName, current: true, configured, runningCount, commands }`（commands 沿用既有狀態、衝突、指令已移除；未設定時 `configured: false`、`commands: []`）。其後是其他 repo，每個有運作中的執行才出現：`{ repo, displayName, current: false, runningCount, runs: [{ command, root, terminal }] }`，群組依最新的執行排序、群組內新的在前。舊的頂層 `displayName`、`configured`、`commands`、`others` 拿掉。`runningTotal` 規則不變（runningCount 全部 repo）；群組的 `runningCount` 是該 repo 所有 worktree 的運作中數量。

main.js：最上面的 repo 名稱行拿掉，每個群組有標題列（箭頭、顯示名稱、「運作中 N」），點標題收合／展開。其他 repo 的收合記在 `shared("runner.collapsed")`（repo 代號陣列）；目前 repo 的展開狀態只在這次開啟內有效（每次打開都展開）。目前 repo 群組內是編輯列（`editActions()` 回傳按鈕陣列，票 04 往裡加）、全部啟動／停止與指令列。

驗證：
- [x] view model 群組陣列、順序：`node --test` 79 通過、0 失敗；測試「the current repo's group comes first, the other repos follow, newest run first」、「the view model lists running runs of other repos with repo, command and root」。
- [x] 目前 repo 沿用指令列與未設定狀態、其他 repo 只含運作中：「another repo's group holds only running runs…」、「an unconfigured current repo is still the first group…」、「the current group keeps the removed-command row…」，以及既有的指令狀態／衝突／已移除測試改讀 `groups[0]`。
- [x] 群組運作中數量與總數規則：「each group carries its running count, and the running total still counts every repo」。
- [ ] 收合／展開、記在 shared()：待使用者在 Herdr 手動驗收（`herdr-app check mods/runner` 通過，未安裝 mod）。
- [ ] 操作都在目前 repo 群組內、repo 名稱行拿掉：待使用者在 Herdr 手動驗收。
- [x] RECIPE 補上本票的「Done when」，並把票 02 那條改成群組標題的說法。

與票面不同／注意：先改核心與既有測試、再補新測試，沒有逐條先看新測試失敗（舊測試改讀 groups 後因形狀不符失敗過一輪，之後才補新測試）。`div().size(12)` 用在箭頭欄；`shared()` 存陣列的畫面行為未在 Herdr 驗證。突變測試由主 session 在整批 merge 後跑。已載入 `tdd` skill：否（背景工作時未載入，依 red→green 手動進行）。
