# 審查報告：restart（standards）

範圍：`main...feat/restart`（7a11e02），14 檔。規範來源：AGENTS.md、docs/agents/、GLOSSARY.md、RECIPE.md、docs/adr/、mods/runner/NOTICE。

硬性違規：沒有。圖示來源與授權已補進 NOTICE；中文文件用語照 GLOSSARY（重啟→重新啟動）；英文識別字與測試名用 `restart`，跟既有的 `starting`、`peek` 慣例一致，票 03 也寫明英文版用語自成一致即可。

### 1. 〔判斷題〕〔規範〕UI 字串用「關掉清單」，GLOSSARY 的說法是「收起」
- 位置：mods/runner/main.js:614、README.zh-TW.md:194
- 證據：GLOSSARY「收起：讓清單從畫面上消失… _Avoid_: 關閉」。不過這段字串是 spec §40／§126 逐字指定的，README 原本也有「關掉清單」。
- 建議修法：要人決定：改成「收起清單會停在已停止」，或者在 GLOSSARY 承認這個說法。
- 信心：可能
- 處理：已修（本批 commit；提示改為「重新啟動中，收起清單會停在已停止」，main.js、README 兩份、RECIPE、spec、三張票同步；測試：全部通過）

### 2. 〔判斷題〕〔規範〕Mysterious Name：`stopAndStart` 跟 `stopThenStart` 名字幾乎一樣
- 位置：mods/runner/core.js:646、:640
- 證據：一個是內部 helper（停 A 後啟 B），另一個是公開的切換 worktree，只差一個字。
- 建議修法：helper 改名，例如 `stopThenStartIn(stopCtx, startCtx, name)`，或乾脆內聯。
- 處理：已修（本批 commit；內部 helper 改名為 `stopThenStartIn`；全部測試通過）

### 3. 〔判斷題〕〔規範〕Duplicated Code：測試 helper 複製了一份
- 位置：test/restart.test.js:6-7，對照 test/repo-groups.test.js:6、:8
- 證據：`lab`、`setRoot` 照抄一份（setRoot 多了一個 `exists` 參數）；共用 helper 本來就放在 test/fake-world.js。
- 建議修法：搬進 fake-world.js 並 export。
- 處理：已修（本批 commit；`lab`、`setRoot` 搬進 test/fake-world.js，restart 與 repo-groups 兩個測試檔改用共用版；全部測試通過）

### 4. 〔判斷題〕〔規範〕Duplicated Code：「這個 worktree 的列」的篩選寫了兩次
- 位置：mods/runner/core.js:616（stopAll）、:662（restartAll）
- 證據：`(await list(ctx)).groups[0].commands.filter((c) => !c.root …).map((c) => c.name)` 出現兩次；同一個 `!c.root && c.actions.X` 的形狀在 :419 的 bulk 裡也重複三次。
- 建議修法：抽一個 `ownRows(ctx, pred)`。
- 處理：未修：主 session 判斷不值得

### 5. 〔判斷題〕〔規範〕Repeated Switches／Primitive Obsession：actAll 用字串判斷 verb
- 位置：mods/runner/main.js:203、:212
- 證據：`verb === "start" ? … : verb === "restart" ? … : …` 再加上 `restartingAll = verb === "restart"`；`act()` 卻是用 `runner[verb]` 查表。
- 建議修法：改成一張 verb→呼叫的對照表。
- 處理：未修：主 session 判斷不值得

## 審查範圍
base main、head 7a11e02，14 檔。只看規範這一軸；正確性與 spec 符合度（例如 RECIPE「What you see」和 API 清單沒有補上 restart）不在這份報告。

## 結論
可以 merge。沒有硬性違規，以上都是判斷題。
