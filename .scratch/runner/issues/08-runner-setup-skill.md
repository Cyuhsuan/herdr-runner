# 08: runner-setup skill

**What to build:** 在 home 個人層 plugin 新增 skill `home:runner-setup`。在某個 repo 執行它時，AI 讀 repo 推出要跑的指令，先把每條指令的啟動腳本與停止腳本內容列給使用者確認，再寫入腳本資料夾。已有腳本時是重新設定：讀現有腳本並在上面修改。腳本規則見 runner repo 的 ADR 0002、0003 與 spec「腳本規則」。

**Blocked by:** 07

**Status:** ready-for-agent

- [x] 先讀 home repo 的 AGENTS.md，skill 的結構與寫法照 home repo 既有 skill 的慣例
- [x] 讀 README、launchSettings、package.json、docker-compose 等推出指令；可參考 run-local-dev 的偵測規則，但不呼叫 `dev.sh`
- [x] 產出的腳本：bash 3.2 相容、啟動腳本最後一行 `exec` 主程式、前置步驟在 `exec` 之前；停止腳本可用 `RUNNER_*` 環境變數
- [x] Docker 依賴服務自成一條指令（前景 `docker compose up`，停止腳本 `docker compose stop`），指令資料夾加數字前綴決定順序
- [x] 腳本資料夾為 `~/.config/runner/<主 worktree 資料夾名>/<指令名>/`；寫入前先列內容並等使用者確認
- [x] 重新設定時讀現有腳本並在上面修改，刪除指令前先確認
- [ ] 驗收：拿一個工作 repo 實際跑一次初始設定，產出的腳本能被 runner 啟動與停止，回報產出內容

## Answer

由主 session 直接實作（ticket-implementer 的 worktree 隔離在 runner repo，無法操作 home repo）。

- 分支：home repo `feat/runner-setup-08`，已併入整合分支 `feat/runner-setup`（commit `45b94a4`）。home 的 `main` 沒動。
- 新增 `plugin/skills/runner-setup/SKILL.md`（英文，和 home 既有 skill 一致）：定位腳本資料夾（以主 worktree 資料夾名為 repo key）→ 依有無指令資料夾判斷初始設定或重新設定 → 讀 README、docker-compose、launchSettings／csproj、package.json 等推出指令（可參考 run-local-dev 的 `references/detection.md`，明確禁止呼叫 `dev.sh`）→ 腳本規則（bash 3.2、`set -e`、最後一行 `exec`、不得背景化、停止腳本只做收尾並可用 `RUNNER_*`、30 秒上限）→ Docker 依賴服務自成一條（前景 `docker compose up <service>`、停止腳本 `docker compose stop <service>`）、資料夾加兩位數前綴 → 先列出完整腳本內容等使用者確認，刪除指令另外確認，再寫入並列出目錄樹。
- 本票不寫自動測試（spec Testing Decisions：skill 以實際跑一次驗收）。
- **未完成**：最後一項驗收（拿工作 repo 實跑初始設定）需要使用者在場確認腳本內容，而且 skill 要等 `feat/runner-setup` 併進 home 的 `main` 後才會在其他 repo 生效。Status 維持 ready-for-agent，待使用者驗收。
