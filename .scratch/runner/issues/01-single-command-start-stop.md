# 01: 單條指令啟停與狀態

**What to build:** 建立 mod 的骨架與 runner 核心模組。使用者在腳本資料夾手寫一組指令後，打開 runner 的彈出清單就能看到目前 space 所屬 repo 的指令，逐條啟動、停止，並看到每條指令的狀態。這張票打通「腳本資料夾 → 背景終端機 → 狀態 → 清單」的完整路徑。規格見 `.scratch/runner/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0003。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] repo 照 herdr-* 慣例建立骨架：mod 名稱 `runner`、RECIPE（含「Done when」清單，之後各票逐條補上）、`test/` 用 `node --test`、`.gitignore` 排除型別宣告與 jsconfig；`herdr-app check` 通過，`checking()` 時不做副作用
- [ ] 核心模組不 import Herdr 執行環境與 `node:*`，hc、exec、檔案讀取由注入的介面傳入
- [ ] 以主 worktree 資料夾名找到腳本資料夾，列出指令並依資料夾名稱排序；沒有腳本資料夾或沒有任何指令時狀態為「未設定」（核心模組測試）
- [ ] 啟動：以 `bash start.sh` 開 `hc run --bg --no-parent --no-notify` 背景終端機，`--cwd` 為目前 worktree 根目錄，帶 `runner.repo`、`runner.command`、`runner.root`、`runner.pid` 標籤，不加 Herdr 的 space／分頁標籤（核心模組測試）
- [ ] 啟動前清掉同一條指令（同一個 worktree）上一筆已結束的紀錄；運作中的指令不能再啟動（核心模組測試）
- [ ] 停止流程：先加 `runner.stopping=1` 標籤 → 跑停止腳本（帶 `RUNNER_TERMINAL`、`RUNNER_PID`、`RUNNER_ROOT`、`RUNNER_REPO`、`RUNNER_COMMAND`，最多 30 秒）→ 等 5 秒仍在就 Ctrl-C → 10 秒內沒停就 kill（核心模組測試）
- [ ] 狀態判定：運作中、已停止（有 `runner.stopping`，含結束碼 130）、意外結束（沒有 `runner.stopping`，附結束碼）（核心模組測試）
- [ ] 彈出清單：最上方 repo 名稱，每條指令一列顯示名稱、狀態、啟動或停止按鈕；狀態由 `terminals()` 的更新觸發重算，資料以 `hc ls --all --label` 為準（手動驗收，用 `herdr-app` 指令直接開彈出視窗，不加命令面板項目）
- [ ] 顏色只取自 `theme()`
