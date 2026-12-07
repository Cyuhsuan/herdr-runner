# 06: 文件與驗收

**What to build:** 文件用語統一成新的 GLOSSARY，README 補上顯示名稱、repo 群組與環境變數的說明，並在實際的工作 repo 驗收整批功能。規格見 `.scratch/groups-env/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0004。

**Blocked by:** 01、02、03、04、05

**Status:** ready-for-agent

- [ ] README（中英文）、RECIPE、畫面文字中的 key、repo name、repo 名稱改成 repo 代號（repo id）或顯示名稱；前一份 spec 不改
- [ ] README 補上：`name` 檔、repo 群組與收合、兩層 `env` 的格式與覆寫順序、不要放密碼、編輯器的退路順序
- [ ] 在 work-repo-a 跑一次 `/home:runner-setup` 重新設定，使用者確認後寫入；改 `env` 的 port 後重新啟動，服務在新 port 上起來（實測 `--launch-profile` 與 `--urls` 的優先順序）
- [ ] 所有 `node --test` 通過、`herdr-app check mods/runner` 通過
