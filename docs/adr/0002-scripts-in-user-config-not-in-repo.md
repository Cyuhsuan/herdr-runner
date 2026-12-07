# 腳本放在 `~/.config/runner/`，不進任何 repo

腳本資料夾是 `~/.config/runner/<主 worktree 資料夾名>/<指令名>/{start.sh,stop.sh}`，不在任何版控裡。個人層有兩條規則互相拉扯：「個人工具不進工作 repo」與「專案特有的腳本留在專案」。我們選前者，因為這些腳本是使用者個人的啟動方式，不是專案流程；而且放在 repo 裡又不 commit 的話，新開的 worktree 看不到它們，違反「同一個 repo 的 worktree 共用腳本」。

## Considered Options

- **各 repo 的 `.runner/`，用 `.git/info/exclude` 排除**：新 worktree 沒有這些檔案。
- **放進 home 個人層 repo 並進版控**：個人層不收專案內容。

## Consequences

- 腳本沒有版控，換電腦要重新初始設定或自己搬。
- 初始設定 skill 要寫到專案目錄外，需要在 `install-plugin.sh` 開放 `~/.config/runner/` 的讀寫權限。
