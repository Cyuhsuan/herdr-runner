#!/bin/bash
# Runs a script with the environment files of a run loaded: `bash run-with-env.sh <repo env> <command env> <script>`.
# Both env files are `KEY=VALUE` lines read by bash itself (set -a), the command's after the repo's so it wins; a missing file is skipped.
# The values never appear in argv: only the file paths do. The last step is exec, so the foreground process is the script itself (ADR 0004).
# A file that cannot be loaded (a syntax error, or any line that fails, not only the last one) prints the error and ends non-zero,
# which shows as 意外結束. `.` alone would report just the status of the file's last command, so an ERR trap watches every line.
# bash 3.2 compatible (macOS).
# Any arguments after the script are passed on to it (the ready check gets its target that way).
# RUNNER_* are set after the files, so they win over a file that sets the same name.

repo_env=$1
command_env=$2
script=$3

runner_vars=$(export -p | grep -E '^declare -x RUNNER_' || true)
set -a
for f in "$repo_env" "$command_env"; do
  if [ -n "$f" ] && [ -f "$f" ]; then
    trap 'echo "runner: cannot load $f" >&2; exit 1' ERR
    . "$f"
    trap - ERR
  fi
done
set +a
eval "$runner_vars"
shift 3
exec bash "$script" "$@"
