#!/bin/bash
# Waits for one run to start serving, then labels it runner.ready=1 (ADR 0005): `bash ready-check.sh <terminal> <pid>`.
# runner starts this in a background hc terminal of its own, through run-with-env.sh, so READY_WHEN from the two env files is set here.
# Every 2 s it asks hc for the terminal. It ends, labelled, when the run serves:
#   - the foreground process, or any descendant of it, has a TCP LISTEN socket;
#   - the foreground is docker (entering the main program is enough);
#   - READY_WHEN=exec and the foreground is no longer a shell.
# It ends, unlabelled, when the terminal is finished or gone, or the foreground pid is not <pid> (runner.pid) any more.
# There is no time limit. A failed hc call says nothing, so it keeps waiting. bash 3.2 compatible (macOS).
# Only for tests: RUNNER_HC, RUNNER_READY_POLL.

HC="${RUNNER_HC:-$(command -v hc || echo "$HOME/.local/bin/hc")}"
POLL="${RUNNER_READY_POLL:-2}"
TARGET="$1"
PID="$2"

# pid and its descendants, one per line.
family() {
  ps -A -o pid= -o ppid= | awk -v root="$1" '
    { parent[$1] = $2 }
    END {
      mine[root] = 1
      do {
        changed = 0
        for (p in parent) if (!(p in mine) && (parent[p] in mine)) { mine[p] = 1; changed = 1 }
      } while (changed)
      for (p in mine) print p
    }'
}

# True when any process of the family of $1 listens on a TCP port.
listening() {
  local mine
  mine=$(family "$1")
  lsof -nP -iTCP -sTCP:LISTEN -Fp 2>/dev/null | sed -n 's/^p//p' | grep -Fxq -f <(echo "$mine")
}

while true; do
  out=$("$HC" get --json "$TARGET" 2>/dev/null)
  case "$out" in
    *'"state":"finished"'* | *'"state": "finished"'* | *'"kind":"not_found"'* | *'"kind": "not_found"'*) exit 0 ;;
  esac
  fg=$(printf '%s' "$out" | grep -oE '"name": ?"[^"]*", ?"pid": ?[0-9]+' | tail -1)
  if [ -n "$fg" ]; then
    name=$(printf '%s' "$fg" | sed -E 's/^"name": ?"([^"]*)".*/\1/')
    fgpid=$(printf '%s' "$fg" | sed -E 's/.*"pid": ?([0-9]+)$/\1/')
    [ "$fgpid" = "$PID" ] || exit 0
    name=${name#-}
    name=${name##*/}
    ready=""
    case "$name" in
      docker) ready=1 ;;
      bash | sh | zsh | dash | ksh | fish) ;;
      *) [ "$READY_WHEN" = "exec" ] && ready=1 ;;
    esac
    if [ -z "$ready" ] && listening "$fgpid"; then ready=1; fi
    # Ends only once the label is on; a failed label call keeps waiting and tries again next round.
    if [ -n "$ready" ] && "$HC" label --json "$TARGET" runner.ready=1 >/dev/null 2>&1; then
      exit 0
    fi
  fi
  sleep "$POLL"
done
