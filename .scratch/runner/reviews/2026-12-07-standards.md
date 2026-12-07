# 審查報告：standards（2026-12-07）

範圍：runner `main...feat/runner`（20 檔）、home `main...feat/runner-setup`（4 檔）、herdr-beacon `main...feat/my-tabs-runner`（7 檔）。`.scratch` 票檔內容不在這次審查範圍內，那是 spec 面向的事。

## 硬性違規

### 1. 〔中〕〔規範〕commit 標題是中文，而且帶票號
- 位置：runner `43357b0 票 09：初始設定與修改按鈕`
- 證據：spec「命名與 repo」規定 commit 要用英文 conventional 前綴；`memory/git-branch-squash-rebase.md` 規定「commit 標題不帶票號」「用 rebase，不用 merge commit」。feat/runner 上還有多筆 `Merge ... into ticket NN`。
- 建議修法：本機 squash 或改寫成 `feat: add setup and edit buttons to runner`，再 rebase 成線性歷史。
- 信心：確定
- 處理：未修（squash 時處理）。使用者決定不改寫歷史，整合分支最後在本機 squash。

### 2. 〔中〕〔規範〕runner 的 RECIPE 還停在票 01，沒跟上之後的改動
- 位置：RECIPE.md:9（What you see）、:22-23（Built from）
- 證據：慣例是「RECIPE 是規格的唯一依據」，Built from 要列出每個檔案用到的 API。目前缺的有：
  - core API 的 `startAll`、`stopAll`、`stopThenStart`、`viewOutput`、`openScriptDir`、`runningCount`、`personalPluginEnabled`、`entryMode`、`setupAction`
  - main.js 從 herdr 匯入的 `run`、`readTextFile`、`openOverlay`、`props`、`settings`
  - 外部指令 `open`
  - What you see 沒有描述看輸出、全部啟動、全部停止、其他 repo 區、worktree 衝突列、初始設定與編輯按鈕，以及輸出視窗

  另外 :64、:80 兩條 Done when 是行為敘述，不是「做什麼 → 看到什麼」的格式，也沒有勾選框。
- 建議修法：照 main.js、core.js 的實際內容補齊這兩節。
- 信心：確定
- 處理：已修（本批 commit）。RECIPE What you see／Built from／Done when 補齊；兩條行為敘述改成帶勾選框的「做什麼 → 看到什麼」格式。

### 3. 〔輕〕〔規範〕beacon RECIPE 的分頁列描述沒有加上新按鈕
- 位置：herdr-beacon RECIPE.md:34
- 證據：這一行只列了 Reports、Database、Graph 三個著色按鈕。Timesheet（`ansi5`）和 Runner（`ansi4`，和 Database 同色）都沒寫進去，而 Done when 已經有 Runner 的那一條。
- 建議修法：在 :34 補上兩個按鈕，寫明各自的底色和計數顯示方式。
- 信心：確定
- 處理：已修（herdr-beacon `feat/my-tabs-runner` commit `57ae2c1`）。RECIPE 分頁列描述補上 Timesheet、Runner，Runner 改用 `ansi6` 底色，避免和 Database 同色。

## 判斷題（smell）

4. **Duplicated Code**：main.js:104-193 的 `act`、`actAll`、`stopOther` 都是同一套流程：檢查 busy、設 error、try、reload、catch、清 busy、notify。可以抽成 `runBusy(key, task, cx)`。
- 處理：未修（使用者決定不處理）。

5. **Repeated Switches**：結束碼和訊號的格式化寫了兩份，core.js:83 `endHeader` 一份、main.js:50 `statusText` 一份，判斷順序一樣，字樣卻不同（「結束碼」對「碼」）。可以抽成 core 的一個函式共用。
- 處理：已修（本批 commit；測試：`endResult words an exit code, else a signal, else neither, the same everywhere`）。core 匯出 `endResult`，輸出視窗標頭與列上的「意外結束（…）」共用；用字統一為「結束碼 N」「訊號 N（無結束碼）」，RECIPE 的對應驗收行同步。

6. **Data Clumps**：用 `runner.repo`、`runner.command`、`runner.root` 三個標籤篩選的條件重複出現在 core.js:123、:137、:170、:201。可以抽成 `isOf(t, ctx, command)`。
- 處理：未修（使用者決定不處理）。

7. **Speculative Generality**：
   - core.js:104 的 `hcCommand` 參數，main.js 和測試都沒有傳。
   - core.js:285 回傳的 `commandNames` 沒有外部呼叫端。
- 處理：`hcCommand` 參數已刪（本批 commit；`runs()` 改為在 sh 內找 hc，並退回 `~/.local/bin/hc`）。`commandNames` 的回傳：未修（使用者決定不處理）。

8. **Divergent Change／Mysterious Name**：`Runner` 這個類別同時負責彈出清單和輸出視窗（main.js:55-59、:195-215），而且靠 `this.code` 有沒有值來切換模式（:298）。`READ`（:10）光看名字也看不出是 git 的唯讀旗標。可以把輸出視窗拆成獨立元件，常數改名為 `GIT_READONLY_FLAGS`。
- 處理：常數 `READ` 已改名為 `GIT_READONLY_FLAGS`（本批 commit）。輸出視窗拆元件：未修（使用者決定不處理）。

9. **Mysterious Name**：測試名稱用票號當前綴，例如 test/core.test.js:298、:393-447 的「04:」「06:」。這和「標題不帶票號」的精神相同，建議拿掉前綴。
- 處理：已修（本批 commit）。測試名稱的「04:」「06:」前綴與 ticket 註解已去掉。

10. **Duplicated Code**：herdr-beacon `mods/my-tabs/main.js:204`、`:218` 新增的兩個按鈕，又抄了一次 `:174`、`:189` 那段 tint lambda 加按鈕串接的寫法，現在共有四份，每份都不到 20 行。可以抽成 `tintButton(id, ansiKey, on, onClick, icon)`。my-tabs 複製 `isRunning`／`runningCount` 是使用者決定的，不在此列。
- 處理：未修（使用者決定不處理）。

## 已核對、沒有問題
- 顏色都取自 `theme()`。
- core.js 沒有任何 import。main.js 用的 `fs/promises` 是 Herdr 提供的模組，不是 `node:*`。
- `.gitignore`、LICENSE、README 第 3 行的語系切換列、`node --test` 都符合慣例。
- home 的 `install-plugin.sh`、測試與 AGENTS.md 有同步更新，那兩個 commit 符合 home repo 的中文 conventional 慣例。
- 用語沒有發現明確違反 GLOSSARY _Avoid_ 的地方。

## 結論
修完再 merge。#1、#2 是明文規範，要修；判斷題由使用者決定要不要處理。
