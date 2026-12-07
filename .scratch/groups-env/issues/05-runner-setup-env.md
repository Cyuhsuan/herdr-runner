# 05: runner-setup 產生環境變數

**What to build:** 更新 home 個人層的 `home:runner-setup`：偵測 mail、驗證碼、JWT 與各服務的 http/https port，寫成預設的環境變數檔，並把啟動腳本的 port 改成讀變數。重新設定時保留使用者改過的值。規格見 `.scratch/groups-env/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0004。

**Blocked by:** 01

**Status:** resolved

- [x] 在 home repo 開分支修改；偵測規則沿用 run-local-dev 的 `references/detection.md`（`MailServer:Type`、`AdminSecurity:CodeDelivery`、`Authentication:ExpiredMinutes`、launchSettings 的 `applicationUrl`）
- [x] repo 層 `env` 寫原生變數並以註解寫出可選值；host 的 port 寫在該指令的 `env`
- [x] 啟動腳本的 http/https port 改成 `${VAR:-原值}` 並用 `--urls` 傳入，佔用檢查讀同一個變數；SPA dev server 的 port 不改但仍檢查佔用
- [x] 重新設定時保留既有 `env` 的值，只補缺的變數與註解；寫入前列出完整內容等使用者確認
- [x] skill 內的 key 用語改成 repo id（repo 代號）

## Answer

由主 session 直接實作（ticket-implementer 的 worktree 隔離在 runner repo）。

- 分支：home repo `feat/runner-setup-env`（worktree `~/Desktop/home-wt-05`，基於 home `main`），commit `3692bbd`。未 push、未併入 home `main`。
- `plugin/skills/runner-setup/SKILL.md`：
  - 用語改成 repo id，並說明腳本資料夾裡有 repo 層 `env`、指令層 `env`、`name`（`name` 留給使用者）。
  - 新增「4. Env files」：格式（bash 3.2 可 source、註解、不放密碼）、原生變數名加可選值註解、三個 ASP.NET 偵測鍵的對照表（值取目前生效的，Development 檔只讀這幾個鍵）、port 寫在指令 `env` 並在 `start.sh` 以 `${VAR:-原值}` 讀取、用 `--urls` 傳入、佔用檢查讀同一個變數、SPA port 維持寫死但仍檢查；寫完後要從 runner 實際啟動確認新 port 生效。
  - 重新設定時保留既有 `env` 的值；確認步驟要列出 `env` 內容。
- 不寫自動測試（spec Testing Decisions：skill 以 06 的實際重新設定驗收）。

### 逐項驗證

skill 是給 AI 的指示，沒有自動測試；以下各項驗證的是 SKILL.md 有對應的指示，實際產出的腳本由票 06 在 work-repo-a 實測。

- 開分支：home `feat/runner-setup-env`（`3692bbd`，審查修正 `63c0996`）。
- 偵測規則：SKILL.md「4. Env files」的對照表列出 `MailServer:Type`、`AdminSecurity:CodeDelivery`、`Authentication:ExpiredMinutes`，port 取自 launch profile 的 `applicationUrl`。
- 原生變數與可選值註解：同一節的對照表；port 寫在指令層 `env`（`HTTPS_PORT`、`HTTP_PORT`）。
- port 改讀變數：同一節的範例 `${HTTPS_PORT:-7296}`、`--urls "https://…;http://…"`，佔用檢查用同一個變數，SPA port 維持寫死但仍檢查。
- 重新設定保留既有值：「In revise mode, keep every value already in an env file」；確認步驟要列出 `env` 內容。
- 用語：「Repo id」取代「Repo key」。
- 審查修正（`63c0996`）：值的單引號規則、File 模式要另設 `__Directory`。
