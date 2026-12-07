Status: ready-for-agent

# runner：顯示名稱、repo 群組與環境變數

## Problem Statement

runner 的清單標題直接顯示 repo 代號（主 worktree 資料夾名），像 `work-repo-a` 這種名字在 420px 寬的清單裡放不下，也不好認。清單分成「目前 repo 的指令」與「其他 repo 正在跑的執行」兩區，執行多了以後分不出哪幾個屬於同一個 repo，也無法收起暫時不關心的 repo。要換 port 或切換 mail 的寄送方式時，只能直接改腳本，而腳本裡的 port 是寫死的，每次都要記得改回來。

## Solution

清單改成一層層的 repo 群組：目前 repo 排第一、預設展開，其他 repo 只列正在跑的執行，每個群組都可以收合，標題用可改短的顯示名稱。每個 repo 和每條指令可以各有一份環境變數檔，runner 啟動時把它們載入再執行啟動腳本，停止腳本也拿得到；清單上的「編輯環境變數」用 nvim 打開。初始設定 skill 會偵測 mail、驗證碼、JWT、port 等值寫成預設的環境變數檔，並把腳本改成讀變數。

## User Stories

### 顯示名稱

1. 身為使用者，我想給一個 repo 取一個較短的顯示名稱，以便在清單裡一眼認出它。
2. 身為使用者，我想用一個只有一行文字的檔案改顯示名稱，以便不必在介面上填表單。
3. 身為使用者，我想在沒有設顯示名稱時看到 repo 代號，以便不設也能用。
4. 身為使用者，我想改顯示名稱後腳本資料夾、正在跑的執行都不受影響，以便改名是零風險的。

### repo 群組

5. 身為使用者，我想清單以 repo 群組呈現，以便一眼看出哪些指令和執行屬於同一個 repo。
6. 身為使用者，我想目前 space 的 repo 群組排在最上面並且展開，以便直接操作它的指令。
7. 身為使用者，我想其他 repo 的群組只列正在跑的執行，並且可以停止，以便換了 space 也不會忘記它們。
8. 身為使用者，我想點群組標題收合或展開它，以便收起暫時不關心的 repo。
9. 身為使用者，我想收合狀態在關掉清單、重開 App 後仍然記得，以便不必每次重收。
10. 身為使用者，我想每個群組標題顯示運作中的數量，以便收合時也知道裡面有東西在跑。
11. 身為使用者，我想同一條指令在另一個 worktree 跑時，worktree 以列上的附註呈現，以便清單不必多一層。

### 環境變數

12. 身為使用者，我想給整個 repo 設一份環境變數（例如 mail 寄送方式），以便所有指令共用。
13. 身為使用者，我想給單一指令設環境變數（例如它的 port），並蓋過 repo 的同名值，以便各服務各自調整。
14. 身為使用者，我想環境變數檔是每行一個 `KEY=VALUE`、可以寫 `#` 註解，以便直接手改並寫下可選值的說明。
15. 身為使用者，我想啟動腳本與停止腳本都能直接用 `$VAR` 拿到這些值，以便腳本不必自己找檔案。
16. 身為使用者，我想環境變數的值不出現在程序清單裡，以便不在 `ps` 上外露。
17. 身為使用者，我想改了環境變數後，正在跑的執行照常跑、下次啟動才生效，以便不打斷正在用的服務。
18. 身為使用者，我想環境變數檔寫錯時這次啟動顯示意外結束、看輸出看得到錯誤，以便知道哪裡寫錯。
19. 身為使用者，我想按清單上的「編輯環境變數」時，在目前 space 的 `runner-env` 分頁用 nvim 打開 repo 的環境變數檔，以便改完就能啟動。
20. 身為使用者，我想 nvim 的工作目錄是腳本資料夾，以便用檔案樹切到指令的環境變數檔或顯示名稱檔。
21. 身為使用者，我想環境變數檔不存在時按編輯會先建一個只有說明註解的檔案，以便不必先去建檔。
22. 身為使用者，我想打開 nvim 後清單自動關掉，以便鍵盤直接交給 nvim。
23. 身為使用者，我想再按一次「編輯環境變數」時，nvim 還開著就切過去，只剩 shell 就重開一個，以便不會開出一堆分頁。
24. 身為其他使用者，我想有設 `$EDITOR` 時用它、沒有 nvim 也沒有 `$EDITOR` 時改用 Finder 打開腳本資料夾並看到提示，以便沒裝 nvim 也能用。

### 初始設定

25. 身為使用者，我想初始設定時 AI 偵測 mail 寄送方式、驗證碼寄送方式、JWT 有效分鐘與各服務的 http/https port，寫成預設的環境變數檔，以便一設定好就能切換。
26. 身為使用者，我想環境變數檔用程式原生的變數名（例如 `MailServer__Type`），並以註解寫出可選值，以便腳本不必轉換、我也不必背。
27. 身為使用者，我想 AI 把啟動腳本的 port 改成讀變數並保留原值當預設，以便不改環境變數時行為不變。
28. 身為使用者，我想 SPA dev server 的 port 維持寫死但仍檢查佔用，以便不碰前端設定。
29. 身為使用者，我想重新設定時 AI 保留我已經改過的環境變數值，只補上缺的變數與註解，以便不被覆蓋。

## Implementation Decisions

### 用語

- 新用語見 `GLOSSARY.md`：repo 代號、顯示名稱、repo 群組、環境變數；「腳本資料夾」的定義已含環境變數與顯示名稱。
- 既有文件（前一份 spec `.scratch/runner/spec.md` 除外）、README、RECIPE、畫面文字與 `home:runner-setup` 裡的 key、repo name、repo 名稱一律改成「repo 代號」（英文 repo id）；畫面上代表 repo 的名字改稱顯示名稱。

### 檔案（延伸 ADR 0002）

- 顯示名稱：`~/.config/runner/<repo 代號>/name`，第一行去掉前後空白即為顯示名稱；不存在或為空時用 repo 代號。
- 環境變數：repo 層 `~/.config/runner/<repo 代號>/env`，指令層 `~/.config/runner/<repo 代號>/<指令>/env`。
- 這些都是檔案，不是資料夾，所以不會被當成指令；腳本資料夾的列舉規則不變。
- 收合狀態屬於畫面狀態，存在 `shared()`，依 repo 代號記錄；目前 repo 每次打開清單都展開，其他 repo 照記錄。

### 環境變數的載入（ADR 0004）

- 啟動時不再直接跑 `bash start.sh`，改成跑隨 mod 附帶的 `run-with-env.sh`（`bash run-with-env.sh <repo 層 env> <指令層 env> start.sh`）：`set -a`，依序 source repo 層、指令層的 `env`（存在才載入），`set +a`，然後 `exec bash start.sh`。檔案路徑以參數傳入，不把值放進 argv。
- 包裝層一定要 exec 成啟動腳本，讓前景程序仍是腳本本身，`runner.pid` 的判斷不變（ADR 0001、0003）。
- source 失敗時包裝層印出錯誤並以非零碼結束，這次執行顯示意外結束。
- 停止流程（`stop-flow.sh`）呼叫停止腳本前，用同樣的方式載入兩層 `env`，載入的是停止當下的檔案內容。
- `RUNNER_*` 在檔案之後設定，撞名時以 runner 的值為準。
- 改了檔案在下次啟動時才生效，不提示、不自動重啟。

### repo 群組（清單 view model）

- 清單結果改成 repo 群組的陣列，目前 repo 第一，其他 repo 依最新的執行排序。
- 目前 repo 群組：顯示名稱、運作中數量、每條指令（沿用既有的狀態、操作、衝突資訊、指令已移除）、未設定或未裝個人層 plugin 的狀態。
- 其他 repo 群組：顯示名稱（讀那個 repo 的 `name`）、運作中數量、運作中的執行（指令、worktree、可停止）。只有運作中的執行，不列指令、不能啟動，也沒有編輯按鈕（不記其他 repo 的路徑，ADR 0001 不變）。
- 清單最上面那行 repo 名稱拿掉，由第一個群組的標題取代；「全部啟動」「全部停止」「重新設定」「開啟腳本資料夾」「編輯環境變數」都屬於目前 repo 群組。
- 運作中總數（給 my-tabs）的規則不變。

### 編輯環境變數

- 按鈕放在目前 repo 群組的編輯列，只有已設定的 repo 才出現。
- repo 層 `env` 不存在時先寫入一個只有說明註解的檔案（格式、覆寫順序、不要放密碼）。
- 編輯器依序：login 環境的 `$EDITOR` → `nvim` → 都沒有就用 Finder 打開腳本資料夾並顯示「找不到 nvim」。
- 開在目前 space 名為 `runner-env` 的分頁，工作目錄是腳本資料夾，打開 repo 層 `env`。分頁還在而且編輯器仍在跑就切過去；只剩 shell 就關掉它再開新的。分頁不叫 `nvim`，避免和 herdr-nvim 的 nvim 分頁混淆。
- 開好之後關掉清單。

### 個人層 skill `home:runner-setup`

- 偵測規則沿用 run-local-dev 的 `references/detection.md`：`MailServer:Type`、`AdminSecurity:CodeDelivery`、`Authentication:ExpiredMinutes` 與 launchSettings 的 `applicationUrl`。
  - 與 detection.md 的差異（已決定接受）：skill 只讀 appsettings.Development.json 這三個鍵的「值」（用來決定 env 的預設值與註解寫出的可選值），不讀其他鍵；detection.md 只允許 `MailServer:Type` 讀 Development 檔，這裡放寬到三個鍵。
- repo 層 `env` 寫原生變數（如 `MailServer__Type=1`）並以註解寫出可選值；host 的 port 寫在該指令的 `env`。
- 啟動腳本的 http/https port 改成讀變數，以原值為預設（`${VAR:-7296}`），並用 `--urls` 傳給程式；佔用檢查讀同一個變數。SPA dev server 的 port 不改，仍做佔用檢查。
- 重新設定時保留既有 `env` 的值，只補缺的變數與註解；寫入前照舊列出完整內容等使用者確認。

## Testing Decisions

- 好的測試只驗外部行為：給定假的 hc／exec／檔案回應，檢查核心模組回傳的 view model 與它發出的呼叫；給定假的 hc 與真的 bash，檢查停止流程腳本的行為。
- **seam 1：runner 核心模組**（`node --test`，沿用 `test/fake-world.js`）。要涵蓋：
  - 啟動時的包裝命令：以參數帶入 repo 層與指令層 `env` 的路徑、最後 exec 啟動腳本，值不出現在 argv。
  - 顯示名稱：有 `name` 檔時用第一行、空檔或沒有檔時用 repo 代號；其他 repo 群組也讀各自的 `name`。
  - repo 群組：目前 repo 第一、其他 repo 只含運作中的執行、各群組的運作中數量、未設定與未裝 plugin 的群組。
  - 編輯環境變數：沒有 `env` 時先寫說明註解檔；編輯器選擇順序（`$EDITOR` → nvim → Finder）；`runner-env` 分頁已存在且編輯器在跑時切過去、只剩 shell 時重開。
- **seam 2：包裝層與停止流程的 bash 行為**（`node --test` 以真的 `/bin/bash` 執行，沿用 `test/stop-flow.test.js` 的做法）。要涵蓋：
  - 兩層 `env` 都載入、指令層蓋過 repo 層、檔案不存在時跳過、語法錯誤時非零結束。
  - 包裝層 exec 後前景 pid 就是啟動腳本的 pid。
  - 停止腳本拿得到兩層 `env` 的值，`RUNNER_*` 不被檔案蓋掉。
- **不寫自動測試**：清單畫面、收合、`runner-env` 分頁與 nvim 照 RECIPE 的「Done when」在 Herdr 裡手動驗收；`home:runner-setup` 在 work-repo-a 實際跑一次重新設定驗收，寫入前使用者確認。

## Out of Scope

- 在介面上用表單編輯環境變數或顯示名稱。
- 腳本的 port 偏移（依 worktree 自動換 port）。
- port 或 health URL 偵測、列上顯示 port 或其他環境變數的值。
- 從其他 repo 群組啟動指令、記住其他 repo 的路徑。
- 改 repo 代號、處理兩個 repo 主資料夾同名的衝突。
- SPA dev server 的 port 覆寫。
- 環境變數改了之後提示或自動重啟。
- 機密值的加密或遮罩。
- 遙控 herdr-nvim 的 nvim 分頁。

## Further Notes

- 設計依據見 `GLOSSARY.md` 與 `docs/adr/0001`～`0004`；前一份 spec 是 `.scratch/runner/spec.md`。
- `dotnet run --launch-profile` 是否會用 `applicationUrl` 蓋掉 `--urls` 或 `ASPNETCORE_URLS` 還沒實測，skill 改寫腳本時要在驗收的 repo 上確認。
- 從 popup 開分頁時 popup 會不會擋在上面還沒驗證（前一份 spec 票 09 的手動驗收也在等這一點）；本 spec 開完 nvim 主動關掉清單。
