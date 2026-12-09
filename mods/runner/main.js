// Runner: a list (a popup, or the lower part of the side panel) of every configured repo's commands, started and stopped as hc background terminals.
// What a command's state is, and how to start and stop it, lives in core.js; this file talks to Herdr and draws.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, Editor, EditorState, Input, InputState } from "gpui-base";
import { exec, hc, home, spaces, panes, focused, terminals, theme, checking, run, readTextFile, writeTextFile, openOverlay, closeOverlay, props, settings, shared, setShared } from "herdr";
import { readdir, readFile, exists } from "fs/promises";
import { createRunner, createGroupFolds, endResult, parseGitPaths, personalPluginEnabled, entryMode, setupAction } from "./core.js";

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
    writeText: (path, text, expected) => writeTextFile(path, text, expected),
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

// Every folder the open spaces show (their folders and their panes' folders): where another repo's main worktree can be found.
function allFolders() {
  const folders = new Set();
  for (const s of spaces()) if (s.folder) folders.add(s.folder);
  for (const p of panes()) if (p.cwd) folders.add(p.cwd);
  return [...folders];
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
// The short text on a row; an unexpected end keeps its exit code for the tooltip.
const statusText = (c) => (c.status !== "crashed" ? STATUS_TEXT[c.status] : "意外結束");
const statusTip = (c) => (c.status === "crashed" ? `意外結束（${endResult(c.exitCode, c.signal)}）` : statusText(c));
const ICONS = "mods/runner/icons";
const baseName = (path) => path.split("/").filter(Boolean).pop() ?? path;
// Where the list shows: shared("runner.place") is "popup" (the default) or "side", one value for every space, kept across App restarts.
// The beacon layout's block for the side panel has this id and props {side: true}; a copy without that prop is the pop-up list.
const PLACE = "runner.place";
const SIDE_BLOCK = "runner-list";
const envKey = (file, line) => `${file}:${line}`;
const activeSpaceId = () => spaces().find((s) => s.active)?.id ?? null;

export default class Runner extends View {
  init(_props, cx) {
    // Output window: another copy of this mod (openOverlay, props.view) that only shows an ended run's last screen.
    if (props()?.view === "output") {
      const p = props();
      this.copied = false;
      this.code = EditorState.new({ value: p.text || "（沒有輸出）", readonly: true, line_numbers: false, soft_wrap: false, font_family: settings().font_family });
      return;
    }
    // Env window: another copy of this mod that lists the variables of one repo's env files.
    if (props()?.view === "env") {
      this.env = { repo: props().repo, phase: "loading", sections: [], message: "", inputs: new Map(), enabled: new Map(), notice: "" };
      if (!checking()) this.loadEnvWindow(cx);
      return;
    }
    this.phase = "loading"; // loading | ready | message
    this.message = "";
    this.ctx = null;
    this.view = null;
    this.busy = new Set(); // commands being started or stopped
    this.restartingAll = false; // 全部重新啟動 is running (the pop-up list says closing it leaves the commands stopped)
    this.error = "";
    this.seen = "";
    this.menuOpen = null; // repo id whose 「⋯」 row is expanded; not saved
    this.folds = createGroupFolds({ read: () => shared("runner.collapsed"), write: (v) => setShared("runner.collapsed", v) });
    this.spaceId = activeSpaceId();
    if (checking()) return;
    this.relocate(cx);
  }

  // Works out the current repo (no git repo in this space is not an error: the list just has no current repo group) and reads the list.
  relocate(cx) {
    this.locating = true;
    cx.spawn(async (cx) => {
      try {
        // ctx is taken over together with the view it produced, so rows of the old view never act on the new repo.
        await this.reload(cx, await locate());
      } catch (e) {
        this.phase = "message";
        this.message = e.message;
      }
      this.locating = false;
      cx.notify();
    });
  }

  side() {
    return Boolean(props()?.side);
  }

  async reload(cx, ctx = this.ctx) {
    const gen = (this.gen = (this.gen ?? 0) + 1);
    // The personal-layer plugin is installed per repo, in the main worktree (a linked worktree has no settings.local.json).
    const settings = ctx?.mainRoot ? await readTextFile(`${ctx.mainRoot}/.claude/settings.local.json`).catch(() => null) : null;
    const pluginEnabled = personalPluginEnabled(settings);
    const view = await makeRunner(cx).list(ctx, { folders: allFolders(), pluginEnabled });
    // Reloads overlap; a read that started earlier must not overwrite a newer one.
    if (gen !== this.gen) return;
    this.ctx = ctx;
    this.view = view;
    this.folds.setCurrent(view.repo);
    this.pluginEnabled = pluginEnabled;
    this.phase = "ready";
  }

  // terminals() is only the trigger: when a runner terminal appears, ends or changes pid, the list is read again from hc.
  watch(cx) {
    // The side panel's list lives on across spaces: when the active space changes it works out the current repo again.
    // The pop-up list works it out once, when it opens.
    const spaceId = activeSpaceId();
    if (this.side() && spaceId !== this.spaceId && this.phase !== "loading" && !this.locating && !checking()) {
      this.spaceId = spaceId;
      this.menuOpen = null;
      this.relocate(cx);
      return;
    }
    const key = terminals()
      .filter((t) => t.labels?.["runner.repo"])
      .map((t) => `${t.address}:${t.state}:${t.foreground?.pid ?? ""}:${t.labels["runner.stopping"] ?? ""}:${t.labels["runner.ready"] ?? ""}`)
      .join("|");
    if (key === this.seen || this.phase === "loading" || checking()) return;
    this.seen = key;
    cx.spawn(async (cx) => {
      await this.reload(cx).catch(() => null);
      cx.notify();
    });
  }

  // Which repo and worktree a row acts on. The current repo's rows use this space's ctx (`root` set only on a row of another
  // worktree: that run is stopped in its own worktree); another repo's rows carry that repo's id and main worktree.
  target(repo, root) {
    return repo ? { repo, root } : root ? { ...this.ctx, root } : this.ctx;
  }

  busyKey(name, root, repo) {
    return repo ? `${repo}:${root}:${name}` : root ? `${root}:${name}` : name;
  }

  act(name, verb, cx, root, repo) {
    const key = this.busyKey(name, root, repo);
    if (this.busy.has(key) || this.busy.has("*")) return;
    this.busy.add(key);
    this.error = "";
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await makeRunner(cx)[verb](this.target(repo, root), name);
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

  // 全部啟動 / 全部停止 / 全部重新啟動 run the whole list in order; busy key "*" blocks a second press.
  actAll(verb, cx, g) {
    if (this.busy.size) return;
    this.busy.add("*");
    this.restartingAll = verb === "restart";
    this.error = "";
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const runner = makeRunner(cx);
        // Another repo's group acts on its main worktree to start and on every worktree to stop; the current repo on this worktree.
        const target = g.current ? this.ctx : { repo: g.repo, root: g.root };
        // 全部重新啟動 only counts the main worktree's runs of another repo, so it takes no allWorktrees.
        const results = await (verb === "start" ? runner.startAll(target) : verb === "restart" ? runner.restartAll(target) : runner.stopAll(target, { allWorktrees: !g.current }));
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
      this.restartingAll = false;
      this.busy.delete("*");
      cx.notify();
    });
  }

  // 看輸出: a running command is peeked at; an ended one opens its last screen in the output window.
  viewOutput(name, cx, root, repo) {
    if (this.busy.has(this.busyKey(name, root, repo))) return;
    this.error = "";
    cx.spawn(async (cx) => {
      try {
        const r = await makeRunner(cx).viewOutput(this.target(repo, root), name);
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

  // 編輯環境變數: opens the env window (another copy of this mod, props.view) for the group's repo. The list stays open, popup or side panel.
  editEnv(g) {
    openOverlay({ mod: "runner", kind: "dialog", width: 640, height: 0.8, props: { view: "env", repo: g.repo } });
  }

  // The env window: reads the repo's env files when it opens (and again on 重新讀取), with one text box and one checkbox per variable.
  // A box and its on/off state are keyed by file and line.
  loadEnvWindow(cx) {
    cx.spawn(async (cx) => {
      try {
        const sections = (await makeRunner(cx).readEnvWindow(this.env.repo)).sections;
        for (const st of this.env.inputs.values()) st.release();
        this.env.inputs = new Map();
        this.env.enabled = new Map();
        for (const s of sections) {
          for (const v of s.variables) {
            this.env.enabled.set(envKey(s.file, v.line), v.enabled);
            const st = InputState.new({ value: v.value });
            st.on("change", (_e, cx) => cx.notify());
            this.env.inputs.set(envKey(s.file, v.line), st);
          }
        }
        this.env.sections = sections;
        this.env.phase = "ready";
      } catch (e) {
        this.env.phase = "error";
        this.env.message = e.message;
      }
      cx.notify();
    });
  }

  // The values typed and the on/off states set that differ from what was read, as the save takes them.
  envChanges() {
    const out = [];
    for (const s of this.env.sections)
      for (const v of s.variables) {
        const key = envKey(s.file, v.line);
        const st = this.env.inputs.get(key);
        const enabled = this.env.enabled.get(key);
        if (st && (st.value() !== v.value || enabled !== v.enabled)) out.push({ file: s.file, line: v.line, value: st.value(), enabled });
      }
    return out;
  }

  // 儲存: writes every changed file. All written: the window closes. A file changed outside: it stays open with a notice and 重新讀取.
  saveEnv(cx) {
    const e = this.env;
    if (e.saving) return;
    e.saving = true;
    cx.spawn(async (cx) => {
      try {
        const { stale } = await makeRunner(cx).saveEnvWindow(e.sections, this.envChanges());
        if (!stale.length) return closeOverlay(props().overlay);
        e.notice = stale.map((t) => `${t}的環境變數檔在外面被改過，沒有儲存`).join("\n");
      } catch (err) {
        e.notice = err.message;
      }
      e.saving = false;
      cx.notify();
    });
  }

  // 重新讀取: drops the unsaved edits and reads every file again.
  reloadEnv(cx) {
    this.env.notice = "";
    this.env.saving = false;
    this.env.phase = "loading";
    this.loadEnvWindow(cx);
    cx.notify();
  }

  envWindow(t) {
    const e = this.env;
    const body = v_flex().gap(14);
    if (e.phase === "ready" && !e.sections.length) body.child(div().text_color(t.muted).child("沒有可修改的變數，用重新設定產生"));
    if (e.phase === "loading") body.child(div().text_color(t.muted).child("讀取中…"));
    if (e.phase === "error") body.child(div().text_color(t.blocked).child(e.message));
    for (const s of e.phase === "ready" ? e.sections : []) {
      body.child(
        v_flex().gap(6)
          .child(div().text_color(t.foreground).font_semibold().child(s.title))
          .children(s.variables.map((v) => this.envRow(t, s, v))),
      );
    }
    const dirty = e.phase === "ready" && this.envChanges().length > 0;
    // After a save that did not go through completely (a notice is up), the window's baseline no longer matches the files
    // that were written, so only 重新讀取 and 取消 are left until it is read again.
    const canSave = dirty && !e.notice;
    const close = () => closeOverlay(props().overlay);
    const footer = h_flex().justify_end().gap(8);
    if (e.notice) footer.child(div().flex_1().min_w(0).text_size(12).text_color(t.blocked).child(e.notice));
    if (e.notice) footer.child(this.button(t, "env-reload", "重新讀取", (_ev, cx) => this.reloadEnv(cx)));
    if (e.sections.length) {
      footer.child(this.button(t, "env-cancel", "取消", close));
      footer.child(this.button(t, "env-save", "儲存", (_ev, cx) => this.saveEnv(cx), !canSave));
    } else {
      footer.child(this.button(t, "env-close", "關閉", close));
    }
    return v_flex()
      .id("runner-env-window")
      .size_full()
      .min_h(0)
      .p(14)
      .gap(10)
      .rounded(8)
      .bg(t.popover)
      .text_size(13)
      .child(div().text_size(12).text_color(t.muted).child("下次啟動才生效；正在跑的執行不受影響"))
      .child(div().id("runner-env-scroll").flex_1().min_h(0).overflow_y_scrollbar().child(body))
      .child(footer);
  }

  // One variable: a checkbox (on = handed to the script), its name, a text box for its value (also while it is off) and the explaining comment above it, smaller and dimmer.
  envRow(t, s, v) {
    const key = envKey(s.file, v.line);
    const st = this.env.inputs.get(key);
    const on = this.env.enabled.get(key) ?? v.enabled;
    return v_flex().gap(2).px(8).py(4).rounded(6).bg(t.raised)
      .child(
        h_flex().items_center().gap(8)
          .child(
            h_flex().id(`env-on-${key}`).flex_none().w(18).h(18).items_center().justify_center().rounded(4).border_1().border_color(t.input).cursor_pointer()
              .text_size(12).text_color(t.done)
              .on_click((_ev, cx) => {
                this.env.enabled.set(key, !on);
                cx.notify();
              })
              .child(on ? "✓" : ""),
          )
          .child(div().flex_none().text_color(on ? t.foreground : t.muted).child(v.name))
          .child(div().flex_1().min_w(0).child(Input.new(st))),
      )
      .when(v.comment.length > 0, (el) => el.child(div().text_size(11).text_color(t.muted).child(v.comment.join("\n"))));
  }

  openScriptDir(cx, repo) {
    this.error = "";
    cx.spawn(async (cx) => {
      const r = await makeRunner(cx).openScriptDir(repo ? { repo } : this.ctx).catch((e) => ({ ok: false, reason: e.message }));
      if (!r.ok) this.error = r.reason === "no-folder" ? `腳本資料夾還不存在：${r.path}` : r.reason;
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

  // `off` greys it out and ignores presses.
  button(t, id, label, onClick, off = false) {
    return h_flex().id(id).h(26).px(10).items_center().rounded(6).border_1().border_color(t.input).bg(t.raised).text_size(12).text_color(t.foreground)
      .when(off, (el) => el.opacity(0.4))
      .when(!off, (el) => el.cursor_pointer().hover((s) => s.opacity(0.88)).on_click(onClick))
      .child(label);
  }

  // A small icon button with a tooltip. `off` greys it out and ignores presses; the tooltip still shows.
  // Its mouse-down is stopped so a button placed on a clickable title does not also fold the group.
  iconButton(t, id, icon, tip, action, off = false) {
    return div().id(id).size(24).flex().flex_none().items_center().justify_center().rounded(6)
      .tooltip(tip).on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .when(off, (e) => e.opacity(0.4))
      .when(!off, (e) => e.cursor_pointer().hover((s) => s.bg(t.hover)).on_click(action))
      .child(svg(`${ICONS}/${icon}.svg`).size(14).flex_none().text_color(t.muted));
  }

  // One command row: dot, name, worktree folder name, short status, 看輸出, 重新啟動, 啟動 or 停止. `g` is the group it belongs to.
  row(t, c, g) {
    const color = statusColor(t, c.status);
    const repo = g.current ? undefined : g.repo;
    const root = c.root ?? (repo ? g.runRoot : undefined);
    const key = this.busyKey(c.name, root, repo);
    const busy = this.busy.has(key) || this.busy.has("*");
    const verb = c.actions.stop ? "stop" : "start";
    const startable = verb === "stop" || c.actions.start;
    const id = `${repo ?? ""}-${key}`;
    return h_flex()
      .id(`row-${id}`)
      .items_center()
      .gap(6)
      .h(32)
      .px(8)
      .rounded(6)
      .bg(t.raised)
      .child(div().size(8).flex_none().rounded(4).bg(color))
      .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(c.name))
      .when(c.root, (el) => el.child(div().id(`wt-${id}`).max_w(72).truncate().text_size(11).text_color(t.muted).tooltip(c.root).child(baseName(c.root))))
      .child(div().id(`st-${id}`).flex_none().text_size(12).text_color(color).tooltip(statusTip(c)).child(statusText(c)))
      .when(c.status !== "idle", (el) => el.child(this.iconButton(t, `out-${id}`, "terminal", "看輸出", (_e, cx) => this.viewOutput(c.name, cx, root, repo))))
      .when(c.actions.restart, (el) => el.child(this.iconButton(t, `restart-${id}`, "rotate-cw", "重新啟動", (_e, cx) => this.act(c.name, "restart", cx, root, repo), busy)))
      .child(verb === "stop"
        ? this.iconButton(t, `btn-${id}`, "square", "停止", (_e, cx) => this.act(c.name, verb, cx, root, repo), busy)
        : this.iconButton(t, `btn-${id}`, "play", "啟動", (_e, cx) => this.act(c.name, verb, cx, root, repo), busy || !startable));
  }


  // What 「⋯」 expands to: text buttons for the rarely used actions. Another repo's group only opens its script folder.
  menuItems(t, g) {
    const close = (fn) => (_e, cx) => { this.menuOpen = null; fn(cx); cx.notify(); };
    if (!g.current) {
      const others = [];
      if (g.actions.openFolder) others.push(this.button(t, `open-folder-${g.repo}`, "開啟腳本資料夾", close((cx) => this.openScriptDir(cx, g.repo))));
      if (g.actions.editEnv) others.push(this.button(t, `edit-env-${g.repo}`, "編輯環境變數", close(() => this.editEnv(g))));
      return others;
    }
    const entry = entryMode({ configured: g.configured, pluginEnabled: this.pluginEnabled });
    if (entry.mode !== "list") return [];
    const items = [];
    if (g.actions.reconfigure) items.push(this.button(t, "reconfigure", "重新設定", close(() => this.openSetup())));
    if (g.actions.openFolder) items.push(this.button(t, "open-folder", "開啟腳本資料夾", close((cx) => this.openScriptDir(cx))));
    if (g.actions.editEnv) items.push(this.button(t, "edit-env", "編輯環境變數", close(() => this.editEnv(g))));
    return items;
  }

  // The group's title row: the title (arrow, display name, running count) folds or unfolds the group; 全部啟動, 全部停止 and 「⋯」
  // sit beside it, not inside it, so pressing them never folds it.
  groupHeader(t, g, items) {
    const all = !g.current || g.configured;
    const busy = this.busy.has("*");
    const [startTip, stopTip, restartTip] = g.current
      ? ["全部啟動（這個 worktree）", "全部停止（這個 worktree）", "全部重新啟動（這個 worktree）"]
      : ["全部啟動（主 worktree）", "全部停止（所有 worktree）", "全部重新啟動（主 worktree）"];
    return h_flex()
      .id(`group-${g.repo}`)
      .items_center()
      .gap(2)
      .h(28)
      .child(
        h_flex()
          .id(`title-${g.repo}`)
          .flex_1()
          .min_w(0)
          .items_center()
          .gap(6)
          .h_full()
          .cursor_pointer()
          .on_click((_e, cx) => { this.folds.toggle(g.repo); cx.notify(); })
          .child(div().size(12).flex_none().text_size(11).text_color(t.muted).child(this.folds.isOpen(g.repo) ? "▾" : "▸"))
          .child(div().min_w(0).truncate().font_semibold().text_size(15).text_color(t.foreground).child(g.displayName ?? g.repo))
          .child(div().flex_none().text_size(12).text_color(g.runningCount ? t.done : t.muted).child(`運作中 ${g.runningCount}`)),
      )
      .when(all, (el) => el
        .child(this.iconButton(t, `start-all-${g.repo}`, "play", startTip, (_e, cx) => this.actAll("start", cx, g), busy || !g.bulk.start))
        .child(this.iconButton(t, `stop-all-${g.repo}`, "square", stopTip, (_e, cx) => this.actAll("stop", cx, g), busy || !g.bulk.stop))
        .child(this.iconButton(t, `restart-all-${g.repo}`, "rotate-cw", restartTip, (_e, cx) => this.actAll("restart", cx, g), busy || !g.bulk.restart)))
      .when(items.length > 0, (el) => el.child(this.iconButton(t, `more-${g.repo}`, "ellipsis", "更多", (_e, cx) => { this.menuOpen = this.menuOpen === g.repo ? null : g.repo; cx.notify(); })));
  }

  currentBody(t, g) {
    const entry = entryMode({ configured: g.configured, pluginEnabled: this.pluginEnabled });
    if (entry.mode === "setup") return v_flex().id("setup").gap(8).p(12).child(div().text_color(t.muted).child("這個 repo 還沒有設定指令")).child(h_flex().child(this.button(t, "setup", "初始設定", () => this.openSetup())));
    if (entry.mode === "install-hint") return div().p(12).text_color(t.muted).child("請先在這個 repo 跑 `install-plugin.sh`");
    return v_flex().id("commands").gap(6)
      .children(g.commands.map((c) => (c.conflict ? this.conflictRow(t, c, g) : this.row(t, c, g))));
  }

  // Another repo's group: its main worktree's commands, then the runs elsewhere. No env editing or reconfiguring.
  otherBody(t, g) {
    const runRows = g.runs.map((o) => this.row(t, { name: o.command, root: o.root, status: o.status, exitCode: null, signal: null, actions: { start: false, stop: true } }, g));
    return v_flex().id(`runs-${g.repo}`).gap(6)
      .when(Boolean(g.missingRoot), (el) => el.child(div().text_size(12).text_color(t.blocked).child(
        `找不到 repo 路徑${g.missingRoot.path ? `：${g.missingRoot.path}` : ""}，到那個 repo 的 space 打開一次清單即可補上`)))
      .children(g.commands.map((c) => (c.conflict ? this.conflictRow(t, c, g) : this.row(t, c, g))))
      .children(runRows);
  }

  // The command is running in another worktree: say which folder, and offer to stop that one and start this one.
  conflictRow(t, c, g) {
    const repo = g.current ? undefined : g.repo;
    const busy = this.busy.has(this.busyKey(c.name, repo && g.root, repo)) || this.busy.has("*");
    return v_flex()
      .id(`conflict-${repo ?? ""}-${c.name}`)
      .gap(4)
      .child(this.row(t, c, g))
      .child(
        h_flex()
          .items_center()
          .gap(6)
          .px(8)
          .child(div().id(`conflict-text-${repo ?? ""}-${c.name}`).flex_1().min_w(0).truncate().text_size(12).text_color(t.blocked).tooltip(`另一個 worktree 正在跑：${c.conflict.root}`).child(`在${baseName(c.conflict.root)}跑`))
          .when(g.actions.start, (el) => el.child(this.iconButton(t, `swap-${repo ?? ""}-${c.name}`, "refresh", "停止那邊、改啟動這邊", (_e, cx) => this.act(c.name, "stopThenStart", cx, repo && g.root, repo), busy))),
      );
  }

  body(t, cx) {
    if (this.phase === "loading") return div().p(12).text_color(t.muted).child("讀取中…");
    if (this.phase === "message") return div().p(12).text_color(t.muted).child(this.message);
    if (!this.view.groups.length) return div().p(12).text_color(t.muted).child("還沒有已設定的 repo");
    return v_flex().id("body").gap(10).children(this.view.groups.map((g) => {
      const items = this.menuItems(t, g);
      return v_flex().id(`g-${g.repo}`).gap(6)
        .child(this.groupHeader(t, g, items))
        .when(this.menuOpen === g.repo && items.length > 0, (el) => el.child(h_flex().id(`menu-${g.repo}`).flex_wrap().gap(8).children(items)))
        .when(this.folds.isOpen(g.repo), (el) => el.child(g.current ? this.currentBody(t, g) : this.otherBody(t, g)));
    }));
  }

  // The toolbar fixed at the top of the list: 「Runner」 and the running total of every repo on the left; on the right the
  // pop-up list has 改到側欄, the side panel's list has 改回彈出 and 收起.
  toolbar(t) {
    const total = this.view?.runningTotal ?? 0;
    const side = this.side();
    return h_flex()
      .id("runner-toolbar")
      .flex_none()
      .items_center()
      .gap(2)
      .h(28)
      .child(div().flex_1().min_w(0).truncate().font_semibold().text_size(15).text_color(t.foreground).child("Runner"))
      .child(div().flex_none().px(6).text_size(12).text_color(total ? t.done : t.muted).child(`運作中 ${total}`))
      .when(!side, (el) => el.child(this.iconButton(t, "to-side", "panel-right", "改到側欄", () => {
        setShared(PLACE, "side");
        run("layout.show", { id: SIDE_BLOCK });
        closeOverlay(props().overlay);
      })))
      .when(side, (el) => el
        .child(this.iconButton(t, "to-popup", "app-window", "改回彈出", () => {
          setShared(PLACE, "popup");
          run("layout.hide", { id: SIDE_BLOCK });
        }))
        .child(this.iconButton(t, "fold-side", "chevron-down", "收起", () => run("layout.hide", { id: SIDE_BLOCK }))));
  }

  render(cx) {
    const t = theme();
    if (this.code) return this.outputWindow(t);
    if (this.env) return this.envWindow(t);
    this.watch(cx);
    const side = this.side();
    return v_flex()
      .id("runner")
      .size_full()
      .min_h(0)
      .p(14)
      .gap(10)
      .when(!side, (el) => el.rounded(8).bg(t.popover))
      .when(side, (el) => el.bg(t.chrome))
      .text_size(13)
      .child(this.toolbar(t))
      .child(div().id("runner-scroll").flex_1().min_h(0).overflow_y_scrollbar().child(this.body(t, cx)))
      .when(!side && this.restartingAll, (el) => el.child(div().text_size(12).text_color(t.muted).child("重新啟動中，收起清單會停在已停止")))
      .when(Boolean(this.error), (el) => el.child(div().text_size(12).text_color(t.blocked).child(this.error)));
  }
}
