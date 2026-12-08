// The runner core: which commands a repo has, what state each run is in, and how to start and stop one.
// It imports nothing (not `herdr`, `gpui-*` or `node:*`), so it runs in Herdr and in Node, where test/core.test.js
// loads it. Everything it touches arrives through createRunner(): hc, exec, files, sleep.
// A run is an hc background terminal carrying `runner.*` labels (docs/adr/0001); no terminal address is stored.

/** The main worktree's folder name, from `git rev-parse --path-format=absolute --git-common-dir`. */
export function projectFromCommonDir(commonDir) {
  const dir = String(commonDir ?? "").trim().replace(/\/+$/, "");
  if (!dir.startsWith("/") || dir.includes("/.git/")) return null;
  const parts = dir.split("/").filter(Boolean);
  const last = parts[parts.length - 1];
  if (last === ".git") return parts[parts.length - 2] ?? null;
  if (last?.endsWith(".git") && last.length > 4) return last.slice(0, -4);
  return null;
}

/**
 * `{ repo, root, mainRoot }` from `git rev-parse --path-format=absolute --git-common-dir --show-toplevel`, or null.
 * `mainRoot` is the main worktree's folder (where `.claude/settings.local.json` lives), null for a bare repo.
 */
export function parseGitPaths(stdout) {
  const [commonDir, root] = String(stdout ?? "").trim().split("\n");
  const repo = projectFromCommonDir(commonDir);
  if (!repo || !root?.startsWith("/")) return null;
  const dir = commonDir.trim().replace(/\/+$/, "");
  return { repo, root: root.trim(), mainRoot: dir.endsWith("/.git") ? dir.slice(0, -5) : null };
}

/** True when the repo's Claude Code local settings enable the personal-layer plugin (`home@home-local`). */
export function personalPluginEnabled(settingsText) {
  try {
    return JSON.parse(settingsText ?? "")?.enabledPlugins?.["home@home-local"] === true;
  } catch {
    return false;
  }
}

/**
 * What the popup leads with: `setup` (only the 初始設定 button), `install-hint` (run install-plugin.sh first), or `list`
 * (the commands; 重新設定 needs the plugin, 開啟腳本資料夾 does not).
 */
export function entryMode({ configured, pluginEnabled }) {
  if (!configured) return { mode: pluginEnabled ? "setup" : "install-hint", reconfigure: false, openFolder: false };
  return { mode: "list", reconfigure: pluginEnabled, openFolder: true };
}

/** The Herdr command for 初始設定／重新設定: switch to this space's `runner-setup` tab, or open one running Claude Code with the skill. */
export function setupAction(space, root) {
  const tab = (space?.tabs ?? []).find((x) => x.named && x.name === "runner-setup");
  if (tab) return { name: "tab.select", args: { id: tab.id } };
  return { name: "tab.new", args: { name: "runner-setup", space: space.id, folder: root, argv: ["claude"], task: "/home:runner-setup" } };
}

const ENV_TEMPLATE = `# 這個 repo 所有指令共用的環境變數，啟動與停止腳本都會載入。
# 格式：每行一個 KEY=VALUE，# 開頭是註解。
# 這個檔案是 bash 語法：值含空白或 ; & | $ < > ( ) # 時要用單引號括起來，例如 KEY='a;b c'。
# 覆寫順序：這份先載入，指令資料夾裡的 env 後載入、同名時蓋過這份；RUNNER_* 一律以 runner 為準。
# 啟動腳本讀啟動時的值，停止腳本讀停止當下的值；改了之後，正在跑的執行要停止再啟動才用新值。
# 檔案寫錯時，這次啟動會顯示意外結束，不會用壞掉的值繼續跑。
# 不要放密碼或金鑰。
`;
const SHELLS = new Set(["sh", "bash", "zsh", "fish", "dash", "ksh", "tcsh", "csh", "login"]);
// The shell that reports the login environment ($EDITOR and PATH): the user's own when it is sh, bash or zsh, otherwise
// (fish, tcsh, csh, ...) /bin/zsh, else /bin/sh, because those do not take `-lc` or `$0` the POSIX way. POSIX sh syntax.
const LOGIN_SHELL = 's=${SHELL:-/bin/sh}; case "${s##*/}" in sh|bash|zsh) ;; *) s=/bin/zsh; [ -x "$s" ] || s=/bin/sh ;; esac; ';
// Runs the editor in that login shell (so PATH and $EDITOR are the real ones) and replaces that shell with it:
// $0 is the editor command, $1 the file. When the editor quits the terminal ends, so a live terminal means a live editor.
const EDITOR_SCRIPT = LOGIN_SHELL + 'exec "$s" -lc \'eval "exec $0 \\"\\$1\\""\' "$1" "$2"';
// Asks the login shell what $EDITOR and nvim are; the leading newline keeps rc-file output without one from gluing onto the first marker line.
const LOGIN_LOOKUP = LOGIN_SHELL + 'exec "$s" -lc \'printf "\\nEDITOR=%s\\n" "$EDITOR"; printf "NVIM=%s\\n" "$(command -v nvim)"\'';

const POLL_MS = 500;
const STOP_WAIT_MS = 120000; // the background flow needs 30 s + 5 s + 10 s at most; this is only a ceiling for waiting on it
const PID_TRIES = 5;
const PID_RETRY_MS = 100;

/**
 * How many runner runs are running, across every repo: runner-labelled terminals that are live and still the process we started.
 * Pure on purpose (input: hc terminal objects, output: a number), so my-tabs keeps its own copy of this function.
 */
export function runningCount(terminals) {
  return (terminals ?? []).filter(isRunning).length;
}

function isRunning(t) {
  if (!t?.labels?.["runner.repo"] || t.state !== "live") return false;
  const pid = t.labels["runner.pid"];
  return pid === undefined || Number(pid) === t.foreground?.pid;
}

/** A run in progress, starting or running (ADR 0005: starting is a part of running). */
const isAlive = (status) => status === "running" || status === "starting";

const OUTPUT_LINES = 1000;

const pad2 = (n) => String(n).padStart(2, "0");
const localTime = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
};

/** How a run ended, in words: its exit code, else the signal that ended it, else neither. */
export function endResult(exitCode, signal) {
  if (exitCode != null) return `結束碼 ${exitCode}`;
  if (signal != null) return `訊號 ${signal}（無結束碼）`;
  return "無結束碼";
}

// The top of the ended-run window: how it ended and when.
const endHeader = (t) => ({
  result: endResult(t.exit_code, t.signal),
  finishedAt: t.finished_ms != null ? localTime(t.finished_ms) : "未知",
});

const parse = (r) => {
  try {
    return JSON.parse(r?.stdout ?? "");
  } catch {
    return null;
  }
};

/**
 * @param {object} deps
 * @param {(args: string[]) => Promise<{code:number,stdout:string,stderr:string}>} deps.hc
 * @param {(command: string, args: string[], options?: {cwd?: string, timeout?: number}) => Promise<{code:number,stdout:string,stderr:string}>} deps.exec
 * @param {{ listDirs(path: string): Promise<string[] | null>, exists(path: string): Promise<boolean>, readText(path: string): Promise<string | null>, writeText(path: string, text: string): Promise<void> }} deps.files
 * @param {(ms: number) => Promise<void>} deps.sleep
 * @param {string} deps.scriptsRoot  e.g. `${home}/.config/runner`
 * @param {string} deps.envWrapScript  the mod's run-with-env.sh: loads the two env files, then execs the start or stop script
 * @param {string} deps.stopFlowScript the mod's stop-flow.sh: the whole stop flow, run in a background terminal that outlives the popup
 * @param {string} deps.readyCheckScript the mod's ready-check.sh: polls a started run and labels it runner.ready=1 once it serves
 */
export function createRunner({ hc, exec, files, sleep, scriptsRoot, stopFlowScript, envWrapScript, readyCheckScript }) {
  const scriptPath = (repo, command, file) => `${scriptsRoot}/${repo}/${command}/${file}`;
  // The env file of a repo, or of one command of it (ADR 0004).
  const envPath = (repo, command) => (command ? scriptPath(repo, command, "env") : `${scriptsRoot}/${repo}/env`);

  async function commandNames(repo) {
    const dirs = (await files.listDirs(`${scriptsRoot}/${repo}`)) ?? [];
    return [...dirs].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }

  // The name shown for a repo: the first line of its script folder's `name` file, trimmed; the repo id when there is none.
  async function displayNameOf(repo) {
    const text = await files.readText(`${scriptsRoot}/${repo}/name`);
    return text?.split("\n")[0].trim() || repo;
  }

  // Every hc terminal in full (labels, pid, exit code), in one call, keeping only the ones runner started.
  // `hc ls` is the slim view without labels and `--label` cannot match on a key alone, so this asks the core directly.
  // A failed call or an answer without a terminal list is an error: an empty list would read as "nothing is running".
  async function runs() {
    const request = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "terminal.list", params: { all: true } });
    // `hc` may be missing from sh's PATH (a mod's exec is not a login shell), so fall back to where it installs itself.
    const script = `hc=$(command -v hc || echo "$HOME/.local/bin/hc"); printf '%s\\n' "$1" | "$hc" connect`;
    const r = await exec("sh", ["-c", script, "sh", request]);
    const terminals = r.code === 0 ? parse(r)?.result?.terminals : null;
    if (!Array.isArray(terminals)) throw new Error(r.stderr?.trim() || "hc connect 沒有回傳終端機清單");
    return terminals.filter((t) => t.labels?.["runner.repo"]);
  }

  // The run still running, else the newest one (so an old shell left by 留成分頁 never hides a newer run).
  function runOf(all, { repo, root }, command) {
    const mine = all.filter((t) => t.labels["runner.repo"] === repo && t.labels["runner.command"] === command && t.labels["runner.root"] === root);
    mine.sort((a, b) => (a.created_ms ?? 0) - (b.created_ms ?? 0));
    return mine.findLast(isRunning) ?? mine[mine.length - 1] ?? null;
  }

  // running: live and still the process we started; starting until it has `runner.ready`. Anything else is over: stopped if we stopped it, crashed if not.
  function statusOf(t) {
    if (!t) return "idle";
    if (isRunning(t)) return t.labels["runner.ready"] ? "running" : "starting";
    return t.labels["runner.stopping"] ? "stopped" : "crashed";
  }

  // Another worktree of the same repo that is running this command now, as `{ root, terminal }`, else null.
  function conflictOf(all, { repo, root }, command) {
    const t = all.find((x) => x.labels["runner.repo"] === repo && x.labels["runner.command"] === command && x.labels["runner.root"] !== root && isAlive(statusOf(x)));
    return t ? { root: t.labels["runner.root"], terminal: t.address } : null;
  }

  function commandView(all, ctx, name) {
    const t = runOf(all, ctx, name);
    const status = statusOf(t);
    return {
      name,
      status,
      exitCode: t?.exit_code ?? null,
      signal: t?.signal ?? null,
      terminal: t?.address ?? null,
      finishedMs: t?.finished_ms ?? null,
      conflict: isAlive(status) ? null : conflictOf(all, ctx, name),
      actions: { start: !isAlive(status), stop: isAlive(status) },
    };
  }

  // One group per other repo that has something running: its running runs, newest first (repo + root + command are what stop() needs).
  // Groups are ordered by their newest run. Only running runs: no commands, nothing to start, no paths remembered (ADR 0001).
  async function otherGroups(all, repo) {
    const running = all
      .filter((t) => t.labels["runner.repo"] !== repo && isRunning(t))
      .sort((a, b) => (b.created_ms ?? 0) - (a.created_ms ?? 0));
    const byRepo = new Map();
    for (const t of running) {
      const id = t.labels["runner.repo"];
      if (!byRepo.has(id)) byRepo.set(id, []);
      byRepo.get(id).push({ command: t.labels["runner.command"], root: t.labels["runner.root"], terminal: t.address, status: statusOf(t) });
    }
    return Promise.all([...byRepo].map(async ([id, runs]) => ({ repo: id, displayName: await displayNameOf(id), current: false, runningCount: runs.length, runs })));
  }

  /**
   * The popup's view model for the repo at `ctx = { repo, root }`: `{ repo, runningTotal, groups }`.
   * `groups[0]` is always the current repo (`current: true`, `configured`, `commands`, `runningCount`), the rest are other repos
   * (`current: false`, `runs`, `runningCount`). `runningTotal` counts every running run of every repo (for my-tabs).
   */
  async function list(ctx) {
    const names = await commandNames(ctx.repo);
    const all = await runs();
    // A command folder deleted while its run is alive: still listed, marked removed, still stoppable. Runs of the repo's other
    // worktrees count too (their rows carry `root`, the worktree to stop it in), so the group's running count matches its rows.
    const pairs = new Map();
    for (const t of all) {
      const [command, root] = [t.labels["runner.command"], t.labels["runner.root"]];
      if (t.labels["runner.repo"] === ctx.repo && !names.includes(command) && isRunning(t)) pairs.set(`${root}\n${command}`, { command, root });
    }
    const removed = [...pairs.values()]
      .sort((a, b) => a.command.localeCompare(b.command, undefined, { numeric: true }) || (a.root === ctx.root ? -1 : b.root === ctx.root ? 1 : a.root.localeCompare(b.root)))
      .map(({ command, root }) => ({ ...commandView(all, { repo: ctx.repo, root }, command), status: "removed", ...(root === ctx.root ? {} : { root }) }));
    const configured = names.length > 0 || removed.length > 0;
    const mine = {
      repo: ctx.repo,
      displayName: await displayNameOf(ctx.repo),
      current: true,
      configured,
      runningCount: runningCount(all.filter((t) => t.labels["runner.repo"] === ctx.repo)),
      commands: configured ? [...names.map((n) => commandView(all, ctx, n)), ...removed] : [],
    };
    return { repo: ctx.repo, runningTotal: runningCount(all), groups: [mine, ...(await otherGroups(all, ctx.repo))] };
  }

  /** Opens the repo's script folder in Finder. A folder that does not exist yet is not created: `{ ok: false, reason: "no-folder", path }`. */
  async function openScriptDir(ctx) {
    const path = `${scriptsRoot}/${ctx.repo}`;
    if (!(await files.exists(path))) return { ok: false, reason: "no-folder", path };
    await exec("open", [path]).catch(() => null);
    return { ok: true };
  }

  // The editor to open the env file with: the login shell's $EDITOR, else nvim, else null.
  async function chooseEditor() {
    const r = await exec("sh", ["-c", LOGIN_LOOKUP]).catch(() => null);
    const line = (key) => (r?.stdout ?? "").split("\n").find((l) => l.startsWith(`${key}=`))?.slice(key.length + 1).trim() ?? "";
    return line("EDITOR") || (line("NVIM") ? "nvim" : null);
  }

  // Is the editor in this tab still running? Its terminal is live and its foreground program is not a bare shell; an unknown answer counts as running.
  async function editorRunning(tab, panes) {
    for (const p of panes.filter((x) => x.tab === tab.id && x.terminal)) {
      const t = parse(await hc(["get", "--json", p.terminal]));
      if (!t) return true; // hc could not say: leave the tab alone rather than close an editor that may hold unsaved work
      const name = String(t.foreground?.name ?? "").replace(/^-/, "");
      if (t.state === "live" && name && !SHELLS.has(name)) return true;
    }
    return false;
  }

  /**
   * 編輯環境變數: makes sure the repo's `env` exists (comments only), then returns the Herdr commands that show it in the
   * space's `runner-env` tab: switch to the tab while its editor runs; otherwise open a new tab and close the old one
   * (opened first, so closing never takes the space's last tab). No editor at all opens Finder: `{ ok: false, reason }`.
   * @param {{ space: {id: string, tabs: {id: string, name: string, named: boolean}[]}, panes: {tab: string, terminal: string | null}[] }} where
   */
  async function editEnv(ctx, { space, panes }) {
    const file = envPath(ctx.repo);
    const folder = `${scriptsRoot}/${ctx.repo}`;
    if (!(await files.exists(file))) await files.writeText(file, ENV_TEMPLATE);
    const editor = await chooseEditor();
    if (!editor) {
      await exec("open", [folder]).catch(() => null);
      return { ok: false, reason: "找不到 nvim" };
    }
    const tab = space.tabs.find((x) => x.named && x.name === "runner-env");
    if (tab && (await editorRunning(tab, panes))) return { ok: true, actions: [{ name: "tab.select", args: { id: tab.id } }] };
    const actions = [{ name: "tab.new", args: { name: "runner-env", space: space.id, folder, argv: ["sh", "-c", EDITOR_SCRIPT, "sh", editor, file] } }];
    if (tab) actions.push({ name: "tab.close", args: { id: tab.id, confirmed: true } });
    return { ok: true, actions };
  }

  /**
   * What 看輸出 does for one command: `{ kind: "peek", terminal }` while it runs, `{ kind: "output", terminal, header, text }`
   * (the last screen and history, headed with the result and the end time) once it is over, `{ kind: "none" }` if never started.
   */
  async function viewOutput(ctx, name) {
    const t = runOf(await runs(), ctx, name);
    if (!t) return { kind: "none" };
    if (isAlive(statusOf(t))) return { kind: "peek", terminal: t.address };
    const read = parse(await hc(["read", "--json", "--lines", String(OUTPUT_LINES), t.address]));
    return { kind: "output", terminal: t.address, header: endHeader(t), text: read?.text ?? "" };
  }

  /** Starts one command in the worktree `ctx.root`. Resolves `{ ok: true, terminal }` or `{ ok: false, reason, message? }`. */
  async function start(ctx, name) {
    const all = await runs();
    const mine = all.filter((t) => t.labels["runner.repo"] === ctx.repo && t.labels["runner.command"] === name && t.labels["runner.root"] === ctx.root);
    if (isAlive(statusOf(runOf(all, ctx, name)))) return { ok: false, reason: "already-running" };
    const conflict = conflictOf(all, ctx, name);
    if (conflict) return { ok: false, reason: "worktree-conflict", conflict };
    const script = scriptPath(ctx.repo, name, "start.sh");
    if (!(await files.exists(script))) return { ok: false, reason: "missing-script", message: script };
    for (const t of mine) if (t.state === "finished") await hc(["rm", "--json", t.address]);
    const labels = { "runner.repo": ctx.repo, "runner.command": name, "runner.root": ctx.root };
    const label = Object.entries(labels).flatMap(([k, v]) => ["--label", `${k}=${v}`]);
    const run = await hc(["run", "--bg", "--no-parent", "--no-notify", "--json", "--cwd", ctx.root, ...label, "--", "bash", envWrapScript, envPath(ctx.repo), envPath(ctx.repo, name), script]);
    const address = parse(run)?.address;
    if (run.code !== 0 || !address) return { ok: false, reason: "run-failed", message: run.stdout || run.stderr };
    // The pid is only known once it runs; it stays the same through every build step up to the final exec.
    // A run that is still spawning has none yet, so ask a few times; a run without the label would count as running whatever its pid.
    let pid;
    for (let tries = 0; !pid && tries < PID_TRIES; tries++) {
      if (tries) await sleep(PID_RETRY_MS);
      pid = parse(await hc(["get", "--json", address]))?.pid;
    }
    if (!pid) return { ok: false, reason: "no-pid", message: address };
    await hc(["label", "--json", address, `runner.pid=${pid}`]);
    const readyCheck = await beginReadyCheck(ctx, name, address, pid);
    return { ok: true, terminal: address, ...(readyCheck ? { readyCheck } : {}) };
  }

  /**
   * Hands the target to the ready-check script in a background terminal of its own (ADR 0005), run through the env wrapper so it
   * sees READY_WHEN. It carries no runner.* label, so it is never a run. Returns undefined, or `{ message }` when it could not start:
   * the run is fine then, it just stays 啟動中.
   */
  async function beginReadyCheck(ctx, name, address, pid) {
    if (!(await files.exists(readyCheckScript))) return { message: readyCheckScript };
    const run = await hc(["run", "--bg", "--no-parent", "--no-notify", "--rm", "--json", "--cwd", ctx.root, "--", "bash", envWrapScript, envPath(ctx.repo), envPath(ctx.repo, name), readyCheckScript, address, String(pid)]);
    if (run.code !== 0 || !parse(run)?.address) return { message: run.stdout || run.stderr };
    return undefined;
  }

  // Gone only when hc says so (finished, or no such terminal). A failed call says nothing, so the run counts as still there.
  async function isGone(address) {
    const o = parse(await hc(["get", "--json", address]));
    return o?.state === "finished" || o?.error?.kind === "not_found";
  }

  /**
   * Starts the stop flow of one command and returns at once: `{ ok: true, terminal }` (the target) or `{ ok: false, reason }`.
   * The flow (runner.stopping label is set here; then stop.sh for 30 s at most, 5 s grace, Ctrl-C, kill after 10 s) is the
   * mod's stop-flow.sh in a background hc terminal of its own, so closing the popup cannot cut it short.
   * `after` is a terminal the flow waits to finish first (全部停止 keeps its reverse order that way).
   */
  async function beginStop(ctx, name, after) {
    const all = await runs();
    const t = runOf(all, ctx, name);
    if (!isAlive(statusOf(t))) return { ok: false, reason: "not-running" };
    if (!(await files.exists(stopFlowScript))) return { ok: false, reason: "missing-stop-flow", message: stopFlowScript };
    const address = t.address;
    await hc(["label", "--json", address, "runner.stopping=1"]);

    // A removed command has no stop script to trust: the flow goes straight to Ctrl-C and kill.
    const script = scriptPath(ctx.repo, name, "stop.sh");
    const hasScript = (await commandNames(ctx.repo)).includes(name) && (await files.exists(script));
    const env = {
      RUNNER_TERMINAL: address,
      RUNNER_PID: t.labels["runner.pid"] ?? String(t.pid),
      RUNNER_ROOT: ctx.root,
      RUNNER_REPO: ctx.repo,
      RUNNER_COMMAND: name,
      RUNNER_STOP_SCRIPT: hasScript ? script : "",
      RUNNER_ENV_REPO: envPath(ctx.repo),
      RUNNER_ENV_COMMAND: envPath(ctx.repo, name),
      ...(after ? { RUNNER_AFTER: after } : {}),
    };
    // hc run has no env option, so `env` carries the variables.
    const vars = Object.entries(env).map(([k, v]) => `${k}=${v}`);
    const run = await hc(["run", "--bg", "--no-parent", "--no-notify", "--rm", "--json", "--cwd", ctx.root, "--", "env", ...vars, "bash", stopFlowScript]);
    if (run.code !== 0 || !parse(run)?.address) {
      await hc(["label", "--json", address, "runner.stopping="]);
      return { ok: false, reason: "stop-failed", message: run.stdout || run.stderr };
    }
    return { ok: true, terminal: address };
  }

  async function waitUntilGone(address) {
    for (let waited = 0; waited < STOP_WAIT_MS; waited += POLL_MS) {
      if (await isGone(address)) return { ok: true };
      await sleep(POLL_MS);
    }
    return { ok: false, reason: "stop-timeout" };
  }

  /** Stops one command: hands the stop flow off, then waits for the process to end. Resolves `{ ok: true }` or `{ ok: false, reason }`. */
  async function stop(ctx, name) {
    const begun = await beginStop(ctx, name);
    return begun.ok ? waitUntilGone(begun.terminal) : begun;
  }

  /** Starts every command in order, one after another without waiting for any to become ready; running ones are skipped. */
  async function startAll(ctx) {
    const results = [];
    for (const name of await commandNames(ctx.repo)) {
      const r = await start(ctx, name);
      results.push({ name, ...r, skipped: r.reason === "already-running" });
    }
    return results;
  }

  /**
   * Stops every running command in reverse order, removed ones included, each only after the one before it has ended.
   * Every flow is handed off first, each told to wait for the previous one, so the order holds even if the popup closes.
   */
  async function stopAll(ctx) {
    // This worktree's rows only: removed rows of other worktrees (with a `root`) are stopped one by one from their own row.
    const names = (await list(ctx)).groups[0].commands.filter((c) => !c.root).map((c) => c.name).reverse();
    const begun = [];
    let after;
    for (const name of names) {
      const r = await beginStop(ctx, name, after);
      if (r.ok) after = r.terminal;
      begun.push({ name, ...r });
    }
    const results = [];
    for (const b of begun) {
      const r = b.ok ? await waitUntilGone(b.terminal) : b;
      results.push({ name: b.name, ok: r.ok, reason: r.reason, message: r.message, skipped: r.reason === "not-running" });
    }
    return results;
  }

  /** "Stop that one, start this one": the other worktree's whole stop flow finishes first, then this worktree starts. */
  async function stopThenStart(ctx, name) {
    const conflict = conflictOf(await runs(), ctx, name);
    if (conflict) {
      const stopped = await stop({ repo: ctx.repo, root: conflict.root }, name);
      if (!stopped.ok) return stopped;
    }
    return start(ctx, name);
  }

  return { list, commandNames, start, stop, startAll, stopAll, stopThenStart, viewOutput, openScriptDir, editEnv };
}
