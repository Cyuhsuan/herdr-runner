# 06: 重開與留成分頁的判定

**What to build:** App 重開後清單照樣找回原本運作中的執行；在 peek 按了「留成分頁」、之後重開機讓同一位址變回 shell 時，判定為已結束而不是誤判成還在跑；指令資料夾被刪掉但還有執行時，標成「指令已移除」且仍可停止。

**Blocked by:** 01

**Status:** resolved

- [x] 只靠 `hc ls --all --label` 找回執行，不依賴 mod 內存的狀態（核心模組測試：沒有任何先前狀態也能列出運作中的執行）
- [x] 終端機 live 但前景 pid 與 `runner.pid` 不符時，依有無 `runner.stopping` 判定為已停止或意外結束（核心模組測試）
- [x] 終端機已不存在時，不顯示殘留的運作中（核心模組測試）
- [x] 指令資料夾已刪除但有執行標籤指向它時，狀態為「指令已移除」，停止時跳過停止腳本、直接走 Ctrl-C 與 kill（核心模組測試）
- [x] RECIPE「Done when」補上本票項目

## Answer

**做法**：`core.js` 的 `list` 另外找出「本 repo、本 worktree、有執行中的 run、但資料夾已不存在」的指令，加在清單最後，status 為 `removed`（顯示「指令已移除」，可停止、不可啟動）；只有已結束 run 的已刪資料夾不列。全部資料夾被刪但仍有執行時 `configured` 仍為 true。`stop` 在指令已不在資料夾清單時跳過 stop.sh，直接 Ctrl-C，再 kill。`main.js` 補狀態文字與顏色。其餘三項（無狀態找回、pid 不符、終端機消失）票 01 的 `statusOf` 已涵蓋，本票補測試鎖住行為。

**與票面不同**：「只靠 `hc ls --all --label`」沿用票 01 的 `hc connect terminal.list`（hc ls 沒有標籤）。

**TDD**：已載入 `mattpocock-skills:tdd`。第一次失敗：`06: a deleted command folder with a live run shows removed and can still be stopped`（status 為 running 而非 removed）。`node --test` 31 通過、0 失敗。突變測試由主 session 於整批 merge 後執行，本票跳過。

**未完成**：Herdr 內的手動驗收（見 RECIPE「Ticket 06」）。
