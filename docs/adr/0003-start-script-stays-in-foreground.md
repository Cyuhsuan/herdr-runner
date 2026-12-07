# 啟動腳本必須留在前景，最後用 `exec` 跑主程式

runner 只靠「執行的程序還在不在」來監控，所以啟動腳本不能把服務丟到背景後自己結束，最後一行必須 `exec` 主程式，讓終端機的程序就是服務本身。需要收尾的動作寫在停止腳本裡，停止腳本跑完程序還在，runner 再送 Ctrl-C、最後強制結束。

## Considered Options

- **允許背景啟動，另加狀態腳本讓 runner 定時呼叫**：可以直接沿用 `run-local-dev` 的 `dev.sh up` 或 `docker compose up -d`，但要定時輪詢、多一支腳本，判定也依賴腳本寫得對。

## Consequences

- 不能直接呼叫 `dev.sh up`；初始設定可以參考 `run-local-dev` 的偵測規則，但產出的腳本自己 `exec dotnet run …`。
- Docker 依賴服務要自成一條指令，啟動腳本用前景的 `docker compose up`。
