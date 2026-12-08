# 07: 文件、安裝與整體驗收

**What to build:** 更新 herdr-runner 的 README（中英）、RECIPE 與 preview，反映側欄、從任何 space 操作與新的按鈕排版；備份本機安裝版後安裝 herdr-runner 與 herdr-beacon 的新版（beacon 版面只換右欄那一段，保留本機的 link handlers）；在 Herdr 裡照兩個 repo RECIPE 的「Done when」逐條驗收。主 session 負責文件、備份、安裝與列出驗收清單，使用者在 Herdr 裡逐條看。規格見 `.scratch/side-panel/spec.md`，用語見 `GLOSSARY.md`，設計依據見 ADR 0006、0007。

**Blocked by:** 05、06

**Status:** ready-for-human

- [ ] herdr-runner 的 README（中英）、RECIPE、preview 已更新
- [ ] 安裝前已備份本機的 runner mod、my-tabs 與 beacon 版面
- [ ] 已安裝新版；本機 beacon 版面的 link handlers 保留
- [ ] 票 01～05 標為手動驗收的項目逐條通過
- [ ] 實測：一段收起時另一段佔滿整欄；做不到時回報使用者，不自行改成別的版面
- [ ] 實測：拖曳兩段邊界後的比例在重開 App 後還在
- [ ] 實測：切換 space 後清單留著、目前 repo 跟著換、上段照那個 space 的紀錄還原
- [ ] 實測：在別的 space 對另一個 repo 全部啟動、全部停止
- [ ] 實測：既有的兩個已設定 repo 在各自的 space 打開一次清單後補上了 `root`
- [ ] 票 06：拿一個已設定的 repo 實際跑一次重新設定，確認寫了 `root`
- [ ] 前幾份規格留下的待驗證：從彈出的清單開分頁時清單會不會擋在上面
