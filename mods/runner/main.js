// Runner: a popup that lists this repo's commands and starts or stops them as hc background terminals.
// What a command's state is, and how to start and stop it, lives in core.js; this file talks to Herdr and draws.

import { View, div } from "gpui-kit";
import { v_flex, h_flex, Editor, EditorState } from "gpui-base";
import { exec, hc, home, spaces, panes, focused, terminals, theme, checking, run, readTextFile, openOverlay, props, settings } from "herdr";
import { readdir, exists } from "fs/promises";
import { createRunner, endResult, parseGitPaths, personalPluginEnabled, entryMode, setupAction } from "./core.js";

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
  },
  scriptsRoot: `${home()}/.config/runner`,
  // The stop flow runs in a background terminal started from this script, so it outlives the popup (the mod is copied whole).
  stopFlowScript: `${home()}/.config/herdr-app/mods/runner/stop-flow.sh`,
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

const STATUS_TEXT = { running: "運作中", stopped: "已停止", idle: "未啟動", removed: "指令已移除" };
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
      .map((t) => `${t.address}:${t.state}:${t.foreground?.pid ?? ""}:${t.labels["runner.stopping"] ?? ""}`)
      .join("|");
    if (key === this.seen || !this.ctx || checking()) return;
    this.seen = key;
    cx.spawn(async (cx) => {
      await this.reload(cx).catch(() => null);
      cx.notify();
    });
  }

  act(name, verb, cx) {
    if (this.busy.has(name) || this.busy.has("*")) return;
    this.busy.add(name);
    this.error = "";
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await makeRunner(cx)[verb](this.ctx, name);
        if (!r.ok) this.error = `${name}：${r.reason}${r.message ? `（${r.message}）` : ""}`;
        await this.reload(cx);
      } catch (e) {
        this.error = `${name}：${e.message}`;
      }
      this.busy.delete(name);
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
        if (failed.length) this.error = failed.map((r) => `${r.name}：${r.reason}`).join("；");
        await this.reload(cx);
      } catch (e) {
        this.error = e.message;
      }
      this.busy.delete("*");
      cx.notify();
    });
  }

  // 看輸出: a running command is peeked at; an ended one opens its last screen in the output window.
  viewOutput(name, cx) {
    if (this.busy.has(name)) return;
    this.error = "";
    cx.spawn(async (cx) => {
      try {
        const r = await makeRunner(cx).viewOutput(this.ctx, name);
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

  openScriptDir(cx) {
    this.error = "";
    cx.spawn(async (cx) => {
      const r = await makeRunner(cx).openScriptDir(this.ctx).catch((e) => ({ ok: false, reason: e.message }));
      if (!r.ok) this.error = r.reason === "no-folder" ? `腳本資料夾還不存在：${r.path}` : r.reason;
      cx.notify();
    });
  }

  // Stops a run of another repo, using that run's own repo and worktree.
  stopOther(o, cx) {
    const key = `other-${o.terminal}`;
    if (this.busy.has(key) || this.busy.has("*")) return;
    this.busy.add(key);
    this.error = "";
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await makeRunner(cx).stop({ repo: o.repo, root: o.root }, o.command);
        if (!r.ok) this.error = `${o.repo}/${o.command}：${r.reason}`;
        await this.reload(cx);
      } catch (e) {
        this.error = `${o.repo}/${o.command}：${e.message}`;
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
    const color = { running: t.done, stopped: t.dim, crashed: t.blocked, idle: t.muted, removed: t.blocked }[c.status];
    const busy = this.busy.has(c.name) || this.busy.has("*");
    const verb = c.actions.stop ? "stop" : "start";
    return h_flex()
      .id(`row-${c.name}`)
      .items_center()
      .gap(8)
      .h(34)
      .px(8)
      .rounded(6)
      .bg(t.raised)
      .child(div().size(8).flex_none().rounded(4).bg(color))
      .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(c.name))
      .child(div().text_size(12).text_color(color).child(statusText(c)))
      .when(c.status !== "idle", (el) => el.child(this.button(t, `out-${c.name}`, "看輸出", (_e, cx) => this.viewOutput(c.name, cx))))
      .child(this.button(t, `btn-${c.name}`, busy ? "…" : verb === "stop" ? "停止" : "啟動", (_e, cx) => this.act(c.name, verb, cx)));
  }

  bulkBar(t) {
    const busy = this.busy.has("*");
    return h_flex().id("bulk").gap(8)
      .child(this.button(t, "start-all", busy ? "…" : "全部啟動", (_e, cx) => this.actAll("start", cx)))
      .child(this.button(t, "stop-all", busy ? "…" : "全部停止", (_e, cx) => this.actAll("stop", cx)));
  }

  othersSection(t) {
    const others = this.view?.others ?? [];
    if (!others.length) return null;
    return v_flex().id("others").gap(6)
      .child(div().text_size(12).text_color(t.muted).child("其他 repo 正在跑的執行"))
      .children(others.map((o) => {
        const key = `other-${o.terminal}`;
        return h_flex().id(key).items_center().gap(8).h(34).px(8).rounded(6).bg(t.raised)
          .child(div().size(8).flex_none().rounded(4).bg(t.done))
          .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(`${o.repo} / ${o.command}`))
          .child(div().max_w(160).truncate().text_size(11).text_color(t.muted).child(o.root))
          .child(this.button(t, `btn-${key}`, this.busy.has(key) ? "…" : "停止", (_e, cx) => this.stopOther(o, cx)));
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

  body(t) {
    if (this.phase === "loading") return div().p(12).text_color(t.muted).child("讀取中…");
    if (this.phase === "message") return div().p(12).text_color(t.muted).child(this.message);
    const entry = entryMode({ configured: this.view.configured, pluginEnabled: this.pluginEnabled });
    let mine;
    if (entry.mode === "setup") mine = v_flex().id("setup").gap(8).p(12).child(div().text_color(t.muted).child("這個 repo 還沒有設定指令")).child(h_flex().child(this.button(t, "setup", "初始設定", () => this.openSetup())));
    else if (entry.mode === "install-hint") mine = div().p(12).text_color(t.muted).child("請先在這個 repo 跑 `install-plugin.sh`");
    else
      mine = v_flex().id("commands").gap(6)
        .child(h_flex().id("edit-bar").gap(8)
          .when(entry.reconfigure, (el) => el.child(this.button(t, "reconfigure", "重新設定", () => this.openSetup())))
          .when(entry.openFolder, (el) => el.child(this.button(t, "open-folder", "開啟腳本資料夾", (_e, cx) => this.openScriptDir(cx)))))
        .child(this.bulkBar(t))
        .children(this.view.commands.map((c) => (c.conflict ? this.conflictRow(t, c) : this.row(t, c))));
    return v_flex().id("body").gap(10).child(mine).children([this.othersSection(t)].filter(Boolean));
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
      .child(div().text_size(15).font_semibold().text_color(t.foreground).child(this.view?.repo ?? this.ctx?.repo ?? "Runner"))
      .child(this.body(t))
      .when(Boolean(this.error), (el) => el.child(div().text_size(12).text_color(t.blocked).child(this.error)));
  }
}
