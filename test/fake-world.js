// A small in-memory stand-in for hc, exec and the script folder, so the runner core runs in Node.
// Terminals behave like herdr-core's: run makes a live one, interrupt/kill finish it with a signal.
// The stop flow runs in a background terminal started with `env RUNNER_*=... bash <stop-flow script>`: the world records
// that call in w.stoppers and lets w.stopFlow(env, target) decide what the flow did to the target (default: Ctrl-C ended it).

import { createRunner } from "../mods/runner/core.js";

export const SCRIPTS = "/home/u/.config/runner";
export const ROOT = "/work/api";
export const ctx = { repo: "api", root: ROOT };
export const STOP_FLOW = "/mod/stop-flow.sh";
export const ENV_WRAP = "/mod/run-with-env.sh";
export const READY_CHECK = "/mod/ready-check.sh";

// A runner over a world, wired like main.js wires it.
export const runner = (w) => createRunner({ hc: w.hc, exec: w.exec, files: w.files, sleep: w.sleep, scriptsRoot: SCRIPTS, stopFlowScript: STOP_FLOW, envWrapScript: ENV_WRAP, readyCheckScript: READY_CHECK });
// A runner-labelled terminal of the current repo and worktree.
export const labelled = (w, command, extra = {}, over = {}) =>
  w.add({ labels: { "runner.repo": "api", "runner.command": command, "runner.root": ROOT, ...extra }, ...over });
// A terminal of any repo, worktree and command.
export const lab = (repo, command, root, extra = {}, over = {}) => ({ labels: { "runner.repo": repo, "runner.command": command, "runner.root": root, ...extra }, ...over });
// Writes a repo's `root` file (the path it points at); `exists` false leaves the folder missing.
export const setRoot = (w, repo, root, exists = true) => { w.texts[`${SCRIPTS}/${repo}/root`] = `${root}\n`; if (exists) w.scripts.add(root); };
// The current repo's group, first in the view model.
export const current = async (w) => (await runner(w).list(ctx)).groups[0];

export function makeWorld({ folders = {}, stopFlow = (_env, target) => target && target.finish() } = {}) {
  const w = {
    calls: [], // every hc / exec call, in order
    clock: 0,
    terminals: new Map(),
    nextId: 1,
    folders, // repo -> [command folder names]
    texts: {}, // absolute path -> file text (e.g. a repo's `name` file)
    scripts: new Set(), // absolute paths of existing scripts
    stopFlow, // (env, target terminal) => void, runs when the stop flow's background terminal is started
    stoppers: [], // { env, argv, cwd, address } for every stop flow handed off
    stopperRunFails: false,
    readyCheckRunFails: false, // starting the ready-check terminal fails
    pidLag: 0, // `hc get` leaves out `pid` this many times (a run still spawning)
    getFailures: 0, // `hc get` fails (not JSON, exit 1) this many times
    connectResult: null, // replaces the answer of `hc connect`, to simulate it failing
    gitAt: {}, // folder -> stdout of `git rev-parse` there, for working out a repo from the open spaces
    onSleep: null, // (ms) => void
  };
  w.scripts.add("/mod/stop-flow.sh"); // the stop flow script shipped with the mod
  w.scripts.add("/mod/ready-check.sh"); // the ready-check script shipped with the mod
  for (const [repo, cmds] of Object.entries(folders)) {
    for (const c of cmds) {
      w.scripts.add(`${SCRIPTS}/${repo}/${c}/start.sh`);
      w.scripts.add(`${SCRIPTS}/${repo}/${c}/stop.sh`);
    }
  }
  const out = (code, obj) => ({ code, stdout: JSON.stringify(obj), stderr: "" });
  const full = (t) => ({
    address: t.address,
    argv: t.argv,
    cwd: t.cwd,
    labels: { ...t.labels },
    state: t.state,
    pid: t.pid,
    foreground: t.state === "live" ? { pid: t.fgPid ?? t.pid, name: t.fgName ?? "bash" } : undefined,
    exit_code: t.exit_code ?? null,
    signal: t.signal ?? null,
    reason: t.reason ?? null,
    created_ms: t.created_ms,
    finished_ms: t.finished_ms ?? null,
  });
  const finish = (t, over) => Object.assign(t, { state: "finished", finished_ms: 1000 + w.clock }, over);
  w.finish = finish;
  w.add = (t) => {
    const address = `t${w.nextId++}`;
    const term = { address, state: "live", pid: 100 + w.nextId, created_ms: w.clock++, labels: {}, argv: [], cwd: "/", ...t };
    term.finish = (over = { exit_code: null, signal: 2, reason: "exited" }) => finish(term, over);
    w.terminals.set(address, term);
    return term;
  };

  w.hc = async (args) => {
    w.calls.push(["hc", ...args]);
    const [cmd, ...rest] = args;
    const addr = rest.find((a) => /^t\d+$/.test(a));
    const t = w.terminals.get(addr);
    if (cmd === "run") {
      const labels = {};
      for (let i = 0; i < rest.length; i++) {
        if (rest[i] !== "--label") continue;
        const [k, ...v] = rest[i + 1].split("=");
        labels[k] = v.join("=");
      }
      const argv = rest.slice(rest.indexOf("--") + 1);
      const isStopper = argv[0] === "env";
      if (isStopper && w.stopperRunFails) return out(1, { error: { kind: "spawn" } });
      if (w.readyCheckRunFails && argv.includes("/mod/ready-check.sh")) return out(1, { error: { kind: "spawn" } });
      const term = w.add({ labels, argv, cwd: rest[rest.indexOf("--cwd") + 1] });
      if (isStopper) {
        const env = Object.fromEntries(argv.filter((a) => /^RUNNER_[A-Z_]+=/.test(a)).map((a) => [a.split("=")[0], a.slice(a.indexOf("=") + 1)]));
        w.stoppers.push({ env, argv, cwd: term.cwd, address: term.address });
        w.stopFlow(env, w.terminals.get(env.RUNNER_TERMINAL));
      }
      return out(0, { address: term.address, state: "live" });
    }
    if (!t) return out(3, { error: { kind: "not_found" } });
    if (cmd === "get") {
      if (w.getFailures > 0) {
        w.getFailures--;
        return { code: 1, stdout: "", stderr: "hc: core busy" };
      }
      const o = full(t);
      if (w.pidLag > 0) {
        w.pidLag--;
        delete o.pid;
      }
      return out(0, o);
    }
    if (cmd === "read") return out(0, { complete: true, how: t.state === "live" ? "screen" : "history", text: t.screen ?? "" });
    if (cmd === "label") {
      for (const kv of rest.filter((a) => a.includes("="))) {
        const [k, ...v] = kv.split("=");
        if (v.join("=") === "") delete t.labels[k];
        else t.labels[k] = v.join("=");
      }
      return out(0, full(t));
    }
    if (cmd === "rm") {
      if (t.state === "live") return out(1, { error: { kind: "live" } });
      w.terminals.delete(addr);
      return out(0, { removed: addr });
    }
    return out(2, { error: { kind: "usage" } });
  };

  w.exec = async (command, args, options) => {
    w.calls.push(["exec", command, ...args]);
    if (command === "sh") {
      if (w.connectResult) return w.connectResult;
      // `hc connect` with a terminal.list request: every terminal as a full object
      const all = [...w.terminals.values()].map(full);
      return { code: 0, stdout: JSON.stringify({ jsonrpc: "2.0", id: 1, result: { terminals: all } }) + "\n", stderr: "" };
    }
    if (command === "git") {
      // `git rev-parse --git-common-dir --show-toplevel` in a folder: what w.gitAt says about it, else not a repo
      const out = w.gitAt[options?.cwd];
      return out ? { code: 0, stdout: out, stderr: "" } : { code: 128, stdout: "", stderr: "not a git repository" };
    }
    if (command === "open") return { code: 0, stdout: "", stderr: "" };
    throw new Error(`unexpected exec ${command}`);
  };

  w.files = {
    listDirs: async (path) => (path === SCRIPTS ? Object.keys(w.folders) : w.folders[path.slice(SCRIPTS.length + 1)] ?? null),
    exists: async (path) => w.scripts.has(path),
    readText: async (path) => w.texts[path] ?? null,
    // Like Herdr's writeTextFile: the write is refused unless `expected` is what the file holds now (null: the file is new).
    writeText: async (path, text, expected) => {
      if ((w.texts[path] ?? null) !== expected) throw new Error(`stale snapshot: ${path}`);
      w.texts[path] = text;
      w.scripts.add(path);
    },
  };
  w.sleeps = [];
  w.sleep = async (ms) => {
    w.sleeps.push(ms);
    w.clock += ms;
    w.onSleep?.(ms);
  };
  return w;
}
