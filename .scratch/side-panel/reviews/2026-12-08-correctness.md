# 側欄清單：正確性審查（correctness）

審查日期：2026-12-08
面向：只看正確性（邏輯錯誤、競態、邊界情況、錯誤處理、狀態不同步）。規範、spec 符合度不在這份報告裡。

## 問題

### 1. 〔嚴重〕〔正確性〕`root` 檔已經存在時改寫一定失敗，整份清單跟著壞掉（repo 搬家後補不回來）
- 位置：mods/runner/main.js:26（`writeText: (path, text) => writeTextFile(path, text, null)`）；觸發點在 mods/runner/core.js:232-235（`recordRoot`）、core.js:304（`list` 一開始就呼叫 `recordRoot`）
- 觸發情境：已設定的 repo 搬到別的資料夾（spec 使用者故事 42），之後在它的 space 打開清單。`root` 檔存在但內容不同，`recordRoot` 呼叫 `files.writeText`，main.js 傳 `expected = null` 給 `writeTextFile`。依 Herdr 文件，`null` 表示「建立新檔」，檔案已經存在時就是過期的快照，所以會被拒絕。這個例外沒人接住，`list()` 直接丟出去：
  - 彈出的清單與側欄的清單在 `start()` 進到 `phase = "message"`，整份清單只剩一句錯誤，其他 repo 的群組也看不到。
  - 側欄的清單在 `watch()` 重讀時錯誤被 `.catch(() => null)` 吞掉，畫面停在舊資料，不會再更新。
  - 目前 repo 的「全部停止」也會丟例外：core.js:522 的 `stopAll` 會先呼叫 `list(ctx)`，`list` 又呼叫 `recordRoot`。
  - `root` 檔永遠不會被改正，每次打開都一樣壞。使用者只能手動刪檔，或重跑 `home:runner-setup`（skill 用 shell 寫檔，不受影響）。
  - 第二個觸發情境：`root` 檔還不存在時，彈出的清單和側欄的清單會因同一次終端機變化同時重讀，兩邊都讀到 null、都用 `expected = null` 寫入，後寫的那邊會被拒絕，那次重讀就失敗。這種情況是暫時的，但在 `start()` 路徑上會讓清單顯示錯誤訊息。
- 證據：`~/.config/herdr-app/herdr.d.ts:30-32`：「Writes UTF-8 text only if it still matches expected (null creates a new file). Rejects on a stale snapshot」。改這張票之前，`writeText` 只在 `editEnv` 的 `!exists` 分支用來建立新檔，所以沒有出過問題。測試的假實作 `test/fake-world.js` 的 `writeText` 會直接覆寫、不檢查 `expected`，因此 `test/repo-path.test.js:21`（「內容不同就改寫」）會通過，但沒有反映真實的行為。
- 建議修法：`writeText` 改成帶目前的內容，例如 `writeText: async (path, text) => writeTextFile(path, text, await readTextFile(path))`（或讓 `recordRoot` 把讀到的舊全文傳進去）。另外，`recordRoot` 只是記錄用途，應該自己 try/catch，寫入失敗時不要拖垮 `list()`。假實作也要模擬 `expected` 不符就拒絕，才能測到這種情況。
- 信心：可能（依 herdr.d.ts 的明文判斷，沒有在 Herdr 裡實際跑過）
- 處理：已修（本批 commit；測試：`the root file is rewritten when its content differs…`、`a root file that changed under the list does not break it`；假寫檔改成 expected 不符就拒絕；`writeText` 多收 `expected`，`recordRoot` 帶讀到的舊內容並自己接住拒絕）

### 2. 〔中〕〔正確性〕右欄收起之後上段的 `hidden` 會留著，Git Graph 的「Move to the Side panel」移不進側欄、分頁還被關掉
- 位置：herdr-beacon mods/my-tabs/main.js:156-165（`openList` 會隱藏 `panel-body`；`closeList` 只收右欄，不還原 `panel-body`），main.js:167（R2：`shownPanel && body?.hidden && list.hidden` 就收起右欄）
- 觸發情境：
  - 情境 A（最常見）：右欄收著時按 Runner 按鈕打開清單，`openList` 執行 `layout.hide panel-body`，接著 `layout.show panel`。再按一次 Runner 按鈕收起，`closeList` 執行 `layout.hide runner-list`，再執行 `layout.hide panel`。這時右欄收著，但 `panel-body.hidden` 仍是 true。之後在 Git Graph 分頁按「Move to the Side panel」，git-graph 只執行 `layout.select panel-body` 和 `layout.show panel`（`~/.config/herdr-app/mods/git-graph/main.js:991-992`），不會顯示 `panel-body`。下一次 render 看到「右欄顯示、上段隱藏、清單隱藏」，R2 馬上把右欄收回去。200ms 後 git-graph 關掉自己的分頁（main.js:994-995），Git Graph 在分頁和側欄都消失了。
  - 情境 B：清單開著、上段收著（只剩清單）時，同一顆按鈕的結果是 `layout.show panel` 沒有作用，上段仍然隱藏，分頁卻被關掉，Git Graph 一樣消失。
  - 兩種情境都可以按 Graph 按鈕救回來，因為 `git-graph.place` 已經記成 `side`，會走 `openUpper`。但「移到側欄」這個動作本身等於壞了。改這張票之前 `panel-body` 從來不會被隱藏，所以這是這次的回歸。
  - 附帶影響：只剩清單、而上段 stack 的 active 是 git-graph 的時候，git-graph 的 `shown()`（git-graph/main.js:133-140）只看 `panel.hidden`，不看 `panel-body.hidden`，會誤判自己在畫面上而持續讀 git。
- 證據：上面引用的程式碼。git-graph 被 spec 劃在範圍外（Out of Scope：「改 git-graph」），所以要在 my-tabs 這邊吸收。
- 建議修法：讓「右欄收著時上段不留 `hidden`」成為不變式：`closeList` 和 R2 在 `layout.hide panel` 之後補一行 `layout.show panel-body`（R1 和 `openList` 本來就會在右欄收著時先隱藏 `panel-body`，彼此不衝突）。情境 B 另外需要記住上一次 render 的 `body.active`：上段隱藏期間 active 被別人換掉時，就 `layout.show panel-body`。
- 信心：確定（情境 A），可能（情境 B 的實際畫面要在 Herdr 裡驗證）
- 處理：已由主 session 在 herdr-beacon 修正，commit 164b930（分支 feat/runner-side-panel）

### 3. 〔中〕〔正確性〕側欄清單切換 space 時，`this.ctx` 比 `this.view` 先換新，點舊畫面的目前 repo 群組會操作到新 repo
- 位置：mods/runner/main.js:104-117（`start()` 先執行 `this.ctx = await locate()`，再 `await this.reload(cx)`），main.js:161-163（`target()` 把目前 repo 群組的列對應到 `this.ctx`），main.js:199（`actAll` 的目前 repo 群組用 `this.ctx`）
- 觸發情境：側欄清單開著時從 repo A 的 space 切到 repo B 的 space。`watch()` 呼叫 `start()`，`locate()` 一回來 `this.ctx` 就變成 B，但 `reload()` 還在跑（`hc connect`、讀檔，`root` 失效時還要對每個開著的資料夾跑 git），畫面仍然是 A 當目前 repo 的舊 view。這段時間內：
  - 點 A 群組某一列的啟動或停止，`row()` 傳 `repo = undefined`，`target()` 回傳 `this.ctx`，結果是對 B 的同名指令（例如 `5-web`）動作。
  - 按 A 群組標題的「全部啟動／全部停止」，會作用在 B 這個 worktree。
  - 「⋯」裡的編輯環境變數、重新設定也會開到 B。
  - 時間窗大約幾百毫秒，機率不高，但一旦發生就是停錯或啟動錯服務。
- 證據：`start()` 和 `reload()` 的賦值順序；`reload()` 只用 `gen` 擋掉較舊的 view，沒有讓 ctx 和 view 綁在一起。
- 建議修法：讓 `reload(cx, ctx = this.ctx)` 帶入 ctx，通過 `gen` 檢查後才同時設定 `this.ctx = ctx; this.view = view`。或者在 view 裡記下產生它的 ctx（`view.ctx`），列和群組動作一律從 view 取 ctx。
- 信心：確定（機制），觸發機率低
- 處理：已修（本批 commit；測試：無新增測試；`reload(cx, ctx)` 通過 `gen` 檢查後才同時設定 `this.ctx` 與 `this.view`，main.js 畫面層沒有測試 seam，既有測試保持通過）

### 4. 〔輕〕〔正確性〕全部啟動在「沒有能啟動的指令」時仍可按：只剩 worktree 衝突的指令也算可做
- 位置：mods/runner/core.js:286（其他 repo 群組的 `bulk.start`）、core.js:330（目前 repo 群組的 `bulk.start`）
- 觸發情境：某個 repo 所有沒在跑的指令都正在另一個 worktree 跑（`conflict` 不為 null）。`commandView` 的 `actions.start` 仍然是 `!isAlive(status)`，也就是 true，所以全部啟動的圖示可按。按下去每一條都回 `worktree-conflict`，錯誤列出現「5-web：worktree-conflict」，這和使用者故事 51「沒有事可做時不可按」不一致。
- 證據：`commandView`（core.js:210-223）在算 `actions.start` 時沒有考慮 `conflict`；`start()`（core.js:403-404）遇到衝突就直接拒絕。
- 建議修法：`bulk.start` 的條件改成 `c.actions.start && !c.conflict`（兩個群組都要改）。
- 信心：確定（行為）；是否算「沒有事可做」屬於判斷，列為輕
- 處理：已修（本批 commit；測試：`全部啟動 is off when every idle command is already running in another worktree`；目前 repo 與其他 repo 群組的 `bulk.start` 都排除有 conflict 的指令）

## 查過、沒有發現問題的部分

- my-tabs R1／R2 會不會來回切換：R1 的結果是「右欄顯示、上段隱藏、清單顯示」，不符合 R2 的條件；R2 必須在清單隱藏時才觸發，而 R1 需要清單顯示，兩條規則不會互相觸發。`openUpper`、`openList`、`closeList` 的指令順序讓中間狀態只會重複觸發同一條規則（show／hide 是冪等的），不會來回切換。
- 切換 space 時 syncPanel 的 pending：`now` 改成只看上段（`upperOn`）之後，`openUpper`／`closeUpper` 在 `listOn` 為 true 時只動 `panel-body`，pending 會在上段到達 `want` 時解除；舊紀錄的 null 讀成「上段收起」，語意一致。`closeUpper` 只會在 `shownPanel` 為 true 的情況下被呼叫（按鈕的 on 狀態，或切 space 時 `now` 不為 null），所以 `listOn` 判斷正確。
- 「右欄收著時清單一定收起」：my-tabs 自己的所有路徑都維持這條規則。唯一的外部破口是 git-graph 的「Move to a Tab」（`layout.hide panel`）。這時 R1 會把右欄重新打開、只留清單，結果符合「清單常駐直到使用者收起」，不算問題，只是 main.js:149-150 註解寫的「只可能是 runner 要求」不精確。
- core：其他 repo 群組的 `onMain` 判斷、`runRoot`／`root` 分流、`missingRoot`、`stopAll({allWorktrees})` 的相反順序與 `after` 串接、`start()` 的 `no-root` 防呆、`createGroupFolds` 的目前 repo 展開規則、`busyKey` 不會互撞。
- 個人層票 06（SKILL.md）：`root` 的取法（`--git-common-dir` 去掉 `/.git`、bare repo 不寫）與 runner 的 `parseGitPaths` 一致；runner 比對時會 trim，寫法上的換行差異不影響比對。
- `node --test`：158 項全過（但問題 1 的假實作沒有模擬 `expected`，見上文）。

## 審查範圍

- herdr-runner：base `dbd7774`（main）…head `0f528a5`（feat/side-panel），24 個檔案；正確性只讀 `mods/runner/core.js`、`mods/runner/main.js` 與相關測試。
- herdr-beacon 票 05：`beacon-ticket-05.patch`（重點是 `mods/my-tabs/main.js`、`layouts/beacon.json`），對照本機原檔與已安裝的 git-graph mod。
- 個人層票 06：`home-ticket-06.patch`（只有 SKILL.md）。
- 刻意沒看：SVG 圖示、NOTICE／LICENSE、README／RECIPE 文字、票檔勾選（屬 spec 面向）、排版與規範（屬 standards 面向）、「一段收起時另一段是否佔滿整欄」等只能在 Herdr 手動驗收的項目。

## 結論

修完再 merge：問題 1 會讓 repo 搬家後（spec 故事 42）在那個 space 的清單整份失效，問題 2 會讓 Git Graph 移到側欄時消失，兩者修法都很小。
