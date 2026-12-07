# herdr-runner

[English](README.md) | 繁體中文

Herdr App 的 mod：`runner`。

一個彈出清單，列出目前 space 所屬 repo 的每條指令（API、後台、資料庫容器等），用按鈕啟動或停止。每次啟動都是一個 `hc` 背景終端機，不會多開 pane 或分頁。清單會顯示每個執行是還在運作、意外結束，還是你自己停止的；也列出其他 repo 的執行，並隨時可以看輸出。

![Runner](preview.png)

## 需求與限制

- 需要 herdr-core 的 `hc`（PATH 上的，或 `~/.local/bin/hc`）和 `bash`。
- 只追蹤 runner 自己啟動的執行；你手動在終端機開的東西不會列出。
- 不會在掛掉時自動重啟、不會開機自動啟動、結束時不發通知、不偵測 port 或 health。
- 重開機後背景終端機會消失或變成已結束；已結束的顯示已停止或意外結束，消失的顯示未啟動，不會誤判成運作中。
- 停止流程（你的 `stop.sh`、Ctrl-C、強制結束）跑在獨立的背景終端機裡，關掉彈出清單不會中斷；`stop.sh` 的輸出看不到。

## 安裝

把 mod 資料夾複製到 Herdr App 的設定資料夾，再檢查：

```sh
cp -R mods/runner ~/.config/herdr-app/mods/runner
herdr-app check ~/.config/herdr-app/mods/runner
```

若 `~/.config/herdr-app/mods/runner` 已存在，先備份或改名，不要直接覆蓋。

這個 mod 沒有命令面板項目，也沒有自己的分頁列按鈕。用這行開啟：

```sh
herdr-app do mod.open --name runner
```

或綁在快捷鍵、按鈕上，例如在 `keys.json` 放 `{ "command": "mod.open", "args": { "name": "runner" } }`。

## 腳本資料夾

指令來自 repo 外的資料夾，不進任何版控：

```
~/.config/runner/
  <repo>/                  # 主 worktree 的資料夾名
    10-db/                 # 一條指令一個資料夾，資料夾名就是指令名
      start.sh
      stop.sh              # 可省略
    20-api/
      start.sh
      stop.sh
```

- `<repo>` 是 repo 主 worktree 的資料夾名。worktree space 也靠它找到同一份腳本，所以新開 worktree 不用重設。
- 指令依資料夾名稱排序列出、啟動，停止則反向。資料夾名加數字前綴（`10-db`、`20-api`），依賴服務才會先啟動。
- 沒有這個資料夾或資料夾是空的，就顯示「這個 repo 還沒有設定指令」。

## 腳本規則

- 腳本以 `bash <腳本>` 呼叫，不需要執行權限。要相容 macOS 內建的 bash 3.2（不用關聯陣列、`mapfile`、`${var,,}`）。
- 工作目錄是目前 worktree 的根目錄；不同 worktree 跑各自的程式碼。
- 環境是 Herdr core 擷取的 login 環境。需要 `.zshrc` 或特定 node 版本時，由腳本自己載入。
- **`start.sh` 必須留在前景，最後一行用 `exec` 跑主程式。** 建置等前置步驟寫在 `exec` 之前。Runner 靠終端機的前景程序仍是它啟動的那個來判斷是否運作中；把程式丟到背景再結束的腳本，會被當成已經結束。
- `stop.sh` 可省略。它收到這些環境變數：

  | 變數 | 內容 |
  | --- | --- |
  | `RUNNER_TERMINAL` | 這次執行的終端機位址（給 `hc` 用） |
  | `RUNNER_PID` | 主程式的 pid |
  | `RUNNER_ROOT` | 執行所在的 worktree 根目錄 |
  | `RUNNER_REPO` | repo 名稱 |
  | `RUNNER_COMMAND` | 指令（資料夾）名稱 |

### 停止流程

1. 在終端機加上 `runner.stopping=1` 標籤。
2. 跑 `stop.sh`，最多 30 秒。
3. 它結束 5 秒後程序還在，Runner 送 Ctrl-C；再 10 秒還在就強制結束。
4. 沒有 `stop.sh`（或指令資料夾已被刪掉）時，直接從第 3 步開始。

按了停止之後結束的執行一律顯示「已停止」，不管結束碼。Ctrl-C 通常讓程序以訊號 2 結束、沒有結束碼，所以畫面顯示的是訊號，不是 130。不是你停止的結束顯示「意外結束」與結束碼（沒有碼就顯示訊號）。

### 範例：手寫一組腳本

`~/.config/runner/my-app/10-db/start.sh`（依賴服務，前景執行）：

```bash
#!/usr/bin/env bash
cd docker || exit 1
exec docker compose up db
```

`~/.config/runner/my-app/10-db/stop.sh`：

```bash
#!/usr/bin/env bash
cd docker && docker compose stop db
```

`~/.config/runner/my-app/20-api/start.sh`：

```bash
#!/usr/bin/env bash
npm install
npm run build
exec node dist/server.js
```

`~/.config/runner/my-app/20-api/stop.sh`（用到環境變數；先收尾，剩下的交給 Runner 的 Ctrl-C）：

```bash
#!/usr/bin/env bash
echo "stopping $RUNNER_COMMAND of $RUNNER_REPO (pid $RUNNER_PID) in $RUNNER_ROOT"
rm -f "$RUNNER_ROOT/.server.lock"
```

## 使用

- 最上面一行是 repo 名稱；下面每條指令一列：狀態圓點、名稱、狀態（運作中、已停止、意外結束與結束碼、未啟動）、啟動或停止按鈕。
- 全部啟動依資料夾順序，全部停止反向；全部啟動會略過已在運作的。
- 同一條指令在這個 repo 的另一個 worktree 運作中時，該列會提示，並提供「停止那邊、改啟動這邊」。
- 看輸出：運作中開 Herdr 的 peek；已結束開唯讀文字視窗（可捲動、選取，有「複製全部」）。
- 另有一區列出其他 repo 的執行，各有停止按鈕。
- 沒有指令的 repo 顯示初始設定按鈕：開一個 `runner-setup` 分頁跑 Claude Code 並送出 `/home:runner-setup`，這需要作者的個人層 plugin；沒有的話請照上面手寫腳本。
- 「開啟腳本資料夾」按鈕會在 Finder 打開這個 repo 的腳本資料夾。

## Herdr 社群

有 `herdr-mod` topic 的公開 repo 會在一小時內出現在 herdr.dev/mods。

| 路徑 | 內容 |
| --- | --- |
| `mods/runner/` | mod 本體，安裝時整個複製 |
| `RECIPE.md` | 規格與「Done when」清單 |
| `preview.png` | 預覽圖 |

## 開發

```sh
node --test
herdr-app check mods/runner
```

`mods/runner/core.js` 是邏輯，不 import 任何東西，hc、exec、檔案存取與 sleep 都由外面注入，所以 `test/core.test.js` 用假的介面驅動它。用語見 `GLOSSARY.md`，設計決定見 `docs/adr/`。

MIT 授權，見 `LICENSE`。
