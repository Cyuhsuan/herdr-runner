# Runner

A Herdr App mod, `runner`: a popup that lists the commands of the repo the current space belongs to and starts or stops each one as an hc background terminal. The spec is `.scratch/runner/spec.md`; terms are in `GLOSSARY.md`; the design is in `docs/adr/0001` to `0004`.

![Runner](preview.png)

## What you see

A popup, 420 px wide. The popup is a stack of collapsible repo groups; the current repo's group (repo id taken from the main worktree's folder name, also for a worktree space) comes first, titled with its display name. All colours come from `theme()`: starting `working`, running `done`, stopped `dim`, crashed `blocked`, never started `muted`, removed `blocked`.

- **Not configured** (no script folder, or an empty one): 「這個 repo 還沒有設定指令」 with one 初始設定 button when the personal-layer plugin is installed in the repo, else 「請先在這個 repo 跑 `install-plugin.sh`」.
- **Configured**: an edit bar with 重新設定 (only with the plugin), 開啟腳本資料夾 and 編輯環境變數; a bulk bar with 全部啟動 and 全部停止; then one row per command, in folder-name order: a status dot, the command name, the status, 看輸出 (not for a never-started command) and one button, 啟動 or 停止. A crashed run reads 意外結束（結束碼 N）, or the signal when there is no code. A command whose folder was deleted while its run is alive reads 指令已移除 and can still be stopped; so does a removed command still running in another worktree of the same repo, with that worktree's path on the row (the group's running count matches the rows). 全部停止 covers this worktree's rows only.
- **Worktree conflict row**: when another worktree of the repo runs the same command, its row has a line 「另一個 worktree 正在跑：<root>」 and a 「停止那邊、改啟動這邊」 button.
- **Other repos' groups**: below the current repo's group, one collapsible group per other repo that has something running, titled with its display name and 運作中 N; its rows are the running runs only (command, worktree) with a 停止 button.
- **Output window**: 看輸出 on an ended run opens a read-only text window (760 px wide) with the last screen and history. Its top line is the command name, how it ended (exit code, else the signal) and the end time; 複製全部 copies the whole text.

## How it behaves

- Commands are the folders in `~/.config/runner/<repo id>/`. Each has `start.sh` and `stop.sh`, run through `run-with-env.sh` (see below), which ends in `exec bash <script> [args…]`. Optional `env` files (repo level, command level) are loaded first; `<repo id>/name` is the display name.
- Start runs `hc run --bg --no-parent --no-notify` with the worktree root as `--cwd` and the labels `runner.repo`, `runner.command`, `runner.root`; then `runner.pid` is added from `hc get`. The previous finished run of the same command in the same worktree is removed first. A running command cannot be started again.
- Stop labels the terminal `runner.stopping=1`, then hands the rest to `mods/runner/stop-flow.sh`, started with `hc run --bg --no-parent --no-notify --rm` (no `runner.*` labels, so it is never listed as a run). That script runs `stop.sh` (30 s at most, with `RUNNER_TERMINAL`, `RUNNER_PID`, `RUNNER_ROOT`, `RUNNER_REPO`, `RUNNER_COMMAND`), waits up to 5 s, sends Ctrl-C, and kills after 10 s more. A command without `stop.sh`, or one whose folder was removed, goes straight to Ctrl-C. Because the flow lives in its own terminal, closing the popup does not interrupt it; the popup only polls until the run has ended.
- Once the run has its `runner.pid`, start also hands it to a check terminal: `hc run --bg --no-parent --no-notify --rm` runs `mods/runner/ready-check.sh <terminal> <pid>` through `run-with-env.sh` (so it sees `READY_WHEN`), with no `runner.*` labels so it is never listed as a run (ADR 0005). Every 2 s it looks at the run; once the foreground program or a descendant has a TCP LISTEN, or the foreground is docker, or `READY_WHEN=exec` and the foreground is no longer a shell, it labels the run `runner.ready=1` (retrying if the label call fails) and ends; it also ends when the run does, and has no time limit. If the check terminal cannot be started the run is fine but stays 啟動中, and the popup says why.
- 全部停止 hands every flow off first, in reverse folder order, removed commands included; each flow waits for the previous one's terminal to end (`RUNNER_AFTER`), so the order holds even if the popup closes. 全部啟動 starts in folder order without waiting.
- State: **starting** = running without `runner.ready`, **running** = live, the foreground pid equals `runner.pid` and `runner.ready` is set (starting counts as running everywhere else: no second start, worktree conflict, stoppable, counted); **stopped** = over, with `runner.stopping`, whatever the exit code or signal (Ctrl-C ends with signal 2 and no exit code); **crashed** = over, without `runner.stopping`, shown with the exit code, else the signal; **idle** (未啟動) = no run on record, or the terminal is gone (after a reboot): runner stores no state of its own, so a vanished terminal cannot be told apart.
- The data comes from one `hc connect` call (`terminal.list`) because `hc ls` carries no labels and `--label` cannot match on a key alone. A failed call or an answer without a terminal list is an error shown in the popup, never an empty list. `terminals()` is only the trigger that re-reads it.

## Built from

- `mods/runner/mod.json`: a popup overlay, `place: none`, no palette entry. Open it with `herdr-app do mod.open --name runner`.
- `mods/runner/core.js`: the core. It imports nothing; hc, exec, file access and sleep are injected. API: `createRunner({ hc, exec, files, sleep, scriptsRoot, stopFlowScript, envWrapScript, readyCheckScript })` (`files` has `listDirs`, `exists`, `readText`, `writeText`) returns `list(ctx)` (a view model `{ repo, runningTotal, groups }`), `commandNames(repo)`, `start(ctx, name)`, `stop(ctx, name)`, `startAll(ctx)`, `stopAll(ctx)`, `stopThenStart(ctx, name)`, `viewOutput(ctx, name)`, `openScriptDir(ctx)`, `editEnv(ctx, { space, panes })`; plus `projectFromCommonDir`, `parseGitPaths`, `runningCount`, `personalPluginEnabled`, `entryMode`, `setupAction`, `endResult`. `ctx` is `{ repo, root }`.
- `mods/runner/run-with-env.sh`: `bash run-with-env.sh <repo env> <command env> <script> [args…]` sources the two `env` files (`set -a`, the command's after the repo's, a missing file skipped, a load error ends non-zero), restores `RUNNER_*`, then `exec bash <script> [args…]`; start, stop and the check terminal use it (ADR 0004). An ERR trap makes any failing line of an env file, not only the last, end the run non-zero.
- `mods/runner/stop-flow.sh`: the stop flow (stop.sh, grace, Ctrl-C, kill) as a bash 3.2 script, run in a background hc terminal. Input is the `RUNNER_*` environment.
- `mods/runner/ready-check.sh`: the ready check (labels `runner.ready=1` once the run serves), a bash 3.2 script run in a background hc terminal. Input is `<terminal> <pid>` and `READY_WHEN`.
- `mods/runner/main.js`: `herdr` (`exec`, `hc`, `home`, `spaces`, `panes`, `focused`, `terminals`, `theme`, `checking`, `run`, `readTextFile`, `writeTextFile`, `openOverlay`, `closeOverlay`, `props`, `settings`, `shared`, `setShared`), `gpui-kit`, `gpui-base`, `fs/promises`. `run("terminal.peek")` shows a running run; `run("tab.select")` / `run("tab.new")` / `run("tab.close")` open the setup tab and the `runner-env` tab (the old one is closed with `confirmed`); `shared()` keeps which other-repo groups are folded; `openOverlay` opens the output window. External commands: `git rev-parse`, `hc`, `sh`, `open`, `env`, `bash`.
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
- [ ] A configured repo shows 重新設定 and 開啟腳本資料夾 above the list; the second opens the script folder in Finder. (Waiting for manual check in Herdr.)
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

- `node --test` passes: the view model is `{ repo, runningTotal, groups }`; the current repo's group is first (commands with status, conflict and removed rows, `configured`, running count), other repos follow with only their running runs (newest run first), each group carries its running count, and the running total still counts every repo. (Checked.)
- `herdr-app check mods/runner` passes. (Checked.)
- [ ] The popup has no repo-name line at the top; the first group is the current repo, expanded, with a title of display name and 運作中 N. (Waiting for manual check in Herdr.)
- [ ] 全部啟動, 全部停止, 重新設定 and 開啟腳本資料夾 sit inside the current repo's group; other repos' groups list only running runs, each with 停止. (Waiting for manual check in Herdr.)
- [ ] Clicking a group title folds or unfolds it, and the count stays on the title. A folded other repo stays folded after closing the popup and restarting the App; the current repo's group is expanded on every open. (Waiting for manual check in Herdr.)

### Edit env (groups-env ticket 04)

- `node --test` passes (core: the comment-only `env` file, editor choice `$EDITOR` then nvim then Finder, switch to or replace the `runner-env` tab, the editor argv run for real) and `herdr-app check mods/runner` passes. (Checked.)
- [ ] A configured repo shows 編輯環境變數 in the edit bar; an unconfigured one does not. (Waiting for manual check in Herdr.)
- [ ] Pressing it with no `~/.config/runner/<repo id>/env` creates the file with only comments, opens a `runner-env` tab in the current space running nvim (or `$EDITOR`) on it with the script folder as working directory, and closes the popup so the keyboard is in nvim. (Waiting for manual check in Herdr.)
- [ ] Pressing it again while nvim is open switches to that tab; after quitting nvim, pressing it opens a fresh tab and the old one is gone. (Waiting for manual check in Herdr.)
- [ ] With neither `$EDITOR` nor nvim in the login shell, Finder opens the script folder and the popup shows 找不到 nvim. (Waiting for manual check in Herdr.)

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
