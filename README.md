# herdr-runner

English | [繁體中文](README.zh-TW.md)

A mod for Herdr App: `runner`.

A list of every configured repo's commands (API, admin site, database container...) with a button to start or stop each one. It shows two ways: a **popup** you open when you want it, or a **side panel** that stays in the right-hand column of the Herdr App layout, under Files, Changes and Git Graph. The list is made of collapsible repo groups: the repo your current space belongs to first, then every other configured repo, so you can start or stop any of them from any space. Every start is an `hc` background terminal, so no pane or tab opens. The list shows whether each run is still alive, crashed, or stopped by you, and lets you look at the output at any time. Buttons are icons with tooltips. The list's text is in Traditional Chinese.

![Runner](preview.png)

## Requirements and limits

- It needs herdr-core's `hc` (the one on your PATH, or `~/.local/bin/hc`) and `bash`.
- It only tracks runs it started itself. Things you start by hand in a terminal are not listed.
- No restart on crash, no start at boot, no notification when a run ends, no port numbers or health checks (it only looks at whether the program listens on a TCP port, see Starting state).
- After a reboot, background terminals are gone or ended; ended ones show as stopped or crashed, gone ones as not started, never as running.
- The stop flow (your `stop.sh`, then Ctrl-C, then kill) runs in a background terminal of its own, so closing the list does not interrupt it; `stop.sh` output is not shown.

## Install

Copy the mod folder into Herdr App's config folder, then check it:

```sh
cp -R mods/runner ~/.config/herdr-app/mods/runner
herdr-app check ~/.config/herdr-app/mods/runner
```

If `~/.config/herdr-app/mods/runner` already exists, back it up or rename it first. Don't overwrite it.

The mod has no palette entry and no tab-bar button of its own. Open it with:

```sh
herdr-app do mod.open --name runner
```

or bind it to a key or a button, for example `{ "command": "mod.open", "args": { "name": "runner" } }` in `keys.json`.

### Side panel

The side panel needs a layout that holds the runner block. The mod itself only asks for it by name:

- block id `runner-list`, mod `runner`, props `{ "side": true }`;
- put it in the same column as Files, Changes and Git Graph, as the lower of two children, both sized by `weight` (so the other one fills the column when one is hidden), and hidden by default.

The herdr-beacon layout (a separate repo) is one (the right column is split into the upper stack of Files, Changes, Git Graph and the lower `runner-list`), and its `my-tabs` Runner button works with it. Without a layout block the list only shows as a popup. Whether the list shows in the side panel is the layout's own click record, which is one record for every space, so the list stays when you switch space and comes back after a restart.

The display mode (popup or side panel) is `shared("runner.place")`: `"popup"` (the default) or `"side"`, one value for every space, kept across restarts. The toolbar at the top of the list changes it. The Runner button of beacon's `my-tabs` reads it: in side mode it shows or hides the side list, in popup mode it opens the popup.

## Script folder

Commands come from a folder outside any repo, so nothing is committed:

```
~/.config/runner/
  <repo id>/               # the main worktree's folder name
    name                   # optional: the display name (first line)
    env                    # optional: environment variables shared by the repo's commands
    root                   # the repo path: the main worktree's absolute path, written by runner
    10-db/                 # one folder per command; the folder name is the command name
      start.sh
      stop.sh              # optional
      env                  # optional: this command's own environment variables
    20-api/
      start.sh
      stop.sh
```

- `<repo id>` is the folder name of the repo's main worktree. A worktree space finds the same scripts through it, so a new worktree needs no setup.
- Commands are listed, started and (in reverse) stopped in folder-name order. Put a number prefix on the folder (`10-db`, `20-api`) so dependencies start first.
- A repo with no folder, or an empty one, shows "not configured".
- `name`, `env`, `root` and the per-command `env` are files, not folders, so they are never listed as commands.

### Repo path

`<repo id>/root` is one line: the absolute path of the repo's main worktree. It lets you start a repo's commands from a space that belongs to another repo, always in the main worktree. You do not write it by hand:

- Opening the list from a space of a configured repo writes it (or updates it when the repo moved). An existing repo gets its `root` the first time you open the list in its space.
- Setup and re-setup (`/home:runner-setup`) write it too.
- A bare repo has no main worktree path, so it gets none.
- If the recorded path no longer exists, runner first looks for the repo among the open spaces and uses that. If it finds nothing, start and start all are dimmed and the group says how to fix it (open the list once in that repo's space); stop and view output keep working, because they only use the run's own labels.

### Display name

`<repo id>/name` is a one-line text file. Its first line, trimmed, is the display name shown as the repo group's title; with no file or a blank one the title is the repo id. Renaming touches nothing else: the script folder and running runs keep the repo id.

### Environment variables

Two optional files, both `KEY=VALUE` lines (one per line, `#` starts a comment), read by bash itself. The file is bash syntax: a value with spaces or any of `; & | $ < > ( ) #` must be wrapped in single quotes, e.g. `CS='Server=x;Database=y'`; otherwise bash cuts the value or runs the rest as a command.

- `<repo id>/env` is shared by every command of the repo.
- `<repo id>/<command>/env` belongs to one command and overrides the repo's value of the same name (the repo's file is loaded first, the command's after).
- `RUNNER_*` (the variables listed below) are set after the files, so on a name clash runner's value wins.
- Do not put passwords or keys in these files; they are plain text and are not masked or encrypted.

A missing file is skipped. Both `start.sh` and `stop.sh` see the values as ordinary `$VAR`; the start script reads the values as of start time, the stop script the values as of stop time. Changing a file does not touch a running command; the new value applies the next time you start it, and `stop.sh` already sees it when you stop. A file with any line that fails (a syntax error, a stray space around `=`) ends that start as "crashed", and the output shows the error.

Runner does this with the bundled `run-with-env.sh`: it runs `bash run-with-env.sh <repo env> <command env> <script> [args…]`, which sources the two files with `set -a` and ends with `exec bash <script> [args…]`. Only the file paths go on the command line, so the values never show in `ps`, and because of the `exec` the foreground process is still your script itself.

The edit-environment-variables button (see Use) opens the env window, where you can change these values and enable or disable the variables the setup left in the files.

## Starting state

A running run has two stages. From pressing start until the main program serves, it reads 啟動中 (in the working colour); then it reads 運作中 (in the done colour). Building, waiting for a dependency and the first seconds of the main program all count as 啟動中. 啟動中 is still running: it blocks a second start, counts as a worktree conflict, can be stopped and its output viewed, and counts in the group and total numbers. A run that ends reads stopped or crashed as before, whether or not it ever got to 運作中.

How "serves" is decided (a small check terminal, started right after the run, looks every 2 s; it has no time limit and ends when the run does):

- The foreground program, or any process it started, has a TCP LISTEN socket. No port number is needed.
- The foreground program is `docker`: entering it is enough (databases, SFTP).
- `READY_WHEN=exec` in the command's `env` (or the repo's): the foreground program is no longer a shell, which is enough. A TCP LISTEN counts as well. The default is `READY_WHEN=listen`, the first two rules only.

Once ready, the run keeps 運作中 even if it stops listening for a moment. The result is stored as the label `runner.ready=1` on the run's terminal, so it holds with the list closed.

A run stays 啟動中 forever when:

- the program listens on no TCP port, is not `docker`, and the command does not declare `READY_WHEN=exec` (a background worker, for example);
- it declares `READY_WHEN=exec` but `start.sh` ends with `exec` of a shell, or never gets to its `exec`, and nothing it started listens either (a failing build stays 啟動中 until it ends and shows crashed);
- the check terminal could not be started (the list says why);
- runner could not read the run's pid (`no-pid`), so no check terminal was started for it;
- the run was started before this version of the mod was installed: it has no check terminal and no `runner.ready`, so stop it and start it again to get 運作中.

A run can also turn 運作中 early: while `start.sh` is still building, any process it started that briefly listens on a TCP port (a build daemon such as Gradle's, for example) counts as serving, and 運作中 is never taken back. For such a command use `READY_WHEN=exec`, or stop the daemon before the final `exec`.

For a command that never listens, put `READY_WHEN=exec` in its `env`, and end `start.sh` with `exec` of the real program.

## Script rules

- Scripts are called as `bash <script>`, so they do not need the execute bit. Keep them compatible with macOS's bash 3.2 (no associative arrays, no `mapfile`, no `${var,,}`).
- The working directory is the root of the current worktree. Different worktrees run their own code.
- The environment is the login environment Herdr's core captured. If you need `.zshrc` or a particular node version, load it in the script.
- **`start.sh` must stay in the foreground: its last line is `exec <main program>`.** Put builds and other setup before the `exec`. Runner decides a run is alive by checking that the terminal's foreground process is still the one it started; a script that backgrounds the program and exits looks like it ended.
- `stop.sh` is optional. It gets these environment variables:

  | Variable | Value |
  | --- | --- |
  | `RUNNER_TERMINAL` | the run's terminal address (for `hc`) |
  | `RUNNER_PID` | the program's pid |
  | `RUNNER_ROOT` | the worktree root the run started in |
  | `RUNNER_REPO` | the repo id |
  | `RUNNER_COMMAND` | the command (folder) name |

### How stopping works

1. The terminal is labelled `runner.stopping=1`.
2. `stop.sh` runs, for 30 seconds at most.
3. Five seconds after it finishes, if the program is still there, Runner sends Ctrl-C; ten seconds later, if it is still there, it kills it.
4. Without `stop.sh` (or when the command's folder was deleted) it starts at step 3 immediately.

A run that ended after you pressed stop is shown as "stopped", whatever its exit code. Ctrl-C usually ends a run with signal 2 and no exit code, so the list shows the signal. A run that ended without you stopping it is shown as "crashed" with its exit code (or the signal).

### Example: a hand-written pair

`~/.config/runner/my-app/10-db/start.sh` (a dependency service in the foreground):

```bash
#!/usr/bin/env bash
cd docker || exit 1
exec docker compose up db
```

`~/.config/runner/my-app/10-db/stop.sh`:

```bash
#!/usr/bin/env bash
cd docker && docker compose stop db
```

`~/.config/runner/my-app/20-api/start.sh`:

```bash
#!/usr/bin/env bash
npm install
npm run build
exec node dist/server.js
```

`~/.config/runner/my-app/20-api/stop.sh` (uses the variables; the work-in-progress state is cleaned up, then Runner's Ctrl-C does the rest):

```bash
#!/usr/bin/env bash
echo "stopping $RUNNER_COMMAND of $RUNNER_REPO (pid $RUNNER_PID) in $RUNNER_ROOT"
rm -f "$RUNNER_ROOT/.server.lock"
```

## Use

- **Toolbar** at the top, always visible (also in a space with no git repo): "Runner" and the running total of every repo on the left, icon buttons on the right. In the popup: "move to side panel" (closes the popup, shows the side list, remembers side). In the side panel: "move back to popup" (hides the side list, remembers popup) and "collapse" (hides only the side list; Files and the rest are untouched). The right column folds away only when both its parts are hidden. The body under the toolbar scrolls.
- The list is a stack of repo groups: the current repo first (the repo of your current space, if it has one; in the side panel it follows the space you switch to and is expanded each time it becomes current), then every other configured repo by display name. A space with no git repo simply has no current repo group; no error. A repo that is running but is no longer configured is still listed, with its running runs only. A group's title is the display name and the number of running runs; click the title to fold or unfold it. A folded other repo stays folded after closing the list and restarting the App; a repo with no record is expanded.
- Buttons are icons with tooltips. The group title has start all, stop all, restart all and "⋯" on its right (pressing them does not fold the group; no confirmation; dimmed when there is nothing to do). Their tooltips name the scope: start all runs in the main worktree (other repo) or this worktree (current repo); stop all stops this worktree (current repo) or every worktree (other repo); restart all works in this worktree (current repo) or the main worktree (other repo). "⋯" opens a row of text buttons under the title and closes again on a second press or after choosing: re-setup, open script folder and edit environment variables for the current repo; open script folder and edit environment variables for another configured repo.
- A command row has a status dot, the name, the worktree folder name (the full path in its tooltip), a short status (starting, running, stopped, crashed, never started; a crashed run's exit code or signal is in the tooltip), a view-output icon (not for a never-started command), a restart icon (only while running or starting) and a start or stop icon.
- Start all and stop all work in folder order and in reverse. Start all skips what is already running.
- **Restart** (command row): runs the command's stop flow, waits until the run has ended, then starts it again in the same worktree, which makes a new run; no confirmation. It shows only on a running or starting row; never-started, stopped, crashed and "command removed" rows have none. If the stop fails nothing is started; a failure of either step shows at the bottom of the list as 「<command>：<reason>」. While it runs only that row's buttons are dimmed. From another repo's group the new run is in its main worktree. If you close the popup before the start is made, the command stays stopped and does not start by itself; the side panel is not affected.
- **Restart all** (group title): restarts only the commands running (starting included) at the moment you press it; commands that were not running are left alone and are not started. It stops them all in reverse command order, and only then starts them in command order, without waiting for one to begin serving. A command whose stop failed is not started and the rest still are; a failed start does not hold back the next one. Failures and check-terminal notes are joined into one line at the bottom of the list. While it runs every button of the list is dimmed, so no single action can start; no confirmation.
  - Scope: for the current repo only this worktree's runs count and a run in another worktree is not touched; for another repo only the main worktree's runs count, and runs outside the main worktree and "command removed" rows have no restart and are not stopped.
  - In the popup the bottom shows 「重新啟動中，收起清單會停在已停止」 until it is done; the side panel and a single restart show nothing. If you close the popup mid-way, the starts not yet made are cancelled and the targets stay stopped without starting by themselves; start all brings them back. The side panel is not affected.
- You can start and stop any configured repo from any space; a start always runs in the repo's main worktree (see Repo path). Start, stop, start all, stop all, view output, open script folder and edit environment variables work on another repo's group; re-setup and setup only exist on the current repo's group.
- If the same command runs in another worktree of the repo, the row reads "running in <folder>" with a swap icon (tooltip "stop that one, start this one"). For another repo, runs outside its main worktree are listed on their own rows with the worktree named; you can stop them and view their output.
- The output button opens Herdr's peek for a running command, and a read-only text window (scrollable, with a copy-all button) for an ended one.
- A repo with no commands shows a setup button. It opens a `runner-setup` tab running Claude Code with `/home:runner-setup`, which needs the author's personal-layer plugin. Without it, write the scripts by hand as above. Other repos' groups are still listed.
- The open-script-folder button opens the repo's script folder in Finder.
- The **env window** (the 編輯環境變數 button, in 「⋯」 of every configured repo's group, the current repo's or another's, from any space) lists the variables in the repo's env files and lets you change them in place. Press it and another window opens; the list stays open, in the popup and in the side panel alike. It needs no repo path, so a group whose path is missing opens it too. A repo that runs but is no longer configured has no such button.
  - Sections: the repo's shared `env` first (titled 「<display name>共用」), then each command's own `env` in the list's command order (titled with the command name). A missing file, or a file with no variables, is left out. When no file has any variable the window only says 「沒有可修改的變數，用重新設定產生」 and has a close button.
  - Each variable is a row: a checkbox, the name and a one-line text box holding the value without quotes. The comment above it in the file is shown beside it, smaller and dimmer. A disabled variable (a commented-out `# KEY=VALUE`) shows the value it kept, so you can edit it first and tick it later. A line the window cannot read (`export`, a value with `$` or a backtick, a trailing comment, a multi-line value) is not shown and never touched.
  - 儲存 writes every changed file at once and closes the window; it is dimmed while nothing changed. 取消 or closing the window drops the edits without asking. Only the touched lines change; comments, blank lines, order and the quoting of untouched lines stay byte for byte. A value is quoted with single quotes only when it contains anything other than letters, digits and `_ . / : , @ % + -`; an empty value is written `KEY=`, which is different from a disabled variable. The window does not check values.
  - If a file was changed outside while the window was open, 儲存 does not overwrite it: the files that could be written stay written, the window stays open and says 「<section title>的環境變數檔在外面被改過，沒有儲存」, and 重新讀取 drops the unsaved edits and rereads every file.
  - The window says 「下次啟動才生效；正在跑的執行不受影響」: nothing is restarted or announced. It cannot add or delete variables, rename them or edit the comments; to add one, use re-setup (`/home:runner-setup` keeps the values you set), or edit the file outside runner. There is no editor tab and runner never creates an env file.

## Herdr community

A public repo with the `herdr-mod` topic shows up at herdr.dev/mods within the hour.

| Path | What it is |
| --- | --- |
| `mods/runner/` | the mod, copied whole when installing |
| `RECIPE.md` | the spec and the "Done when" list |
| `preview.png` | the preview image |

## Development

```sh
node --test
herdr-app check mods/runner
```

`mods/runner/core.js` is the logic; it imports nothing and gets `hc`, `exec`, file access and sleep injected, so `test/core.test.js` drives it with fakes. Terms are in `GLOSSARY.md`, design decisions in `docs/adr/`.

MIT licensed, see `LICENSE`.
