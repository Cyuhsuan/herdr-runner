# 執行用帶標籤的 hc 背景終端機，不另外存狀態

每個執行是一個 `hc run --bg --no-parent` 起的背景終端機，不加 Herdr 的 space／分頁標籤、`keep` 維持關閉，並用 `runner.repo`、`runner.command`、`runner.root`（加上程式的 pid）標籤辨識。runner 不記錄任何終端機位址，需要時用 `hc connect` 的 `terminal.list` 查出來（`hc ls` 不帶標籤，`--label` 也不能只比對鍵）。這樣 App 重開後找得回執行；重開機後執行確定不會被救回成 shell，不會被誤判成還在跑；程式結束後結束碼和最後畫面仍留在 core 裡，可以看輸出。

## Considered Options

- **在 `runtime` 分頁裡開 pane**：輸出隨時看得到，但程式結束時 pane 跟著關、輸出消失，重開機後同一個位址會變回 shell，「終端機在不在」不等於「執行在不在」。
- **把位址存在 `shared()` 或用 `--name` 辨識**：前者要處理狀態和實際終端機不同步；後者有 32 字元上限，repo 代號加指令名放不下。

## Consequences

- 背景終端機在 Herdr 的側邊欄、agent 清單、分頁裡都看不到，所以彈出清單要另外列出其他 repo 正在跑的執行。
- 在 peek 按「留成分頁」會讓終端機變成 keep 的 pane；靠 pid 標籤判斷它是否還是原本的程式。
