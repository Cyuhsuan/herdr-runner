# groups-env 審查：standards 面向（2026-12-07）

### 1. 〔中〕〔規範〕RECIPE 只補了新段落，舊段落沒跟著改，跟程式碼對不上（硬性違規）
- 位置：RECIPE.md 第 3、12、14、19、29、32、33、84 行
- 證據：`.scratch/runner/spec.md`「命名與 repo」規定 RECIPE 是規格的唯一依據；慣例筆記也要求 Built from 列出每個檔案用到的 API。目前還有這些舊內容：ADR 只寫到 0003；仍描述「其他 repo 區」（`repo / command`）；edit bar 沒有 編輯環境變數；仍寫 `bash <script>`；`createRunner` 少了 `startWrapScript` 和 `editEnv`；main.js 的 import 少了 `writeTextFile/closeOverlay/shared/setShared`，`run` 用法也沒列 `tab.close`；沒列 `run-with-env.test.js`。core.js:119 的 JSDoc 也沒寫 `writeText`。
- 建議修法：照現在的程式碼重寫上面這幾行，第 84 行的舊驗收項改成用群組的說法。
- 信心：確定
- 處理：已修（本批 commit；RECIPE 第 3、12、14、19、29、30、32、33、84 行與 JSDoc 的 writeText 依現況改寫；無新增測試，node --test 全過）

### 2. 〔判斷題〕Data Clumps：其他 repo 的執行沒有帶 repo
- 位置：core.js:191 起（`otherGroups`）、main.js:210（`stopOther(repo, o, cx)`）
- 證據：註解寫「repo + root + command are what stop() needs」，但 runs 物件裡已經沒有 repo，呼叫端得把 repo 另外傳進來。
- 建議修法：每筆執行帶 `{ repo, root, command }`，或包成一個 ctx 物件。
- 處理：未修（使用者決定不處理）

### 3. 〔判斷題〕Primitive Obsession：核心模組回傳的 reason 是畫面文字
- 位置：core.js:267，`reason: "找不到 nvim"`
- 證據：其他 reason 都是代碼（`no-folder`、`run-failed`）；而且實際上也會找 `$EDITOR`，訊息只提 nvim。
- 建議修法：改回傳 `"no-editor"`，由 main.js 轉成畫面文字。
- 處理：未修（使用者決定不處理）

### 4. 〔判斷題〕Speculative Generality、Repeated Switches
- 位置：core.js:44 的 `editEnv: true`、main.js:310、282、287、363
- 證據：`editEnv` 的值永遠和 `openFolder` 相同；註解寫「later tickets add theirs here」；`isOpen`、`toggleGroup`、`body` 這三處都各自用 `g.current` 分支。
- 建議修法：重用 `openFolder` 並刪掉那行註解；`g.current` 的分支可以先接受。
- 處理：已修 editEnv 旗標（本批 commit；entryMode 不再回傳 editEnv，按鈕改看 openFolder，並刪掉「later tickets」註解；測試：entryMode 測試更新）。`g.current` 分支部分接受不改

### 5. 〔判斷題〕Shotgun Surgery、Mysterious Name：包裝腳本的位置寫在兩處
- 位置：main.js:29（`startWrapScript`）、stop-flow.sh:18（`WITH_ENV`）
- 證據：一處把路徑寫死，另一處用 dirname 推算；停止流程也用這支包裝腳本，名稱裡的 start 容易誤導。
- 建議修法：抽出共用的 `modDir` 常數，並改名為 `envWrapScript`。
- 處理：已修（本批 commit；startWrapScript 改名 envWrapScript，main.js 只在 modDir() 寫一次 mod 資料夾路徑，stop-flow.sh 以所在位置找同資料夾的包裝腳本）

home `feat/runner-setup-env`：commit 格式和 home 慣例一致；SKILL.md 的 ASP.NET 偵測鍵沿用 run-local-dev，用語已改成 repo id。沒有違規。GLOSSARY 的 _Avoid_ 詞、commit、theme() 顏色、core 不 import 這幾項都檢查過，沒有違規。

- 審查範圍：runner main...feat/groups-env（19 個檔案）、home main...feat/runner-setup-env（1 個檔案）；merge 歷史不看。
- 結論：修完再 merge。第 1 項必須修，第 2～5 項是判斷題，請使用者決定要不要改。
