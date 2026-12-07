# 01: 環境變數載入

**What to build:** 啟動執行時，runner 先載入 repo 層與指令層的環境變數檔，再執行啟動腳本；停止流程呼叫停止腳本前也載入同樣兩份檔案。腳本裡直接用 `$VAR`。規格見 `.scratch/groups-env/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0004。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] 啟動改成 `bash -c` 包一層：`set -a`、依序 source repo 層與指令層的 `env`（存在才載入）、`exec bash start.sh`；檔案路徑以參數傳入，值不出現在 argv（核心模組測試）
- [ ] 包裝層 exec 後前景 pid 就是啟動腳本的 pid，`runner.pid` 判斷不變（bash 行為測試）
- [ ] 指令層蓋過 repo 層；檔案不存在時跳過；語法錯誤時非零結束，執行顯示意外結束（bash 行為測試）
- [ ] `stop-flow.sh` 呼叫停止腳本前載入兩層 `env`（停止當下的內容），`RUNNER_*` 不被檔案蓋掉（bash 行為測試）
- [ ] 改了檔案在下次啟動才生效，運作中的執行不受影響（手動驗收）
- [ ] RECIPE「Done when」補上本票項目
