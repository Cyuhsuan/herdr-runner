# 02: my-tabs Runner 按鈕

**What to build:** 在 herdr-beacon repo 的 my-tabs 分頁列，報工時按鈕右邊加一顆 Runner 按鈕，旁邊顯示所有 repo 運作中執行的總數，點下去打開 runner 的彈出清單。已安裝的 my-tabs 有報工時按鈕而 repo 版沒有，先把它同步回 repo。規格見 runner repo 的 `.scratch/runner/spec.md`。

**Blocked by:** 01、04

**Status:** resolved

- [x] 在 herdr-beacon 開分支，先把已安裝版本才有的報工時按鈕與其圖示同步回 repo，和已安裝版本比對後沒有其他落差
- [ ] 報工時右邊加 Runner 按鈕，play 圖示，顏色取自 `theme()`（手動驗收）
- [ ] 有運作中的執行時，按鈕旁顯示總數（取自 runner 核心模組提供的總數）；沒有時不顯示（手動驗收）
- [ ] 點按鈕打開 runner 的彈出清單（手動驗收）
- [x] 安裝到 `~/.config/herdr-app/mods/` 前先備份已安裝的 my-tabs，回報備份路徑

## Comments

- 2026-12-07 決定：mod 只能 import 自己資料夾內的檔案，my-tabs 無法使用 runner 核心模組。總數改由 my-tabs 自己算：把「從 hc 終端機列表算運作中總數」的小函式複製一份到 my-tabs，跟著 `terminals()` 更新重算；判斷規則改動時兩邊一起改。

- 2026-12-07 決定（Q3）：照票，報工時與 Runner 兩顆按鈕都進 herdr-beacon；README 的「少了一顆按鈕」段改成「個人工具」說明，runner 列為尚未公開的搭配 mod。

## Answer

由主 session 直接實作（ticket-implementer 的 worktree 隔離在 runner repo，無法操作 herdr-beacon）。

- 分支：herdr-beacon `feat/my-tabs-runner`（worktree `personal/herdr-beacon-wt-runner`），commit `658cd40`（同步報工時按鈕與 `timesheet.svg`）、`023a646`（Runner 按鈕）。未 push。
- 同步：已安裝版和 repo 版比對後，除了 Herdr 自動產生的 `gpui-kit.d.ts`、`jsconfig.json` 和兩份 `main.js.bak-*` 備份，沒有其他落差。
- Runner 按鈕：放在報工時右邊，`play.svg` 圖示，底色取 `theme().ansi4`；總數用從 runner `core.js` 複製來的 `isRunnerRunning`／`runnerRunningCount`，直接算 `terminals()`，沒有運作中的執行時不顯示數字；點擊 `run("mod.open", { name: "runner" })`，開 runner 的 `mod.json` 定義的 popup。
- 文件：README（中英文）、RECIPE（含 Done when 一條）、NOTICE 都已更新。
- `herdr-app check mods/my-tabs` 通過。畫面三項待使用者在 Herdr 手動驗收；`terminals()` 是否帶 `labels` 與 `foreground.pid` 也在那時確認（探索筆記查到 d.ts 說會帶，但沒有在 App 裡實測）。
- 安裝與備份：2026-12-07 使用者同意後安裝。原本的 my-tabs 整個資料夾備份在 `~/.config/herdr-app/backups/my-tabs-20261207-before-runner`；從 `feat/my-tabs-runner` 匯出 `mods/my-tabs`、從 `feat/runner` 匯出 `mods/runner` 覆蓋安裝（保留 Herdr 自動產生的檔案和舊的 `.bak`）。兩個 mod 安裝後 `herdr-app check` 都通過，`herdr-app status` 沒有錯誤。
