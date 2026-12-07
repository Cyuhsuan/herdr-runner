# 審查報告：groups-env（面向：correctness）

日期：2026-12-07

## 問題

### 1. 〔中〕〔正確性〕env 檔中間行寫錯時錯誤被吞掉，執行照常啟動，不會顯示意外結束
- 位置：mods/runner/run-with-env.sh:16
- 觸發情境：`. "$f" || { …; exit 1; }` 只看 `.` 的回傳值，而 `.` 回傳的是檔案裡**最後一個**指令的狀態。所以只要錯誤不在最後一行，wrapper 就照常 `exec` 啟動腳本。例如 repo 層 env 是 `A = 1` 換行 `B=2`：終端機印出 `A: command not found`，但 start.sh 照跑，A 沒有設定，清單顯示「運作中」。同一個錯誤放在最後一行才會非零結束。結果要看錯誤落在第幾行，不一致。
- 證據：在 /bin/bash 3.2.57 實測：`printf 'A = 1\nB=2\n'` → `exit=0`，start.sh 有執行；`printf 'A=1\nif\n'` → `exit=1`。spec User Story 18 寫「環境變數檔寫錯時這次啟動顯示意外結束」，ADR 0004 Consequences 也有對應條文。test/run-with-env.test.js:58 只測了單行 `A=(`，沒有測到這種情況。
- 建議修法：改用 ERR trap 包住 source（已在 bash 3.2 驗證可行，語法錯誤和 command not found 都會攔到）：
  ```bash
  trap 'echo "runner: cannot load $f" >&2; exit 1' ERR
  . "$f"
  trap - ERR
  ```
  另外補一個「錯誤在第一行、最後一行正常」的測試。
- 信心：確定
- 處理：已修（本批 commit；測試：run-with-env.test.js「an error on a middle line stops the run too」）

### 2. 〔中〕〔正確性〕env 檔會被當成 bash 執行，但範本只寫「KEY=VALUE」：值裡有 `;`、`&`、空白時會悄悄變成錯的值
- 位置：mods/runner/core.js:54（ENV_TEMPLATE）；home repo plugin/skills/runner-setup/SKILL.md:54
- 觸發情境：使用者照範本「每行一個 KEY=VALUE」手寫 `ConnectionStrings__Default=Server=x;Database=y;User Id=sa`，或 `URL=http://h/?a=1&b=2`。bash 會把 `;` 後面當成下一個指令、把 `&` 前面放到背景執行。實測結果是 `CS=[Server=x]`、`URL=[]`，而且因為不是最後一行（見第 1 點），整次執行 `exit=0`，照常啟動。服務拿到截斷或空白的值，畫面上沒有任何提示。
- 證據：/bin/bash 3.2 實測輸出：`e7: line 1: User: command not found` / `CS=[Server=x] URL=[] B=[ok]` / `exit=0`。範本第 2 行只寫「格式：每行一個 KEY=VALUE，# 開頭是註解」；skill 也只寫 "Quote values with spaces"。
- 建議修法：範本與 skill 都註明「值是 bash 語法，含空白或 `; & | $ ` < > ( ) #` 時用單引號包起來，例如 `KEY='a;b'`」。修好第 1 點以後，這類錯誤至少會變成意外結束。
- 信心：確定
- 處理：已修（本批 commit；env 範本與 README 中英文寫明單引號；測試：「a value with ; or & works once it is single-quoted」「the env template says the file is bash…」）。home repo 的 skill 部分：已修（主 session，home `feat/runner-setup-env` commit `63c0996`，skill 寫明單引號規則）

### 3. 〔中〕〔正確性〕login shell 是 tcsh／csh／fish 時，「編輯環境變數」壞掉
- 位置：mods/runner/core.js:63（EDITOR_SCRIPT）、mods/runner/core.js:65（LOGIN_LOOKUP）
- 觸發情境：
  - `SHELL=/bin/tcsh`（或 csh）：tcsh 不接受合併寫法 `-lc`，會印出 `Unknown option: '-lc'`。結果查詢拿不到任何一行，`chooseEditor()` 回傳 null，就算裝了 nvim，也會開 Finder、顯示「找不到 nvim」。
  - `SHELL=fish`：LOGIN_LOOKUP 在 fish 3.4 以後可以跑，所以會選到編輯器；但 EDITOR_SCRIPT 在 fish 裡用到 `$0`，fish 不支援 `$0`，而且 `-c` 後面的參數是放進 `$argv`，`eval "exec $0 …"` 會失敗。結果是 `runner-env` 分頁開了，終端機馬上結束。
  - 程式碼的 `SHELLS` 清單有列 fish、tcsh、csh（core.js:60），可見原本有考慮這些 shell。
- 證據：tcsh 已實測（兩支腳本都回 `Unknown option: '-lc'`）。fish 本機沒裝，是依 fish 語意推論。zsh、bash、未設 SHELL（退回 /bin/sh）這三種情況實測都正常，`EDITOR="… -w"` 這種含參數的編輯器和含空白的檔案路徑也都正確傳遞。
- 建議修法：login shell 只拿來取環境（`$EDITOR` 與 PATH），真正 exec 編輯器時一律用 `/bin/sh -c 'exec $EDITOR "$1"'`。`basename "$SHELL"` 是 fish、csh 或 tcsh 時，改用 `-l -c` 分開寫，或退回 `/bin/zsh -l`。
- 信心：tcsh 確定；fish 可能
- 處理：已修（本批 commit；login shell 不是 sh／bash／zsh 時改用 /bin/zsh 再退 /bin/sh，兩段腳本皆為 POSIX；測試：「the editor argv opens the file even when the login shell is tcsh」「the login lookup finds $EDITOR under tcsh as well」）。fish 本機沒裝，以「不存在的 fish 路徑會退回 zsh」測試代替

### 4. 〔輕〕〔正確性〕`editorRunning` 只看前景程序名稱是不是 shell，判斷錯誤時會用 `confirmed: true` 強制關掉還開著的編輯器
- 位置：mods/runner/core.js:245-252、mods/runner/core.js:272
- 觸發情境：
  - (a) `$EDITOR` 是不 exec 的 shell script 包裝，例如 macOS 上 VS Code 的 `code -w`，它的 `bin/code` 是 bash script，最後一行沒有 exec。前景名稱會是 `bash`，被判成「只剩 shell」，再按一次就關掉正在等待的分頁、再開一個新的。如果是包在 script 裡的終端機編輯器，未存的修改會遺失。
  - (b) `hc get` 失敗或回傳無法解析時，`t` 是 null，也會被判成沒在跑，於是直接 `tab.close confirmed:true` 關掉正在跑的 nvim。
  - (c) 反方向：編輯器結束後，使用者在殘留的 shell 裡跑 `less` 之類的程式，會被誤判成「編輯器在跑」，只切換到那個分頁。
- 證據：判斷式是 `t?.state === "live" && name && !SHELLS.has(name)`，查詢失敗也會落到 `return false`。foreground.name 對 bash script 的值是 `bash`（runner-notes/03-hc-cli.md:49）。
- 建議修法：只有在確定終端機已 finished、或前景程序確定是 shell 時才關分頁；查詢失敗或無法判斷時改成 `tab.select`。
- 信心：可能（(a) 取決於 hc 回報的是哪個前景程序）
- 處理：已修 (b)（本批 commit；hc get 失敗或無法解析時改為切換到該分頁；測試：「when hc cannot tell what the runner-env tab runs…」）。(a)(c) 未修（使用者決定不處理），README 中英文已註明 `$EDITOR` 須是留在前景的終端機編輯器，不支援 `code -w` 這類包裝腳本

### 5. 〔輕〕〔正確性〕停止腳本載入的是「停止當下」的 env，和範本說的「正在跑的執行不受影響」相衝；載入失敗時 stop.sh 會被略過，而且看不到錯誤
- 位置：mods/runner/stop-flow.sh:34-35
- 觸發情境：
  - 用 `HTTPS_PORT=7296` 啟動 API，跑著的時候把 env 改成 7297，再按停止：stop.sh 讀到的是 7297。如果 stop.sh 依 port 清程序或容器，就會對錯的對象動手（可能是另一個 worktree 剛好佔用 7297 的服務），真正要停的那個只能等 5 秒後的 Ctrl-C。
  - 停止前把 env 改壞了：wrapper 直接 `exit 1`，stop.sh 不會跑。錯誤訊息印在 `--rm` 的背景終端機裡，終端機結束後就消失，使用者不知道清理步驟被跳過。
- 證據：spec「環境變數的載入」寫明「載入的是停止當下的檔案內容」，所以第一點符合 spec 字面；但 User Story 17 和 core.js:57 的範本文字「改了之後，正在跑的執行不受影響」是對使用者的承諾。目前 ~/.config/runner 底下的 stop.sh 都沒有用到 env 變數，所以這是潛在風險，還沒實際發生。
- 建議修法：需要人決定。選項有三：(a) 維持現狀，把範本文字改成「停止腳本讀的是停止當下的值」；(b) 啟動時把兩份 env 複製一份快照，停止時改讀快照；(c) stop.sh 不吃 env。
- 信心：確定（行為）；影響大小待確認
- 處理：已修，採選項 (a)（本批 commit；使用者決定 Q24：維持現狀，env 範本註解與 README 中英文改寫成「啟動腳本讀啟動時的值，停止腳本讀停止當下的值」；測試：「the env template says…」）。停止時 env 載入失敗而略過 stop.sh 的錯誤只在 --rm 終端機的部分，未另處理

### 6. 〔輕〕〔正確性〕目前 repo 群組的「運作中 N」會算進其他 worktree 裡「指令已移除」的執行，但這些執行在任何群組都沒有列出來，也停不掉
- 位置：mods/runner/core.js:214、mods/runner/core.js:223
- 觸發情境：worktree B 正在跑 `20-api`，接著把 `20-api` 資料夾刪掉。從 worktree A 打開清單時，`removed` 只收 `runner.root === ctx.root` 的執行，`conflictOf` 也只對還存在的指令名稱產生附註列；其他 repo 群組又排除了同一個 repo。所以標題顯示「運作中 1」，底下卻沒有任何一列可以停止它。如果整個 repo 的指令都刪了，A 會顯示「初始設定」，標題仍然是「運作中 1」。
- 證據：`runningCount` 用的是 `all.filter(repo === ctx.repo)`，不分 worktree；列出的部分則依 root 篩選。「看不到」這件事在這次改動前就存在，這次新增的計數讓兩邊對不起來。這次沒有發現重複計數，也沒有發現執行被歸到其他 repo。
- 建議修法：`removed` 改成包含同 repo 其他 worktree 的運作中執行（列上附上 worktree 路徑，可停止）；或者計數只算畫面上看得到的執行。
- 信心：確定
- 處理：已修（使用者決定：「指令已移除」列包含同 repo 其他 worktree 的運作中執行，列上附 worktree 路徑、可停止；群組運作中數量與列一致；全部停止仍只管本 worktree；測試：core.test.js「a removed command still running in another worktree…」等 4 則）

### 7. 〔輕〕〔正確性〕login shell 的 rc 檔印出沒有換行結尾的文字時，`$EDITOR` 會被漏掉，悄悄改用 nvim
- 位置：mods/runner/core.js:240
- 觸發情境：`.zprofile` 有 `printf "hi"` 或 `echo -n` 這類沒有換行結尾的輸出。stdout 會變成 `hiEDITOR=code -w`，`startsWith("EDITOR=")` 比對不到，於是改用 nvim。第二行 `NVIM=` 不受影響，所以使用者看不到任何錯誤。
- 證據：`line()` 是逐行用 `startsWith` 比對；LOGIN_LOOKUP 的第一個 printf 前面沒有先輸出換行。
- 建議修法：讓 LOGIN_LOOKUP 先 `printf "\n"`，或改用比較少見的標記（例如 `__RUNNER_EDITOR__=`）搭配 `indexOf` 取值。
- 信心：確定
- 處理：已修（本批 commit；LOGIN_LOOKUP 先輸出換行；測試：「rc output without a trailing newline does not hide $EDITOR」）

### 8. 〔輕〕〔正確性〕skill 的範本把 `File` 列為 CodeDelivery 的可選值，但沒有一起寫 `__Directory`
- 位置：home repo plugin/skills/runner-setup/SKILL.md:60
- 觸發情境：使用者照註解把 `AdminSecurity__CodeDelivery__Mode` 改成 `File`。run-local-dev 的偵測規則寫明 File 模式要另外設 `__Directory`；如果該 repo 的 appsettings 沒有預設目錄，啟動後寄驗證碼時可能失敗。
- 證據：plugin/skills/run-local-dev/references/detection.md:21 寫「sets `AdminSecurity__CodeDelivery__Mode`, and `__Directory` in File mode」。驗收用的 work-repo-a 沒有 CodeDelivery 設定，所以無法實測。
- 建議修法：skill 補一條：偵測到 CodeDelivery 時，同時寫上一行註解掉的 `# AdminSecurity__CodeDelivery__Directory=…`，並註明 File 模式需要設定它。
- 信心：待確認
- 處理：已修（主 session，home `feat/runner-setup-env` commit `63c0996`：偵測到 CodeDelivery 時另寫一行註解掉的 `__Directory` 並註明 File 模式需要）

## 查過、沒有發現問題的項目

- exec 後的 pid：`$(…)` 子 shell 不改變行程群組，`exec bash "$script"` 的 pid 不變（既有測試第 44 行驗證，90 個測試全數通過）。
- 路徑含空白：core 以 argv 陣列傳給 hc，wrapper 與 stop-flow 全部有加引號；`WITH_ENV` 從 `BASH_SOURCE` 取 dirname，也有加引號。
- env 檔不存在時會跳過；語法錯誤在最後一行時會非零結束（中間行的情況見第 1 點）。
- RUNNER_* 還原：值含 `"`、`$`、反引號時，實測都能正確還原（只有值含換行時 eval 會壞，worktree 路徑實際上不會出現換行，所以不列為問題）。
- stop-flow 傳參數：`env -u` 移除變數之前，`$RUNNER_ENV_*` 已經由外層 shell 展開，參數傳遞正確。
- 群組 view model：其他 repo 只剩已結束的執行時不會產生群組；群組依最新執行排序正確；同 repo 其他 worktree 的執行留在目前群組，不會重複計數。
- `shared()` 在 render 裡只讀取（`isOpen`），`setShared` 只在點擊時呼叫，render 沒有副作用。
- `tab.new` 和 `tab.close` 的順序：`run()` 是同步派送，herdr.d.ts 寫「Most commands apply right after the call returns」，所以先開新分頁再關舊分頁，不會關掉 space 的最後一個分頁；`tab.close` 確實支援 `confirmed` 參數（`herdr-app commands` 查證）。
- SHELL 未設：退回 `/bin/sh` 時實測正常。`EDITOR="… -w"` 這種含參數的值經 eval 正確拆開。
- writeTextFile 失敗（例如資料夾不存在）時會 reject，由 main.js 的 catch 顯示錯誤並清掉 busy 狀態。
- skill：`--urls "https://…:$https_port;http://…:$http_port"` 有加引號，分號不會把指令拆開；`${HTTPS_PORT:-7296}` 和範例迴圈相容 bash 3.2。

## 審查範圍

- runner repo：`main...feat/groups-env`（head f9a0bc8），19 個檔案。重點看了 mods/runner/core.js、main.js、run-with-env.sh、stop-flow.sh、test/run-with-env.test.js；用 `node --test` 跑全部 90 個測試，都通過。.scratch 票檔、README、RECIPE 沒有逐字審（不屬於 correctness 面向）。
- home repo：`main...feat/runner-setup-env`，1 個檔案（plugin/skills/runner-setup/SKILL.md）。
- 沒有在 Herdr App 裡手動驗證分頁、popup 和 nvim 的實際行為。

## 結論

修完再 merge：第 1 點（違反 spec Story 18）和第 2 點會讓錯誤的 env 值在沒有任何提示的情況下被帶進服務，第 3 點會讓非 POSIX shell 的使用者完全用不了「編輯環境變數」；其餘是邊界情況。第 5 點要人決定。
