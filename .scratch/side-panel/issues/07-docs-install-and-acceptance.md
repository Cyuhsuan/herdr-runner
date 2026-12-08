# 07: 文件、安裝與整體驗收

**What to build:** 更新 herdr-runner 的 README（中英）、RECIPE 與 preview，反映側欄、從任何 space 操作與新的按鈕排版；備份本機安裝版後安裝 herdr-runner 與 herdr-beacon 的新版（beacon 版面只換右欄那一段，保留本機的 link handlers）；在 Herdr 裡照兩個 repo RECIPE 的「Done when」逐條驗收。主 session 負責文件、備份、安裝與列出驗收清單，使用者在 Herdr 裡逐條看。規格見 `.scratch/side-panel/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0006、0007。

**Blocked by:** 05、06

**Status:** resolved

- [ ] herdr-runner 的 README（中英）、RECIPE、preview 已更新（README、RECIPE 已更新，preview 待安裝後截圖）
- [x] 安裝前已備份本機的 runner mod、my-tabs 與 beacon 版面
- [x] 已安裝新版；本機 beacon 版面的 link handlers 保留
- [x] 票 01～05 標為手動驗收的項目逐條通過
- [x] 實測：一段收起時另一段佔滿整欄；做不到時回報使用者，不自行改成別的版面
- [x] 實測：拖曳兩段邊界後的比例在重開 App 後還在
- [x] 實測：切換 space 後清單留著、目前 repo 跟著換、上段照那個 space 的紀錄還原
- [x] 實測：在別的 space 對另一個 repo 全部啟動、全部停止
- [x] 實測：既有的兩個已設定 repo 在各自的 space 打開一次清單後補上了 `root`
- [x] 票 06：拿一個已設定的 repo 實際跑一次重新設定，確認寫了 `root`
- [x] 前幾份規格留下的待驗證：從彈出的清單開分頁時清單會不會擋在上面

## Answer（文件部分）

只做了文件，備份、安裝與 Herdr 內驗收仍待主 session 與使用者；Status 維持 ready-for-human。

- README.md、README.zh-TW.md：簡介改成兩種顯示方式與所有已設定的 repo；新增「側欄」小節（區塊 `runner-list`、props `{ "side": true }`、`shared("runner.place")`、與 herdr-beacon 版面和 my-tabs Runner 按鈕的搭配）；腳本資料夾加 `root` 檔與「repo 路徑」小節；「使用」改寫成工具列、群組排序、圖示加 tooltip 的按鈕排版、從任何 space 操作、衝突列、側欄裡的編輯環境變數。
- RECIPE.md：「What you see」整段重寫、「Built from」加側欄區塊、顯示方式、repo 路徑、圖示，其餘 popup 字樣改為 list；「Done when」各票小節保留，只在與最終行為矛盾的幾行（重新設定與開啟腳本資料夾的位置、其他 repo 只列運作中、目前 repo 每次打開都展開、編輯環境變數所在的列）加註；末尾加本票小節。
- preview.png 沒動，目前還是舊排版，要安裝後截圖。
- 驗證：`node --test` 162 通過、0 失敗；`herdr-app check mods/runner` 通過。

## Answer（安裝與驗收）

- 備份：`~/.config/herdr-app-backups/20261208-side-panel/`（runner mod、my-tabs、beacon 版面與它的點選紀錄）。安裝前比對過，安裝版與兩個 repo 的 `main` 相同。
- 安裝：runner mod 與 my-tabs 換成 `feat/side-panel`、herdr-beacon `feat/runner-side-panel` 的版本；本機 beacon 版面只在右欄加上 `runner-list` 區塊與 `panel-body` 的比例設定，`link_handlers`（含 `nvim-remote`）保留。兩個 mod 的 `herdr-app check` 通過，`herdr-app status` 沒有錯誤。
- 個人層的票 06 已 fast-forward 進個人層 `main`（`723109d`）。
- 驗收：2026-12-08 主 session 列出 19 項（彈出的清單與排版 5 項、從別的 space 操作 3 項、側欄 7 項、審查修掉的兩個問題 2 項、舊的待驗證 1 項、重新設定寫 `root` 1 項），使用者在 Herdr 裡看過後回報全部通過，包含「一段收起時另一段佔滿整欄」。
- 未涵蓋：票 02 的路徑失效提示、票 03 的指令列細節（意外結束的 tooltip）與衝突列，沒有列進那 19 項，維持未勾。
- `preview.png`：使用者決定這次不更新，之後再補；第一項因此維持未勾。
- 未涵蓋的三項：使用者決定維持未勾，不擋合併。
