# 06: 文件與驗收

**What to build:** 文件用語統一成新的 GLOSSARY，README 補上顯示名稱、repo 群組與環境變數的說明，並在實際的工作 repo 驗收整批功能。規格見 `.scratch/groups-env/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0001～0004。

**Blocked by:** 01、02、03、04、05

**Status:** ready-for-agent

- [x] README（中英文）、RECIPE、畫面文字中的 key、repo name、repo 名稱改成 repo 代號（repo id）或顯示名稱；前一份 spec 不改
- [x] README 補上：`name` 檔、repo 群組與收合、兩層 `env` 的格式與覆寫順序、不要放密碼、編輯器的退路順序
- [ ] 在 work-repo-a 跑一次 `/home:runner-setup` 重新設定，使用者確認後寫入；改 `env` 的 port 後重新啟動，服務在新 port 上起來（實測 `--launch-profile` 與 `--urls` 的優先順序）
- [x] 所有 `node --test` 通過、`herdr-app check mods/runner` 通過

## Answer

做法：README（中英文）、RECIPE 的 `<repo>`、「repo name／repo 名稱」改成 repo 代號（repo id）或顯示名稱；README 補上 `name` 檔、repo 群組與收合、兩層 `env`（格式、覆寫順序、不要放密碼、`RUNNER_*` 優先、改了下次啟動才生效、載入失敗顯示意外結束）、`run-with-env.sh` 機制、編輯環境變數按鈕與編輯器退路順序（`$EDITOR`、nvim、Finder），內容對照 core.js 與 run-with-env.sh。RECIPE 的 Built from 補上 `run-with-env.sh`。spec「環境變數的載入」的 `bash -c` 字面改成 `run-with-env.sh`。前一份 spec `.scratch/runner/spec.md` 未動。

與票面不同：`mods/runner/main.js` 的畫面文字只有泛指的「這個 repo」，沒有 key、repo name、repo 名稱，所以未改；2 項驗收中其他 docs 也沒有殘留。

驗證：
- `node --test`：90 通過、0 失敗。
- `herdr-app check mods/runner`：check passed。

未完成：
- 第 3 項（在 work-repo-a 重新設定並實測 `--launch-profile` 與 `--urls` 的優先順序）：由主 session 與使用者實測，本票維持 `[ ]`，Status 維持 ready-for-agent。

給後續：RECIPE 的「Done when」手動驗收項目仍待在 Herdr 實測。
