# 10: 文件與發佈

**What to build:** 補齊 herdr-* 慣例的發佈文件，讓其他人不裝個人層 skill 也能手寫腳本使用，並逐條勾完 RECIPE 的「Done when」。

**Blocked by:** 02、03、05、06、09

**Status:** resolved

- [x] 中英文 README：功能、安裝方式、腳本資料夾結構、腳本規則（前景 `exec`、`RUNNER_*` 環境變數、順序前綴）、手寫腳本的範例
- [ ] preview 截圖、LICENSE
- [ ] RECIPE「Done when」每一項都在 Herdr 裡驗過並勾選
- [x] 所有 `node --test` 通過、`herdr-app check` 通過

## Answer

- 新增 `README.md`、`README.zh-TW.md`（結構照 herdr-decision-picker：限制、安裝、腳本資料夾、腳本規則、停止流程、手寫範例、使用、社群、開發）、`LICENSE`（MIT，與其他 herdr-* 相同的 YuHsuan 署名）。
- 內容對照 `core.js`：停止流程 30 s／5 s／10 s、`RUNNER_*` 五個變數、Ctrl-C 後是訊號 2 而非碼 130。
- 驗證：`node --test` 52 通過 0 失敗；`herdr-app check mods/runner` 通過。
- RECIPE 加入 `preview.png` 引用與「Ticket 10」小節；需在 Herdr 實測的項目全部維持未勾。
- 未完成（待使用者）：
  - [ ] `preview.png` 截圖（在 Herdr 拍，README 與 RECIPE 已引用此路徑）。
  - [ ] RECIPE「Done when」各票未勾項目的 Herdr 實測。
- 注意：README 說初始設定按鈕需要個人層 plugin；票 08（home:runner-setup）在 home repo，不在本 repo。
