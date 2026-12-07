# 04: 編輯環境變數

**What to build:** 目前 repo 群組的編輯列多一顆「編輯環境變數」。按下去在目前 space 的 `runner-env` 分頁用 nvim（或 `$EDITOR`）打開 repo 層的 `env`，工作目錄是腳本資料夾，然後關掉清單。規格見 `.scratch/groups-env/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0004。

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] repo 層 `env` 不存在時先寫入只有說明註解的檔案（格式、覆寫順序、不要放密碼）（核心模組測試）
- [ ] 編輯器依序：login 環境的 `$EDITOR` → `nvim` → 都沒有就用 Finder 打開腳本資料夾並提示「找不到 nvim」（核心模組測試）
- [ ] `runner-env` 分頁不存在時開新分頁；存在且編輯器仍在跑時切過去；只剩 shell 時關掉再開新的（核心模組測試）
- [ ] 只有已設定的 repo 才顯示按鈕；開好後清單關閉，鍵盤交給 nvim（手動驗收）
- [ ] RECIPE「Done when」補上本票項目
