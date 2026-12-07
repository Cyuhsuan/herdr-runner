# 08: runner-setup skill

**What to build:** 在 home 個人層 plugin 新增 skill `home:runner-setup`。在某個 repo 執行它時，AI 讀 repo 推出要跑的指令，先把每條指令的啟動腳本與停止腳本內容列給使用者確認，再寫入腳本資料夾。已有腳本時是重新設定：讀現有腳本並在上面修改。腳本規則見 runner repo 的 ADR 0002、0003 與 spec「腳本規則」。

**Blocked by:** 07

**Status:** ready-for-agent

- [ ] 先讀 home repo 的 AGENTS.md，skill 的結構與寫法照 home repo 既有 skill 的慣例
- [ ] 讀 README、launchSettings、package.json、docker-compose 等推出指令；可參考 run-local-dev 的偵測規則，但不呼叫 `dev.sh`
- [ ] 產出的腳本：bash 3.2 相容、啟動腳本最後一行 `exec` 主程式、前置步驟在 `exec` 之前；停止腳本可用 `RUNNER_*` 環境變數
- [ ] Docker 依賴服務自成一條指令（前景 `docker compose up`，停止腳本 `docker compose stop`），指令資料夾加數字前綴決定順序
- [ ] 腳本資料夾為 `~/.config/runner/<主 worktree 資料夾名>/<指令名>/`；寫入前先列內容並等使用者確認
- [ ] 重新設定時讀現有腳本並在上面修改，刪除指令前先確認
- [ ] 驗收：拿一個工作 repo 實際跑一次初始設定，產出的腳本能被 runner 啟動與停止，回報產出內容
