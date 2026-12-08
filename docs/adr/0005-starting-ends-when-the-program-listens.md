# 啟動中以「主程式開始聽 port」結束，由背景終端機檢查後加標籤

執行在運作中的前提下，主程式（以及它帶起的子程序）還沒有任何一個在聽 TCP port 時，叫啟動中；開始聽之後就是一般的運作中，不再退回。runner 不需要知道 port 號，也不打 HTTP。檢查由啟動時另外帶起的一個背景小終端機負責：它每 2 秒查一次，開始服務就在執行上加 `runner.ready=1` 後結束，執行結束時它也結束；清單只讀這個標籤。

docker 指令（`docker start -a`、`docker compose up`）本身不聽 port，前景換成 docker 就算開始服務。其他不聽 port 的程式在指令的 `env` 宣告 `READY_WHEN=exec`，進入主程式就算；預設是 `listen`。`READY_WHEN=exec` 時，前景程式不再是 shell 或有 TCP LISTEN 任一成立都算開始服務（有 LISTEN 也算，只會讓執行更早變成運作中）。

這推翻了前一份 spec 範圍外的「『啟動中』狀態」與「port 偵測」，並延伸 ADR 0003：監控仍然只看程序，只是多看一件事。

## Considered Options

- **只算到 exec 主程式之前**（看前景程式從 bash 換成主程式）：不必輪詢，但主程式起來到能用之間的時間看不到。
- **讀 `env` 裡約定的 `HTTPS_PORT` 等變數**：要讓 runner 理解 port 的命名約定。
- **打 readiness URL**：最準確，但 runner 要知道 URL，等於做健康檢查。
- **腳本自己用 `hc label` 回報**：runner 最簡單，但每支腳本都要寫，手寫的沒寫就永遠停在啟動中。
- **清單開著時用計時器檢查**：清單關著就不更新，也違反「不另設輪詢計時器」。

## Consequences

- 每次啟動多一個短命的背景終端機；它不帶 `runner.repo` 標籤，不會被當成執行。
- 狀態存在執行的標籤上（ADR 0001）：App 重開、清單關著都不影響。
- 啟動中也算運作中：擋重複啟動、worktree 衝突、可以停止、運作中的數字都照舊，my-tabs 的計數不必改。
- 不聽 port、又不是 docker、也沒宣告 `READY_WHEN=exec` 的程式，會一直顯示啟動中。
- 主程式聽的是「任何」port：一個先聽管理用 port、晚一點才聽服務 port 的程式，會提早被當成開始服務；建置期間（前景還是 shell）由子孫程序短暫聽 TCP port，也會提早變成運作中，之後不再退回。
- 更新 mod 之前就在跑的執行沒有檢查終端機，也沒有 `runner.ready`，會一直顯示啟動中，要停止再啟動；`no-pid`（讀不到 pid）也不會帶起檢查終端機。
