# runner 正確性審查（correctness）2026-12-07

只看正確性。三個 repo 的範圍見文末。依嚴重度排序。

### 1. 〔嚴重〕〔正確性〕關掉彈出清單會把停止流程砍在半路：Ctrl-C／kill 沒送出，程序繼續跑，之後真的掛掉也會顯示「已停止」
- 位置：mods/runner/main.js:104-120（`act` 用 `cx.spawn` 跑整個停止流程）、mods/runner/core.js:225-253（`stop`）；`actAll`（main.js:123-140）、`stopOther`（main.js:176-193）情況相同
- 觸發情境：skill 允許 `stop.sh` 只寫一行註解（SKILL.md §3），所以大多數指令的停止靠「等 5 秒 → Ctrl-C → 10 秒 → kill」。使用者按「停止」後 5 秒內按 Esc 或點旁邊關掉 popup。結果：
  1. `runner.stopping=1` 已經貼上（core.js:230），但 `hc interrupt`／`hc kill` 沒送出，服務繼續跑、繼續佔著 port；按鈕看起來已經按過了。
  2. 這個終端機身上留著 `runner.stopping`。之後服務自己掛掉時，`statusOf`（core.js:132）判成「已停止」而不是「意外結束」，違反 spec 狀態判定與 story 37。
  3. 「全部停止」／「全部啟動」被砍在半路時，後面的指令就靜悄悄沒做。`start` 停在 `hc run` 和 `hc label runner.pid` 之間時，這個執行永遠沒有 pid 標籤（見第 5 條）。
- 證據：`~/.config/herdr-app/AGENTS.md` 第 1281-1291 行：「overlay goes … cleanup has at most 250 ms … then unfinished tasks are cancelled」；第 1473 行：「Closing a mod copy cancels its pending calls.」mod.json 是 `kind: "popup"`，Esc 一定會關掉它。
- 建議修法：停止流程不要綁在 popup 這個 copy 的 task 上。可選做法：(a) 把「stop.sh → 等待 → interrupt → kill」整段交給一個獨立行程，例如 `hc run --bg` 跑一支小 shell 腳本，或用 `exec` 跑一個 `sh -c` 並在裡面 `sleep`／`hc interrupt`／`hc kill`。AGENTS.md 寫明「An exec already started keeps running」，所以要讓第一個 `exec` 就涵蓋整段流程；(b) 至少在 `close(cx)` 裡對正在停止的終端機補送 `run("terminal.kill")`。
- 信心：確定（task 會被取消是文件明寫；popup 關閉的時機是使用者操作）
- 處理：已修（本批 commit；測試：`stop labels the terminal runner.stopping, then hands the whole flow to a background hc terminal…`、`stop all hands every flow off before it waits…`，以及 test/stop-flow.test.js 七項）。整段停止流程交給隨 mod 附帶的 `mods/runner/stop-flow.sh`，以 `hc run --bg --no-parent --no-notify --rm` 起的獨立終端機執行（無 `runner.*` 標籤）；「全部停止」先交出所有流程，後一條用 `RUNNER_AFTER` 等前一條的終端機結束，保留相反順序。已用真的 hc 驗證 `--rm` 會清掉、stop-flow.sh 能 Ctrl-C 結束目標。popup 關閉後的實際行為待在 Herdr 手動驗收（已列進 RECIPE）。

### 2. 〔中等〕〔正確性〕`hc connect` 失敗或回傳壞掉的 JSON 時，一律被當成「沒有任何執行」：清單全顯示未啟動，而且允許重複啟動
- 位置：mods/runner/core.js:114-119（`runs`），連帶影響 `list`／`start`／`stop`／`stopThenStart`／`viewOutput`
- 觸發情境：`sh -c '… | hc connect'` 的結束碼不是 0。可能原因：`sh` 的 PATH 找不到 `hc`（main.js 沒傳 `hcCommand`，也沒有像 decision-picker 的 agent.js:8-19 那樣退回 `~/.local/bin/hc`；這台機器的 login PATH 找得到，公開發佈後別人的機器不一定）、core 沒回應、stdout 多了非 JSON 的行。`parse(r)` 回傳 null，`terminals` 變成 `[]`，結果：
  - 清單每列都是「未啟動」，看不到錯誤訊息；
  - `start` 判定沒有在跑，又 `hc run` 一份，同一個 worktree 同一條指令出現兩個 live 執行；
  - `stop` 回 `not-running`，停不掉。
- 證據：已在 scratchpad 實測。先用正常的 runner 啟動 10-db，再換成 `sh` 回 `{code:127}` 的 runner：`list` 回 `idle`，`start` 回 `ok: true`，live 終端機變成 2 個。
- 建議修法：`runs()` 在 `r.code !== 0` 或解析不到 `result.terminals` 時丟出錯誤（`throw new Error(r.stderr || "hc connect 失敗")`），交給 main.js 既有的 catch 顯示；hc 路徑比照 decision-picker 加上退回 `~/.local/bin/hc`。
- 信心：確定（靜默當成空清單的部分）；PATH 找不到 `hc` 屬可能
- 處理：已修（本批 commit；測試：`a hc connect that fails is an error, not an empty list`、`a hc connect answer with no terminal list is an error`）。`runs()` 失敗即丟錯並顯示；hc 路徑退回 `~/.local/bin/hc`。

### 3. 〔中等〕〔正確性〕舊的「留成分頁後變成 shell」的終端機，會蓋掉同一條指令最新那次執行的狀態與輸出
- 位置：mods/runner/core.js:122-126（`runOf` 優先挑最新的 live）、core.js:207（`start` 只 `hc rm` 已結束的紀錄）
- 觸發情境：某次執行在 peek 按了「留成分頁」，之後重開機，它變成 live、但 pid 不符的 shell（spec story 41，測試「06: kept as a tab and now a shell」）。使用者再按啟動（判成 crashed，允許），新執行 t2 開始跑，然後按停止，或 t2 自己掛掉。t2 結束後 `runOf` 用 `findLast(live)`，挑到舊的 t1 shell，而不是最新的 t2：
  - 列上顯示 t1 的「意外結束（無結束碼）」。t2 是使用者自己停掉的，應該顯示「已停止」；t2 的真實結束碼也看不到；
  - 「看輸出」讀到的是 t1 那個 shell 的畫面，不是 t2 的輸出；
  - t1 永遠不會被 `hc rm` 清掉（它是 live），這個錯誤狀態會一直留著。
- 證據：scratchpad 實測輸出 `after stop crashed t1 null`（停掉 t2 之後，列指向 t1、狀態 crashed）。
- 建議修法：`runOf` 優先挑「運作中」（`isRunning`）的那一個，沒有的話挑 `created_ms` 最新的那一個，不再單看 `state === "live"`：`mine.findLast(isRunning) ?? mine[mine.length - 1]`。
- 信心：確定
- 處理：已修（本批 commit；測試：`an old live shell left by keep-as-tab does not hide the newest run of the same command`、`a running run wins over a newer finished one`）。

### 4. 〔中等〕〔正確性〕「全部啟動」進行中，單列的啟動鈕仍然可以按，同一條指令會被啟動兩次
- 位置：mods/runner/main.js:223（`row` 只看 `this.busy.has(c.name)`）、main.js:105（`act` 不看 `"*"`）、main.js:124；core.js:199-210（`start` 的「檢查 → `hc run`」不是原子操作）
- 觸發情境：按「全部啟動」，`startAll` 正在 `start("10-db")`（已經 `runs()` 過、還沒 `hc run`），同時使用者按 20-api 那列的「啟動」（或 10-db 列）。兩個 task 各自 `runs()` 都看到沒在跑，各自 `hc run`，結果同一個 worktree 同一條指令有兩個 live 執行。第二個多半因為撞 port 掛掉，或兩個都活著：`runningCount` 多算一個；停掉新的之後，舊的又浮上來顯示「運作中」。反過來的情況：單列啟動進行中按「全部停止」，`stop` 看到還沒在跑就略過，全部停止結束後那條指令才起來。
- 證據：`busy` 的 key 是指令名稱和 `"*"` 兩套，互相不檢查；core 沒有任何鎖。
- 建議修法：`act` 在 `this.busy.has("*")` 時直接 return，`row`／`conflictRow` 的 busy 也把 `"*"` 算進去；`actAll` 反過來，任何單列 busy 時就擋下。
- 信心：確定
- 處理：已修（本批 commit；無自動測試：main.js 不在 spec 的測試 seam）。`act`、`stopOther` 在「全部」進行中直接 return，`actAll` 在任何列 busy 時擋下，列按鈕的 busy 也算 `*`。

### 5. 〔輕微〕〔正確性〕`hc get` 失敗一律當成「已經不在了」：停止流程提早回報成功；啟動時拿不到 pid，就永遠沒有 pid 標籤
- 位置：mods/runner/core.js:219（`isLive`）、core.js:245-250、core.js:214-215
- 觸發情境：
  - 停止流程中 `hc get` 暫時失敗（非 0、輸出不是 JSON），`isLive` 回 false，等待迴圈立刻結束並回 `{ ok: true, how: "script" }`，Ctrl-C／kill 都沒送，程序其實還活著；`hc interrupt` 失敗加上 `hc get` 失敗時同理，回報 `how: "interrupt"`。
  - `start` 裡的 `hc get` 失敗、或剛好還在 spawn_pending 拿不到 `pid`，就不貼 `runner.pid`。之後 `isRunning` 遇到 `pid === undefined` 直接當成運作中（core.js:70），等於關掉 spec 要求的「pid 不符算已結束」檢查。執行若之後被留成分頁再重開機，會一直被當成運作中。
- 證據：`isLive` 只看 `parse(...)?.state === "live"`，不分「not_found」和「hc 呼叫失敗」。
- 建議修法：`isLive` 只在 `error.kind === "not_found"` 或 `state === "finished"` 時回 false，其他失敗就丟錯誤，或照 live 處理繼續保底；`start` 拿不到 pid 時重試幾次（`sleep` 100ms），還是拿不到就回報錯誤。
- 信心：確定（程式邏輯）；觸發機率低
- 處理：已修（本批 commit；測試：`a hc get that fails while waiting is not taken for the process being gone`、`start asks for the pid again while the run is still spawning…`、stop-flow `a hc get that keeps failing…`）。`isGone` 只認 finished／not_found；啟動取 pid 重試 5 次，仍沒有就回 `no-pid` 錯誤。

### 6. 〔輕微〕〔正確性〕「全部停止」不會停「指令已移除」但還在跑的執行
- 位置：mods/runner/core.js:266-273（`stopAll` 只走 `commandNames`）
- 觸發情境：20-api 在跑時把它的資料夾刪掉，清單出現「指令已移除」的列；按「全部停止」，其他指令都停了，20-api 繼續跑，而且不算失敗，不會顯示任何錯誤。
- 證據：`list` 有另外算 `removed`（core.js:170-173），`stopAll` 沒有用到。
- 建議修法：`stopAll` 用 `list(ctx)` 的 `commands`（含 removed）反序逐一停止，或把 removed 的名字併進清單後再反序。
- 信心：確定
- 處理：已修（本批 commit；測試：`stop all also stops a run whose command folder was removed`）。

### 7. 〔輕微〕〔正確性〕多個 reload 同時在跑時，晚發出、早完成的結果可能被較舊的結果蓋掉
- 位置：mods/runner/main.js:91-102（`watch` 從 render 裡 spawn reload）、main.js:82-88
- 觸發情境：停止流程貼上 `runner.stopping` 時觸發 reload R1（快照：運作中），程序結束後又觸發 R2（快照：已停止）。`list` 中間有好幾個 await（`listDirs`、`sh hc connect`），R1 比 R2 晚寫回 `this.view` 時，畫面停在「運作中」，直到 `terminals()` 再變動一次。`act` 結束時的 reload 也可能和 watch 的 reload 交錯。
- 證據：`reload` 直接覆寫 `this.view`，沒有序號判斷。
- 建議修法：每次 reload 遞增 `this.gen`，寫回前比對，比較舊的結果直接丟掉。
- 信心：可能（要有時序交錯才會發生）
- 處理：已修（本批 commit；無自動測試：main.js）。`reload` 遞增 `this.gen`，較舊的結果丟棄。

### 8. 〔待確認〕〔正確性〕即時更新與 my-tabs 的總數，依賴 `terminals()` 會列出背景終端機、而且帶 `foreground.pid`
- 位置：herdr-beacon mods/my-tabs/main.js:16-21、219；herdr-runner mods/runner/main.js:91-95
- 觸發情境：`hc run --bg` 起的終端機沒有 Herdr 的 space／分頁標籤。假如 `terminals()` 不列這種終端機，runner 的 `watch` 永遠不會觸發（清單不會即時更新，spec story 36），my-tabs 的數字永遠是 0。假如 `terminals()` 有列、但沒有 `foreground` 欄位，所有帶 `runner.pid` 的執行在 `isRunnerRunning` 都會判成 false，數字也永遠是 0。
- 證據：herdr.d.ts:263 寫的是「as `hc ls --json` describes it (address, argv, name, template, parent, labels, state, ...)」，沒有列出 `foreground`；my-agents/main.js:153 要拿前景 pid 時另外呼叫 `hc get`。05-spec-gaps.md 也把這點列為未實測。
- 建議修法：在 App 裡實際啟動一條指令，用 `console.log(terminals().filter(t => t.labels?.["runner.repo"]))` 確認；如果沒有 `foreground`，my-tabs 改成「沒有 foreground 欄位就只看 live」，或由 runner 用 `setShared` 發佈總數。
- 信心：可能（需要在 App 裡驗證）
- 處理：部分處理（herdr-beacon commit `57ae2c1`）：`terminals()` 沒有 `foreground` 時，my-tabs 改成以 live 計數當保底。`terminals()` 會不會列出背景終端機，仍待使用者在 App 裡實測。

## 查過沒有問題的部分

- **shell 參數跳脫**：`runs()` 透過 `$1` 傳入 JSON-RPC 請求，不會被 shell 解讀；`hc run`／`hc label`／`env … bash stop.sh` 都用參數陣列，路徑含空白、`=` 也安全；`hcCommand` 是內部常數。
- **停止流程的時序**：30 秒（exec timeout，reject 會被 catch）→ 每 500ms 輪詢、最多 5 秒 → `hc interrupt --timeout 10` → `hc kill`，順序和逾時都符合 spec；指令已移除時直接跳到 Ctrl-C。`hc interrupt`／`kill`／`rm`／`label`／`read --json --lines` 的參數和回傳欄位（`outcome`、`address`、`pid`、`text`）都和 03-hc-cli.md 的實測一致。
- **`checking()`**：init 在 spawn 之前就 return；`watch` 有 guard；輸出視窗那個分支只建立 EditorState（文件允許在 init 建立）。render 唯一的副作用是 `watch` 依 key 變化 spawn reload，這符合 spec「由 `terminals()` 驅動重算」的設計。
- **pid 標籤還沒補上的空窗期**：`isRunning` 在 `runner.pid` 未定義時以 live 判定，空窗期內會顯示運作中，符合預期（例外見第 5 條）。
- **終端機已經不存在**：`runOf` 回 null，顯示「未啟動」，不會誤判成運作中。
- **install-plugin.sh**：新增兩條規則的去重邏輯正確，測試從匯出的副本跑過，7 項通過。runner-setup SKILL.md 的 repo key 算法和 `projectFromCommonDir` 一致。
- core 測試：`node --test test/core.test.js` 51 項全部通過。

## 審查範圍

- herdr-runner：`main...feat/runner`（HEAD 102eb0f），20 個檔案；細看 mods/runner/core.js、main.js、mod.json、test/。
- home：`main...feat/runner-setup`，4 個檔案（scripts/install-plugin.sh、scripts/tests/install-plugin.test.sh、plugin/skills/runner-setup/SKILL.md、AGENTS.md）。
- herdr-beacon：`main...feat/my-tabs-runner`，7 個檔案；細看 mods/my-tabs/main.js。
- 刻意沒看：README、RECIPE、票檔、NOTICE、svg（不屬於正確性面向）；spec 符合度與規範另由其他面向審查。

## 結論

修完再 merge。第 1 條（關掉 popup 就讓停止流程中斷）和第 2 條（hc 失敗時當成沒有任何執行、允許重複啟動）會直接破壞「停止一定成功」和「狀態可信」這兩個核心承諾；第 3、4 條各改一兩行就能修好。
