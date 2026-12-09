# Runner

A Herdr App mod, `runner`: a list of every configured repo's commands, shown as a popup or as the lower part of the side panel (the right-hand column of the layout), that starts or stops each command as an hc background terminal, from any space. The specs are `.scratch/runner/spec.md` and `.scratch/side-panel/spec.md`; terms are in `GLOSSARY.md`; the design is in `docs/adr/` (0001 to 0004, 0005 starting state, 0006 and 0007 side panel).

![Runner](preview.png)

## What you see

The list has two display modes. The **popup** is 420 px wide and opens on demand. The **side panel** is the lower part of the layout's right column (under Files, Changes and Git Graph), the layout block `runner-list` with props `{ "side": true }`; it is as narrow as 280 px and stays when you switch space. Both modes use the same layout. They can be open at the same time and do not close each other. The display mode is `shared("runner.place")` (`"popup"` by default, or `"side"`), one value for every space.

- **Toolbar** (fixed at the top, also in a space with no git repo): 「Runner」 and the running total of every repo on the left, icon buttons on the right. Popup: 改到側欄 (closes the popup, shows `runner-list`, sets `side`). Side panel: 改回彈出 (hides `runner-list`, sets `popup`) and 收起 (hides only `runner-list`). The body scrolls under it.
- **Groups**: a stack of collapsible repo groups. The current repo (repo id from the main worktree's folder name, also for a worktree space) comes first, then every other configured repo by display name (not by latest run); a repo that runs but is no longer configured is still listed with its running runs only. A space with no git repo has no current repo group and no error text. In the side panel the current repo follows the space and is expanded each time it becomes current; the popup works it out once when it opens. Other repos keep their folded state and are expanded when they have no record. All colours come from `theme()`: starting `working`, running `done`, stopped `dim`, crashed `blocked`, never started `muted`, removed `blocked`.
- **Group title**: the display name and 運作中 N on the left (clicking it folds the group); on the right the icons 全部啟動, 全部停止 and 「⋯」, which never fold the group, ask for no confirmation and are dimmed when there is nothing to do. Tooltips name the scope: 全部啟動 reads 這個 worktree (current repo) or 主 worktree (other repo); 全部停止 reads 這個 worktree or 所有 worktree. 「⋯」 expands a row of text buttons under the title and collapses on a second press or after a choice: current repo 重新設定 (only with the plugin), 開啟腳本資料夾, 編輯環境變數; another configured repo 開啟腳本資料夾, 編輯環境變數. An unconfigured current repo shows no title icons.
- **Not configured** (no script folder, or an empty one): 「這個 repo 還沒有設定指令」 with one 初始設定 button when the personal-layer plugin is installed in the repo, else 「請先在這個 repo 跑 `install-plugin.sh`」. The other repos' groups are listed as well.
- **Command row**: a status dot, the command name, the worktree folder name (full path in its tooltip), a short status, a 看輸出 icon (not for a never-started command) and one icon, 啟動 or 停止, all with tooltips. A crashed run reads 意外結束 and the exit code (or the signal) is in the tooltip. A command whose folder was deleted while its run is alive reads 指令已移除 and can still be stopped; so does a removed command still running in another worktree of the same repo, with that worktree on the row (the group's running count matches the rows). 全部停止 on the current repo covers this worktree's rows only; on another repo it covers every worktree.
- **Worktree conflict row**: when another worktree of the repo runs the same command, its row has the line 「在<folder>跑」 (full path in the tooltip) and a swap icon whose tooltip is 「停止那邊、改啟動這邊」.
- **Other repos' groups**: the main worktree's commands as rows like the current repo's (start, stop, view output, start all, stop all, open script folder, edit environment variables); runs outside the main worktree get rows of their own with the worktree named (stop, view output). No re-setup or setup there. A start runs in the repo path (`<repo id>/root`, the main worktree). When it cannot be found the group says how to fix it and 啟動 and 全部啟動 are dimmed; stop and view output still work.
- **Env window** (`編輯環境變數`, ADR 0008; another copy of the mod in a dialog 640 px wide, props `{ view: "env", repo, displayName }`; it reads the files itself when it opens and keeps what it read as the base for saving): sections are the repo's shared `env` (title 「<display name>共用」) and then each command's `env` (title the command name) in the list's command order; a missing file or one with no variable is left out; with none at all it says 「沒有可修改的變數，用重新設定產生」 and offers 關閉. A row is a checkbox, the name, a one-line text box (the value without quotes) and the comment above the variable, smaller and dimmer; a disabled variable (`# KEY=VALUE`) shows the value it kept. Lines the window cannot read are not shown and never touched. A fixed line says 「下次啟動才生效；正在跑的執行不受影響」. 取消 and 儲存 sit at the bottom and do not scroll; 儲存 is dimmed with no change, writes every changed file, closes the window on success and starts, stops or says nothing about any run. When a file changed outside, it is not overwritten: the others are written, the window stays and says 「<section title>的環境變數檔在外面被改過，沒有儲存」 with 重新讀取, which drops the unsaved edits and rereads everything. No add or delete button; there is no editor tab, no `$EDITOR` lookup and no env template.
- **Output window**: 看輸出 on an ended run opens a read-only text window (760 px wide) with the last screen and history. Its top line is the command name, how it ended (exit code, else the signal) and the end time; 複製全部 copies the whole text.

## How it behaves

- Commands are the folders in `~/.config/runner/<repo id>/`. Each has `start.sh` and `stop.sh`, run through `run-with-env.sh` (see below), which ends in `exec bash <script> [args…]`. Optional `env` files (repo level, command level) are loaded first; `<repo id>/name` is the display name.
- Start runs `hc run --bg --no-parent --no-notify` with the worktree root as `--cwd` and the labels `runner.repo`, `runner.command`, `runner.root`; then `runner.pid` is added from `hc get`. The previous finished run of the same command in the same worktree is removed first. A running command cannot be started again.
- Stop labels the terminal `runner.stopping=1`, then hands the rest to `mods/runner/stop-flow.sh`, started with `hc run --bg --no-parent --no-notify --rm` (no `runner.*` labels, so it is never listed as a run). That script runs `stop.sh` (30 s at most, with `RUNNER_TERMINAL`, `RUNNER_PID`, `RUNNER_ROOT`, `RUNNER_REPO`, `RUNNER_COMMAND`), waits up to 5 s, sends Ctrl-C, and kills after 10 s more. A command without `stop.sh`, or one whose folder was removed, goes straight to Ctrl-C. Because the flow lives in its own terminal, closing the list does not interrupt it; the list only polls until the run has ended.
- Once the run has its `runner.pid`, start also hands it to a check terminal: `hc run --bg --no-parent --no-notify --rm` runs `mods/runner/ready-check.sh <terminal> <pid>` through `run-with-env.sh` (so it sees `READY_WHEN`), with no `runner.*` labels so it is never listed as a run (ADR 0005). Every 2 s it looks at the run; once the foreground program or a descendant has a TCP LISTEN, or the foreground is docker, or `READY_WHEN=exec` and the foreground is no longer a shell, it labels the run `runner.ready=1` (retrying if the label call fails) and ends; it also ends when the run does, and has no time limit. If the check terminal cannot be started the run is fine but stays 啟動中, and the list says why.
- 全部停止 hands every flow off first, in reverse folder order, removed commands included; each flow waits for the previous one's terminal to end (`RUNNER_AFTER`), so the order holds even if the popup closes. 全部啟動 starts in folder order without waiting.
- State: **starting** = running without `runner.ready`, **running** = live, the foreground pid equals `runner.pid` and `runner.ready` is set (starting counts as running everywhere else: no second start, worktree conflict, stoppable, counted); **stopped** = over, with `runner.stopping`, whatever the exit code or signal (Ctrl-C ends with signal 2 and no exit code); **crashed** = over, without `runner.stopping`, shown with the exit code, else the signal; **idle** (未啟動) = no run on record, or the terminal is gone (after a reboot): runner stores no state of its own, so a vanished terminal cannot be told apart.
- The data comes from one `hc connect` call (`terminal.list`) because `hc ls` carries no labels and `--label` cannot match on a key alone. A failed call or an answer without a terminal list is an error shown in the list, never an empty list. `terminals()` is only the trigger that re-reads it.

## Built from

- `mods/runner/mod.json`: `place: none` with a popup overlay, no palette entry. The same mod is also the layout block `runner-list` (props `{ "side": true }`, id `SIDE_BLOCK` in `main.js`); `props().side` tells the two apart. Open the popup with `herdr-app do mod.open --name runner`; the side block is shown and hidden with `layout.show` / `layout.hide`.
- Display mode: `shared("runner.place")`, `"popup"` (default) or `"side"`, read by `my-tabs`' Runner button in herdr-beacon. The layout (right column: upper `panel-body` stack, lower `runner-list`, both by `weight`, min 160, the lower one hidden by default) lives in herdr-beacon; the side panel's visibility and the split are Herdr's layout click record, one per layout, not per space.
- Repo path: the file `~/.config/runner/<repo id>/root` (the main worktree's absolute path). Runner writes it when the list is opened in that repo's space and `/home:runner-setup` writes it on setup; a start from another repo's group runs there.
- `mods/runner/icons/` and `mods/runner/NOTICE`: the SVG icons (Lucide, one drawn here) and their source and license.
- `mods/runner/core.js`: the core. It imports nothing; hc, exec, file access and sleep are injected. API: `createRunner({ hc, exec, files, sleep, scriptsRoot, stopFlowScript, envWrapScript, readyCheckScript })` (`files` has `listDirs`, `exists`, `readText`, `writeText`) returns `list(ctx)` (a view model `{ repo, runningTotal, groups }`), `commandNames(repo)`, `start(ctx, name)`, `stop(ctx, name)`, `startAll(ctx)`, `stopAll(ctx)`, `stopThenStart(ctx, name)`, `viewOutput(ctx, name)`, `openScriptDir(ctx)`, `readEnvWindow(repo)`, `saveEnvWindow(sections, changes)`; plus `parseEnvFile`, `quoteEnvValue`, `applyEnvEdits`, `projectFromCommonDir`, `parseGitPaths`, `runningCount`, `personalPluginEnabled`, `entryMode`, `setupAction`, `endResult`. `ctx` is `{ repo, root }`.
- `mods/runner/run-with-env.sh`: `bash run-with-env.sh <repo env> <command env> <script> [args…]` sources the two `env` files (`set -a`, the command's after the repo's, a missing file skipped, a load error ends non-zero), restores `RUNNER_*`, then `exec bash <script> [args…]`; start, stop and the check terminal use it (ADR 0004). An ERR trap makes any failing line of an env file, not only the last, end the run non-zero.
- `mods/runner/stop-flow.sh`: the stop flow (stop.sh, grace, Ctrl-C, kill) as a bash 3.2 script, run in a background hc terminal. Input is the `RUNNER_*` environment.
- `mods/runner/ready-check.sh`: the ready check (labels `runner.ready=1` once the run serves), a bash 3.2 script run in a background hc terminal. Input is `<terminal> <pid>` and `READY_WHEN`.
- `mods/runner/main.js`: `herdr` (`exec`, `hc`, `home`, `spaces`, `panes`, `focused`, `terminals`, `theme`, `checking`, `run`, `readTextFile`, `writeTextFile`, `openOverlay`, `closeOverlay`, `props`, `settings`, `shared`, `setShared`), `gpui-kit`, `gpui-base`, `fs/promises`. `run("terminal.peek")` shows a running run; `run("tab.select")` / `run("tab.new")` / `run("tab.close")` open the setup tab; `shared()` keeps which other-repo groups are folded; `openOverlay` opens the output window and the env window. External commands: `git rev-parse`, `hc`, `sh`, `open`, `env`, `bash`.
- `test/core.test.js` with `test/fake-world.js` (fake hc, exec and files) and `test/stop-flow.test.js` (runs `stop-flow.sh` under `/bin/bash` with a fake `hc`) and `test/run-with-env.test.js` (runs `run-with-env.sh` under `/bin/bash`) and `test/ready-check.test.js` (runs `ready-check.sh` under `/bin/bash` with a fake `hc`, `ps` and `lsof`) and `test/starting.test.js` (starting status through the core): `node --test`.

## Watch out

- A mod cannot import files outside its own folder, so other mods cannot reuse `core.js`.
- Neither `exec` nor `hc run` has an `env` option: the stop flow gets its variables through `env VAR=... bash stop-flow.sh`.
- Herdr cancels a popup's unfinished tasks when it closes, so nothing that must finish (the stop flow) may run on the popup's tasks. That is why it lives in its own background terminal.
- `init()` runs for real under `herdr-app check`; `main.js` returns before any side effect when `checking()`.

## Done when

Each ticket under `.scratch/runner/issues/` adds its own lines here.

### Ticket 01: single command start and stop

- `herdr-app check mods/runner` passes. (Checked.)
- `node --test` passes. (Checked.)
- [ ] With a script folder `~/.config/runner/<repo id>/10-sleep/` holding `start.sh` (`exec sleep 600`) and `stop.sh` (empty), `herdr-app do mod.open --name runner` shows the repo's group (titled with the display name, or the repo id) and one row 10-sleep, 未啟動, with a 啟動 button. (Waiting for manual check in Herdr.)
- [ ] Pressing 啟動 turns the row to 運作中 and the button to 停止, without opening a pane or tab. (Waiting for manual check in Herdr.)
- [ ] Pressing 停止 turns the row to 已停止 within about 20 s. (Waiting for manual check in Herdr.)
- [ ] Starting a command whose start.sh ends with `exit 3` shows 意外結束（結束碼 3）. (Waiting for manual check in Herdr.)
- [ ] With no script folder the popup shows the not-configured text. (Waiting for manual check in Herdr.)

### Ticket 03: view output

- `herdr-app check mods/runner` passes and `node --test` passes. (Checked.)
- [ ] A running command shows a 看輸出 button; pressing it opens Herdr's peek over the tab with the live screen. (Waiting for manual check in Herdr.)
- [ ] After stopping a command, or when one ends with `exit 3`, 看輸出 opens a read-only text window with the last screen; it scrolls and its text can be selected. (Waiting for manual check in Herdr.)
- [ ] The window's top line shows the command name, the exit code (or the signal when there is no code) and the end time, with a 複製全部 button that copies the whole text. (Waiting for manual check in Herdr.)
- [ ] A never-started command shows no 看輸出 button. (Waiting for manual check in Herdr.)

### Ticket 05: worktree conflict

- `herdr-app check mods/runner` passes. (Checked.)
- `node --test` passes, including the conflict and stop-then-start cases. (Checked.)
- [ ] With the same command running in worktree A, opening the popup in worktree B (same repo) shows that row with 「另一個 worktree 正在跑：<A's root>」 and a 「停止那邊、改啟動這邊」 button. (Waiting for manual check in Herdr.)
- [ ] Pressing 「停止那邊、改啟動這邊」 stops A's run (its stop.sh first), then B's row turns 運作中. (Waiting for manual check in Herdr.)

### Ticket 06: reopen, keep-as-tab, removed commands

- `node --test` passes (reopen with no earlier state, shell after keep-as-tab, vanished terminal, removed command). (Checked.)
- [x] `node --test`: a run whose command folder was deleted lists as 指令已移除 with a 停止 button, and stopping it hands the flow no `stop.sh`; a finished run of a deleted folder is not listed. (Checked.)
- [ ] Reopen Herdr App while a command runs: the popup still shows 運作中. (Waiting for manual check in Herdr.)
- [ ] Press 留成分頁 in peek, restart the machine: the row is 已停止 or 意外結束, not 運作中. (Waiting for manual check in Herdr.)
- [ ] Delete the command folder of a running command: the row reads 指令已移除 and 停止 still works. (Waiting for manual check in Herdr.)

### Ticket 04: start all, stop all, other repos

- `herdr-app check mods/runner` passes. (Checked.)
- `node --test` passes (start all in order and skipping running ones, stop all in reverse, other-repo list and stop, running total, worktree conflict reported per command). (Checked.)
- [ ] With two or more commands, 全部啟動 starts them in folder order and leaves already-running rows alone; 全部停止 stops them, last folder first. (Waiting for manual check in Herdr.)
- [ ] Run a command in another repo, then open the popup from this repo: another repo's group lists the command and worktree, and its 停止 button stops it. (Waiting for manual check in Herdr.)
- [ ] 全部啟動 on a command already running in another worktree shows the conflict as that command's error and does not stop the other one. (Waiting for manual check in Herdr.)

### Ticket 09: setup and edit buttons

- `herdr-app check mods/runner` passes and `node --test` passes (plugin detection, which entry to show, the setup tab action, opening the script folder). (Checked.)
- [x] `node --test`: the plugin check reads `<main worktree>/.claude/settings.local.json` (`enabledPlugins["home@home-local"] === true`), a missing or broken file counts as not installed; 重新設定 shows only with the plugin, 開啟腳本資料夾 always on a configured repo, and a script folder that does not exist is not created. (Checked.)
- [ ] A repo with no commands and the plugin installed shows only 初始設定; pressing it opens a `runner-setup` tab running `claude` whose first message is `/home:runner-setup`; pressing again switches to that tab. (Waiting for manual check in Herdr.)
- [ ] A repo without the plugin shows 「請先在這個 repo 跑 `install-plugin.sh`」. (Waiting for manual check in Herdr.)
- [ ] A configured repo has 重新設定 and 開啟腳本資料夾 in its 「⋯」 row (since side-panel ticket 03; they were an edit bar before); the second opens the script folder in Finder. (Waiting for manual check in Herdr.)
- [ ] Reconfiguring while a command runs leaves that run untouched. (Waiting for manual check in Herdr.)

### Ticket 10: docs and release

- `node --test` passes and `herdr-app check mods/runner` passes. (Checked.)
- `README.md`, `README.zh-TW.md` and `LICENSE` exist; the READMEs describe the script folder, the script rules and a hand-written example. (Checked against `core.js`.)
- [ ] `preview.png` is a screenshot of the popup taken in Herdr. (Waiting for the user: README and RECIPE already point to `preview.png`.)
- [ ] Every unchecked line above has been tried in Herdr. (Waiting for manual check in Herdr.)

### Review fixes: stop outlives the popup

- [x] `node --test` passes: the stop flow is handed to a background terminal with the `RUNNER_*` variables; `stop-flow.sh` runs for real under `/bin/bash` (stop.sh ends it, Ctrl-C, kill, stop.sh hang cut at its limit, no stop.sh, failing `hc get`, `RUNNER_AFTER`). (Checked.)
- [ ] Press 停止 on a command whose `stop.sh` is only a comment, then close the popup with Esc within 5 s: the run still ends about 5 s later (Ctrl-C), and its row reads 已停止 when the popup is reopened. (Waiting for manual check in Herdr.)
- [ ] 全部停止 with two running commands, close the popup straight away: both end, the last folder first. (Waiting for manual check in Herdr.)
- [ ] While a stop is in progress, `hc ls --all` shows no leftover terminal after it ends (the flow's terminal is removed with `--rm`). (Waiting for manual check in Herdr.)

### Groups and env, ticket 01: env loading

- `herdr-app check mods/runner` passes and `node --test` passes (core: start argv carries only file paths; `run-with-env.sh` and `stop-flow.sh` under real `/bin/bash`). (Checked.)
- [ ] With `~/.config/runner/<repo id>/env` holding `FOO=repo` and `<command>/env` holding `FOO=command`, a start.sh that runs `echo $FOO; exec sleep 600` shows `command` in 看輸出, and `ps` does not show the value. (Waiting for manual check in Herdr.)
- [ ] Edit an env file while the command runs: the run is untouched, and the new value shows after stopping and starting again. (Waiting for manual check in Herdr.)
- [ ] An env file with a syntax error makes the start show 意外結束, and 看輸出 shows the error. (Waiting for manual check in Herdr.)
- [ ] A stop.sh that prints `$FOO` (written to a file) gets the env value at stop time. (Waiting for manual check in Herdr.)

### Display name (groups-env ticket 02)

- `node --test` passes: the `name` file's first line (trimmed) is the display name, a missing or blank file falls back to the repo id, the view model carries the display name of the current repo and of each other repo's runs, and `name` is a file so it is not a command. (Checked.)
- `herdr-app check mods/runner` passes. (Checked.)
- [ ] With `~/.config/runner/<repo id>/name` holding a short name, each repo group's title shows it (the current repo's and another repo's own); with no `name` file the title shows the repo id. (Waiting for manual check in Herdr.)

### Repo groups (groups-env ticket 03)

- `node --test` passes: the view model is `{ repo, runningTotal, groups }`; the current repo's group is first (commands with status, conflict and removed rows, `configured`, running count), other repos follow with their running runs (superseded by side-panel ticket 01: every configured repo is listed, by display name, with its commands), each group carries its running count, and the running total still counts every repo. (Checked.)
- `herdr-app check mods/runner` passes. (Checked.)
- [ ] The popup has no repo-name line at the top; the first group is the current repo, expanded, with a title of display name and 運作中 N. (Waiting for manual check in Herdr.)
- [ ] 全部啟動, 全部停止, 重新設定 and 開啟腳本資料夾 sit in the current repo's group (since side-panel ticket 03 the first two are icons on the title and the other two are in 「⋯」); other repos' groups list their commands and runs (since side-panel ticket 01; at first only running runs). (Waiting for manual check in Herdr.)
- [ ] Clicking a group title folds or unfolds it, and the count stays on the title. A folded other repo stays folded after closing the popup and restarting the App; the current repo's group is expanded each time it becomes current (side-panel ticket 04). (Waiting for manual check in Herdr.)

### Env window, ticket 01: read-only window (`.scratch/env-window/issues/01-env-window-read-only.md`)

- `node --test` passes (core: reading variables, disabled variables, the three value forms, lines left out, comment ownership, repeated names, sections and their order, missing or empty files, `editEnv` on every configured group) and `herdr-app check mods/runner` passes. The editor flow (`runner-env` tab, `$EDITOR` / nvim lookup, the env template) is removed. (Checked.)
- [x] 編輯環境變數 opens the env window from the current repo and from another configured repo's 「⋯」; the list does not close itself, in the pop-up and in the side panel alike. (Checked in Herdr by the user, 2026-12-08.)
- [x] The window shows sections with titles, one row per variable, comments smaller and dimmer, the fixed 「下次啟動才生效；正在跑的執行不受影響」 line, scrolls when long. (Checked in Herdr by the user, 2026-12-08; scrolling was not on the checklist.)
- [ ] A repo with no variables shows 「沒有可修改的變數，用重新設定產生」 and a close button. (Not on the 2026-12-08 checklist; not checked.)

### Env window, ticket 02: edit values and save (`.scratch/env-window/issues/02-edit-values-and-save.md`)

- `node --test` passes (`test/env-save.test.js`: quoting, only the touched line rewritten, round trip, newlines dropped, final newline kept, only changed files written, a file changed outside skipped and named while the others are written, no start or stop) and `herdr-app check mods/runner` passes. (Checked.)
- [x] 取消 and 儲存 sit at the bottom and do not scroll; 儲存 is greyed out with no change. (Checked in Herdr by the user, 2026-12-08: when 儲存 can be pressed; the buttons staying put while scrolling was not on the checklist.)
- [x] After a successful 儲存 the window closes; 取消 or closing the window drops the edits without asking. (Checked in Herdr by the user, 2026-12-08: closing after a save; dropping edits on 取消 was not on the checklist.)
- [x] With the env file changed outside while the window is open, 儲存 keeps the window open and shows 「〈段落標題〉的環境變數檔在外面被改過，沒有儲存」 with 重新讀取, which drops the unsaved edits and rereads every file. (Checked in Herdr by the user, 2026-12-08.) Since the review, 儲存 cannot be pressed while a file is unsaved; only 重新讀取 and 取消 remain.

### Env window, ticket 03: enable and disable variables (`.scratch/env-window/issues/03-enable-and-disable-variables.md`)

- `node --test` passes (`test/env-save.test.js`: enabling writes `KEY=VALUE`, disabling writes `# KEY=VALUE`, other lines byte for byte, value and state changed together with the ticket 02 quoting, a disabled variable edited but left off stays a comment, enabled-empty `KEY=` differs from disabled, off then on keeps value and comment, a state-only change makes the file written) and `herdr-app check mods/runner` passes. (Checked.)
- [x] Every variable has a checkbox in front; a disabled variable's text box can be edited; 儲存 becomes pressable when only a checkbox changed. (Checked in Herdr by the user, 2026-12-08.)
- [ ] The window has no button to add or delete a variable. (Not on the 2026-12-08 checklist; not checked.)

### Env window, ticket 04: documentation and acceptance (`.scratch/env-window/issues/04-docs-and-acceptance.md`)

- README, README.zh-TW and this RECIPE describe the env window (entry on every configured group, what it can and cannot do, takes effect on the next start, new variables through re-setup) and no longer mention the editor tab, with the terms of `GLOSSARY.md`. (Checked.)
- [ ] `preview.png` is a screenshot taken in Herdr after installing, showing the current list. (Not done: the image is untouched here and is put off with the side panel's one.)
- [x] Open the env window from the pop-up list and from the side list (the list stays in the side panel), and from another repo's group. (Checked in Herdr by the user, 2026-12-08.)
- [x] Change one command's port in a real repo, save, open the file and see only that line changed, then start the command and see the new value in effect. (Checked in Herdr by the user, 2026-12-08.)
- [x] Enable a disabled variable and save: the line is uncommented; disable it again and the line is a comment again. (Checked in Herdr by the user, 2026-12-08.)
- [x] A value with a space is saved with single quotes, and the script gets the original value at start. (Checked in Herdr by the user, 2026-12-08: the single quotes in the file; the value the script gets rests on the review's bash 3.2 round trip.)
- [x] With the window open, change the same file outside: 儲存 is refused, the message names the section, and 重新讀取 shows the outside change. (Checked in Herdr by the user, 2026-12-08.)
- [x] A command with no variables (for example only a database container) is not in the window. (Checked in Herdr by the user, 2026-12-08.)
- [x] After a re-setup the values changed in the window are still there. (Checked in Herdr by the user, 2026-12-08.)
- [x] No `runner-env` tab appears any more. (Checked in Herdr by the user, 2026-12-08.)

### Starting state, ticket 01: show 啟動中 from runner.ready (`.scratch/starting-state/issues/01-starting-status.md`)

- `node --test` passes (`test/starting.test.js`: no `runner.ready` is starting, with it running, ended runs unchanged; starting blocks a second start, counts as a worktree conflict, can be stopped and peeked at, counts in group and total; other repos' runs carry the status). (Checked.)
- `herdr-app check mods/runner` passes. (Checked.)
- [ ] Start a command: its row reads 啟動中 in the working colour; run `hc label <terminal> runner.ready=1` and it turns 運作中 in the done colour without reopening the popup. (Waiting for manual check in Herdr.)
- [ ] A run in another repo's group shows the working dot while 啟動中 and the done dot once 運作中. (Waiting for manual check in Herdr.)

### Starting state, ticket 02: ready check (`.scratch/starting-state/issues/02-ready-check.md`)

- `node --test` passes (core: ready-check terminal handed off after `runner.pid`, no `runner.*` label, failure carried back; `ready-check.sh` run for real with a fake hc, ps and lsof: listening descendant, docker, `READY_WHEN=exec`, finished or mismatched pid, no time limit) and `herdr-app check mods/runner` passes. (Checked.)
- [ ] After pressing 啟動 on a command whose program listens on a port, `hc ls` shows a short-lived unlabelled background terminal running `ready-check.sh`; once the program listens, the run gets `runner.ready=1` (`hc get <t>`) and the check terminal is gone. (Waiting for manual check in Herdr.)
- [ ] A command whose `env` has `READY_WHEN=exec` and whose `start.sh` ends with `exec` of a non-listening program gets `runner.ready=1` right after the exec; a docker command gets it on entering docker. (Waiting for manual check in Herdr.)
- [ ] Stopping a run before it is ready ends its check terminal without a label. (Waiting for manual check in Herdr.)

### Starting state, ticket 04: documentation (`.scratch/starting-state/issues/04-docs-and-acceptance.md`)

- README, README.zh-TW and this RECIPE describe 啟動中: the two stages, the rules for serving (TCP LISTEN of the foreground or a descendant, docker, `READY_WHEN=exec` which also accepts a LISTEN), and the cases that stay 啟動中 forever. (Checked.)
- No document outside `.scratch/` and the ADRs says 啟動中 is out of scope. (Checked.)
- `node --test` passes. (Checked.)
- [ ] Real run: work-repo-a 40-api and 10-sqlserver, work-repo-b 20-api and 10-db each show 啟動中 after start, then 運作中 once serving. (Main session and the user, in Herdr.)
- [ ] Real run: close the popup while a run is 啟動中, open it after the run is serving: it shows 運作中. (Main session and the user, in Herdr.)

### Side panel, ticket 01: list every configured repo

- `herdr-app check mods/runner` passes and `node --test` passes (every configured repo is a group, current repo first and the others by display name, no current repo, unconfigured current repo, other repo rows of the main worktree with conflict, runs outside the main worktree, repo no longer configured, other-repo actions, running counts and total). (Checked.)
- [x] In a space with no git repo the list shows the other repos' groups and no error text. (Checked in Herdr by the user, 2026-12-08.)
- [x] A configured repo with nothing running is listed with its commands 未啟動; its 啟動 button works when the repo path is known (ticket 02) and is dimmed otherwise; 停止, 看輸出 and 開啟腳本資料夾 work. (Checked in Herdr by the user, 2026-12-08.)
- [x] The current repo is the first group; the other groups keep their order by display name while runs start and stop. (Checked in Herdr by the user, 2026-12-08.)
- [x] A group's collapsed state is remembered as before; a repo with no record is expanded. (Checked in Herdr by the user, 2026-12-08.)

### Side panel, ticket 02: repo path and start from any space

- `herdr-app check mods/runner` passes and `node --test` passes (`root` written only for a configured repo with a main worktree and only when different; start, start all, stop-then-start from another repo's group run in the repo path; a stale or missing `root` is worked out from the open spaces without writing back; with none found starting is off and the hint carries the old path; stop all of another repo stops every worktree in reverse order, the current repo's only this worktree). (Checked.)
- [x] In another repo's space, 啟動 on a command of a configured repo starts it; `hc get <t>` shows its `cwd` and `runner.root` as that repo's main worktree. (Checked in Herdr by the user, 2026-12-08.)
- [x] 全部啟動 and 全部停止 on another repo's group work; 全部停止 also stops a run of that repo in a linked worktree. (Checked in Herdr by the user, 2026-12-08.)
- [ ] Rename the `root` file's path to a folder that does not exist, with that repo closed: the group shows 「找不到 repo 路徑：…，到那個 repo 的 space 打開一次清單即可補上」 and 啟動 is dimmed; open that repo's space and the list, and `root` is rewritten. (Waiting for manual check in Herdr.)

### Side panel, ticket 03: button layout

- `herdr-app check mods/runner` passes and `node --test` passes (`bulk` on each group: current repo's 全部啟動 needs a startable command and 全部停止 a running one in this worktree, an unconfigured repo has neither, another repo's 全部停止 covers any worktree and its 全部啟動 needs a usable root and an idle command). (Checked.)
- Icons are SVG files in `mods/runner/icons/`, none from another mod; the source and license are in `mods/runner/NOTICE`. (Checked.)
- [x] Every icon button shows a tooltip; 全部啟動 reads 這個 worktree for the current repo and 主 worktree for another repo, 全部停止 reads 這個 worktree and 所有 worktree. (Checked in Herdr by the user, 2026-12-08.)
- [x] The group title has 全部啟動, 全部停止 and 「⋯」 on its right; pressing them does not fold the group; with nothing to do the first two are dimmed and do nothing; no confirmation; an unconfigured current repo shows neither. (Checked in Herdr by the user, 2026-12-08.)
- [x] 「⋯」 expands a row of text buttons under the title (current repo: 重新設定, 開啟腳本資料夾, 編輯環境變數; another repo: 開啟腳本資料夾; since the env window, another configured repo also has 編輯環境變數); pressing 「⋯」 again or an item collapses it; reopening the popup shows it collapsed. (Checked in Herdr by the user, 2026-12-08.)
- [ ] A row has a dot, the name, the worktree folder name (full path in its tooltip), a short status, 看輸出 (not on a never-started row) and 啟動 or 停止; a crashed row reads 意外結束 and its tooltip has the exit code. (Waiting for manual check in Herdr.)
- [ ] A conflict line reads 「在<folder>跑」 with a swap icon whose tooltip is 「停止那邊、改啟動這邊」. (Waiting for manual check in Herdr.)
- [x] The list scrolls vertically; with the popup temporarily narrowed to 280 px nothing breaks and status colors and wording are unchanged. (Checked in Herdr by the user, 2026-12-08.)

### Side panel, ticket 04: the list in the side panel

- `herdr-app check mods/runner` passes and `node --test` passes (the current repo opens when it becomes current and the old one returns to the saved record; a current repo the user folded opens again next time; 編輯環境變數 (before the env window) closes the pop-up list and leaves the side panel's list open). (Checked.)
- Display mode: `shared("runner.place")` is `"popup"` (the default, also when unset) or `"side"`; one value for every space, kept across App restarts. Ticket 05's Runner button reads it. The layout's block for the side panel has id `runner-list` and props `{ "side": true }`; the toolbar shows and hides it with `layout.show` / `layout.hide`.
- [x] With the layout holding the `runner-list` block (props `{ "side": true }`, as beacon's layout does since ticket 05), the side list and the pop-up list can both be open and closing one leaves the other. (Checked in Herdr by the user, 2026-12-08.)
- [x] The toolbar stays at the top of the list and shows 「Runner」 with the running total of every repo; a space with no git repo has it too. (Checked in Herdr by the user, 2026-12-08.)
- [x] 改到側欄 on the pop-up list closes it, shows the side block and `runner.place` reads `side`; after restarting the App it still does. (Checked in Herdr by the user, 2026-12-08.)
- [x] 改回彈出 on the side list hides the block and sets `runner.place` to `popup`; 收起 only hides the block. (Checked in Herdr by the user, 2026-12-08.)
- [x] Switching space with the side list shown: the first group becomes the new space's repo and is expanded; the pop-up list still works out its repo once, when it opens. (Checked in Herdr by the user, 2026-12-08.)
- [x] 編輯環境變數 in the side list: the list stays and the runner-env tab opens with the keyboard in the editor; in the pop-up list the list closes. (Superseded by the env window: the editor tab is gone and the list stays open in both modes, see env window ticket 01.) (Checked in Herdr by the user, 2026-12-08.)
- [x] Starting or stopping a run updates the side list without reopening it. (Checked in Herdr by the user, 2026-12-08.)

### Side panel, ticket 07: documentation (`.scratch/side-panel/issues/07-docs-install-and-acceptance.md`)

- README, README.zh-TW and this RECIPE describe the popup and the side panel with the toolbar, every configured repo listed and operable from any space, the repo path (`root`), icon buttons with tooltips and the layout it needs (block `runner-list`, props `{ "side": true }`, `shared("runner.place")`). (Checked.)
- [ ] `preview.png` is a screenshot of the list taken in Herdr after installing (Put off by the user on 2026-12-08: the current image still shows the older layout.)

### Restart, ticket 01: restart one command (`.scratch/restart/issues/01-restart-one-command.md`)

- `node --test` passes, including `test/restart.test.js` (availability of 重新啟動 per status, removed rows and other repo groups; stop then start in the same worktree; a failed stop does not start; a failed start reports its reason). (Checked.)
- [ ] A running or starting row has a 24px 重新啟動 button (Lucide `rotate-cw`) between 看輸出 and 停止, tooltip 「重新啟動」; rows that are not running, removed rows and other-repo rows away from the main worktree show none. (Waiting for manual check in Herdr.)
- [ ] Pressing it on a real repo's command stops it, starts it again in the same worktree, and an env variable changed beforehand takes effect; no confirmation. (Waiting for manual check in Herdr.)
- [ ] While it runs, only that row's buttons are greyed; the other rows work as usual. (Waiting for manual check in Herdr.)
- [ ] A failed stop or start shows 「<command>：<reason>」 at the bottom of the list. (Waiting for manual check in Herdr.)
- [ ] From another repo's group the new run is in its main worktree. (Waiting for manual check in Herdr.)
- [ ] The pop-up and the side panel behave the same, and the row does not break at 280px. (Waiting for manual check in Herdr.)

### Restart, ticket 02: restart all (`.scratch/restart/issues/02-restart-all.md`)

- `herdr-app check mods/runner` passes and `node --test` passes, including `test/restart.test.js` (only commands running at the press, current repo skips another worktree's run, another repo only the main worktree's runs, removed rows left alone, reverse stop then ordered start, failed stop not started, failed start does not hold back the next, `bulk.restart`). (Checked.)
- [ ] The group title has four buttons: 全部啟動, 全部停止, 全部重新啟動 (same `rotate-cw` icon, tooltip 「全部重新啟動（這個 worktree）」 or 「全部重新啟動（主 worktree）」), 「⋯」; greyed when nothing can restart, hidden for an unconfigured current repo. (Waiting for manual check in Herdr.)
- [ ] While it runs every button of the list is greyed, no single action can start it, no confirmation; failures and 檢查終端機 notes join into one line at the bottom. (Waiting for manual check in Herdr.)
- [ ] In the pop-up list the bottom shows 「重新啟動中，收起清單會停在已停止」 until it is done; not in the side panel, not for one command's restart. Esc mid-way leaves the targets 已停止 and 全部啟動 brings them back. (Waiting for manual check in Herdr.)
- [ ] On a real repo, commands that were stopped are not started, order is right; from another repo's group only the main worktree's runs move. (Waiting for manual check in Herdr.)
- [ ] At 280px the group title does not break (the display name truncates earlier). (Waiting for manual check in Herdr.)

### Restart, ticket 03: documentation and acceptance (`.scratch/restart/issues/03-docs-and-acceptance.md`)

- README, README.zh-TW and this RECIPE describe 重新啟動 and 全部重新啟動 (where each button is and when it shows, scope for the current repo and other repos, closing the popup mid-way stops at 已停止), with the terms of `GLOSSARY.md`; the "automatic restart" out-of-scope line in README.zh-TW reads 自動重新啟動. (Checked.)
- `node --test` passes and `herdr-app check mods/runner` passes. (Checked.)
- [ ] `preview.png` shows one more button on a command row and on a group title. (Not done: the file is not in the repo and is put off with the side panel's one; needs a screenshot taken in Herdr.)
- [ ] Run every manual item of Restart tickets 01 and 02 above in Herdr once. (Waiting for manual check in Herdr; the step list is in the ticket's Answer.)
