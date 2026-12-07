# 07: install-plugin 權限

**What to build:** 在 home 個人層 repo 的 `install-plugin.sh` 加上讀、寫 `~/.config/runner/` 的允許規則，讓初始設定 skill 寫腳本時不必逐檔同意；再對所有已裝過個人層 plugin 的 repo 重跑一次。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] 在 home repo 開分支修改；規則和既有的 `memory/`、`report/` 規則用同一套機制
- [ ] 個人層既有的 bash 測試加一條：規則有補上，重跑不重複（bash 測試）
- [ ] 對所有 `.claude/settings.local.json` 已啟用 `home@home-local` 的 repo 重跑，回報跑了哪些 repo
- [ ] 若 home repo 的 AGENTS.md 有升級檢查清單或權限說明，一併更新
