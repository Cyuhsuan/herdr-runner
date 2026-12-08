# 06: runner-setup 寫 repo 路徑

**What to build:** `home:runner-setup` 做初始設定或重新設定時，在那個 repo 的腳本資料夾寫一份 repo 路徑（`root` 檔，一行主 worktree 的絕對路徑，格式比照 `name` 檔），讓新設定的 repo 立刻能從別的 space 啟動。取不到主 worktree（bare repo）就不寫。**在個人層 repo 做**（`home:runner-setup` skill），先讀個人層的 `AGENTS.md`。規格見 `.scratch/side-panel/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0006、0007。（這三份都在 herdr-runner repo）

**Blocked by:** 02

**Status:** resolved

- [x] skill 在初始設定與重新設定時寫入 `root`，內容是主 worktree 的絕對路徑（在非主 worktree 裡執行時也寫主 worktree）
- [x] 已有 `root` 且內容相同時不重寫；不同時更新
- [x] 取不到主 worktree 時不寫，並在回報裡說明
- [x] skill 的說明裡寫明 `root` 的用途與格式，用語照 herdr-runner 的 `GLOSSARY.md`（repo 路徑）
- [x] 手動驗收（票 07 執行）：拿一個已設定的 repo 實際跑一次重新設定，確認寫了 `root`

## Answer

Status: resolved

由主 session 實作（實作代理被限制只能在 herdr-runner 的 worktree 跑 git，使用者決定改由主 session 做）。

做法：個人層 repo 的分支 `feat/runner-setup-repo-path`，commit `723109d`，只改 `plugin/skills/runner-setup/SKILL.md`，沒有 push、沒有合併進個人層的 `main`。

- 第 1 節 Locate 加上「Repo path（`root`）」：一行主 worktree 的絕對路徑，寫明用途（runner 用它從別的 space 啟動，一律跑在主 worktree）。取法和 runner 核心模組的判斷一致：`git rev-parse --path-format=absolute --git-common-dir` 的輸出以 `/.git` 結尾時去掉這個結尾，在非主 worktree 裡也一樣；不是這個結尾（bare repo）就沒有 repo 路徑。
- 第 5 節：確認時一併列出要寫進 `root` 的 repo 路徑；新增第 4 步，初始設定與重新設定都寫 `root`（路徑加換行，和 runner 寫的格式相同），內容相同不動、不同就覆寫，沒有 repo 路徑時不寫並在回報裡說明。

驗證：
- 個人層是 Markdown，沒有建置或測試流程；skill 的 `description` 沒改，觸發條件不變。
- 手動驗收（實際跑一次重新設定確認寫了 `root`）留給票 07，尚未做。

與票面不同：無。
