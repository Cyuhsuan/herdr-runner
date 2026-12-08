# 清單常駐在側欄的獨立一段，不照每個 space 的紀錄走

清單要能常駐在側欄，切換 space 也不消失；但側欄原本是一次只顯示一個面板的 stack，而且 my-tabs 會替每個 space 分別記住開哪個面板，切 space 時照紀錄重設或收起。我們把側欄改成上下兩段：上段是原本的 stack（Files、Changes、Git Graph），仍然照每個 space 的紀錄；下段固定放清單，顯示與否是整個版面共用的一份紀錄，不分 space。兩段按比例分高度（預設各半，可以拖），只要有一段開著側欄就顯示，兩段都收起側欄才收起。

同一欄裡只有清單不跟著 space 走，是刻意的：執行不屬於任何 space（ADR 0001），清單列的也是所有已設定的 repo（ADR 0006）。

## Considered Options

- **stack 的一個子區塊，和其他面板互斥**：一開 Files 清單就被換掉，談不上常駐。
- **stack 的子區塊，Files 只是暫時蓋過**：改動較少，但不能同時看清單和 Files。
- **在側欄旁邊另開一欄**：完全不碰 my-tabs 的紀錄，但右邊變兩欄，終端機區更窄。
- **浮動抽屜或可記位置的視窗**：只改 runner 自己，但會蓋在畫面上，操作方式也和 Files 這類面板不一樣。

## Consequences

- 改動跨 herdr-runner 與 herdr-beacon 兩個 repo：beacon 版面多一段，my-tabs 切 space 時與 Files、Changes、Graph 按鈕都改成只動上段，側欄整欄的顯示由「兩段是否有一段開著」推出來。
- herdr-beacon 的版面多依賴 runner 這個 mod。
- 側欄每一段都變矮，清單必須能捲動。
- 兩段的比例和清單顯示與否不分 space；想在某個 space 不看清單，只能手動收起。
- 清單留在版面裡就一直活著，目前 repo 要跟著 space 切換重新判斷，不能只在打開時判斷一次。
