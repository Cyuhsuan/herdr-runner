# 04: 文件與實機驗收

**What to build:** README（中英文）與 RECIPE 說明啟動中：判定規則、`READY_WHEN`、會一直停在啟動中的情況（不聽 port、不是 docker、沒宣告；或 exec 的主程式仍是 shell）。在兩個工作 repo 實測 API 主程式與 docker 指令從啟動中轉為運作中。規格見 `.scratch/starting-state/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0005。

**Blocked by:** 01、02、03

**Status:** ready-for-agent

- [ ] README、README.zh-TW、RECIPE 補上啟動中的說明與「Done when」
- [ ] 文件沒有殘留「啟動中在範圍外」的說法
- [ ] 實機：work-repo-a 的 40-api 與 10-sqlserver、work-repo-b 的 20-api 與 10-db，啟動後先顯示啟動中，開始服務後變成運作中（使用者在 Herdr 確認）
- [ ] 實機：啟動中時關掉清單，等開始服務後再打開，顯示運作中

## Answer
