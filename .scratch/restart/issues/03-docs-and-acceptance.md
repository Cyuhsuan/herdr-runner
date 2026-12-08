# 03: 文件與驗收

**What to build:** 把重新啟動與全部重新啟動寫進使用者看得到的文件，並在 Herdr 裡照 RECIPE 的「Done when」把票 01、02 的手動驗收項目整輪跑一次。在 herdr-runner 做。規格見 `.scratch/restart/spec.md`，用語見 `GLOSSARY.md`（重新啟動、全部啟動、全部停止、全部重新啟動）。

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] README（中、英）說明兩顆按鈕：重新啟動在指令列、只在運作中出現；全部重新啟動在群組標題、只重新啟動當下運作中的指令
- [ ] README（中、英）寫明範圍：目前 repo 只算這個 worktree，其他 repo 只算主 worktree；不在主 worktree 的執行與「指令已移除」的列沒有重新啟動
- [ ] README（中、英）寫明：重新啟動進行中關掉彈出清單，指令會停在已停止、不會自己啟動；側欄不受影響
- [ ] README 範圍外原本的「自動重啟」改寫成「自動重新啟動」
- [ ] 文件用語照 `GLOSSARY.md`，不出現「重啟」「重開」「restart」當作指令重新啟動的說法（英文版用語自成一致即可）
- [ ] RECIPE 的說明與「Done when」涵蓋票 01、02 的所有手動驗收項目
- [ ] preview 更新：指令列與群組標題各多一顆按鈕
- [ ] 票 01、02 標成手動驗收的項目在 Herdr 裡整輪跑過，結果寫進各票的 `## Answer`；沒驗到的項目列出來並說明原因（手動驗收）
