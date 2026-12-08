// Runner: a popup that lists this repo's commands and starts or stops them as hc background terminals.
// What a command's state is, and how to start and stop it, lives in core.js; this file talks to Herdr and draws.

import { View, div } from "gpui-kit";
import { v_flex, h_flex, Editor, EditorState } from "gpui-base";
import { exec, hc, home, spaces, panes, focused, terminals, theme, checking, run, readTextFile, writeTextFile, openOverlay, closeOverlay, props, settings, shared, setShared } from "herdr";
import { readdir, readFile, exists } from "fs/promises";
import { createRunner, endResult, parseGitPaths, personalPluginEnabled, entryMode, setupAction } from "./core.js";

const modDir = () => `${home()}/.config/herdr-app/mods/runner`;
const GIT_READONLY_FLAGS = ["--no-optional-locks", "-c", "core.fsmonitor=false", "-c", "diff.autoRefreshIndex=false"];

// Waiting is cx.sleep, and a cx can't be kept, so each background task builds its own runner.
const makeRunner = (cx) => createRunner({
  hc: (args) => hc(args),
  exec: (command, args, options) => exec(command, args, options),
  sleep: (ms) => cx.sleep(ms),
  files: {
    listDirs: async (path) => {
      if (!(await exists(path))) return null;
      const entries = await readdir(path, { withFileTypes: true });
      return entries.filter((e) => e.isDirectory() && !e.name.startsWith(".")).map((e) => e.name);
    },
    exists: (path) => exists(path),
    readText: async (path) => ((await exists(path)) ? readFile(path, "utf8") : null),
    writeText: (path, text) => writeTextFile(path, text, null),
  },
  scriptsRoot: `${home()}/.config/runner`,
  // The stop flow runs in a background terminal started from this script, so it outlives the popup (the mod is copied whole).
  // stop-flow.sh finds run-with-env.sh next to itself, so the mod's folder is named here only.
  envWrapScript: `${modDir()}/run-with-env.sh`,
  stopFlowScript: `${modDir()}/stop-flow.sh`,
  readyCheckScript: `${modDir()}/ready-check.sh`,
});

// Where the current space is now: the focused terminal, then the space's terminals, then its folder.
function candidateFolders() {
  const folders = [];
  const add = (f) => f && !folders.includes(f) && folders.push(f);
  add(focused()?.cwd);
  const space = spaces().find((s) => s.active);
  const tabs = new Set((space?.tabs ?? []).map((t) => t.id));
  for (const p of panes()) if (tabs.has(p.tab)) add(p.cwd);
  add(space?.folder);
  return folders;
}

async function locate() {
  for (const cwd of candidateFolders()) {
    const r = await exec("git", [...GIT_READONLY_FLAGS, "rev-parse", "--path-format=absolute", "--git-common-dir", "--show-toplevel"], { cwd }).catch(() => null);
    const found = r?.code === 0 ? parseGitPaths(r.stdout) : null;
    if (found) return found;
  }
  return null;
}

const STATUS_TEXT = { starting: "啟動中", running: "運作中", stopped: "已停止", idle: "未啟動", removed: "指令已移除" };
const statusColor = (t, status) => ({ starting: t.working, running: t.done, stopped: t.dim, crashed: t.blocked, idle: t.muted, removed: t.blocked })[status];
// Shown when the run started but its check terminal did not: it stays 啟動中 for good.
const uncheckedText = (name, message) => `${name}：已啟動，但檢查終端機沒帶起，會一直顯示啟動中（${message}）`;
const statusText = (c) => (c.status !== "crashed" ? STATUS_TEXT[c.status] : `意外結束（${endResult(c.exitCode, c.signal)}）`);

export default class Runner extends View {
  init(_props, cx) {
    // Output window: another copy of this mod (openOverlay, props.view) that only shows an ended run's last screen.
    if (props()?.view === "output") {
      const p = props();
      this.copied = false;
      this.code = EditorState.new({ value: p.text || "（沒有輸出）", readonly: true, line_numbers: false, soft_wrap: false, font_family: settings().font_family });
      return;
    }
    this.phase = "loading"; // loading | ready | message
    this.message = "";
    this.ctx = null;
    this.view = null;
    this.busy = new Set(); // commands being started or stopped
    this.error = "";
    this.seen = "";
    this.currentOpen = true; // the current repo's group is expanded on every open; only this session may collapse it
    if (checking()) return;
    cx.spawn(async (cx) => {
      try {
        this.ctx = await locate();
        if (!this.ctx) throw new Error("找不到這個 space 所屬的 git repo");
        await this.reload(cx);
      } catch (e) {
        this.phase = "message";
        this.message = e.message;
      }
      cx.notify();
    });
  }

  async reload(cx) {
    const gen = (this.gen = (this.gen ?? 0) + 1);
    const view = await makeRunner(cx).list(this.ctx);
    // The personal-layer plugin is installed per repo, in the main worktree (a linked worktree has no settings.local.json).
    const settings = this.ctx.mainRoot ? await readTextFile(`${this.ctx.mainRoot}/.claude/settings.local.json`).catch(() => null) : null;
    // Reloads overlap; a read that started earlier must not overwrite a newer one.
    if (gen !== this.gen) return;
    this.view = view;
    this.pluginEnabled = personalPluginEnabled(settings);
    this.phase = "ready";
  }

  // terminals() is only the trigger: when a runner terminal appears, ends or changes pid, the list is read again from hc.
  watch(cx) {
    const key = terminals()
      .filter((t) => t.labels?.["runner.repo"])
      .map((t) => `${t.address}:${t.state}:${t.foreground?.pid ?? ""}:${t.labels["runner.stopping"] ?? ""}:${t.labels["runner.ready"] ?? ""}`)
      .join("|");
    if (key === this.seen || !this.ctx || checking()) return;
    this.seen = key;
    cx.spawn(async (cx) => {
      await this.reload(cx).catch(() => null);
      cx.notify();
    });
  }

  // `root` is set only on a removed row of another worktree: that run is stopped in its own worktree.
  act(name, verb, cx, root) {
    const key = root ? `${root}:${name}` : name;
    if (this.busy.has(key) || this.busy.has("*")) return;
    this.busy.add(key);
    this.error = "";
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await makeRunner(cx)[verb](root ? { ...this.ctx, root } : this.ctx, name);
        if (!r.ok) this.error = `${name}：${r.reason}${r.message ? `（${r.message}）` : ""}`;
        else if (r.readyCheck) this.error = uncheckedText(name, r.readyCheck.message);
        await this.reload(cx);
      } catch (e) {
        this.error = `${name}：${e.message}`;
      }
      this.busy.delete(key);
      cx.notify();
    });
  }

  // 全部啟動 / 全部停止 run the whole list in order; busy key "*" blocks a second press.
  actAll(verb, cx) {
    if (this.busy.size) return;
    this.busy.add("*");
    this.error = "";
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const results = await makeRunner(cx)[verb === "start" ? "startAll" : "stopAll"](this.ctx);
        const failed = results.filter((r) => !r.ok && !r.skipped);
        const unchecked = results.filter((r) => r.ok && r.readyCheck);
        if (failed.length || unchecked.length) {
          this.error = [
            ...failed.map((r) => `${r.name}：${r.reason}`),
            ...unchecked.map((r) => uncheckedText(r.name, r.readyCheck.message)),
          ].join("；");
        }
        await this.reload(cx);
      } catch (e) {
        this.error = e.message;
      }
      this.busy.delete("*");
      cx.notify();
    });
  }

  // 看輸出: a running command is peeked at; an ended one opens its last screen in the output window.
  viewOutput(name, cx, root) {
    if (this.busy.has(root ? `${root}:${name}` : name)) return;
    this.error = "";
    cx.spawn(async (cx) => {
      try {
        const r = await makeRunner(cx).viewOutput(root ? { ...this.ctx, root } : this.ctx, name);
        if (r.kind === "peek") run("terminal.peek", { terminal: r.terminal });
        else if (r.kind === "output") openOverlay({ mod: "runner", kind: "dialog", width: 760, height: 0.8, props: { view: "output", name, header: r.header, text: r.text } });
      } catch (e) {
        this.error = `${name}：${e.message}`;
      }
      cx.notify();
    });
  }

  // 初始設定／重新設定: switch to this space's runner-setup tab, or open one. Runs already going are not touched.
  openSetup() {
    const space = spaces().find((s) => s.active);
    if (!space) return;
    const a = setupAction(space, this.ctx.root);
    run(a.name, a.args);
  }

  // 編輯環境變數: the editor opens in this space's runner-env tab, then the popup closes so the keyboard goes to it.
  editEnv(cx) {
    const space = spaces().find((s) => s.active);
    if (!space || this.busy.has("env")) return;
    this.busy.add("env");
    this.error = "";
    cx.notify();
    cx.spawn(async (cx) => {
      let opened = false;
      try {
        const r = await makeRunner(cx).editEnv(this.ctx, { space, panes: panes() });
        if (r.ok) {
          for (const a of r.actions) run(a.name, a.args);
          opened = true;
        } else this.error = r.reason;
      } catch (e) {
        this.error = e.message;
      }
      this.busy.delete("env");
      cx.notify();
      if (opened) closeOverlay(props().overlay);
    });
  }

  openScriptDir(cx) {
    this.error = "";
    cx.spawn(async (cx) => {
      const r = await makeRunner(cx).openScriptDir(this.ctx).catch((e) => ({ ok: false, reason: e.message }));
      if (!r.ok) this.error = r.reason === "no-folder" ? `腳本資料夾還不存在：${r.path}` : r.reason;
      cx.notify();
    });
  }

  // Stops a run of another repo, using that run's own repo and worktree.
  stopOther(repo, o, cx) {
    const key = `other-${o.terminal}`;
    if (this.busy.has(key) || this.busy.has("*")) return;
    this.busy.add(key);
    this.error = "";
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await makeRunner(cx).stop({ repo, root: o.root }, o.command);
        if (!r.ok) this.error = `${repo}/${o.command}：${r.reason}`;
        await this.reload(cx);
      } catch (e) {
        this.error = `${repo}/${o.command}：${e.message}`;
      }
      this.busy.delete(key);
      cx.notify();
    });
  }

  outputWindow(t) {
    const p = props();
    const font = settings();
    return v_flex()
      .id("runner-output")
      .size_full()
      .min_h(0)
      .p(14)
      .gap(10)
      .rounded(8)
      .bg(t.popover)
      .text_size(13)
      .child(
        h_flex()
          .items_center()
          .gap(10)
          .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).font_semibold().child(`${p.name}　${p.header.result}　結束時間 ${p.header.finishedAt}`))
          .child(this.button(t, "copy-all", this.copied ? "已複製" : "複製全部", (_e, cx) => { cx.write_to_clipboard(p.text ?? ""); this.copied = true; cx.notify(); })),
      )
      .child(Editor.new(this.code).font_family(font.font_family).text_size(font.font_size).flex_1().min_h(0));
  }

  button(t, id, label, onClick) {
    return h_flex().id(id).h(26).px(10).items_center().rounded(6).border_1().border_color(t.input).bg(t.raised).text_size(12).text_color(t.foreground).cursor_pointer().hover((s) => s.opacity(0.88)).on_click(onClick).child(label);
  }

  row(t, c) {
    const color = statusColor(t, c.status);
    const key = c.root ? `${c.root}:${c.name}` : c.name;
    const busy = this.busy.has(key) || this.busy.has("*");
    const verb = c.actions.stop ? "stop" : "start";
    return h_flex()
      .id(`row-${key}`)
      .items_center()
      .gap(8)
      .h(34)
      .px(8)
      .rounded(6)
      .bg(t.raised)
      .child(div().size(8).flex_none().rounded(4).bg(color))
      .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(c.name))
      .when(c.root, (el) => el.child(div().max_w(160).truncate().text_size(11).text_color(t.muted).child(c.root)))
      .child(div().text_size(12).text_color(color).child(statusText(c)))
      .when(c.status !== "idle", (el) => el.child(this.button(t, `out-${key}`, "看輸出", (_e, cx) => this.viewOutput(c.name, cx, c.root))))
      .child(this.button(t, `btn-${key}`, busy ? "…" : verb === "stop" ? "停止" : "啟動", (_e, cx) => this.act(c.name, verb, cx, c.root)));
  }

  bulkBar(t) {
    const busy = this.busy.has("*");
    return h_flex().id("bulk").gap(8)
      .child(this.button(t, "start-all", busy ? "…" : "全部啟動", (_e, cx) => this.actAll("start", cx)))
      .child(this.button(t, "stop-all", busy ? "…" : "全部停止", (_e, cx) => this.actAll("stop", cx)));
  }

  // Other repos' collapsed state lives in shared() as a list of repo ids, so it survives closing the popup and restarting the App.
  isOpen(g) {
    if (g.current) return this.currentOpen;
    return !(shared("runner.collapsed") ?? []).includes(g.repo);
  }

  toggleGroup(g) {
    if (g.current) {
      this.currentOpen = !this.currentOpen;
      return;
    }
    const collapsed = shared("runner.collapsed") ?? [];
    setShared("runner.collapsed", collapsed.includes(g.repo) ? collapsed.filter((r) => r !== g.repo) : [...collapsed, g.repo]);
  }

  // The group's title row: arrow, display name, running count. Clicking it folds or unfolds the group.
  groupHeader(t, g, cx) {
    return h_flex()
      .id(`group-${g.repo}`)
      .items_center()
      .gap(6)
      .h(28)
      .cursor_pointer()
      .on_click((_e, cx) => { this.toggleGroup(g); cx.notify(); })
      .child(div().size(12).flex_none().text_size(11).text_color(t.muted).child(this.isOpen(g) ? "▾" : "▸"))
      .child(div().flex_1().min_w(0).truncate().font_semibold().text_size(15).text_color(t.foreground).child(g.displayName ?? g.repo))
      .child(div().text_size(12).text_color(g.runningCount ? t.done : t.muted).child(`運作中 ${g.runningCount}`));
  }

  // The buttons on the current repo's edit bar.
  editActions(t, entry) {
    const actions = [];
    if (entry.reconfigure) actions.push(this.button(t, "reconfigure", "重新設定", () => this.openSetup()));
    if (entry.openFolder) actions.push(this.button(t, "open-folder", "開啟腳本資料夾", (_e, cx) => this.openScriptDir(cx)));
    if (entry.openFolder) actions.push(this.button(t, "edit-env", this.busy.has("env") ? "…" : "編輯環境變數", (_e, cx) => this.editEnv(cx)));
    return actions;
  }

  currentBody(t, g) {
    const entry = entryMode({ configured: g.configured, pluginEnabled: this.pluginEnabled });
    if (entry.mode === "setup") return v_flex().id("setup").gap(8).p(12).child(div().text_color(t.muted).child("這個 repo 還沒有設定指令")).child(h_flex().child(this.button(t, "setup", "初始設定", () => this.openSetup())));
    if (entry.mode === "install-hint") return div().p(12).text_color(t.muted).child("請先在這個 repo 跑 `install-plugin.sh`");
    return v_flex().id("commands").gap(6)
      .child(h_flex().id("edit-bar").gap(8).children(this.editActions(t, entry)))
      .child(this.bulkBar(t))
      .children(g.commands.map((c) => (c.conflict ? this.conflictRow(t, c) : this.row(t, c))));
  }

  otherBody(t, g) {
    return v_flex().id(`runs-${g.repo}`).gap(6).children(g.runs.map((o) => {
      const key = `other-${o.terminal}`;
      return h_flex().id(key).items_center().gap(8).h(34).px(8).rounded(6).bg(t.raised)
        .child(div().size(8).flex_none().rounded(4).bg(statusColor(t, o.status)))
        .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(o.command))
        .child(div().max_w(160).truncate().text_size(11).text_color(t.muted).child(o.root))
        .child(this.button(t, `btn-${key}`, this.busy.has(key) ? "…" : "停止", (_e, cx) => this.stopOther(g.repo, o, cx)));
    }));
  }

  // The command is running in another worktree: say which, and offer to stop that one and start this one.
  conflictRow(t, c) {
    const busy = this.busy.has(c.name) || this.busy.has("*");
    return v_flex()
      .id(`conflict-${c.name}`)
      .gap(4)
      .child(this.row(t, c))
      .child(
        h_flex()
          .items_center()
          .gap(8)
          .px(8)
          .child(div().flex_1().min_w(0).text_size(12).text_color(t.blocked).child(`另一個 worktree 正在跑：${c.conflict.root}`))
          .child(this.button(t, `swap-${c.name}`, busy ? "…" : "停止那邊、改啟動這邊", (_e, cx) => this.act(c.name, "stopThenStart", cx))),
      );
  }

  body(t, cx) {
    if (this.phase === "loading") return div().p(12).text_color(t.muted).child("讀取中…");
    if (this.phase === "message") return div().p(12).text_color(t.muted).child(this.message);
    return v_flex().id("body").gap(10).children(this.view.groups.map((g) =>
      v_flex().id(`g-${g.repo}`).gap(6)
        .child(this.groupHeader(t, g, cx))
        .when(this.isOpen(g), (el) => el.child(g.current ? this.currentBody(t, g) : this.otherBody(t, g)))));
  }

  render(cx) {
    const t = theme();
    if (this.code) return this.outputWindow(t);
    this.watch(cx);
    return v_flex()
      .id("runner")
      .size_full()
      .min_h(0)
      .p(14)
      .gap(10)
      .rounded(8)
      .bg(t.popover)
      .text_size(13)
      .child(this.body(t, cx))
      .when(Boolean(this.error), (el) => el.child(div().text_size(12).text_color(t.blocked).child(this.error)));
  }
}
