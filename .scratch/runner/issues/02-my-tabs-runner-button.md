# 02: my-tabs Runner 按鈕

**What to build:** 在 herdr-beacon repo 的 my-tabs 分頁列，報工時按鈕右邊加一顆 Runner 按鈕，旁邊顯示所有 repo 運作中執行的總數，點下去打開 runner 的彈出清單。已安裝的 my-tabs 有報工時按鈕而 repo 版沒有，先把它同步回 repo。規格見 runner repo 的 `.scratch/runner/spec.md`。

**Blocked by:** 01、04

**Status:** ready-for-agent

- [ ] 在 herdr-beacon 開分支，先把已安裝版本才有的報工時按鈕與其圖示同步回 repo，和已安裝版本比對後沒有其他落差
- [ ] 報工時右邊加 Runner 按鈕，play 圖示，顏色取自 `theme()`（手動驗收）
- [ ] 有運作中的執行時，按鈕旁顯示總數（取自 runner 核心模組提供的總數）；沒有時不顯示（手動驗收）
- [ ] 點按鈕打開 runner 的彈出清單（手動驗收）
- [ ] 安裝到 `~/.config/herdr-app/mods/` 前先備份已安裝的 my-tabs，回報備份路徑
