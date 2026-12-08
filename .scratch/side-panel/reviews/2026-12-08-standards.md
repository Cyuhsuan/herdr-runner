# side-panel 審查：standards 面向（2026-12-08）

範圍：herdr-runner `main...feat/side-panel`（base `dbd7774`、head `0f528a5`），加上 herdr-beacon 票 05 的 patch、個人層票 06 的 patch。
這份只審規範這一個面向：`AGENTS.md`、`docs/agents/*`、`GLOSSARY.md`、`docs/adr/`、`RECIPE.md`、既有程式風格，再加上 Fowler smell 基準（smell 一律標「判斷題」）。正確性與 spec 的問題就算看到也不寫在這裡。

沒有「嚴重」或「中」等級的規範問題。下面的項目都不擋 merge。

---

### 1. 〔輕〕〔規範〕NOTICE 說圖示是「照 Lucide 風格畫的」，實際上大多是 Lucide 原檔
- 位置：mods/runner/NOTICE:1
- 觸發情境：NOTICE 寫 icons "are drawn in the style of Lucide"。實際上 `refresh.svg`、`panel-right.svg`、`terminal.svg` 和 git-graph 的 Lucide 圖示逐位元組相同（用 `cmp` 確認過），`play`、`chevron-down`、`ellipsis`、`app-window` 的路徑也和 Lucide 原圖一樣，只有 stroke-width 改成 1.75。只有 `square.svg`（14×14）和 Lucide 不同。票 03 Answer 寫「只有 refresh 直接複製」也不對。來源寫錯，以後要追授權時會被誤導。
- 證據：spec「按鈕排版」寫「來源授權記在 NOTICE」；同一組 mod 的慣例是 herdr-beacon `NOTICE`：「The icons in … are from Lucide (https://lucide.dev), ISC License」。
- 建議修法：改成「Icons in `icons/` are from Lucide (https://lucide.dev), stroke width 1.75; `square.svg` is drawn after it. ISC License, see `icons/LICENSE-Lucide.txt`.」。
- 信心：確定（三個逐位元組相同）；其他四個是對照 Lucide 原圖路徑的判斷，可能
- 處理：已修（本批 commit；NOTICE 改成取自 Lucide，並更正票 03 Answer）

### 2. 〔輕〕〔規範〕程式註解與 JSDoc 沒有跟著改，內容已經不對
- 位置：mods/runner/main.js:1；mods/runner/core.js:297-301、397、506-509
- 觸發情境：
  - main.js 檔頭還寫「a popup that lists this repo's commands」。現在清單也會放在側欄，而且列出所有已設定的 repo。
  - `list()` 的 JSDoc 寫「every other configured repo」，漏掉兩件事：未設定但還有執行的 repo 也會列出（`configured: false`），以及新欄位 `root`、`runRoot`、`missingRoot`、`bulk`。
  - `start()` 的 JSDoc 沒列新的 `reason: "no-root"`。
  - `stopAll()` 的 JSDoc 沒提 `{ allWorktrees }` 選項，也沒說明這時會停掉所有 worktree。
- 證據：core.js 的慣例是在 JSDoc 寫明回傳形狀與 reason，例如 `openScriptDir` 的 `{ ok: false, reason: "no-folder", path }`、`start` 的 `{ ok: false, reason, message? }`。這次 `editEnv` 有補 `side` 和 `closeList`，其他函式沒補。
- 建議修法：照上面四點補齊。`RECIPE.md` 的「What you see」「Built from」也過期了，那部分歸票 07，見文末範圍說明。
- 信心：確定
- 處理：已修（本批 commit；main.js 檔頭、`list()`、`start()`、`stopAll()` 的註解與 JSDoc）

### 3. 〔判斷題〕〔規範〕Duplicated Code：git rev-parse 的參數和唯讀旗標在 main.js 與 core.js 各寫一份
- 位置：mods/runner/core.js:62、242；mods/runner/main.js:11、58
- 觸發情境：core.js 新增了 `GIT_READONLY_FLAGS`，內容和 main.js 原本那份完全相同，`rev-parse --path-format=absolute --git-common-dir --show-toplevel` 的 argv 也抄了一份。以後改旗標（例如再加一個防鎖設定）時，`locate()` 和 `findRoot()` 可能只改到一邊。
- 證據：main.js 已經從 core.js import `parseGitPaths`，同資料夾的 import 是允許的（RECIPE「Watch out」只禁止 import mod 資料夾外的檔案），所以沒有必須重複的理由。
- 建議修法：在 core.js export 一個 `GIT_PATHS_ARGV`（或 `gitPathsAt(exec, cwd)`），`locate()` 和 `findRoot()` 都用它，main.js 那份常數刪掉。
- 信心：確定
- 處理：未修，使用者決定不處理（重構，留到之後）

### 4. 〔判斷題〕〔規範〕Data Clumps／Long Parameter List：`(repo, root)` 用位置參數到處傳，`repo` 是 undefined 時代表「目前 repo」
- 位置：mods/runner/main.js:161、165、169、219、312-315、405、416；mods/runner/core.js:281-283
- 觸發情境：
  - 參數順序不一致：`target(repo, root)`、`busyKey(name, root, repo)`、`act(name, verb, cx, root, repo)`、`viewOutput(name, cx, root, repo)`。
  - 呼叫端要自己組 `repo = g.current ? undefined : g.repo` 和 `root = c.root ?? (repo ? g.runRoot : undefined)`。
  - view model 用三個欄位描述同一件事：`root`、`runRoot`、`missingRoot`。`row()` 用 `runRoot`，`conflictRow()` 和 `actAll()` 用 `root`，讀的人要記得哪裡該用哪一個。
- 證據：Fowler「Data Clumps」「Long Parameter List」「Flag Argument」。
- 建議修法：讓每一列帶自己的 target `{ repo, root }`，由 core.js 算好，或在 main.js 依群組算一次。`act`、`viewOutput`、`busyKey` 改成收 `(target, name)`。
- 信心：可能
- 處理：未修，使用者決定不處理（重構，留到之後）

### 5. 〔判斷題〕〔規範〕Feature Envy：main.js 把「執行」捏成「指令列」的形狀，連可做的操作也自己決定
- 位置：mods/runner/main.js:394
- 觸發情境：`otherBody` 把 core.js 給的 `runs` 項目重組成 `{ name, root, status, exitCode: null, signal: null, actions: { start: false, stop: true } }`，再交給 `row()` 畫。這一列能不能啟動或停止，是在 UI 層寫死的。
- 證據：main.js:2 的檔頭寫「What a command's state is, and how to start and stop it, lives in core.js; this file talks to Herdr and draws.」。
- 建議修法：core.js 的 `runs` 直接回傳和 `commands` 相同的列形狀（含 `name`、`root`、`actions`），main.js 只負責畫。
- 信心：可能
- 處理：未修，使用者決定不處理（重構，留到之後）

### 6. 〔判斷題〕〔規範〕重複的判斷：群組的 `actions` 和 `entryMode` 各自決定目前 repo 能做哪些操作，而且結果不一致
- 位置：mods/runner/core.js:331（目前 repo 群組的 `actions`）、core.js:288；mods/runner/main.js:343-349
- 觸發情境：目前 repo 群組的 `actions` 寫 `reconfigure: configured`，但畫面上的「⋯」用的是 `entryMode`，那邊重新設定還要求 plugin 已安裝。結果 view model 說可以重新設定，畫面卻不給按。另外，群組層級的 `stop`、`viewOutput`、`editEnv`、`reconfigure` 在 main.js 都沒有人讀，目前只有測試用到。
- 證據：Fowler「Speculative Generality」「Duplicated Code（同一個知識寫兩份）」。用 `grep` 確認過：main.js 只讀 `g.actions.start` 和 `g.actions.openFolder`。
- 建議修法：二選一。（a）core.js 的 `list()` 收 `pluginEnabled`，`actions` 成為唯一來源，main.js 改讀它；（b）刪掉沒人用的欄位，`actions` 只留其他 repo 群組需要的部分。
- 信心：確定（不一致和沒人讀這兩點）；改法屬判斷
- 處理：已修（本批 commit；測試：`the current repo's reconfigure action needs the plugin…`；採 (a)：`list()` 收 `pluginEnabled`，目前 repo 群組的 `actions.reconfigure` 改成 `configured && pluginEnabled`，main.js 的「⋯」改讀 `g.actions.reconfigure`、`openFolder`、`editEnv`。不一致的是 actions 這邊（沒看外掛），改了 actions 這一邊，畫面行為不變；規格沒有規定重新設定要不要外掛，維持既有的 entryMode 行為）

### 7. 〔判斷題〕〔規範〕Mysterious Name：View 的 `start(cx)` 跟術語「啟動」撞名
- 位置：mods/runner/main.js:104（呼叫端 100、144）
- 觸發情境：`GLOSSARY.md` 裡的「啟動」指啟動一條指令，程式裡對應 `runner.start`、`act(name, "start")`。但這個 `start(cx)` 做的是判斷目前 repo、重讀清單，和啟動指令無關，讀 `watch()` 時容易誤會成要啟動東西。
- 證據：`docs/agents/domain.md`「Use the glossary's vocabulary」。
- 建議修法：改名成 `locateAndReload(cx)` 或 `relocate(cx)`。
- 信心：可能
- 處理：已修（本批 commit；View 的 `start(cx)` 改名 `relocate(cx)`）

### 8. 〔判斷題〕〔規範〕（herdr-beacon）Long Function／Long Parameter List：my-tabs 的 `render()` 又多了一段側欄兩段規則，`syncPanel` 變成 7 個參數
- 位置：herdr-beacon mods/my-tabs/main.js:76（`syncPanel`）、143-168（`render()` 內）
- 觸發情境：`render()`（101-278 行，約 175 行）這次又多了一段：判斷兩段狀態、四個 closure（`openUpper`、`closeUpper`、`openList`、`closeList`），以及「右欄跟上」的修正。`syncPanel` 為了用到這些，參數加到 `space, panel, body, enabled, upperOn, openUpper, closeUpper`。
- 證據：Fowler「Long Function」「Long Parameter List」。herdr-beacon 沒有 AGENTS.md，這裡只按 smell 基準判斷。
- 建議修法：抽出 `panelSections(root)` 方法，回傳 `{ upperOn, listOn, openUpper, closeUpper, openList, closeList }`，「右欄跟上」的兩行也放進去；`syncPanel` 改收這個物件。
- 信心：可能
- 處理：未修，使用者決定不處理（重構，留到之後）

### 9. 〔判斷題〕〔規範〕（herdr-beacon）README.zh-TW 新句子說「右側面板」，沒用術語表的「側欄」
- 位置：herdr-beacon README.zh-TW.md:38
- 觸發情境：新寫的「Runner 按鈕與右側面板下段的 runner 清單」。票 05 指定用語照 herdr-runner 的 `GLOSSARY.md`，那裡定義「側欄：Herdr App 版面右側那一欄，分上下兩段……下段是清單」，「面板」也列在「清單」的 _Avoid_ 裡。不過 beacon README 第 34、35 行本來就用「右側面板」，只改這一句會讓同一份檔案前後用詞不一。
- 證據：GLOSSARY.md「側欄」「清單」兩條；票 05「用語見 `GLOSSARY.md`」。
- 建議修法：要人決定。（a）這一句改成「側欄下段的清單」，34、35 行一起改成「側欄」；（b）維持 beacon 自己的用詞，不動。
- 信心：可能
- 處理：未修，使用者決定不處理（herdr-beacon README 維持「右側面板」）

## 驗收清單核對

這份只審 standards 面向。驗收項目的核對歸 spec 面向的報告，這裡不列。

## 審查範圍

- herdr-runner：base `dbd7774`（`git merge-base main feat/side-panel`），head `0f528a5`，24 個檔案。讀了 `mods/runner/core.js`、`mods/runner/main.js`、`mods/runner/NOTICE`、`mods/runner/icons/*`、`RECIPE.md` 的改動，以及 `test/` 的新檔和改動。
- herdr-beacon 票 05：`beacon-ticket-05.patch`（README 中英、RECIPE、`layouts/beacon.json`、`mods/my-tabs/main.js`），另外直接讀了原始檔 `mods/my-tabs/main.js` 和 `NOTICE`，沒有對該 repo 跑 git。
- 個人層票 06：`home-ticket-06.patch`（`plugin/skills/runner-setup/SKILL.md`），對照個人層 `AGENTS.md`，沒有發現規範問題。
- 刻意沒看或沒列：
  - `RECIPE.md` 的「What you see」「Built from」、README 中英、`preview.png` 還是舊內容。這些歸票 07（ready-for-human），它的驗收第一項就是更新它們，所以不列成本分支的問題。
  - 純格式的小事不列，例如 core.js:63 `SHELLS =new Set`、main.js 在 `row()` 後多一行空行。
  - 兩個測試檔各有一份一行長的 `lab`、`setRoot` 小工具。重複太短，不列。
  - 正確性和 spec 面向的問題不在這份報告的範圍。

## 結論

可以 merge（就規範面向而言）。沒有違反 repo 明文規範的嚴重問題。第 1、2 項是文件準確度，建議 merge 前順手修；第 3 到 9 項是 smell 判斷題，由使用者決定要不要處理。
