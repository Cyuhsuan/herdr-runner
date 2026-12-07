# runner 在啟動的終端機裡載入環境變數，再 exec 啟動腳本

環境變數分兩份檔案：腳本資料夾裡 repo 一份、每條指令各一份。runner 啟動執行時不再直接跑 `bash start.sh`，而是跑隨 mod 附帶的包裝腳本 `run-with-env.sh <repo 的檔> <指令的檔> start.sh`：先 `set -a`，依序載入 repo 的、再載入指令的檔案（指令的蓋過 repo 的），然後 `exec bash start.sh`。停止流程用同一支包裝腳本執行停止腳本，所以停止腳本也拿到這些變數。腳本裡直接用 `$VAR`，不必自己找檔案。

## Considered Options

- **用 `env K=V … bash start.sh` 傳值**：最簡單，但值會出現在 argv，`ps` 和 hc 的終端機資訊都看得到。
- **用 `bash -c` 把載入邏輯寫成一行**：啟動和停止各寫一份，難以測試。
- **由 start.sh 自己 source 檔案**：runner 不必改，但每支腳本都要寫同一段，手寫腳本的人容易漏掉。

## Consequences

- 包裝層最後一定要 `exec`，讓終端機的前景程序仍然是腳本本身；否則 `runner.pid` 與前景 pid 對不上，「運作中」的判斷會壞（ADR 0001、0003）。
- 檔案要是 bash 3.2 能 source 的 `KEY=VALUE`；語法錯誤時這次執行會變成意外結束，從看輸出查原因。
- `RUNNER_*` 在檔案之後設定，撞名時以 runner 的值為準。
- 改了檔案要到下次啟動才生效；運作中的執行不受影響。
