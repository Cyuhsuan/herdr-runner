# 01: 列出所有已設定的 repo

**What to build:** 清單列出所有已設定的 repo，不再只列有執行在跑的其他 repo。目前 repo（有的話）排第一，其他 repo 依顯示名稱字母序、順序不隨執行變動。其他 repo 群組列出主 worktree 的每條指令與它的狀態，不在主 worktree 的運作中執行另外成列並標明 worktree。在沒有 git repo 的 space，清單不再顯示錯誤，只列其他 repo 群組。這張票裡其他 repo 群組還不能啟動（啟動在票 02），只能停止、看輸出、開啟腳本資料夾。在 herdr-runner 做。規格見 `.scratch/side-panel/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0006、0007。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] 腳本資料夾底下所有已設定的 repo 都成為 repo 群組，沒有執行在跑的也列（核心模組測試）
- [ ] 目前 repo 第一，其他 repo 依顯示名稱字母序，不依最新的執行排序（核心模組測試）
- [ ] 判斷不出目前 repo 時不是錯誤：沒有目前 repo 群組，只列其他 repo 群組（核心模組測試）
- [ ] 目前 repo 未設定時照舊有初始設定的入口，其他 repo 群組照列（核心模組測試）
- [ ] 其他 repo 群組列出主 worktree 的每條指令，狀態與衝突資訊以主 worktree 為「這個 worktree」（核心模組測試）
- [ ] 不在主 worktree 的運作中執行另外成列，標明 worktree，可以停止與看輸出（核心模組測試）
- [ ] 有執行在跑但已不是已設定的 repo 仍然列出，只含運作中的執行（核心模組測試）
- [ ] 其他 repo 群組可以停止、看輸出、開啟腳本資料夾；沒有編輯環境變數、重新設定、初始設定；啟動在本票標為不可用（核心模組測試）
- [ ] 各群組的運作中數量與給 my-tabs 的運作中總數規則不變（核心模組測試）
- [ ] 其他 repo 群組的收合照既有紀錄，沒紀錄的預設展開
- [ ] 清單畫面照新的群組內容呈現，沒有 git repo 的 space 不再顯示錯誤訊息（手動驗收）
- [ ] 核心模組裡把「不記其他 repo 的路徑」歸到 ADR 0001 的註解改正
- [ ] RECIPE「Done when」補上本票項目
