# 05: runner-setup 產生環境變數

**What to build:** 更新 home 個人層的 `home:runner-setup`：偵測 mail、驗證碼、JWT 與各服務的 http/https port，寫成預設的環境變數檔，並把啟動腳本的 port 改成讀變數。重新設定時保留使用者改過的值。規格見 `.scratch/groups-env/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0004。

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] 在 home repo 開分支修改；偵測規則沿用 run-local-dev 的 `references/detection.md`（`MailServer:Type`、`AdminSecurity:CodeDelivery`、`Authentication:ExpiredMinutes`、launchSettings 的 `applicationUrl`）
- [ ] repo 層 `env` 寫原生變數並以註解寫出可選值；host 的 port 寫在該指令的 `env`
- [ ] 啟動腳本的 http/https port 改成 `${VAR:-原值}` 並用 `--urls` 傳入，佔用檢查讀同一個變數；SPA dev server 的 port 不改但仍檢查佔用
- [ ] 重新設定時保留既有 `env` 的值，只補缺的變數與註解；寫入前列出完整內容等使用者確認
- [ ] skill 內的 key 用語改成 repo id（repo 代號）
