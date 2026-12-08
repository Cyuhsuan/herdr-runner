# herdr-runner

English | [繁體中文](README.zh-TW.md)

A mod for Herdr App: `runner`.

A popup that lists the commands of the repo your current space belongs to (API, admin site, database container...) and starts or stops each one with a button. The list is made of collapsible repo groups: the current repo first, then the other repos with their running runs. Every start is an `hc` background terminal, so no pane or tab opens. The list shows whether each run is still alive, crashed, or stopped by you, lists runs of other repos too, and lets you look at the output at any time. The popup's text is in Traditional Chinese.

![Runner](preview.png)

## Requirements and limits

- It needs herdr-core's `hc` (the one on your PATH, or `~/.local/bin/hc`) and `bash`.
- It only tracks runs it started itself. Things you start by hand in a terminal are not listed.
- No restart on crash, no start at boot, no notification when a run ends, no port numbers or health checks (it only looks at whether the program listens on a TCP port, see Starting state).
- After a reboot, background terminals are gone or ended; ended ones show as stopped or crashed, gone ones as not started, never as running.
- The stop flow (your `stop.sh`, then Ctrl-C, then kill) runs in a background terminal of its own, so closing the popup does not interrupt it; `stop.sh` output is not shown.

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

## Script folder

Commands come from a folder outside any repo, so nothing is committed:

```
~/.config/runner/
  <repo id>/               # the main worktree's folder name
    name                   # optional: the display name (first line)
    env                    # optional: environment variables shared by the repo's commands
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
- `name`, `env` and the per-command `env` are files, not folders, so they are never listed as commands.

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

The edit-environment-variables button (see Use) opens the repo's `env` for you.

## Starting state

A running run has two stages. From pressing start until the main program serves, it reads 啟動中 (in the working colour); then it reads 運作中 (in the done colour). Building, waiting for a dependency and the first seconds of the main program all count as 啟動中. 啟動中 is still running: it blocks a second start, counts as a worktree conflict, can be stopped and its output viewed, and counts in the group and total numbers. A run that ends reads stopped or crashed as before, whether or not it ever got to 運作中.

How "serves" is decided (a small check terminal, started right after the run, looks every 2 s; it has no time limit and ends when the run does):

- The foreground program, or any process it started, has a TCP LISTEN socket. No port number is needed.
- The foreground program is `docker`: entering it is enough (databases, SFTP).
- `READY_WHEN=exec` in the command's `env` (or the repo's): the foreground program is no longer a shell, which is enough. A TCP LISTEN counts as well. The default is `READY_WHEN=listen`, the first two rules only.

Once ready, the run keeps 運作中 even if it stops listening for a moment. The result is stored as the label `runner.ready=1` on the run's terminal, so it holds with the popup closed.

A run stays 啟動中 forever when:

- the program listens on no TCP port, is not `docker`, and the command does not declare `READY_WHEN=exec` (a background worker, for example);
- it declares `READY_WHEN=exec` but `start.sh` ends with `exec` of a shell, or never gets to its `exec`, and nothing it started listens either (a failing build stays 啟動中 until it ends and shows crashed);
- the check terminal could not be started (the popup says why);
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

A run that ended after you pressed stop is shown as "stopped", whatever its exit code. Ctrl-C usually ends a run with signal 2 and no exit code, so the popup shows the signal. A run that ended without you stopping it is shown as "crashed" with its exit code (or the signal).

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

- The list is a stack of repo groups. Each group's title is the display name and the number of running runs; click the title to fold or unfold it. The current repo's group comes first and is expanded every time the popup opens; a folded other repo stays folded after closing the popup and restarting the App.
- In the current repo's group: one row per command: a status dot, the name, the status (starting, running, stopped, crashed with the exit code, never started) and a start or stop button.
- Start all and stop all work in folder order and in reverse. Start all skips what is already running.
- If the same command runs in another worktree of the repo, the row says so and offers "stop that one, start this one".
- The output button opens Herdr's peek for a running command, and a read-only text window (scrollable, with a copy-all button) for an ended one.
- The groups of other repos list only their running runs (no commands to start), each with a stop button.
- A repo with no commands shows a setup button. It opens a `runner-setup` tab running Claude Code with `/home:runner-setup`, which needs the author's personal-layer plugin. Without it, write the scripts by hand as above.
- The open-script-folder button opens the repo's script folder in Finder.
- The edit-environment-variables button (on a configured repo) creates `<repo id>/env` with only explanatory comments if it is missing, then opens it in a `runner-env` tab of the current space with the script folder as working directory, and closes the popup. The editor is, in order: `$EDITOR` of your login shell (if that shell is not sh, bash or zsh, for example fish or tcsh, `/bin/zsh` is asked for the login environment instead), then `nvim`, then, if neither exists, Finder opens the script folder and the popup says nvim was not found. `$EDITOR` must be a terminal editor that stays in the foreground, such as nvim or vim; a wrapper script such as `code -w` is not supported (the tab would be taken for a bare shell and replaced). Pressing the button again switches to the tab while the editor is still running; if only a shell is left, a fresh tab replaces it.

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
