# 06: runner-setup 寫 repo 路徑

**What to build:** `home:runner-setup` 做初始設定或重新設定時，在那個 repo 的腳本資料夾寫一份 repo 路徑（`root` 檔，一行主 worktree 的絕對路徑，格式比照 `name` 檔），讓新設定的 repo 立刻能從別的 space 啟動。取不到主 worktree（bare repo）就不寫。**在個人層 repo 做**（`home:runner-setup` skill），先讀個人層的 `AGENTS.md`。規格見 `.scratch/side-panel/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0006、0007。（這三份都在 herdr-runner repo）

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] skill 在初始設定與重新設定時寫入 `root`，內容是主 worktree 的絕對路徑（在非主 worktree 裡執行時也寫主 worktree）
- [ ] 已有 `root` 且內容相同時不重寫；不同時更新
- [ ] 取不到主 worktree 時不寫，並在回報裡說明
- [ ] skill 的說明裡寫明 `root` 的用途與格式，用語照 herdr-runner 的 `GLOSSARY.md`（repo 路徑）
- [ ] 手動驗收（票 07 執行）：拿一個已設定的 repo 實際跑一次重新設定，確認寫了 `root`
