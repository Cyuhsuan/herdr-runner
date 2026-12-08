# 01: 環境變數視窗（唯讀）

**What to build:** 「⋯」裡的「編輯環境變數」改成打開環境變數視窗：一個對話視窗（比照輸出視窗）列出這個 repo 所有環境變數檔裡的變數，repo 共用的一段在最上面，接著每條指令各一段。每個變數顯示名稱、去掉引號的值、是否啟用，以及初始設定寫在它上方的說明註解。這張票的視窗只能看，不能改（改值在票 02，啟用與關掉在票 03）。所有已設定的 repo 群組都有這個入口。原本用編輯器開檔的流程整個移除。在 herdr-runner 做。規格見 `.scratch/env-window/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0004、0008。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 讀檔：`KEY=VALUE` 認成變數；`#` 後面接合法變數名再接 `=` 的註解行認成未啟用的變數（核心模組測試）
- [x] 讀檔：沒有引號、單引號、雙引號（裡面沒有 `$`、反引號、反斜線）三種寫法都讀成去掉引號的字面值（核心模組測試）
- [x] 讀檔：`export` 開頭、值裡有 `$` 或反引號、值後面還接著別的東西、`source` 等認不出來的行不出現在結果裡（核心模組測試）
- [x] 說明註解：緊接在變數上方的連續註解行歸給它，遇空行或其他行就停，不含被認成未啟用變數的行，去掉開頭的 `#` 與一個空白（核心模組測試）
- [x] 同一個檔裡同名的變數各自成列，照檔案順序（核心模組測試）
- [x] 段落：repo 共用的在前、標題是「〈顯示名稱〉共用」；指令各一段、標題是指令名稱、順序同清單上的指令順序（核心模組測試）
- [x] 檔案不存在或沒有任何變數（含未啟用的）的段落不列；全部沒有時回傳空的結果（核心模組測試）
- [x] 群組可做的操作：目前 repo 與其他已設定的 repo 都有 `editEnv`；有執行在跑但未設定的 repo 沒有；repo 路徑失效的群組照樣有（核心模組測試）
- [x] 移除用編輯器開檔的流程、`runner-env` 分頁、找 `$EDITOR`／nvim 的邏輯、repo 層檔案不存在時寫範本的行為與那份範本；只為它們存在的測試（`test/core.test.js`、`test/side-list.test.js`）刪掉或改寫
- [x] 按「編輯環境變數」打開環境變數視窗，清單不關閉自己，彈出與側欄相同（手動驗收）。使用者 2026-12-08 在 Herdr 驗收通過
- [x] 視窗畫面：段落與標題、每個變數一列、說明註解字較小較淡、固定一行「下次啟動才生效；正在跑的執行不受影響」、內容超過高度可以捲動（手動驗收）。使用者 2026-12-08 在 Herdr 驗收通過（捲動沒有列進驗收清單，未驗）
- [ ] 整個 repo 都沒有變數時顯示「沒有可修改的變數，用重新設定產生」與關閉按鈕（手動驗收）
- [x] 視窗不建立新的環境變數檔
- [x] RECIPE「Done when」補上本票項目

## Answer

**做法**
- `mods/runner/core.js`：新增純函式 `parseEnvFile(text)`，回傳 `{ name, value, enabled, comment, line, raw }[]`（`line` 是 `split("\n")` 的 0 起算索引、`raw` 是原始行，票 02、03 可直接照行號改寫）。值只認三種字面寫法（裸值不含空白、引號、`$`、反引號、反斜線與 shell 語法字元；整個單引號；整個雙引號且不含 `$`、反引號、反斜線），其餘行都不出現。新增 `createRunner().readEnvWindow(repo)`，回 `{ sections: [{ title, file, text, variables }] }`，`text` 是讀到的原文（儲存比對基準）；只讀、不建檔。
- `editEnv` 動作：已設定的其他 repo 改為 `names.length > 0`（目前 repo 原本就是 configured）；未設定但在跑的沒有。
- 移除：`editEnv` 函式、`runner-env` 分頁、`$EDITOR`／nvim 查找、`ENV_TEMPLATE`、`SHELLS`、`LOGIN_*`、`EDITOR_SCRIPT`，以及 `test/core.test.js` 裡編輯器相關測試、`test/side-list.test.js` 的兩個 editEnv 測試、`test/fake-world.js` 的 login 查找。
- `mods/runner/main.js`：「編輯環境變數」改呼叫 `openOverlay({ props: { view: "env", repo, displayName } })`，目前 repo 與其他 repo 的「⋯」都有；清單不關閉。視窗自己讀檔，唯讀顯示（啟用狀態文字、名稱、值、較小較淡的說明、固定一行說明、可捲動、空狀態訊息與關閉按鈕）。
- RECIPE 更新 API 描述並加入本票 Done when。

**TDD**：載入了 `mattpocock-skills:tdd`。第一個失敗：`test/env-window.test.js` 整檔載入失敗，`SyntaxError: The requested module '../mods/runner/core.js' does not provide an export named 'parseEnvFile'`。
**驗證**：`node --test test/*.test.js` 157 通過、0 失敗；`herdr-app check mods/runner` 通過。突變測試留給主 session。

**和票面不同**：新測試放新檔 `test/env-window.test.js`（沿用 `fake-world.js`），沒塞進 `core.test.js`；仍在 core 的 seam。READMEs 沒動（票 04）。

**未完成**：三個手動驗收項（打開視窗與清單不關閉、視窗畫面、空狀態）在 worktree 內做不了，留給票 04 在 Herdr 手動驗收。

**給後續票**：
- 票 02 寫回用 `variables[].line`／`raw` 與 section 的 `text`、`file`（`writeText(file, new, text)` 即為比對基準）；`parseEnvFile` 尚未提供加引號與改寫函式。
- 票 03 的勾選框要把 `envRow` 的「啟用／未啟用」文字換掉。
- 說明註解多行目前用 `\n` 合成一個 div。
- README／README.zh-TW 第 196 行仍描述編輯器分頁，票 04 需改。

## Answer（手動驗收）

- 2026-12-08 安裝後使用者在 Herdr 驗收：打開視窗（彈出、側欄、其他 repo 群組）與視窗畫面通過。
- 未驗：內容超過高度時的捲動、整個 repo 都沒有變數時的訊息，沒有列進這次的驗收清單，維持未勾。
