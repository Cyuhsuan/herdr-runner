# env-window 正確性審查（correctness）

審查範圍：`git diff main...env-window`（`mods/runner/core.js`、`mods/runner/main.js`、`test/`）。只看正確性。

## 問題

### 1. 〔中〕〔正確性〕多行引號值裡長得像 `KEY=VALUE` 的行被當成變數，改了它會把整個檔改壞
- 位置：mods/runner/core.js:143（`parseEnvFile` 逐行比對，不追蹤引號狀態）、mods/runner/core.js:125
- 觸發情境：檔案裡有一個多行的單引號值，例如
  ```
  MSG='line1
  FOO=bar
  line3'
  ```
  bash source 後只有 `MSG`，`FOO` 根本不存在。但 `parseEnvFile` 回傳 `[{ name: "FOO", value: "bar", line: 1 }]`，視窗會列出 `FOO`。使用者把它改成 `x y` 後，`applyEnvEdits` 寫出 `MSG='line1\nFOO='x y'\nline3'`，裡面多出的 `'` 打斷了原本的引號。實測 bash 3.2：`line 2: y\nline3: command not found`，ERR trap 觸發，`run-with-env.sh` 因此結束並回傳非 0，這個 repo 的每條指令啟動都會變成意外結束。`# FOO=bar` 出現在多行值裡也有同樣的問題（會被當成未啟用的變數，而且勾選後會改到值的內容）。
- 證據：spec「讀檔：怎麼認一行」寫明多行值屬於認不出來的行，「不顯示、不改動」；ADR 0008 Consequences 也寫「多行值…不顯示，也不改動」。重現腳本：/private/tmp/claude-501/s/732799203885/scratchpad/partial.mjs（最後兩行）。
- 建議修法：`parseEnvFile` 先掃一遍，記下哪些行落在沒有閉合的單引號或雙引號（以及行尾 `\` 接續）裡面，這些行一律不認成變數，也不算說明註解。另外補一條測試：多行值中間那行不出現在結果裡，`applyEnvEdits` 對它不起作用。
- 信心：確定（觸發條件是檔案裡有多行值；目前實際的檔案都沒有，所以發生機率低）
- 處理：已修（本批 commit；測試：parseEnvFile leaves out the lines inside a multi-line quoted value…、applyEnvEdits does nothing to a line inside a multi-line value）

### 2. 〔中〕〔正確性〕只存成一部分後，視窗的比對基準沒有更新：「儲存」仍然可按，再按一次會把自己剛寫成功的檔報成「在外面被改過」
- 位置：mods/runner/main.js:297（`saveEnv`）、mods/runner/main.js:336（`dirty`）、mods/runner/core.js:426（`saveEnvWindow`）
- 觸發情境：改了 A、B 兩個檔，B 在外面被改過。第一次按儲存：A 寫入，B 列為 stale，視窗不關。這時 `e.sections` 裡 A 的 `text` 還是舊內容，`envChanges()` 也還算出 A 的修改，所以「儲存」仍然亮著。使用者如果沒按「重新讀取」而是再按一次儲存，A 會拿舊基準去寫，被拒絕；重新讀到的內容是 runner 自己寫進去的，跟基準不同，於是 A 也被列為 stale，畫面顯示「〈A〉的環境變數檔在外面被改過，沒有儲存」。這段訊息是錯的，A 其實已經存好了。實測：第一次 `{ saved: ['api共用'], stale: ['10-db'] }`，第二次 `{ saved: [], stale: ['api共用', '10-db'] }`。
  同樣的狀況也會出現在 core.js:437 的 `throw e`（寫入因為內容不同以外的原因失敗，例如權限）：前面的檔已經寫入，迴圈中斷、後面的檔不再嘗試，畫面只顯示錯誤訊息，基準也一樣沒有更新。
- 證據：spec「寫回」寫「已寫成功的檔維持已寫入；視窗不關，顯示…與『重新讀取』」。現在的寫法在後續操作時會把已寫入的檔誤報成外部修改。重現腳本：/private/tmp/claude-501/s/732799203885/scratchpad/partial.mjs。
- 建議修法：二選一。(a) `saveEnvWindow` 回傳每個已寫入檔的新內容，main.js 把那些段落的 `text` 換成新內容，並把變數的 `value`／`enabled` 更新成目前值，這樣 `dirty` 只剩沒寫成的檔；(b) 有 stale 或錯誤時把「儲存」停用，只留「重新讀取」。另外 `throw e` 的情況可以改成記下錯誤後繼續處理其他檔，最後一起回報。
- 信心：確定
- 處理：已修（本批 commit，採修法 b：有提示時「儲存」不可按，只留「重新讀取」與「取消」；main.js 畫面邏輯，不在測試 seam 內，無新增測試）

### 3. 〔輕〕〔正確性〕值裡有 U+2028／U+2029 時，存檔後這個變數會從視窗消失
- 位置：mods/runner/core.js:125（`VAR_LINE` 的 `.`）、mods/runner/core.js:163（`quoteEnvValue` 只去掉 `\r\n`）
- 觸發情境：貼上的值含 U+2028（LINE SEPARATOR）。`quoteEnvValue` 寫成 `K='… …'`，bash 讀得到正確的值，但 JS 的 `.` 不比對 U+2028／U+2029，所以下次讀檔時這一行認不出來，這個變數從視窗消失，之後在視窗裡改不到。fuzz 412 個值只有這一個不一致。
- 證據：fuzz 腳本 /private/tmp/claude-501/s/732799203885/scratchpad/fuzz.mjs。
- 建議修法：`quoteEnvValue` 和 `applyEnvEdits` 的比較都改成去掉 `/[\r\n  ]/g`，或讓 `VAR_LINE`／`OFF_LINE` 改用 `[^\n]*`（加 `s` flag）。
- 信心：確定（發生機率很低）
- 處理：已修（本批 commit；測試：a value with U+2028 or U+2029 is written without them…）

## 查過、沒有問題的項目

- 來回一致：用隨機值（含 `'`、`\`、空白、`#`、`$`、`"`、反引號、`!`、`~`、`=`、`;`、tab、非 ASCII、空值）跑 `applyEnvEdits` 寫回，再用 macOS 的 `/bin/bash` 3.2 `set -a; .` 讀回來。除了第 3 項以外，parse 結果和 bash 的值都等於輸入（字面值，不展開 `$`、`~`，包括 `a:~/b`）。`'\''` 的拆解是唯一的，`replaceAll` 不會對錯位置。
- `literalOf` 偏保守：隨機產生 557 個它認得的原始寫法，bash 讀到的值全部和它算出的字面值相同；行尾接註解或第二個指令、`'a'b'c'`、`export`、`KEY+=`、開頭有空白的行都認不出來，所以不會被改動。
- CRLF：`.` 不比對 `\r`，CRLF 檔的每一行都認不出來，視窗顯示沒有變數，不會寫壞檔案（可以接受的保守行為）。
- 結尾換行：`split("\n")`／`join("\n")` 保留有無。
- 啟用與關掉：只加上或去掉 `# `，值和原本的引號寫法都不變；值變了才整行改寫。
- `saveEnvWindow` 的比對：基準是讀檔時的 `text`，寫入時交給 `writeTextFile` 的 `expected`；檔案被刪掉時 `readText` 回傳 null，也會正確列為 stale。
- `InputState.new` 在 `cx.spawn` 的 task 裡建立：gpui-kit.d.ts 寫明 retained 物件可以在「init、event handler 或 task」裡建立（例如 `cx.new`、`show_fps_monitor`），Herdr 自己的 `mods/files/main.js` 也在 spawn 裡建立 `EditorState`，可以接受。
- 重新讀取：成功時舊的 InputState 全部 `release()`，`inputs`／`enabled` 兩個 Map 換新；讀取中和讀取失敗時 `dirty` 為 false，「儲存」不可按。
- 「儲存」可按與否：值或啟用狀態有任何一項和讀到的不同才可按；改回原值後又變回不可按。
- `node --test test/*.test.js`：169 個測試全部通過。

## 審查範圍

- base：`main`；head：`env-window`（3a56dce）；改動檔案 13 個，看了 `mods/runner/core.js`、`mods/runner/main.js`、`test/`。
- 刻意沒看：`.scratch` 票檔、RECIPE.md（屬於 spec 面向）。規範與 spec 面向的問題沒有寫進來，例如目前 repo 群組在「未設定但有執行」時仍有 `editEnv`（core.js:389），這屬於 spec 面向。
- 沒有在 Herdr 裡實際操作畫面；main.js 的判斷靠讀程式碼和型別文件。

## 結論

修完再 merge。第 1 項在有多行值的檔案裡會寫出 bash 讀不了的檔，讓整個 repo 的啟動失敗；第 2 項會在部分儲存後誤報。兩項都要先修，第 3 項可以順手處理。

