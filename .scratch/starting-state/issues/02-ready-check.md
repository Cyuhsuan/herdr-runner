# 02: 檢查腳本與背景終端機

**What to build:** 啟動成功後，runner 另外帶起一個背景小終端機，每 2 秒檢查一次目標執行是否開始服務，開始服務就幫它加上 `runner.ready=1` 後結束。判定規則：前景程序或任何子孫程序有 TCP LISTEN；前景是 docker 時進入主程式就算；指令 `env` 宣告 `READY_WHEN=exec` 時前景不再是 shell 就算。規格見 `.scratch/starting-state/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0005。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] 先實測並在 Answer 記錄：build 期間前景程式名稱是否仍是 bash、`exec` 之後是否變成主程式名稱（例如在 Herdr 裡用一支 `sleep` 後 `exec` 的假腳本觀察 `hc` 的 foreground）；結果和 spec 推論不同時停下回報
- [ ] 檢查腳本隨 mod 附帶：子孫程序有聽 port → 加 `runner.ready=1` 後結束；還沒聽 → 繼續等（bash 行為測試，假 hc、假 lsof）
- [ ] 前景是 docker → 立刻加標籤；`READY_WHEN=exec` 且前景不是 shell → 加標籤；前景仍是 shell → 不加（bash 行為測試）
- [ ] 目標終端機結束或前景 pid 與 `runner.pid` 不符 → 不加標籤直接結束；沒有時間上限（bash 行為測試）
- [ ] 啟動成功、`runner.pid` 補上後帶起 `hc run --bg --no-parent --no-notify --rm` 背景終端機：經環境變數包裝腳本執行、帶目標位址與 pid、不帶任何 `runner.*` 標籤（核心模組測試）
- [ ] 帶起失敗時啟動仍算成功，原因帶回清單顯示（核心模組測試）
- [ ] `herdr-app check` 通過；RECIPE「Done when」補上本票項目

## Answer
