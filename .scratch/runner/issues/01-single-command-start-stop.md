# 01: 單條指令啟停與狀態

**What to build:** 建立 mod 的骨架與 runner 核心模組。使用者在腳本資料夾手寫一組指令後，打開 runner 的彈出清單就能看到目前 space 所屬 repo 的指令，逐條啟動、停止，並看到每條指令的狀態。這張票打通「腳本資料夾 → 背景終端機 → 狀態 → 清單」的完整路徑。規格見 `.scratch/runner/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0003。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] repo 照 herdr-* 慣例建立骨架：mod 名稱 `runner`、RECIPE（含「Done when」清單，之後各票逐條補上）、`test/` 用 `node --test`、`.gitignore` 排除型別宣告與 jsconfig；`herdr-app check` 通過，`checking()` 時不做副作用
- [x] 核心模組不 import Herdr 執行環境與 `node:*`，hc、exec、檔案讀取由注入的介面傳入
- [x] 以主 worktree 資料夾名找到腳本資料夾，列出指令並依資料夾名稱排序；沒有腳本資料夾或沒有任何指令時狀態為「未設定」（核心模組測試）
- [x] 啟動：以 `bash start.sh` 開 `hc run --bg --no-parent --no-notify` 背景終端機，`--cwd` 為目前 worktree 根目錄，帶 `runner.repo`、`runner.command`、`runner.root`、`runner.pid` 標籤，不加 Herdr 的 space／分頁標籤（核心模組測試）
- [x] 啟動前清掉同一條指令（同一個 worktree）上一筆已結束的紀錄；運作中的指令不能再啟動（核心模組測試）
- [x] 停止流程：先加 `runner.stopping=1` 標籤 → 跑停止腳本（帶 `RUNNER_TERMINAL`、`RUNNER_PID`、`RUNNER_ROOT`、`RUNNER_REPO`、`RUNNER_COMMAND`，最多 30 秒）→ 等 5 秒仍在就 Ctrl-C → 10 秒內沒停就 kill（核心模組測試）
- [x] 狀態判定：運作中、已停止（有 `runner.stopping`，含結束碼 130）、意外結束（沒有 `runner.stopping`，附結束碼）（核心模組測試）
- [ ] 彈出清單：最上方 repo 名稱，每條指令一列顯示名稱、狀態、啟動或停止按鈕；狀態由 `terminals()` 的更新觸發重算，資料以 `hc ls --all --label` 為準（手動驗收，用 `herdr-app` 指令直接開彈出視窗，不加命令面板項目）
- [x] 顏色只取自 `theme()`

## Answer

**做法**
- `mods/runner/core.js`（純邏輯）：`createRunner({ hc, exec, files, sleep, scriptsRoot, hcCommand? })` 回傳 `list(ctx)`、`commandNames(repo)`、`start(ctx, name)`、`stop(ctx, name)`；另匯出 `projectFromCommonDir`、`parseGitPaths`。`ctx = { repo, root }`。`list` 的 view model：`{ repo, configured, commands: [{ name, status: idle|running|stopped|crashed, exitCode, signal, terminal, finishedMs, actions: { start, stop } }] }`。
- `mods/runner/main.js`：git 取 repo／root、接 hc／exec／fs、畫彈出清單；`terminals()` 只當重算觸發，重算時才向 hc 取資料；`checking()` 時 `init` 提前返回。
- 資料來源：`hc ls` 沒有標籤，`--label` 不能只比 key，所以用一次 `sh -c 'printf ... | hc connect'` 送 `terminal.list {all:true}` 拿完整物件，再依有無 `runner.repo` 標籤過濾（已實測 `hc connect` 在 `sh -c` 下可用）。不另加標籤。
- `test/core.test.js` + `test/fake-world.js`（記憶體內的假 hc／exec／檔案）。

**和票面不同**
- Ctrl-C 結束是 `exit_code:null, signal:2`，沒有 130：測試改用 signal 2／1／結束碼 0、7；有 `runner.stopping` 一律已停止；意外結束顯示結束碼，沒有碼顯示 signal。
- `runner.pid`：run 後 `hc get` 取 pid 再 `hc label`。
- 停止腳本用 `exec("env", [RUNNER_*=…, "bash", stop.sh], {cwd, timeout: 30000})`；exec 拋錯視為腳本結束，續走保底。
- 沒有 `stop.sh` 時直接 Ctrl-C，不等 5 秒（票面寫「停止腳本結束後等 5 秒」，沒有腳本就沒有「結束後」）。5 秒等待以每 0.5 秒輪詢，提早結束就不再等。
- `runner.pid` 標籤缺（run 與 label 之間）時，live 終端機暫視為運作中。
- 停止時 Ctrl-C 用 `hc interrupt --timeout 10`，outcome 非 `exited` 且仍 live 才 `hc kill`。

**TDD**：已載入 `mattpocock-skills:tdd`。第一次失敗：`ERR_MODULE_NOT_FOUND mods/runner/core.js`（list）；`runner(...).start is not a function`（start 切片）；`runner(...).stop is not a function`（stop 切片）。
**驗證**：`node --test` 23 通過、0 失敗；`herdr-app check mods/runner` 通過。突變測試由主 session 於整批 merge 後執行，本票跳過。

**未完成**
- 彈出清單在 Herdr 內的畫面：待使用者在 Herdr 手動驗收（未安裝到 `~/.config/herdr-app/mods/`，驗收步驟見 RECIPE.md「Done when」，開法 `herdr-app do mod.open --name runner`）。尚未實測：從 popup 內的 `cx.spawn` 呼叫 `cx.sleep`、`readdir(withFileTypes)`、`terminals()` 是否含已結束終端機（若不含，已結束的列只會在下次操作或重開時刷新）。

**給後續票**
- 03 看輸出：view model 已有 `terminal` 與 `finishedMs`；`runOf`／`statusOf` 在 core 內，可擴充。
- 04 全部啟停、其他 repo／總數：`runs()` 已回傳所有 runner 終端機，只需再加一個依 repo 分組的函式。
- 05 衝突：`start` 內 `runs()` 的結果已在手，可在 `already-running` 判斷旁加另一個 `runner.root`。
- 06 重開判定：`statusOf` 已處理 pid 不符與已不存在（找不到終端機即 idle，需視需要補「消失 → 已停止／意外結束」的判斷）。
- 09：repo 的 plugin 設定要讀主 worktree 的 `.claude/settings.local.json`（見探索筆記 05 第 7 點）。
- mod 不能 import 資料夾外的檔案，my-tabs 要取總數需另想辦法（探索筆記 05 第 4 點）。
