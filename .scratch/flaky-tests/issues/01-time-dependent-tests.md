# 01: 三項依賴實際時間的測試在機器有負載時偶發失敗

**What to build:** `test/stop-flow.test.js` 與 `test/ready-check.test.js` 裡有三項測試依賴實際時間或子行程的時序，機器忙的時候（例如同時有其他 agent 在跑、剛 merge 完）會偶發失敗。把它們改成不怕負載、仍然驗同一件事的寫法。只改測試，不改 `mods/runner/` 底下的程式與腳本。在 herdr-runner 做。來源是重新啟動那一批的審查報告：`.scratch/restart/reviews/2026-12-08-correctness.md` 第 3 項（行號以當時的 `feat/restart` 為準）。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**重現方式：** 在 repo 根目錄同時跑 6 份測試。審查時 18 次都至少失敗 2 項。

```sh
for i in 1 2 3 4 5 6; do node --test --test-reporter=tap > /tmp/run$i.txt 2>&1 & done; wait
grep -h "^not ok" /tmp/run*.txt | sort | uniq -c
```

- [ ] `test/stop-flow.test.js`「with no stop script the flow goes straight to Ctrl-C without waiting」：現在斷言整段在 1000 ms 內做完。改成把這項測試的寬限時間設得很大、上限跟著放寬，仍然能證明「沒有走寬限」
- [ ] `test/ready-check.test.js`「there is no time limit: it is still waiting after many polls」：現在固定睡 1500 ms 後要求輪詢超過 10 次。改成在期限內等到輪詢次數超過 10 次，再確認檢查還在等
- [ ] `test/ready-check.test.js` 裡「結束子行程後馬上清掉暫存資料夾」的幾項：子行程與它生出的假 `hc`／`ps`／`lsof` 還在寫檔時，清資料夾會丟 `ENOTEMPTY`。改成等子行程確實結束再清，或清的時候重試
- [ ] 用上面的重現方式連跑 3 輪（共 18 次），這三項都沒有失敗
- [ ] 沒有負載時 `node --test` 全部通過，測試數量不變
- [ ] `mods/runner/` 底下沒有任何改動
