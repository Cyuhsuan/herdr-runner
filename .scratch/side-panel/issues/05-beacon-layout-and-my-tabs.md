# 05: beacon 版面與 my-tabs 的側欄規則

**What to build:** 在 herdr-beacon 把右欄改成上下兩段：上段是原本放 Files、Changes、Git Graph 的 stack，下段是 runner 的清單區塊（預設收起）。兩段按比例分高度（預設 1:1、各自最小 160px），邊界可拖。my-tabs 改成：切換 space 只還原那個 space 的上段、不碰清單；Files、Changes、Graph 按鈕只切上段；右欄整欄只在兩段都收起時才收起；Runner 按鈕依 runner 記下的顯示方式，側欄時顯示或收起清單區塊，彈出時打開彈出的清單。**在 herdr-beacon repo 做**，從它的 `main` 開功能分支（主 session 會先把 `feat/my-tabs-runner` 合併進 `main`）；不要改本機安裝版，安裝在票 07。規格見 `.scratch/side-panel/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0006、0007。（這三份都在 herdr-runner repo）

**Blocked by:** 04

**Status:** resolved

herdr-beacon 沒有自動測試，規格決定這次不新增 seam；以下除標明者外都是手動驗收場景，寫進 herdr-beacon RECIPE 的「Done when」。

- [x] 版面右欄有上下兩個子節點：上段的 stack 與下段的 runner 清單區塊（帶表示「在側欄」的 prop），清單區塊預設收起；兩段用按比例分配的高度，預設 1:1、最小 160px；右欄寬度設定不變
- [x] repo 的版面不收 `nvim-remote` link handler
- [x] 切換 space：上段照那個 space 的紀錄還原（顯示、收起、選中哪個面板），清單區塊不變；清單顯示中時右欄不會被收掉
- [x] 每個 space 的紀錄只代表上段的狀態；舊紀錄裡代表「整欄收起」的值讀成「上段收起」，不必轉換
- [x] Files、Changes、Graph 按鈕只切上段；「開著」的樣子看上段本身，不看整欄
- [x] 上段與清單區塊只要有一段顯示，右欄就顯示；兩段都收起，右欄才收起
- [x] Runner 按鈕：顯示方式是側欄時切換清單區塊的顯示，是彈出時打開彈出的清單；清單區塊顯示中時按鈕用較深的底色；運作中數量照舊
- [x] README 與 RECIPE 的「需要先裝的 mod」加上 runner
- [x] `herdr-app check` 通過
- [x] RECIPE「Done when」列出以上場景，並加上兩條待票 07 實測：拖曳後的比例在重開 App 後還在；一段收起時另一段佔滿整欄

## Answer

Status: resolved

由主 session 實作（實作代理只能在 herdr-runner 的 worktree 跑 git，和票 06 相同）。

做法：herdr-beacon 的分支 `feat/runner-side-panel`（從 `main` 開；`feat/my-tabs-runner` 的 commit 先前已在 `main` 上，不必再合併），commit 見該分支 tip，沒有 push、沒有改本機安裝版。

- 版面：`panel` 欄多一個子節點 `runner-list`（`runner {side: true}`，weight 1、min 160、預設 hidden），`panel-body` 補上 weight 1、min 160。區塊 id 與 prop 照票 04 的約定。`link_handlers` 沒動，不含 `nvim-remote`。
- my-tabs：
  - 上段開著＝右欄顯示且 `panel-body` 沒收起；清單開著＝右欄顯示且 `runner-list` 沒收起。
  - Files、Changes、Graph 與切 space 的還原都只動上段：開是選面板、顯示 `panel-body`，右欄收著時再顯示右欄；關是清單開著時只收 `panel-body`，否則收右欄。
  - Runner 按鈕讀 `shared("runner.place")`：`"side"` 且版面有 `runner-list` 時切換清單區塊（顯示中底色 82%），否則照舊 `mod.open`。
  - runner 自己的「改到側欄」「改回彈出」「收起」只動 `runner-list`，右欄由 my-tabs 在重畫時跟上：右欄收著而清單區塊顯示 → 收起上段、顯示右欄；右欄顯示而兩段都收起 → 收起右欄。為此 my-tabs 維持一條規則：右欄收著時清單區塊一定是收起的。
  - 每個 space 的紀錄格式不變，`null` 讀成上段收起。
- README（中英）與 RECIPE：依賴表、版面樹、側欄說明、`runner.place`、Done when。

驗證：
- `herdr-app check mods/my-tabs` 通過；版面 JSON 可解析。
- herdr-beacon 沒有自動測試（規格決定不新增 seam）。未打勾的五項都要在 Herdr 裡實看，連同「拖曳後的比例重開仍在」「一段收起時另一段佔滿整欄」留給票 07。

與票面不同：
- 版面沒有 `runner-list` 區塊時，Runner 按鈕退回打開彈出的清單（票面沒寫，讓沒換版面的人不會按了沒反應）。
- 右欄收起時「上段收起」不另外寫進版面（只收右欄），和改動前的行為一致。
