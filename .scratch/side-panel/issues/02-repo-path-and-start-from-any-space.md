# 02: repo 路徑與從別的 space 啟動

**What to build:** runner 在腳本資料夾記下每個 repo 的 repo 路徑（`root` 檔，一行主 worktree 的絕對路徑），並用它讓其他 repo 群組可以單條啟動與全部啟動，一律跑在主 worktree。repo 路徑失效時先從開著的 space 反推；都找不到就停用啟動並提示怎麼補上。其他 repo 群組的全部停止停掉那個 repo 所有 worktree 的執行；目前 repo 的全部停止照舊只停這個 worktree。在 herdr-runner 做。規格見 `.scratch/side-panel/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0006、0007。

**Blocked by:** 01

**Status:** resolved

- [x] 判斷出目前 repo 且它已設定時，`root` 不存在或內容不同就寫入；相同不寫；取不到主 worktree（bare repo）不寫；未設定的 repo 不寫（核心模組測試）
- [x] 其他 repo 群組的啟動用 `root` 的路徑當工作目錄（核心模組測試）
- [x] `root` 指向的資料夾不存在或沒有 `root` 時，從開著的 space 與 pane 的工作目錄反推出那個 repo 的主 worktree 來用，不回寫（核心模組測試）
- [x] 都找不到時：群組照樣列出指令與狀態，啟動與全部啟動不可用，帶提示「找不到 repo 路徑：〈路徑〉，到那個 repo 的 space 打開一次清單即可補上」（沒有 `root` 時不帶路徑）；停止、看輸出、開啟腳本資料夾照常（核心模組測試）
- [x] 從其他 repo 群組啟動：擋重複啟動、worktree 衝突與「停止那邊、改啟動這邊」沿用既有規則（核心模組測試）
- [x] 其他 repo 群組的全部啟動依指令順序、略過運作中的（核心模組測試）
- [x] 其他 repo 群組的全部停止停掉那個 repo 所有 worktree 的運作中執行，依指令的相反順序（核心模組測試）
- [x] 目前 repo 的全部啟動、全部停止行為不變，全部停止只停這個 worktree（核心模組測試）
- [ ] 清單上其他 repo 群組有啟動、全部啟動、全部停止可按，路徑失效的提示顯示在群組裡（手動驗收：在別的 space 啟動另一個 repo 的指令，執行的工作目錄是它的主 worktree）（2026-12-08 使用者已驗收啟動、全部啟動、全部停止；路徑失效的提示未列入驗收清單，尚未實看）
- [x] RECIPE「Done when」補上本票項目

## Answer

**做法**：`core.js` 新增 `recordRoot`（`list(ctx)` 時，ctx 有 `mainRoot` 且已設定、檔案缺或內容不同才寫 `root`）與 `findRoot`（對開著的 space 資料夾跑 git rev-parse，找 repo 代號相同且有主 worktree 的）。`list(ctx, { folders })` 多收 `folders`（main.js 的 `allFolders()`：所有 space 與 pane 的工作目錄）。其他群組的 `root` = `root` 檔的路徑（資料夾存在）否則反推，都沒有則 null；新欄位 `missingRoot`（`{path}`，path 可為 null）、`runRoot`（列找執行與停止用的路徑，root 失效時是記下的舊路徑）；`actions.start` 與各指令的 `actions.start` 依 root 可用與否。`start` 沒有 root 回 `no-root`。`stopAll(ctx, { allWorktrees: true })` 停該 repo 所有 worktree 的運作中執行、依指令反序；預設仍只停這個 worktree。main.js：其他群組有全部啟動／全部停止、衝突列的「停止那邊、改啟動這邊」、找不到路徑的提示；啟動鈕可按。

**和票面不同／注意**：
- 「初始設定時也寫」是票 06，本票沒做。
- 舊測試 `another repo group can stop...` 的群組 `actions.start` 改成 true（有 root 時可啟動）；repo-groups 測試的 setRoot 也標記資料夾存在；fake-world 加了 `gitAt` 與 exec 的 git 處理。
- 其他群組的全部啟動／停止按鈕目前是票 01 的文字按鈕；圖示排版在票 03。

**TDD**：已載入 `mattpocock-skills:tdd`。第一個失敗的測試：`a configured current repo writes its main worktree to \`root\` when the file is missing`（`test/repo-path.test.js`），失敗是 `root` 檔沒被寫入（9 個新測試先紅）。突變測試由主 session 在整批 merge 後跑，本票略過。

**驗證**：`node --test test/*.test.js` 147 通過、0 失敗；`herdr-app check mods/runner` 通過。

**未完成**：
- 清單畫面的手動驗收（要在 Herdr 裡看；已列入 RECIPE）。
