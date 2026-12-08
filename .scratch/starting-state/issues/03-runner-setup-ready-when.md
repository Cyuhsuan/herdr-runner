# 03: runner-setup 產生 READY_WHEN=exec

**What to build:** 個人層 `home:runner-setup` 產生腳本時，遇到不聽 port、又不是 docker 的指令（例如背景 worker），在該指令的 `env` 寫 `READY_WHEN=exec` 並加中文註解說明用途；聽 port 的服務和 docker 指令不寫。這張票改的是 home repo 的 skill，不在 runner repo。規格見 `.scratch/starting-state/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0005。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] skill 說明何時寫 `READY_WHEN=exec`、何時不寫，以及註解內容
- [x] 重新設定模式保留使用者已寫的 `READY_WHEN`
- [x] 實際產出由票 04 實測

## Answer

home repo 分支 `feat/runner-setup-ready-when`，`plugin/skills/runner-setup/SKILL.md` 第 4 節新增「Starting」一條。

逐項驗證：
- 何時寫、何時不寫、註解內容：「Starting」一條寫明不聽 port 又不是 docker 才寫，附中文註解範例；聽 port 的主程式與 docker 指令不寫。
- 重新設定保留：「In revise mode」一條改成明列 `READY_WHEN` 也保留。
- 實際產出：由票 04 實測。
