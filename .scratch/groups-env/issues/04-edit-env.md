# 04: 編輯環境變數

**What to build:** 目前 repo 群組的編輯列多一顆「編輯環境變數」。按下去在目前 space 的 `runner-env` 分頁用 nvim（或 `$EDITOR`）打開 repo 層的 `env`，工作目錄是腳本資料夾，然後關掉清單。規格見 `.scratch/groups-env/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0004。

**Blocked by:** 03

**Status:** resolved

- [x] repo 層 `env` 不存在時先寫入只有說明註解的檔案（格式、覆寫順序、不要放密碼）（核心模組測試）
- [x] 編輯器依序：login 環境的 `$EDITOR` → `nvim` → 都沒有就用 Finder 打開腳本資料夾並提示「找不到 nvim」（核心模組測試）
- [x] `runner-env` 分頁不存在時開新分頁；存在且編輯器仍在跑時切過去；只剩 shell 時關掉再開新的（核心模組測試）
- [ ] 只有已設定的 repo 才顯示按鈕；開好後清單關閉，鍵盤交給 nvim（手動驗收）
- [x] RECIPE「Done when」補上本票項目

## Answer

分支 `feat/groups-env-ticket-04`。已載入 `mattpocock-skills:tdd`。先寫測試並看到紅（`runner(...).editEnv is not a function` 4 題、`entryMode` 1 題）再實作；`node --test` 90 通過、0 失敗；`herdr-app check mods/runner` 通過。突變測試由主 session 跑，本票略過。

### 做法
- core.js 新增 `editEnv(ctx, { space, panes })`：repo 層 `env` 不存在時用 `files.writeText` 寫入只有註解的範本；編輯器靠登入 shell 查（`$SHELL -lc` 印出 `EDITOR=`、`NVIM=` 兩行標記，忽略 rc 雜訊）：`$EDITOR` → `nvim` → 都沒有就 `open` 腳本資料夾並回 `{ ok:false, reason:"找不到 nvim" }`。成功時回 `{ ok:true, actions }`，由 main.js 逐一 `run()`，再 `closeOverlay`。
- mod 的 exec 拿不到登入環境的 `$EDITOR`（不是 login shell），所以用 `$SHELL -lc` 取；分頁內也用 `$SHELL -lc 'eval "exec $EDITOR file"'` 啟動，確保 PATH 與 `$EDITOR` 是真的。
- 判斷「編輯器還在跑」：分頁因為是 `exec` 編輯器，編輯器結束終端機就結束，所以規則是該分頁的終端機 `hc get` 為 live 且前景程式名稱不是 shell（sh、bash、zsh、fish… 含開頭 `-`）。連分頁裡只剩 shell 也涵蓋。還在跑就 `tab.select`；否則先 `tab.new` 再 `tab.close {confirmed:true}`（先開再關，避免關到 space 最後一個分頁）。
- `entryMode` 多 `editEnv`（已設定才 true），main.js 的 `editActions` 加按鈕。
- 測試的 fake world 新增 `login`、`fgName`、`files.writeText`；另有一題用真的 `sh` 跑 editor argv，確認會用 `$EDITOR` 開檔。

### 驗收
- [x] env 不存在先寫註解檔：core.test.js「editEnv writes a comment-only repo env file…」。
- [x] 編輯器順序：「editEnv picks the login $EDITOR, else nvim, else opens Finder…」。
- [x] 分頁切換／重開：「a runner-env tab whose editor is still running…」「…replaced by a new one」。
- [x] RECIPE 已補。
- [ ] 按鈕只在已設定時顯示、開好後清單關閉、鍵盤在 nvim：待使用者在 Herdr 手動驗收（RECIPE 有步驟；未安裝 mod）。

### 與票面不同／注意
- `writeTextFile` 是否會建立不存在的資料夾未驗證；腳本資料夾在已設定的 repo 一定存在，所以沒問題。
- 從 popup 開分頁後 popup 是否擋住、`tab.new` 是否搶焦點需手動確認。
- RECIPE 末尾新增一節，合併時保留兩邊即可。
