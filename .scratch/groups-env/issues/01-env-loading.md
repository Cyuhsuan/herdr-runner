# 01: 環境變數載入

**What to build:** 啟動執行時，runner 先載入 repo 層與指令層的環境變數檔，再執行啟動腳本；停止流程呼叫停止腳本前也載入同樣兩份檔案。腳本裡直接用 `$VAR`。規格見 `.scratch/groups-env/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0004。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 啟動改成 `bash -c` 包一層：`set -a`、依序 source repo 層與指令層的 `env`（存在才載入）、`exec bash start.sh`；檔案路徑以參數傳入，值不出現在 argv（核心模組測試）
- [x] 包裝層 exec 後前景 pid 就是啟動腳本的 pid，`runner.pid` 判斷不變（bash 行為測試）
- [x] 指令層蓋過 repo 層；檔案不存在時跳過；語法錯誤時非零結束，執行顯示意外結束（bash 行為測試）
- [x] `stop-flow.sh` 呼叫停止腳本前載入兩層 `env`（停止當下的內容），`RUNNER_*` 不被檔案蓋掉（bash 行為測試）
- [ ] 改了檔案在下次啟動才生效，運作中的執行不受影響（手動驗收）
- [x] RECIPE「Done when」補上本票項目

## Answer

分支 `feat/groups-env-ticket-01`。已載入 `mattpocock-skills:tdd`。core 測試先紅後綠（2 題失敗：start 的 argv、stop 的 env）。包裝腳本與 stop-flow 的改動我先寫、才補 bash 測試；之後還原舊 `stop-flow.sh` 確認新測試會失敗（stop-flow 新題 not ok），再還原。突變測試由主 session 跑，本票略過。

### 做法
- 新增 `mods/runner/run-with-env.sh`：`bash run-with-env.sh <repo env> <command env> <script>`。`set -a` 依序 source 兩份（不存在跳過；source 失敗印 `runner: cannot load <檔>` 並 exit 1），`set +a`，還原 source 前已有的 `RUNNER_*`（檔案蓋不掉），最後 `exec bash <script>`。
- core.js：新依賴 `startWrapScript`（main.js 路徑與 stop-flow.sh 同資料夾）；start 命令改為 `bash <wrap> <repo env> <command env> start.sh`；stop 流程環境多傳 `RUNNER_ENV_REPO`、`RUNNER_ENV_COMMAND`（路徑）。
- stop-flow.sh：以同資料夾的 `run-with-env.sh` 執行 stop.sh（停止當下才載入），並把 `RUNNER_ENV_*` 從 stop.sh 的環境拿掉。

### 驗收
- [x] start 命令只帶路徑：core.test.js「start opens a background hc terminal…」。
- [x] exec 後 pid 不變、指令層蓋過、缺檔跳過、語法錯誤非零、`RUNNER_*` 不被蓋：test/run-with-env.test.js 5 題。
- [x] stop.sh 拿到兩層 env：test/stop-flow.test.js 新題。
- [x] RECIPE 已補本票「Done when」。
- `node --test`、`herdr-app check mods/runner` 結果見 commit 後回報。
- [ ] 改了檔案下次啟動才生效（手動驗收）：待使用者在 Herdr 手動驗收（RECIPE 有步驟）。未安裝 mod。

### 與票面不同／給後續票
- 票面「`bash -c` 包一層」改為隨 mod 附帶的 `run-with-env.sh`，start 與 stop 共用。
- RECIPE 末尾新增一節，合併時保留兩邊即可。
