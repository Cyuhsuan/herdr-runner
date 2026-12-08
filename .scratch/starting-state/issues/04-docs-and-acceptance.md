# 04: 文件與實機驗收

**What to build:** README（中英文）與 RECIPE 說明啟動中：判定規則、`READY_WHEN`、會一直停在啟動中的情況（不聽 port、不是 docker、沒宣告；或 exec 的主程式仍是 shell）。在兩個工作 repo 實測 API 主程式與 docker 指令從啟動中轉為運作中。規格見 `.scratch/starting-state/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0005。

**Blocked by:** 01、02、03

**Status:** ready-for-agent

- [x] README、README.zh-TW、RECIPE 補上啟動中的說明與「Done when」
- [x] 文件沒有殘留「啟動中在範圍外」的說法
- [ ] 實機：work-repo-a 的 40-api 與 10-sqlserver、work-repo-b 的 20-api 與 10-db，啟動後先顯示啟動中，開始服務後變成運作中（使用者在 Herdr 確認）
- [ ] 實機：啟動中時關掉清單，等開始服務後再打開，顯示運作中
- [ ] 重新設定（runner-setup）的產出符合它的 READY_WHEN 規則：兩個工作 repo 都沒有需要 `READY_WHEN=exec` 的指令時，產出的 `env` 沒有誤寫它（有需要時才寫，且附註解）

## Answer

第 1、2 項（文件）完成；第 3、4 項是實機驗收，由主 session 與使用者在 Herdr 實測，Status 維持 ready-for-agent。

- 第 1 項：README.md、README.zh-TW.md 新增「Starting state／啟動中」一節（兩段狀態、開始服務的三條規則、READY_WHEN=exec 且有 TCP LISTEN 也算、會一直停在啟動中的三種情況）並在 Use 的狀態列補上啟動中；RECIPE.md 狀態顏色補 starting、新增「Starting state, ticket 04」Done when。
- 第 2 項：grep 範圍外／out of scope 在 README、README.zh-TW、RECIPE、GLOSSARY 無殘留；僅 ADR 0005 以歷史脈絡提到前一份 spec 的範圍外，屬紀錄，未改。
- 驗證：`node --test` 124 通過、0 失敗。純文件票未走 tdd。突變測試由主 session 跑。
- 未完成：第 3、4 項實機驗收。
