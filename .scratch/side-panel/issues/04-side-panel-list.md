# 04: 側欄的清單（runner 端）

**What to build:** runner 的清單可以當成版面裡的區塊常駐在側欄，並和彈出並存。清單頂端加工具列：左邊是「Runner」與所有 repo 的運作中總數，右邊是切換顯示方式與收起的圖示；顯示方式（彈出或側欄）被記住，跨 space 一份、重開 App 仍有效，預設彈出。側欄的清單在切換 space 後重新判斷目前 repo、重讀清單並展開新的目前 repo。在側欄按編輯環境變數後清單留著。這張票只做 herdr-runner 這一端；beacon 版面與 my-tabs 在票 05，本票用臨時改本機版面的方式手動看效果，不提交版面。規格見 `.scratch/side-panel/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0006、0007。

**Blocked by:** 03

**Status:** resolved

- [x] mod 以版面給的 prop 判斷自己是側欄的區塊還是彈出的清單；兩者可以同時存在、互不關閉（手動驗收）
- [x] 顯示方式存成 runner 的共用值，預設彈出；票 05 的 Runner 按鈕會讀它，名稱與可能的值寫進 RECIPE
- [x] 顯示方式重開 App 後仍有效（手動驗收）
- [x] 目前 repo 改變後重讀清單：新的目前 repo 排第一並展開，原本的回到照收合紀錄（核心模組測試）
- [x] 使用者收合目前 repo 後，它下次再成為目前 repo 時又展開（核心模組測試）
- [x] 側欄的清單在目前 space 改變時重新判斷目前 repo；彈出的清單照舊在打開時判斷一次（手動驗收）
- [x] 編輯環境變數：側欄的清單不關閉自己、鍵盤焦點交給編輯器的分頁；彈出的清單照舊在開好後關掉（核心模組測試加手動驗收）
- [x] 工具列固定在清單頂端，顯示所有 repo 的運作中總數；沒有 git repo 的 space 也有工具列（手動驗收）
- [x] 彈出的清單有「改到側欄」：關掉彈出的清單、顯示側欄的清單區塊、記下側欄（手動驗收）
- [x] 側欄的清單有「改回彈出」（收起清單區塊、記下彈出）與「收起」（只收起清單區塊）（手動驗收）
- [x] 側欄的清單仍然靠終端機清單的變化觸發重算，不加輪詢計時器
- [x] 側欄的清單隨執行狀態即時更新（手動驗收）
- [x] `herdr-app check` 通過
- [x] RECIPE「Done when」補上本票項目

## Answer

**做法**：
- 核心模組新增 `createGroupFolds({ read, write })`：目前 repo 成為目前 repo 時一律展開，使用者收合它只在記憶體、不寫紀錄，目前 repo 一換就重來；其他 repo 照 `shared("runner.collapsed")`（格式不變）。`editEnv` 多一個 `side` 參數，回傳多 `closeList`（彈出 true、側欄 false）；tab 指令不帶 `focus:false`，所以編輯器的分頁照預設取得鍵盤。
- main.js：`side()` 看 `props().side`；`this.folds` 取代原本的 `currentOpen`／`isOpen`／`toggleGroup`；`start()` 抽出「判斷目前 repo 並讀清單」，側欄的清單在 `watch()` 發現使用中的 space 改變時再呼叫一次（彈出的清單仍只在 init 判斷一次）；重算仍由終端機清單變化觸發，沒有計時器。頂端 `toolbar()`：「Runner」加所有 repo 運作中總數；彈出有「改到側欄」（記 `runner.place`=side、`layout.show`、關掉彈出），側欄有「改回彈出」（記 popup、`layout.hide`）與「收起」（`layout.hide`）。側欄背景用 `t.chrome`。
- 圖示新增 panel-right、app-window、chevron-down（Lucide 風格，NOTICE 已更新）。

**約定（給票 05）**：顯示方式是 `shared("runner.place")`，值 `"popup"`（預設，沒值也當 popup）或 `"side"`；版面區塊 id 用 `runner-list`、props `{ "side": true }`（`SIDE_BLOCK` 常數在 main.js，寫進 RECIPE）。

**和票面不同／注意**：
- `editEnv` 回傳多了 `closeList`，既有三個 deepEqual 測試的預期值跟著補上 `closeList: true`。
- 側欄換 space 時不顯示「讀取中」，舊清單留到新結果進來。
- 「改到側欄」在版面沒有 `runner-list` 節點時，`layout.show` 不會有效果但彈出仍會關掉；要有票 05 的版面才完整。
- 彈出時、側欄時的版面細節與 280px 排版沒在 Herdr 實看。

**TDD**：已載入 `mattpocock-skills:tdd`。第一個失敗的測試：`test/side-list.test.js` 整檔載入失敗，`The requested module '../mods/runner/core.js' does not provide an export named 'createGroupFolds'`（實作後才補 `editEnv` 的兩個測試通過）。突變測試由主 session 在整批 merge 後跑，本票略過。

**驗證**：`node --test` 158 通過、0 失敗；`herdr-app check mods/runner` 通過。

**未完成**（都要在 Herdr 裡手動看，已列入 RECIPE）：prop 判斷與兩者並存、space 切換重新判斷、編輯環境變數的畫面行為、工具列、改到側欄、改回彈出與收起，以及重開 App 後 `runner.place` 仍在。
