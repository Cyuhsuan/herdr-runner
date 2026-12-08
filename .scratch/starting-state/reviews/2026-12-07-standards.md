# 審查報告：feat/starting-state（standards）

範圍：herdr-runner `main...feat/starting-state`（9a25511..736f049，16 檔）；home `main...feat/runner-setup-ready-when`（1 檔，plugin/skills/runner-setup/SKILL.md）。
規範來源：AGENTS.md、docs/agents/*.md、GLOSSARY.md、docs/adr/0001–0005、README「Script rules」、RECIPE.md。

## 硬性違規（文件規範）

### 1. 〔中〕〔規範〕README 限制清單仍寫「不偵測 port」，和 ADR 0005 及新章節矛盾
- 位置：README.md:15、README.zh-TW.md:15
- 觸發情境：讀者看到「no port or health checks／不偵測 port 或 health」，下面的「Starting state／啟動中」一節卻用 TCP LISTEN 判斷是否開始服務。
- 證據：ADR 0005「這推翻了前一份 spec 範圍外的…『port 偵測』」；docs/agents/domain.md「Flag ADR conflicts」。票 04 第 2 項的 Answer 只 grep 了「範圍外／out of scope」，沒抓到這一行。
- 建議修法：改成「不讀 port 號、不做 health check；只看程式有沒有在聽 TCP port 來判斷啟動中（見 Starting state）」，中文版同步。
- 信心：確定
- 處理：已修（本批 commit；README 中英限制清單改寫）

### 2. 〔中〕〔規範〕RECIPE 的「How it behaves／Built from」沒有加上檢查終端機與新檔案
- 位置：RECIPE.md:19-21（How it behaves）、RECIPE.md:30-33（Built from）
- 觸發情境：照 RECIPE 重建時，不會有 ready-check.sh、啟動後交給檢查終端機的流程，也不會有 test/ready-check.test.js、test/starting.test.js。另外 run-with-env.sh 的描述仍是 `<script>` 後面直接 `exec bash <script>`，沒寫會把後續參數往下傳，也沒寫 ready check 也透過它跑（README.md:76 附近同樣如此）。
- 證據：RECIPE「Built from」逐一列出 mods/runner 的每支 sh 和每個測試檔；stop-flow.sh 在 How it behaves 也有對應段落。這次 diff 只改了顏色那一行和 Done when。
- 建議修法：How it behaves 補一條「啟動成功後用 `hc run --bg --no-parent --no-notify --rm` 經 run-with-env.sh 帶起 ready-check.sh，不帶 runner.* 標籤…」；Built from 補上 ready-check.sh 與兩個測試檔；run-with-env.sh 的描述補上 `[args…]`。
- 信心：確定
- 處理：已修（本批 commit；RECIPE How it behaves、Built from、run-with-env.sh 描述）

### 3. 〔輕〕〔規範〕RECIPE 的 Done when 小節順序與標題格式不一致
- 位置：RECIPE.md:140、147、154
- 證據：三節依序是 02、01、04；01 和 04 的標題附了票檔路徑，02 沒附。RECIPE:44 要求「Each ticket … adds its own lines here」。
- 建議修法：依票號排序，02 的標題補上 `.scratch/starting-state/issues/02-ready-check.md`。
- 信心：確定
- 處理：已修（本批 commit；RECIPE Done when 依票號排序，02 補路徑）

## 判斷題（smell 與用語）

### 4. 〔判斷題〕可能的 Mysterious Name：`isAlive(status)` 和 `isRunning(t)` 並存
- 位置：mods/runner/core.js:92（isAlive）、:85 附近（isRunning）
- 證據：`isRunning(t)` 接的是終端機，回 true 時涵蓋啟動中；`isAlive` 接的是狀態字串，意思也是「啟動中或運作中」。兩個近義的名字收不同型別，讀的人容易拿錯。
- 建議修法：改名成 `isLiveStatus`，或把 `isRunning` 改名成 `isOurProcess`。
- 處理：未修，依 Q41 不處理 isAlive 命名

### 5. 〔判斷題〕可能的 Repeated Switches／Shotgun Surgery：狀態對顏色的對應寫了兩份
- 位置：mods/runner/main.js:268（row 的 color map）、:347（`o.status === "starting" ? t.working : t.done`）；另外 :132 STATUS_TEXT
- 證據：新增一個狀態，要同時改 core.js 的 isAlive、main.js 三處、README、RECIPE 的顏色表。
- 建議修法：抽出共用的 `STATUS_COLOR(t)`，讓 row 和其他 repo 的圓點都查它。
- 處理：已修（本批 commit；main.js 新增 statusColor，列與其他 repo 圓點共用）

### 6. 〔判斷題〕可能的 Duplicated Code：同一句錯誤訊息出現兩次
- 位置：mods/runner/main.js:149、:162
- 證據：`已啟動，但檢查腳本沒帶起，會一直顯示啟動中（…）` 逐字重複（不到 20 行，不適用個人層規則）。
- 建議修法：抽成 `uncheckedText(name, msg)`。
- 處理：已修（本批 commit；main.js 新增 uncheckedText）

### 7. 〔判斷題〕用語：把 ready-check.sh 稱作「檢查腳本」
- 位置：mods/runner/main.js:149/162、票 02 標題
- 證據：GLOSSARY 的「腳本」定義是「runner 呼叫的 shell 檔，分為啟動腳本與停止腳本」，指的是使用者在腳本資料夾裡的檔案；README.zh-TW 對同一個東西用的是「檢查終端機帶起失敗」。
- 建議修法：UI 訊息改成「檢查終端機沒帶起」，和 README 一致。
- 處理：已修（本批 commit；畫面訊息改為「檢查終端機沒帶起」，依 Q39，不加 GLOSSARY 詞條）

### 8. 〔判斷題〕可能的 Duplicated Code／Speculative Generality：測試 helper 重抄，readyCheckScript 是選填
- 位置：test/starting.test.js:7-12；mods/runner/core.js:99
- 證據：starting.test.js 重抄了 core.test.js 的 ROOT/ctx/runner/labelled/current，而且沒傳 readyCheckScript；core.js 為此多了 `!readyCheckScript` 和 `String(readyCheckScript ?? "")` 兩個分支。main.js 一定會傳這個參數，stopFlowScript 也沒有對應的防護。
- 建議修法：把共用 helper 移到 fake-world.js，讓 runner 一律傳 READY_CHECK，並刪掉 `!readyCheckScript` 分支。
- 處理：已修（本批 commit；helper 移到 test/fake-world.js，core.js 刪掉 !readyCheckScript 分支）

## 沒有問題
- ready-check.sh 符合 bash 3.2（process substitution、`local`、`${x##*/}` 都可用）；ADR 0001／0005 的標籤約定（檢查終端機不帶 runner.*）有遵守。
- home SKILL.md：沒碰到 description，env 範例寫成通用形式，符合 home AGENTS.md 的收錄原則。

## 審查範圍
base main，head feat/starting-state（736f049），16 檔；home 1 檔。.scratch 票檔只核對了 issue-tracker 格式（Status 和 Answer）。票 04 維持 ready-for-agent 是 Answer 寫明的刻意決定，不算違規。正確性和 spec 面向沒有看。

## 結論
修完再 merge。#1、#2 是文件和 ADR／實作不一致，修起來成本低；其餘是判斷題。
