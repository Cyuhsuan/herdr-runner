# 把 repo 路徑存進腳本資料夾，讓別的 space 也能啟動

清單要列出所有已設定的 repo，並且能從任何 space 啟動它們的指令；啟動需要主 worktree 的位置當工作目錄，但腳本資料夾只用 repo 代號命名（ADR 0002），不知道 repo 在哪。我們在腳本資料夾多存一份 repo 路徑（`~/.config/runner/<repo 代號>/root`，一行絕對路徑）：在那個 repo 的 space 打開清單時，路徑不同就更新，初始設定時也寫一份。從別的 space 啟動一律跑在主 worktree。

這延伸 ADR 0002，並推翻 groups-env spec 範圍外的「從其他 repo 群組啟動指令、記住其他 repo 的路徑」。ADR 0001 不變：不記的是終端機位址，不是 repo 路徑。

## Considered Options

- **每次從開著的 space 反推**：不用存東西，但那個 repo 沒有開著的 space 就不能啟動。只當成路徑失效時的備援。
- **用上一次執行的 `runner.root` 標籤**：重開機後標籤就沒了，從沒啟動過的 repo 也沒有。

## Consequences

- 存的路徑可能過期（repo 搬走或刪掉）。失效時先從開著的 space 反推；還是找不到就停用那個 repo 群組的啟動，並提示到那個 repo 的 space 打開一次清單。停止與看輸出靠執行本身的標籤，不受影響。
- 取不到主 worktree 的 repo（bare repo）不寫這個檔，只能靠反推。
- 既有的已設定 repo 沒有這個檔，要在它的 space 打開一次清單才會補上。
