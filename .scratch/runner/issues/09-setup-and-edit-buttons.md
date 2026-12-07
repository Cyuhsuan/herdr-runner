# 09: 初始設定與修改按鈕

**What to build:** 未設定的 repo 在清單只顯示「初始設定」；沒裝個人層 plugin 的 repo 改顯示「請先在這個 repo 跑 `install-plugin.sh`」的提示。已設定的 repo 清單最上方多「重新設定」與「開啟腳本資料夾」。

**Blocked by:** 01、08

**Status:** ready-for-agent

- [ ] 核心模組判斷 repo 是否已啟用個人層 plugin（讀該 repo 的 Claude Code local 設定），並決定顯示初始設定按鈕、提示或一般清單（核心模組測試）
- [ ] 按「初始設定」或「重新設定」：已有 `runner-setup` 分頁就切過去，沒有就開新分頁跑 `claude`，第一則訊息 `/home:runner-setup`（手動驗收）
- [ ] 按「開啟腳本資料夾」用 Finder 打開這個 repo 的腳本資料夾（手動驗收）
- [ ] 重新設定時正在跑的執行不受影響（手動驗收）
- [ ] RECIPE「Done when」補上本票項目
