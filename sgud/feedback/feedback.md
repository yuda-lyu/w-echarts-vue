# 回饋

本檔記錄執行工作時發現、需交由自有套件、全域技能或全域設定主責處理之調整提案(一條一列),僅為紀錄與提案,不因此自行修改他套件、全域技能或全域設定.

| 日期 | 類別 | 對象 | 內容 | 依據 |
|---|---|---|---|---|
| 2026-12-13 | 自有套件 | w-component-vue、w-package-tools(擇一) | 各`w-*-vue`包裝套件皆有「watcher以共用模組略過內容未變之觸發」之同類接線,本套件為此新寫了掃描`.vue`之守門工具(`vue/compiler-sfc`取script、eslint之`Linter`取AST,斷言匯入來源與watcher首句判斷).同類守門將在姊妹套件重複出現,建議抽為共用之測試輔助(輸入SFC原始碼與「watcher名稱＋共用模組路徑」,回傳違規代碼),不各自複製 | `test/tools/scanWatcherWiring.mjs`;`test/unit-wiring-isPropUnchanged.test.mjs` |
| 2026-12-13 | 全域技能 | role-coder-for-test §11 | 補一句現成作法:Vue 2.7之`vue/compiler-sfc`不匯出babel解析器(只有`parse`、`parseComponent`、`compileScript`等),且其`parse`遇多個`<script>`不報錯而擇一;無直接JS解析器之Vue專案可用已為devDependency之eslint(8.x)`Linter.defineRule`取AST,另以`<script`標籤數檢查多區塊 | 實測`require('vue/compiler-sfc')`匯出清單;`test/tools/scanWatcherWiring.mjs`檔頭註解 |
| 2026-12-28 | 自有套件 | w-package-tools(或w-package-tools-e2e) | #3 於node掛載Vue 2單檔元件之測試載入工具(以`module.registerHooks`編譯`.vue`、替換指定模組、最小DOM替身)建議抽為共用之測試輔助:各`w-*-vue`包裝套件之watcher、事件、釋放行為皆須測,不各自重寫 | `test/tools/loadVue.mjs` |
| 2026-12-28 | 自有套件 | w-plot-vue | #4 物件型prop之預設值寫為`default: () => {}`(回傳undefined而非文件所寫之`{}`)之同形寫法,建議一併查核 | w-plot-vue之`src/components/WSetOne.vue` |
| 2026-12-28 | 自有套件 | w-highcharts-vue、w-plot-vue | #5 `test/all.test.mjs`為恆真之佔位(`deepEqual(1, 1)`),建議換成真測試後刪除;本套件之作法見規則帳本R7 | 兩套件之`test/all.test.mjs` |
| 2026-12-28 | 全域技能 | role-coder-for-test | #6 [斷言之值為元件實例、圖表實例等互相參照之物件]宜由參考檔提到§1之通則:`assert.equal`於不相等時展開兩物件,修前紅之執行用到8.1GB而被終止;比對參照一律用`assert.ok(a === b)` | 規則帳本R7;經驗〈2026-12-28〉 |
| 2026-12-29 | 全域技能 | role-coder-for-vue-ui §6 | #7 建議補一點:數個watcher各自觸發同一個昂貴動作(銷毀重建圖表、編輯器、地圖)者,改為累加`data`內之一個計數,由列於其後之watcher執行一次:同一批內之多項變更只做一次,仍於該批內完成,執行途中又變更者不遺漏.以旗標加`$nextTick`略過第二次者,會漏掉執行途中之變更 | 規則帳本R8;`unit-WEchartsVue`之〈theme與initOptions〉後兩案 |
