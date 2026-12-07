# 09: 初始設定與修改按鈕

**What to build:** 未設定的 repo 在清單只顯示「初始設定」；沒裝個人層 plugin 的 repo 改顯示「請先在這個 repo 跑 `install-plugin.sh`」的提示。已設定的 repo 清單最上方多「重新設定」與「開啟腳本資料夾」。

**Blocked by:** 01、08

**Status:** resolved

- [x] 核心模組判斷 repo 是否已啟用個人層 plugin（讀該 repo 的 Claude Code local 設定），並決定顯示初始設定按鈕、提示或一般清單（核心模組測試）
- [ ] 按「初始設定」或「重新設定」：已有 `runner-setup` 分頁就切過去，沒有就開新分頁跑 `claude`，第一則訊息 `/home:runner-setup`（手動驗收）
- [ ] 按「開啟腳本資料夾」用 Finder 打開這個 repo 的腳本資料夾（手動驗收）
- [ ] 重新設定時正在跑的執行不受影響（手動驗收）
- [x] RECIPE「Done when」補上本票項目

## Answer

**做法**
- core.js 新增純函式：`personalPluginEnabled(settingsText)`（`enabledPlugins["home@home-local"] === true`，null／壞 JSON 為 false）、`entryMode({configured, pluginEnabled})`（回 `setup`／`install-hint`／`list` 與 `reconfigure`、`openFolder`）、`setupAction(space, root)`（已有名為 `runner-setup` 的分頁就 `tab.select`，否則 `tab.new` 帶 `argv:["claude"]`、`task:"/home:runner-setup"`、`folder: root`）；`parseGitPaths` 多回 `mainRoot`（common dir 去掉 `/.git`）；`createRunner` 多 `openScriptDir(ctx)`。
- main.js：重載時讀 `<mainRoot>/.claude/settings.local.json`（主 worktree，linked worktree 沒有這檔）；未設定且有 plugin 只顯示「初始設定」，未設定且沒 plugin 顯示「請先在這個 repo 跑 `install-plugin.sh`」；已設定的清單上方有「重新設定」（需有 plugin）與「開啟腳本資料夾」。
- 開 Finder：`exec("open", [~/.config/runner/<repo>])`。資料夾不存在時不建立、不開，錯誤列顯示「腳本資料夾還不存在：<路徑>」。
- 重新設定只開／切分頁，不碰 hc，所以正在跑的執行不受影響（測試鎖住 list 只讀）。

**與票面不同**：已設定但沒裝 plugin 的 repo，清單照常顯示，只是沒有「重新設定」按鈕（跑不起來），仍有「開啟腳本資料夾」。

**TDD**：已載入 `mattpocock-skills:tdd`。第一次失敗：`SyntaxError: ... does not provide an export named 'entryMode'`。突變測試由主 session 於整批 merge 後執行，本票跳過。
**驗證**：`node --test` 52 通過、0 失敗；`herdr-app check mods/runner` 通過。

**未完成**：畫面與按鈕行為待使用者在 Herdr 手動驗收（未安裝 mod；步驟見 RECIPE「Ticket 09」）：初始設定開分頁、再按切回、提示文字、重新設定／開啟腳本資料夾、執行中重新設定不受影響。
