# 05: beacon 版面與 my-tabs 的側欄規則

**What to build:** 在 herdr-beacon 把右欄改成上下兩段：上段是原本放 Files、Changes、Git Graph 的 stack，下段是 runner 的清單區塊（預設收起）。兩段按比例分高度（預設 1:1、各自最小 160px），邊界可拖。my-tabs 改成：切換 space 只還原那個 space 的上段、不碰清單；Files、Changes、Graph 按鈕只切上段；右欄整欄只在兩段都收起時才收起；Runner 按鈕依 runner 記下的顯示方式，側欄時顯示或收起清單區塊，彈出時打開彈出的清單。**在 herdr-beacon repo 做**，從它的 `main` 開功能分支（主 session 會先把 `feat/my-tabs-runner` 合併進 `main`）；不要改本機安裝版，安裝在票 07。規格見 `.scratch/side-panel/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0006、0007。（這三份都在 herdr-runner repo）

**Blocked by:** 04

**Status:** ready-for-agent

herdr-beacon 沒有自動測試，規格決定這次不新增 seam；以下除標明者外都是手動驗收場景，寫進 herdr-beacon RECIPE 的「Done when」。

- [ ] 版面右欄有上下兩個子節點：上段的 stack 與下段的 runner 清單區塊（帶表示「在側欄」的 prop），清單區塊預設收起；兩段用按比例分配的高度，預設 1:1、最小 160px；右欄寬度設定不變
- [ ] repo 的版面不收 `nvim-remote` link handler
- [ ] 切換 space：上段照那個 space 的紀錄還原（顯示、收起、選中哪個面板），清單區塊不變；清單顯示中時右欄不會被收掉
- [ ] 每個 space 的紀錄只代表上段的狀態；舊紀錄裡代表「整欄收起」的值讀成「上段收起」，不必轉換
- [ ] Files、Changes、Graph 按鈕只切上段；「開著」的樣子看上段本身，不看整欄
- [ ] 上段與清單區塊只要有一段顯示，右欄就顯示；兩段都收起，右欄才收起
- [ ] Runner 按鈕：顯示方式是側欄時切換清單區塊的顯示，是彈出時打開彈出的清單；清單區塊顯示中時按鈕用較深的底色；運作中數量照舊
- [ ] README 與 RECIPE 的「需要先裝的 mod」加上 runner
- [ ] `herdr-app check` 通過
- [ ] RECIPE「Done when」列出以上場景，並加上兩條待票 07 實測：拖曳後的比例在重開 App 後還在；一段收起時另一段佔滿整欄
