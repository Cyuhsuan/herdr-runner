# 07: install-plugin 權限

**What to build:** 在 home 個人層 repo 的 `install-plugin.sh` 加上讀、寫 `~/.config/runner/` 的允許規則，讓初始設定 skill 寫腳本時不必逐檔同意；再對所有已裝過個人層 plugin 的 repo 重跑一次。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 在 home repo 開分支修改；規則和既有的 `memory/`、`report/` 規則用同一套機制
- [x] 個人層既有的 bash 測試加一條：規則有補上，重跑不重複（bash 測試）
- [x] 對所有 `.claude/settings.local.json` 已啟用 `home@home-local` 的 repo 重跑，回報跑了哪些 repo
- [x] 若 home repo 的 AGENTS.md 有升級檢查清單或權限說明，一併更新

## Answer

由主 session 直接實作（ticket-implementer 的 worktree 隔離在 runner repo，無法操作 home repo）。

- 分支：home repo `feat/runner-setup-07`，已併入整合分支 `feat/runner-setup`（commit `efd005c`）。
- `scripts/install-plugin.sh` 多加 `Read(~/.config/runner/**)`、`Edit(~/.config/runner/**)`，和 `memory/`、`report/` 規則共用同一段 python 去重寫入。
- 測試：新增 `scripts/tests/install-plugin.test.sh`（假的 `claude` 替身），驗證兩條規則補上、既有 memory 規則仍在、重跑後各只有一條；`scripts/tests/*.test.sh` 全部通過。
- 重跑：對 14 個已啟用 `home@home-local` 的 repo 重跑新版腳本，全部成功：personal/ 下 herdr-decision-picker、aud、poc、implement-swarm、herdr-nvim、herdr-runner、redmine-tools、herdr-beacon、herdr-git-graph、herdr-report-browser、db-client；work/ 下 work-repo-a、work-repo-a-v2、work-repo-b。
- AGENTS.md：測試清單與目錄表的 `install-plugin.sh` 列已更新（home repo 沒有獨立的權限說明段落）。
