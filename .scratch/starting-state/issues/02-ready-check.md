# 02: 檢查腳本與背景終端機

**What to build:** 啟動成功後，runner 另外帶起一個背景小終端機，每 2 秒檢查一次目標執行是否開始服務，開始服務就幫它加上 `runner.ready=1` 後結束。判定規則：前景程序或任何子孫程序有 TCP LISTEN；前景是 docker 時進入主程式就算；指令 `env` 宣告 `READY_WHEN=exec` 時前景不再是 shell 就算。規格見 `.scratch/starting-state/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0005。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 先實測並在 Answer 記錄：build 期間前景程式名稱是否仍是 bash、`exec` 之後是否變成主程式名稱（例如在 Herdr 裡用一支 `sleep` 後 `exec` 的假腳本觀察 `hc` 的 foreground）；結果和 spec 推論不同時停下回報
- [x] 檢查腳本隨 mod 附帶：子孫程序有聽 port → 加 `runner.ready=1` 後結束；還沒聽 → 繼續等（bash 行為測試，假 hc、假 lsof）
- [x] 前景是 docker → 立刻加標籤；`READY_WHEN=exec` 且前景不是 shell → 加標籤；前景仍是 shell → 不加（bash 行為測試）
- [x] 目標終端機結束或前景 pid 與 `runner.pid` 不符 → 不加標籤直接結束；沒有時間上限（bash 行為測試）
- [x] 啟動成功、`runner.pid` 補上後帶起 `hc run --bg --no-parent --no-notify --rm` 背景終端機：經環境變數包裝腳本執行、帶目標位址與 pid、不帶任何 `runner.*` 標籤（核心模組測試）
- [x] 帶起失敗時啟動仍算成功，原因帶回清單顯示（核心模組測試）
- [x] `herdr-app check` 通過；RECIPE「Done when」補上本票項目

## Answer
Status: resolved

**實測（Herdr 內）**：`hc run --bg --no-parent --no-notify` 開背景終端機跑假腳本（`sleep 12` 後 `exec sleep 300`）。`hc get --json` 的 foreground：build 期間 `name: bash`（argv 是 `bash fake.sh`），pid 80564；exec 後 `name: sleep`（argv `sleep 300`），pid 仍是 80564，和 `runner.pid` 邏輯一致。與 spec 推論相同，沒有需要停下的差異。測完已 `hc kill` 加 `hc rm`，只動了那一個終端機。順帶發現：foreground 物件另有 `argv`、`cwd`。

**做法**
- `mods/runner/ready-check.sh`（新）：`bash ready-check.sh <terminal> <pid>`，每 2 秒 `hc get --json`。終端機 finished／not_found 或前景 pid 不等於給定 pid → 直接結束不加標籤；前景是 docker、或 `READY_WHEN=exec` 且前景不是 shell（bash sh zsh dash ksh fish）、或前景與子孫有 TCP LISTEN（`ps -A -o pid= -o ppid=` 走子孫、`lsof -nP -iTCP -sTCP:LISTEN -Fp` 取聽的 pid）→ `hc label runner.ready=1` 後結束。無時間上限；hc 失敗視為沒說話、繼續等。
- `run-with-env.sh`：script 之後的參數原樣轉給 script（`shift 3; exec bash "$script" "$@"`），檢查腳本靠這個拿到位址與 pid；值仍不進 argv（只有位址與 pid）。
- `core.js`：`start()` 補完 `runner.pid` 後呼叫 `beginReadyCheck`：`hc run --bg --no-parent --no-notify --rm --json --cwd <root> -- bash <wrapper> <repo env> <command env> <ready-check.sh> <address> <pid>`，不帶 label。失敗（hc 失敗，或 `readyCheckScript` 不存在）時 `start` 仍回 `ok: true`，另帶 `readyCheck: { message }`。新增依賴 `readyCheckScript`；`main.js` 傳入並在單條啟動與全部啟動時把原因顯示在錯誤列。
- 和票面不同：READY_WHEN=exec 時，有 LISTEN 也算（OR 關係），因為已經進入主程式的程式再聽 port 沒有理由不算。

**驗證**（`node --test`：116 通過、0 失敗；`herdr-app check mods/runner`：passed）
- 第一個失敗的測試：`once runner.pid is set, start hands the target's address and pid to a ready-check terminal...`，訊息 `Cannot read properties of undefined (reading 'slice')`（還沒有第二個 hc run）；bash 側 `test/ready-check.test.js` 全部先失敗（腳本不存在）。已載入 tdd skill。
- 核心模組（test/core.test.js）：交接參數與無 label、失敗帶回原因、腳本不存在、全部啟動各自一個檢查。
- 檢查腳本（test/ready-check.test.js，真 bash＋假 hc／ps／lsof）：子孫聽 port、別處在聽不算且持續等待、docker、READY_WHEN=exec（非 shell／仍是 shell 後來 exec）、沒宣告的非 shell 不聽 port 不加、終端機結束／不存在、pid 不符（即使它在聽）、無時間上限（>10 次輪詢）、hc 失敗繼續等。
- test/run-with-env.test.js：多一則參數轉傳。
- 另用真的 ps／lsof 對一個真的 node 伺服器驗過 `family`／`listening`：本身、經由父程序（子孫）都判為聽 port，不聽的 shell 判否。
- 現有測試調整：`verbsOf` 期望多一個 `run`；`startsOf`、stopThenStart 的 run 計數排除檢查用終端機。
- 突變測試由主 session 在整批票 merge 後跑，本票跳過。

**未完成**：無自動化之外的項目；RECIPE 的 Herdr 手動驗收三項（標示 Waiting for manual check）留給票 04 統一做。我沒有在真 Herdr 端對端跑 ready-check.sh（帶起 http server 的指令被權限擋下）。

**給後續票**
- 票 01 的 `fake-world.js` 也可能動到 `hc run` 區；我在 `run` 加了 `readyCheckRunFails` 與 `w.scripts.add("/mod/ready-check.sh")`，merge 時留意。
- 清單的重算鍵要加 `runner.ready`（票 01）。
- README／runner-setup 文件未動（票 03、04）。
