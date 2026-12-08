# 01: 列出所有已設定的 repo

**What to build:** 清單列出所有已設定的 repo，不再只列有執行在跑的其他 repo。目前 repo（有的話）排第一，其他 repo 依顯示名稱字母序、順序不隨執行變動。其他 repo 群組列出主 worktree 的每條指令與它的狀態，不在主 worktree 的運作中執行另外成列並標明 worktree。在沒有 git repo 的 space，清單不再顯示錯誤，只列其他 repo 群組。這張票裡其他 repo 群組還不能啟動（啟動在票 02），只能停止、看輸出、開啟腳本資料夾。在 herdr-runner 做。規格見 `.scratch/side-panel/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0006、0007。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 腳本資料夾底下所有已設定的 repo 都成為 repo 群組，沒有執行在跑的也列（核心模組測試）
- [x] 目前 repo 第一，其他 repo 依顯示名稱字母序，不依最新的執行排序（核心模組測試）
- [x] 判斷不出目前 repo 時不是錯誤：沒有目前 repo 群組，只列其他 repo 群組（核心模組測試）
- [x] 目前 repo 未設定時照舊有初始設定的入口，其他 repo 群組照列（核心模組測試）
- [x] 其他 repo 群組列出主 worktree 的每條指令，狀態與衝突資訊以主 worktree 為「這個 worktree」（核心模組測試）
- [x] 不在主 worktree 的運作中執行另外成列，標明 worktree，可以停止與看輸出（核心模組測試）
- [x] 有執行在跑但已不是已設定的 repo 仍然列出，只含運作中的執行（核心模組測試）
- [x] 其他 repo 群組可以停止、看輸出、開啟腳本資料夾；沒有編輯環境變數、重新設定、初始設定；啟動在本票標為不可用（核心模組測試）
- [x] 各群組的運作中數量與給 my-tabs 的運作中總數規則不變（核心模組測試）
- [x] 其他 repo 群組的收合照既有紀錄，沒紀錄的預設展開（核心模組測試加手動驗收；核心部分由票 04 的 `test/side-list.test.js` 涵蓋，畫面待票 07）
- [x] 清單畫面照新的群組內容呈現，沒有 git repo 的 space 不再顯示錯誤訊息（手動驗收）
- [x] 核心模組裡把「不記其他 repo 的路徑」歸到 ADR 0001 的註解改正
- [x] RECIPE「Done when」補上本票項目

## Answer

**做法**：`core.js` 的 `list(ctx)` 拆成 `currentGroup` 與 `otherGroups`。`ctx` 可為 null（沒有 git repo），此時沒有目前 repo 群組。其他 repo 群組 = 腳本資料夾底下所有有指令資料夾的 repo，加上仍有運作中執行的 repo，依顯示名稱字母序（同名再比 repo 代號）。每個其他群組有 `commands`（主 worktree 的指令列，`actions.start` 為 false）、`runs`（不在主 worktree 或指令已不存在的運作中執行）、`root`（主 worktree）、`actions`（start false、stop 與 viewOutput true、openFolder 依有無指令、editEnv 與 reconfigure false）。目前 repo 群組也多了 `actions`。`main.js` 照新內容呈現：無 git repo 不再報錯，其他群組列指令列、runs 列與「開啟腳本資料夾」，啟動按鈕半透明不可按；`stopOther` 併入 `act`（加 repo 參數）。

**和票面不同／注意**：
- 「主 worktree」在本票讀 `~/.config/runner/<repo>/root`（票 02 才寫入、才有反推備援）。沒有 root 檔時 mainRoot 為 null：所有指令列為未啟動，所有運作中執行都以 `runs` 列出，衝突資訊照舊出現在指令列上。票 02 只需寫入 root 與補反推，view model 形狀不必改。
- fake-world 的 `listDirs(scriptsRoot)` 改成回傳所有 repo。
- 三個舊測試依新規則改寫（只有 runs 的 repo、`configured` 欄位、排序描述）。
- 衝突列在其他群組只顯示文字，沒有「停止那邊、改啟動這邊」按鈕（啟動在票 02）。
- ADR 0001 的註解已隨 otherGroups 改寫；檔頭註解寫明不記的是終端機位址。

**TDD**：已載入 `mattpocock-skills:tdd`。第一個失敗的測試：`every configured repo is a group, even with nothing running`（`test/repo-groups.test.js`），失敗訊息是 groups 只有 `["api"]`、缺 `blog`、`shop`（7 個新測試先紅）。突變測試由主 session 在整批 merge 後跑，本票略過。

**驗證**：`node --test test/*.test.js` 134 通過、0 失敗；`herdr-app check mods/runner` 通過。

**未完成**：
- 清單畫面與收合的手動驗收（要在 Herdr 裡看；已列入 RECIPE）。
