# 02: repo 路徑與從別的 space 啟動

**What to build:** runner 在腳本資料夾記下每個 repo 的 repo 路徑（`root` 檔，一行主 worktree 的絕對路徑），並用它讓其他 repo 群組可以單條啟動與全部啟動，一律跑在主 worktree。repo 路徑失效時先從開著的 space 反推；都找不到就停用啟動並提示怎麼補上。其他 repo 群組的全部停止停掉那個 repo 所有 worktree 的執行；目前 repo 的全部停止照舊只停這個 worktree。在 herdr-runner 做。規格見 `.scratch/side-panel/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0006、0007。

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] 判斷出目前 repo 且它已設定時，`root` 不存在或內容不同就寫入；相同不寫；取不到主 worktree（bare repo）不寫；未設定的 repo 不寫（核心模組測試）
- [ ] 其他 repo 群組的啟動用 `root` 的路徑當工作目錄（核心模組測試）
- [ ] `root` 指向的資料夾不存在或沒有 `root` 時，從開著的 space 與 pane 的工作目錄反推出那個 repo 的主 worktree 來用，不回寫（核心模組測試）
- [ ] 都找不到時：群組照樣列出指令與狀態，啟動與全部啟動不可用，帶提示「找不到 repo 路徑：〈路徑〉，到那個 repo 的 space 打開一次清單即可補上」（沒有 `root` 時不帶路徑）；停止、看輸出、開啟腳本資料夾照常（核心模組測試）
- [ ] 從其他 repo 群組啟動：擋重複啟動、worktree 衝突與「停止那邊、改啟動這邊」沿用既有規則（核心模組測試）
- [ ] 其他 repo 群組的全部啟動依指令順序、略過運作中的（核心模組測試）
- [ ] 其他 repo 群組的全部停止停掉那個 repo 所有 worktree 的運作中執行，依指令的相反順序（核心模組測試）
- [ ] 目前 repo 的全部啟動、全部停止行為不變，全部停止只停這個 worktree（核心模組測試）
- [ ] 清單上其他 repo 群組有啟動、全部啟動、全部停止可按，路徑失效的提示顯示在群組裡（手動驗收：在別的 space 啟動另一個 repo 的指令，執行的工作目錄是它的主 worktree）
- [ ] RECIPE「Done when」補上本票項目
