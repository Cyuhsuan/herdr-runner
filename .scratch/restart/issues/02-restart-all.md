# 02: 全部重新啟動

**What to build:** 群組標題多一顆「全部重新啟動」圖示按鈕，在全部停止之後、「⋯」之前。按下後重新啟動這個 repo 當下運作中的指令：依指令的相反順序全部停完，再依指令順序逐條啟動；沒在運作的指令不碰。對象就是票 01「單條重新啟動可用」的那些指令，在按下當時決定。在彈出顯示方式下，進行中清單底部顯示一行提示，說明收起清單會停在已停止。在 herdr-runner 做。規格見 `.scratch/restart/spec.md`（使用者故事 20 到 42），用語見 `GLOSSARY.md` 的「全部重新啟動」。

**Blocked by:** 01

**Status:** resolved

- [x] 對象只有按下當時運作中（含啟動中）的指令；沒在運作的指令不會被啟動（核心模組測試）
- [x] 目前 repo：只算這個 worktree 的執行，另一個 worktree 跑的衝突執行沒被停（核心模組測試）
- [x] 其他 repo：只算主 worktree 的執行，其他 worktree 的執行沒被停（核心模組測試）
- [x] 「指令已移除」的列沒被停（核心模組測試）
- [x] 順序：依指令的相反順序停止，全部停完才開始啟動，依指令順序啟動，不等前一條開始服務（核心模組測試）
- [x] 停止失敗的那一條不啟動，其餘照樣啟動（核心模組測試）
- [x] 啟動失敗後繼續啟動下一條（核心模組測試）
- [x] 回傳的結果列出每一條失敗，格式和全部啟動、全部停止一致（核心模組測試）
- [x] 群組的整組操作多一項重新啟動：有對象時為真，沒有對象時為假，其他 repo 沒有 repo 路徑時為假（核心模組測試）
- [ ] 群組標題右側四顆：全部啟動、全部停止、全部重新啟動、「⋯」；圖示和單條重新啟動同一個（手動驗收）
- [ ] tooltip：目前 repo「全部重新啟動（這個 worktree）」，其他 repo「全部重新啟動（主 worktree）」（手動驗收）
- [ ] 不可用時半透明、不可按；未設定的目前 repo 不顯示（手動驗收）
- [ ] 進行中整份清單的按鈕都變灰；有任何單條動作進行中時不能按；不跳確認（手動驗收）
- [ ] 做完後失敗的與「檢查終端機沒帶起」的合成清單底部一行（手動驗收）
- [ ] 彈出顯示方式下，進行中清單底部顯示「重新啟動中，收起清單會停在已停止」，做完消失；側欄不顯示；單條重新啟動不顯示（手動驗收）
- [ ] 在彈出清單進行中按 Esc，對象停在「已停止」，按全部啟動可以補回（手動驗收）
- [ ] 拿一個實際的 repo 全部重新啟動：原本停著的指令沒被帶起來，順序正確（手動驗收）
- [ ] 從其他 repo 群組全部重新啟動，只動主 worktree 的執行（手動驗收）
- [ ] 側欄 280px 寬時群組標題不破版（顯示名稱更早截斷可以接受）；破版時自行調整間距或截斷，調不了才停下來回報（手動驗收）
- [x] RECIPE「Done when」補上本票項目

## Answer

**做法**
- `mods/runner/core.js`：新增 `restartAll(ctx)`。對象在按下當時用 `list(ctx).groups[0].commands` 篩出「不在其他 worktree（無 `root`）且 `actions.restart`」的指令；目前 repo 傳 `ctx`，其他 repo 傳 `{ repo, root: 主 worktree }`，所以不沿用 `allWorktrees`，其他 worktree 的執行與「指令已移除」的列都不會被停。把 `stopAll` 裡「依序交出停止流程、再逐條等結束」抽成共用的 `stopTargets(repo, targets)`，`stopAll` 與 `restartAll` 共用。`restartAll` 先以相反順序全部停完，再依指令順序逐條 `start`，停止失敗（含按下後才結束的 `not-running`）的不啟動並原樣回報，啟動失敗不影響下一條；回傳依指令順序、格式同 `startAll`／`stopAll`。
- 群組 `bulk` 多 `restart`：目前 repo 為「有不在其他 worktree 且可重新啟動的列」；其他 repo 為 `canStart && 主 worktree 有可重新啟動的指令`（沒有 repo 路徑為假）。
- `mods/runner/main.js`：`actAll` 多 `"restart"`，群組標題在全部停止之後、「⋯」之前多 `rotate-cw` 圖示按鈕（tooltip 依範圍）；沿用 `*` busy、不跳確認、失敗與檢查終端機合成底部一行。新增 `restartingAll`，只在彈出顯示方式且全部重新啟動進行中，於底部顯示「重新啟動中，收起清單會停在已停止」，做完清除；側欄與單條不顯示。
- RECIPE 補上本票段落。README 本票未動（留給文件票）。

**驗證**
- 第一次失敗（紅燈）：`test/restart.test.js` 新增 8 項全敗，例如「restart all touches only commands running when pressed…」→ `runner(...).restartAll is not a function`；bulk 那項為 `bulk.restart` 是 `undefined`。
- `node --test`：192 通過、0 失敗（既有 `repo-groups.test.js` 五處 `bulk` 的 deepEqual 補上 `restart` 欄）。
- `herdr-app check mods/runner`：通過。
- 突變測試由主 session 在整批票 merge 後跑，本票略過。已載入 `mattpocock-skills:tdd`。

**未完成（需在 Herdr App 手動驗收，我驗不了，沒有勾）**
- 群組標題四顆按鈕、圖示、tooltip、半透明與不顯示、進行中變灰
- 做完後底部一行（失敗與檢查終端機）
- 彈出清單的提示行與 Esc 中途收起
- 實際 repo 全部重新啟動（沒在跑的不被帶起、順序）、其他 repo 群組只動主 worktree
- 側欄 280px 群組標題不破版：多一顆 24px 按鈕加間距，名稱欄是 `flex_1 min_w(0) truncate`，依程式碼推估只會更早截斷；沒調整，仍需實測。
- 因此票上標「手動驗收」的項目維持 `- [ ]`；`Status` 依規定改為 `resolved`，這些項目列在這裡為未驗。

**給後續票**
- 全部重新啟動在彈出清單中途收起時，還沒做的啟動被取消、停止流程在背景做完，對象停在已停止（符合規格）；README 要寫明。
