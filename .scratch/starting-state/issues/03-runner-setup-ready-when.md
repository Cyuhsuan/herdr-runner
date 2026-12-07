# 03: runner-setup 產生 READY_WHEN=exec

**What to build:** 個人層 `home:runner-setup` 產生腳本時，遇到不聽 port、又不是 docker 的指令（例如背景 worker），在該指令的 `env` 寫 `READY_WHEN=exec` 並加中文註解說明用途；聽 port 的服務和 docker 指令不寫。這張票改的是 home repo 的 skill，不在 runner repo。規格見 `.scratch/starting-state/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0005。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] skill 說明何時寫 `READY_WHEN=exec`、何時不寫，以及註解內容
- [ ] 重新設定模式保留使用者已寫的 `READY_WHEN`
- [ ] 實際產出由票 04 實測

## Answer
