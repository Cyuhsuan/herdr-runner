#!/bin/bash
# The whole stop flow of one run: stop.sh (30 s at most), 5 s of grace, Ctrl-C, kill 10 s later.
# runner starts this in a background hc terminal of its own (`hc run --bg --no-parent`), so closing the popup cannot cut it short.
# bash 3.2 compatible (macOS). Input is the environment:
#   RUNNER_TERMINAL, RUNNER_PID, RUNNER_ROOT, RUNNER_REPO, RUNNER_COMMAND  the run to stop (stop.sh gets these too)
#   RUNNER_STOP_SCRIPT   path of the command's stop.sh; empty goes straight to Ctrl-C
#   RUNNER_ENV_REPO, RUNNER_ENV_COMMAND  the two env files loaded for stop.sh (read now, at stop time; RUNNER_* never come from them)
#   RUNNER_AFTER        a terminal to wait for first (全部停止 stops in reverse order, one after another)
# Only for tests: RUNNER_HC, RUNNER_STOP_POLL, RUNNER_STOP_GRACE, RUNNER_STOP_SCRIPT_LIMIT, RUNNER_STOP_INTERRUPT_WAIT, RUNNER_STOP_AFTER_LIMIT.

HC="${RUNNER_HC:-$(command -v hc || echo "$HOME/.local/bin/hc")}"
POLL="${RUNNER_STOP_POLL:-0.5}"
GRACE="${RUNNER_STOP_GRACE:-5}"
SCRIPT_LIMIT="${RUNNER_STOP_SCRIPT_LIMIT:-30}"
INTERRUPT_WAIT="${RUNNER_STOP_INTERRUPT_WAIT:-10}"
AFTER_LIMIT="${RUNNER_STOP_AFTER_LIMIT:-120}"
TARGET="$RUNNER_TERMINAL"
WITH_ENV="$(dirname "${BASH_SOURCE[0]}")/run-with-env.sh" # the wrapper sits next to this script

# Gone only when hc says so: finished, no such terminal, or a kept-as-tab terminal (still live) whose foreground pid is no
# longer its runner.pid label (the same rule the runner list uses for "running"). A failed call says nothing, so the run counts as still there.
is_gone() {
  local out label fg
  out=$("$HC" get --json "$1" 2>/dev/null) || return 1
  printf '%s' "$out" | grep -Eq '"state": ?"finished"|"kind": ?"not_found"' && return 0
  printf '%s' "$out" | grep -Eq '"state": ?"live"' || return 1
  label=$(printf '%s' "$out" | grep -oE '"runner\.pid": ?"[0-9]+"' | head -1 | sed -E 's/.*"([0-9]+)"$/\1/')
  [ -n "$label" ] || return 1
  fg=$(printf '%s' "$out" | grep -oE '"foreground": ?\{[^}]*\}' | grep -oE '"pid": ?[0-9]+' | tail -1 | sed -E 's/.*: ?//')
  [ "$fg" != "$label" ]
}

# Let the stop before this one (全部停止) finish first, but never wait for ever.
if [ -n "$RUNNER_AFTER" ]; then
  begun=$SECONDS
  while ! is_gone "$RUNNER_AFTER" && [ $((SECONDS - begun)) -lt "$AFTER_LIMIT" ]; do
    sleep "$POLL"
  done
fi

if [ -n "$RUNNER_STOP_SCRIPT" ]; then
  env -u RUNNER_STOP_SCRIPT -u RUNNER_AFTER -u RUNNER_ENV_REPO -u RUNNER_ENV_COMMAND \
    bash "$WITH_ENV" "$RUNNER_ENV_REPO" "$RUNNER_ENV_COMMAND" "$RUNNER_STOP_SCRIPT" &
  script_pid=$!
  begun=$SECONDS
  while kill -0 "$script_pid" 2>/dev/null; do
    if [ $((SECONDS - begun)) -ge "$SCRIPT_LIMIT" ]; then
      kill "$script_pid" 2>/dev/null
      break
    fi
    sleep "$POLL"
  done
  wait "$script_pid" 2>/dev/null

  begun=$SECONDS
  while [ $((SECONDS - begun)) -lt "$GRACE" ]; do
    is_gone "$TARGET" && exit 0
    sleep "$POLL"
  done
  is_gone "$TARGET" && exit 0
fi

out=$("$HC" interrupt --json --timeout "$INTERRUPT_WAIT" "$TARGET" 2>/dev/null)
case "$out" in
  *'"outcome":"exited"'* | *'"outcome": "exited"'*) exit 0 ;;
esac
is_gone "$TARGET" && exit 0
"$HC" kill --json "$TARGET" >/dev/null 2>&1
exit 0
