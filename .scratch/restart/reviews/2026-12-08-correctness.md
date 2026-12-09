# 審查報告：restart（正確性）

- 面向：`correctness`（只看這一軸，規範、spec 面向的問題不寫進來）
- 範圍：`main`（cbb5ef4）...`feat/restart`（7a11e02），`git diff main...HEAD`

## 摘要

| 嚴重度 | 數量 |
|---|---|
| 嚴重 | 0 |
| 中 | 2 |
| 輕 | 1（測試偶發失敗，這次改動之前就有） |

重構部分沒有改到行為：`stopAll` 抽出 `stopTargets` 後，每一步都和原本一樣；`stopThenStart` 改成 `conflict ? stopAndStart(...) : start(...)`，在有衝突和沒衝突兩種情況下都和原本等價。「對象在按下當時決定」有做到：`restartAll` 一開始呼叫一次 `list(ctx)` 定出名單，之後不再重新判斷。「其他 repo 只動主 worktree」也有做到：`ctx.root = g.root`（可用的 repo 路徑），`currentGroup` 用 `runOf(..., ctx.root)` 只取主 worktree 的執行，`!c.root` 會排除其他 worktree 的「指令已移除」列；`bulk.restart` 和 `canStart` 是同一個條件，所以 `g.root` 是 null 時按鈕本來就按不下去。`restartingAll` 和 busy 的 `"*"` 在 try/catch 之後無條件清除，失敗或丟出例外都不會卡住；彈出清單關掉時，整個 view 跟著消失，不需要清除。

---

### 1. 〔中〕〔正確性〕「留成分頁」的執行：重新啟動要空等 120 秒，最後回報 stop-timeout，而且不會啟動。全部重新啟動時，這一條會讓整組延後 120 秒才開始啟動
- 位置：mods/runner/core.js:532（`isGone`）、mods/runner/core.js:575（`waitUntilGone`）、mods/runner/core.js:646（`stopAndStart`）、mods/runner/core.js:632（`stopTargets` 依序等每一條結束）
- 觸發情境：使用者在 peek 按了「留成分頁」，這個執行的終端機就變成 keep 的 pane（ADR 0001 Consequences）。停止流程送出 Ctrl-C 後程式確實結束了，但 pane 還留著一個 shell，`state` 一直是 `live`，前景 pid 也換了。`isGone` 只接受 `finished` 或 `not_found`，所以 `waitUntilGone` 會一路等到 `STOP_WAIT_MS`（120 秒）才回 `stop-timeout`。結果是：
  - 單條重新啟動：卡 2 分鐘，清單底部顯示「〈指令〉：stop-timeout」，而且沒有啟動。可是清單上這一條顯示的是「已停止」（有 `runner.stopping` 且前景 pid 不同時，`statusOf` 判成 stopped），錯誤訊息和畫面上的狀態互相矛盾。
  - 全部重新啟動：`stopTargets` 依反序**逐一** await `waitUntilGone`，所有停止都等完才開始啟動。只要有一條是留成分頁，其餘指令就要多停 120 秒才會被啟動，彈出清單的提示也會掛 2 分鐘。在這段時間關掉清單，所有對象都會停在「已停止」。
- 證據：用 fake world 重現（腳本在審查用的暫存區，沒有寫進 repo）。`stopFlow` 模擬留成分頁：程式結束，但終端機保持 live，`fgPid` 改成 777。
  ```
  restartAll → [["1-db",true],["2-web",false,"stop-timeout"]]，假時鐘累計睡了 120006 ms，2-web 狀態 "stopped"
  restart    → [false,"stop-timeout"]，假時鐘 120002 ms，狀態 "stopped"
  ```
  根本原因在既有的 `stop`（這次之前，停止一條留成分頁的執行就會在 2 分鐘後誤報 stop-timeout；`stopThenStart` 也一樣），但重新啟動是第一個「把『已經結束』當作會不會啟動的條件」的整組功能，影響因此放大。`stop-flow.sh` 的 `RUNNER_AFTER` 等待用的也是同樣的 `is_gone`，所以全部停止、全部重新啟動在背景的那條鏈，也會在這一條上多等 `AFTER_LIMIT`。
- 建議修法：`waitUntilGone`（或 `isGone`）把「`hc get` 回 live，但前景 pid 已經不是 `runner.pid`」也算作結束，判斷方式和 `isRunning` 一致。例如 `isGone` 改成 `o?.state === "finished" || o?.error?.kind === "not_found" || (o?.state === "live" && o.labels?.["runner.pid"] && Number(o.labels["runner.pid"]) !== o.foreground?.pid)`。要不要連 `stop-flow.sh` 的 `is_gone` 一起改，需要人決定（見回報）。
- 信心：可能（程式路徑確定。前提是 Herdr 的 keep pane 在程式結束後還是 live，這是 ADR 0001 和 `test/core.test.js:493` 的模型自己的假設）
- 處理：已修（本批 commit；測試：restart.test.js「restart of a run kept as a tab…」「stop of a run kept as a tab…」「restart all with one run kept as a tab…」「a live run without a runner.pid label…」，stop-flow.test.js「RUNNER_AFTER on a terminal kept as a tab…」「a target kept as a tab after stop.sh…」「a live target whose foreground is still the run…」）。core.js `isGone` 與 stop-flow.sh `is_gone`：live 且有 runner.pid 標籤、前景 pid 不同也算結束，與 `isRunning` 同一條規則；無標籤的 live 執行照 `isRunning` 仍算運作中。

### 2. 〔中〕〔正確性〕全部重新啟動中途丟出例外時，剩下的指令都不會啟動，而且錯誤訊息沒有指令名稱
- 位置：mods/runner/core.js:665-669（`restartAll` 的啟動迴圈）、mods/runner/core.js:626-630（`stopTargets` 的交接迴圈）、mods/runner/main.js:222-224
- 觸發情境：`runs()` 在 `hc connect` 失敗或沒有回傳終端機清單時會**丟出例外**（core.js:265），而 `start` 和 `beginStop` 一開始都會呼叫 `runs()`。全部重新啟動在停止階段結束後，逐條呼叫 `start`；只要其中一條遇到一次暫時性的 `hc connect` 失敗，例外就會中斷整個迴圈。後面的指令（原本都在跑）全部停在「已停止」，前面已經得到的結果（包括「檢查終端機沒帶起」）也一起丟掉。`actAll` 的 catch 只寫 `this.error = e.message`，使用者只看到「hc: core busy」，不知道是哪幾條沒起來。spec 的「全部重新啟動：範圍與順序 / 失敗」寫的是「啟動失敗的照樣接著啟動下一條」「做完後把所有失敗的……合成清單底部一行」。
- 證據：用 fake world 重現。讓 `hc connect` 在第一條啟動後失敗一次：
  ```
  threw: "hc: core busy"
  statuses: [["1-db","starting"],["2-api","stopped"],["3-web","stopped"]]
  ```
  2-api 啟動時丟出例外，3-web 根本沒有嘗試啟動。全部啟動（`startAll`）原本就有同樣的結構，但它出錯時不會先把東西停掉，所以後果比較輕。
- 建議修法：`restartAll` 的每一次 `start` 用 try/catch 包起來，捕捉到例外時記成 `{ name, ok: false, reason: e.message }` 再繼續下一條。`stopTargets` 的 `beginStop` 也可以比照處理（某一條交接時丟例外，就記成那一條停止失敗），這樣最後結果會逐條列出。
  ```js
  for (const name of names) {
    const s = stopped.get(name);
    if (!s.ok) { results.push(s); continue; }
    try { results.push({ name, ...(await start(ctx, name)) }); }
    catch (e) { results.push({ name, ok: false, reason: e.message }); }
  }
  ```
- 信心：確定
- 處理：已修（本批 commit；測試：restart all: a start that throws is reported by name and the next command still starts）。只修啟動迴圈；`stopTargets` 的 `beginStop` 交接例外未動（報告列為可選）。

### 3. 〔輕〕〔正確性〕三項既有測試依賴牆鐘時間或子行程時序，機器有負載時會偶發失敗（不是這次改動帶進來的）
- 位置：
  - test/stop-flow.test.js:113-123「with no stop script the flow goes straight to Ctrl-C without waiting」：`assert.ok(Date.now() - t0 < 1000)`
  - test/ready-check.test.js:197-209「there is no time limit: it is still waiting after many polls」：固定睡 1500 ms 後，要求 `get` 超過 10 次
  - test/ready-check.test.js:159-171（以及同樣「`child.kill()` 之後馬上 `cleanup()`」的 197-209、211-222）：`child.kill()` 不會等子行程結束，也殺不到它生出的 fake `hc`／`ps`／`lsof` 孫行程。孫行程如果還在往 `$STATE/log` 寫，`rmSync(dir, { recursive: true })` 就會丟 `ENOTEMPTY`，在 `finally` 裡讓測試失敗。
- 觸發情境：`node --test` 會平行跑各個測試檔，`stop-flow`、`ready-check`、`run-with-env` 三個檔同時大量 spawn bash。機器有其他負載時（例如剛 merge 完、其他 agent 在跑），bash 起動變慢，就會超過 1 秒的上限，或在 1.5 秒內輪詢不到 10 次。
- 證據（重現方式）：在 repo 根目錄同時跑 6 份 `node --test`，重複 3 輪，共 18 次：
  ```sh
  for i in 1 2 3 4 5 6; do node --test --test-reporter=tap > /tmp/run$i.txt 2>&1 & done; wait
  grep -h "^not ok" /tmp/run*.txt | sort | uniq -c
  ```
  結果：18 次都失敗。#117（ready-check 的 >10 次）18/18，#189（stop-flow 的 <1000 ms）18/18，#114（ready-check，`ENOTEMPTY: directory not empty, rmdir '.../ready-check-XXXX'`）1/18。沒有負載、依序跑時通常全過，和「第一次 1 項失敗、之後連 11 次全過」的現象吻合。
  - 改到的 fake-world 測試（`test/restart.test.js`、`test/core.test.js`、`test/repo-groups.test.js`、`test/starting.test.js`）在同樣的壓力下 18 次都沒失敗，另外單獨連跑 30 次也是 118/118 全過。`fake-world.js` 的 `sleep` 只推進假時鐘，不碰真的計時器；每個測試各自 `makeWorld()`；共用的 `ctx` 沒被改寫；`createRunner` 沒有模組層級的狀態。這幾個檔沒有依賴時間或執行順序的地方。
  - `test/stop-flow.test.js`、`test/ready-check.test.js`、`mods/runner/stop-flow.sh`、`mods/runner/ready-check.sh` 在這個分支上完全沒改（`git diff main...HEAD --quiet` 為真），所以是既有問題。那一次失敗是三項中的哪一項無法回推，最可能是 #189 或 #117。
- 建議修法：
  - #189：把該測試的 `RUNNER_STOP_GRACE` 設大（例如 `"30"`），上限放寬到 `< 10000`。這樣仍然能證明「沒有走寬限」，又不怕負載。
  - #117：改成在期限內（例如 10 秒）輪詢，等到 `get` 次數超過 10 次為止，再斷言 `child.exitCode === null`，不要睡固定時間。
  - kill 後清理的那幾項：`kill` 之後先 `await done`，`cleanup` 改成 `rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })`；或用 `detached: true` spawn，再 `process.kill(-child.pid)` 連孫行程一起殺掉。
- 信心：確定
- 處理：未修：另開票 `.scratch/flaky-tests/`

---

## 查過但沒有問題的項目

- **彈出清單關掉時的時序**：單條重新啟動 = `beginStop`（停止流程交給背景終端機）+ task 內的 `waitUntilGone` + `start`。關掉清單會取消 task，停止流程照樣跑完，啟動不會發生，和 spec「彈出清單中途關掉」一致。全部重新啟動在交接階段一次把所有停止流程交出去（`RUNNER_AFTER` 串成鏈），之後才開始等待，所以交接完再關掉，背景會依序停完。交接迴圈本身還沒跑完就關掉，會只停到一部分，不過這和既有的全部停止相同，窗口只有幾次 hc 呼叫，不另列。
- **`restartAll` 的結果**：停止失敗時沿用 `stopTargets` 的結果（有 `name`，`stop-timeout`／`stop-failed` 的 `skipped` 是 false，會進入失敗清單）。啟動結果是 `{ name, ...start }`，名稱不會丟；`readyCheck` 會帶出去給 `actAll` 顯示。同一個 root 底下名稱唯一，`stopped.get(name)` 一定拿得到。
- **busy 鎖定**：單條動作用列的 key，`act` 會擋 `"*"`；`actAll` 只要 `busy.size` 不是 0 就直接 return，而且是在設定 `restartingAll` 之前 return，所以按不下去的那一下不會留下提示。
- **其他 worktree 的列**：`runRows` 的 `actions` 沒有 `restart`，「指令已移除」的列固定是 `restart: false`，兩者都不會出現按鈕，也不會被全部重新啟動選進名單。
- **removed 列改成寫死 `actions`**：removed 一定來自 `isRunning` 的執行，原本由 `commandView` 算出來的就是 `{ start: false, stop: true }`，行為不變。

## 審查範圍

- base：`main` cbb5ef4；head：`feat/restart` 7a11e02；改動 14 檔（程式 3 檔：`mods/runner/core.js`、`mods/runner/main.js`、`mods/runner/icons/rotate-cw.svg`；測試 4 檔；其餘是文件和票）。
- 讀了 `core.js` 的 view model、`start`、`beginStop`、`waitUntilGone`、`stop`、`stopAll`、`stopTargets`、`stopThenStart`、`stopAndStart`、`restart`、`restartAll`；`main.js` 的 `act`、`actAll`、`row`、`groupHeader`、`target`、`busyKey`、`makeRunner`；`stop-flow.sh`；所有相關測試和 `fake-world.js`。
- 刻意沒看：文件（README、RECIPE、票檔）的內容正確性、規範、spec 驗收（屬於其他面向）；Herdr 上的手動驗收。
- Serena 在這個專案沒有啟用 JS 語言伺服器，符號查詢無法使用，改用讀檔和 grep。

## 結論

修完再 merge。第 2 項是在 spec 明訂的「啟動失敗照樣接下一條」之外的漏洞，改法很小。第 1 項的根本原因在既有的 `stop`，但重新啟動讓它變成「整組延後 2 分鐘、最後沒起來」，建議至少在核心的 `waitUntilGone` 修掉。第 3 項是既有的測試脆弱點，不擋這次 merge，但會一直讓整合後的驗證出現假警報。
