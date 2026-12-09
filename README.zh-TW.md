# herdr-runner

[English](README.md) | 繁體中文

Herdr App 的 mod：`runner`。

一份清單，列出所有已設定 repo 的指令（API、後台、資料庫容器等），用按鈕啟動或停止。清單有兩種顯示方式：按了才出現的**彈出**，或常駐在 Herdr App 版面右側、在 Files、Changes、Git Graph 下方的**側欄**。清單由可收合的 repo 群組組成：目前 space 所屬的 repo 排第一，其後是其他所有已設定的 repo，所以在任何 space 都能啟動或停止它們。每次啟動都是一個 `hc` 背景終端機，不會多開 pane 或分頁。清單會顯示每個執行是還在運作、意外結束，還是你自己停止的，也隨時可以看輸出。按鈕是圖示加 tooltip。

![Runner](preview.png)

## 需求與限制

- 需要 herdr-core 的 `hc`（PATH 上的，或 `~/.local/bin/hc`）和 `bash`。
- 只追蹤 runner 自己啟動的執行；你手動在終端機開的東西不會列出。
- 不會在掛掉時自動重新啟動、不會開機自動啟動、結束時不發通知、不讀 port 號、不做 health check（只看程式有沒有在聽 TCP port 來判斷啟動中，見「啟動中」）。
- 重開機後背景終端機會消失或變成已結束；已結束的顯示已停止或意外結束，消失的顯示未啟動，不會誤判成運作中。
- 停止流程（你的 `stop.sh`、Ctrl-C、強制結束）跑在獨立的背景終端機裡，收起清單不會中斷；`stop.sh` 的輸出看不到。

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

### 側欄

側欄需要一份放了 runner 區塊的版面；mod 本身只用名字找它：

- 區塊 id 是 `runner-list`，mod 是 `runner`，props 是 `{ "side": true }`；
- 放在和 Files、Changes、Git Graph 同一欄，是兩個子節點中的下段，兩段都用 `weight` 分配高度（一段收起時另一段才會佔滿整欄），預設收起。

herdr-beacon 的版面（另一個 repo）就是這樣：右欄分成上段（Files、Changes、Git Graph 的 stack）與下段 `runner-list`，它的 `my-tabs` Runner 按鈕配合使用。版面沒有這個區塊時，清單只能彈出。清單在側欄顯示與否，就是版面的點選紀錄，整個版面一份、不分 space，所以切換 space 後清單還在，重開 App 後也還在。

顯示方式（彈出或側欄）存在 `shared("runner.place")`：`"popup"`（預設）或 `"side"`，跨 space 一份，重開後仍有效。清單頂端的工具列可以切換。beacon `my-tabs` 的 Runner 按鈕讀它：側欄時顯示或收起側欄的清單，彈出時打開彈出的清單。

## 腳本資料夾

指令來自 repo 外的資料夾，不進任何版控：

```
~/.config/runner/
  <repo 代號>/             # 主 worktree 的資料夾名
    name                   # 可省略：顯示名稱（第一行）
    env                    # 可省略：這個 repo 所有指令共用的環境變數
    root                   # repo 路徑：主 worktree 的絕對路徑，由 runner 寫入
    10-db/                 # 一條指令一個資料夾，資料夾名就是指令名
      start.sh
      stop.sh              # 可省略
      env                  # 可省略：這條指令自己的環境變數
    20-api/
      start.sh
      stop.sh
```

- `<repo 代號>` 是 repo 主 worktree 的資料夾名。worktree space 也靠它找到同一份腳本，所以新開 worktree 不用重設。
- 指令依資料夾名稱排序列出、啟動，停止則反向。資料夾名加數字前綴（`10-db`、`20-api`），依賴服務才會先啟動。
- 沒有這個資料夾或資料夾是空的，就顯示「這個 repo 還沒有設定指令」。
- `name`、`env`、`root` 與各指令裡的 `env` 都是檔案不是資料夾，所以不會被當成指令。

### repo 路徑

`<repo 代號>/root` 是一行文字：repo 主 worktree 的絕對路徑。有了它，人在別的 repo 的 space 時也能啟動這個 repo 的指令，而且一律跑在主 worktree。不必手寫：

- 在已設定 repo 的 space 打開清單時寫入（repo 搬了位置就更新）。既有的 repo 第一次在它的 space 打開清單就補上。
- 初始設定與重新設定（`/home:runner-setup`）也會寫。
- bare repo 沒有主 worktree 路徑，所以不寫。
- 記下的路徑失效時，runner 先從開著的 space 找到那個 repo 並改用它；真的找不到，啟動與全部啟動變成不可按，群組會告訴你補法（到那個 repo 的 space 打開一次清單）；停止與看輸出照常可用，因為它們只靠執行本身的標籤。

### 顯示名稱

`<repo 代號>/name` 是只有一行文字的檔案。第一行去掉前後空白就是顯示名稱，用在 repo 群組的標題；沒有檔案或內容是空白時，標題就是 repo 代號。改名不影響別的東西：腳本資料夾與正在跑的執行仍以 repo 代號歸屬。

### 環境變數

兩個可省略的檔案，內容都是每行一個 `KEY=VALUE`（`#` 開頭是註解），由 bash 自己讀取。檔案是 bash 語法：值含空白或 `; & | $ < > ( ) #` 時要用單引號括起來，例如 `CS='Server=x;Database=y'`，否則 bash 會把值截斷，或把後面當成指令執行。

- `<repo 代號>/env`：這個 repo 的所有指令共用。
- `<repo 代號>/<指令>/env`：只屬於一條指令，同名時蓋過 repo 層的值（先載入 repo 層，再載入指令層）。
- `RUNNER_*`（下表的變數）在檔案之後設定，撞名時以 runner 的值為準。
- 不要在這些檔案放密碼或金鑰；它們是純文字，不會遮罩或加密。

檔案不存在就略過。`start.sh` 與 `stop.sh` 都能直接用 `$VAR` 拿到值；啟動腳本讀啟動時的值，停止腳本讀停止當下的值。改檔案不會影響正在跑的指令，新值在下次啟動時才生效；`stop.sh` 在你按停止時就會讀到新值。檔案有任何一行失敗（語法錯誤、`=` 兩邊多了空白等）時，這次啟動顯示「意外結束」，看輸出看得到錯誤。

Runner 靠 mod 附帶的 `run-with-env.sh` 做到這件事：執行 `bash run-with-env.sh <repo 層 env> <指令層 env> <腳本> [參數…]`，它用 `set -a` 載入兩個檔案，最後 `exec bash <腳本> [參數…]`。命令列上只有檔案路徑，所以 `ps` 看不到值；因為最後是 `exec`，前景程序仍是你的腳本本身。

清單上的「編輯環境變數」按鈕會打開環境變數視窗，讓你改這些值，也能啟用或關掉初始設定留在檔案裡的變數（見「使用」）。

## 啟動中

運作中分兩段。從按下啟動到主程式開始服務，顯示「啟動中」（用 working 顏色）；開始服務後變成「運作中」（done 顏色）。建置、等依賴、主程式剛起來的那幾秒都算啟動中。啟動中仍是運作中：不能再按啟動、算 worktree 衝突、可以停止與看輸出，也計入群組與總數。執行結束時照舊顯示已停止或意外結束，與有沒有到過運作中無關。

怎樣算「開始服務」（啟動成功後會帶起一個小的檢查終端機，每 2 秒看一次；沒有時間上限，執行結束它就結束）：

- 前景程式或它帶起的任何子程序有 TCP LISTEN，不需要 port 號。
- 前景程式是 `docker`：進入主程式就算（資料庫、SFTP）。
- 指令（或 repo）的 `env` 寫 `READY_WHEN=exec`：前景程式不再是 shell 就算；有 TCP LISTEN 也算。預設是 `READY_WHEN=listen`，只用前兩條。

開始服務後，即使短暫不聽 port 也維持運作中。結果存在執行終端機的標籤 `runner.ready=1`，清單關著也成立。

下列情況會一直停在啟動中：

- 程式不聽任何 TCP port、不是 `docker`，指令也沒宣告 `READY_WHEN=exec`（例如背景 worker）；
- 宣告了 `READY_WHEN=exec`，但 `start.sh` 最後 `exec` 的仍是 shell，或根本沒走到 `exec`，而且它帶起的程序也沒有在聽 port（建置失敗會停在啟動中，直到結束後顯示意外結束）；
- 檢查終端機帶起失敗（清單會顯示原因）；
- runner 讀不到執行的 pid（`no-pid`），所以沒有帶起檢查終端機；
- 這個執行是更新 mod 之前就啟動的：它沒有檢查終端機，也沒有 `runner.ready`，要停止再啟動才會變成運作中。

也可能提早變成運作中：`start.sh` 還在建置時，它帶起的任何程序只要短暫聽了 TCP port（例如 Gradle 的建置 daemon），就算開始服務，而且運作中不會被收回。這類指令請用 `READY_WHEN=exec`，或在最後的 `exec` 之前先停掉 daemon。

不聽 port 的指令請在它的 `env` 寫 `READY_WHEN=exec`，並讓 `start.sh` 最後用 `exec` 跑真正的主程式。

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
  | `RUNNER_REPO` | repo 代號 |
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

- **工具列**固定在清單頂端（沒有 git repo 的 space 也有）：左邊是「Runner」與所有 repo 的運作中總數，右邊是圖示按鈕。彈出的清單有「改到側欄」（收起彈出、顯示側欄的清單、記下側欄）；側欄的清單有「改回彈出」（收起側欄的清單、記下彈出）與「收起」（只收清單，Files 等上段不受影響）。上下兩段都收起時右欄才整欄收起。工具列下方的清單主體可以捲動。
- 清單是一疊 repo 群組：目前 repo（目前 space 有 repo 的話）排第一，接著是其他所有已設定的 repo，依顯示名稱排序。側欄的清單在你切換 space 後跟著換目前 repo，並在它成為目前 repo 時展開；沒有 git repo 的 space 就沒有目前 repo 群組，也不會顯示錯誤。有執行在跑但已不是已設定的 repo，仍會列出，只含運作中的執行。群組標題是顯示名稱與運作中的數量；點標題可以收合或展開。收合的其他 repo 在收起清單、重開 App 後仍維持收合；沒有紀錄的 repo 預設展開。
- 按鈕是圖示加 tooltip。群組標題右側有全部啟動、全部停止、全部重新啟動與「⋯」（按它們不會收合群組、不跳確認、沒事可做時是不可按的樣子）。tooltip 寫明範圍：全部啟動在主 worktree（其他 repo）或這個 worktree（目前 repo）；全部停止停這個 worktree（目前 repo）或所有 worktree（其他 repo）；全部重新啟動在這個 worktree（目前 repo）或主 worktree（其他 repo）。「⋯」在標題下方展開一排文字按鈕，再按一次或選了其中一項就收起：目前 repo 有重新設定、開啟腳本資料夾、編輯環境變數，其他已設定的 repo 有開啟腳本資料夾、編輯環境變數。
- 指令列：狀態圓點、名稱、worktree 資料夾名（完整路徑在 tooltip）、短狀態（啟動中、運作中、已停止、意外結束、未啟動；意外結束的結束碼或訊號在 tooltip）、看輸出圖示（未啟動的指令沒有）、重新啟動圖示（只在運作中或啟動中出現）、啟動或停止圖示。
- 全部啟動依資料夾順序，全部停止反向；全部啟動會略過已在運作的。
- **重新啟動**（指令列）：先跑這條指令的停止流程，等執行結束，再在同一個 worktree 啟動，產生新的執行；不跳確認。只在運作中或啟動中的列出現，未啟動、已停止、意外結束與「指令已移除」的列沒有。停止失敗時不啟動；兩種失敗都顯示在清單底部「〈指令〉：〈原因〉」。進行中那一列的按鈕變灰，其他列照常。從其他 repo 的群組重新啟動，新的執行在主 worktree。進行中收起彈出清單時，如果還沒啟動，指令會停在已停止、不會自己啟動；側欄不受影響。
- **全部重新啟動**（群組標題）：只重新啟動按下當時運作中（含啟動中）的指令，沒在運作的指令不碰、不會被啟動。先依指令的相反順序全部停完，再依指令順序逐條啟動，不等前一條開始服務。停止失敗的那一條不啟動，其餘照樣啟動；啟動失敗也不影響下一條。做完後失敗的與「檢查終端機沒帶起」的合成清單底部一行。進行中整份清單的按鈕都變灰、不能再按任何單條動作，不跳確認。
  - 範圍：目前 repo 只算這個 worktree 的執行，另一個 worktree 跑的執行不動；其他 repo 只算主 worktree 的執行，不在主 worktree 的執行與「指令已移除」的列沒有重新啟動、也不會被停。
  - 在彈出的清單，進行中底部顯示「重新啟動中，收起清單會停在已停止」，做完消失；側欄與單條重新啟動不顯示。進行中收起彈出清單，還沒做的啟動會取消，指令停在已停止、不會自己啟動，按全部啟動可以補回；側欄不受影響。
- 在任何 space 都能啟動、停止任何已設定的 repo；啟動一律跑在那個 repo 的主 worktree（見「repo 路徑」）。其他 repo 的群組可以單條啟動、停止、全部啟動、全部停止、看輸出、開啟腳本資料夾、編輯環境變數；重新設定與初始設定只在目前 repo 的群組。
- 同一條指令在這個 repo 的另一個 worktree 運作中時，該列顯示「在〈資料夾名〉跑」加一顆切換圖示（tooltip 是「停止那邊、改啟動這邊」）。其他 repo 不在主 worktree 的執行另外成列並標明 worktree，可以停止與看輸出。
- 看輸出：運作中開 Herdr 的 peek；已結束開唯讀文字視窗（可捲動、選取，有「複製全部」）。
- 沒有指令的 repo 顯示初始設定按鈕：開一個 `runner-setup` 分頁跑 Claude Code 並送出 `/home:runner-setup`，這需要作者的個人層 plugin；沒有的話請照上面手寫腳本。其他 repo 的群組照樣列出。
- 「開啟腳本資料夾」按鈕會在 Finder 打開這個 repo 的腳本資料夾。
- **環境變數視窗**（「編輯環境變數」按鈕，在每個已設定 repo 群組的「⋯」裡，目前 repo 與其他 repo 都有，在任何 space 都能開）列出這個 repo 環境變數檔裡的變數，直接改值。按下去會另開一個視窗，清單不關，彈出與側欄都一樣。打開它不需要 repo 路徑，路徑失效的群組照樣能開；已不是已設定 repo、只剩執行的群組沒有這顆按鈕。
  - 段落：repo 共用的 `env` 在最上面（標題「〈顯示名稱〉共用」），接著每條指令自己的 `env`，順序同清單上的指令順序（標題是指令名稱）。檔案不存在、或裡面沒有變數的段落不列。整個 repo 都沒有變數時只顯示「沒有可修改的變數，用重新設定產生」與關閉按鈕。
  - 每個變數一列：勾選框、變數名稱、單行文字框，文字框裡是去掉引號的值；檔案裡寫在它上方的說明註解顯示在旁邊，字較小、顏色較淡。未啟用的變數（被註解掉的 `# KEY=VALUE`）顯示它原本留的值，可以先改再勾。視窗認不出來的行（`export`、值含 `$` 或反引號、行尾還有註解、多行值）不顯示，也不會被改動。
  - 「儲存」把所有改過的檔一次寫回並關掉視窗；沒有修改時不可按。「取消」或關掉視窗直接放棄修改，不會詢問。只有被動到的那幾行會變，註解、空行、順序與沒動到的行的引號都逐字不變。值只含英數與 `_ . / : , @ % + -` 時不加引號，其餘用單引號括起來；空值寫成 `KEY=`，和未啟用的變數是兩種狀態。視窗不驗證值的內容。
  - 視窗開著時檔案在外面被改過，儲存不會蓋掉它：已經能寫的檔照寫，視窗不關，顯示「〈段落標題〉的環境變數檔在外面被改過，沒有儲存」，按「重新讀取」會放棄還沒存的修改並重讀所有檔。
  - 視窗固定寫著「下次啟動才生效；正在跑的執行不受影響」：儲存不會重新啟動或提示任何執行。視窗不能新增或刪除變數、改名稱或改說明註解；要新增變數請用重新設定（`/home:runner-setup` 會保留你設過的值），或在 runner 外面自己開檔。不再有編輯器分頁，runner 也不會建立環境變數檔。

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
