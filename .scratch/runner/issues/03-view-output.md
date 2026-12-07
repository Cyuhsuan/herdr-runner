# 03: 看輸出

**What to build:** 清單每條指令多一顆看輸出按鈕。運作中的執行用 Herdr 的 peek 浮動視窗看即時畫面；已停止或意外結束的執行，顯示最後的輸出，讓使用者查原因並複製給 agent。

**Blocked by:** 01

**Status:** resolved

- [x] 核心模組依狀態決定看輸出的方式（運作中 → peek；已結束 → 取最後畫面），並組出已結束視窗的標頭（結束碼、結束時間）（核心模組測試）
- [ ] 運作中按看輸出時用 `terminal.peek` 打開（手動驗收）
- [ ] 已結束按看輸出時，以 `hc read` 取出最後的畫面，在唯讀文字視窗顯示，可捲動、選取（手動驗收）
- [ ] 已結束的視窗最上方標結束碼與結束時間，並有「複製全部」按鈕（手動驗收）
- [x] RECIPE「Done when」補上本票項目

## Answer

**做法**
- core.js：新增 `viewOutput(ctx, name)`。運作中回 `{kind:"peek", terminal}`；已結束（含已停止、意外結束）用 `hc read --json --lines 2000` 取畫面，回 `{kind:"output", terminal, header:{result, finishedAt}, text}`；從沒啟動回 `{kind:"none"}`。header.result 是「結束碼 N」，沒有碼時「訊號 S（無結束碼）」；finishedAt 為本地時間 `YYYY-MM-DD HH:MM:SS`。
- main.js：非未啟動的列多一顆「看輸出」；peek 呼叫 `run("terminal.peek")`；已結束開 runner 自己的 dialog overlay（`props.view = "output"`，header 與 text 由 popup 帶入），內容是唯讀 `Editor`（可捲動、選取），頂端標題列含結束碼與結束時間，右側「複製全部」。
- test/fake-world.js 加 `hc read`。

**驗收**
- [x] 核心依狀態決定方式並組標頭：`node --test` 27 通過、0 失敗（新增 4 個 viewOutput 測試）。
- [ ] 運作中 peek：待使用者在 Herdr 手動驗收。
- [ ] 已結束以 hc read 顯示唯讀視窗：待使用者在 Herdr 手動驗收。
- [ ] 標頭與複製全部：待使用者在 Herdr 手動驗收。
- [x] RECIPE「Done when」已補 Ticket 03；`herdr-app check mods/runner` 通過。

**TDD**：已載入 `mattpocock-skills:tdd`。第一次失敗：`runner(...).viewOutput is not a function`（4 個測試）。突變測試由主 session 於整批 merge 後執行，本票跳過。

**和票面不同**：「複製全部」按鈕放在視窗頂端標題列右側；已停止（非意外）也算已結束，同樣顯示輸出視窗。

**未實測**：從 popup 開 dialog 時 popup 是否被關、dialog 是否支援 height 0.8（比例）、`settings().font_size` 是否存在（files mod 同樣用法）、`Editor` 在 dialog 內的捲動。
