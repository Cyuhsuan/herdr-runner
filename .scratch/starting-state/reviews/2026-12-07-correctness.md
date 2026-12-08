# 審查報告：啟動中狀態（correctness）

- 範圍：`git diff main...feat/starting-state`（merge-base `bba66f6`，head `736f049`），16 個檔案，+602／−55
- 面向：只看正確性；規範與 spec 對照不在這份
- 依據：`.scratch/starting-state/spec.md`、ADR 0004、ADR 0005
- 實測：`node --test test/*.test.js` 123 個全過；另外在 scratchpad 用真的 `/bin/bash` 3.2.57、真的 `ps` 和 `lsof`，搭配假的 hc，跑了 `ready-check.sh`（真的目標程序帶一個 python 子程序在聽 port）；也看了真的 `hc get --json` 輸出格式

## 問題

### 1. 〔中〕〔正確性〕`hc label` 失敗時檢查腳本照樣結束，這次執行會一直停在啟動中，清單也不會提示
- 位置：mods/runner/ready-check.sh:58-59
- 觸發情境：判定已開始服務的那一輪，`hc label --json <target> runner.ready=1` 剛好失敗（hc 暫時連不上、回非 0）。腳本把輸出和結束碼都丟掉後直接 `exit 0`，`--rm` 也會把檢查終端機移除。結果是這次執行到結束前都沒有 `runner.ready`，清單一直顯示啟動中。清單不知道檢查已經結束，所以不會顯示任何錯誤。
- 證據：
  ```bash
  if [ -n "$ready" ]; then
    "$HC" label --json "$TARGET" runner.ready=1 >/dev/null 2>&1
    exit 0
  fi
  ```
  這和腳本開頭自己寫的原則「A failed hc call says nothing, so it keeps waiting」不一致，也不符合 spec「開始服務就加 `runner.ready=1` 後結束」。實測：假 hc 的 `label` 回 exit 1，腳本 0.05 秒內就以 0 結束，log 只有一次 `label` 呼叫，之後沒有重試。
- 建議修法：label 成功才結束，失敗就往下走到 `sleep`，下一輪重新判定，判定成立時再補一次標籤：
  ```bash
  if [ -n "$ready" ] && "$HC" label --json "$TARGET" runner.ready=1 >/dev/null 2>&1; then
    exit 0
  fi
  ```
  另外在 `test/ready-check.test.js` 補一條測試：假 hc 的 label 先失敗一次，要確認它會重試、最後加上標籤。
- 信心：確定（行為已重現；hc 實際多常失敗不確定，所以列為中）
- 處理：已修（本批 commit；測試：when the label call fails it keeps waiting and labels again on the next round）

### 2. 〔輕〕〔正確性〕沒有檢查終端機的存活執行會一直顯示啟動中：mod 升級前就在跑的執行，和 `no-pid` 這條路
- 位置：mods/runner/core.js:173（`statusOf`）、mods/runner/core.js:325（`no-pid` 提早 return，不會帶起檢查）
- 觸發情境：
  1. 換上這版 mod 時，用舊版啟動、還在跑的執行沒有 `runner.ready`，也沒有檢查終端機，所以從原本的「運作中」變成永遠的「啟動中」，要停止再啟動才會好。
  2. `start()` 問了 5 次都拿不到 pid，回 `{ ok: false, reason: "no-pid" }`，但那個終端機其實還活著、沒有 `runner.pid`。`isRunning` 在 pid 是 undefined 時視為運作中，以前顯示運作中，現在顯示啟動中且不會結束。
- 證據：`statusOf` 只看標籤有沒有 `runner.ready`（173 行）。`beginReadyCheck` 只在 326 行 `runner.pid` 補上之後才呼叫，325 行的 `no-pid` 分支不會經過那裡。README「下列情況會一直停在啟動中」只列了檢查終端機帶起失敗，沒有列這兩種。
- 建議修法（需要人決定）：
  - a. 只寫進文件：README／RECIPE 的升級說明補一句「升級後，運作中的指令要停止再啟動，才會從啟動中變成運作中」（建議，改動最小）。
  - b. `no-pid` 這種本來就算啟動失敗，維持現狀，但在 README「一直停在啟動中」的清單補上。
  - c. 清單看到「存活、沒有 `runner.ready`、也沒有 `runner.pid`」的舊執行時，直接當成運作中。這會多一條判定規則，超出 spec。
- 信心：確定（邏輯）；影響範圍只在升級當下和少見的 `no-pid`，所以列為輕
- 處理：已修（本批 commit；README 中英與 ADR 0005 補上舊執行要停止再啟動、`no-pid` 會一直停在啟動中，程式不動，依 Q40）

### 3. 〔判斷題〕〔正確性〕建置期間，子孫程序短暫聽 TCP port 會讓執行提早變成運作中，而且之後不會退回
- 位置：mods/runner/ready-check.sh:51-56（前景還是 shell 時也做 `listening`）
- 觸發情境：`start.sh` 還在建置或前置步驟時（前景是 bash），bash 帶起的某個子孫程序聽了 loopback TCP，例如 Gradle daemon、Kotlin compile daemon、Bazel server、`dotnet test` 的 vstest.console 和 testhost（兩者之間走 TCP loopback）、`node --inspect`。檢查在那 2 秒內看到 LISTEN，就加上 `runner.ready=1`。依 ADR 0005 這個標籤不會再移除，所以後面的 migration 和主程式啟動期間都會顯示運作中。
- 證據：`family "$fgpid"` 從前景 bash 往下走所有子孫，`lsof -iTCP -sTCP:LISTEN` 只要有任何一個 pid 符合就成立，沒有區分建置階段和主程式階段。
  - 使用者目前的兩個工作 repo 已經查過，**不會**觸發：`dotnet build` 的 MSBuild node 和 VBCSCompiler 在 macOS 上用 named pipe（Unix domain socket），`-iTCP` 不會列出；兩個 `Database/DbMigrator` 都是 `Microsoft.NET.Sdk` 的 Exe，原始碼裡沒有 WebApplication、Kestrel 或 TcpListener；`npm ci` 也不聽 port。所以這條是一般性的風險。
  - ADR 0005 Consequences 只寫到「先聽管理 port」的提早，沒有寫到建置期間的提早。
- 建議修法（擇一或並用）：
  - a. README「怎樣算開始服務」補一句：建置工具若帶起聽 TCP 的 daemon（例如 Gradle），會提早變成運作中；這時可以改用 `READY_WHEN=exec`，或在 `exec` 之前先停掉 daemon。
  - b. 前景還是 shell 時，要連續兩輪都看到 LISTEN 才算，可以濾掉 testhost 這類短暫的 listener；但擋不住會一直活著的 daemon。
  - c. 前景還是 shell 時完全不看 LISTEN。這會讓沒有 `exec` 的腳本永遠停在啟動中，不建議。
- 信心：可能（機制確定；實際會不會發生要看建置工具）
- 處理：已修（本批 commit；README 中英與 ADR 0005 補上建置期間子程序短暫聽 TCP 會提早變運作中，程式不動，依 Q40）

## 查過、沒有問題的部分

- **bash 3.2 相容**：`local`、process substitution `<(...)`、`${x##*/}`、BSD `grep -oE`／`sed -E`、macOS awk 的 `do…while` 都能用；真的 `/bin/bash` 3.2.57 加真的 `ps`／`lsof` 跑過，有正確走到孫程序（bash 帶起的 python）的 LISTEN 並加上標籤。
- **`set -u`**：`ready-check.sh` 和 `run-with-env.sh` 都沒開 `set -u`。`exec bash` 之後也不會繼承（實測 `set -a; …; set +a` 之後，子 bash 的 `$-` 是 `hBc`，`SHELLOPTS` 沒有被 export）。就算開了，bash 3.2 在 `set -u` 下展開空的 `"$@"` 也不會報錯（已實測）。
- **`hc get` 輸出解析**：真的 hc 輸出是單行 JSON、key 依字母排序，foreground 物件是 `{"argv":…,"cwd":…,"name":…,"pid":…}`，所以 `"name":"…","pid":N` 一定相鄰。頂層的 `name` 後面接 `notify`、`parent`，不會誤配。找不到終端機時，stdout 是 `{"error":{…,"kind":"not_found",…}}`、exit 3，腳本的 case 比對得到。
- **foreground 名稱**：hc 回報的是實際執行檔的檔名（例如 claude 顯示成版本號檔名）。本機的 `~/.docker/bin/docker` 解析後是 `/Applications/Docker.app/Contents/Resources/bin/docker`，名稱是 `docker`；`docker compose` 的 plugin 是 docker 的子程序，前景仍是 docker。
- **目標結束時會退出、不殘留**：finished、not_found、前景 pid 不符三種情況都會 `exit 0`，最慢晚 2 秒（測試有涵蓋）。`--rm` 會移除終端機。hc 一直失敗時會無限等待，這是刻意的設計（和 stop-flow 的 `is_gone` 原則相同）；Herdr 結束時 pty hangup 也會把它帶走。`lsof -iTCP -sTCP:LISTEN` 實測 0.025 秒，每 2 秒一次的成本可以忽略。
- **core.js `start()`**：檢查終端機在 `runner.pid` 標籤補上之後才帶起，pid 和標籤用同一個值；沒有任何 `runner.*` 標籤，所以 `runs()`、main.js 的重算鍵、my-tabs 都看不到它；帶起失敗或腳本不存在時，start 仍然回 `ok: true` 並附上 `readyCheck.message`。單條、`stopThenStart`、全部啟動的錯誤顯示都有接到（main.js:128、148-154）。
- **run-with-env.sh 參數轉傳**：既有的兩個呼叫端（core.js:315 啟動、stop-flow.sh 停止）都剛好傳 3 個參數（空字串也有加引號），`shift 3` 之後 `"$@"` 是空的，start.sh 和 stop.sh 收到的參數和以前一樣。
- **既有行為沒有回歸**：原本所有 `=== "running"` 的判斷都改成 `isAlive`（衝突、可用操作、擋重複啟動、看輸出、beginStop）；`stopThenStart` 經過 `conflictOf`，`stopAll` 經過 `list` 和 `beginStop`，都把啟動中當成運作中；`runningCount` 和 `isRunning` 沒動，my-tabs 的計數不受影響；已結束時的已停止、意外結束和 `runner.ready` 無關。
- **main.js 重算鍵**：加入了 `runner.ready`，跨 repo 的執行都在鍵裡，所以其他群組的狀態也會跟著變；`theme()` 確實有 `working` 這個顏色。

## 審查範圍

- base `bba66f6`（merge-base of main），head `736f049`（feat/starting-state），16 個檔案
- 看了：`mods/runner/ready-check.sh`、`core.js`、`main.js`、`run-with-env.sh`、`stop-flow.sh`（呼叫端）、`test/` 底下的改動，以及 README 的啟動中一節（只用來核對行為描述）
- 刻意沒看：規範面、spec 驗收對照、票檔勾選（交給其他面向的報告）；Herdr 裡實際的顯示和顏色（spec 規定手動驗收）。也沒有在 Herdr 裡實際開背景終端機，去驗證「建置期間前景 pid 一直是 bash」：既有的 `isRunning` 早就依賴這一點，spec Further Notes 也已經列為要實測

## 結論

修完再 merge。只有第 1 條需要改程式（改一行，再補一條測試）；第 2、3 條主要是補文件，或由人決定要不要處理。
