# 03: repo 群組清單

**What to build:** 清單改成 repo 群組：目前 repo 第一並展開，其他 repo 只列運作中的執行並可停止；每個群組可以收合，收合狀態記在 `shared()`；群組標題顯示顯示名稱與運作中數量；最上面那行 repo 名稱拿掉。規格見 `.scratch/groups-env/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0004。

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] view model 改成 repo 群組陣列：目前 repo 第一、其他 repo 依最新的執行排序（核心模組測試）
- [ ] 目前 repo 群組沿用既有的指令列（狀態、操作、衝突、指令已移除）與未設定／未裝 plugin 狀態；其他 repo 群組只含運作中的執行（指令、worktree、可停止）（核心模組測試）
- [ ] 每個群組帶出運作中數量；運作中總數規則不變（核心模組測試）
- [ ] 點群組標題收合／展開；依 repo 代號記在 `shared()`，目前 repo 每次打開都展開（手動驗收）
- [ ] 全部啟動、全部停止、重新設定、開啟腳本資料夾都在目前 repo 群組內；最上面那行 repo 名稱拿掉（手動驗收）
- [ ] RECIPE「Done when」補上本票項目
