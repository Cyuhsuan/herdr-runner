# Herdr runner

在 Herdr App 裡用按鈕啟動、停止一個 repo 的指令，並看得出這次啟動的執行是否還在運作。

## Language

### 位置

**repo**:
一個 git repo，以主 worktree 為準；同一個 repo 的各個 worktree 共用同一份腳本。
_Avoid_: 專案

**repo 代號**:
辨認一個 repo 的固定名字，取自主 worktree 的資料夾名；腳本資料夾與執行都以它歸屬到 repo。
_Avoid_: key、repo name、repo 名稱

**顯示名稱**:
清單上代表一個 repo 的名字，可以由使用者改短；沒改時就是 repo 代號。
_Avoid_: 別名、repo name

**repo 群組**:
清單上一個 repo 的區塊，底下列它的指令或執行，可以收合。
_Avoid_: 巢狀、分組

**清單**:
runner 的畫面，依 repo 群組列出指令與執行；有**彈出**與**側欄**兩種顯示方式。
_Avoid_: 面板、panel

**彈出**:
清單的一種顯示方式：按了才出現，用完就收起來。
_Avoid_: popup、浮動

**側欄**:
Herdr App 版面右側那一欄，分上下兩段：上段是 Files、Changes、Git Graph，每個 space 各記各的；下段是清單，在每個 space 都一樣。也指清單常駐在這一欄的顯示方式。左側列 space 的那一欄不叫側欄。
_Avoid_: 側邊欄、side panel、sidebar

**space**:
Herdr App 裡的一個工作地點，通常對應一個 repo 或它的一個 worktree，底下有多個分頁。
_Avoid_: workspace、工作區

**分頁**:
Herdr App 的 tab。
_Avoid_: 頁籤、tab

**腳本資料夾**:
存放一個 repo 的腳本、環境變數與顯示名稱的地方，不在任何 repo 的版控裡。
_Avoid_: 設定、設定檔

**repo 路徑**:
腳本資料夾記下的主 worktree 位置，讓人不在那個 repo 的 space 時也能啟動它的指令；repo 搬走後可能過期。
_Avoid_: root、主路徑

### 指令與執行

**指令**:
一個有名字、可以單獨啟動和停止的單位，由一支啟動腳本和一支停止腳本組成。
_Avoid_: 項目、服務、host

**腳本**:
runner 呼叫的 shell 檔，分為啟動腳本與停止腳本。
_Avoid_: shell、script、sh 檔、啟動指令

**執行**:
按一次啟動所產生、正在跑的那個實體；一條指令同時最多一個執行。
_Avoid_: 項目、服務、程序

**監控**:
判斷一個執行是否還在運作；不包含 CPU、記憶體等指標。
_Avoid_: 健康檢查

**環境變數**:
runner 啟動時交給腳本的 `KEY=VALUE` 值，分成整個 repo 共用的一份與各指令自己的一份，指令的蓋過 repo 的。
_Avoid_: 設定、參數、選項

### 動作與狀態

**初始設定**:
由 AI 第一次為一個 repo 產生腳本的過程；之後再做一次叫**重新設定**。
_Avoid_: 初始化、setup、AI 設定

**未設定**:
repo 還沒有任何腳本的狀態。

**已設定**:
repo 至少有一條指令的狀態；**未設定**的相反。
_Avoid_: 初始設定過、設定過

**停止**:
讓一個執行結束。
_Avoid_: 關閉、kill

**運作中**:
執行的程序還在跑的狀態；剛啟動、主程式還沒開始服務的那一段叫**啟動中**，也算運作中。

**啟動中**:
運作中的一段：從按下啟動，到主程式開始服務為止（建置、等依賴、啟動主程式都算在內）。
_Avoid_: 準備中、starting、loading

**已停止**:
執行經由 runner 的停止而結束的狀態。
_Avoid_: 已結束

**意外結束**:
執行不是經由停止而結束的狀態，不論結束碼是多少。
_Avoid_: 崩潰、失敗、已結束

**看輸出**:
把一個執行的終端機畫面叫出來看，運作中或已結束都可以。
_Avoid_: 叫出來、peek、attach、log

**收起**:
讓清單從畫面上消失；執行不受影響。在側欄只收清單那一段，上段不受影響。
_Avoid_: 關閉、隱藏

**關閉**:
收掉 Herdr 的 pane 或分頁；不是讓執行結束的說法。
_Avoid_: 停止
