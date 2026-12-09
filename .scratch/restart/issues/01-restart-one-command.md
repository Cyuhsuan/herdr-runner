# 01: 重新啟動一條指令

**What to build:** 運作中的指令列多一顆「重新啟動」圖示按鈕，在看輸出和停止之間。按下後跑完這條指令既有的停止流程，等執行結束，再用既有的啟動流程在同一個 worktree 啟動它，產生新的執行。做法和現有的「停止那邊、改啟動這邊」相同，差別只在停止與啟動是同一個 worktree。不新增腳本種類、不新增狀態、不新增標籤。在 herdr-runner 做。規格見 `.scratch/restart/spec.md`（使用者故事 1 到 19），用語見 `GLOSSARY.md` 的「重新啟動」。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 指令列可做的操作多一項重新啟動：運作中、啟動中為真；未啟動、已停止、意外結束為假（核心模組測試）
- [x] 「指令已移除」的列沒有重新啟動（核心模組測試）
- [x] 其他 repo 群組：主 worktree 的執行有重新啟動；不在主 worktree 的執行那幾列沒有；沒有 repo 路徑時都沒有（核心模組測試）
- [x] 重新啟動一條指令：先停止，執行結束後才啟動；新的執行在原本的 worktree（核心模組測試）
- [x] 停止失敗或逾時時不啟動，回傳停止的原因（核心模組測試）
- [x] 停止成功但啟動失敗時，回傳啟動的原因（核心模組測試）
- [x] 回傳的結果格式和既有的啟動、停止一致（核心模組測試）
- [ ] 失敗在畫面上沿用清單底部「〈指令〉：〈原因〉」那一行顯示（手動驗收）
- [ ] 指令列在看輸出與停止之間多一顆 24px 圖示按鈕，tooltip「重新啟動」；不可用時不顯示（手動驗收）
- [x] 圖示用新的 Lucide `rotate-cw`，圖示檔放在既有的圖示資料夾，來源補進 `NOTICE`；衝突列的圖示不動
- [ ] 進行中那一列的按鈕變灰，其他列照常；不跳確認（手動驗收）
- [ ] 拿一個實際的 repo 重新啟動一條指令：新的執行起來、改過的環境變數生效（手動驗收）
- [ ] 從其他 repo 群組重新啟動一條指令，新的執行在主 worktree（手動驗收）
- [ ] 彈出與側欄兩種顯示方式行為相同（手動驗收）
- [ ] 側欄 280px 寬時指令列不破版；破版時自行調整間距或截斷，調不了才停下來回報（手動驗收）
- [x] RECIPE「Done when」補上本票項目

## Answer

**做法**
- `mods/runner/core.js`：`commandView` 的 `actions` 多 `restart`（運作中、啟動中為真）。目前 repo 群組的「指令已移除」列明確設為 `restart: false`；其他 repo 群組的列用 `canStart && restart`（沒有 repo 路徑為假），不在主 worktree 的執行（`runs`）本來就不是指令列，沒有該欄。
- 新增 `restart(ctx, name)`，回傳結果格式同 `start`／`stop`。和 `stopThenStart` 抽成共用的 `stopAndStart(stopCtx, startCtx, name)`（先停、等結束、成功才啟動；停止失敗原樣回傳），所以兩者沒有重複程式。
- `mods/runner/main.js`：指令列在看輸出與停止之間，`actions.restart` 為真時多一顆 24px 圖示按鈕（`rotate-cw`，tooltip「重新啟動」），沿用 `act()` 的 busy 鎖定與底部「〈指令〉：〈原因〉」；不可用時不顯示。
- 圖示 `mods/runner/icons/rotate-cw.svg`（Lucide，筆寬 1.75），`NOTICE` 補一行；衝突列圖示沒動。RECIPE「Done when」補了本票段落。

**驗證**
- 第一次失敗（紅燈）：`test/restart.test.js` 8 項全敗，例如「restart stops first, starts only after the run has ended, in the same worktree」→ `runner(...).restart is not a function`，其餘為 `actions.restart` 是 `undefined`。
- `node --test`：184 通過、0 失敗（含 `test/restart.test.js` 8 項；既有 `core.test.js`、`starting.test.js` 五處 `actions` 的 deepEqual 補上 `restart` 欄）。
- `herdr-app check mods/runner`：通過。
- 突變測試由主 session 在整批票 merge 後跑，本票略過。已載入 `mattpocock-skills:tdd`。

**未完成（需在 Herdr App 手動驗收，我驗不了，沒有勾）**
- 按鈕位置、24px、tooltip、不可用時不顯示（畫面）
- 進行中那一列變灰、其他列照常、不跳確認
- 失敗在清單底部顯示「〈指令〉：〈原因〉」（畫面）
- 實際 repo 重新啟動、改過的環境變數生效
- 其他 repo 群組重新啟動，新的執行在主 worktree
- 彈出與側欄行為相同
- 側欄 280px 不破版：依程式碼推估，名稱欄是 `flex_1 min_w(0) truncate`，多出的 24px＋6px 間距會讓名稱更早被截斷，不會把列撐破；沒調整間距，仍需實測。

**給後續票**
- 全部重新啟動可直接用 `actions.restart` 判斷對象；核心已有 `stopAndStart`，可參考其「停止失敗不啟動」的做法。
- 單條重新啟動在 `not-running`（按下時已結束）會回傳 `not-running`，不會啟動。
- README 本票未動，留給文件票。
