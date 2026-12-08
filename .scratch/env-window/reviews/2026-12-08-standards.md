# env-window 規範審查（standards）

審查範圍：`git diff main...env-window`，只看 `mods/` 與 `test/`（merge-base `9f4a6d2`，head `3a56dce`）。

規範來源：repo `AGENTS.md`（只指向 `docs/agents/`）、`RECIPE.md`、`GLOSSARY.md`、`docs/adr/0004`、`0007`、`0008`、`~/.config/herdr-app/AGENTS.md`（寫 mod 的規範：Mods、Check before you finish、A mod、UI、The `herdr` module 各節），以及 matt `code-review` 的 Fowler smell 基準。repo 沒有獨立的程式碼規範或測試規範文件，所以沒有可以列為「硬違規」的明文條目。下面每一條都是判斷題或輕微問題。

已執行：`node --test`（170 個測試全部通過）、`herdr-app check mods/runner`（check passed）。

---

### 1. 〔判斷題〕〔規範〕Divergent Change：`Runner` 這個 class 現在同時負責清單、輸出視窗和環境變數視窗三種畫面
- 位置：mods/runner/main.js:82-95（`init` 依 `props().view` 分三支）、mods/runner/main.js:252-387（`editEnv`、`loadEnvWindow`、`envChanges`、`saveEnv`、`reloadEnv`、`envWindow`、`envRow`）、mods/runner/main.js:589-590（`render` 分支）
- 觸發情境：環境變數視窗新增約 140 行。它的狀態（`this.env`）和清單的狀態（`this.phase`、`this.busy`、`this.folds`…）放在同一個 instance 上，`init` 和 `render` 都要靠 `props().view` 分流。以後不論改清單還是改視窗，都要動同一個檔案、同一個 class，兩種畫面互相看得到對方的欄位。
- 證據：Fowler 基準「Divergent Change: one file or module is edited for several unrelated reasons」。`~/.config/herdr-app/AGENTS.md` 的 Mods 一節寫明 mod 資料夾可以放「`*.js` … more modules ("./ui.js")」，所以拆檔是可行的（RECIPE「Watch out」限制的是 import 資料夾外的檔案，不是資料夾內的）。輸出視窗已經用同樣的 `props().view` 分流寫法，這是 repo 內的先例，所以列為判斷題，不算違規。
- 建議修法：把環境變數視窗相關的方法搬到 `mods/runner/env-window.js`（例如匯出 `initEnvWindow(view, cx)`、`renderEnvWindow(view, t)`），`main.js` 只留分流。或者維持現狀，等第四種畫面出現再拆。
- 信心：可能
- 處理：未修，交主 session 決定：`Runner` class 拆檔這次不做

### 2. 〔判斷題〕〔規範〕Duplicated Code：「儲存」按鈕把 `button()` 的樣式整串複製一份，只多了停用狀態
- 位置：mods/runner/main.js:344-347
- 觸發情境：`button()`（main.js:420-422）的樣式鏈 `h(26).px(10).items_center().rounded(6).border_1().border_color(t.input).bg(t.raised).text_size(12).text_color(t.foreground)…hover(opacity 0.88)` 在「儲存」又寫了一次。以後調整按鈕外觀時，兩處要一起改，漏改一處就會出現長得不一樣的按鈕。
- 證據：Fowler 基準「Duplicated Code」。同一個檔案的 `iconButton(t, id, icon, tip, action, off = false)`（main.js:426-432）已經用 `off` 參數處理「變淡不可按」，`button` 缺的就是這個參數。重複不到 20 行，不適用個人層「超過 20 行列為中」的規則。
- 建議修法：讓 `button(t, id, label, onClick, off = false)` 仿照 `iconButton` 處理 `off`，「儲存」改成 `this.button(t, "env-save", "儲存", (_ev, cx) => this.saveEnv(cx), !dirty)`。
- 信心：確定
- 處理：已修（本批 commit；`button()` 加 `off` 參數，「儲存」改用它）

### 3. 〔判斷題〕〔規範〕`this.env.displayName` 傳進來、存起來，但從來沒有讀
- 位置：mods/runner/main.js:253（`openOverlay` 的 props 帶 `displayName`）、mods/runner/main.js:92（存進 `this.env.displayName`）
- 觸發情境：段落標題「〈顯示名稱〉共用」是 `core.js` 的 `readEnvWindow` 自己呼叫 `displayNameOf(repo)` 產生的（core.js:409），視窗本身也沒顯示 repo 名稱。所以這個 prop 是死資料，讀程式碼的人會以為視窗某處用到它。
- 證據：在 `main.js` 搜尋 `displayName`，env 相關的只有第 92 行寫入和第 253 行傳入，沒有任何讀取。Fowler 基準「Speculative Generality」。票 01 的實作說明寫了 `openOverlay({ props: { view: "env", repo, displayName } })`，所以這是照票做的。
- 建議修法：二選一：(a) 從 props 和 `this.env` 拿掉 `displayName`；(b) 真的用它，例如放在視窗頂端當標題。要不要顯示 repo 名稱屬於 spec 的決定，見最後的「需要人決定」。
- 信心：確定
- 處理：已修（本批 commit；刪掉 `displayName` prop 與 `this.env.displayName`）

### 4. 〔輕〕〔規範〕`saveEnvWindow` 的 JSDoc 沒跟上票 03，`changes` 的形狀少了 `enabled`
- 位置：mods/runner/core.js:421-425
- 觸發情境：註解寫 `changes` 是 `[{ file, line, value }]`，但票 03 之後 `main.js` 的 `envChanges()`（main.js:284-295）會送 `enabled`，`applyEnvEdits` 也會讀它（core.js:169-174 的註解有寫）。只看 `saveEnvWindow` 註解的人會以為改啟用狀態不經過這裡。
- 證據：`core.js` 對外 API 都用 JSDoc 描述輸入形狀（例如 `applyEnvEdits`、`readEnvWindow`），RECIPE 的 API 段也以它為準。這一處和實際呼叫不一致。
- 建議修法：改成 `` `changes` `[{ file, line, value, enabled? }]` ``，並註明 `enabled` 省略時維持原狀態。
- 信心：確定
- 處理：已修（本批 commit；JSDoc 補上 `enabled?`）

### 5. 〔輕〕〔規範〕`test/core.test.js` 多 import 了一個沒用到的 `parseEnvFile`
- 位置：test/core.test.js:3
- 觸發情境：編輯器流程的測試刪掉後，import 清單反而加入 `parseEnvFile`，但整個檔案沒有任何地方用它（`parseEnvFile` 的測試都在 `test/env-window.test.js` 和 `test/env-save.test.js`）。repo 沒有 linter，不會自動抓到。
- 證據：在 `test/core.test.js` 搜尋 `parseEnvFile`，只出現在第 3 行。
- 建議修法：從 import 清單移除 `parseEnvFile`。
- 信心：確定
- 處理：已修（本批 commit；移除 test/core.test.js 沒用到的 `parseEnvFile` import）

---

## 查過但沒有列出的項目

- mod 規範：沒有把 `cx` 留著之後再用（`InputState` 的 change 回呼和 `cx.spawn` 都用自己拿到的 `cx`）；`loadEnvWindow` 有 `checking()` 防護；顏色都取自 `theme()`；可點元素都先設 `.id()`；捲動區有 `.id()` 加 `overflow_y_scrollbar()`；模組層只新增純函式 `envKey`。都符合 `~/.config/herdr-app/AGENTS.md`。
- 用語：畫面上的字串（「沒有可修改的變數，用重新設定產生」「下次啟動才生效；正在跑的執行不受影響」「〈標題〉的環境變數檔在外面被改過，沒有儲存」「關閉」）沒有用到 GLOSSARY 的 _Avoid_ 詞。「關閉按鈕」是 spec.md:89 明文寫的。
- ADR 0008：逐行改寫、未啟用用 `# KEY=` 表示、不展開 `$`、拿掉換行、寫入前比對基準文字，和 `parseEnvFile`、`quoteEnvValue`、`applyEnvEdits`、`saveEnvWindow` 的實作一致。編輯器入口已經移除。
- 兩支新測試檔各自定義相同的 `SHARED` 和 `envOf`（各 2 行），量太小，不列。
- 單字母變數名（`t`、`g`、`s`、`v`、`st`）是整個 `main.js` 的既有慣例，不列 Mysterious Name。
- `InputState` 關窗時沒有 `release()`，這是資源與正確性的問題，不屬於 standards 面向，沒有寫進本報告。

## 審查範圍

- base：`main`（merge-base `9f4a6d2`）；head：`env-window`（`3a56dce`）。
- 看過的改動檔案共 9 個：`mods/runner/core.js`、`mods/runner/main.js`、`test/core.test.js`、`test/env-save.test.js`、`test/env-window.test.js`、`test/fake-world.js`、`test/repo-groups.test.js`、`test/repo-path.test.js`、`test/side-list.test.js`（後四個只改了斷言或刪掉舊測試，一併看過）。
- 刻意沒看：`RECIPE.md`、README、`.scratch/` 票檔（呼叫方限定只看 `mods/` 與 `test/`，文件由票 04 處理），以及 spec 和正確性面向。

## 結論

可以 merge。沒有違反明文規範的地方；五條都是判斷題或輕微問題，可以順手修，不擋 merge。

## 需要人決定

- 第 3 條：環境變數視窗要不要在頂端顯示 repo 的顯示名稱？要的話保留 `displayName` prop 並畫出來；不要的話就刪掉。
- 第 1 條：現在就把環境變數視窗拆成獨立模組，還是先維持和輸出視窗相同的寫法？

