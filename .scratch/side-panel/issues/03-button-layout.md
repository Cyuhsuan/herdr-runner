# 03: 按鈕排版

**What to build:** 清單的按鈕改成圖示加 tooltip，分出常用與少用：指令列只留狀態點、名稱、worktree 資料夾名、短的狀態文字、看輸出與啟動或停止兩顆圖示；全部啟動、全部停止是群組標題右側的圖示；重新設定、開啟腳本資料夾、編輯環境變數收進標題的「⋯」，按了在標題下方展開一排。清單主體可以捲動，在 280px 寬也排得下。彈出的寬度不變。在 herdr-runner 做。規格見 `.scratch/side-panel/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0006、0007。

**Blocked by:** 02

**Status:** resolved

- [x] 全部啟動、全部停止何時不可用由清單內容決定：沒有可啟動的指令時全部啟動不可用，沒有運作中的執行時全部停止不可用；未設定的目前 repo 沒有這兩個操作（核心模組測試）
- [x] 圖示（SVG）放在 runner 自己的資料夾，不引用其他 mod 的檔案；來源授權記在 NOTICE
- [x] 每顆圖示按鈕都有 tooltip；全部啟動、全部停止的 tooltip 寫明範圍：目前 repo 是「這個 worktree」，其他 repo 的全部啟動是「主 worktree」、全部停止是「所有 worktree」（手動驗收）
- [x] 群組標題右側是全部啟動、全部停止、「⋯」，按它們不觸發收合；不可用時半透明、不可按；不跳確認（手動驗收）
- [x] 「⋯」按了在群組標題下方展開一排文字按鈕，再按一次或選了一項就收起，展開狀態不保存；目前 repo 是重新設定、開啟腳本資料夾、編輯環境變數，其他 repo 只有開啟腳本資料夾（手動驗收）
- [ ] 指令列：看輸出在沒有執行可看時不顯示；意外結束的狀態文字不帶結束碼，結束碼在 tooltip；worktree 只顯示資料夾名，完整路徑在 tooltip（手動驗收）（未列入 2026-12-08 的驗收清單，尚未在 Herdr 實看）
- [ ] 衝突列是「在〈資料夾名〉跑」加一顆切換圖示，tooltip 是「停止那邊、改啟動這邊」（手動驗收）（未列入 2026-12-08 的驗收清單，尚未在 Herdr 實看）
- [x] 清單主體可以垂直捲動（手動驗收）
- [x] 清單在 280px 寬不破版；狀態的顏色與用字沿用既有的（手動驗收，本票可先把彈出暫時調窄來看，側欄在票 04、05）
- [x] `herdr-app check` 通過
- [x] RECIPE「Done when」補上本票項目

## Answer

**做法**：核心模組每個群組多一個 `bulk: { start, stop }`：目前 repo 的全部啟動看這個 worktree 有沒有可啟動的指令、全部停止看這個 worktree 有沒有運作中的列，未設定的 repo 兩者皆 false；其他 repo 的全部啟動需要可用 root 加至少一條可啟動，全部停止涵蓋任何 worktree 的執行。`actions` 的形狀不變。main.js 排版重寫：`iconButton`（24px、tooltip、不可用時半透明且不吃點擊，mouse-down 停止冒泡）；指令列是狀態點、名稱、worktree 資料夾名（tooltip 完整路徑）、短狀態（意外結束的結束碼在 tooltip）、看輸出圖示、啟動或停止圖示；群組標題的收合區和右側按鈕（全部啟動、全部停止、「⋯」）是兄弟節點，所以按它們不會收合；「⋯」展開狀態是 `this.menuOpen`，不保存，按選項或再按一次收起；衝突列是「在〈資料夾名〉跑」加切換圖示；清單主體包在 `overflow_y_scrollbar` 的容器裡。圖示放 `mods/runner/icons/`（play、square、terminal、ellipsis、refresh、panel-right、app-window、chevron-down，取自 Lucide、stroke-width 改成 1.75，只有 square 照它的風格自己畫；授權檔複製自 git-graph 的 LICENSE-Lucide.txt），來源記在 `mods/runner/NOTICE`。

**和票面不同／注意**：
- 圖示取自 Lucide（refresh、panel-right、terminal 與 git-graph 的檔案逐位元組相同，其餘路徑同 Lucide、stroke-width 改成 1.75；只有 square 照風格自己畫），複製進 `mods/runner/icons/`，沒有引用其他 mod 的檔案。
- 其他 repo 若沒有指令只有運作中執行（未設定），標題仍顯示兩顆圖示（全部啟動不可用）；目前 repo 未設定才完全不顯示。
- 重新設定、開啟腳本資料夾、編輯環境變數從編輯列移進「⋯」；初始設定的入口仍在目前 repo 群組的內容裡。
- 全部啟動／停止忙碌時兩顆都半透明，不再顯示「…」。
- 圖示、tooltip、捲動等畫面項目沒在 Herdr 實際看過，已列入 RECIPE，驗收項維持未勾。

**TDD**：已載入 `mattpocock-skills:tdd`。第一個失敗的測試：`current repo: 全部啟動 needs a startable command, 全部停止 a running one in this worktree`（`test/repo-groups.test.js`），失敗是群組沒有 `bulk`（4 個新測試先紅）。突變測試由主 session 在整批 merge 後跑，本票略過。

**驗證**：`node --test test/*.test.js` 151 通過、0 失敗；`herdr-app check mods/runner` 通過。

**未完成**：
- 手動驗收項目（tooltip、群組標題按鈕、「⋯」、指令列、衝突列、捲動、280px）要在 Herdr 裡看，已列入 RECIPE。
